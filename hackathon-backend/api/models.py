# DB のテーブルの定義（docs/04 3章）
# 1テーブル = 1クラス。クラス名は単数形の PascalCase（例: Listing, ShoeModel。docs/05 1.5）
# クラスは api.database の Base を継承して作る
#
# テーブルを足す・変えるのは back 共通だけ。変えたら、Alembic の手順ファイルもセットで作る
# （CLAUDE.md 3.6、手順は alembic.ini の先頭のコメント）

from sqlalchemy import Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from api.database import Base


class Purpose(Base):
    """用途（docs/04 purposes）。id は 1〜6 に固定（初期データは手順ファイルで入れる）"""

    __tablename__ = "purposes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(50))


class ConditionRank(Base):
    """状態ランク（docs/04 condition_ranks）。A〜D"""

    __tablename__ = "condition_ranks"

    rank: Mapped[str] = mapped_column(String(1), primary_key=True)
    description: Mapped[str] = mapped_column(String(255))
    sort_order: Mapped[int] = mapped_column(Integer)
