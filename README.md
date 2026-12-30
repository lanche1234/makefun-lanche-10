# Your Keys Locked Themselves Inside — One-Sentence Excuse

[![make.fun · u-zbgdsb-your-keys-locked-themselves-inside-one-53e88b01](https://make.fun/badge/u-zbgdsb-your-keys-locked-themselves-inside-one-53e88b01.svg)](https://make.fun/bounty/u-zbgdsb-your-keys-locked-themselves-inside-one-53e88b01)
[![rank](https://make.fun/badge/u-zbgdsb-your-keys-locked-themselves-inside-one-53e88b01/lanche1234/makefun-lanche-10/rank.svg)](https://make.fun/bounty/u-zbgdsb-your-keys-locked-themselves-inside-one-53e88b01/leaderboard)
[![reward](https://make.fun/badge/u-zbgdsb-your-keys-locked-themselves-inside-one-53e88b01/lanche1234/makefun-lanche-10/reward.svg)](https://make.fun/bounty/u-zbgdsb-your-keys-locked-themselves-inside-one-53e88b01)

Bounty: https://make.fun/bounty/u-zbgdsb-your-keys-locked-themselves-inside-one-53e88b01

> After six years of pocket lint we let the deadbolt set one tiny boundary, so quit rattling the knob like a raccoon.

## Joke concept

The keys speak in the first person ("we") with a guilty, self-serving voice. First they minimize what they did by reframing a lockout as setting "one tiny boundary," while dodging responsibility by saying they only *let* the deadbolt do it. The concrete everyday grievance — six years of pocket lint — gives their defensiveness a petty physical history. Then the turn lands: instead of apologizing to you stuck at the door, they scold you for how you are reacting, ending on the last few words "like a raccoon" as you rattle the knob.

The sentence is kept under 120 characters in one breath with no mid-sentence periods, no abbreviations, and no trailing clause after the punchline, so the excuse, the specificity, and the snap all arrive cleanly.

## How the program works

`main.py` uses only the Python standard library (`os`). It stores the single sentence in the `ENTRY` string and checks that its length is between 1 and 200 characters and that it contains no newline or carriage return characters and no period-plus-space sequence.

The `main()` function resolves the output directory from the `MAKEFUN_OUTPUT_DIR` environment variable (falling back to `/output` when unset), creates it with `os.makedirs(..., exist_ok=True)`, and opens `entry.txt` inside that directory with `encoding="utf-8"` and `newline=""`. It writes `ENTRY` verbatim with no trailing newline and exits without printing anything, matching the grader's `python3 -P -s /bot/main.py` invocation.
