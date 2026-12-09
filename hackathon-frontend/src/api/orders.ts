// 2.5 購入・取引（A-41〜A-45）を呼ぶ関数（docs/05 2.5・2.8・3章）
// S-05/06 と S-11 のチャットが、それぞれ自分の担当の関数をここに足す（CLAUDE.md 3.5）
//
// エラーの処理はここには書かない。失敗したときは apiFetch が ApiError を投げるので、
// 呼んだ画面のほうで受け止める
import { apiFetch } from "./client";

// ---- S-05/06 購入 ----

// A-41 の返事（201）。status は購入した直後なので "purchased"
export type PurchaseResponse = {
  order_id: number;
  status: string;
};

// A-41 購入する（ログイン必要・本文なし）
// 失敗: 400 CANNOT_BUY_OWN_LISTING（自分の出品）／404 NOT_FOUND（ない・削除済み）／409 LISTING_SOLD_OUT（売り切れ）
export function purchaseListing(listingId: number) {
  return apiFetch<PurchaseResponse>(`/listings/${listingId}/purchase`, { method: "POST" });
}

// ---- S-11 取引画面（A-42〜A-45） ----

// 取引の状態（docs/05 1.6）: 購入済み → 発送済み → 到着済み
export type OrderStatus = "purchased" | "shipped" | "delivered";

// フィット報告の5段階（docs/05 1.6）
export type FitValue = "too_small" | "slightly_small" | "just" | "slightly_large" | "too_large";

// A-45 で送る値
export interface FitReportCreateRequest {
  length_fit: FitValue;
  width_fit: FitValue;
}

// A-45 で返る値。A-42〜A-44 の fit_report にも入る
export interface FitReportResponse {
  length_fit: FitValue;
  width_fit: FitValue;
}

// A-42〜A-44 で返る値
export interface OrderDetailResponse {
  order_id: number;
  listing_id: number;
  my_role: "buyer" | "seller"; // この取引で自分が買い手か売り手か
  status: OrderStatus;
  brand_name: string;
  model_name: string;
  size_label: string;
  condition_rank: "A" | "B" | "C" | "D";
  price: number;
  thumbnail_url: string | null;
  purchased_at: string; // ISO 8601（UTC）
  shipped_at: string | null;
  delivered_at: string | null;
  fit_report: FitReportResponse | null; // 報告していなければ null
}

// A-42 取引の詳細
export function getOrder(orderId: number) {
  return apiFetch<OrderDetailResponse>(`/orders/${orderId}`);
}

// A-43 発送した（売り手だけ）
export function shipOrder(orderId: number) {
  return apiFetch<OrderDetailResponse>(`/orders/${orderId}/ship`, { method: "POST" });
}

// A-44 受け取った（買い手だけ）
export function deliverOrder(orderId: number) {
  return apiFetch<OrderDetailResponse>(`/orders/${orderId}/deliver`, { method: "POST" });
}

// A-45 フィット報告（買い手だけ・到着後に1回）
export function createFitReport(orderId: number, body: FitReportCreateRequest) {
  return apiFetch<FitReportResponse>(`/orders/${orderId}/fit-report`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}
