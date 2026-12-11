"""6-20 街歩きのモデルの画像の URL を入れる

Revision ID: a68f668b0692
Revises: c012e12aa90e
Create Date: 2026-12-12 07:54:10

docs/04 shoe_models の image_url・docs/08 の 6-20
- 街歩きの 36 モデル（id 21〜56、migrations/data/models_town.csv の順）の image_url に、
  バケットの models/ に入れた画像の URL を入れる
  https://storage.googleapis.com/<バケット名>/models/<ブランド>_<型番>.jpg
  ブランドは小文字・空白なし（adidas・nike・asics・newbalance）
- URL は models_town.csv の brand・model_code から作る（出典の一覧 model_images.csv はまだないため）
- 36 枚ともバケットにあることは、2026-12-12 に開いて確かめた（6-19）
- 登山のモデル（id 1〜20）は NULL のまま（画面は仮の画像を出す）

戻す手順（downgrade）では、36 モデルの image_url を NULL に戻す
"""
import csv
from pathlib import Path
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a68f668b0692'
down_revision: Union[str, Sequence[str], None] = 'c012e12aa90e'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

DATA_DIR = Path(__file__).resolve().parent.parent / "data"

# 画像のバケット（docs/06 4章の GCS_BUCKET_NAME と同じ。秘密の値ではない）
IMAGE_BASE_URL = "https://storage.googleapis.com/uttc-c10-watanabe-keigo-48adca-images/models/"
# ブランド（brands.name）→ id（a1493bbd0c0d と同じ）と、ファイル名に使う書き方
BRANDS = {
    "adidas": (4, "adidas"),
    "NIKE": (5, "nike"),
    "asics": (6, "asics"),
    "New Balance": (7, "newbalance"),
}
FIRST_MODEL_ID = 21  # 街歩きのモデルは 21 から CSV の順
MODEL_COUNT = 36


def build_urls() -> list[dict]:
    """models_town.csv → id ごとの画像の URL。おかしな値があれば止める"""
    with open(DATA_DIR / "models_town.csv", encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))
    if len(rows) != MODEL_COUNT:
        raise ValueError(f"models_town.csv: モデルは {MODEL_COUNT} 件のはず（{len(rows)} 件）")
    out = []
    for model_id, r in enumerate(rows, start=FIRST_MODEL_ID):
        if r["brand"] not in BRANDS or not r["model_code"]:
            raise ValueError(f"models_town.csv: ブランドか型番がおかしい: {r['brand']} {r['model_code']}")
        brand_id, slug = BRANDS[r["brand"]]
        out.append({
            "id": model_id,
            "brand_id": brand_id,
            "model_code": r["model_code"],
            "image_url": f"{IMAGE_BASE_URL}{slug}_{r['model_code']}.jpg",
        })
    return out


def upgrade() -> None:
    """Upgrade schema."""
    conn = op.get_bind()
    for m in build_urls():
        # ブランド・型番も条件に入れて、別のモデルに画像を付けないようにする
        found = conn.execute(
            sa.text(
                "SELECT COUNT(*) FROM shoe_models WHERE id = :id AND brand_id = :brand_id AND model_code = :model_code"
            ),
            m,
        ).scalar()
        if not found:
            raise ValueError(f"shoe_models に街歩きのモデルがない: id={m['id']} {m['model_code']}")
        conn.execute(sa.text("UPDATE shoe_models SET image_url = :image_url WHERE id = :id"), m)


def downgrade() -> None:
    """Downgrade schema."""
    last_model_id = FIRST_MODEL_ID + MODEL_COUNT - 1
    op.execute(f"UPDATE shoe_models SET image_url = NULL WHERE id BETWEEN {FIRST_MODEL_ID} AND {last_model_id}")
