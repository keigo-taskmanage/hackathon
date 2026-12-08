// PurchasePage（S-05/06）のテスト。本物の API は呼ばず、getListing・purchaseListing を「決まった返事を返す偽物」に差し替えて確かめる
// 実行: npm test
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import PurchasePage from "./PurchasePage";
import { ApiError } from "../api/client";
import { getListing, ListingDetailResponse } from "../api/search";
import { purchaseListing } from "../api/orders";

jest.mock("../api/search");
jest.mock("../api/orders");
// 偽物の auth。テストごとに currentUser を入れ替える
const mockAuth: { authStateReady: () => Promise<void>; currentUser: { uid: string } | null } = {
  authStateReady: () => Promise.resolve(),
  currentUser: { uid: "u1" },
};
jest.mock("../api/firebase", () => ({
  get auth() {
    return mockAuth;
  },
}));

const mockGetListing = getListing as jest.MockedFunction<typeof getListing>;
const mockPurchaseListing = purchaseListing as jest.MockedFunction<typeof purchaseListing>;

// docs/05 A-23 の例と同じ形の返事
function makeListing(overrides: Partial<ListingDetailResponse> = {}): ListingDetailResponse {
  return {
    listing_id: 500,
    model_id: 10,
    brand_name: "ブランドA",
    model_name: "登山靴モデルA",
    purpose_names: ["登山"],
    size_label: "26.5",
    size_cm: 26.5,
    foot_length_min: 26.0,
    foot_length_max: 26.4,
    is_my_fit: true,
    condition_rank: "B",
    price: 9000,
    purchase_year: 2023,
    description: null,
    status: "on_sale",
    seller_nickname: "たろう",
    is_mine: false,
    images: [
      { url: "https://example.com/tag.jpg", kind: "size_tag" },
      { url: "https://example.com/1.jpg", kind: "normal" },
    ],
    ...overrides,
  };
}

// 移った先の URL と state.from を表示する（ログインへ送れたかを確かめる）
function Where() {
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  return (
    <p>
      今の場所 {location.pathname}
      {from ? ` from=${from}` : ""}
    </p>
  );
}

function renderPage(path = "/listings/500/purchase") {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/listings/:listingId/purchase" element={<PurchasePage />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  jest.resetAllMocks();
  mockAuth.currentUser = { uid: "u1" };
});

test("商品の要約（写真・モデル・サイズ・状態・価格）と購入ボタンを出す", async () => {
  mockGetListing.mockResolvedValue(makeListing());
  renderPage();

  expect(await screen.findByText("登山靴モデルA")).toBeInTheDocument();
  expect(mockGetListing).toHaveBeenCalledWith(500);
  expect(screen.getByText("ブランドA")).toBeInTheDocument();
  expect(screen.getByText("26.5（26.5cm）")).toBeInTheDocument();
  expect(screen.getByText("B")).toBeInTheDocument();
  expect(screen.getByText("¥9,000")).toBeInTheDocument();
  // サイズタグでない写真を優先して出す
  expect(screen.getByRole("img", { name: "商品の写真" })).toHaveAttribute("src", "https://example.com/1.jpg");
  expect(screen.getByRole("button", { name: "購入を確定する" })).toBeInTheDocument();
});

test("「購入を確定する」→ A-41 が成功したら購入完了（S-06）を出し、取引画面とホームへ進める", async () => {
  mockGetListing.mockResolvedValue(makeListing());
  mockPurchaseListing.mockResolvedValue({ order_id: 900, status: "purchased" });
  renderPage();

  userEvent.click(await screen.findByRole("button", { name: "購入を確定する" }));
  expect(await screen.findByText("購入が完了しました")).toBeInTheDocument();
  expect(mockPurchaseListing).toHaveBeenCalledWith(500);
  expect(screen.getByRole("link", { name: "取引画面へ" })).toHaveAttribute("href", "/orders/900");
  expect(screen.getByRole("link", { name: "ホームへ" })).toHaveAttribute("href", "/");
});

test("未ログインなら、元の URL を from に入れてログインへ送る", async () => {
  mockAuth.currentUser = null;
  renderPage();
  expect(await screen.findByText("今の場所 /login from=/listings/500/purchase")).toBeInTheDocument();
  expect(mockGetListing).not.toHaveBeenCalled();
});

test.each([
  ["LISTING_SOLD_OUT", 409, "申し訳ありません。この商品はすでに売り切れました"],
  ["CANNOT_BUY_OWN_LISTING", 400, "自分の出品は購入できません"],
  ["NOT_FOUND", 404, "この出品は削除されたため、購入できません"],
])("A-41 が %s（%i）なら、分かる言葉を出して購入ボタンを消す", async (code, status, message) => {
  mockGetListing.mockResolvedValue(makeListing());
  mockPurchaseListing.mockRejectedValue(new ApiError(status, code, "バックの説明"));
  renderPage();

  userEvent.click(await screen.findByRole("button", { name: "購入を確定する" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(message);
  expect(screen.queryByRole("button", { name: "購入を確定する" })).not.toBeInTheDocument();
});

test("通信エラーなら説明を出し、もう一度押せる", async () => {
  mockGetListing.mockResolvedValue(makeListing());
  mockPurchaseListing.mockRejectedValue(new ApiError(0, "NETWORK_ERROR", "API に接続できません"));
  renderPage();

  userEvent.click(await screen.findByRole("button", { name: "購入を確定する" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("通信できませんでした");
  expect(screen.getByRole("button", { name: "購入を確定する" })).toBeEnabled();
});

test.each([
  [{ status: "sold" as const }, "この商品はすでに売り切れです"],
  [{ status: "deleted" as const }, "この出品は削除されたため、購入できません"],
  [{ is_mine: true }, "自分の出品は購入できません"],
])("開いた時点で買えない出品（%o）なら、購入ボタンを出さない", async (overrides, message) => {
  mockGetListing.mockResolvedValue(makeListing(overrides));
  renderPage();

  expect(await screen.findByText(message)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "購入を確定する" })).not.toBeInTheDocument();
});

test("「その他」の出品は、表記サイズだけ出す", async () => {
  mockGetListing.mockResolvedValue(makeListing({ model_id: null, size_cm: null, foot_length_min: null, foot_length_max: null, is_my_fit: null }));
  renderPage();
  expect(await screen.findByText("26.5")).toBeInTheDocument();
});

test("出品が見つからない（A-23 が 404）なら「見つかりませんでした」を出す", async () => {
  mockGetListing.mockRejectedValue(new ApiError(404, "NOT_FOUND", "見つかりません"));
  renderPage();
  expect(await screen.findByText("この出品は見つかりませんでした")).toBeInTheDocument();
});

test("URL の ID が数字でなければ、API を呼ばずに「見つかりませんでした」を出す", async () => {
  renderPage("/listings/abc/purchase");
  expect(await screen.findByText("この出品は見つかりませんでした")).toBeInTheDocument();
  expect(mockGetListing).not.toHaveBeenCalled();
});
