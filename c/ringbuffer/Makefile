CC ?= gcc
CFLAGS = -std=c99 -Wall -Wextra -Wpedantic -Werror -O2

test: test_ringbuffer
	./test_ringbuffer

test_ringbuffer: ringbuffer.c test_ringbuffer.c ringbuffer.h
	$(CC) $(CFLAGS) -o $@ ringbuffer.c test_ringbuffer.c

clean:
	rm -f test_ringbuffer test_ringbuffer.exe

.PHONY: test clean
