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
