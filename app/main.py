"""FastAPI application entry point."""

from fastapi import FastAPI

app = FastAPI(title="HealthTrack API", version="1.0.0")


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
