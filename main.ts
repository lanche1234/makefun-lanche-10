import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const LF = 0x0a;

function reverseLines(buf: Buffer): Buffer {
  const n = buf.length;
  if (n === 0) {
    return Buffer.alloc(0);
  }

  // A trailing LF terminates the last line; it does not start an extra empty line.
  const end = buf[n - 1] === LF ? n - 1 : n;
  const lineStarts: number[] = [0];
  let from = 0;
  while (from < end) {
    const lf = buf.indexOf(LF, from);
    if (lf === -1 || lf >= end) {
      break;
    }
    lineStarts.push(lf + 1);
    from = lf + 1;
  }

  // Reversed output is n bytes when input ends with LF, otherwise n + 1 bytes.
  const out = Buffer.allocUnsafe(n + 1);
  const count = lineStarts.length;
  let pos = 0;
  for (let i = count - 1; i >= 0; i--) {
    const start = lineStarts[i];
    // The previous line's LF sits one byte before the next line's start.
    const stop = i + 1 < count ? lineStarts[i + 1] - 1 : end;
    if (stop > start) {
      buf.copy(out, pos, start, stop);
      pos += stop - start;
    }
    out[pos++] = LF;
  }

  return out.subarray(0, pos);
}

const inputDir = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(outputDir, { recursive: true });

const names = readdirSync(inputDir).filter((name) => name.endsWith('.in')).sort();
for (const name of names) {
  const id = name.slice(0, -3);
  const data = readFileSync(join(inputDir, name));
  const answer = reverseLines(data);
  writeFileSync(join(outputDir, id + '.out'), answer);
}
