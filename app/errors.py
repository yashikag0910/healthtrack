"""Turn validation errors into a small, readable JSON shape.

FastAPI's default 422 body is a list of pydantic error objects. The front end
(and anyone reading the API) gets this instead:

    {"message": "Validation failed",
     "errors": {"severity": "Severity must be a whole number from 1 to 10"}}
"""

import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.schemas import DESCRIPTION_MAX_LENGTH

logger = logging.getLogger("healthtrack")

SEVERITY_MESSAGE = "Severity must be a whole number from 1 to 10"
PATIENT_ID_MESSAGE = "Patient ID must be 1-32 letters, digits, hyphens or underscores"


def _field_name(loc: tuple[Any, ...]) -> str:
    # loc looks like ("body", "severity"), ("path", "patient_id") or ("query", "tz").
    names = [str(part) for part in loc[1:] if isinstance(part, str)]
    return names[-1] if names else "body"


def _message(field: str, error: dict[str, Any]) -> str:
    kind = error["type"]
    if kind == "missing":
        return f"{field.replace('_', ' ').capitalize()} is required"
    if kind == "extra_forbidden":
        return "Unknown field"
    if field == "description":
        if kind == "string_too_short":
            return "Description can't be empty"
        if kind == "string_too_long":
            return f"Description must be {DESCRIPTION_MAX_LENGTH} characters or fewer"
        return "Description must be text"
    if field == "severity":
        return SEVERITY_MESSAGE
    if field == "timestamp":
        if kind == "timezone_aware":
            return "Timestamp must include a timezone offset, e.g. 2026-01-01T09:00:00Z"
        if kind == "value_error":
            return "Timestamp can't be in the future"
        return "Timestamp must be an ISO 8601 date and time"
    if field == "patient_id":
        return PATIENT_ID_MESSAGE
    if field == "tz":
        return "Unknown timezone. Use an IANA name such as Asia/Kolkata"
    return error.get("msg", "Invalid value")


def format_validation_errors(errors: list[dict[str, Any]]) -> tuple[str, dict[str, str]]:
    fields: dict[str, str] = {}
    for error in errors:
        if error["type"] == "json_invalid":
            # Location is a character offset, not a field, so report it on its own.
            return "Malformed JSON", {"body": "Request body must be valid JSON"}
        field = _field_name(tuple(error["loc"]))
        if field == "body":
            fields.setdefault("body", "Request body must be a JSON object")
            continue
        fields.setdefault(field, _message(field, error))  # first error per field wins
    return "Validation failed", fields


async def validation_error_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    message, fields = format_validation_errors(list(exc.errors()))
    return JSONResponse(status_code=422, content={"message": message, "errors": fields})


async def unexpected_error_handler(request: Request, exc: Exception) -> JSONResponse:
    # Log the details server-side; never leak a stack trace to the client.
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(status_code=500, content={"message": "Internal server error"})


def register_error_handlers(app: FastAPI) -> None:
    app.add_exception_handler(RequestValidationError, validation_error_handler)
    app.add_exception_handler(Exception, unexpected_error_handler)
