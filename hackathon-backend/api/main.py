from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from api.database import Base, engine
from api.routers import hello


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)

    yield

    await engine.dispose()


app = FastAPI(lifespan=lifespan)

# CORS: ブラウザから API を呼んでよいフロントの URL（docs/06 4章、docs/08 1-2）
# 末尾に / を付けない。Vercel の Preview の URL は許可しない（docs/08 P-8）
ALLOWED_ORIGINS = [
    "http://localhost:3000",  # 手元の React（npm start）
    "https://hackathon-tau-khaki.vercel.app",  # Vercel の本番
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(hello.router)
