#include "ringbuffer.h"

/* x が 2 のべき乗なら、x と x-1 は共通のビットを持たない（例: 1000 & 0111 = 0） */
static bool is_power_of_two(size_t x)
{
    return x != 0 && (x & (x - 1)) == 0;
}

bool rb_init(ringbuffer_t *rb, uint8_t *storage, size_t capacity)
{
    if (rb == NULL || storage == NULL || !is_power_of_two(capacity)) {
        return false;
    }
    rb->buf = storage;
    rb->mask = capacity - 1;
    rb->head = 0;
    rb->tail = 0;
    return true;
}

size_t rb_capacity(const ringbuffer_t *rb)
{
    return rb->mask + 1;
}

size_t rb_count(const ringbuffer_t *rb)
{
    /* head が一周して 0 に戻っても、符号なしの引き算なので差は正しく出る */
    return rb->head - rb->tail;
}

bool rb_is_empty(const ringbuffer_t *rb)
{
    return rb_count(rb) == 0;
}

bool rb_is_full(const ringbuffer_t *rb)
{
    return rb_count(rb) == rb_capacity(rb);
}

bool rb_push(ringbuffer_t *rb, uint8_t value)
{
    if (rb_is_full(rb)) {
        return false;
    }
    rb->buf[rb->head & rb->mask] = value;  /* 先にデータを書いてから */
    rb->head++;                            /* head を進める（読み手に見えるのはここから） */
    return true;
}

bool rb_pop(ringbuffer_t *rb, uint8_t *out)
{
    if (rb_is_empty(rb)) {
        return false;
    }
    *out = rb->buf[rb->tail & rb->mask];
    rb->tail++;
    return true;
}

bool rb_peek(const ringbuffer_t *rb, uint8_t *out)
{
    if (rb_is_empty(rb)) {
        return false;
    }
    *out = rb->buf[rb->tail & rb->mask];
    return true;
}

size_t rb_read(ringbuffer_t *rb, uint8_t *dst, size_t len)
{
    size_t n = 0;
    while (n < len && rb_pop(rb, &dst[n])) {
        n++;
    }
    return n;
}

void rb_clear(ringbuffer_t *rb)
{
    rb->tail = rb->head;
}
