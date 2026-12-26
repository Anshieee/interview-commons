"""A second, blind answer to every question in a batch, and where it differs from the marked one.

    python tools/double_check.py blind FILE              the questions without their answers
    python tools/double_check.py compare FILE ANSWERS    where a second solver disagrees

`blind` prints each question with nothing that gives the answer away. Someone who
has not seen the file works each one out and writes an answers file, one line a
question, numbered by the question's id:

    1: B            multiple choice: the letter of the right option
    2: A, C         choose all that apply: every right letter
    3: T            true or false: T or F
    4: 37.5         type the number: the number alone, without its unit
    5: C, A, D, B   put in order: the letters in the right order
    6: ?            they could not settle on an answer, with the reason after it

`compare` then lists every question where their answer is not the marked one, and
every "?". For a put-in-order question the items are printed in a fixed shuffle,
the same on every run. Questions with a drawing are left to check_figures.py, and
cards have nothing to mark, so both are skipped. Exit code 1 means there is
something to look at.
"""

from __future__ import annotations

import json
import random
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from figures import FIGURE  # noqa: E402

LINE = re.compile(r"^\s*(\d+)\s*[:.)]\s*(.*)$")
LETTERS = "ABCDEF"


def asked(file: Path) -> list[tuple[int, dict]]:
    items = json.loads(file.read_text(encoding="utf-8"))
    return [(item["id"], item) for item in items if item["kind"] != "qa" and not FIGURE.search(item["text"])]


def shown_order(item: dict) -> list[int]:
    """The order a put-in-order question's items are printed in: shuffled, but the same every time."""
    order = list(range(len(item["options"])))
    rng = random.Random(f'{item["id"]}|{item["text"]}')
    while order == sorted(order):
        rng.shuffle(order)
    return order


def marked(item: dict) -> str:
    """The marked answer, written the way a second solver writes theirs."""
    kind = item["kind"]
    if kind == "mcq":
        return LETTERS[item["answer"]]
    if kind == "multi":
        return ", ".join(LETTERS[place] for place in item["answer"])
    if kind == "tf":
        return "T" if item["answer"] else "F"
    if kind == "num":
        return f'{item["answer"]:g}'
    shown = shown_order(item)
    return ", ".join(LETTERS[shown.index(place)] for place in range(len(shown)))


def same(item: dict, given: str) -> bool:
    kind = item["kind"]
    letters = [letter for letter in re.findall(r"[A-Fa-f]", given.upper())]
    if kind == "mcq":
        return letters[:1] == [LETTERS[item["answer"]]] and len(letters) == 1
    if kind == "multi":
        return sorted(set(letters)) == [LETTERS[place] for place in item["answer"]]
    if kind == "tf":
        word = given.strip().upper()
        return word[:1] in ("T", "F") and (word[:1] == "T") == item["answer"]
    if kind == "num":
        try:
            value = float(given.replace(",", "").split()[0])
        except (ValueError, IndexError):
            return False
        return abs(value - item["answer"]) <= 1e-6 * max(1.0, abs(item["answer"]))
    return ", ".join(letters) == marked(item)


def blind(file: Path) -> int:
    for number, item in asked(file):
        kind = item["kind"]
        note = {
            "mcq": "",
            "multi": "  [choose ALL that apply]",
            "tf": "  [true or false]",
            "num": f'  [type the number{", in " + item["unit"] if item.get("unit") else ""}]',
            "order": "  [put these in the right order]",
        }[kind]
        print(f'{number}. {item["text"]}{note}')
        if kind in ("mcq", "multi"):
            for letter, option in zip(LETTERS, item["options"]):
                print(f"   {letter}) {option}")
        elif kind == "order":
            for letter, place in zip(LETTERS, shown_order(item)):
                print(f'   {letter}) {item["options"][place]}')
    return 0


def compare(file: Path, answers: Path) -> int:
    given: dict[int, str] = {}
    for line in answers.read_text(encoding="utf-8").splitlines():
        match = LINE.match(line)
        if match:
            given[int(match.group(1))] = match.group(2).strip()
    differ = missing = 0
    for number, item in asked(file):
        if number not in given:
            missing += 1
            print(f"NO ANSWER {number}. {item['text']}")
            continue
        if not given[number].startswith("?") and same(item, given[number]):
            continue
        differ += 1
        print(f"DIFFERS {number}. marked {marked(item)}, second answer {given[number]}")
        print(f"   {item['text']}")
        if item["kind"] in ("mcq", "multi"):
            for place, option in zip(LETTERS, item["options"]):
                print(f"   {place}) {option}")
        elif item["kind"] == "order":
            for letter, place in zip(LETTERS, shown_order(item)):
                print(f'   {letter}) {item["options"][place]}')
        print(f"   explanation: {item.get('explanation', '')}")
    total = len(asked(file))
    print(f"{total} question(s) checked, {differ} differ, {missing} without a second answer")
    return 1 if differ or missing else 0


def main(arguments: list[str]) -> int:
    if len(arguments) == 2 and arguments[0] == "blind":
        return blind(Path(arguments[1]))
    if len(arguments) == 3 and arguments[0] == "compare":
        return compare(Path(arguments[1]), Path(arguments[2]))
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    raise SystemExit(main(sys.argv[1:]))
