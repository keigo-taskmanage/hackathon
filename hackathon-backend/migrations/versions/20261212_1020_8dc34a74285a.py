"""6-23 デモの出品（19 件）を入れる

Revision ID: 8dc34a74285a
Revises: a68f668b0692
Create Date: 2026-12-12 10:20:03

docs/08 の 6-23・3c 章「デモの出品」。中身は migrations/data/demo_listings.csv（docs/report/demo_listings.csv を写したもの）
- listings: 19 件。seller は 1〜3 のアカウントの番号で、下の SELLER_NICKNAMES のニックネームで会員を探す
  - 3 つのどれかが見つからない・2 人以上いるときは、何も入れずに終わる（エラーにしない。手元の DB 用）
- size_cm: そのモデルに使うサイズ表（モデル独自の表があればそれ、なければブランド共通の表）から写す
  - サイズ表にない表記サイズがあれば止める（入れる前に確かめる）
- predicted_price: A-33 と同じ計算（api/ml/a33 の PricePredictor）。計算できなければ NULL
- created_at: 数日に散らす（新しい出品ほど番号が大きい。売れた出品がいちばん古い）
- listing_images: 1 件 4 枚。01 → 02 → heel が normal（sort_order 1〜3）、tag が size_tag（4）。A-34 と同じ並び
  URL は https://storage.googleapis.com/<バケット>/listings/demo/<no>/<名前>.jpg
- 売れた出品（status が sold）は、orders に delivered の 1 件も入れる（買い手は buyer のアカウント）

戻す手順（downgrade）: 写真の URL が listings/demo/ の出品と、その orders（と fit_reports）を消す
"""
import csv
from pathlib import Path
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '8dc34a74285a'
down_revision: Union[str, Sequence[str], None] = 'a68f668b0692'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
A33_DIR = Path(__file__).resolve().parent.parent.parent / "api" / "ml" / "a33"

# デモ用のアカウント（6-21 で Keigo がアプリで会員登録したもの）。番号 → ニックネーム
# メールアドレスはリポジトリに入れないので、ニックネームで探す
SELLER_NICKNAMES = {
    1: "kei2",
    2: "売り役１",  # 数字は全角
    3: "売り役２",  # 数字は全角
}

DEMO_URL_PREFIX = "https://storage.googleapis.com/uttc-c10-watanabe-keigo-48adca-images/listings/demo/"
# 写真の名前・種類・表示の順番（A-34 と同じ: 通常の写真が 1, 2, …、サイズタグが最後）
PHOTOS = [("01", "normal", 1), ("02", "normal", 2), ("heel", "normal", 3), ("tag", "size_tag", 4)]

LISTING_STEP_MINUTES = 7 * 60  # 出品と出品の間（7 時間ずつ。19 件で 5 日半ほどに散らす）
SOLD_LISTED_MINUTES_AGO = 6 * 24 * 60  # 売れた出品は 6 日前に出品
SOLD_TIMELINE_MINUTES_AGO = {  # 売れた出品の取引の時刻（何分前か）
    "purchased_at": 5 * 24 * 60,
    "shipped_at": 4 * 24 * 60 + 12 * 60,
    "delivered_at": 3 * 24 * 60,
}


def read_rows() -> list[dict[str, str]]:
    with open(DATA_DIR / "demo_listings.csv", encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def find_sellers(conn) -> dict[int, int] | None:
    """アカウントの番号 → users.id。1 人でも見つからない・2 人以上いるときは None"""
    user_ids = {}
    for number, nickname in SELLER_NICKNAMES.items():
        ids = [row[0] for row in conn.execute(
            sa.text("SELECT id FROM users WHERE nickname = :nickname"), {"nickname": nickname}
        )]
        if len(ids) != 1:
            print(f"6-23: アカウント {number}（{nickname}）が {len(ids)} 人。デモの出品は入れない")
            return None
        user_ids[number] = ids[0]
    return user_ids


def make_predictor():
    """A-33 と同じ計算の道具。読み込めなければ None（予測価格は NULL にする）"""
    try:
        from api.ml.a33.predict_a33 import PricePredictor
        return PricePredictor(str(A33_DIR))
    except Exception as e:  # noqa: BLE001  予測価格がなくても出品は入れる
        print(f"6-23: 予測価格の計算を読み込めない（NULL にする）: {e}")
        return None


def build_listing(conn, r: dict[str, str], predictor) -> dict:
    """CSV の 1 行 → listings の値。モデル・サイズがおかしければ止める"""
    model = conn.execute(
        sa.text(
            "SELECT m.id, m.brand_id, b.name, m.model_code, m.retail_price_jpy FROM shoe_models m "
            "JOIN brands b ON b.id = m.brand_id WHERE m.id = :id"
        ),
        {"id": int(r["model_id"])},
    ).first()
    if model is None or (model[2], model[3]) != (r["brand"], r["model_code"]):
        raise ValueError(f"demo_listings.csv {r['no']}: モデルが DB と合わない: {r['model_id']} {r['brand']} {r['model_code']}")
    model_id, brand_id, brand_name, model_code, retail_price_jpy = model

    # サイズ表（A-34 と同じ: モデル独自の表があればそれだけ、なければブランド共通の表）
    size_cm = conn.execute(
        sa.text(
            "SELECT size_cm FROM size_charts WHERE size_label = :label AND ("
            " model_id = :model_id OR (model_id IS NULL AND brand_id = :brand_id"
            " AND NOT EXISTS (SELECT 1 FROM size_charts own WHERE own.model_id = :model_id)))"
        ),
        {"label": r["size_label"], "model_id": model_id, "brand_id": brand_id},
    ).scalar()
    if size_cm is None:
        raise ValueError(f"demo_listings.csv {r['no']}: サイズ表にないサイズ: {r['brand']} {r['model_code']} {r['size_label']}")

    predicted_price = None
    if predictor is not None:
        try:
            predicted_price = predictor.predict(
                brand_name=brand_name,
                model_code=model_code,
                retail_price_jpy=retail_price_jpy,
                condition_rank=r["condition_rank"],
                item_name=r["item_name"] or None,
                color=r["color"] or None,
            )
        except Exception as e:  # noqa: BLE001
            print(f"6-23: {r['no']} の予測価格を計算できない（NULL にする）: {e}")

    return {
        "model_id": model_id,
        "size_label": r["size_label"],
        "size_cm": size_cm,
        "condition_rank": r["condition_rank"],
        "price": int(r["price"]),
        "purchase_year": int(r["purchase_year"]),
        "predicted_price": predicted_price,
        "description": r["description"] or None,
        "item_name": r["item_name"] or None,
        "color": r["color"] or None,
        "status": r["status"],
    }


def upgrade() -> None:
    """Upgrade schema."""
    conn = op.get_bind()
    rows = read_rows()
    sellers = find_sellers(conn)
    if sellers is None:
        return

    # 先に全部の行を確かめて値を作る（途中で止まって半分だけ入る、を防ぐ）
    predictor = make_predictor()
    listings = []
    for r in rows:
        if int(r["seller"]) not in sellers or (r["buyer"] and int(r["buyer"]) not in sellers):
            raise ValueError(f"demo_listings.csv {r['no']}: seller・buyer は 1〜3")
        if r["status"] not in ("on_sale", "sold") or (r["status"] == "sold") != bool(r["buyer"]):
            raise ValueError(f"demo_listings.csv {r['no']}: status は on_sale か sold、sold のときだけ buyer を書く")
        listings.append((r, build_listing(conn, r, predictor)))

    for i, (r, values) in enumerate(listings, start=1):
        minutes_ago = SOLD_LISTED_MINUTES_AGO if r["status"] == "sold" else (len(rows) + 1 - i) * LISTING_STEP_MINUTES
        result = conn.execute(
            sa.text(
                "INSERT INTO listings (seller_id, model_id, size_label, size_cm, condition_rank, price, purchase_year,"
                " predicted_price, description, item_name, color, status, created_at, updated_at)"
                " VALUES (:seller_id, :model_id, :size_label, :size_cm, :condition_rank, :price, :purchase_year,"
                " :predicted_price, :description, :item_name, :color, :status,"
                " NOW() - INTERVAL :minutes MINUTE, NOW() - INTERVAL :minutes MINUTE)"
            ),
            {**values, "seller_id": sellers[int(r["seller"])], "minutes": minutes_ago},
        )
        listing_id = result.lastrowid
        no = r["no"].zfill(2)
        for name, kind, sort_order in PHOTOS:
            conn.execute(
                sa.text(
                    "INSERT INTO listing_images (listing_id, url, kind, sort_order)"
                    " VALUES (:listing_id, :url, :kind, :sort_order)"
                ),
                {"listing_id": listing_id, "url": f"{DEMO_URL_PREFIX}{no}/{name}.jpg", "kind": kind, "sort_order": sort_order},
            )
        if r["status"] == "sold":
            conn.execute(
                sa.text(
                    "INSERT INTO orders (listing_id, buyer_id, price, status, purchased_at, shipped_at, delivered_at)"
                    " VALUES (:listing_id, :buyer_id, :price, 'delivered',"
                    " NOW() - INTERVAL :purchased MINUTE, NOW() - INTERVAL :shipped MINUTE,"
                    " NOW() - INTERVAL :delivered MINUTE)"
                ),
                {
                    "listing_id": listing_id,
                    "buyer_id": sellers[int(r["buyer"])],
                    "price": values["price"],
                    "purchased": SOLD_TIMELINE_MINUTES_AGO["purchased_at"],
                    "shipped": SOLD_TIMELINE_MINUTES_AGO["shipped_at"],
                    "delivered": SOLD_TIMELINE_MINUTES_AGO["delivered_at"],
                },
            )


def downgrade() -> None:
    """Downgrade schema."""
    # 写真の URL が listings/demo/ の出品を、指す側から順に消す（fit_reports → orders → 写真 → 出品）
    demo = (
        "SELECT DISTINCT listing_id FROM listing_images"
        f" WHERE url LIKE '{DEMO_URL_PREFIX}%'"
    )
    # MySQL は「消す表を同じ文の中の SELECT で読む」ことができないので、いったん一時表に写す
    op.execute(f"CREATE TEMPORARY TABLE demo_listing_ids AS {demo}")
    op.execute(
        "DELETE FROM fit_reports WHERE order_id IN"
        " (SELECT id FROM orders WHERE listing_id IN (SELECT listing_id FROM demo_listing_ids))"
    )
    op.execute("DELETE FROM orders WHERE listing_id IN (SELECT listing_id FROM demo_listing_ids)")
    op.execute("DELETE FROM listing_images WHERE listing_id IN (SELECT listing_id FROM demo_listing_ids)")
    op.execute("DELETE FROM listings WHERE id IN (SELECT listing_id FROM demo_listing_ids)")
    op.execute("DROP TEMPORARY TABLE demo_listing_ids")
