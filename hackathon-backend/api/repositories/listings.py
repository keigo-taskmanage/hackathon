# 2.4 出品（A-31・A-33〜A-37）の DB と Cloud Storage の読み書き（docs/06 3章の repositories）
# ここでは読み書きするだけ。アプリのルール（自分の出品か・売れていないか など）は services に書く
# DB の保存の確定（commit）は services で行う

import asyncio
import os
import uuid

from google.cloud import storage
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.models import Brand, Listing, ListingImage, ModelPurpose, Purpose, ShoeModel


async def find_model(db: AsyncSession, model_id: int) -> ShoeModel | None:
    return await db.get(ShoeModel, model_id)


async def find_purpose(db: AsyncSession, purpose_id: int) -> Purpose | None:
    return await db.get(Purpose, purpose_id)


async def find_model_for_price(
    db: AsyncSession, model_id: int
) -> tuple[str, str | None, int | None] | None:
    """A-33 の予測に使う、モデルの (ブランド名, 型番, 日本の定価)。ないモデルなら None

    型番・定価は NULL のことがある（A-37 で足したモデルなど。docs/04 shoe_models）
    """
    result = await db.execute(
        select(Brand.name, ShoeModel.model_code, ShoeModel.retail_price_jpy)
        .join(Brand, Brand.id == ShoeModel.brand_id)
        .where(ShoeModel.id == model_id)
    )
    row = result.first()
    return (row[0], row[1], row[2]) if row else None


async def find_listing_for_update(db: AsyncSession, listing_id: int) -> Listing | None:
    """編集・削除する出品を1件。なければ None

    with_for_update: この行に「書き込み中」の印（ロック）を付ける。
    同じときに購入（A-41）されても、片方が終わるまでもう片方は待つので、
    「売れた出品を編集してしまう」ことが起きない
    """
    result = await db.execute(
        select(Listing).where(Listing.id == listing_id).with_for_update()
    )
    return result.scalar_one_or_none()


async def add_listing(db: AsyncSession, listing: Listing) -> Listing:
    db.add(listing)
    # flush: DB に送って、id を決めてもらう（写真の行に listing_id を入れるため）。まだ確定はしない
    await db.flush()
    return listing


async def replace_images(
    db: AsyncSession, listing_id: int, image_urls: list[str], size_tag_image_url: str
) -> None:
    """出品の写真を、送られたものに全部入れ替える（新しい出品なら、ただ入れるだけ）

    表示の順番は、通常の写真を送られた順に 1, 2, …、サイズタグを最後にする
    """
    await db.execute(delete(ListingImage).where(ListingImage.listing_id == listing_id))
    images = [
        ListingImage(listing_id=listing_id, url=url, kind="normal", sort_order=i)
        for i, url in enumerate(image_urls, start=1)
    ]
    images.append(
        ListingImage(
            listing_id=listing_id,
            url=size_tag_image_url,
            kind="size_tag",
            sort_order=len(image_urls) + 1,
        )
    )
    db.add_all(images)
    await db.flush()


# ===== 写真の保存（Cloud Storage。docs/06 4章） =====
# バケットは手元と本番で同じ1つ。名前は環境変数 GCS_BUCKET_NAME で受け取る
# - 本番（Cloud Run）: Cloud Run のサービスアカウントの権限で書き込む（鍵のファイルは要らない）
# - 手元: gcloud auth application-default login でログインした Google アカウントで書き込む
# バケットは「誰でも読める」設定なので、返す URL はそのままブラウザで開ける

_storage_client: storage.Client | None = None


def _bucket() -> storage.Bucket:
    global _storage_client
    bucket_name = os.environ.get("GCS_BUCKET_NAME")
    if not bucket_name:
        # 設定漏れ。予期しないエラーとして 500 INTERNAL_ERROR になる（api/errors.py）。ログに理由が残る
        raise RuntimeError("環境変数 GCS_BUCKET_NAME が設定されていません")
    if _storage_client is None:
        # 1回だけ作って使い回す（作るたびに認証の準備が走るため）
        _storage_client = storage.Client()
    return _storage_client.bucket(bucket_name)


def _upload(data: bytes, content_type: str, extension: str) -> str:
    # 名前はランダム（uuid）にする。同じ名前で上書きされず、URL から中身を推測されないように
    blob = _bucket().blob(f"listings/{uuid.uuid4().hex}.{extension}")
    blob.upload_from_string(data, content_type=content_type)
    # https://storage.googleapis.com/<バケット名>/listings/xxxx.jpg（docs/05 3章 A-31）
    return blob.public_url


async def save_image(data: bytes, content_type: str, extension: str) -> str:
    """写真を Cloud Storage に保存し、URL を返す

    google-cloud-storage は「終わるまで待つ」作りなので、別のスレッドで動かす
    （そのまま呼ぶと、保存している間ほかのリクエストが止まってしまう）
    """
    return await asyncio.to_thread(_upload, data, content_type, extension)


# ===== A-37 新しいモデルを足す =====


async def find_brand(db: AsyncSession, brand_id: int) -> Brand | None:
    return await db.get(Brand, brand_id)


async def find_model_by_name(db: AsyncSession, brand_id: int, name: str) -> ShoeModel | None:
    """同じブランドで、同じ名前（大文字・小文字は区別しない）のモデル。なければ None"""
    result = await db.execute(
        select(ShoeModel)
        .where(ShoeModel.brand_id == brand_id, func.lower(ShoeModel.name) == name.lower())
        .order_by(ShoeModel.id)
        .limit(1)
    )
    return result.scalar_one_or_none()


async def add_model(db: AsyncSession, model: ShoeModel, purpose_id: int) -> ShoeModel:
    """モデルを1行足し、用途を1つ結ぶ（model_purposes）。確定（commit）は services で行う"""
    db.add(model)
    await db.flush()  # id を決めてもらう（model_purposes に入れるため）
    db.add(ModelPurpose(model_id=model.id, purpose_id=purpose_id))
    await db.flush()
    return model
