"""A bad request must come back as a bad request (#1027).

The handler dumped pydantic's error list straight into JSON. A `value_error` raised by a field or
model validator carries the **exception object** in `ctx`, which `json.dumps` cannot encode — so
the handler raised inside the error path, the generic handler caught that, and the caller was
told "the engine hit an unexpected error" with a 500.

Every validator in this service that raises `ValueError` was affected. These make sure a 422 is a
422 and says something the caller can act on.
"""

from __future__ import annotations

from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import BaseModel, field_validator, model_validator

from app.core.errors import install_error_handlers


class Thing(BaseModel):
    name: str = ""
    other: str = ""

    @field_validator("name")
    @classmethod
    def _not_rude(cls, value: str) -> str:
        if value == "rude":
            raise ValueError("that is not a name")
        return value

    @model_validator(mode="after")
    def _one_of_them(self) -> Thing:
        if not self.name and not self.other:
            raise ValueError("a thing needs a name or an other")
        return self


def client() -> TestClient:
    app = FastAPI()
    install_error_handlers(app)

    @app.post("/thing")
    async def _make(thing: Thing) -> dict[str, str]:
        return {"name": thing.name}

    return TestClient(app, raise_server_exceptions=False)


def test_a_field_validator_raising_is_a_422_not_a_500() -> None:
    response = client().post("/thing", json={"name": "rude"})

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


def test_a_model_validator_raising_is_a_422_not_a_500() -> None:
    """The exact shape that produced the 500: a model validator, with the object in `ctx`."""
    response = client().post("/thing", json={"name": "", "other": ""})

    assert response.status_code == 422


def test_the_reason_survives_into_the_response() -> None:
    """A 422 that does not say what was wrong is barely better than the 500 it replaced."""
    body = client().post("/thing", json={"name": "", "other": ""}).json()

    details = body["error"]["details"]
    assert any("name or an other" in str(row.get("msg", "")) for row in details)


def test_an_ordinary_type_error_still_works() -> None:
    """The common case, which was never broken, must not become broken."""
    response = client().post("/thing", json={"name": 7})

    assert response.status_code == 422


def test_a_good_request_is_untouched() -> None:
    response = client().post("/thing", json={"name": "fine"})

    assert response.status_code == 200
    assert response.json() == {"name": "fine"}


def test_pydantics_documentation_link_is_not_passed_on() -> None:
    """A link to pydantic's docs is nothing the caller can act on."""
    body = client().post("/thing", json={"name": 7}).json()

    assert all("url" not in row for row in body["error"]["details"])
