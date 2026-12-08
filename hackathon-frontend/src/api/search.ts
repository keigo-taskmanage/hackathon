// 2.3 検索・閲覧（A-21〜A-23）を呼ぶ関数（docs/05 2.3・2.8・3章）
// 各ページのチャットが、自分の担当の API の関数をここに足す（CLAUDE.md 3.5）
//   A-21 → S-02、A-22 → S-03、A-23 → S-04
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

// ---- A-22 モデル詳細 ----

// A-22 のサイズ表の1行（表記サイズ ⇔ 足長の cm）
export type SizeChartItem = {
  size_label: string; // 表記サイズ。cm の数字の文字列（例: "26.5"）
  size_cm: number;
  foot_length_min: number; // この足長（cm）から
  foot_length_max: number; // この足長（cm）までの人に合う
};

// A-22 の出品の1件分
export type ModelListingItem = {
  listing_id: number;
  size_label: string;
  size_cm: number | null; // 「その他」の出品では null（docs/05 A-22）
  condition_rank: ConditionRank;
  price: number; // 円
  thumbnail_url: string; // 出品の1枚目の写真
};

// A-22 の返事。項目名は JSON のまま snake_case で書く（docs/05 1.5）
export type ModelDetailResponse = {
  model_id: number;
  brand_name: string;
  model_name: string;
  model_code: string; // 型番
  is_wide: boolean;
  purpose_names: string[];
  image_url: string | null; // メーカーの公式画像。ないこともある
  my_fit_size: string | null; // ログインして足の情報がある人だけ値が入る
  size_chart: SizeChartItem[];
  listings: ModelListingItem[]; // 全部のサイズの出品中の出品。安い順
};

// A-22 モデル詳細。ログインは任意（ログインしていれば apiFetch がトークンを付け、my_fit_size が返る）
export function getModel(modelId: number) {
  return apiFetch<ModelDetailResponse>(`/models/${modelId}`);
}

// ---- A-23 出品詳細 ----

// 出品の状態（docs/05 1.6）。削除した出品も 404 にならず deleted で返る（docs/05 A-23）
export type ListingStatus = "on_sale" | "sold" | "deleted";

// 出品の写真の1枚分。kind が size_tag ならサイズタグの写真（docs/05 1.6）
export type ListingImage = {
  url: string;
  kind: "normal" | "size_tag";
};

// A-23 の返事
// 「その他」の出品（モデルなし）は model_id・size_cm・foot_length_min・foot_length_max・is_my_fit が null
export type ListingDetailResponse = {
  listing_id: number;
  model_id: number | null;
  brand_name: string;
  model_name: string;
  purpose_names: string[];
  size_label: string; // 表記サイズ（例: "26.5"）
  size_cm: number | null;
  foot_length_min: number | null; // この足長（cm）から
  foot_length_max: number | null; // この足長（cm）までの人に合う
  is_my_fit: boolean | null; // ゲスト・足の情報が未登録・「その他」の出品では null
  condition_rank: ConditionRank;
  price: number; // 円
  purchase_year: number; // 買った年（西暦）
  description: string | null;
  status: ListingStatus;
  seller_nickname: string;
  is_mine: boolean; // 自分の出品なら true（ゲストは false）
  images: ListingImage[];
};

// A-23 出品詳細。ログインは任意（ログイン中なら apiFetch がトークンを付け、is_my_fit・is_mine が返る）
export function getListing(listingId: number) {
  return apiFetch<ListingDetailResponse>(`/listings/${listingId}`);
}
