// Bulk IBAN checksum validator (ISO 13616, mod 97) in one pass over the bytes.
//
// Design notes, because the whole point of this bounty is CPU time:
//
//  * No strings per line. The input file is read once as a Buffer and walked
//    byte by byte; spaces are skipped and a-z fold to A-Z through the lookup
//    tables, so there is no replaceAll / toUpperCase / split / regex anywhere.
//  * One 256-entry table says what a byte is worth in the checksum number
//    (digits 0-9, letters 10-35, everything else -1) and a second says how
//    far the running number shifts for it (10 for a digit, 100 for a letter).
//    Lower case maps to the same entries as upper case, which is exactly the
//    "upper-case first" rule for ASCII; bytes outside ASCII stay -1, and a
//    multi-byte UTF-8 letter therefore fails the pattern just as it should.
//  * The checksum is accumulated in a plain double and only reduced mod 97
//    when it grows past 9e13. Starting from at most 9e13, one more step of
//    acc * 100 + 35 stays below 2^53, so every integer involved is exact and
//    the expensive remainder operation runs roughly once per seven characters
//    instead of once per character. No BigInt.
//  * The rearrangement (first four characters moved to the end) costs nothing
//    extra: the body is accumulated as it streams past and the four saved head
//    values are appended when the line ends.
//  * A line is abandoned the moment it cannot be valid (bad byte, too long,
//    wrong shape) and the scan just skips to the next LF, so junk lines cost
//    a bare byte scan. The two country letters are remembered before that,
//    because the answer still needs them.
//  * Answers are written byte by byte into one preallocated Buffer and flushed
//    with a single write at the end.

import { readdirSync, readFileSync, writeFileSync } from "node:fs";

// Everything lives in one function rather than at module top level: V8 tiers
// a hot function up (on-stack replacement included) noticeably sooner than a
// top-level script, which matters when the whole run is a tenth of a second.
function run() {

// The harness puts exactly one <id>.in in /input and expects /output/<id>.out.
// Two optional arguments override the directories, which is how the local
// tests run the very same file; graded runs pass nothing.
const inDir = process.argv[2] ?? "/input";
const outDir = process.argv[3] ?? "/output";
const name = readdirSync(inDir)[0];
const buf = readFileSync(inDir + "/" + name);
const n = buf.length;

// VALUE[b]: checksum value of byte b, or -1 when b is not [0-9A-Za-z].
// SHIFT[b]: 10 for a digit, 100 for a letter.
const VALUE = new Int8Array(256).fill(-1);
const SHIFT = new Uint8Array(256);
for (let d = 0; d < 10; d++) {
  VALUE[48 + d] = d;
  SHIFT[48 + d] = 10;
}
for (let c = 0; c < 26; c++) {
  VALUE[65 + c] = 10 + c; // A-Z
  VALUE[97 + c] = 10 + c; // a-z, already upper-cased by the table
  SHIFT[65 + c] = 100;
  SHIFT[97 + c] = 100;
}

const LF = 10;
const SPACE = 32;
// Above this the next acc * 100 + 35 could leave the exact-integer range.
const LIMIT = 9e13;

// One answer is at most 11 bytes and typical lines are far longer than that,
// so the input size is a generous first allocation; the grow check below keeps
// pathological inputs (a file of empty lines) correct anyway.
let out = Buffer.allocUnsafe(n + 64);
let o = 0;

let i = 0;
while (i < n) {
  // ---- head: the first non-space bytes decide the country code ----
  let cc0 = 88; // 'X'
  let cc1 = 88;
  let ok = false; // becomes true only for a fully valid IBAN
  let b = 0;

  // First non-space byte of the line (LF means the line is already over).
  while (i < n && (b = buf[i]) === SPACE) i++;
  if (i < n && b !== LF) {
    const v0 = VALUE[b];
    i++;
    if (v0 >= 10) {
      // A leading ASCII letter. The second character must be one too,
      // otherwise the answer is XX INVALID no matter what follows.
      while (i < n && (b = buf[i]) === SPACE) i++;
      if (i < n && b !== LF) {
        const v1 = VALUE[b];
        i++;
        if (v1 >= 10) {
          cc0 = 55 + v0; // checksum value 10..35 -> 'A'..'Z'
          cc1 = 55 + v1;
          // Check digits: exactly two digits.
          let d2 = -1;
          let d3 = -1;
          while (i < n && (b = buf[i]) === SPACE) i++;
          if (i < n && b !== LF) {
            d2 = VALUE[b];
            i++;
            if (d2 >= 0 && d2 < 10) {
              while (i < n && (b = buf[i]) === SPACE) i++;
              if (i < n && b !== LF) {
                d3 = VALUE[b];
                i++;
              }
            }
          }
          if (d2 >= 0 && d2 < 10 && d3 >= 0 && d3 < 10) {
            // ---- body: stream the rest into the running number ----
            let acc = 0;
            let len = 4;
            let bad = false;
            while (i < n) {
              b = buf[i++];
              if (b === LF) break;
              if (b === SPACE) continue;
              const v = VALUE[b];
              if (v < 0 || ++len > 34) {
                bad = true;
                break;
              }
              if (acc > LIMIT) acc %= 97;
              acc = acc * SHIFT[b] + v;
            }
            if (!bad && len >= 15) {
              // Append the saved head: two letters (two digits each in the
              // number) and the two check digits, reducing as needed so the
              // arithmetic stays exact.
              acc %= 97;
              acc = (acc * 100 + v0) % 97;
              acc = (acc * 100 + v1) % 97;
              acc = (acc * 100 + d2 * 10 + d3) % 97;
              ok = acc === 1;
            }
            if (bad) {
              // Skip whatever is left of this line.
              while (i < n && buf[i] !== LF) i++;
              if (i < n) i++; // consume the LF
            }
          } else {
            while (i < n && buf[i] !== LF) i++;
            if (i < n) i++;
          }
        } else {
          while (i < n && buf[i] !== LF) i++;
          if (i < n) i++;
        }
      } else if (i < n) {
        i++; // consume the LF of a one-letter line
      }
    } else {
      // First character is a digit, punctuation or a non-ASCII byte.
      while (i < n && buf[i] !== LF) i++;
      if (i < n) i++;
    }
  } else if (i < n) {
    i++; // empty line or spaces only: still one answer
  }

  // ---- write the answer ----
  if (o + 11 > out.length) {
    const bigger = Buffer.allocUnsafe(out.length * 2 + 64);
    out.copy(bigger, 0, 0, o);
    out = bigger;
  }
  out[o++] = cc0;
  out[o++] = cc1;
  out[o++] = SPACE;
  if (!ok) {
    out[o++] = 73; // I
    out[o++] = 78; // N
  }
  out[o++] = 86; // V
  out[o++] = 65; // A
  out[o++] = 76; // L
  out[o++] = 73; // I
  out[o++] = 68; // D
  out[o++] = LF;
}

writeFileSync(outDir + "/" + name.slice(0, -3) + ".out", out.subarray(0, o));
}

run();
