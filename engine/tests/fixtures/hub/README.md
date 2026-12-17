# Resource Hub fixtures

`curriculum.json` is a trimmed tree in the **recorded** shape of `hub.resourcefullearning.co.uk`
(2026-09-19): every list arrives as `{"data": [...]}`; key stages and year groups are plain
strings (`"KS3"`, `"Year 7"`, `"GCSE"`, `"A levels"`); subjects are `{"id", "name"}`; units and
topics are `{"id", "title"}` (units add `unitNumber`); the hub sends no objectives — the two
`objectives` entries on unit 88 exist only to keep the parser's string/object handling covered.
`tests/hub_fake.py` serves it through `httpx.MockTransport`, so the client, the sync and the admin
routes are tested without the network.

To re-record after a hub change, with `RESOURCEHUB_API_KEY` in the root `.env`:

    pytest -m live tests/test_hub_live.py -s

prints one raw record per level and the full-tree totals.
