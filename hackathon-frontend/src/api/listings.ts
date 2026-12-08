// 2.4 出品（A-31〜A-36）を呼ぶ関数（docs/05 2.4・2.8・3章）
// どれもログインが必要。apiFetch がログイン中の人のトークンを付けて送る
// 各ページのチャットが、自分の担当の API の関数をここに足す（CLAUDE.md 3.5）
//   S-12: uploadImage（A-31） ／ S-13: predictPrice（A-33）・createListing（A-34）
//   ※ uploadImage は S-12 と S-13 の両方で書いている。マージで重なったら1つにまとめる
//
// エラーの処理はここには書かない。失敗したときは apiFetch が ApiError を投げるので、
// 呼んだ画面のほうで受け止める
import { apiFetch } from "./client";
import { ConditionRank } from "./search";

// ---- A-31 画像のアップロード ----

// A-31 の返事。url はそのままブラウザで開ける（Cloud Storage）
export type ImageUploadResponse = {
  url: string;
};

// A-31 画像を1枚アップロードする（JPEG・PNG、10MB まで。docs/05 A-31）
// 画像は JSON ではなく multipart（FormData）の file という名前で送る
export function uploadImage(file: File) {
  const body = new FormData();
  body.append("file", file);
  return apiFetch<ImageUploadResponse>("/images", { method: "POST", body });
}

// ---- A-33 予測価格 ----

// A-33 で送る値。「その他」の出品は model_id を null にする（基準の価格は 10000 円になる）
export type PricePredictionRequest = {
  model_id: number | null;
  size_label: string;
  condition_rank: ConditionRank;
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

// ---- A-34 出品する ----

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
