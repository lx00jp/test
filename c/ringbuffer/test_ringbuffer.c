/*
 * test_ringbuffer.c - リングバッファの単体テスト
 * テスト用ライブラリは使わず、小さな CHECK マクロだけで書いている。
 */
#include <stdio.h>
#include <limits.h>
#include "ringbuffer.h"

static int failures = 0;
static int checks = 0;

/* 失敗したら行番号と式を表示して続行する（1 つの失敗で止めず全部見る） */
#define CHECK(expr)                                                   \
    do {                                                              \
        checks++;                                                     \
        if (!(expr)) {                                                \
            failures++;                                               \
            printf("  FAIL %s:%d: %s\n", __FILE__, __LINE__, #expr);  \
        }                                                             \
    } while (0)

static void test_init_rejects_bad_capacity(void)
{
    ringbuffer_t rb;
    uint8_t mem[8];
    CHECK(!rb_init(&rb, mem, 0));
    CHECK(!rb_init(&rb, mem, 6));     /* 2 のべき乗でない */
    CHECK(!rb_init(&rb, NULL, 8));
    CHECK(rb_init(&rb, mem, 8));
    CHECK(rb_capacity(&rb) == 8);
}

static void test_empty_buffer(void)
{
    ringbuffer_t rb;
    uint8_t mem[4];
    uint8_t v = 0xAA;
    rb_init(&rb, mem, sizeof mem);
    CHECK(rb_is_empty(&rb));
    CHECK(!rb_is_full(&rb));
    CHECK(!rb_pop(&rb, &v));
    CHECK(v == 0xAA);                 /* 失敗時は出力先を変えない */
    CHECK(!rb_peek(&rb, &v));
}

static void test_fifo_order(void)
{
    ringbuffer_t rb;
    uint8_t mem[4];
    uint8_t v;
    rb_init(&rb, mem, sizeof mem);
    CHECK(rb_push(&rb, 1));
    CHECK(rb_push(&rb, 2));
    CHECK(rb_push(&rb, 3));
    CHECK(rb_count(&rb) == 3);
    CHECK(rb_peek(&rb, &v) && v == 1);
    CHECK(rb_pop(&rb, &v) && v == 1);
    CHECK(rb_pop(&rb, &v) && v == 2);
    CHECK(rb_pop(&rb, &v) && v == 3);
    CHECK(rb_is_empty(&rb));
}

static void test_full_uses_every_slot(void)
{
    ringbuffer_t rb;
    uint8_t mem[4];
    rb_init(&rb, mem, sizeof mem);
    for (uint8_t i = 0; i < 4; i++) {
        CHECK(rb_push(&rb, i));
    }
    CHECK(rb_is_full(&rb));           /* 4 個すべて使える（1 個空ける方式ではない） */
    CHECK(!rb_push(&rb, 99));         /* 満杯なら拒否 */
    CHECK(rb_count(&rb) == 4);
}

static void test_wraparound(void)
{
    ringbuffer_t rb;
    uint8_t mem[4];
    uint8_t v;
    rb_init(&rb, mem, sizeof mem);
    /* 容量の何倍も出し入れして、配列の端で折り返しても順番が保たれるか */
    for (int i = 0; i < 100; i++) {
        CHECK(rb_push(&rb, (uint8_t)i));
        CHECK(rb_push(&rb, (uint8_t)(i + 1)));
        CHECK(rb_pop(&rb, &v) && v == (uint8_t)i);
        CHECK(rb_pop(&rb, &v) && v == (uint8_t)(i + 1));
    }
    CHECK(rb_is_empty(&rb));
}

static void test_index_overflow(void)
{
    ringbuffer_t rb;
    uint8_t mem[4];
    uint8_t v;
    rb_init(&rb, mem, sizeof mem);
    /* head / tail が size_t の最大値をまたぐ場面を直接作る */
    rb.head = rb.tail = SIZE_MAX - 1;
    CHECK(rb_push(&rb, 10));
    CHECK(rb_push(&rb, 20));          /* ここで head が 0 に戻る */
    CHECK(rb_push(&rb, 30));
    CHECK(rb_count(&rb) == 3);
    CHECK(rb_pop(&rb, &v) && v == 10);
    CHECK(rb_pop(&rb, &v) && v == 20);
    CHECK(rb_pop(&rb, &v) && v == 30);
    CHECK(rb_is_empty(&rb));
}

static void test_read_and_clear(void)
{
    ringbuffer_t rb;
    uint8_t mem[8];
    uint8_t out[8] = {0};
    rb_init(&rb, mem, sizeof mem);
    for (uint8_t i = 1; i <= 5; i++) {
        rb_push(&rb, i);
    }
    CHECK(rb_read(&rb, out, 3) == 3);
    CHECK(out[0] == 1 && out[1] == 2 && out[2] == 3);
    CHECK(rb_read(&rb, out, 8) == 2);  /* 残り 2 個だけ返る */
    CHECK(out[0] == 4 && out[1] == 5);

    rb_push(&rb, 7);
    rb_clear(&rb);
    CHECK(rb_is_empty(&rb));
}

int main(void)
{
    test_init_rejects_bad_capacity();
    test_empty_buffer();
    test_fifo_order();
    test_full_uses_every_slot();
    test_wraparound();
    test_index_overflow();
    test_read_and_clear();

    printf("%d checks, %d failures\n", checks, failures);
    return failures == 0 ? 0 : 1;
}
