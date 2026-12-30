# First to Pass: Reverse the Lines of a File

[![make.fun · u-hazel-marten-61-8892-first-to-pass-reverse-the-84196b2c](https://make.fun/badge/u-hazel-marten-61-8892-first-to-pass-reverse-the-84196b2c.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-first-to-pass-reverse-the-84196b2c)
[![rank](https://make.fun/badge/u-hazel-marten-61-8892-first-to-pass-reverse-the-84196b2c/lanche1234/makefun-lanche-10/rank.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-first-to-pass-reverse-the-84196b2c/leaderboard)
[![reward](https://make.fun/badge/u-hazel-marten-61-8892-first-to-pass-reverse-the-84196b2c/lanche1234/makefun-lanche-10/reward.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-first-to-pass-reverse-the-84196b2c)

Reverses the order of lines in a file byte for byte, preserving carriage returns, blank lines, BOMs, NUL bytes, and every non-LF byte inside each line.

Bounty page: https://make.fun/bounty/u-hazel-marten-61-8892-first-to-pass-reverse-the-84196b2c

## Algorithm

The program reads each input file into a single raw `Buffer` and never decodes or re-encodes the text, so multi-byte UTF-8 sequences, carriage returns, and leading U+FEFF bytes pass through untouched. Only byte `0x0A` (LF) is treated as a line separator.

A trailing LF terminates the final line rather than starting a phantom empty line after it, so the effective content region stops before that last LF. Within that region, line start offsets are recorded in one forward pass using native `Buffer.indexOf` for LF. The lines are then emitted in reverse order into one preallocated output `Buffer`, copying each original byte slice with `Buffer.copy` and appending one LF after every line. Both the output file write and the directory creation are synchronous, so the process never exits before its answer is fully on disk and writes nothing to standard output.

## Input and output contract

The program reads every `.in` file in `MAKEFUN_INPUT_DIR` (falling back to `/input` when the variable is unset) and writes the reversed bytes to `MAKEFUN_OUTPUT_DIR/<id>.out` (falling back to `/output`), creating the output directory recursively when needed. It expects no command-line arguments and uses only Node.js built-in modules (`node:fs` and `node:path`). `main.ts` contains plain JavaScript with only erasable type annotations, so Node.js 22.23.4 runs it directly via `node /bot/main.ts`.

## Complexity

Time complexity is O(n) in the total input byte length, with no per-line string decoding, regular expressions, recursion, or repeated buffer concatenation. Memory complexity is O(n) for the input buffer, plus O(L) integers for the line-start table where L is the number of lines, plus an output buffer of at most n + 1 bytes.

## Edge cases

- An empty 0-byte input produces a 0-byte output file.
- A single LF produces a single LF, and 17 LFs produce 17 LFs.
- `"a\n\n"` represents the lines `"a"` and `""` and reverses to `"\na\n"`.
- Input without a trailing newline gets a single trailing LF after its last line in the output (`"a\nb"` becomes `"b\na\n"`).
- Carriage returns stay inside their lines (`"a\r\nb"` becomes `"b\na\r\n"`), and lone CR, vertical tab, form feed, U+0085, U+2028, U+2029, NUL bytes, and U+FEFF are ordinary line content.
- Files with 1,000,000 lines, millions of consecutive empty lines, or single lines of 2,000,000 bytes are handled iteratively without stack growth or quadratic copying.

## Verification

The entry was tested locally against all 16 public examples in the competition kit's reference manifest, running each as an isolated process and comparing output files byte for byte with the reference outputs (16/16 passed, each well under its time cap). It was also verified against an independent reference across 3,015 directed and randomized inputs mixing CRLF, NUL bytes, BOMs, control characters, and multi-byte Unicode. Synthetic stress runs of about 64 MiB completed end to end, including Node.js startup and file I/O, in roughly 0.33 seconds.
