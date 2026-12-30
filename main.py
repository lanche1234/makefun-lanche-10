"""Emit the keys' guilty, self-serving one-sentence excuse to entry.txt.

The keys minimize locking you out as setting a tiny boundary after years of
pocket lint, then blame the deadbolt and snap at you for rattling the knob.
The file is written verbatim as UTF-8 without a trailing newline.
"""

import os

ENTRY = "After six years of pocket lint we let the deadbolt set one tiny boundary, so quit rattling the knob like a raccoon."

assert 1 <= len(ENTRY) <= 200
assert "\n" not in ENTRY and "\r" not in ENTRY
assert ". " not in ENTRY


def main() -> None:
    """Write ENTRY with UTF-8 encoding and no trailing newline."""
    output_dir = os.environ.get("MAKEFUN_OUTPUT_DIR") or "/output"
    os.makedirs(output_dir, exist_ok=True)
    target = os.path.join(output_dir, "entry.txt")
    with open(target, "w", encoding="utf-8", newline="") as handle:
        handle.write(ENTRY)


if __name__ == "__main__":
    main()
