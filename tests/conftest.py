"""Shared fixtures: every test gets its own empty in-memory database."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool
from sqlalchemy import create_engine

from app.database import get_db, init_db
from app.main import app


@pytest.fixture
def db_session() -> Iterator[Session]:
    # StaticPool keeps one connection, so the in-memory DB survives across sessions.
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    init_db(engine)
    session_factory = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    session = session_factory()

    def override_get_db() -> Iterator[Session]:
        yield session

    app.dependency_overrides[get_db] = override_get_db
    try:
        yield session
    finally:
        app.dependency_overrides.clear()
        session.close()
        engine.dispose()


@pytest.fixture
def client(db_session: Session) -> TestClient:
    # Not used as a context manager, so the lifespan (which would create the
    # real on-disk database) never runs during tests.
    return TestClient(app)

