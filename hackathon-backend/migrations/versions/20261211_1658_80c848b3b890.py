"""街歩きのモデルの定価を入れ、変わった型番・名前を直す

Revision ID: 80c848b3b890
Revises: a2fe1b54dedf
Create Date: 2026-12-11 16:58:43.429616

docs/04 shoe_models の retail_price_jpy・docs/08 の 5-6
- migrations/data/models_town.csv に retail_price_jpy の列が増え、型番 9 件・名前 2 件が変わった
- DB の街歩きのモデル（id 21〜56、CSV の順）に、CSV の名前・型番・定価を書き込む
  - a1493bbd0c0d は CSV を読んで入れるので、新しく作った DB では、名前と型番はすでに新しい値になっている。
    そのときは同じ値で上書きするだけで、結果は変わらない

戻す手順（downgrade）では、定価を NULL にし、型番・名前を下の OLD_VALUES（変わる前の値）に戻す
"""
import csv
from pathlib import Path
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '80c848b3b890'
down_revision: Union[str, Sequence[str], None] = 'a2fe1b54dedf'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

DATA_DIR = Path(__file__).resolve().parent.parent / "data"

BRAND_IDS = {"adidas": 4, "NIKE": 5, "asics": 6, "New Balance": 7}  # a1493bbd0c0d と同じ
FIRST_MODEL_ID = 21  # 街歩きのモデルは 21 から CSV の順
MODEL_COUNT = 36

# 変わる前の値（2026-12-09 の models_town.csv）: id → (型番, 名前)
OLD_VALUES = {
    21: ("KJ8900", "Samba OG"),
    22: ("IF6491", "Handball Spezial"),
    25: ("IF6161", "Superstar GORE-TEX"),
    27: ("JH5667", "Gazelle"),
    29: ("JI0191", "SL 72 OG"),
    33: ("HV4511", "Air Jordan 1 Low Premium"),
    34: ("HF5441", "Dunk Low Retro"),
    36: ("CN0149", "P-6000"),
    38: ("HQ0263", "Air Max 95 SP"),
}


def read_models() -> list[dict]:
    """models_town.csv → id ごとの名前・型番・定価。おかしな値があれば止める"""
    with open(DATA_DIR / "models_town.csv", encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))
    if len(rows) != MODEL_COUNT:
        raise ValueError(f"models_town.csv: モデルは {MODEL_COUNT} 件のはず（{len(rows)} 件）")
    out, seen = [], set()
    for model_id, r in enumerate(rows, start=FIRST_MODEL_ID):
        key = (r["brand"], r["model_code"])
        if r["brand"] not in BRAND_IDS or not r["model_code"] or key in seen:
            raise ValueError(f"models_town.csv: ブランドか型番がおかしい: {key}")
        seen.add(key)
        price = r["retail_price_jpy"].strip()
        if not price.isdigit() or int(price) <= 0:
            raise ValueError(f"models_town.csv: 定価は正の整数（円）: {key} {price!r}")
        out.append({
            "id": model_id,
            "brand_id": BRAND_IDS[r["brand"]],
            "name": r["model_name"],
            "model_code": r["model_code"],
            "retail_price_jpy": int(price),
        })
    return out


def upgrade() -> None:
    """Upgrade schema."""
    conn = op.get_bind()
    for m in read_models():
        # ブランドも条件に入れて、別のモデルを書き換えないようにする
        result = conn.execute(
            sa.text(
                "UPDATE shoe_models SET name = :name, model_code = :model_code, "
                "retail_price_jpy = :retail_price_jpy WHERE id = :id AND brand_id = :brand_id"
            ),
            m,
        )
        if result.rowcount == 0:
            # 値が同じでも MySQL は 0 を返すことがあるので、行があるかを確かめる
            found = conn.execute(
                sa.text("SELECT COUNT(*) FROM shoe_models WHERE id = :id AND brand_id = :brand_id"), m
            ).scalar()
            if not found:
                raise ValueError(f"shoe_models に街歩きのモデルがない: id={m['id']} {m['model_code']}")


def downgrade() -> None:
    """Downgrade schema."""
    conn = op.get_bind()
    last_model_id = FIRST_MODEL_ID + MODEL_COUNT - 1
    op.execute(
        f"UPDATE shoe_models SET retail_price_jpy = NULL WHERE id BETWEEN {FIRST_MODEL_ID} AND {last_model_id}"
    )
    for model_id, (model_code, name) in OLD_VALUES.items():
        conn.execute(
            sa.text("UPDATE shoe_models SET model_code = :model_code, name = :name WHERE id = :id"),
            {"id": model_id, "model_code": model_code, "name": name},
        )
