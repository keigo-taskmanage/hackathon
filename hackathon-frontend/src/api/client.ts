// バックエンドを呼ぶための土台（docs/05 の 1.3・1.7・1.8、docs/08 の 2-2）
// 各ページのチャットは、この apiFetch を使って自分の担当の API を呼ぶ関数を作る
//
// 使い方（docs/05 3章「書き方の見本」）:
//   import { apiFetch } from "./client";
//   export function purchaseListing(listingId: number) {
//     return apiFetch<PurchaseResponse>(`/listings/${listingId}/purchase`, { method: "POST" });
//   }
//
// 失敗したときは必ず ApiError が投げられる。画面では e.code を見て出し分ける:
//   try { ... } catch (e) {
//     if (e instanceof ApiError && e.code === "LISTING_SOLD_OUT") { ... }
//   }
import { getIdToken } from "./firebase";

// API の送り先（例: https://〜.run.app）。最後に / は付けない
// 手元では .env.development.local、Vercel では管理画面の設定から読み込まれる
const API_URL = process.env.REACT_APP_API_URL;

// docs/05 0章: URL の先頭に付ける（バックの /hello だけは付いていないので、apiFetch では呼べない）
const API_PREFIX = "/api/v1";

// 失敗したときに投げるエラー。status・code・message は docs/05 1.3 の形に合わせている
// code はバックが返す docs/05 1.7 の値か、フロントの中だけで使う次の2つ（docs/05 1.8）
//   NETWORK_ERROR … 通信そのものが失敗した（CORS で止められた、オフライン、API が止まっている）。status は 0
//   UNKNOWN_ERROR … 返事が 1.3 の形でない（Cloud Run の手前で返る HTML のエラー画面など）
export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    // Error を受け継いだクラスで instanceof ApiError が正しく効くようにするためのおまじない
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (!API_URL) {
    throw new ApiError(0, "NETWORK_ERROR", "REACT_APP_API_URL が設定されていません");
  }

  const headers = new Headers(options.headers);
  // JSON を送るとき（body に JSON.stringify した文字列を入れたとき）は、JSON だと伝える
  // 画像（FormData）を送るときは付けない。ブラウザが正しい値を自動で付けるため
  if (typeof options.body === "string" && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  // ログインしていれば、ID トークンを付けて送る（docs/05 1.1）
  // ログインが「必要」「任意」の API はバックがこれで会員を見分ける。「不要」の API は見ないだけ
  let token: string | null;
  try {
    token = await getIdToken();
  } catch {
    // トークンの取り替えに失敗したとき（オフラインなど）
    throw new ApiError(0, "NETWORK_ERROR", "ログインの情報を確かめられませんでした（通信を確認）");
  }
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let res: Response;
  try {
    res = await fetch(`${API_URL}${API_PREFIX}${path}`, { ...options, headers });
  } catch {
    // fetch が返事を受け取れなかったとき。ブラウザは理由を教えてくれないので、考えられる原因を並べる
    throw new ApiError(
      0,
      "NETWORK_ERROR",
      "API に接続できません（URL・API が動いているか・CORS を確認）"
    );
  }

  // fetch は 404 や 500 でも失敗扱いにならないので、自分で確かめる
  if (!res.ok) {
    throw await toApiError(res);
  }

  // 204（削除など、返す中身がない API）は JSON がないので、読まずに終わる
  if (res.status === 204) {
    return undefined as T;
  }

  try {
    return await res.json();
  } catch {
    throw new ApiError(res.status, "UNKNOWN_ERROR", "サーバーの返事を読み取れませんでした");
  }
}

// 失敗の返事を ApiError に変える
async function toApiError(res: Response): Promise<ApiError> {
  // JSON でない返事（HTML のエラー画面・空）のときは null にする
  const body = await res.json().catch(() => null);
  const error = body?.error;

  // docs/05 1.3 の形 {"error": {"code": "...", "message": "..."}} なら、そのまま使う
  if (typeof error?.code === "string" && typeof error?.message === "string") {
    return new ApiError(res.status, error.code, error.message);
  }

  // それ以外（{"detail": ...} や HTML など）は UNKNOWN_ERROR にする
  return new ApiError(
    res.status,
    "UNKNOWN_ERROR",
    `サーバーでエラーが起きました（${res.status}）`
  );
}
