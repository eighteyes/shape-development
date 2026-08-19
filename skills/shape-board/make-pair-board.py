"""
make-pair-board.py

Build a FORCED-CHOICE pair board: one row per item, both candidates on that row,
the human picks one.

Responsibilities:
  - Emit a grid-board payload whose every row carries two media files for the
    same underlying item, so the comparison happens inside the row instead of
    across the board.
  - Randomise which variant plays first, per row, so the human cannot track a
    position and answer from the pattern rather than the content.
  - Write a key recording which variant sat in which slot, since the payload
    itself must not reveal it.
  - Offer "same" and "both bad" as first-class answers. A tie is a result about
    the candidates; forcing a pick when none is warranted invents a preference.

Use this whenever the question is WHICH OF TWO, not IS THIS GOOD. Judging each
candidate independently on a keep/reject column measures acceptability, and
returns keep for everything when both candidates are acceptable — sixteen takes
and sixteen keeps carry no information about which recipe to ship. The forced
choice is what converts a preference into data.

Two directories are expected to hold matching filenames: variant A's rendering
of an item and variant B's rendering of the same item share a name.
"""

import argparse
import json
import os
import random
import sys


def matched_items(dir_a, dir_b, suffix):
    """Filenames present in BOTH directories, sorted."""
    a = {f for f in os.listdir(dir_a) if f.endswith(suffix)}
    b = {f for f in os.listdir(dir_b) if f.endswith(suffix)}
    only_a, only_b = sorted(a - b), sorted(b - a)
    if only_a or only_b:
        print(f"unmatched: {len(only_a)} only in A, {len(only_b)} only in B",
              file=sys.stderr)
    return sorted(a & b)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--dir-a", required=True)
    ap.add_argument("--dir-b", required=True)
    ap.add_argument("--label-a", default="A")
    ap.add_argument("--label-b", default="B")
    ap.add_argument("--suffix", default=".wav")
    ap.add_argument("--stage-dir", required=True,
                    help="both variants are copied here; serve this as WK_BOARD_STATIC")
    ap.add_argument("--notes", help="json {item: text} shown beside each row")
    ap.add_argument("--title", default="pick one per row")
    ap.add_argument("--doc", default="")
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("-o", "--out", required=True)
    ap.add_argument("--key-out", required=True)
    args = ap.parse_args()

    items = matched_items(args.dir_a, args.dir_b, args.suffix)
    if not items:
        print("no items present in both directories", file=sys.stderr)
        return 1

    os.makedirs(args.stage_dir, exist_ok=True)
    notes = json.load(open(args.notes)) if args.notes else {}
    rng = random.Random(args.seed)

    batch, key = [], {}
    for fn in items:
        stem = fn[: -len(args.suffix)]
        for tag, src in (("A", args.dir_a), ("B", args.dir_b)):
            dst = os.path.join(args.stage_dir, f"{tag}_{fn}")
            if not os.path.exists(dst):
                with open(os.path.join(src, fn), "rb") as r, open(dst, "wb") as w:
                    w.write(r.read())
        first, second = ("A", "B") if rng.random() < 0.5 else ("B", "A")
        row = {"label": f"pair {stem}",
               "audio": [f"/{first}_{fn}", f"/{second}_{fn}"]}
        note = notes.get(stem)
        if note:
            row["meta"] = {"item": str(note)[:48]}
        batch.append(row)
        key[f"pair {stem}"] = {"item": stem, "first": first, "second": second,
                               "A": args.label_a, "B": args.label_b}

    head = {"title": args.title,
            "frontier": f"{len(batch)} pairs · order randomised per row",
            "columns": [{"key": "1", "label": "first"},
                        {"key": "2", "label": "second"},
                        {"key": "3", "label": "same"},
                        {"key": "4", "label": "both bad"}]}
    if notes:
        head["meta"] = [{"key": "item", "label": "item"}]

    doc = args.doc or (
        "Each row carries BOTH candidates for the same item. space plays the "
        "first, space again plays the second, again returns to the first. Which "
        "order holds which candidate is randomised per row, so position carries "
        "no information. Pick the one you would use. 'same' is a real answer and "
        "means the two are indistinguishable on this item; 'both bad' says the "
        "item is unusable either way.")

    with open(args.out, "w") as f:
        json.dump({"docText": doc, "head": head, "batch": batch}, f, indent=2)
    with open(args.key_out, "w") as f:
        json.dump(key, f, indent=2)
    print(f"{len(batch)} pairs -> {args.out}", file=sys.stderr)
    print(f"staged media -> {args.stage_dir}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
