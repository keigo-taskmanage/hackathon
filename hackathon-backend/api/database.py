import os
from sqlalchemy import URL


from collections.abc import AsyncGenerator

from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase


# DB へのつなぎ方は、環境変数で切り替える（docs/06 4章）
# - 本番（Cloud Run）: MYSQL_SOCKET（Cloud SQL のソケットのパス）でつなぐ
# - 手元: MYSQL_SOCKET を書かず、MYSQL_HOST・MYSQL_PORT（Docker の MySQL）でつなぐ
connect_options = {"charset": "utf8mb4"}
if "MYSQL_SOCKET" in os.environ:
    connect_options["unix_socket"] = os.environ["MYSQL_SOCKET"]

DATABASE_URL = URL.create(
    "mysql+asyncmy",
    username=os.environ["MYSQL_USER"],
    password=os.environ["MYSQL_PWD"],
    host=os.environ.get("MYSQL_HOST"),
    port=int(os.environ["MYSQL_PORT"]) if "MYSQL_PORT" in os.environ else None,
    database=os.environ["MYSQL_DATABASE"],
    query=connect_options,
)

engine = create_async_engine(
    DATABASE_URL,
    echo=True,
    pool_pre_ping=True,
)


AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    autoflush=False,
    expire_on_commit=False,
)


class Base(DeclarativeBase):
    pass


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as db:
        yield db
