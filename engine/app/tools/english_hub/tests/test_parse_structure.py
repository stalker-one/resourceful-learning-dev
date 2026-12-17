"""Acts and scenes come out as the text has them (#1134).

Imports showed Romeo and Juliet as 27 one-scene acts and An Inspector Calls with "Act 1" three
times: a repeated ACT heading opened a new act every time, and "ACT 1 · SCENE 2" lost its scene.
"""

from app.tools.english_hub.parse import parse_play


def outline(text: str) -> list[tuple[str, list[str]]]:
    parsed = parse_play(text)
    return [(part.label, [scene.label for scene in part.scenes]) for part in parsed.parts]


ROMEO = """
Contents
ACT 1
ACT 2

THE PROLOGUE
CHORUS
Two households, both alike in dignity,
In fair Verona, where we lay our scene,

ACT 1 · SCENE 1 — Capulet Servants Brawl
SAMPSON
Gregory, on my word, we'll not carry coals.
GREGORY
No, for then we should be colliers.

ACT 1 · SCENE 2 — Paris and Capulet
CAPULET
But Montague is bound as well as I,

ACT 1
SCENE 3. A room in Capulet's house.
NURSE
Now, by my maidenhead at twelve year old,

ACT 2
PROLOGUE
CHORUS
Now old desire doth in his deathbed lie,

ACT 2 · SCENE 1
ROMEO
Can I go forward when my heart is here?
"""


def test_romeo_and_juliet_keeps_its_acts_and_scenes_and_puts_the_prologue_first():
    assert outline(ROMEO) == [
        ("Act 1", ["Prologue", "Scene 1", "Scene 2", "Scene 3"]),
        ("Act 2", ["Prologue", "Scene 1"]),
    ]
    parsed = parse_play(ROMEO)
    act_one = parsed.parts[0]
    assert [s.key for s in act_one.scenes] == ["1-prologue", "1-1", "1-2", "1-3"]
    assert act_one.scenes[1].title == "Capulet Servants Brawl"


INSPECTOR = """
ACT ONE
The dining-room of a fairly large suburban house.
BIRLING
Giving us the port, Edna? That's right.

ACT 1 — The Inspector Arrives
EDNA
Please, sir, an inspector's called.

ACT 1 — Sheila's Story
SHEILA
I went to the manager at Milwards.

ACT TWO
GERALD
Well, Inspector, I think Miss Birling ought to be excused.

ACT 2 — Mrs Birling
MRS BIRLING
I did nothing I'm ashamed of.

ACT THREE
ERIC
You know, don't you?
"""


def test_an_act_only_play_has_three_acts_read_in_parts():
    assert outline(INSPECTOR) == [
        ("Act 1", ["Part 1", "Part 2", "Part 3"]),
        ("Act 2", ["Part 1", "Part 2"]),
        ("Act 3", ["Scene 1"]),
    ]
    assert parse_play(INSPECTOR).parts[0].scenes[1].title == "The Inspector Arrives"


def test_a_running_act_header_does_not_split_a_scene():
    text = """
ACT 1
SCENE 1
MACBETH
So foul and fair a day I have not seen.
ACT 1
BANQUO
How far is't called to Forres?
SCENE 2
DUNCAN
What bloody man is that?
"""
    parsed = parse_play(text)
    assert outline(text) == [("Act 1", ["Scene 1", "Scene 2"])]
    assert [line.text for line in parsed.parts[0].scenes[0].lines] == [
        "So foul and fair a day I have not seen.",
        "How far is't called to Forres?",
    ]


def test_a_chorus_before_the_first_scene_is_not_a_second_scene_one():
    text = """
ACT 4
CHORUS
Thus with imagined wing our swift scene flies.
SCENE 1
KING
Gloucester, 'tis true that we are in great danger.
"""
    assert outline(text) == [("Act 4", ["Opening", "Scene 1"])]
