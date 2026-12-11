"""6-10 好みのグループと重みを入れる

Revision ID: c012e12aa90e
Revises: 80c848b3b890
Create Date: 2026-12-12 02:50:00

docs/04 model_clusters・model_cluster_weights、docs/07_ml の H-3、docs/08 の 6-10
- migrations/data/clusters.csv        → model_clusters（cluster_id, name）
- migrations/data/cluster_weights.csv → model_cluster_weights（cluster_id, brand, model_code, weight）
  - brand（brands.name）と model_code で shoe_models を探して model_id にする
  - 見つからない行・おかしな値があれば、何も入れずに止める

CSV は ②b-3 が作ったもの（hackathon-data/ml/grouping/out/）をそのまま写した。
CSV をあとで作り直したときは、この手順ファイルは書き換えず、入れ直す手順ファイルを足す
"""
import csv
import re
from pathlib import Path
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c012e12aa90e'
down_revision: Union[str, Sequence[str], None] = '80c848b3b890'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
WEIGHT_PATTERN = re.compile(r"^\d{1,2}(\.\d{1,4})?$")  # DECIMAL(6,4): 小数点以下 4 桁まで

model_clusters_table = sa.table(
    "model_clusters", sa.column("id", sa.Integer), sa.column("name", sa.String)
)
model_cluster_weights_table = sa.table(
    "model_cluster_weights",
    sa.column("cluster_id", sa.Integer),
    sa.column("model_id", sa.Integer),
    sa.column("weight", sa.Numeric(6, 4)),
)


def read_csv(name: str) -> list[dict[str, str]]:
    with open(DATA_DIR / name, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def build_clusters() -> list[dict]:
    rows = []
    for r in read_csv("clusters.csv"):
        if not r["cluster_id"].isdigit() or not (1 <= len(r["name"]) <= 50):
            raise ValueError(f"clusters.csv: cluster_id は整数、name は 1〜50 文字: {r}")
        rows.append({"id": int(r["cluster_id"]), "name": r["name"]})
    if len({r["id"] for r in rows}) != len(rows):
        raise ValueError("clusters.csv: 同じ cluster_id が2行ある")
    return rows


def build_weights(conn, cluster_ids: set[int]) -> list[dict]:
    # (ブランド名, 型番) → model_id。DB にある shoe_models から引く
    model_ids = {
        (brand, code): model_id
        for model_id, brand, code in conn.execute(sa.text(
            "SELECT m.id, b.name, m.model_code FROM shoe_models m JOIN brands b ON b.id = m.brand_id"
        ))
    }
    rows, missing = [], []
    for r in read_csv("cluster_weights.csv"):
        key = (r["brand"], r["model_code"])
        if key not in model_ids:
            missing.append(key)
            continue
        cluster_id = int(r["cluster_id"])
        if cluster_id not in cluster_ids:
            raise ValueError(f"cluster_weights.csv: clusters.csv にない cluster_id: {cluster_id}")
        if not WEIGHT_PATTERN.match(r["weight"]) or float(r["weight"]) <= 0:
            raise ValueError(f"cluster_weights.csv: weight は 0 より大きく、小数点以下 4 桁まで: {r}")
        rows.append({"cluster_id": cluster_id, "model_id": model_ids[key], "weight": r["weight"]})
    if missing:
        raise ValueError(f"cluster_weights.csv: shoe_models に見つからないモデル: {missing}")
    keys = [(r["cluster_id"], r["model_id"]) for r in rows]
    if len(set(keys)) != len(keys):
        raise ValueError("cluster_weights.csv: 同じグループ・モデルの組が2行ある")
    return rows


def upgrade() -> None:
    """Upgrade schema."""
    clusters = build_clusters()
    weights = build_weights(op.get_bind(), {c["id"] for c in clusters})
    # グループ → 重みの順に入れる（重みがグループを指すため）
    op.bulk_insert(model_clusters_table, clusters)
    op.bulk_insert(model_cluster_weights_table, weights)


def downgrade() -> None:
    """Downgrade schema."""
    # 入れたものを消す（指す側から順に）。どちらの表も、この手順ファイルで入れたものだけが入っている
    op.execute("DELETE FROM model_cluster_weights")
    op.execute("DELETE FROM model_clusters")
