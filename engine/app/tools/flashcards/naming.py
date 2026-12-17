"""What a deck is called (#1039).

Its own module because both `service` and `catalogue` need it, and `catalogue` may not import
`service` — browsing a shelf must not be able to reach anything that generates, and there is a
test asserting exactly that. A pure string helper is safe for both.
"""

from __future__ import annotations

import re

#: A leading ordering prefix on a hub topic name: "3. ", "2) ", "03 - ", "1.17 ", "6.1 ".
#:
#: The multi-level forms are why this was rewritten (#1104). The first pattern wanted a
#: separator *followed by whitespace*, which "1.17 Exact Calculations" does not have — the dot is
#: between two digits, so the match failed and 91 GCSE topics kept their numbering while the
#: 1,603 single-level ones lost theirs.
#:
#: So the number itself may be multi-level, and the trailing separator is optional: what marks a
#: prefix is a run of digits and dots with whitespace after it.
#:
#: A digit still only starts a prefix when whitespace follows, so "2D shapes" keeps its 2. A name
#: that is nothing but a number keeps it too — see `strip_ordering`.
_ORDERING_PREFIX = re.compile(r"^\s*\d{1,3}(?:\.\d{1,3})*\s*[.)\-:]?\s+")


def strip_ordering(name: str) -> str:
    """The topic's name without the position it happens to sit at in its unit.

    The number orders topics inside a unit, where it means something. On a shelf of decks drawn
    from the whole curriculum it is noise — five decks in a row starting with different digits
    read as a ranking rather than as five topics.

    Only the prefix goes. A name that is nothing but a number keeps it, because the alternative
    is a deck with no title at all.
    """
    stripped = _ORDERING_PREFIX.sub("", name or "").strip()
    return stripped or (name or "").strip()
