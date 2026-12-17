"""The picture contract (#911).

Three questions reached a live Year 1-2 quiz asking a child to count stars, compare groups and
pick a picture, with nothing drawn on the screen. Each test here is one of those, written as the
model wrote it, and the assertion is that it never gets out of the engine again.
"""

from __future__ import annotations

from typing import Any

from app.tools.skill_quest_quiz import service
from app.tools.skill_quest_quiz.schemas import QuizQuestion
from app.tools.skill_quest_quiz.visuals import demands_visual

KS1 = {"key_stage": "KS1", "is_maths": True}


def counting(**overrides: Any) -> dict[str, Any]:
    """ "How many stars can you see?" — screenshot three, as it actually shipped."""
    base: dict[str, Any] = {
        "id": "q1",
        "type": "mcq",
        "stem": "How many stars can you see?",
        "options": ["9", "8", "7", "6"],
        "correctIndex": 1,
        "answer": "8",
        "marks": 1,
        "difficulty": "foundation",
        "explanation": "There are 8 stars. Count them one by one.",
        "visual": {
            "renderType": "counting_objects",
            "object": "star",
            "count": 8,
            "columns": 4,
        },
    }
    base.update(overrides)
    return base


def groups(**overrides: Any) -> dict[str, Any]:
    """ "Which group has fewer items?" — screenshot two."""
    base: dict[str, Any] = {
        "id": "q2",
        "type": "mcq",
        "stem": "Which group has fewer items?",
        "options": ["Group A", "Group C", "Group D", "Group B"],
        "correctIndex": 2,
        "answer": "Group D",
        "marks": 1,
        "difficulty": "foundation",
        "explanation": "Group D has 3 and the others have more.",
        "visual": {
            "renderType": "compare_groups",
            "object": "circle",
            "groupLabels": ["Group A", "Group C", "Group D", "Group B"],
            "groupCounts": [6, 5, 3, 7],
        },
    }
    base.update(overrides)
    return base


def picture(**overrides: Any) -> dict[str, Any]:
    """ "Which picture shows exactly 6 circles?" — screenshot one."""
    base: dict[str, Any] = {
        "id": "q3",
        "type": "mcq",
        "stem": "Which picture shows exactly 6 circles?",
        "options": ["Picture B", "Picture C", "Picture A", "Picture D"],
        "correctIndex": 0,
        "answer": "Picture B",
        "marks": 1,
        "difficulty": "foundation",
        "explanation": "Picture B has 6 circles.",
        "optionCounts": [6, 4, 5, 7],
        "optionObject": "circle",
    }
    base.update(overrides)
    return base


def codes(*questions: dict[str, Any]) -> set[tuple[str, str]]:
    parsed = [QuizQuestion.model_validate(q) for q in questions]
    return {(f.item_ref or "", f.code) for f in service.validate(parsed, **KS1)}


# --- a question that promises a picture must ship one --------------------------------------


def test_the_three_questions_that_shipped_without_a_picture_are_now_blocked() -> None:
    found = codes(
        counting(id="stars", visual=None),
        groups(id="groups", visual=None),
        picture(id="pictures", optionCounts=[]),
    )
    assert ("stars", "MISSING_VISUAL") in found
    assert ("groups", "MISSING_VISUAL") in found
    assert ("pictures", "MISSING_VISUAL") in found


def test_the_same_questions_pass_once_the_picture_is_there() -> None:
    assert codes(counting(), groups(), picture()) == set()


def test_a_question_that_needs_no_picture_is_left_alone() -> None:
    plain = counting(
        id="plain",
        stem="What is 3 add 4?",
        options=["6", "7", "8", "9"],
        correctIndex=1,
        answer="7",
        expression="3+4",
        explanation="3 and 4 more makes 7.",
        visual=None,
    )
    assert codes(plain) == set()


# --- the answer is worked out from the picture, not taken from the key ----------------------


def test_a_count_that_disagrees_with_the_answer_is_blocked() -> None:
    # The brief's example: the question draws eight stars and the key says nine.
    wrong = counting(id="nine", correctIndex=0, answer="9")
    assert ("nine", "VISUAL_ANSWER_MISMATCH") in codes(wrong)


def test_a_counting_question_answered_in_words_is_blocked() -> None:
    worded = counting(
        id="worded",
        options=["nine stars", "eight stars", "seven stars", "six stars"],
        correctIndex=1,
        answer="eight stars",
    )
    assert ("worded", "VISUAL_ANSWER_NOT_A_NUMBER") in codes(worded)


def test_an_empty_picture_is_blocked() -> None:
    empty = counting(id="empty", visual={"renderType": "counting_objects", "count": 0})
    assert ("empty", "VISUAL_EMPTY") in codes(empty)


# --- comparisons -----------------------------------------------------------------------------


def test_the_smaller_group_is_derived_rather_than_believed() -> None:
    # Group D has 3, the fewest — so naming Group A is wrong however confidently it is said.
    wrong = groups(id="wrong-group", correctIndex=0, answer="Group A")
    assert ("wrong-group", "VISUAL_ANSWER_MISMATCH") in codes(wrong)


def test_two_groups_the_same_size_have_no_answer() -> None:
    tied = groups(id="tied", visual={**groups()["visual"], "groupCounts": [3, 5, 3, 7]})
    assert ("tied", "VISUAL_TIE") in codes(tied)


def test_a_comparison_that_asks_for_neither_more_nor_fewer_is_blocked() -> None:
    vague = groups(id="vague", stem="Which group is the odd one out?")
    assert ("vague", "VISUAL_COMPARISON_UNCLEAR") in codes(vague)


def test_a_group_label_the_options_do_not_use_is_caught() -> None:
    mismatched = groups(
        id="mislabelled",
        visual={**groups()["visual"], "groupLabels": ["Set A", "Set C", "Set D", "Set B"]},
    )
    assert ("mislabelled", "VISUAL_ANSWER_MISMATCH") in codes(mismatched)


# --- one picture per option --------------------------------------------------------------------


def test_the_picture_with_the_right_count_must_be_the_one_marked_correct() -> None:
    wrong = picture(id="off-by-one", correctIndex=3, answer="Picture D")
    assert ("off-by-one", "VISUAL_ANSWER_MISMATCH") in codes(wrong)


def test_no_picture_showing_the_number_asked_for_is_blocked() -> None:
    missing = picture(id="absent", optionCounts=[4, 5, 7, 8])
    assert ("absent", "VISUAL_ANSWER_MISSING") in codes(missing)


def test_two_option_pictures_showing_the_same_count_are_blocked() -> None:
    duplicated = picture(id="twice", optionCounts=[6, 6, 5, 7])
    assert ("twice", "VISUAL_TIE") in codes(duplicated)


def test_one_picture_per_option_or_none() -> None:
    short = picture(id="short", optionCounts=[6, 4])
    assert ("short", "OPTION_VISUALS_MALFORMED") in codes(short)


# --- the stem test itself ------------------------------------------------------------------


def test_what_counts_as_promising_a_picture() -> None:
    for stem in [
        "How many stars can you see?",
        "How many apples are there?",
        "Which picture shows exactly 6 circles?",
        "Which group has fewer items?",
        "Look at the shapes. Which one is a triangle?",
        "Count the counters in the box.",
        "What number is shown below?",
    ]:
        assert demands_visual(stem), stem

    for stem in [
        "What is 3 add 4?",
        "Which word is a noun?",
        "How many days are there in a week?",
        "What is a quarter of 12?",
    ]:
        assert not demands_visual(stem), stem


def test_a_question_that_points_at_the_end_still_promises_a_picture() -> None:
    """"Which coin is this?" points just as hard as "Name this shape." (#1118).

    The pattern wanted a noun *after* the pointing word, so a question with the noun in front of
    the verb slipped past it completely — which is how a KS1 flashcard deck shipped "Which coin
    is this?" over three coloured dots with no coin anywhere on the card.
    """
    for stem in [
        "Which coin is this?",
        "Which note is this?",
        "What is this?",
        "What are these?",
        "Which animal is this?",
        "Name this coin.",
    ]:
        assert demands_visual(stem), stem

    """
    Still narrow. These keep a word after the pointing one, and none of them asks the learner to
    look at anything — a check that fired on all of them would push the model away from perfectly
    good recall questions.
    """
    for stem in [
        "Which coin is worth five pence?",
        "What is this called in French?",
        "Is this a prime number?",
        "What is this number rounded to the nearest ten?",
        "Which of these is a mammal?",
    ]:
        assert not demands_visual(stem), stem
