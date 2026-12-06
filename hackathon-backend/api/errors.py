# どのエラーも docs/05 1.3 の形で返すための仕組み（docs/05 1.3・1.7・1.8、docs/08 2-1）
#
#   {"error": {"code": "LISTING_SOLD_OUT", "message": "この商品はすでに売り切れです"}}
#
# 使い方（各 API のチャット）:
#   from api.errors import AppError
#   raise AppError(409, "LISTING_SOLD_OUT", "この商品はすでに売り切れです")
#   code は docs/05 1.7 の表にあるものだけを使う。ないものが要るときは設計相談チャットへ

import logging

from fastapi import FastAPI, Request
from fastapi.exception_handlers import http_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.types import ASGIApp, Message, Receive, Scope, Send

logger = logging.getLogger(__name__)


class AppError(Exception):
    """API の中で「決まった形のエラー」を返したいときに投げる例外"""

    def __init__(self, status: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message


def error_response(
    status: int, code: str, message: str, headers: dict[str, str] | None = None
) -> JSONResponse:
    """1.3 の形の JSON を返す"""
    return JSONResponse(
        status_code=status,
        content={"error": {"code": code, "message": message}},
        headers=headers,
    )


# FastAPI が自分で出すエラー（存在しない URL など）の status → 1.7 の code と message
HTTP_STATUS_TO_ERROR = {
    400: ("VALIDATION_ERROR", "入力が正しくありません"),
    401: ("UNAUTHORIZED", "ログインしてください"),
    403: ("FORBIDDEN", "この操作をする権限がありません"),
    404: ("NOT_FOUND", "見つかりません"),
    405: ("METHOD_NOT_ALLOWED", "この URL は、このメソッドでは使えません"),
    500: ("INTERNAL_ERROR", "サーバーでエラーが起きました"),
}


async def handle_app_error(request: Request, exc: Exception) -> Response:
    """AppError → その status・code・message で返す"""
    assert isinstance(exc, AppError)
    return error_response(exc.status, exc.code, exc.message)


async def handle_validation_error(request: Request, exc: Exception) -> Response:
    """入力の間違い → 422 ではなく 400 の VALIDATION_ERROR で返す（1.7 の注意）"""
    assert isinstance(exc, RequestValidationError)
    # どの項目が間違っているかを message に入れる（例: body.price、query.page）
    fields = [
        "JSON の書き方"
        if error["type"] == "json_invalid"
        else ".".join(str(part) for part in error["loc"])
        for error in exc.errors()
    ]
    message = "入力が正しくありません"
    if fields:
        message += f"（{'、'.join(dict.fromkeys(fields))}）"
    return error_response(400, "VALIDATION_ERROR", message)


async def handle_http_exception(request: Request, exc: Exception) -> Response:
    """FastAPI・Starlette が出すエラー（存在しない URL の 404 など）→ 1.3 の形で返す"""
    assert isinstance(exc, StarletteHTTPException)
    if exc.status_code in HTTP_STATUS_TO_ERROR:
        code, message = HTTP_STATUS_TO_ERROR[exc.status_code]
        return error_response(exc.status_code, code, message, headers=exc.headers)
    # 1.7 にない status は、設計相談で code が決まるまで FastAPI の初期の形で返す（08 2-1）
    return await http_exception_handler(request, exc)


class UnexpectedErrorMiddleware:
    """予期しないエラー → 500 の INTERNAL_ERROR で返す。詳しい中身は返さず、ログにだけ出す

    FastAPI に `Exception` のハンドラーを登録すると、CORS より外側で動くため、
    返事に CORS のヘッダーが付かない（ブラウザでは「CORS エラー」に見えてしまう）。
    そこで、CORS の内側に置くミドルウェアとして作る。
    """

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        response_started = False

        async def send_and_remember(message: Message) -> None:
            nonlocal response_started
            if message["type"] == "http.response.start":
                response_started = True
            await send(message)

        try:
            await self.app(scope, receive, send_and_remember)
        except Exception:
            logger.exception("予期しないエラー: %s %s", scope["method"], scope["path"])
            if response_started:
                # 返事を送り始めた後は作り直せないので、そのまま FastAPI に任せる
                raise
            code, message = HTTP_STATUS_TO_ERROR[500]
            await error_response(500, code, message)(scope, receive, send)


def register_error_handlers(app: FastAPI) -> None:
    """main.py から呼ぶ。CORSMiddleware を足すより前に呼ぶこと"""
    app.add_exception_handler(AppError, handle_app_error)
    app.add_exception_handler(RequestValidationError, handle_validation_error)
    app.add_exception_handler(StarletteHTTPException, handle_http_exception)
    app.add_middleware(UnexpectedErrorMiddleware)
