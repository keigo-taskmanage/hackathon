// 2.4 出品（A-31〜A-36）を呼ぶ関数（docs/05 2.4・2.8・3章）
// S-12・S-13・S-14/15 のチャットが、それぞれ自分の担当の関数をここに足す（CLAUDE.md 3.5）
//
// エラーの処理はここには書かない。失敗したときは apiFetch が ApiError を投げるので、
// 呼んだ画面のほうで受け止める
import { apiFetch } from "./client";
import { ConditionRank, ListingDetailResponse } from "./search";

// ---- S-12 出品：モデル選択 ----

// A-31 で送れる画像（docs/05 3章）。画面で先に確かめるために使う
export const IMAGE_TYPES = ["image/jpeg", "image/png"];
export const IMAGE_MAX_BYTES = 10 * 1024 * 1024; // 1枚 10MB まで

// A-31 の返る値。url はそのままブラウザで開ける
export type ImageUploadResponse = {
  url: string;
};

// A-31 画像のアップロード（ログイン必要）。1回に1枚、multipart の file で送る
// FormData を body に入れると、apiFetch は Content-Type を付けない（ブラウザが付ける）
export function uploadImage(file: File) {
  const form = new FormData();
  form.append("file", file);
  return apiFetch<ImageUploadResponse>("/images", { method: "POST", body: form });
}

// A-37 で送る値。タグから読み取ったモデルが一覧にないときに使う
export type ModelCreateRequest = {
  brand_id: number;
  name: string; // 1〜200 文字
  model_code: string | null; // 50 文字まで
};

// A-37 の返事。足したモデルは未確認（is_verified: false）
export type ModelCreateResponse = {
  model_id: number;
  brand_id: number;
  name: string;
  model_code: string | null;
  is_verified: boolean;
};

// A-37 新しいモデルを足す（ログイン必要）。同じブランドに同じ名前のモデルがあれば、足さずにそれを返す（200）
export function createModel(req: ModelCreateRequest) {
  return apiFetch<ModelCreateResponse>("/models", {
    method: "POST",
    body: JSON.stringify(req),
  });
}

// ---- S-13 出品：詳細入力 ----

// A-33 で送る値。「その他」の出品は model_id を null にする（基準の価格は 10000 円になる）
export type PricePredictionRequest = {
  model_id: number | null;
  size_label: string;
  condition_rank: ConditionRank;
  item_name: string | null; // 商品名（任意。入れていなければ null）
  color: string | null; // 色（任意。入れていなければ null）
};

// A-33 の返事（円）
export type PricePredictionResponse = {
  predicted_price: number;
};

// A-33 予測価格を返してもらう
export function predictPrice(req: PricePredictionRequest) {
  return apiFetch<PricePredictionResponse>("/listings/price-prediction", {
    method: "POST",
    body: JSON.stringify(req),
  });
}

// A-34 で送る値。項目名は JSON のまま snake_case（docs/05 1.5）
// モデルを選んだとき: model_id に値、other_〇〇 は null
// 「その他」のとき:   model_id は null、other_〇〇 の3つに値
export type ListingCreateRequest = {
  model_id: number | null;
  other_brand_name: string | null;
  other_model_name: string | null;
  other_purpose_id: number | null;
  size_label: string;
  condition_rank: ConditionRank;
  price: number; // 円
  predicted_price: number | null; // 画面に出した予測価格（取れなかったときは null）
  purchase_year: number; // 西暦の年（例: 2023）
  description: string | null;
  item_name: string | null; // 商品名（任意。200 文字まで）
  color: string | null; // 色（任意。50 文字まで）
  image_urls: string[]; // サイズタグ以外の写真。3〜9枚
  size_tag_image_url: string;
};

// A-34 の返事（201）
export type ListingCreateResponse = {
  listing_id: number;
};

// A-34 出品する
export function createListing(req: ListingCreateRequest) {
  return apiFetch<ListingCreateResponse>("/listings", {
    method: "POST",
    body: JSON.stringify(req),
  });
}

// ---- S-14/15 出品完了・編集 ----

// A-35 で送る値。A-34 と同じ項目から predicted_price を除いたもの（出品時の予測価格を残すため）
// 一部だけでなく、全項目を送る（docs/05 A-35）
export type ListingUpdateRequest = Omit<ListingCreateRequest, "predicted_price">;

// A-35 出品を編集する（出品中 on_sale のときだけ。売れた出品は 409 LISTING_SOLD_OUT、他人の出品は 403 FORBIDDEN）
// 返る値は ListingDetailResponse（A-23 と同じ形）
export function updateListing(listingId: number, req: ListingUpdateRequest) {
  return apiFetch<ListingDetailResponse>(`/listings/${listingId}`, {
    method: "PUT",
    body: JSON.stringify(req),
  });
}

// A-36 出品を削除する（status を deleted にする）。成功は 204 で、返る値はない
export function deleteListing(listingId: number) {
  return apiFetch<void>(`/listings/${listingId}`, { method: "DELETE" });
}
