"""The question bank on disk, and the rules every question must keep.

    questions/catalog.json                          languages, subjects, topics, timed tests
    questions/<lang>/<subject>/<topic>/<name>.json  one small file of questions

A question is known everywhere by where it sits and its number in its file:
`aptitude/percentages/03#7`. A translation is the same file under another
language's folder, with the same numbers, so the two can be matched.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

from figures import OPENING, FigureError, figures_in

ROOT = Path(__file__).resolve().parent.parent
QUESTIONS = ROOT / "questions"
SOURCE = "en"  # the language every translation is checked against

KINDS = ("mcq", "multi", "tf", "num", "order", "qa")
FIELDS = {"id", "kind", "difficulty", "text", "options", "answer", "unit", "explanation"}
FILE_NAME = re.compile(r"^[a-z0-9][a-z0-9-]*\.json$")
MAX_IN_FILE = 25
MAX_TEXT = 3000
MAX_OPTION = 500
MAX_EXPLANATION = 4000
MAX_UNIT = 20
CATCH_ALL = re.compile(r"^((all|none) of (the above|these)|(both|either|neither) \(?[a-d]\)? (and|or|nor) \(?[a-d]\)?)\b", re.IGNORECASE)
FENCE = re.compile(r"```[a-z0-9+#-]*\n.*?\n```", re.DOTALL)  # a block of code: ```python ... ```
INLINE = re.compile(r"`[^`\n]+`")  # a few words of code inside a sentence

class QuestionError(ValueError):
    """A question the rules do not allow. The message says what to fix."""


def load_catalog() -> dict:
    return json.loads((QUESTIONS / "catalog.json").read_text(encoding="utf-8"))


def topics_of(catalog: dict) -> dict[str, dict[str, str]]:
    """Each subject's topics: slug to name."""
    return {subject["slug"]: {topic["slug"]: topic["name"] for topic in subject["topics"]} for subject in catalog["subjects"]}


def read(file: Path) -> list:
    raw = file.read_bytes()
    if raw.startswith(b"\xef\xbb\xbf"):
        raise ValueError("the file starts with a BOM; save it as UTF-8 without one")
    data = json.loads(raw.decode("utf-8"))
    if not isinstance(data, list):
        raise ValueError("the file must hold one JSON list")
    return data


def files(lang: str | None = None) -> list[Path]:
    """Every question file, or one language's, in a steady order."""
    return sorted(path for path in QUESTIONS.glob(f"{lang or '*'}/*/*/*.json"))


def place_of(file: Path) -> tuple[str, str, str, str]:
    """(language, subject, topic, name without .json) from a file's path."""
    lang, subject, topic, name = file.resolve().relative_to(QUESTIONS).parts
    return lang, subject, topic, name[: -len(".json")]


def uid(file: Path, number: int) -> str:
    _, subject, topic, name = place_of(file)
    return f"{subject}/{topic}/{name}#{number}"


def without_code(text: str) -> str:
    """The text with its code taken out: a dollar sign inside code is not a formula."""
    return INLINE.sub(" ", FENCE.sub(" ", text))


def _text(item: dict, key: str, limit: int, *, required: bool = True) -> str:
    value = item.get(key, "")
    if not isinstance(value, str):
        raise QuestionError(f'"{key}" must be text.')
    value = value.strip()
    if required and not value:
        raise QuestionError(f'"{key}" is missing.')
    if len(value) > limit:
        raise QuestionError(f'"{key}" is longer than {limit} characters.')
    prose = without_code(value)
    if "```" in prose:
        raise QuestionError(f'"{key}" has a code block that is not closed, or not written as ```language, the code on its own lines, then ```.')
    if "`" in prose:
        raise QuestionError(f'"{key}" has a ` that is not closed.')
    if prose.count("$") % 2:
        raise QuestionError(f'"{key}" has an unclosed $ formula.')
    return value


def _options(item: dict, least: int, most: int) -> list[str]:
    raw = item.get("options")
    if not isinstance(raw, list) or not least <= len(raw) <= most:
        count = "exactly four" if least == most == 4 else f"{least} to {most}"
        raise QuestionError(f"A multiple-choice question needs {count} options." if least == most else f"This kind of question needs {count} options.")
    options = []
    for option in raw:
        if not isinstance(option, str) or not option.strip():
            raise QuestionError("Every option must be filled in.")
        if len(option) > MAX_OPTION:
            raise QuestionError(f"An option is longer than {MAX_OPTION} characters.")
        prose = without_code(option)
        if "`" in prose or prose.count("$") % 2:
            raise QuestionError("An option has an unclosed $ formula or ` code mark.")
        if "```" in option:
            raise QuestionError("A block of code belongs in the question, not in an option. Use `inline code` in an option.")
        if OPENING.search(option):
            raise QuestionError("A figure belongs in the question, not in an option.")
        if CATCH_ALL.match(option.strip()):
            raise QuestionError(f'"{option.strip()}" is not allowed as an option: each option must stand by itself.')
        options.append(option.strip())
    # Two options that differ only by formula marks read the same; inside code a dollar sign is kept.
    bare = {" ".join("".join(part if at % 2 else part.replace("$", "") for at, part in enumerate(re.split(r"(`[^`\n]+`)", option))).split()).lower() for option in options}
    if len(bare) != len(options):
        raise QuestionError("Two options read the same.")
    return options


def clean_question(item: object) -> dict:
    """The question with its text tidied, or a QuestionError saying what is wrong."""
    if not isinstance(item, dict):
        raise QuestionError("A question must be an object.")
    extra = set(item) - FIELDS
    if extra:
        raise QuestionError(f"Unknown field(s): {', '.join(sorted(extra))}.")
    number = item.get("id")
    if isinstance(number, bool) or not isinstance(number, int) or number < 1:
        raise QuestionError('"id" must be a whole number from 1 up.')
    kind = item.get("kind")
    if kind not in KINDS:
        raise QuestionError('"kind" must be "mcq" or "qa".')
    difficulty = item.get("difficulty")
    if isinstance(difficulty, bool) or difficulty not in (1, 2, 3):
        raise QuestionError('"difficulty" must be 1, 2 or 3.')
    text = _text(item, "text", MAX_TEXT)
    explanation = _text(item, "explanation", MAX_EXPLANATION)
    try:
        figures_in(text)
        figures_in(explanation)
    except FigureError as error:
        raise QuestionError(str(error)) from error

    cleaned = {"id": number, "kind": kind, "difficulty": difficulty, "text": text}
    answer = item.get("answer")
    if kind == "mcq":
        if isinstance(answer, bool) or answer not in (0, 1, 2, 3):
            raise QuestionError('"answer" must be 0, 1, 2 or 3: the position of the right option, counting from 0.')
        cleaned |= {"options": _options(item, 4, 4), "answer": answer}
    elif kind == "multi":
        options = _options(item, 4, 6)
        if (
            not isinstance(answer, list)
            or any(isinstance(place, bool) or not isinstance(place, int) or not 0 <= place < len(options) for place in answer)
            or sorted(set(answer)) != answer
        ):
            raise QuestionError('"answer" must be a list of the right options\' positions, counting from 0 and in rising order, such as [0, 2].')
        if not 2 <= len(answer) < len(options):
            raise QuestionError("A choose-all-that-apply question has at least two right options and at least one wrong one.")
        cleaned |= {"options": options, "answer": answer}
    elif kind == "tf":
        if not isinstance(answer, bool):
            raise QuestionError('"answer" must be true or false.')
        cleaned["answer"] = answer
    elif kind == "num":
        if isinstance(answer, bool) or not isinstance(answer, (int, float)):
            raise QuestionError('"answer" must be a number, written without quotes.')
        cleaned["answer"] = answer
        unit = _text(item, "unit", MAX_UNIT, required=False)
        if unit:
            cleaned["unit"] = unit
    elif kind == "order":
        cleaned["options"] = _options(item, 3, 6)  # written in the right order; the website shuffles them
    if kind in ("tf", "num", "order", "qa") and kind != "order" and "options" in item:
        raise QuestionError(f'A "{kind}" question has no "options".')
    if kind in ("order", "qa") and "answer" in item:
        raise QuestionError(f'A "{kind}" question has no "answer"' + (': its options are written in the right order.' if kind == "order" else ': its model answer goes in "explanation".'))
    if kind != "num" and "unit" in item:
        raise QuestionError('Only a "num" question has a "unit".')
    cleaned["explanation"] = explanation
    return cleaned
