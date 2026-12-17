"""Handing a generated cover to the server (#984).

The engine writes covers into its own volume (`engine_media`); the browser is served from the
server's (`uploads`). They are different volumes and the engine mounts nothing statically, so the
file has to travel once: the generator returns a **key**, the server fetches that key here over
the internal network, and stores it where it already serves every other asset.

Once per *new* cover, never per view. A key the engine has never generated is a 404 rather than a
generation on demand — this route hands over a file, it does not make one, and a public-ish GET
that can spend money on an image model is a hole.
"""

from __future__ import annotations

import re
from pathlib import Path

from fastapi import APIRouter, Request
from fastapi.responses import FileResponse

from app.core.auth import ServiceAuth
from app.core.errors import NotFoundError

router = APIRouter(prefix="/covers", tags=["covers"])

#: Keys are the first 32 hex characters of a sha256. Anything else is somebody walking the path.
KEY = re.compile(r"^[0-9a-f]{32}$")


#: The first bytes of the formats an image model actually returns. The filename is a hash and
#: says nothing about the format, so the type is read from the file rather than from its name.
SIGNATURES = (
    (bytes.fromhex("89504e470d0a1a0a"), "image/png"),
    (bytes.fromhex("ffd8ff"), "image/jpeg"),
)


def media_type_of(path: Path) -> str:
    """What this file really is. Gemini returns JPEG; calling it PNG made the server reject it."""
    with path.open("rb") as handle:
        head = handle.read(8)
    return next(
        (kind for sig, kind in SIGNATURES if head.startswith(sig)),
        "application/octet-stream",
    )


@router.get("/{key}.png")
async def fetch_cover(key: str, request: Request, _: ServiceAuth) -> FileResponse:
    """The image a key names, for the server to copy into its own uploads volume."""
    if not KEY.match(key):
        raise NotFoundError("No cover by that name.")

    settings = request.app.state.settings
    path = (settings.media_dir / "covers" / f"{key}.png").resolve()
    # Belt and braces after the pattern check: resolve, then prove it is still inside the folder.
    root = (settings.media_dir / "covers").resolve()
    if root not in path.parents or not path.is_file():
        raise NotFoundError("No cover by that name.")

    return FileResponse(path, media_type=media_type_of(path))


__all__ = ["router"]
