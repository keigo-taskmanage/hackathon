// 2.2 マスタ（A-11〜A-14、選択肢の取得）を呼ぶ関数（docs/05 2.2・2.8・3章）
// どれもログイン不要で、ページ分けせずに配列を返す（docs/05 1.4）
// 各ページのチャットが、自分の担当の API の関数をここに足す（CLAUDE.md 3.5）
//
// エラーの処理はここには書かない。失敗したときは apiFetch が ApiError を投げるので、
// 呼んだ画面のほうで受け止める
import { apiFetch } from "./client";
import { ConditionRank } from "./search";

// A-13 の1件分。項目名は JSON のまま snake_case で書く（docs/05 1.5）
export type PurposeResponse = {
  purpose_id: number;
  name: string;
};

// A-13 用途の一覧（ホームの用途の選択肢など）。/api/v1 は apiFetch が付ける
export function getPurposes() {
  return apiFetch<PurposeResponse[]>("/purposes");
}

// A-11 の1件分
export type BrandResponse = {
  brand_id: number;
  name: string;
};

// A-11 ブランドの一覧（S-09 の普段の靴、S-12 のモデル選びで使う）
// 登山のブランドも含めて全部返るので、使う画面で絞る
export function getBrands() {
  return apiFetch<BrandResponse[]>("/brands");
}

// A-12 の1件分。purpose_ids は配列（1つのモデルに用途が複数あってよい。docs/05 3章）
export type BrandModelResponse = {
  model_id: number;
  name: string;
  model_code: string;
  purpose_ids: number[];
};

// A-12 ブランドのモデルの一覧（S-12 のモデル選びで使う）
// ないブランドの ID なら 404 NOT_FOUND、モデルが0件のブランドは空の配列
export function getBrandModels(brandId: number) {
  return apiFetch<BrandModelResponse[]>(`/brands/${brandId}/models`);
}

// A-14 の1件分。description はまだ「未決」のこともある（docs/02 6章）
export type ConditionRankResponse = {
  condition_rank: ConditionRank;
  description: string;
};

// A-14 状態ランクの一覧（S-13 の状態の選択肢など）
export function getConditionRanks() {
  return apiFetch<ConditionRankResponse[]>("/condition-ranks");
}
