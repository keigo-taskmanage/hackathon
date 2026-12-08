# 2.4 出品（A-33〜A-36）の DB の読み書き（docs/06 3章の repositories）
# ここでは DB の行を読み書きするだけ。アプリのルール（自分の出品か・売れていないか など）は services に書く
# 保存の確定（commit）は services で行う

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.models import Listing, ListingImage, Purpose, ShoeModel

# 予測価格の基準に使う出品の状態（docs/05 3章 A-33: on_sale と sold）
PRICE_BASE_STATUSES = ("on_sale", "sold")


async def find_model(db: AsyncSession, model_id: int) -> ShoeModel | None:
    return await db.get(ShoeModel, model_id)


async def find_purpose(db: AsyncSession, purpose_id: int) -> Purpose | None:
    return await db.get(Purpose, purpose_id)


async def find_prices_of_model(db: AsyncSession, model_id: int) -> list[int]:
    """同じモデルの出品（出品中と売れた出品）の価格を全部（A-33 の基準の価格に使う）"""
    result = await db.execute(
        select(Listing.price).where(
            Listing.model_id == model_id, Listing.status.in_(PRICE_BASE_STATUSES)
        )
    )
    return list(result.scalars().all())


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
