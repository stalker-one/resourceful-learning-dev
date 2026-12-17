"""The readers that turn the hub's published files into words (#399).

Every case builds a real file in memory — a real zip-based deck, a real document, a real PDF —
because the bugs worth catching here are all about container shapes: a group shape nested in a
slide, a table interleaved with paragraphs, a legacy binary format wearing a modern extension.
A mocked parser would pass all of them while the live hub failed.
"""

from __future__ import annotations

import io

import pytest

from app.hub.extract import UnsupportedDocument, extract_text, format_of

# --- Which reader handles what -------------------------------------------------------------


@pytest.mark.parametrize(
    ("url", "expected"),
    [
        ("https://hub/x/lesson.pptx", "pptx"),
        ("https://hub/x/lesson.PPTX", "pptx"),
        ("https://hub/x/sheet.docx", "docx"),
        ("https://hub/x/paper.pdf", "pdf"),
        ("https://hub/x/notes.md", "text"),
        ("https://hub/x/data.csv", "text"),
        # A signed storage url carries the extension before the query string.
        ("https://hub/x/lesson.pptx?token=abc&expires=1", "pptx"),
        ("https://hub/x/clip.mp4", None),
        ("https://hub/x/picture.png", None),
        ("https://youtube.com/watch?v=abc", None),
    ],
)
def test_the_url_decides_which_reader_runs(url: str, expected: str | None) -> None:
    assert format_of(url) == expected


def test_a_format_with_no_reader_is_refused_rather_than_guessed() -> None:
    with pytest.raises(UnsupportedDocument):
        extract_text(b"\x00\x01binary", "https://hub/x/clip.mp4")


# --- PowerPoint ----------------------------------------------------------------------------


def _deck(slides: list[list[str]], notes: str | None = None) -> bytes:
    from pptx import Presentation
    from pptx.util import Inches

    deck = Presentation()
    blank = deck.slide_layouts[6]
    for lines in slides:
        slide = deck.slides.add_slide(blank)
        box = slide.shapes.add_textbox(Inches(1), Inches(1), Inches(6), Inches(3))
        frame = box.text_frame
        frame.text = lines[0]
        for line in lines[1:]:
            frame.add_paragraph().text = line
        if notes is not None:
            slide.notes_slide.notes_text_frame.text = notes
    buffer = io.BytesIO()
    deck.save(buffer)
    return buffer.getvalue()


def test_slide_text_comes_back_in_order_with_its_slide_number() -> None:
    text = extract_text(
        _deck([["Alkanes", "Single bonds only"], ["Alkenes", "One double bond"]]),
        "https://hub/x/lesson.pptx",
    )
    assert "Slide 1: Alkanes" in text
    assert "Single bonds only" in text
    assert "Slide 2: Alkenes" in text
    assert text.index("Alkanes") < text.index("Alkenes")


def test_speaker_notes_are_read_because_that_is_where_the_explanation_is() -> None:
    text = extract_text(
        _deck([["Alkenes"]], notes="Ask the class why the double bond is reactive"),
        "https://hub/x/lesson.pptx",
    )
    assert "Notes: Ask the class why the double bond is reactive" in text


def test_a_table_on_a_slide_keeps_its_rows() -> None:
    from pptx import Presentation
    from pptx.util import Inches

    deck = Presentation()
    slide = deck.slides.add_slide(deck.slide_layouts[6])
    table = slide.shapes.add_table(2, 2, Inches(1), Inches(1), Inches(4), Inches(1)).table
    table.cell(0, 0).text = "Name"
    table.cell(0, 1).text = "Formula"
    table.cell(1, 0).text = "Methane"
    table.cell(1, 1).text = "CH4"
    buffer = io.BytesIO()
    deck.save(buffer)

    text = extract_text(buffer.getvalue(), "https://hub/x/lesson.pptx")
    assert "Name | Formula" in text
    assert "Methane | CH4" in text


def test_a_deck_of_nothing_but_pictures_reads_as_empty_not_as_an_error() -> None:
    from pptx import Presentation

    deck = Presentation()
    deck.slides.add_slide(deck.slide_layouts[6])
    buffer = io.BytesIO()
    deck.save(buffer)
    # Empty is the honest answer, and the caller records it as unsupported rather than retrying.
    assert extract_text(buffer.getvalue(), "https://hub/x/lesson.pptx") == ""


# --- Word ----------------------------------------------------------------------------------


def test_word_paragraphs_and_tables_come_back_in_document_order() -> None:
    from docx import Document

    document = Document()
    document.add_paragraph("Complete the table below.")
    table = document.add_table(rows=2, cols=2)
    table.cell(0, 0).text = "Alkane"
    table.cell(0, 1).text = "Formula"
    table.cell(1, 0).text = "Ethane"
    table.cell(1, 1).text = ""
    document.add_paragraph("Now draw the structure.")
    buffer = io.BytesIO()
    document.save(buffer)

    text = extract_text(buffer.getvalue(), "https://hub/x/sheet.docx")
    # The instruction, then the table it refers to, then the next instruction. python-docx
    # exposes paragraphs and tables as separate lists, which would put the table last.
    assert text.index("Complete the table") < text.index("Alkane | Formula")
    assert text.index("Alkane | Formula") < text.index("Now draw the structure")
    assert "Ethane |" in text


def test_a_blank_paragraph_does_not_become_a_blank_line_in_a_chunk() -> None:
    from docx import Document

    document = Document()
    document.add_paragraph("One")
    document.add_paragraph("")
    document.add_paragraph("   ")
    document.add_paragraph("Two")
    buffer = io.BytesIO()
    document.save(buffer)

    assert extract_text(buffer.getvalue(), "https://hub/x/sheet.docx") == "One\nTwo"


# --- Containers that only look like the ones we can read -----------------------------------


def test_a_legacy_binary_ppt_is_refused_rather_than_crashing_the_zip_reader() -> None:
    # Office 97-2003 is an OLE compound file; .ppt and .pptx share an extension prefix but
    # nothing else, and the modern reader raises a bare exception on it.
    ole = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1" + b"\x00" * 64
    with pytest.raises(UnsupportedDocument):
        extract_text(ole, "https://hub/x/old-lesson.ppt")


def test_an_html_error_page_served_as_a_docx_is_refused() -> None:
    # A storage url whose token has expired answers 200 with HTML often enough to matter.
    with pytest.raises(UnsupportedDocument):
        extract_text(b"<!doctype html><title>Access denied</title>", "https://hub/x/sheet.docx")


def test_a_truncated_download_is_refused_rather_than_half_read() -> None:
    deck = _deck([["Alkanes"]])
    with pytest.raises(Exception):  # noqa: B017 - any failure is recorded, none escapes
        extract_text(deck[: len(deck) // 2], "https://hub/x/lesson.pptx")


# --- Plain text ----------------------------------------------------------------------------


def test_text_files_are_decoded_leniently_rather_than_failing_on_one_bad_byte() -> None:
    text = extract_text("Alkanes and alkenes\xe9".encode("latin-1"), "https://hub/x/notes.md")
    assert text.startswith("Alkanes and alkenes")


# --- Chunking -------------------------------------------------------------------------------


def test_a_deck_is_chunked_at_its_slide_breaks() -> None:
    from app.hub.resources import chunk

    deck = "\n\n".join(f"Slide {n}: " + "word " * 60 for n in range(1, 8))
    pieces = chunk(deck)
    assert len(pieces) > 1
    # Every piece starts at a slide, because slides are separated by a blank line.
    assert all(piece.startswith("Slide ") for piece in pieces), pieces


def test_a_word_document_breaks_at_a_line_rather_than_mid_sentence() -> None:
    from app.hub.resources import chunk

    # python-docx output is single-newline separated: there is no blank line to break at, and
    # before the single-newline fallback every window split in the middle of a word.
    document = "\n".join(f"Question {n}: name the alkane with {n} carbon atoms." for n in range(60))
    pieces = chunk(document)
    assert len(pieces) > 1
    assert all(piece.startswith("Question ") for piece in pieces), [p[:40] for p in pieces]


def test_chunking_always_terminates_on_text_with_no_boundaries_at_all() -> None:
    from app.hub.resources import CHUNK_CHARS, chunk

    pieces = chunk("x" * (CHUNK_CHARS * 3))
    assert 3 <= len(pieces) <= 5


# --- Re-reading when the readers change -----------------------------------------------------


def test_the_extractor_version_is_stamped_so_a_new_reader_re_indexes() -> None:
    """A file is only `unsupported` relative to the readers that looked at it (#399).

    The first build read PDFs alone and wrote off 89 of the hub's first hundred resources as
    unsupported. Without a version on the row, the Office readers landing would not have
    revisited any of them.
    """
    from app.hub.extract import EXTRACTOR_VERSION

    assert EXTRACTOR_VERSION >= 1
    # Every format the readers handle must be reachable from a url, or the version cannot help.
    assert {format_of(u) for u in ("a.pptx", "a.docx", "a.pdf", "a.md")} == {
        "pptx",
        "docx",
        "pdf",
        "text",
    }


def test_invisible_characters_from_office_exports_are_dropped() -> None:
    from app.hub.resources import chunk

    # Recorded from a live hub worksheet: Word scatters zero-width spaces between every field.
    zwsp, nbsp = chr(0x200B), chr(0x00A0)
    noisy = f"Name:{zwsp} Date:{nbsp} " + zwsp.join(["The 5 times table."] * 20)
    pieces = chunk(noisy)
    assert pieces
    assert zwsp not in pieces[0]
    assert nbsp not in pieces[0]
