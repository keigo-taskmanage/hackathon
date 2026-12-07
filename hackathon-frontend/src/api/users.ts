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
