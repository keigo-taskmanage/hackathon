// MyPage（S-10 マイページ）のテスト。本物の API は呼ばず、各関数を「決まった返事を返す偽物」に差し替えて確かめる
// 実行: npm test
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import MyPage from "./MyPage";
import { ApiError } from "../api/client";
import { getFootProfile, getMe, getReferenceShoes } from "../api/users";
import { getMyListings, getMyOrders, MyListingItem } from "../api/mypage";

jest.mock("../api/users");
jest.mock("../api/mypage");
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

const mockGetMe = getMe as jest.MockedFunction<typeof getMe>;
const mockGetFootProfile = getFootProfile as jest.MockedFunction<typeof getFootProfile>;
const mockGetReferenceShoes = getReferenceShoes as jest.MockedFunction<typeof getReferenceShoes>;
const mockGetMyListings = getMyListings as jest.MockedFunction<typeof getMyListings>;
const mockGetMyOrders = getMyOrders as jest.MockedFunction<typeof getMyOrders>;

const listing = (over: Partial<MyListingItem>): MyListingItem => ({
  listing_id: 500,
  brand_name: "ブランドA",
  model_name: "登山靴モデルA",
  size_label: "26.5",
  price: 9000,
  thumbnail_url: "https://example.com/a.jpg",
  status: "on_sale",
  order_id: null,
  order_status: null,
  ...over,
});

// ログイン画面などへ送られたかを見るための部品
function Stub({ name }: { name: string }) {
  const location = useLocation();
  return (
    <p>
      {name}（from: {(location.state as { from?: string } | null)?.from}）
    </p>
  );
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/mypage"]}>
      <Routes>
        <Route path="/mypage" element={<MyPage />} />
        <Route path="/login" element={<Stub name="ログイン画面" />} />
        <Route path="/signup" element={<Stub name="会員登録画面" />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  jest.resetAllMocks();
  mockAuth.currentUser = { uid: "u1" };
  mockGetMe.mockResolvedValue({ user_id: 1, email: "user@example.com", nickname: "けいご" });
  mockGetFootProfile.mockResolvedValue({ foot_length: 26.5, foot_width: "wide" });
  mockGetReferenceShoes.mockResolvedValue([{ reference_shoe_id: 5, brand_id: 2, brand_name: "adidas", size_label: "27.0" }]);
  mockGetMyListings.mockResolvedValue({ total: 0, items: [] });
  mockGetMyOrders.mockResolvedValue({ total: 0, items: [] });
});

test("ニックネームと足の情報を出し、編集は /mypage/foot-profile へ", async () => {
  renderPage();
  expect(await screen.findByText("けいご")).toBeInTheDocument();
  expect(screen.getByText("26.5 cm")).toBeInTheDocument();
  expect(screen.getByText("幅広")).toBeInTheDocument();
  expect(screen.getByText("adidas 27.0")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "足の情報を編集" })).toHaveAttribute("href", "/mypage/foot-profile");
  // メールアドレスは出さない（docs/03 2.4 の決定ログ）
  expect(screen.queryByText("user@example.com")).not.toBeInTheDocument();
});

test("足の情報が未登録（A-03 が null）なら案内を出す", async () => {
  mockGetFootProfile.mockResolvedValue({ foot_length: null, foot_width: null });
  mockGetReferenceShoes.mockResolvedValue([]);
  renderPage();
  expect(await screen.findByText(/足の情報がまだ登録されていません/)).toBeInTheDocument();
});

test("出品を 出品中／取引中／売れた に分け、ボタンの行き先を変える", async () => {
  mockGetMyListings.mockResolvedValue({
    total: 3,
    items: [
      listing({ listing_id: 501, model_name: "モデル出品中" }),
      listing({ listing_id: 502, model_name: "モデル取引中", status: "sold", order_id: 902, order_status: "shipped" }),
      listing({ listing_id: 503, model_name: "モデル売れた", status: "sold", order_id: 903, order_status: "delivered" }),
    ],
  });
  renderPage();

  const onSale = (await screen.findByText("モデル出品中")).closest("li") as HTMLElement;
  expect(within(onSale).getByRole("link", { name: "編集する" })).toHaveAttribute("href", "/listings/501/edit");

  const trading = screen.getByText("モデル取引中").closest("li") as HTMLElement;
  expect(within(trading).getByText("発送済み")).toBeInTheDocument();
  expect(within(trading).getByRole("link", { name: "取引画面へ" })).toHaveAttribute("href", "/orders/902");

  const sold = screen.getByText("モデル売れた").closest("li") as HTMLElement;
  expect(within(sold).getByText("売れた")).toBeInTheDocument();
  expect(within(sold).getByRole("link", { name: "取引画面へ" })).toHaveAttribute("href", "/orders/903");

  expect(screen.getByText("出品中（1件）")).toBeInTheDocument();
  expect(screen.getByText("取引中（1件）")).toBeInTheDocument();
  expect(screen.getByText("売れた（1件）")).toBeInTheDocument();
});

test("購入した商品を取引の状態つきで出し、取引画面へ", async () => {
  mockGetMyOrders.mockResolvedValue({
    total: 25,
    items: [
      {
        order_id: 900,
        brand_name: "ブランドB",
        model_name: "買ったモデル",
        size_label: "27.0",
        price: 12000,
        thumbnail_url: null,
        order_status: "purchased",
        purchased_at: "2026-12-02T09:30:00Z",
      },
    ],
  });
  renderPage();
  const row = (await screen.findByText("買ったモデル")).closest("li") as HTMLElement;
  expect(within(row).getByText("購入済み")).toBeInTheDocument();
  expect(within(row).getByText(/¥12,000/)).toBeInTheDocument();
  expect(within(row).getByText("写真なし")).toBeInTheDocument();
  expect(within(row).getByRole("link", { name: "取引画面へ" })).toHaveAttribute("href", "/orders/900");
  // 1ページ目だけ出し、残りの件数を知らせる
  expect(screen.getByText(/ほか 24 件/)).toBeInTheDocument();
});

test("A-51・A-52 が失敗しても、その欄にだけ失敗を出す（back 2.6 がまだで 404 のとき）", async () => {
  mockGetMyListings.mockRejectedValue(new ApiError(404, "NOT_FOUND", "見つかりません"));
  mockGetMyOrders.mockRejectedValue(new ApiError(404, "NOT_FOUND", "見つかりません"));
  renderPage();
  expect(await screen.findByText("けいご")).toBeInTheDocument();
  expect(screen.getByText("出品した商品を読み込めませんでした（見つかりません）")).toBeInTheDocument();
  expect(screen.getByText("購入した商品を読み込めませんでした（見つかりません）")).toBeInTheDocument();
  expect(screen.getByText("26.5 cm")).toBeInTheDocument();
});

test("ログインしていなければ、from: /mypage を付けてログイン画面へ", async () => {
  mockAuth.currentUser = null;
  renderPage();
  expect(await screen.findByText("ログイン画面（from: /mypage）")).toBeInTheDocument();
  expect(mockGetMe).not.toHaveBeenCalled();
});

test("A-02 が 403 USER_NOT_REGISTERED なら会員登録画面へ", async () => {
  mockGetMe.mockRejectedValue(new ApiError(403, "USER_NOT_REGISTERED", "会員登録がまだです"));
  renderPage();
  expect(await screen.findByText("会員登録画面（from: /mypage）")).toBeInTheDocument();
});

test("トークンが切れていた（401）ならログイン画面へ", async () => {
  mockGetMyOrders.mockRejectedValue(new ApiError(401, "UNAUTHORIZED", "ログインしてください"));
  renderPage();
  expect(await screen.findByText("ログイン画面（from: /mypage）")).toBeInTheDocument();
});
