// 2.4b AI の読み取り・判定（A-32・A-38）を呼ぶ関数（docs/05 1.2・1.8・2.4b・2.8・3章）
// front 共通が作る。S-09・S-12・S-13 のページは使うだけ（CLAUDE.md 3.5）
//
// 写真は先に A-31（listings.ts の uploadImage）で送り、返ってきた URL を渡す
// （このアプリのバケットの URL でないと 400 VALIDATION_ERROR。docs/05 1.2）
//
// AI（OpenAI）が使えない・20 秒で返らないときは 503 AI_UNAVAILABLE の ApiError が投げられる
// ここでは受け止めず、画面のほうで「手で選ぶ形」に戻す（docs/05 1.7）:
//   try { ... } catch (e) {
//     if (e instanceof ApiError && e.code === "AI_UNAVAILABLE") {
//       // A-32: 「読み取れませんでした。手で選んでください」
//       // A-38: 「判定できませんでした。状態を選んでください」
//     }
//   }
import { apiFetch } from "./client";
import { ConditionRank } from "./search";

// ---- A-32 サイズタグの読み取り（S-12・S-09） ----

// A-32 で送る値。A-31 で送ったタグの写真の URL
export type TagRecognitionRequest = {
  image_url: string;
};

// A-32 の返事。読み取れなかったものは null（全部読めなくても 200 で全部 null）
// brand_id・model_id が null のときは、読んだ文字が brand_name・model_name・model_code に入る
// （画面の「新しいモデルとして登録する」に使う）
export type TagRecognitionResponse = {
  brand_id: number | null;
  brand_name: string | null;
  model_id: number | null;
  model_name: string | null;
  model_code: string | null;
  color: string | null;
  size_label: string | null; // cm の数字で小数第1位まで（例: "26.5"）。US・UK しか読めなければ null
};

// A-32 サイズタグの写真からブランド・モデル・色・サイズを読み取る（ログイン必要）
export function recognizeSizeTag(req: TagRecognitionRequest) {
  return apiFetch<TagRecognitionResponse>("/listings/tag-recognition", {
    method: "POST",
    body: JSON.stringify(req),
  });
}

// ---- A-38 状態の判定（S-13） ----

// A-38 で送る値。A-31 で送った履き口の写真の URL
export type ConditionPredictionRequest = {
  image_url: string;
};

// A-38 の返事。履き口が写っていない・判定できないときは level・condition_rank が null（200 で返る）
//   level: 履き口の 4 段階（1 良好／2 毛玉・毛羽立ち／3 表地の破れ／4 スポンジが見える）
//   condition_rank: level から決まる（1→A・2→B・3→C・4→D）
//   reason: 日本語で 100 文字まで。画面に「AI の判定: B（理由）」と出す
export type ConditionPredictionResponse = {
  level: 1 | 2 | 3 | 4 | null;
  condition_rank: ConditionRank | null;
  reason: string;
};

// A-38 履き口の写真から状態（A〜D）を判定する（ログイン必要）。結果は DB に保存されない
export function predictCondition(req: ConditionPredictionRequest) {
  return apiFetch<ConditionPredictionResponse>("/listings/condition-prediction", {
    method: "POST",
    body: JSON.stringify(req),
  });
}
