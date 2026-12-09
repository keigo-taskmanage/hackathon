"""街歩きのモデルとサイズ表を入れる。adidas・NIKE のブランド共通の表を置き換える

Revision ID: a1493bbd0c0d
Revises: 4cc282b43528
Create Date: 2026-12-09 17:54:04.972732

docs/04「集めるデータの形」・docs/08 の 5-2
- migrations/data/models_town.csv      → shoe_models・model_purposes（36モデル、用途は街歩き）
- migrations/data/size_charts_town.csv → size_charts（adidas・NIKE・asics・New Balance のブランド共通の表）

⚠ adidas・NIKE のブランド共通の表（b817028c5888 で size_charts.csv から入れた 60行）を消して、
  新しい表で置き換える（docs/04「adidas・NIKE のブランド共通の表がすでに入っているときは、新しいほうで置き換える」）。
  消した表は、size_charts.csv が残っているので、戻す手順（downgrade）で入れ直せる

ID: ブランドは 4 adidas・5 NIKE・6 asics・7 New Balance、モデルは 21 から CSV の順（1〜20 は登山）
CSV をあとで直したときは、この手順ファイルは書き換えず、直した部分を入れ直す手順ファイルを足す
"""
import csv
import re
from decimal import Decimal
from pathlib import Path
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a1493bbd0c0d'
down_revision: Union[str, Sequence[str], None] = '4cc282b43528'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

DATA_DIR = Path(__file__).resolve().parent.parent / "data"

# 街歩きのブランド（id は b817028c5888・4cc282b43528 で入れた値）
BRAND_IDS = {"adidas": 4, "NIKE": 5, "asics": 6, "New Balance": 7}
REPLACED_BRANDS = ["adidas", "NIKE"]  # ブランド共通の表を置き換えるブランド
FIRST_MODEL_ID = 21  # 登山のモデル（models.csv）が 1〜20

# 用途の名前 → id（docs/04 の初期データ）
PURPOSE_IDS = {
    "ビンディング（自転車）": 1,
    "登山": 2,
    "ゴルフ": 3,
    "ウインタースポーツ": 4,
    "マリン": 5,
    "キャンプ": 6,
    "街歩き": 7,
}

SIZE_LABEL_PATTERN = re.compile(r"^\d{2}\.\d$")  # cm の数字で小数第1位まで（例: 26.5）
LAST_SIZE_MARGIN = Decimal("0.4")  # いちばん大きいサイズの foot_length_max = 足長 + 0.4
STEP = Decimal("0.1")

shoe_models_table = sa.table(
    "shoe_models",
    sa.column("id", sa.Integer),
    sa.column("brand_id", sa.Integer),
    sa.column("name", sa.String),
    sa.column("model_code", sa.String),
    sa.column("is_wide", sa.Boolean),
    sa.column("image_url", sa.String),
)
model_purposes_table = sa.table(
    "model_purposes", sa.column("model_id", sa.Integer), sa.column("purpose_id", sa.Integer)
)
size_charts_table = sa.table(
    "size_charts",
    sa.column("brand_id", sa.Integer),
    sa.column("model_id", sa.Integer),
    sa.column("size_label", sa.String),
    sa.column("foot_length_min", sa.Numeric(4, 1)),
    sa.column("foot_length_max", sa.Numeric(4, 1)),
    sa.column("size_cm", sa.Numeric(4, 1)),
)


def read_csv(name: str) -> list[dict[str, str]]:
    with open(DATA_DIR / name, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def build_models():
    """models_town.csv → shoe_models・model_purposes の行。おかしな値があれば止める"""
    models, model_purposes = [], []
    model_ids: dict[tuple[str, str], int] = {}
    for model_id, r in enumerate(read_csv("models_town.csv"), start=FIRST_MODEL_ID):
        key = (r["brand"], r["model_code"])
        if r["brand"] not in BRAND_IDS:
            raise ValueError(f"models_town.csv: 街歩きのブランドではない: {key}")
        if not r["model_code"] or key in model_ids:
            raise ValueError(f"models_town.csv: 型番が空か、同じブランドで重なっている: {key}")
        if r["is_wide"] not in ("true", "false"):
            raise ValueError(f"models_town.csv: is_wide は true / false: {key} {r['is_wide']!r}")
        model_ids[key] = model_id
        models.append({
            "id": model_id,
            "brand_id": BRAND_IDS[r["brand"]],
            "name": r["model_name"],
            "model_code": r["model_code"],
            "is_wide": r["is_wide"] == "true",
            "image_url": r["image_url"] or None,
        })
        for name in r["purposes"].split(";"):
            name = name.strip()
            if name not in PURPOSE_IDS:
                raise ValueError(f"models_town.csv: 用途の名前が purposes にない: {key} {name!r}")
            model_purposes.append({"model_id": model_id, "purpose_id": PURPOSE_IDS[name]})
    return models, model_purposes, model_ids


def build_size_charts(csv_name: str, brand_ids: dict[str, int], model_ids: dict[tuple[str, str], int]):
    """サイズ表の CSV → size_charts の行（b817028c5888 と同じ計算）

    各行の足長 = foot_length（空欄なら size_cm）。min = その足長、
    max = 1つ上のサイズの足長 − 0.1（いちばん大きいサイズは 足長 + 0.4）
    brand_ids にないブランドの行は読み飛ばす
    """
    tables: dict[tuple[str, str], list[dict[str, str]]] = {}
    for r in read_csv(csv_name):
        if r["brand"] in brand_ids:
            tables.setdefault((r["brand"], r["model_code"]), []).append(r)

    rows_out = []
    for (brand, model_code), rows in tables.items():
        model_id = None
        if model_code:
            if (brand, model_code) not in model_ids:
                raise ValueError(f"{csv_name}: モデルの CSV にない型番: {brand} {model_code}")
            model_id = model_ids[(brand, model_code)]
        for r in rows:
            if not SIZE_LABEL_PATTERN.match(r["size_label"]):
                raise ValueError(f"{csv_name}: size_label は cm の数字（例: 26.5）: {brand} {r['size_label']!r}")
        rows = sorted(rows, key=lambda r: Decimal(r["size_cm"]))
        labels = [r["size_label"] for r in rows]
        if len(set(labels)) != len(labels):
            raise ValueError(f"{csv_name}: 同じ表に同じサイズが2行ある: {brand} {model_code}")

        feet = [Decimal(r["foot_length"] or r["size_cm"]) for r in rows]
        for i, r in enumerate(rows):
            foot_min = feet[i]
            foot_max = feet[i + 1] - STEP if i + 1 < len(rows) else feet[i] + LAST_SIZE_MARGIN
            if foot_max < foot_min:
                raise ValueError(f"{csv_name}: 足長が大きい順になっていない: {brand} {r['size_label']}")
            rows_out.append({
                "brand_id": brand_ids[brand],
                "model_id": model_id,
                "size_label": r["size_label"],
                "foot_length_min": foot_min,
                "foot_length_max": foot_max,
                "size_cm": Decimal(r["size_cm"]),
            })
    return rows_out


def _brand_id_list(names) -> str:
    return ", ".join(str(BRAND_IDS[n]) for n in names)


def upgrade() -> None:
    """Upgrade schema."""
    models, model_purposes, model_ids = build_models()
    size_charts = build_size_charts("size_charts_town.csv", BRAND_IDS, model_ids)
    brands_in_charts = {row["brand_id"] for row in size_charts}
    if brands_in_charts != set(BRAND_IDS.values()):
        raise ValueError("size_charts_town.csv: 街歩きの4ブランドの表がそろっていない")

    # 1. ⚠ adidas・NIKE の古いブランド共通の表を消す（新しい表で置き換えるため）
    op.execute(
        f"DELETE FROM size_charts WHERE brand_id IN ({_brand_id_list(REPLACED_BRANDS)}) AND model_id IS NULL"
    )

    # 2. 街歩きのモデル・用途・サイズ表を入れる（外部キーがあるので、モデルから順に）
    op.bulk_insert(shoe_models_table, models)
    op.bulk_insert(model_purposes_table, model_purposes)
    op.bulk_insert(size_charts_table, size_charts)


def downgrade() -> None:
    """Downgrade schema."""
    models, _, _ = build_models()
    last_model_id = FIRST_MODEL_ID + len(models) - 1
    # 入れたものを消す（指す側から順に）
    op.execute(f"DELETE FROM size_charts WHERE brand_id IN ({_brand_id_list(BRAND_IDS)}) AND model_id IS NULL")
    op.execute(f"DELETE FROM model_purposes WHERE model_id BETWEEN {FIRST_MODEL_ID} AND {last_model_id}")
    op.execute(f"DELETE FROM shoe_models WHERE id BETWEEN {FIRST_MODEL_ID} AND {last_model_id}")
    # adidas・NIKE の古い表を size_charts.csv から入れ直す
    old_brand_ids = {name: BRAND_IDS[name] for name in REPLACED_BRANDS}
    op.bulk_insert(size_charts_table, build_size_charts("size_charts.csv", old_brand_ids, {}))
