// SPDX-License-Identifier: GPL-3.0-or-later
#include <csetjmp>
#include <cstdio>
#include <stdexcept>

static std::jmp_buf context;
[[gnu::noinline]] static void jump() { std::longjmp(context, 42); }
[[gnu::noinline]] static void raise_exception() { throw std::runtime_error("wasm exception"); }
int main() {
    int result = setjmp(context);
    if (result == 0) jump();
    if (result != 42) return 1;
    try { raise_exception(); }
    catch (const std::runtime_error&) {
        std::puts("PASS: native Wasm C++ exception and setjmp/longjmp");
        return 0;
    }
    return 2;
}
