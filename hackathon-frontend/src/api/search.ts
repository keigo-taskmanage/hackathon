// 2.3 検索・閲覧（A-21〜A-23）を呼ぶ関数（docs/05 2.3・2.8・3章）
// 各ページのチャットが、自分の担当の API の関数をここに足す（CLAUDE.md 3.5）
//
// エラーの処理はここには書かない。失敗したときは apiFetch が ApiError を投げるので、
// 呼んだ画面のほうで受け止める
import { apiFetch } from "./client";

// ---- A-21 モデルの検索 ----

// 状態ランク（docs/05 1.6）
export type ConditionRank = "A" | "B" | "C" | "D";

// A-21 に送る値（URL の ? 以降）。書かない項目は A-21 の初期値になる（docs/03 2.2）
export type ModelSearchParams = {
  keyword?: string;
  purpose_id?: number;
  condition?: ConditionRank[]; // URL では condition=A,B のようにカンマでつなぐ
  brand_id?: number;
  price_min?: number;
  price_max?: number;
  fit?: boolean; // 書かなければ true（自分の足に合うモデルだけ）
  sort?: "price_asc" | "newest";
  page?: number; // docs/05 1.4。1ページ 20件（per_page はバックの初期値に任せる）
  per_page?: number;
};

// A-21 の items の1件分（モデルのカード）
export type ModelSearchItem = {
  model_id: number;
  brand_name: string;
  model_name: string;
  image_url: string | null; // null のことがある。そのときは画面で仮の画像を出す
  purpose_names: string[];
  min_price: number;
  listing_count: number;
};

// A-21 の other_listings の1件分（「その他」で出品された、モデルのない出品）
export type OtherListingItem = {
  listing_id: number;
  brand_name: string;
  model_name: string;
  purpose_names: string[];
  size_label: string;
  condition_rank: ConditionRank;
  price: number;
  thumbnail_url: string;
};

// A-21 の返事
export type ModelSearchResponse = {
  total: number;
  fit_applied: boolean; // 実際に「サイズに合う」で絞り込んだら true
  items: ModelSearchItem[];
  other_listings: OtherListingItem[]; // fit_applied が true のときは空
};

// ModelSearchParams を URL の ? 以降の形（keyword=...&condition=A,B）にする
// 値がない項目は書かない（A-21 の初期値を使ってもらうため）
export function toSearchQuery(params: ModelSearchParams): string {
  const query = new URLSearchParams();
  if (params.keyword) query.set("keyword", params.keyword);
  if (params.purpose_id !== undefined) query.set("purpose_id", String(params.purpose_id));
  if (params.condition && params.condition.length > 0) {
    query.set("condition", params.condition.join(","));
  }
  if (params.brand_id !== undefined) query.set("brand_id", String(params.brand_id));
  if (params.price_min !== undefined) query.set("price_min", String(params.price_min));
  if (params.price_max !== undefined) query.set("price_max", String(params.price_max));
  if (params.fit !== undefined) query.set("fit", String(params.fit));
  if (params.sort) query.set("sort", params.sort);
  if (params.page !== undefined) query.set("page", String(params.page));
  if (params.per_page !== undefined) query.set("per_page", String(params.per_page));
  return query.toString();
}

// A-21 モデルの検索（ログイン任意。ログイン中なら apiFetch がトークンを付ける）
export function searchModels(params: ModelSearchParams) {
  const query = toSearchQuery(params);
  return apiFetch<ModelSearchResponse>(`/models/search${query ? `?${query}` : ""}`);
}
