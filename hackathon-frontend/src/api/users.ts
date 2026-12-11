// 2.1 会員・足の情報（A-01〜A-07）を呼ぶ関数（docs/05 2.1・2.8・3章）
// どれもログインが「必要」。トークンは apiFetch が付ける（docs/05 1.1）
// 各ページのチャットが、自分の担当の API の関数をここに足す（CLAUDE.md 3.5）
//   S-07/08: A-01, A-02 ／ S-09: A-03〜A-07
//
// エラーの処理はここには書かない。失敗したときは apiFetch が ApiError を投げるので、
// 呼んだ画面のほうで受け止める
import { apiFetch } from "./client";

// ---- S-07/08 会員登録・ログイン ----

// A-01 で送る値。メールアドレスはバックがトークンから取るので送らない
export type UserCreateRequest = {
  nickname: string; // 1〜50 文字
};

// A-01, A-02 で返る値
export type UserResponse = {
  user_id: number;
  email: string;
  nickname: string;
};

// A-01 会員登録。Firebase でアカウントを作った（ログインした）あとに呼ぶ
// 2回目は 409 USER_ALREADY_EXISTS
export function createUser(body: UserCreateRequest) {
  return apiFetch<UserResponse>("/users", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

// A-02 自分の会員情報
// Firebase にはいるが A-01 がまだの人は 403 USER_NOT_REGISTERED
export function getMe() {
  return apiFetch<UserResponse>("/users/me");
}

// ---- S-09 足の情報 ----

// A-04 で送る値 ／ A-03, A-04 で返る値（同じ形）
// A-03 は、まだ登録していなければ 404 ではなく両方 null で返る（docs/05 3章）
export type FootProfileRequest = {
  foot_length: number; // cm、小数第1位まで（例: 26.5）
  foot_width: "normal" | "wide"; // 普通 / 幅広
};
export type FootProfileResponse = {
  foot_length: number | null;
  foot_width: "normal" | "wide" | null;
};

// A-06 で送る値
export type ReferenceShoeCreateRequest = {
  brand_id: number;
  model_id: number | null; // A-12 で選んだモデル。「一覧にない」なら null
  size_label: string; // 表記サイズは文字列（例: "27.0"）
};

// A-05（配列）, A-06 で返る値
export type ReferenceShoeResponse = {
  reference_shoe_id: number;
  brand_id: number;
  brand_name: string;
  // 2026-12-12 に足した（6-11）。それより前のバックでは返らないので「?」にしている
  model_id?: number | null; // 「一覧にない」なら null
  model_name?: string | null; // model_id が null なら null
  size_label: string;
};

// A-03 足の情報を取得
export function getFootProfile() {
  return apiFetch<FootProfileResponse>("/users/me/foot-profile");
}

// A-04 足の情報を登録・更新（足長・足幅の両方が必須）
export function saveFootProfile(body: FootProfileRequest) {
  return apiFetch<FootProfileResponse>("/users/me/foot-profile", {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

// A-05 普段の靴の一覧（今は1人1足。ページ分けせず配列で返る）
export function getReferenceShoes() {
  return apiFetch<ReferenceShoeResponse[]>("/users/me/reference-shoes");
}

// A-06 普段の靴を追加
export function createReferenceShoe(body: ReferenceShoeCreateRequest) {
  return apiFetch<ReferenceShoeResponse>("/users/me/reference-shoes", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

// A-07 普段の靴を削除（成功は 204 で、中身は返らない）
export function deleteReferenceShoe(referenceShoeId: number) {
  return apiFetch<void>(`/users/me/reference-shoes/${referenceShoeId}`, { method: "DELETE" });
}
