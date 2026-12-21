/*
 * ringbuffer.h - 固定長リングバッファ（バイト単位の FIFO）
 *
 * 用途: UART 受信割り込みで受けたバイトを溜め、メインループで取り出す、など。
 *
 * 設計:
 *  - malloc を使わない。呼び出し側が用意した配列を使う（組み込みでヒープを避けるため）。
 *  - 容量は 2 のべき乗に限定し、添字の折り返しを `& mask` で計算する（% より速い）。
 *  - head / tail は折り返さずに増やし続け、`head - tail` を格納数とする。
 *    符号なし整数のオーバーフローは C の規格で定義された動作（2^N で割った余り）なので、
 *    head が 0 に戻っても引き算の結果は正しい。
 *    これにより「満杯」と「空」を、1 要素分の空きを捨てずに区別できる。
 *  - 割り込みとメインループで使う場合: 書き込み側は head だけ、読み出し側は tail だけを
 *    更新するので、書き手と読み手が 1 つずつならロックなしで使える
 *    （ただし CPU によってはメモリバリアが必要。この実装では扱わない）。
 */
#ifndef RINGBUFFER_H
#define RINGBUFFER_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

typedef struct {
    uint8_t *buf;          /* 呼び出し側が用意した領域 */
    size_t mask;           /* 容量 - 1 */
    volatile size_t head;  /* 次に書く位置（増え続ける） */
    volatile size_t tail;  /* 次に読む位置（増え続ける） */
} ringbuffer_t;

/* 初期化。capacity が 0 または 2 のべき乗でなければ false を返す。 */
bool rb_init(ringbuffer_t *rb, uint8_t *storage, size_t capacity);

size_t rb_capacity(const ringbuffer_t *rb);
size_t rb_count(const ringbuffer_t *rb);
bool rb_is_empty(const ringbuffer_t *rb);
bool rb_is_full(const ringbuffer_t *rb);

/* 1 バイト入れる。満杯なら入れずに false（古いデータは上書きしない）。 */
bool rb_push(ringbuffer_t *rb, uint8_t value);

/* 1 バイト取り出す。空なら false で *out は変えない。 */
bool rb_pop(ringbuffer_t *rb, uint8_t *out);

/* 取り出さずに先頭を見る。空なら false。 */
bool rb_peek(const ringbuffer_t *rb, uint8_t *out);

/* 最大 len バイトをまとめて取り出し、取り出した数を返す。 */
size_t rb_read(ringbuffer_t *rb, uint8_t *dst, size_t len);

/* 全部捨てる。 */
void rb_clear(ringbuffer_t *rb);

#endif /* RINGBUFFER_H */
