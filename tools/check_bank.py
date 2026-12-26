"""Checks the question files, without building the website.

    python tools/check_bank.py                         the whole bank
    python tools/check_bank.py FILE [FILE ...]         these files in detail
    python tools/check_bank.py --show SUBJECT [TOPIC]  list what the bank already asks
    python tools/check_bank.py --review FILE [FILE]    one line a question, right answer first

It checks every file's place and name, every question against the rules in
questions/FORMAT.md, and every translation against the English file it
translates. It looks for repeats: the same wording as another question of the
same subject is a problem; the same wording once the numbers are taken out is
reported only, since two sums of one kind may be wanted. Exit code 1 means
there is a problem to fix.
"""

from __future__ import annotations

import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from bank import FILE_NAME, MAX_IN_FILE, QUESTIONS, SOURCE, QuestionError, clean_question, files, load_catalog, place_of, read, topics_of  # noqa: E402
from figures import FIGURE, without_figures  # noqa: E402

DIGITS = re.compile(r"[0-9]+")
NUMBER = re.compile(r"^\$?\s*[-+−]?\s*(\\frac\{)?[0-9]")  # an answer that is a number


def plain(text: str) -> str:
    return " ".join(text.split()).lower()


def shape(text: str) -> str:
    """The wording with its numbers taken out. A drawing is kept whole: two questions that
    ask the same thing about different drawings are different questions."""
    pieces = FIGURE.split(text)  # wording, then the two captured parts of each drawing, in turn
    return "".join(DIGITS.sub("#", piece) if at % 3 == 0 else f"|{piece}" for at, piece in enumerate(pieces))


def name_of(file: Path) -> str:
    return file.resolve().relative_to(QUESTIONS).as_posix()


def right_of(item: dict) -> str:
    """The right answer of a question in words, for a list."""
    kind = item["kind"]
    if kind == "mcq":
        return item["options"][item["answer"]]
    if kind == "multi":
        return " + ".join(item["options"][place] for place in item["answer"])
    if kind == "tf":
        return "true" if item["answer"] else "false"
    if kind == "num":
        return f'{item["answer"]} {item.get("unit", "")}'.strip()
    if kind == "order":
        return " > ".join(item["options"])
    return "(card)"


def show(subject: str, topic: str | None) -> int:
    count = 0
    for file in files(SOURCE):
        _, its_subject, its_topic, _ = place_of(file)
        if its_subject != subject or (topic and its_topic != topic):
            continue
        for item in read(file):
            count += 1
            print(f'{count}. [{its_topic}] {without_figures(item["text"])} => {right_of(item)}')
    print(f"{count} question(s) in {subject}{' / ' + topic if topic else ''}")
    return 0


def review(names: list[str]) -> int:
    for name in names:
        for item in read(Path(name)):
            text = without_figures(item["text"])
            if item["kind"] == "mcq":
                rest = " / ".join(option for place, option in enumerate(item["options"]) if place != item["answer"])
                print(f'{item["id"]}. {text} => {right_of(item)} | {rest}')
            elif item["kind"] == "qa":
                print(f'{item["id"]}. {text} => {item["explanation"]}')
            else:
                print(f'{item["id"]}. {text} => {right_of(item)}')
    return 0


def main(arguments: list[str]) -> int:
    if arguments[:1] == ["--show"] and len(arguments) in (2, 3):
        return show(arguments[1], arguments[2] if len(arguments) == 3 else None)
    if arguments[:1] == ["--review"]:
        return review(arguments[1:])

    catalog = load_catalog()
    languages = {language["code"] for language in catalog["languages"]}
    topics = topics_of(catalog)
    detailed = {Path(argument).resolve() for argument in arguments}
    problems: list[tuple[str, str]] = []  # (file, what is wrong)
    counts: Counter = Counter()
    seen: dict[tuple[str, str, str], str] = {}
    shapes: defaultdict[tuple[str, str, str], list[str]] = defaultdict(list)
    source: dict[str, dict[int, dict]] = {}  # the English questions, by file and number

    for missing in sorted(detailed - {path.resolve() for path in files()}):
        problems.append((str(missing), "not a question file: it must sit at questions/<language>/<subject>/<topic>/<name>.json"))

    for file in sorted(files(), key=lambda path: (place_of(path)[0] != SOURCE, path)):  # English first
        lang, subject, topic, _ = place_of(file)
        here = name_of(file)
        in_detail = file.resolve() in detailed
        if lang not in languages:
            problems.append((here, f'no language "{lang}" in catalog.json'))
            continue
        if subject not in topics:
            problems.append((here, f'no subject "{subject}" in catalog.json'))
            continue
        if topic not in topics[subject]:
            problems.append((here, f'no topic "{topic}" under "{subject}" in catalog.json'))
            continue
        if not FILE_NAME.match(file.name):
            problems.append((here, "a file name may hold only small letters, digits and hyphens"))
        try:
            items = read(file)
        except (ValueError, UnicodeDecodeError) as error:
            problems.append((here, str(error)))
            continue
        if not items:
            problems.append((here, "the file is empty"))
        if len(items) > MAX_IN_FILE:
            problems.append((here, f"{len(items)} questions in one file; keep a file to {MAX_IN_FILE} or fewer"))

        mine: dict[int, dict] = {}
        answers: Counter = Counter()
        detail: Counter = Counter()
        for place, raw in enumerate(items, start=1):
            try:
                item = clean_question(raw)
            except QuestionError as error:
                problems.append((here, f"question {place}: {error}"))
                continue
            where = f'{here}, question {item["id"]}'
            if item["id"] in mine:
                problems.append((here, f'two questions have the id {item["id"]}'))
                continue
            mine[item["id"]] = item
            counts[(lang, subject, "qa" if item["kind"] == "qa" else "mcq")] += 1
            detail[f'kind {item["kind"]}'] += 1
            if item["kind"] == "mcq":
                answers[item["answer"]] += 1
            key = (lang, subject, plain(item["text"]))
            if key in seen:
                problems.append((here, f'question {item["id"]} repeats {seen[key]}'))
            else:
                seen[key] = where
            shapes[(lang, subject, shape(key[2]))].append(where)
            detail[f'difficulty {item["difficulty"]}'] += 1
        if len({item["kind"] for item in mine.values()}) > 1:
            problems.append((here, "a file holds one kind of question only"))

        if lang == SOURCE:
            source[here.split("/", 1)[1]] = mine
        else:
            original = source.get(here.split("/", 1)[1])
            if original is None:
                problems.append((here, f"there is no {SOURCE}/{here.split('/', 1)[1]} for this file to translate"))
            else:
                if set(mine) != set(original):
                    problems.append((here, f"a translation holds the same ids as the English file ({len(original)} questions); this one has {len(mine)}"))
                for number, item in mine.items():
                    theirs = original.get(number)
                    if theirs and any(item.get(field) != theirs.get(field) for field in ("kind", "difficulty", "answer")):
                        problems.append((here, f'question {number}: "kind", "difficulty" and "answer" must be the same as in the English file'))
                    elif theirs and len(item.get("options", [])) != len(theirs.get("options", [])):
                        problems.append((here, f"question {number}: it must have as many options as the English one, in the same order"))

        if in_detail:
            print(f"{here}: {len(items)} question(s)")
            for label, count in sorted(detail.items()):
                print(f"  {label}: {count}")
            total = sum(answers.values())
            if total:
                spread = ", ".join(f"{'ABCD'[index]} {answers[index]}" for index in range(4))
                print(f"  right answer sits at: {spread}")
                if total >= 8 and max(answers.values()) > total / 2:
                    problems.append((here, f"the right answers are not spread over A to D ({spread})"))

    alike = [places for places in shapes.values() if len(places) > 1]
    if detailed:
        names = {name_of(path) for path in detailed if QUESTIONS in path.parents} | {str(path) for path in detailed}
        alike = [places for places in alike if any(place.split(",")[0] in names for place in places)]
        problems = [problem for problem in problems if problem[0] in names]
    else:
        for lang in sorted({lang for lang, _, _ in counts}):
            rows = sorted((subject, kind, count) for (its_lang, subject, kind), count in counts.items() if its_lang == lang)
            print(f"{lang}: {sum(count for _, _, count in rows)}")
            for subject, kind, count in rows:
                print(f"  {subject} ({'questions' if kind == 'mcq' else 'cards'}): {count}")

    for places in alike[:40]:
        print("same wording apart from the numbers: " + " | ".join(places))
    if len(alike) > 40:
        print(f"... and {len(alike) - 40} more group(s) alike apart from the numbers")
    for file, what in problems:
        print(f"PROBLEM {file}: {what}")
    print(f"{len(problems)} problem(s), {len(alike)} group(s) alike apart from the numbers")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    raise SystemExit(main(sys.argv[1:]))
