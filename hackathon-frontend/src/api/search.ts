// 2.3 検索・閲覧（A-21〜A-23）を呼ぶ関数（docs/05 2.3・2.8・3章）
// 各ページのチャットが、自分の担当の API の関数をここに足す（CLAUDE.md 3.5）
//   A-21 → S-02、A-22 → S-03、A-23 → S-04
//
// エラーの処理はここには書かない。失敗したときは apiFetch が ApiError を投げるので、
// 呼んだ画面のほうで受け止める
import { apiFetch } from "./client";

// ===== A-22 モデル詳細（S-03 が使う） =====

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
  condition_rank: "A" | "B" | "C" | "D";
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
