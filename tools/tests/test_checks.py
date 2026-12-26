"""The rules a question must keep, and the shape counter behind the figure check."""

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from bank import QuestionError, clean_question  # noqa: E402
from figure_count import count_lines, count_rectangles, count_squares, count_triangles  # noqa: E402
from figures import figures_in  # noqa: E402
import double_check  # noqa: E402

GOOD = {
    "id": 1,
    "kind": "mcq",
    "difficulty": 2,
    "text": "What is $2^5$?",
    "options": ["16", "32", "64", "10"],
    "answer": 1,
    "explanation": "$2^5 = 2 \\times 2 \\times 2 \\times 2 \\times 2 = 32$.",
}
CARD = {"id": 2, "kind": "qa", "difficulty": 1, "text": "What is a deadlock?", "explanation": "Two or more threads each wait for a lock the other holds."}


def test_a_good_question_and_a_good_card_pass():
    assert clean_question(GOOD)["answer"] == 1
    assert "options" not in clean_question(CARD)


@pytest.mark.parametrize(
    "change, says",
    [
        ({"options": ["16", "32", "64"]}, "exactly four"),
        ({"options": ["16", "32", "32 ", "10"]}, "read the same"),
        ({"options": ["16", "32", "64", "None of the above"]}, "not allowed"),
        ({"options": ["16", "32", "64", "Both A and B"]}, "not allowed"),
        ({"answer": 4}, "0, 1, 2 or 3"),
        ({"answer": True}, "0, 1, 2 or 3"),
        ({"difficulty": 5}, "1, 2 or 3"),
        ({"id": 0}, "whole number"),
        ({"text": "What is $2^5?"}, "unclosed"),
        ({"explanation": ""}, "missing"),
        ({"subject": "aptitude"}, "Unknown field"),
        ({"kind": "essay"}, '"mcq" or "qa"'),
        ({"text": "Count them. [[fig 100 100: Z 1 2]]"}, "not a stroke"),
    ],
)
def test_a_broken_question_is_refused_with_a_reason(change, says):
    with pytest.raises(QuestionError, match=says):
        clean_question({**GOOD, **change})


def test_an_option_that_only_sounds_like_a_catch_all_is_allowed():
    clean_question({**GOOD, "options": ["Both of them lie", "Only the first lies", "Only the second lies", "Nobody lies"]})


def test_a_card_has_no_options():
    with pytest.raises(QuestionError, match="no \"options\""):
        clean_question({**CARD, "options": []})


MULTI = {"id": 3, "kind": "multi", "difficulty": 2, "text": "Which of these are stable sorts?", "options": ["Merge sort", "Quicksort", "Insertion sort", "Heapsort"], "answer": [0, 2], "explanation": "Merge and insertion sort keep equal keys in order."}
TF = {"id": 4, "kind": "tf", "difficulty": 1, "text": "A primary key column may hold NULL.", "answer": False, "explanation": "A primary key is NOT NULL by definition."}
NUM = {"id": 5, "kind": "num", "difficulty": 2, "text": "How many usable hosts does a /26 network have?", "answer": 62, "unit": "hosts", "explanation": "$2^6 - 2 = 62$."}
ORDER = {"id": 6, "kind": "order", "difficulty": 1, "text": "Put the steps of a TCP handshake in order.", "options": ["SYN", "SYN-ACK", "ACK"], "explanation": "The client opens, the server answers, the client confirms."}
CODE = {**GOOD, "text": "What does this print?\n```js\nconst price = `$${2 ** 5}`;\nconsole.log(price);\n```", "options": ["`$32`", "`32`", "`$${32}`", "`$25`"], "explanation": "The template gives a dollar sign, then 32."}


def test_the_other_kinds_pass():
    for item in (MULTI, TF, NUM, ORDER, CODE):
        clean_question(item)


@pytest.mark.parametrize(
    "item, says",
    [
        ({**MULTI, "answer": [2, 0]}, "rising order"),
        ({**MULTI, "answer": [1]}, "at least two"),
        ({**MULTI, "answer": [0, 1, 2, 3]}, "at least one wrong"),
        ({**TF, "answer": 1}, "true or false"),
        ({**TF, "options": ["True", "False"]}, "no \"options\""),
        ({**NUM, "answer": "62"}, "a number"),
        ({**ORDER, "answer": [0, 1, 2]}, "no \"answer\""),
        ({**ORDER, "options": ["SYN", "ACK"]}, "3 to 6"),
        ({**GOOD, "unit": "kg"}, "Only a \"num\""),
        ({**GOOD, "text": "What does this print?\n```js\nlet a = 1;"}, "not closed"),
        ({**GOOD, "text": "The cost is `x"}, "not closed"),
    ],
)
def test_the_other_kinds_are_refused_with_a_reason(item, says):
    with pytest.raises(QuestionError, match=says):
        clean_question(item)


def test_shapes_are_counted_with_the_big_ones():
    (grid,) = figures_in("[[fig 100 100: R 0 0 100 100; L 50 0 50 100; L 0 50 100 50]]")
    assert count_squares(grid) == 5
    assert count_rectangles(grid) == 9
    assert count_lines(grid) == 6
    (split,) = figures_in("[[fig 200 160: P 100 20 20 140 180 140; L 100 20 100 140]]")
    assert count_triangles(split) == 3


def test_a_second_answer_is_compared_for_every_kind():
    order = {**ORDER, "options": ["SYN", "SYN-ACK", "ACK", "FIN"]}
    assert double_check.same(GOOD, "B") and not double_check.same(GOOD, "C") and not double_check.same(GOOD, "B, C")
    assert double_check.same(MULTI, "C, A") and not double_check.same(MULTI, "A") and not double_check.same(MULTI, "A, B, C")
    assert double_check.same(TF, "F") and double_check.same(TF, "false") and not double_check.same(TF, "T")
    assert double_check.same(NUM, "62") and double_check.same(NUM, "62.0 hosts") and not double_check.same(NUM, "64") and not double_check.same(NUM, "many")
    shown = double_check.shown_order(order)
    assert shown != [0, 1, 2, 3] and sorted(shown) == [0, 1, 2, 3]
    right = ", ".join("ABCD"[shown.index(place)] for place in range(4))
    assert double_check.same(order, right) and not double_check.same(order, ", ".join(reversed(right.split(", "))))
