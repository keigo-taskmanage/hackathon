// 2.6 マイページ（A-51, A-52）を呼ぶ関数（docs/05 2.6・2.8・3章）
// どちらもログインが「必要」。トークンは apiFetch が付ける（docs/05 1.1）
//
// エラーの処理はここには書かない。失敗したときは apiFetch が ApiError を投げるので、
// 呼んだ画面のほうで受け止める
import { apiFetch } from "./client";

// 出品の状態・取引の状態（docs/05 1.6）
export type ListingStatus = "on_sale" | "sold" | "deleted";
export type OrderStatus = "purchased" | "shipped" | "delivered";

// ---- A-51 自分の出品の一覧 ----

// A-51 の URL の ? 以降。書かなければバックの初期値（status なし = 出品中と売れたの両方、page=1、per_page=20）
export type MyListingsParams = {
  status?: ListingStatus;
  page?: number;
  per_page?: number;
};

// A-51 の1件分。order_id・order_status は売れていなければ null
export type MyListingItem = {
  listing_id: number;
  brand_name: string;
  model_name: string;
  size_label: string;
  price: number;
  thumbnail_url: string | null;
  status: ListingStatus;
  order_id: number | null;
  order_status: OrderStatus | null;
};

export type MyListingsResponse = {
  total: number;
  items: MyListingItem[];
};

// A-51 自分の出品の一覧（新しい順）
export function getMyListings(params: MyListingsParams = {}) {
  return apiFetch<MyListingsResponse>(`/users/me/listings${toQuery(params)}`);
}

// ---- A-52 自分が購入した取引の一覧 ----

// A-52 の URL の ? 以降
export type MyOrdersParams = {
  page?: number;
  per_page?: number;
};

// A-52 の1件分
export type MyOrderItem = {
  order_id: number;
  brand_name: string;
  model_name: string;
  size_label: string;
  price: number;
  thumbnail_url: string | null;
  order_status: OrderStatus;
  purchased_at: string; // ISO 8601（UTC）
};

export type MyOrdersResponse = {
  total: number;
  items: MyOrderItem[];
};

// A-52 自分が購入した取引の一覧（purchased_at の新しい順）
export function getMyOrders(params: MyOrdersParams = {}) {
  return apiFetch<MyOrdersResponse>(`/users/me/orders${toQuery(params)}`);
}

// { status: "on_sale", page: 1 } → "?status=on_sale&page=1"。値のない項目は付けない
function toQuery(params: Record<string, string | number | undefined>) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined) query.set(key, String(value));
  });
  const text = query.toString();
  return text ? `?${text}` : "";
}
