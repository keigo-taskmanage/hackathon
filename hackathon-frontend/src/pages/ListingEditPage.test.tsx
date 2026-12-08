// ListingEditPage（S-15）のテスト。本物の API は呼ばず、各関数を「決まった返事を返す偽物」に差し替えて確かめる
// 実行: npm test
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import ListingEditPage from "./ListingEditPage";
import { ApiError } from "../api/client";
import { getConditionRanks, getPurposes } from "../api/masters";
import { getListing, getModel, ListingDetailResponse, ModelDetailResponse } from "../api/search";
import { deleteListing, predictPrice, updateListing } from "../api/listings";

jest.mock("../api/masters");
jest.mock("../api/search");
// IMAGE_TYPES などの定数は本物を使い、関数だけ偽物にする
jest.mock("../api/listings", () => ({
  ...jest.requireActual("../api/listings"),
  uploadImage: jest.fn(),
  predictPrice: jest.fn(),
  updateListing: jest.fn(),
  deleteListing: jest.fn(),
}));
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

const mockGetConditionRanks = getConditionRanks as jest.MockedFunction<typeof getConditionRanks>;
const mockGetPurposes = getPurposes as jest.MockedFunction<typeof getPurposes>;
const mockGetListing = getListing as jest.MockedFunction<typeof getListing>;
const mockGetModel = getModel as jest.MockedFunction<typeof getModel>;
const mockPredictPrice = predictPrice as jest.MockedFunction<typeof predictPrice>;
const mockUpdateListing = updateListing as jest.MockedFunction<typeof updateListing>;
const mockDeleteListing = deleteListing as jest.MockedFunction<typeof deleteListing>;

const model: ModelDetailResponse = {
  model_id: 10,
  brand_name: "ブランドA",
  model_name: "登山靴モデルA",
  model_code: "ABC-123",
  is_wide: false,
  purpose_names: ["登山"],
  image_url: null,
  my_fit_size: null,
  size_chart: [
    { size_label: "26.0", size_cm: 26.0, foot_length_min: 25.5, foot_length_max: 25.9 },
    { size_label: "26.5", size_cm: 26.5, foot_length_min: 26.0, foot_length_max: 26.4 },
  ],
  listings: [],
};

// A-23 の返事（自分の出品・出品中）
const listing: ListingDetailResponse = {
  listing_id: 500,
  model_id: 10,
  brand_name: "ブランドA",
  model_name: "登山靴モデルA",
  purpose_names: ["登山"],
  size_label: "26.5",
  size_cm: 26.5,
  foot_length_min: 26.0,
  foot_length_max: 26.4,
  is_my_fit: null,
  condition_rank: "B",
  price: 8000,
  purchase_year: 2022,
  description: "前の説明",
  status: "on_sale",
  seller_nickname: "たろう",
  is_mine: true,
  images: [
    { url: "https://example.com/1.jpg", kind: "normal" },
    { url: "https://example.com/2.jpg", kind: "normal" },
    { url: "https://example.com/3.jpg", kind: "normal" },
    { url: "https://example.com/tag.jpg", kind: "size_tag" },
  ],
};

// 「その他」の出品
const otherListing: ListingDetailResponse = {
  ...listing,
  model_id: null,
  brand_name: "知らないブランド",
  model_name: "知らないモデル",
  purpose_names: ["キャンプ"],
  size_cm: null,
  foot_length_min: null,
  foot_length_max: null,
};

// 移った先の画面。URL と state.from を出して確かめる
function Where() {
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  return <p>今の場所 {location.pathname}{from ? ` from=${from}` : ""}</p>;
}

function renderPage(path = "/listings/500/edit") {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/listings/:listingId/edit" element={<ListingEditPage />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  jest.resetAllMocks();
  mockAuth.currentUser = { uid: "u1" };
  mockGetConditionRanks.mockResolvedValue([
    { condition_rank: "A", description: "未決" },
    { condition_rank: "B", description: "未決" },
  ]);
  mockGetPurposes.mockResolvedValue([
    { purpose_id: 2, name: "登山" },
    { purpose_id: 6, name: "キャンプ" },
  ]);
  mockPredictPrice.mockResolvedValue({ predicted_price: 9500 });
  mockGetModel.mockResolvedValue(model);
});

test("今の値を入れて出し、保存すると予測価格を除いて A-35 を呼び、出品詳細へ移る", async () => {
  mockGetListing.mockResolvedValue(listing);
  mockUpdateListing.mockResolvedValue(listing);
  renderPage();

  expect(await screen.findByRole("heading", { name: "出品の編集" })).toBeInTheDocument();
  expect(await screen.findByLabelText("表記サイズ")).toHaveValue("26.5");
  expect(screen.getByLabelText("価格（円）")).toHaveValue(8000);
  expect(mockGetListing).toHaveBeenCalledWith(500);
  expect(mockGetModel).toHaveBeenCalledWith(10);

  userEvent.clear(screen.getByLabelText("価格（円）"));
  userEvent.type(screen.getByLabelText("価格（円）"), "7500");
  userEvent.click(screen.getByRole("button", { name: "変更を保存する" }));

  expect(await screen.findByText("今の場所 /listings/500")).toBeInTheDocument();
  expect(mockUpdateListing).toHaveBeenCalledWith(500, {
    model_id: 10,
    other_brand_name: null,
    other_model_name: null,
    other_purpose_id: null,
    size_label: "26.5",
    condition_rank: "B",
    price: 7500,
    purchase_year: 2022,
    description: "前の説明",
    image_urls: ["https://example.com/1.jpg", "https://example.com/2.jpg", "https://example.com/3.jpg"],
    size_tag_image_url: "https://example.com/tag.jpg",
  });
});

test("「その他」の出品は、用途の名前から ID を探し、ブランド名・モデル名もそのまま送る", async () => {
  mockGetListing.mockResolvedValue(otherListing);
  mockUpdateListing.mockResolvedValue(otherListing);
  renderPage();

  expect(await screen.findByLabelText("用途")).toHaveValue("6");
  expect(mockGetModel).not.toHaveBeenCalled();
  userEvent.click(screen.getByRole("button", { name: "変更を保存する" }));

  await waitFor(() => expect(mockUpdateListing).toHaveBeenCalled());
  expect(mockUpdateListing.mock.calls[0][1]).toMatchObject({
    model_id: null,
    other_brand_name: "知らないブランド",
    other_model_name: "知らないモデル",
    other_purpose_id: 6,
  });
});

test("保存で 409 LISTING_SOLD_OUT が返ったら、メッセージを出して画面に残る", async () => {
  mockGetListing.mockResolvedValue(listing);
  mockUpdateListing.mockRejectedValue(new ApiError(409, "LISTING_SOLD_OUT", "この商品はすでに売り切れです"));
  renderPage();

  userEvent.click(await screen.findByRole("button", { name: "変更を保存する" }));
  expect(await screen.findByText("この商品はすでに売り切れです")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "出品の編集" })).toBeInTheDocument();
});

test("売れた出品は、入力欄を出さずに理由を出す", async () => {
  mockGetListing.mockResolvedValue({ ...listing, status: "sold" });
  renderPage();
  expect(await screen.findByText("売れた出品は編集・削除できません")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "変更を保存する" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "この出品を削除する" })).not.toBeInTheDocument();
});

test("他人の出品は、入力欄を出さずに理由を出す", async () => {
  mockGetListing.mockResolvedValue({ ...listing, is_mine: false });
  renderPage();
  expect(await screen.findByText("自分の出品だけ編集できます")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "変更を保存する" })).not.toBeInTheDocument();
});

test("削除: 確認で OK なら A-36 を呼び、マイページへ移る", async () => {
  mockGetListing.mockResolvedValue(listing);
  mockDeleteListing.mockResolvedValue(undefined);
  const confirmSpy = jest.spyOn(window, "confirm").mockReturnValue(true);
  renderPage();

  userEvent.click(await screen.findByRole("button", { name: "この出品を削除する" }));
  expect(await screen.findByText("今の場所 /mypage")).toBeInTheDocument();
  expect(mockDeleteListing).toHaveBeenCalledWith(500);
  confirmSpy.mockRestore();
});

test("削除: 確認でキャンセルなら A-36 を呼ばない", async () => {
  mockGetListing.mockResolvedValue(listing);
  const confirmSpy = jest.spyOn(window, "confirm").mockReturnValue(false);
  renderPage();

  userEvent.click(await screen.findByRole("button", { name: "この出品を削除する" }));
  expect(mockDeleteListing).not.toHaveBeenCalled();
  confirmSpy.mockRestore();
});

test("見つからない出品（404）なら「見つかりませんでした」を出す", async () => {
  mockGetListing.mockRejectedValue(new ApiError(404, "NOT_FOUND", "見つかりません"));
  renderPage();
  expect(await screen.findByText("この出品は見つかりませんでした")).toBeInTheDocument();
});

test("未ログインなら、元の URL を from に入れてログインへ送る", async () => {
  mockAuth.currentUser = null;
  renderPage();
  expect(await screen.findByText("今の場所 /login from=/listings/500/edit")).toBeInTheDocument();
  expect(mockGetListing).not.toHaveBeenCalled();
});
