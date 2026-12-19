"""The current time, as a FastAPI dependency so tests can freeze it."""

from datetime import datetime, timezone


def utc_now() -> datetime:
    return datetime.now(timezone.utc)
