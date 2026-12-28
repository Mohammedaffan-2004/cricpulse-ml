"""FastAPI application entry point for CricPulse ML."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router
from app.core.config import ALLOWED_ORIGINS
from app.services.data_store import store


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Load default genuine Cricsheet IPL dataset on startup if present
    store.load_default_dataset()
    yield


app = FastAPI(
    title="CricPulse ML API",
    description=(
        "Cricket Player Performance Analysis and Intelligent Role Classification "
        "Using Machine Learning — MCA Mini Project API"
    ),
    version="1.0.0",
    lifespan=lifespan,
)

_wildcard_cors = "*" in ALLOWED_ORIGINS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"] if _wildcard_cors else ALLOWED_ORIGINS,
    allow_credentials=not _wildcard_cors,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)


@app.get("/", tags=["System"])
def root():
    return {
        "message": "CricPulse ML API is running",
        "docs": "/docs",
        "health": "/api/health",
    }
