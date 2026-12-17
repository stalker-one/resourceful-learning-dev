"""Build the Grade Target calculator's data from the exam boards' own grade boundary files (#1205).

    python scripts/grade-boundaries/import_boundaries.py [--sources DIR] [--download]

`--download` fetches every file in sources.json into DIR (default: scripts/grade-boundaries/.sources,
which git ignores). Then each board's files are read into one shape and written, one file per board,
qualification and year, to server/data/grade-boundaries/. A summary of anything that did
not check out is printed at the end; nothing is guessed silently.

Needs: pypdf, cryptography (Pearson's PDFs are encrypted) and openpyxl.

The shape, per specification and tier:

    { tier: 'F' | 'H' | null, max, boundaries: { grade: mark },
      components: [{ code, name, max, scaledMax?, boundaries }],
      routes: [{ components: [code], max, boundaries }],   # the combinations of papers a learner can sit
      slots: [[code]]?,                                     # when there are too many to list: one of each
      estimate: bool }                                      # papers do not add up to the subject total

Boundaries are the minimum mark for each grade. The subject boundary decides the grade; component
boundaries are the boards' "notional" ones, for illustration (AQA, OCR and Pearson all say so).
"""

from __future__ import annotations

import argparse
import itertools
import json
import math
import re
import sys
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
OUT = ROOT / "server" / "data" / "grade-boundaries"

SCALES = {
    "gcse": ["9", "8", "7", "6", "5", "4", "3", "2", "1"],
    "double": [
        "9-9",
        "9-8",
        "8-8",
        "8-7",
        "7-7",
        "7-6",
        "6-6",
        "6-5",
        "5-5",
        "5-4",
        "4-4",
        "4-3",
        "3-3",
        "3-2",
        "2-2",
        "2-1",
        "1-1",
    ],
    "a-level": ["A*", "A", "B", "C", "D", "E"],
    "as": ["A", "B", "C", "D", "E"],
}
MAX_ROUTES = 120
problems: list[str] = []


# ---------------------------------------------------------------------------------------- helpers


def num(value):
    if value is None:
        return None
    text = str(value).strip()
    if text in ("", "-", "n/a", "N/A", "–"):
        return None
    try:
        number = float(text)
    except ValueError:
        return None
    return int(number) if number.is_integer() else round(number, 2)


SMALL = {
    "and",
    "of",
    "the",
    "in",
    "for",
    "with",
    "to",
    "a",
    "an",
    "on",
    "or",
    "from",
    "by",
}
KEEP_UPPER = {
    "AS",
    "ICT",
    "PE",
    "RS",
    "NEA",
    "IT",
    "UK",
    "USA",
    "DT",
    "II",
    "III",
    "IV",
    "PFO",
    "C#",
    "VB.NET",
    "GB",
    "EU",
    "US",
}


def title_case(text: str) -> str:
    """AQA writes titles in capitals: MATHEMATICS PAPER 1 TIER F -> Mathematics Paper 1 Tier F."""
    words = []
    for index, word in enumerate(text.strip().split()):
        bare = word.strip("(),:")
        if bare.upper() in KEEP_UPPER or any(ch.isdigit() for ch in bare):
            words.append(word)
        elif (
            index > 0
            and bare.lower() in SMALL
            and not (len(bare) == 1 and index == len(text.split()) - 1)
        ):
            words.append(word.lower())
        else:
            words.append(
                "-".join(
                    re.sub(r"[a-z]", lambda m: m.group().upper(), part.lower(), count=1)
                    for part in word.split("-")
                )
            )
    return " ".join(words)


def scale_for(count: int, qualification: str) -> str:
    if count >= 12 and qualification == "gcse":
        return "double"
    return {"gcse": "gcse", "as": "as", "a-level": "a-level"}[qualification]


def to_boundaries(values: list, scale: str, tier: str | None) -> dict:
    """Marks in grade order. A board that leaves out the grades a tier cannot give is lined up by tier."""
    grades = SCALES[scale]
    present = [num(v) for v in values]
    if len(present) == len(grades):
        pairs = zip(grades, present)
    elif tier == "F":
        pairs = zip(grades[-len(present) :], present)
    elif tier == "H":
        pairs = zip(grades[: len(present)], present)
    else:
        # A board that does not say the tier: five or fewer marks are a Foundation row, more a Higher.
        pairs = (
            zip(grades[-len(present) :], present)
            if len(present) <= 5
            else zip(grades[: len(present)], present)
        )
    return {grade: mark for grade, mark in pairs if mark is not None}


def check_order(label: str, boundaries: dict, scale: str) -> None:
    marks = [boundaries[g] for g in SCALES[scale] if g in boundaries]
    if any(a < b for a, b in itertools.pairwise(marks)):
        problems.append(f"{label}: boundaries are not in order {boundaries}")


def effective_max(component: dict) -> float:
    return component.get("scaledMax") or component["max"]


def whole_course(tier: dict) -> None:
    """A course the board lists no papers for is one total, which is still enough to work with."""
    tier["components"] = [
        {
            "code": "total",
            "name": "Whole course",
            "max": tier["max"],
            "boundaries": dict(tier["boundaries"]),
        }
    ]


def build_routes(tier: dict, explicit: list | None = None) -> None:
    """The combinations of papers a learner can sit, and whether they add up to the subject total.

    `slots` says it generally: from each slot a learner sits `choose` of the papers listed. `routes`
    spells the combinations out when there are few enough, each with its subject boundaries (OCR
    sets some per combination).
    """
    if not tier["components"]:
        whole_course(tier)
    comps = tier["components"]
    total = tier["max"]
    by_code = {c["code"]: c for c in comps}
    labelled = tier.pop("slotsFromLabel", None)
    if (
        labelled
        and abs(sum(effective_max(by_code[s_["from"][0]]) for s_ in labelled) - total)
        < 0.51
    ):
        # OCR named the choices: "Y100 + (Y101 to Y112) + ...".
        tier["slots"] = labelled
        count = math.prod(len(s_["from"]) for s_ in labelled)
        tier["routes"] = (
            [
                {
                    "components": list(combo),
                    "max": total,
                    "boundaries": tier["boundaries"],
                }
                for combo in itertools.product(*[s_["from"] for s_ in labelled])
            ]
            if count <= MAX_ROUTES
            else []
        )
    elif explicit:
        tier["routes"] = explicit
        tier["slots"] = None
    elif abs(sum(effective_max(c) for c in comps) - total) < 0.51:
        tier["slots"] = [{"choose": 1, "from": [c["code"]]} for c in comps]
        tier["routes"] = [
            {
                "components": [c["code"] for c in comps],
                "max": total,
                "boundaries": tier["boundaries"],
            }
        ]
    else:
        # Option papers: codes that differ only in a trailing letter ("8525/1A", "8525/1B", or
        # "8145/1A/A", "8145/1A/B") with the same maximum are one slot, and a learner sits one of
        # them. If that still does not add up, papers of one maximum left on their own are pooled
        # and a learner sits as many of them as the total needs ("two religions of seven").
        groups: dict[str, list] = {}
        for c in comps:
            core = re.sub(r"(?<=\d)[FH]$", "", c["code"])
            stem = re.sub(r"/([0-9]+[A-Z]?)/[A-Z]$", lambda m: f"/{m.group(1)}/?", core)
            stem = re.sub(r"(?<=\d)[A-Z]$", "", stem)
            groups.setdefault(f"{stem}|{effective_max(c)}", []).append(c["code"])
        slots = [{"choose": 1, "from": g} for g in groups.values()]
        slot_total = lambda: sum(
            s["choose"] * effective_max(by_code[s["from"][0]]) for s in slots
        )
        if abs(slot_total() - total) >= 0.51:
            # A learner may sit more than one paper of a group ("two of 3D, 3M and 3S"); an
            # option code then names which ("DS": 3D and 3S).
            for group in [g for g in slots if len(g["from"]) > 1]:
                need = (
                    total - slot_total() + effective_max(by_code[group["from"][0]])
                ) / effective_max(by_code[group["from"][0]])
                if abs(need - round(need)) < 0.01 and 1 < round(need) <= len(
                    group["from"]
                ):
                    group["choose"] = round(need)
                    named = [
                        c
                        for c in group["from"]
                        if tier.get("option") and c[-1] in tier["option"]
                    ]
                    if len(named) == group["choose"]:
                        group["from"] = named
                    break
        if abs(slot_total() - total) >= 0.51:
            singles: dict = {}
            for s_ in [s_ for s_ in slots if len(s_["from"]) == 1]:
                singles.setdefault(effective_max(by_code[s_["from"][0]]), []).append(s_)
            kept = [s_ for s_ in slots if len(s_["from"]) > 1]
            fixed = sum(effective_max(by_code[s_["from"][0]]) for s_ in kept)
            pooled = []
            for mark, members in singles.items():
                pooled.append(
                    {
                        "choose": len(members),
                        "from": [m["from"][0] for m in members],
                        "max": mark,
                    }
                )
            # Try reducing one pool so the total comes out right.
            for pool in pooled:
                others = fixed + sum(
                    p["choose"] * p["max"] for p in pooled if p is not pool
                )
                need = (total - others) / pool["max"]
                if abs(need - round(need)) < 0.01 and 1 <= round(need) < len(
                    pool["from"]
                ):
                    pool["choose"] = round(need)
                    break
            slots = kept + [{"choose": p["choose"], "from": p["from"]} for p in pooled]
        if abs(slot_total() - total) < 0.51:
            tier["slots"] = slots
            count = 1
            for s_ in slots:
                count *= math.comb(len(s_["from"]), s_["choose"])
            if count <= MAX_ROUTES:
                choices = [
                    list(itertools.combinations(s_["from"], s_["choose"]))
                    for s_ in slots
                ]
                tier["routes"] = [
                    {
                        "components": [code for part in combo for code in part],
                        "max": total,
                        "boundaries": tier["boundaries"],
                    }
                    for combo in itertools.product(*choices)
                ]
            else:
                tier["routes"] = []
        else:
            tier["slots"] = [{"choose": 1, "from": [c["code"]]} for c in comps]
            tier["routes"] = [
                {
                    "components": [c["code"] for c in comps],
                    "max": total,
                    "boundaries": tier["boundaries"],
                }
            ]
            tier["estimate"] = True
    for route in tier["routes"]:
        papers = [c for c in comps if c["code"] in route["components"]]
        if abs(sum(effective_max(c) for c in papers) - route["max"]) > 0.51:
            route["estimate"] = True
            tier["estimate"] = True
    tier.setdefault("estimate", False)


def spec_record(code, title, scale, tiers) -> dict:
    return {"code": code, "title": title, "scale": scale, "tiers": tiers}


# --------------------------------------------------------------------------------------------- AQA


def read_aqa(path: Path, qualification: str) -> list[dict]:
    import openpyxl

    book = openpyxl.load_workbook(path, data_only=True)
    subjects: dict[str, dict] = {}
    for sheet in book.worksheets:
        name = sheet.title.lower()
        rows = [list(r) for r in sheet.iter_rows(values_only=True)]
        if "component" in name:
            continue
        for row in rows:
            code = str(row[0]).strip() if row[0] is not None else ""
            if not re.fullmatch(r"\d{4}[A-Z]{0,2}", code) or num(row[2]) is None:
                continue
            values = [v for v in row[3:] if v is not None]
            suffix = code[4:]
            tier = suffix if suffix in ("F", "H") and "TIER" in str(row[1]) else None
            # History and Religious Studies set a subject boundary for each entry option.
            option = suffix if suffix and not tier else None
            base = code[:4]
            title = re.sub(r"\s+TIER [FH]$", "", str(row[1]).strip())
            if option:
                title = re.sub(rf"\s+(OPT(ION)?\s+)?{option}$", "", title)
            scale = (
                scale_for(len(values), qualification)
                if "double" in name
                else {"gcse": "gcse", "as": "as", "a-level": "a-level"}[qualification]
            )
            spec = subjects.setdefault(
                base,
                {"code": base, "title": title_case(title), "scale": scale, "tiers": []},
            )
            spec["tiers"].append(
                {
                    "tier": tier,
                    "option": option,
                    "max": num(row[2]),
                    "boundaries": to_boundaries(values, scale, tier),
                    "components": [],
                }
            )

    comp_sheet = next(s for s in book.worksheets if "component" in s.title.lower())
    current = None
    last = None
    for row in comp_sheet.iter_rows(values_only=True):
        row = list(row)
        if row[0] is not None and re.fullmatch(r"\d{4}", str(row[0]).strip()):
            current = str(row[0]).strip()
        code = str(row[2]).strip() if len(row) > 2 and row[2] is not None else ""
        if not current or not code.startswith(current) or num(row[4]) is None:
            continue
        values = [v for v in row[5:] if v is not None]
        spec = subjects.get(current)
        if not spec:
            problems.append(f"AQA {path.name}: component {code} has no subject row")
            continue
        if last and last["code"] == code:
            # The scaled row: the same paper again, marks multiplied up to its share of the total.
            last["scaledMax"] = num(row[4])
            continue
        cname = str(row[3]).strip()
        tier = None
        if re.search(r"TIER ([FH])\b", cname):
            tier = re.search(r"TIER ([FH])\b", cname).group(1)
        elif re.search(r"\d[FH]$", code):
            tier = code[-1]
        cname = re.sub(r"\s+TIER [FH]$", "", cname)
        record = {
            "code": code,
            "name": title_case(cname),
            "max": num(row[4]),
            "boundaries": to_boundaries(values, spec["scale"], tier),
        }
        targets = [
            t for t in spec["tiers"] if tier is None or t["tier"] in (tier, None)
        ]
        for t in targets:
            t["components"].append(dict(record))
        last = record
        # Keep later scaled rows pointing at every tier's copy.
        last = _ScaledProxy(record, targets)
    for spec in subjects.values():
        for tier in spec["tiers"]:
            build_routes(tier)
    return list(subjects.values())


class _ScaledProxy(dict):
    """A component row copied into several tiers: a scaled row that follows updates every copy."""

    def __init__(self, record, tiers):
        super().__init__(record)
        self._copies = [
            next(c for c in reversed(t["components"]) if c["code"] == record["code"])
            for t in tiers
        ]

    def __setitem__(self, key, value):
        super().__setitem__(key, value)
        for copy in self._copies:
            copy[key] = value


# --------------------------------------------------------------------------------------------- OCR

OCR_ROW = re.compile(
    r"^(?:(?P<spec>[A-Z]\d{3})\s+)?(?:(?P<tier>[FH])\s+)?(?P<rest>.*?)\s*\b(?P<type>Raw|Overall|Weighted|Scaled)\s+"
    r"(?P<max>\d+(?:\.\d+)?)\s+(?P<grades>(?:(?:\d+(?:\.\d+)?|n/a)\s+)+)00?(?P<tail>[A-Z(].*)?\s*$"
)
OCR_TITLE = re.compile(r"^(GCSE|A Level GCE|A Level|AS GCE|AS Level)\s+(.+?)\s*$")
OCR_QUALIFICATION = {
    "GCSE": "gcse",
    "A Level": "a-level",
    "A Level GCE": "a-level",
    "AS Level": "as",
    "AS GCE": "as",
}
# OCR's GCSE codes start with J, its AS and A level codes with H.
OCR_PREFIX = {"gcse": "J", "as": "H", "a-level": "H"}


def ocr_label_slots(label: str, spec_code: str, available: set) -> list | None:
    """An OCR overall label as slots: "+" separates them, and a bracket is a choice of one.

    "Y100 + (Y101 to Y112, except Y102) + (Y201 to Y224, except Y206, Y213)".
    """
    label = re.sub(
        r"^(Option( components)?|Foundation Tier:|Higher Tier:|All options)\s*",
        "",
        label.strip(),
    )
    if "(" not in label or "+" not in label:
        return None
    slots = []
    for part in re.findall(r"\([^)]*\)?|[^+()]+", label):
        inner = part.strip("() ,")
        if not inner:
            continue
        ranged = re.match(r"([A-Z]?)(\d+)\s+to\s+[A-Z]?(\d+)(.*)$", inner)
        if ranged:
            prefix, a, b, rest = ranged.groups()
            codes = [f"{prefix}{n:0{len(a)}d}" for n in range(int(a), int(b) + 1)]
            excluded = (
                set(re.findall(r"[A-Z]?\d{2,3}", rest.split("except", 1)[1]))
                if "except" in rest
                else set()
            )
            codes = [c for c in codes if c not in excluded]
        else:
            codes = re.findall(r"\b([A-Z]?\d{2,3})\b", inner)
        codes = [f"{spec_code}/{c}" for c in codes if f"{spec_code}/{c}" in available]
        if not codes:
            continue
        if part.strip().startswith("("):
            slots.append({"choose": 1, "from": codes})
        else:
            slots.extend({"choose": 1, "from": [c]} for c in codes)
    return slots or None


def read_ocr(text: str, default_qualification: str) -> dict[str, list[dict]]:
    lines = [re.sub(r"\s+", " ", l).strip() for l in text.splitlines()]
    specs: dict[tuple, dict] = {}
    title = ""
    qualification = default_qualification
    pending = ""
    heading_code = None
    last_code = None
    open_label = None
    for line in lines:
        if not line or line.startswith("==="):
            continue
        if "qualification and notional component" in line:
            qualification = (
                "as"
                if line.startswith("AS Level")
                else ("a-level" if line.startswith("A Level") else "gcse")
            )
            continue
        heading = OCR_TITLE.match(line)
        if heading and not re.match(r"^[A-Z]\d{3}\s", line):
            own = re.search(r"\(([A-Z]\d{3})\)\s*$", heading.group(2))
            heading_code = own.group(1) if own else None
            title = re.sub(r"\s*\([A-Z]\d{3}\)\s*$", "", heading.group(2))
            qualification = OCR_QUALIFICATION[heading.group(1)]
            pending = ""
            continue
        candidate = f"{pending} {line}".strip() if pending else line
        row = OCR_ROW.match(candidate)
        if not row and open_label is not None and not re.match(r"^[A-Z]\d{3}\s", line):
            # The label of a long overall row wraps onto the next lines.
            open_label["label"] += f" {line}"
            if open_label["label"].count("(") <= open_label["label"].count(
                ")"
            ) and not re.search(r"[,+(]$", open_label["label"]):
                open_label = None
            continue
        open_label = None
        if not row:
            pending = (
                candidate
                if re.match(r"^[A-Z]\d{3}\s", candidate) and len(candidate) < 400
                else ""
            )
            continue
        pending = ""
        grades = row.group("grades").split()
        scale = scale_for(len(grades), qualification)
        own_code = row.group("spec")
        rest = row.group("rest")
        if (
            own_code
            and heading_code
            and own_code != heading_code
            and own_code.startswith("Y")
        ):
            # A Further Maths paper: "Y540 01 Pure Core 1" belongs to H245.
            rest = f"{own_code} {rest.split(' ', 1)[1] if ' ' in rest else rest}"
            own_code = heading_code
        spec_code = own_code or last_code
        if not spec_code:
            continue
        if not own_code and row.group("type") == "Overall":
            # "All options Overall": one row for every course in this section (Art and Design).
            grades_ = row.group("grades").split()
            for (q, c), other in specs.items():
                if (
                    q == qualification
                    and other["title"] == title
                    and not other["overall"]
                    and c != spec_code
                ):
                    other["overall"].append(
                        {
                            "tier": row.group("tier"),
                            "label": "",
                            "max": num(row.group("max")),
                            "boundaries": to_boundaries(
                                grades_, other["scale"], row.group("tier")
                            ),
                        }
                    )
        last_code = spec_code
        key = (qualification, spec_code)
        spec = specs.setdefault(
            key,
            {
                "code": spec_code,
                "title": title,
                "scale": scale,
                "tiers": {},
                "overall": [],
            },
        )
        tier = row.group("tier")
        if row.group("type") == "Overall":
            entry = {
                "tier": tier,
                "label": f"{rest} {row.group('tail') or ''}".strip(),
                "max": num(row.group("max")),
                "boundaries": to_boundaries(grades, scale, tier),
            }
            spec["overall"].append(entry)
            if row.group("tail") and (
                row.group("tail").count("(") > row.group("tail").count(")")
                or re.search(r"[,+(]$", row.group("tail"))
            ):
                open_label = entry
        else:
            parts = rest.split(" ", 1)
            comp = {
                "code": f"{spec_code}/{parts[0]}",
                "name": parts[1] if len(parts) > 1 else parts[0],
                "max": num(row.group("max")),
                "boundaries": to_boundaries(grades, scale, tier),
            }
            if (
                row.group("type") in ("Weighted", "Scaled")
                and spec["tiers"].get(tier)
                and spec["tiers"][tier][-1]["code"] == comp["code"]
            ):
                spec["tiers"][tier][-1]["scaledMax"] = comp["max"]
                continue
            spec["tiers"].setdefault(tier, []).append(comp)

    # Further Maths papers whose heading did not name the course: the course's own overall rows do.
    for (qualification, code), orphan in list(specs.items()):
        if not code.startswith("Y"):
            continue
        home = next(
            (
                s_
                for (q, c), s_ in specs.items()
                if q == qualification
                and not c.startswith("Y")
                and any(code in o["label"] for o in s_["overall"])
            ),
            None,
        )
        if home:
            for tier_letter, comps in orphan["tiers"].items():
                for comp in comps:
                    comp["code"] = f"{home['code']}/{code}"
                    home["tiers"].setdefault(tier_letter, []).append(comp)
            del specs[(qualification, code)]

    out: dict[str, list[dict]] = {}
    for (qualification, code), spec in specs.items():
        if not code.startswith(OCR_PREFIX[qualification]):
            continue
        if not spec["overall"]:
            comps = [c for t in spec["tiers"].values() for c in t]
            if len(comps) == 1:
                # One paper is the whole course, so OCR prints no overall row for it.
                only = comps[0]
                spec["overall"].append(
                    {
                        "tier": None,
                        "label": "",
                        "max": only["max"],
                        "boundaries": dict(only["boundaries"]),
                    }
                )
            else:
                problems.append(f"OCR {code}: no overall row")
                continue
        shared = spec["tiers"].get(None, [])
        tiers = []
        for tier_letter in sorted(
            {o["tier"] for o in spec["overall"]}, key=lambda t: t or ""
        ):
            rows = [o for o in spec["overall"] if o["tier"] == tier_letter]
            comps = spec["tiers"].get(tier_letter, []) + (
                [] if tier_letter is None else shared
            )
            first = rows[0]
            tier = {
                "tier": tier_letter,
                "max": first["max"],
                "boundaries": first["boundaries"],
                "components": comps,
            }
            available = {c["code"] for c in comps}
            routes = []
            for o in rows:
                slots = ocr_label_slots(o["label"], code, available)
                if slots and any(len(s_["from"]) > 1 for s_ in slots):
                    combos = 1
                    for s_ in slots:
                        combos *= len(s_["from"])
                    if len(rows) == 1:
                        tier["slotsFromLabel"] = slots
                        break
                    if combos <= MAX_ROUTES:
                        for combo in itertools.product(*[s_["from"] for s_ in slots]):
                            routes.append(
                                {
                                    "components": list(combo),
                                    "max": o["max"],
                                    "boundaries": o["boundaries"],
                                }
                            )
                        continue
                codes = [
                    f"{code}/{c}"
                    for c in re.findall(r"\b([A-Z]?\d{2,3})\b", o["label"])
                ]
                codes = [c for c in codes if any(x["code"] == c for x in comps)]
                if (
                    codes
                    and len(rows) > 1
                    or (codes and set(codes) != {c["code"] for c in comps})
                ):
                    routes.append(
                        {
                            "components": codes,
                            "max": o["max"],
                            "boundaries": o["boundaries"],
                        }
                    )
            build_routes(tier, routes or None)
            tiers.append(tier)
        out.setdefault(qualification, []).append(
            spec_record(code, spec["title"], spec["scale"], tiers)
        )
    return out


# ----------------------------------------------------------------------------------------- Pearson

P_SUBJECT = re.compile(
    r"^(?P<spec>[0-9A-Z]{4})\s+(?P<title>.+?)\s+Subject\s+(?P<max>\d+)\s+(?P<nums>[\d\s]+)$"
)
P_COMPONENT = re.compile(
    r"^(?P<spec>[0-9A-Z]{4})\s+(?P<title>.+?)\s+Raw\s+(?P<max>\d+)\s+(?P<nums>[\d\s]+)$"
)


def pearson_title(title: str):
    tier = "F" if "(Foundation)" in title else ("H" if "(Higher)" in title else None)
    title = re.sub(r"\s*\((Foundation|Higher)\)", "", title)
    qualification = None
    if title.startswith("AS "):
        qualification, title = "as", title[3:]
    elif title.startswith("A Level "):
        qualification, title = "a-level", title[8:]
    return title.strip(), tier, qualification


def read_pearson(
    subject_text: str, component_text: str, default_qualification: str
) -> dict[str, list[dict]]:
    def lines_of(text):
        return [re.sub(r"\s+", " ", l).strip() for l in text.splitlines() if l.strip()]

    specs: dict[tuple, dict] = {}
    lines = lines_of(subject_text)
    for index, line in enumerate(lines):
        row = P_SUBJECT.match(line)
        if not row:
            continue
        title, tier, qualification = pearson_title(row.group("title"))
        qualification = qualification or default_qualification
        nums = row.group("nums").split()[:-1]  # the last is U, always 0
        scale = (
            scale_for(len(nums), qualification)
            if qualification == "gcse"
            else qualification
        )
        if qualification == "gcse" and ("Combined Science" in title or len(nums) > 9):
            scale = "double"
        nxt = lines[index + 1] if index + 1 < len(lines) else ""
        papers = (
            re.sub(r"^Paper\(s\)\s*", "", nxt).split()
            if re.match(r"^(Paper\(s\)\s+)?[0-9A-Z]{1,4}(\s+[0-9A-Z]{1,4})*$", nxt)
            and not P_SUBJECT.match(nxt)
            else []
        )
        spec = specs.setdefault(
            (qualification, row.group("spec")),
            {"code": row.group("spec"), "title": title, "scale": scale, "tiers": {}},
        )
        tier_entry = spec["tiers"].setdefault(
            tier,
            {
                "tier": tier,
                "max": num(row.group("max")),
                "boundaries": to_boundaries(nums, scale, tier),
                "components": [],
                "routes": [],
            },
        )
        tier_entry["routes"].append(
            {
                "papers": papers,
                "max": num(row.group("max")),
                "boundaries": to_boundaries(nums, scale, tier),
            }
        )

    lines = lines_of(component_text)
    for index, line in enumerate(lines):
        row = P_COMPONENT.match(line)
        if not row:
            continue
        title, tier, qualification = pearson_title(row.group("title"))
        qualification = qualification or default_qualification
        spec = specs.get((qualification, row.group("spec")))
        nxt = lines[index + 1] if index + 1 < len(lines) else ""
        paper = (
            re.sub(r"^Paper\s+", "", nxt).strip()
            if re.match(r"^Paper\s+\S+$", nxt)
            else None
        )
        if not spec or not paper:
            problems.append(
                f"Pearson component without a subject or paper: {line} / {nxt}"
            )
            continue
        if tier is None and None not in spec["tiers"] and len(spec["tiers"]) > 1:
            tier = "F" if len(row.group("nums").split()) - 1 <= 5 else "H"
        target = spec["tiers"].get(tier) or spec["tiers"].get(None)
        if not target:
            problems.append(
                f"Pearson {row.group('spec')}: component for tier {tier} with no subject row"
            )
            continue
        nums = row.group("nums").split()[:-1]
        code = f"{row.group('spec')}/{paper}"
        if any(c["code"] == code for c in target["components"]):
            continue
        target["components"].append(
            {
                "code": code,
                "name": f"Paper {paper}",
                "max": num(row.group("max")),
                "boundaries": to_boundaries(nums, spec["scale"], tier),
            }
        )

    out: dict[str, list[dict]] = {}
    for (qualification, code), spec in specs.items():
        tiers = []
        for tier in spec["tiers"].values():
            routes = tier.pop("routes")
            explicit = []
            for r in routes:
                codes = [f"{code}/{p}" for p in r["papers"]]
                if codes and all(
                    any(c["code"] == x for c in tier["components"]) for x in codes
                ):
                    explicit.append(
                        {
                            "components": codes,
                            "max": r["max"],
                            "boundaries": r["boundaries"],
                        }
                    )
            # One route listed is the same as all the papers; several are real choices.
            unique = {tuple(sorted(r["components"])): r for r in explicit}
            build_routes(tier, list(unique.values()) if len(unique) > 1 else None)
            if not tier["components"]:
                problems.append(f"Pearson {code} {tier['tier']}: no components")
            tiers.append(tier)
        out.setdefault(qualification, []).append(
            spec_record(code, spec["title"], spec["scale"], tiers)
        )
    return out


# -------------------------------------------------------------------------------------------- main


def pdf_text(path: Path) -> str:
    from pypdf import PdfReader

    return "\n".join(
        page.extract_text(extraction_mode="layout") or ""
        for page in PdfReader(path).pages
    )


def download(sources: list, folder: Path) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    for s in sources:
        target = folder / file_name(s)
        if target.exists():
            continue
        request = urllib.request.Request(
            s["url"], headers={"User-Agent": "Mozilla/5.0 (grade-boundary import)"}
        )
        with urllib.request.urlopen(request, timeout=120) as response:
            target.write_bytes(response.read())
        print("downloaded", target.name)


def file_name(source: dict) -> str:
    extension = source["url"].rsplit(".", 1)[-1]
    return f"{source['board']}-{source['kind']}-{source['year']}.{extension}"


def validate(board: str, qualification: str, year: int, specs: list[dict]) -> None:
    for spec in specs:
        for tier in spec["tiers"]:
            label = f"{board} {qualification} {year} {spec['code']} {tier['tier'] or ''}".strip()
            check_order(label, tier["boundaries"], spec["scale"])
            if not tier["components"]:
                problems.append(f"{label}: no papers")
            if not tier["routes"] and not tier.get("slots"):
                problems.append(f"{label}: no way to sit it")
            for c in tier["components"]:
                before = len(problems)
                check_order(f"{label} {c['code']}", c["boundaries"], spec["scale"])
                if len(problems) > before:
                    problems[-1] += " (dropped: the paper keeps its maximum)"
                    c["boundaries"] = {}


def slim(specs: list[dict]) -> None:
    """Drop what a reader can work out: a route's boundaries and maximum when they are the
    tier's, and routes that only spell out the slots."""
    for spec in specs:
        for tier in spec["tiers"]:
            kept = []
            for route in tier["routes"]:
                own = (
                    route["boundaries"] != tier["boundaries"]
                    or abs(route["max"] - tier["max"]) > 0.01
                )
                if not own and tier.get("slots"):
                    continue
                if not own:
                    route = {
                        k: v for k, v in route.items() if k not in ("boundaries", "max")
                    }
                kept.append(route)
            tier["routes"] = kept
        # Entry options that share their papers (AQA History has 153) become one tier with a list
        # of options, each with its own subject boundaries.
        merged: dict[str, dict] = {}
        tiers = []
        for tier in spec["tiers"]:
            if not tier.get("option"):
                tiers.append(tier)
                continue
            key = json.dumps(
                [
                    tier["tier"],
                    tier["components"],
                    tier.get("slots"),
                    tier["routes"],
                    tier["estimate"],
                ],
                sort_keys=True,
            )
            entry = {
                "code": tier.pop("option"),
                "max": tier["max"],
                "boundaries": tier["boundaries"],
            }
            if key in merged:
                merged[key]["options"].append(entry)
                continue
            tier["options"] = [entry]
            merged[key] = tier
            tiers.append(tier)
        for tier in tiers:
            if len(tier.get("options") or []) == 1:
                tier["option"] = tier.pop("options")[0]["code"]
        spec["tiers"] = tiers


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--sources", default=str(HERE / ".sources"))
    parser.add_argument("--download", action="store_true")
    args = parser.parse_args()
    folder = Path(args.sources)
    sources = json.loads((HERE / "sources.json").read_text(encoding="utf-8"))["sources"]
    if args.download:
        download(sources, folder)

    found: dict[tuple, list] = {}
    urls: dict[tuple, list] = {}
    for s in sources:
        path = folder / file_name(s)
        board, year, kind = s["board"], s["year"], s["kind"]
        if board == "aqa":
            qualification = kind
            found.setdefault((board, qualification, year), []).extend(
                read_aqa(path, qualification)
            )
            urls.setdefault((board, qualification, year), []).append(s["url"])
        elif board == "ocr":
            for qualification, specs in read_ocr(
                pdf_text(path), "gcse" if kind == "gcse" else "a-level"
            ).items():
                found.setdefault((board, qualification, year), []).extend(specs)
                urls.setdefault((board, qualification, year), []).append(s["url"])
        elif board == "edexcel" and not kind.endswith("-components"):
            comp = next(
                x
                for x in sources
                if x["board"] == board
                and x["year"] == year
                and x["kind"] == f"{kind}-components"
            )
            parsed = read_pearson(
                pdf_text(path),
                pdf_text(folder / file_name(comp)),
                "gcse" if kind == "gcse" else "a-level",
            )
            for qualification, specs in parsed.items():
                found.setdefault((board, qualification, year), []).extend(specs)
                urls.setdefault((board, qualification, year), []).extend(
                    [s["url"], comp["url"]]
                )

    OUT.mkdir(parents=True, exist_ok=True)
    index = []
    for (board, qualification, year), specs in sorted(found.items()):
        specs.sort(key=lambda s: (s["title"], s["code"]))
        validate(board, qualification, year, specs)
        slim(specs)
        name = f"{board}-{qualification}-{year}.json"
        (OUT / name).write_text(
            json.dumps(
                {
                    "board": board,
                    "qualification": qualification,
                    "year": year,
                    "series": f"June {year}",
                    "sources": sorted(set(urls[(board, qualification, year)])),
                    "specs": specs,
                },
                separators=(",", ":"),
                ensure_ascii=False,
            )
            + "\n",
            encoding="utf-8",
        )
        papers = sum(len(t["components"]) for s in specs for t in s["tiers"])
        estimates = sum(1 for s in specs for t in s["tiers"] if t["estimate"])
        index.append(
            {
                "board": board,
                "qualification": qualification,
                "year": year,
                "file": name,
                "specs": len(specs),
            }
        )
        print(
            f"{name:32} {len(specs):4} specifications {papers:5} papers {estimates:3} estimated"
        )
    (OUT / "index.json").write_text(
        json.dumps(index, indent=1) + "\n", encoding="utf-8"
    )

    if problems:
        print(f"\n{len(problems)} things to look at:")
        for p in problems:
            print(" -", p)
    return 0


if __name__ == "__main__":
    sys.exit(main())
