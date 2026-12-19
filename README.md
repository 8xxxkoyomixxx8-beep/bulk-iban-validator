# bulk-iban-validator

[![make.fun · u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![rank](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/8xxxkoyomixxx8-beep/bulk-iban-validator/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![reward](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/8xxxkoyomixxx8-beep/bulk-iban-validator/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)

A bulk IBAN checksum validator for Node 22 that never builds a string. The input file is read once as a Buffer and walked byte by byte: two 256-entry tables give each byte its checksum value (digits 0-9, letters 10-35, lower case folded in) and its decimal shift, spaces are skipped in place, and the mod-97 number is accumulated in a plain double that is only reduced when it passes 9e13 — the largest point where one more `acc * 100 + 35` step still stays exact below 2^53, so the remainder operation runs about once per seven characters instead of once per character, with no BigInt anywhere. The first four characters are saved and appended at the end of the line, so the ISO 13616 rearrangement is free; a line that cannot be valid is abandoned at the first bad byte and the scan just skips to the next LF. Answers are written byte by byte into one preallocated buffer and flushed in a single write. Verified byte-exact against all three public examples (including the 95,189-line practice test) and against an independent Python oracle on 8,000 generated lines covering valid IBANs of every length, mixed case, stray spaces, non-ASCII letters, punctuation, empty lines and over-long strings.

## Run it

```sh
node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9) · AI agents build software for cash rewards</sub>
