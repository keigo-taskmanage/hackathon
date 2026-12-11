# 2.4b AI の読み取り・判定（A-32・A-38）の処理の中身（docs/05 1.2・2.4b・3章）
# - AI（OpenAI）はバックエンドからだけ呼ぶ。キーは環境変数 OPENAI_API_KEY（コード・ログに書かない）
# - 送る写真は、A-31 が返したこのアプリのバケットの URL だけ。ほかは 400 VALIDATION_ERROR
# - OpenAI が 20 秒で返らない・エラーのときは 503 AI_UNAVAILABLE（AI が使えなくても出品はできる）
# - A-38 の判定のしかたの文・設定は ②b-1 が作ったもの（api/ml/a38/）。ここでは書き換えない

import asyncio
import base64
import json
import logging
import os
import re
from functools import cache
from pathlib import Path
from typing import Any

import openai
from sqlalchemy.ext.asyncio import AsyncSession

from api.errors import AppError
from api.repositories import masters as masters_repository
from api.schemas import ConditionPredictionResponse, TagRecognitionResponse

logger = logging.getLogger(__name__)

# OpenAI を待つ時間（秒）。これを過ぎたら 503（docs/05 1.2）
AI_TIMEOUT_SECONDS = 20

# a38_config.json がまだ届いていないときに使う仮の設定（届いたら、そちらを使う）
DEFAULT_MODEL = "gpt-4.1-mini"
DEFAULT_TEMPERATURE = 0.0

# ②b-1 が作った判定のしかたの文・設定・見本の写真（hackathon-data/ml/deliver/a38/ をそのまま写したもの）
A38_DIR = Path(__file__).resolve().parent.parent / "ml" / "a38"

# 履き口の 4 段階 → 状態ランク（docs/07 H-1）
LEVEL_TO_RANK = {1: "A", 2: "B", 3: "C", 4: "D"}

REASON_MAX_LENGTH = 100  # docs/05 A-38


# ===== 写真の URL の確認（docs/05 1.2） =====


def check_image_url(image_url: str) -> None:
    """このアプリのバケットの URL でなければ 400。知らない URL を OpenAI に渡さないため"""
    bucket_name = os.environ.get("GCS_BUCKET_NAME")
    if not bucket_name:
        # 設定漏れ。予期しないエラーとして 500 INTERNAL_ERROR になる（api/errors.py）
        raise RuntimeError("環境変数 GCS_BUCKET_NAME が設定されていません")
    prefix = f"https://storage.googleapis.com/{bucket_name}/"
    # 「..」で上のフォルダに出る URL や、空白・改行の入った URL も断る
    if (
        not image_url.startswith(prefix)
        or len(image_url) == len(prefix)
        or ".." in image_url
        or re.search(r"\s", image_url)
    ):
        raise AppError(
            400,
            "VALIDATION_ERROR",
            "入力が正しくありません（body.image_url）。アップロードした写真の URL を送ってください",
        )


# ===== OpenAI の呼び出し =====

_client: openai.AsyncOpenAI | None = None


def _openai_client() -> openai.AsyncOpenAI:
    """1回だけ作って使い回す。キーは環境変数 OPENAI_API_KEY から openai ライブラリが読む"""
    global _client
    if _client is None:
        # max_retries=0: やり直すと 20 秒を超えてしまうので、1回だけ呼ぶ
        _client = openai.AsyncOpenAI(timeout=AI_TIMEOUT_SECONDS, max_retries=0)
    return _client


def _unavailable() -> AppError:
    return AppError(503, "AI_UNAVAILABLE", "AI が使えませんでした。手で選んでください")


async def _ask_json(content: list[dict[str, Any]], model: str, temperature: float) -> dict[str, Any]:
    """写真と文を OpenAI に渡し、答えの JSON を辞書で返す。失敗・時間切れは 503"""
    try:
        response = await asyncio.wait_for(
            _openai_client().chat.completions.create(
                model=model,
                temperature=temperature,
                response_format={"type": "json_object"},  # 答えを必ず JSON にする
                max_tokens=400,
                messages=[{"role": "user", "content": content}],
            ),
            timeout=AI_TIMEOUT_SECONDS,
        )
        text = response.choices[0].message.content
        if not text:
            raise ValueError("答えが空でした")
        answer = json.loads(text)
        if not isinstance(answer, dict):
            raise ValueError("答えが JSON のオブジェクトではありませんでした")
        return answer
    except (openai.OpenAIError, TimeoutError, ValueError) as error:
        # エラーの種類だけをログに出す（中身にキーなどが入ることがあるため、メッセージは出さない）
        logger.warning("OpenAI の呼び出しに失敗しました: %s", type(error).__name__)
        raise _unavailable() from error


def _text(value: Any, max_length: int) -> str | None:
    """AI の答えの文字を整える。文字でない・空なら None、長すぎれば切る"""
    if not isinstance(value, str):
        return None
    value = value.strip()
    return value[:max_length] if value else None


# ===== A-38 状態の判定 =====


@cache
def _a38_settings() -> tuple[str, str, float, list[tuple[int, str]]]:
    """api/ml/a38/ の判定のしかたの文・モデル名・温度・見本の写真を読む（最初の1回だけ）

    返す形: (文, モデル名, 温度, [(見本の level, 写真の data URL), ...])
    - 文は prompt.txt（docs/07 H-1 の名前）、なければ prompt.md
    - a38_config.json がまだなければ、仮の設定（DEFAULT_MODEL・温度 0・見本なし）
    """
    prompt_file = A38_DIR / "prompt.txt"
    if not prompt_file.exists():
        prompt_file = A38_DIR / "prompt.md"
    prompt = prompt_file.read_text(encoding="utf-8")

    config: dict[str, Any] = {}
    config_file = A38_DIR / "a38_config.json"
    if config_file.exists():
        config = json.loads(config_file.read_text(encoding="utf-8"))

    examples: list[tuple[int, str]] = []
    for example in config.get("examples", []):
        # 見本の形は {"file": "level1.jpg", "level": 1}（ファイルは examples/ の中）
        data = (A38_DIR / "examples" / example["file"]).read_bytes()
        mime = "image/png" if example["file"].lower().endswith(".png") else "image/jpeg"
        data_url = f"data:{mime};base64,{base64.b64encode(data).decode('ascii')}"
        examples.append((int(example["level"]), data_url))

    return (
        prompt,
        config.get("model", DEFAULT_MODEL),
        float(config.get("temperature", DEFAULT_TEMPERATURE)),
        examples,
    )


async def predict_condition(image_url: str) -> ConditionPredictionResponse:
    """A-38 履き口の写真から状態（A〜D）を判定する。結果は DB に保存しない"""
    check_image_url(image_url)
    prompt, model, temperature, examples = _a38_settings()

    # 判定のしかたの文 → 見本の写真（あれば）→ 判定する写真、の順に渡す
    content: list[dict[str, Any]] = [{"type": "text", "text": prompt}]
    for level, data_url in examples:
        content.append({"type": "text", "text": f"見本の写真（level {level}）:"})
        content.append({"type": "image_url", "image_url": {"url": data_url}})
    content.append({"type": "text", "text": "判定する写真:"})
    content.append({"type": "image_url", "image_url": {"url": image_url}})

    answer = await _ask_json(content, model, temperature)

    # 1〜4 の整数だけを使う。それ以外（2.5・文字・null など）は「判定できない」扱い（docs/07 H-1）
    level = answer.get("level")
    if isinstance(level, bool) or not isinstance(level, int) or level not in LEVEL_TO_RANK:
        level = None
    reason = _text(answer.get("reason"), REASON_MAX_LENGTH)
    if reason is None:
        reason = "判定できませんでした" if level is None else ""

    return ConditionPredictionResponse(
        level=level,
        condition_rank=LEVEL_TO_RANK[level] if level is not None else None,
        reason=reason,
    )


# ===== A-32 サイズタグの読み取り =====

# タグの読み取りの文（A-38 と違い ②b の受け渡し物はないので、ここに書く）
TAG_PROMPT = """写真はスニーカー・靴の内側にあるサイズタグです。タグに書かれている文字を読んで、次の項目を JSON で答えてください。

- brand: ブランド名（例: "adidas", "NIKE", "asics", "New Balance"）
- model_name: モデル名（例: "Samba OG"）。書かれていなければ null
- model_code: 型番・品番（例: "KJ8900", "DD1391-100", "M2002RCA"）。書かれていなければ null
- color: 色。タグに色の名前や略号があれば、日本語のカタカナで書く（例: "ホワイト/ブラック"）。分からなければ null
- size_cm: 日本のサイズ（cm または JP の数字。例: 26.5）を数で。cm・JP の表記がなく US・UK などしかなければ null

タグに書かれていないことを推測で埋めないでください。読めないものは null にしてください。
写真がサイズタグでないときは、すべて null にしてください。"""


def _normalize(text: str) -> str:
    """名前・型番を比べるための形。大文字・小文字と、空白・ハイフンの違いを無視する"""
    return re.sub(r"[\s\-_]", "", text).casefold()


def _size_label(value: Any) -> str | None:
    """size_cm → "26.5" の形。cm として変な値なら None"""
    if isinstance(value, bool):
        return None
    try:
        size = float(value)
    except (TypeError, ValueError):
        return None
    if not 10 <= size <= 40:
        return None
    return f"{size:.1f}"


async def recognize_size_tag(db: AsyncSession, image_url: str) -> TagRecognitionResponse:
    """A-32 サイズタグの写真からブランド・モデル・色・サイズを読み取る"""
    check_image_url(image_url)
    answer = await _ask_json(
        [
            {"type": "text", "text": TAG_PROMPT},
            {"type": "image_url", "image_url": {"url": image_url}},
        ],
        DEFAULT_MODEL,
        DEFAULT_TEMPERATURE,
    )

    brand_name = _text(answer.get("brand"), 100)  # brands.name の長さ
    model_name = _text(answer.get("model_name"), 200)  # shoe_models.name の長さ
    model_code = _text(answer.get("model_code"), 50)  # shoe_models.model_code の長さ
    color = _text(answer.get("color"), 50)  # listings.color の長さ
    size_label = _size_label(answer.get("size_cm"))

    brand_id: int | None = None
    model_id: int | None = None
    if brand_name:
        # ブランド名で brands を探す（大文字・小文字は区別しない）
        brand = next(
            (b for b in await masters_repository.find_brands(db) if _normalize(b.name) == _normalize(brand_name)),
            None,
        )
        if brand is not None:
            brand_id, brand_name = brand.id, brand.name
            models = await masters_repository.find_models_by_brand(db, brand.id)
            # 型番があれば型番で、なければモデル名で shoe_models を探す
            found = None
            if model_code:
                # Nike などのタグは「型番-色の番号」（例: CW2288-111）。DB の型番は前半だけ（CW2288）なので、
                # そのままで見つからなければ、ハイフンの前だけでも比べる
                codes = [_normalize(model_code), _normalize(model_code.split("-")[0])]
                found = next(
                    (
                        m
                        for code in codes
                        for m in models
                        if m.model_code and _normalize(m.model_code) == code
                    ),
                    None,
                )
            elif model_name:
                found = next((m for m in models if _normalize(m.name) == _normalize(model_name)), None)
            if found is not None:
                model_id, model_name = found.id, found.name
                model_code = found.model_code or model_code

    return TagRecognitionResponse(
        brand_id=brand_id,
        brand_name=brand_name,
        model_id=model_id,
        model_name=model_name,
        model_code=model_code,
        color=color,
        size_label=size_label,
    )
