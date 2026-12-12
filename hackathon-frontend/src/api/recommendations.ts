// 2.7 あなたへのおすすめ（A-61）を呼ぶ関数（docs/05 2.7・2.8・3章 A-61）
// ログインが「必要」。トークンは apiFetch が付ける（docs/05 1.1）
//
// エラーの処理はここには書かない。失敗したときは apiFetch が ApiError を投げるので、
// 呼んだ画面のほうで受け止める
import { apiFetch } from "./client";
import { ConditionRank } from "./search";

// A-61 の1件分（出品中の出品）
export type RecommendationItem = {
  listing_id: number;
  model_id: number;
  brand_name: string;
  model_name: string;
  size_label: string;
  condition_rank: ConditionRank;
  price: number;
  thumbnail_url: string | null;
  is_my_fit: boolean; // A-21 の「合うサイズ」と同じ判定。足の情報がなければ false
};

// 普段の靴のモデルがない・グループがないときは cluster_id・cluster_name が null、items が空
export type RecommendationResponse = {
  cluster_id: number | null;
  cluster_name: string | null;
  items: RecommendationItem[]; // 最大 12 件。合うサイズ → weight の大きい順 → 新しい順
};

// A-61 あなたへのおすすめ
export function getRecommendations() {
  return apiFetch<RecommendationResponse>("/recommendations");
}
