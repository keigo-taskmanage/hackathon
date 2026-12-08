// client.ts のテスト。本物の API は呼ばず、fetch を「決まった返事を返す偽物」に差し替えて確かめる
// 実行: npm test
import type * as Client from "./client";

const API_URL = "http://api.test";

// client.ts は読み込んだときに REACT_APP_API_URL を読むので、
// 環境変数を決めてから、テストごとに読み込み直す。null なら環境変数がない状態にする
// （undefined を渡すと「引数なし」と同じ扱いになり、初期値が使われてしまうので null を使う）
// token は「ログインしている人の ID トークン」の偽物。null ならログインしていない
function loadClient(
  apiUrl: string | null = API_URL,
  token: string | null = null
): typeof Client {
  jest.resetModules();
  if (apiUrl === null) {
    delete process.env.REACT_APP_API_URL;
  } else {
    process.env.REACT_APP_API_URL = apiUrl;
  }
  // 本物の Firebase は使わず、決まったトークンを返す偽物にする
  jest.doMock("./firebase", () => ({ getIdToken: jest.fn().mockResolvedValue(token) }));
  return require("./client");
}

// fetch を、決まった返事を返す偽物にする
function mockFetch(response: Response) {
  const fake = jest.fn().mockResolvedValue(response);
  global.fetch = fake;
  return fake;
}

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// 失敗するはずの呼び出しから、投げられたエラーを取り出す
async function catchError(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (e) {
    return e;
  }
  throw new Error("失敗するはずが、成功してしまった");
}

// 差し替えた fetch を、テストが終わるたびに元に戻す
const realFetch = global.fetch;
afterEach(() => {
  global.fetch = realFetch;
});

test("成功: URL の先頭に /api/v1 を付けて送り、JSON を返す", async () => {
  const { apiFetch } = loadClient();
  const fake = mockFetch(jsonResponse(200, [{ purpose_id: 1, name: "登山" }]));

  const data = await apiFetch<{ purpose_id: number; name: string }[]>("/purposes");

  expect(data).toEqual([{ purpose_id: 1, name: "登山" }]);
  expect(fake.mock.calls[0][0]).toBe("http://api.test/api/v1/purposes");
});

test("JSON を送るときは Content-Type: application/json を付ける", async () => {
  const { apiFetch } = loadClient();
  const fake = mockFetch(jsonResponse(201, { order_id: 1, status: "purchased" }));

  await apiFetch("/listings/500/purchase", { method: "POST", body: JSON.stringify({ a: 1 }) });

  const sent: RequestInit = fake.mock.calls[0][1];
  expect(sent.method).toBe("POST");
  expect(new Headers(sent.headers).get("Content-Type")).toBe("application/json");
});

test("画像（FormData）を送るときは Content-Type を付けない", async () => {
  const { apiFetch } = loadClient();
  const fake = mockFetch(jsonResponse(201, { image_url: "https://..." }));

  await apiFetch("/images", { method: "POST", body: new FormData() });

  const sent: RequestInit = fake.mock.calls[0][1];
  expect(new Headers(sent.headers).has("Content-Type")).toBe(false);
});

test("204（中身なし）のときは undefined を返す", async () => {
  const { apiFetch } = loadClient();
  mockFetch(new Response(null, { status: 204 }));

  await expect(apiFetch("/listings/500", { method: "DELETE" })).resolves.toBeUndefined();
});

test("1.3 の形のエラーは、その status・code・message の ApiError になる", async () => {
  const { apiFetch, ApiError } = loadClient();
  mockFetch(
    jsonResponse(409, { error: { code: "LISTING_SOLD_OUT", message: "この商品はすでに売り切れです" } })
  );

  const e = await catchError(apiFetch("/listings/500/purchase", { method: "POST" }));

  expect(e).toBeInstanceOf(ApiError);
  expect(e).toMatchObject({
    status: 409,
    code: "LISTING_SOLD_OUT",
    message: "この商品はすでに売り切れです",
  });
});

test("1.3 の形でない JSON（{detail: ...}）は UNKNOWN_ERROR になる", async () => {
  const { apiFetch, ApiError } = loadClient();
  mockFetch(jsonResponse(405, { detail: "Method Not Allowed" }));

  const e = await catchError(apiFetch("/hello", { method: "POST" }));

  expect(e).toBeInstanceOf(ApiError);
  expect(e).toMatchObject({ status: 405, code: "UNKNOWN_ERROR" });
});

test("JSON でない返事（HTML のエラー画面）は UNKNOWN_ERROR になる", async () => {
  const { apiFetch } = loadClient();
  mockFetch(new Response("<html>502 Bad Gateway</html>", { status: 502 }));

  const e = await catchError(apiFetch("/purposes"));

  expect(e).toMatchObject({ status: 502, code: "UNKNOWN_ERROR" });
});

test("通信そのものが失敗したら（CORS・オフライン）NETWORK_ERROR、status は 0", async () => {
  const { apiFetch, ApiError } = loadClient();
  global.fetch = jest.fn().mockRejectedValue(new TypeError("Failed to fetch"));

  const e = await catchError(apiFetch("/purposes"));

  expect(e).toBeInstanceOf(ApiError);
  expect(e).toMatchObject({ status: 0, code: "NETWORK_ERROR" });
});

test("REACT_APP_API_URL がないときは、送らずに NETWORK_ERROR", async () => {
  const { apiFetch } = loadClient(null);
  const fake = mockFetch(jsonResponse(200, {}));

  const e = await catchError(apiFetch("/purposes"));

  expect(e).toMatchObject({ status: 0, code: "NETWORK_ERROR" });
  expect(fake).not.toHaveBeenCalled();
});

test("ログインしていれば Authorization: Bearer <ID トークン> を付ける", async () => {
  const { apiFetch } = loadClient(API_URL, "token-abc");
  const fake = mockFetch(jsonResponse(200, {}));

  await apiFetch("/me");

  const sent: RequestInit = fake.mock.calls[0][1];
  expect(new Headers(sent.headers).get("Authorization")).toBe("Bearer token-abc");
});

test("ログインしていなければ Authorization を付けない", async () => {
  const { apiFetch } = loadClient(API_URL, null);
  const fake = mockFetch(jsonResponse(200, []));

  await apiFetch("/purposes");

  const sent: RequestInit = fake.mock.calls[0][1];
  expect(new Headers(sent.headers).has("Authorization")).toBe(false);
});
