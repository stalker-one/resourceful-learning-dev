"""Where a worksheet's pictures come from (#402).

A sheet needs three different kinds of picture and they have three different sources:

1. **Drawn** — when the *answer depends on the picture*. A rectangle labelled 7 cm by 3 cm, a
   clock at quarter past three, a hexagon with exactly six sides. No library can promise that,
   so these are drawn and the answer is computed from the same numbers. `app.core.render.svg`
   and the figure drawers own this, and nothing here may override them.
2. **Found** — a real photograph or diagram of a thing: a two pence coin, a human femur, a
   series circuit, a sundew. The curriculum is full of these and they are what makes a sheet
   readable to a child. Sources are tried in order and the best candidate wins.
3. **Generated** — the backstop, for a subject no library covers.

Every found picture carries its licence and attribution to the row that stores it. These sheets
are printed and handed out by schools; "it came up in a search" is not a licence.
"""

from app.core.render.imagery.base import Candidate, ImageSource, Licence
from app.core.render.imagery.resolver import PictureResolver

__all__ = ["Candidate", "ImageSource", "Licence", "PictureResolver", "build_resolver"]


def build_resolver(settings: object, client: object | None = None) -> PictureResolver | None:
    """The source chain for this deployment, or None where pictures are switched off.

    Nine libraries, in the order the resolver scores them against, chosen so that between them
    they cover what a UK curriculum actually asks to see. The order is by how well each one
    fits a *school* subject, not by how big it is:

    * **Wikipedia** first. It answers "which article is this about?" and hands back the pictures
      an encyclopaedia already chose to explain that topic, which beats matching words against
      file names. It also reaches Commons files through the local wiki, so it still works from
      a host that Commons itself refuses.
    * **Commons** for the labelled diagrams — circuits, field lines, the parts of a flower.
    * **Wellcome** for the human body, **iNaturalist** for living things, **Smithsonian** for
      specimens and fossils, **NASA** for space and Earth. Four narrow libraries that are each
      the best source in the world for the subjects they hold.
    * **Openverse** to sweep the rest of the CC web, then **Pixabay** and **Pexels** for the
      everyday objects — a lunchbox, a bus, a pencil case — that no archive collects.

    No single source is depended on. Any of them can be blocked, rate-limited, unreachable or
    simply unhelpful, and the chain carries on to the next; behind all nine, generation means a
    question still gets its picture. Three of them want a free API key and are left out without
    one — they widen what can be found, they are not what makes finding work.
    """
    import httpx

    from app.core.render.imagery.commons import CommonsSource
    from app.core.render.imagery.generated import GeneratedSource
    from app.core.render.imagery.inaturalist import INaturalistSource
    from app.core.render.imagery.nasa import NasaSource
    from app.core.render.imagery.openverse import OpenverseSource
    from app.core.render.imagery.smithsonian import SmithsonianSource
    from app.core.render.imagery.stock import PexelsSource, PixabaySource
    from app.core.render.imagery.verify import GeminiPictureCheck
    from app.core.render.imagery.wellcome import WellcomeSource
    from app.core.render.imagery.wikipedia import WikipediaSource

    if not getattr(settings, "pictures_enabled", False):
        return None

    timeout = float(getattr(settings, "picture_timeout_seconds", 8.0))
    http = client or httpx.AsyncClient(timeout=httpx.Timeout(timeout), follow_redirects=True)

    def secret(name: str) -> str | None:
        value = getattr(settings, name, None)
        return value.get_secret_value() if value is not None else None

    sources: list[ImageSource] = [
        WikipediaSource(http),
        CommonsSource(http),
        WellcomeSource(http),
        INaturalistSource(http),
    ]
    if (key := secret("smithsonian_key")) is not None:
        sources.append(SmithsonianSource(http, key))
    sources.append(NasaSource(http))
    sources.append(OpenverseSource(http, secret("openverse_token")))
    if (key := secret("pixabay_key")) is not None:
        sources.append(PixabaySource(http, key))
    if (key := secret("pexels_key")) is not None:
        sources.append(PexelsSource(http, key))

    generator = None
    check = None
    key = getattr(settings, "gemini_api_key", None)
    if key is not None:
        from google import genai

        gemini = genai.Client(api_key=key.get_secret_value())
        generator = GeneratedSource(
            getattr(settings, "media_dir", "media"),
            getattr(settings, "gemini_model_image", "gemini-2.5-flash-image"),
            client=gemini,
        )
        if getattr(settings, "picture_check_enabled", True):
            # The same model that validates a sheet's questions also looks at its pictures.
            check = GeminiPictureCheck(
                getattr(settings, "gemini_model_validate", "gemini-2.5-flash"), client=gemini
            )

    return PictureResolver(
        getattr(settings, "media_dir", "media"),
        sources,
        http,
        generator=generator,
        check=check,
    )
