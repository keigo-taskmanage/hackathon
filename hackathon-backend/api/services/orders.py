# 2.5 購入・取引（A-41〜A-45）の処理の中身（docs/06 3章の services）
# アプリのルールはここに書く:
# - 購入: 削除済みは 404、自分の出品は 400、売り切れは 409。
#   「出品を sold にする」と「orders に1行入れる」は1つのトランザクション（docs/04 設計のポイント 1）
# - 取引: 買い手・売り手以外は 403。順番は purchased → shipped → delivered で、違う操作は 409
#   発送は売り手だけ、受け取り・フィット報告は買い手だけ
# - フィット報告: 到着後に1回だけ。足の寸法は foot_profiles から写す（足の情報がなければ 400）

from datetime import datetime, timezone

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from api.errors import AppError
from api.models import FitReport, Order, User
from api.repositories import listings as listings_repository
from api.repositories import orders as orders_repository
from api.repositories import search as search_repository
from api.repositories import users as users_repository
from api.schemas import (
    FitReportCreateRequest,
    FitReportResponse,
    OrderDetailResponse,
    PurchaseResponse,
)


def _now_utc() -> datetime:
    """今の時刻（UTC）。DB の日時の列はタイムゾーンを持たないので、外して入れる

    DB の列は秒までなので、1秒未満は切り捨てる（そのままだと DB が四捨五入して、
    返事の時刻と、後で A-42 で読んだ時刻が1秒ずれることがある）
    """
    return datetime.now(timezone.utc).replace(tzinfo=None, microsecond=0)


def _sold_out() -> AppError:
    return AppError(409, "LISTING_SOLD_OUT", "この商品はすでに売り切れです")


def _invalid_status(message: str) -> AppError:
    return AppError(409, "INVALID_ORDER_STATUS", message)


# ===== A-41 購入する =====


async def purchase_listing(db: AsyncSession, user: User, listing_id: int) -> PurchaseResponse:
    # 出品の行にロックを付けて読む（back 2.4 の関数）。
    # 2人が同時に押しても、後の人は前の人の購入が終わるまで待ち、待った後は sold が見える
    listing = await listings_repository.find_listing_for_update(db, listing_id)
    if listing is None or listing.status == "deleted":
        raise AppError(404, "NOT_FOUND", "出品が見つかりません")
    if listing.seller_id == user.id:
        raise AppError(400, "CANNOT_BUY_OWN_LISTING", "自分の出品は購入できません")
    if listing.status != "on_sale":
        raise _sold_out()

    # ここから下は、2つとも成功したときだけ commit で確定する
    listing.status = "sold"
    order = Order(
        listing_id=listing.id,
        buyer_id=user.id,
        price=listing.price,  # 売れた価格を残す（後で出品価格が変わっても残る）
        status="purchased",
        purchased_at=_now_utc(),
    )
    try:
        await orders_repository.add_order(db, order)
    except IntegrityError:
        # orders.listing_id の UNIQUE に断られた = もう誰かが買っていた。全部取り消す
        await db.rollback()
        raise _sold_out()
    await db.commit()
    return PurchaseResponse(order_id=order.id, status=order.status)


# ===== A-42〜A-45 共通: 取引の当事者か =====


async def _find_my_order(
    db: AsyncSession, user: User, order_id: int, for_update: bool = False
) -> tuple[Order, str]:
    """取引と、その中での自分の役割（buyer / seller）を返す

    - ない → 404 NOT_FOUND
    - 買い手でも売り手でもない → 403 FORBIDDEN
    """
    if for_update:
        order = await orders_repository.find_order_for_update(db, order_id)
    else:
        order = await orders_repository.find_order(db, order_id)
    if order is None:
        raise AppError(404, "NOT_FOUND", "取引が見つかりません")
    if order.buyer_id == user.id:
        return order, "buyer"
    listing = await search_repository.find_listing(db, order.listing_id)
    if listing is not None and listing.seller_id == user.id:
        return order, "seller"
    raise AppError(403, "FORBIDDEN", "この取引を見る権限がありません")


async def _to_detail(db: AsyncSession, order: Order, my_role: str) -> OrderDetailResponse:
    """取引の行から、A-42〜A-44 で返す形を作る"""
    listing, brand_name, model_name = await orders_repository.find_listing_with_names(
        db, order.listing_id
    )
    if listing.model_id is None:
        # 「その他」の出品は、売り手が入力した名前を使う
        brand_name = listing.other_brand_name
        model_name = listing.other_model_name
    thumbnails = await search_repository.find_thumbnails(db, [listing.id])
    report = await orders_repository.find_fit_report(db, order.id)
    return OrderDetailResponse(
        order_id=order.id,
        listing_id=listing.id,
        my_role=my_role,
        status=order.status,
        brand_name=brand_name or "",
        model_name=model_name or "",
        size_label=listing.size_label,
        condition_rank=listing.condition_rank,
        price=order.price,
        thumbnail_url=thumbnails.get(listing.id),
        purchased_at=order.purchased_at,
        shipped_at=order.shipped_at,
        delivered_at=order.delivered_at,
        fit_report=(
            FitReportResponse(length_fit=report.length_fit, width_fit=report.width_fit)
            if report
            else None
        ),
    )


# ===== A-42 取引の詳細 =====


async def get_order(db: AsyncSession, user: User, order_id: int) -> OrderDetailResponse:
    order, my_role = await _find_my_order(db, user, order_id)
    return await _to_detail(db, order, my_role)


# ===== A-43 発送した（売り手だけ） =====


async def ship_order(db: AsyncSession, user: User, order_id: int) -> OrderDetailResponse:
    order, my_role = await _find_my_order(db, user, order_id, for_update=True)
    if my_role != "seller":
        raise AppError(403, "FORBIDDEN", "発送できるのは売り手だけです")
    if order.status != "purchased":
        raise _invalid_status("この取引はすでに発送済みです")
    order.status = "shipped"
    order.shipped_at = _now_utc()
    await db.commit()
    return await _to_detail(db, order, my_role)


# ===== A-44 受け取った（買い手だけ） =====


async def deliver_order(db: AsyncSession, user: User, order_id: int) -> OrderDetailResponse:
    order, my_role = await _find_my_order(db, user, order_id, for_update=True)
    if my_role != "buyer":
        raise AppError(403, "FORBIDDEN", "受け取りできるのは買い手だけです")
    if order.status == "purchased":
        raise _invalid_status("まだ発送されていません")
    if order.status != "shipped":
        raise _invalid_status("この取引はすでに受け取り済みです")
    order.status = "delivered"
    order.delivered_at = _now_utc()
    await db.commit()
    return await _to_detail(db, order, my_role)


# ===== A-45 フィット報告（買い手だけ・到着後に1回） =====


def _already_reported() -> AppError:
    return AppError(409, "FIT_REPORT_ALREADY_EXISTS", "フィット報告はすでに送られています")


async def create_fit_report(
    db: AsyncSession, user: User, order_id: int, request: FitReportCreateRequest
) -> FitReportResponse:
    order, my_role = await _find_my_order(db, user, order_id)
    if my_role != "buyer":
        raise AppError(403, "FORBIDDEN", "フィット報告ができるのは買い手だけです")
    if order.status != "delivered":
        raise _invalid_status("受け取った後に報告できます")
    if await orders_repository.find_fit_report(db, order.id) is not None:
        raise _already_reported()

    # 報告した時点の足の寸法を写しておく（docs/04 設計のポイント 2）。back 2.1 の関数
    profile = await users_repository.find_foot_profile(db, user.id)
    if profile is None:
        # 足の寸法がない報告は学習データにならないので断る（Keigo の決定 2026-12-09）
        raise AppError(
            400, "VALIDATION_ERROR", "足の情報が登録されていません。先に足の情報を登録してください"
        )

    report = FitReport(
        order_id=order.id,
        length_fit=request.length_fit,
        width_fit=request.width_fit,
        foot_length_at_report=profile.foot_length,
        foot_width_at_report=profile.foot_width,
        created_at=_now_utc(),
    )
    try:
        await orders_repository.add_fit_report(db, report)
    except IntegrityError:
        # 同時に2回送られて、order_id の UNIQUE に断られた
        await db.rollback()
        raise _already_reported()
    await db.commit()
    return FitReportResponse(length_fit=report.length_fit, width_fit=report.width_fit)
