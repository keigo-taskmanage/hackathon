"""ブランド・モデル・用途・サイズ表の初期データを入れる（migrations/data の CSV から）

Revision ID: b817028c5888
Revises: 88186e2c3378
Create Date: 2026-12-08 08:54:16.675566

docs/04「集めるデータの形」・docs/08 の 4-0d
- migrations/data/models.csv      → brands・shoe_models・model_purposes
- migrations/data/size_charts.csv → size_charts（foot_length_min・max はここで計算する）

ID は決まった順に 1 から付ける（手元と本番で同じ値にするため。purposes と同じ考え方）
CSV をあとで直したとき（例: NIKE の表）は、この手順ファイルは書き換えず、
直した部分を入れ直す手順ファイルを足す（この手順ファイルは、一度動いた DB では二度と動かないため）
"""
import csv
import re
from decimal import Decimal
from pathlib import Path
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'b817028c5888'
down_revision: Union[str, Sequence[str], None] = '88186e2c3378'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

DATA_DIR = Path(__file__).resolve().parent.parent / "data"

# ブランド（docs/04 brands）。この順に id 1〜5 を付ける
BRAND_NAMES = ["Caravan", "mont-bell", "Salomon", "adidas", "NIKE"]

# 用途の名前 → id（docs/04 の初期データ。230940f231ca で入れた値）
PURPOSE_IDS = {
    "ビンディング（自転車）": 1,
    "登山": 2,
    "ゴルフ": 3,
    "ウインタースポーツ": 4,
    "マリン": 5,
    "キャンプ": 6,
}

# 表記サイズは「cm の数字で小数第1位まで」（例: 26.5）
SIZE_LABEL_PATTERN = re.compile(r"^\d{2}\.\d$")

# いちばん大きいサイズの foot_length_max = 足長 + 0.4（docs/04）
LAST_SIZE_MARGIN = Decimal("0.4")
STEP = Decimal("0.1")


def read_csv(name: str) -> list[dict[str, str]]:
    with open(DATA_DIR / name, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def build_rows():
    """CSV を読み、各テーブルに入れる行を作る。おかしな値があれば止める（ValueError）

    止まると API は起動せず、本番では古い版が動き続ける（DB も変わらない）
    """
    models_csv = read_csv("models.csv")
    charts_csv = read_csv("size_charts.csv")

    # --- brands ---
    used = {r["brand"] for r in models_csv} | {r["brand"] for r in charts_csv}
    if used != set(BRAND_NAMES):
        raise ValueError(f"CSV のブランドが docs/04 の5社と違う: {sorted(used)}")
    brand_ids = {name: i for i, name in enumerate(BRAND_NAMES, start=1)}
    brands = [{"id": i, "name": name} for name, i in brand_ids.items()]

    # --- shoe_models・model_purposes（models.csv の順に id 1, 2, ...）---
    models, model_purposes = [], []
    model_ids: dict[tuple[str, str], int] = {}  # (ブランド, 型番) → model_id
    for model_id, r in enumerate(models_csv, start=1):
        key = (r["brand"], r["model_code"])
        if not r["model_code"] or key in model_ids:
            raise ValueError(f"models.csv: 型番が空か、同じブランドで重なっている: {key}")
        if r["is_wide"] not in ("true", "false"):
            raise ValueError(f"models.csv: is_wide は true / false: {key} {r['is_wide']!r}")
        model_ids[key] = model_id
        models.append({
            "id": model_id,
            "brand_id": brand_ids[r["brand"]],
            "name": r["model_name"],
            "model_code": r["model_code"],
            "is_wide": r["is_wide"] == "true",
            "image_url": r["image_url"] or None,  # 空欄なら NULL（最初の1周は全部空欄）
        })
        # purposes は「登山;キャンプ」のように ; で区切った用途の名前
        for name in r["purposes"].split(";"):
            name = name.strip()
            if name not in PURPOSE_IDS:
                raise ValueError(f"models.csv: 用途の名前が purposes にない: {key} {name!r}")
            model_purposes.append({"model_id": model_id, "purpose_id": PURPOSE_IDS[name]})

    # --- size_charts ---
    # 1つの表 = 同じ (ブランド, 型番) の行。型番が空ならブランド共通の表
    tables: dict[tuple[str, str], list[dict[str, str]]] = {}
    for r in charts_csv:
        tables.setdefault((r["brand"], r["model_code"]), []).append(r)

    size_charts = []
    for (brand, model_code), rows in tables.items():
        model_id = None
        if model_code:
            if (brand, model_code) not in model_ids:
                raise ValueError(f"size_charts.csv: models.csv にない型番: {brand} {model_code}")
            model_id = model_ids[(brand, model_code)]

        for r in rows:
            if not SIZE_LABEL_PATTERN.match(r["size_label"]):
                raise ValueError(f"size_charts.csv: size_label は cm の数字（例: 26.5）: {brand} {r['size_label']!r}")
        rows = sorted(rows, key=lambda r: Decimal(r["size_cm"]))  # 小さいサイズから順に
        labels = [r["size_label"] for r in rows]
        if len(set(labels)) != len(labels):
            raise ValueError(f"size_charts.csv: 同じ表に同じサイズが2行ある: {brand} {model_code}")

        # 各行の足長: foot_length。空欄なら size_cm（日本の靴の cm は足長を表すため）
        feet = [Decimal(r["foot_length"] or r["size_cm"]) for r in rows]
        for i, r in enumerate(rows):
            foot_min = feet[i]
            if i + 1 < len(rows):
                foot_max = feet[i + 1] - STEP  # 1つ上のサイズの足長 − 0.1
            else:
                foot_max = feet[i] + LAST_SIZE_MARGIN  # いちばん大きいサイズ
            if foot_max < foot_min:
                raise ValueError(f"size_charts.csv: 足長が大きい順になっていない: {brand} {r['size_label']}")
            size_charts.append({
                "brand_id": brand_ids[brand],
                "model_id": model_id,
                "size_label": r["size_label"],
                "foot_length_min": foot_min,
                "foot_length_max": foot_max,
                "size_cm": Decimal(r["size_cm"]),
            })

    return brands, models, model_purposes, size_charts


def upgrade() -> None:
    """Upgrade schema."""
    brands, models, model_purposes, size_charts = build_rows()

    # 入れる先のテーブル（列の名前と型だけ書けばよい）
    brands_table = sa.table("brands", sa.column("id", sa.Integer), sa.column("name", sa.String))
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

    # 外部キーがあるので、指される側（brands）から順に入れる
    op.bulk_insert(brands_table, brands)
    op.bulk_insert(shoe_models_table, models)
    op.bulk_insert(model_purposes_table, model_purposes)
    op.bulk_insert(size_charts_table, size_charts)


def downgrade() -> None:
    """Downgrade schema."""
    # この手順ファイルで入れた行を消す。外部キーがあるので、指す側から順に消す
    # （出品や普段の靴がこれらを指していると消せない。そのときは先にそちらを消す）
    op.execute("DELETE FROM size_charts")
    op.execute("DELETE FROM model_purposes")
    op.execute("DELETE FROM shoe_models")
    op.execute("DELETE FROM brands")
