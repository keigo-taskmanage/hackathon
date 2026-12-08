// ListingDetailPage（S-04）のテスト。本物の API は呼ばず、getListing を「決まった返事を返す偽物」に差し替えて確かめる
// 実行: npm test
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ListingDetailPage from "./ListingDetailPage";
import { ApiError } from "../api/client";
import { getListing, ListingDetailResponse } from "../api/search";

jest.mock("../api/search");
const mockGetListing = getListing as jest.MockedFunction<typeof getListing>;

// docs/05 A-23 の例と同じ形の返事
function makeListing(overrides: Partial<ListingDetailResponse> = {}): ListingDetailResponse {
  return {
    listing_id: 500,
    model_id: 10,
    brand_name: "ブランドA",
    model_name: "登山靴モデルA",
    purpose_names: ["登山", "キャンプ"],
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
      { url: "https://example.com/1.jpg", kind: "normal" },
      { url: "https://example.com/tag.jpg", kind: "size_tag" },
    ],
    ...overrides,
  };
}

function renderPage(path = "/listings/500") {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/listings/:listingId" element={<ListingDetailPage />} />
      </Routes>
    </MemoryRouter>
  );
}

test("出品の情報・写真（サイズタグを含む）・購入ボタンを表示する", async () => {
  mockGetListing.mockResolvedValue(makeListing());
  renderPage();

  expect(screen.getByText("読み込み中…")).toBeInTheDocument();
  expect(await screen.findByRole("link", { name: "登山靴モデルA" })).toHaveAttribute("href", "/models/10");
  expect(mockGetListing).toHaveBeenCalledWith(500);
  expect(screen.getByText("¥9,000")).toBeInTheDocument();
  expect(screen.getByText("26.5（26.5cm）")).toBeInTheDocument();
  expect(screen.getByText("足長 26.0〜26.4cm の人に合うサイズ")).toBeInTheDocument();
  expect(screen.getByText("登山・キャンプ")).toBeInTheDocument();
  expect(screen.getByText("2023年")).toBeInTheDocument();
  expect(screen.getByText("たろう")).toBeInTheDocument();
  expect(screen.getByText("説明はありません")).toBeInTheDocument();
  expect(screen.getByRole("img", { name: "写真 1" })).toHaveAttribute("src", "https://example.com/1.jpg");
  expect(screen.getByRole("img", { name: "サイズタグの写真 2" })).toHaveAttribute("src", "https://example.com/tag.jpg");
  expect(screen.getByText("サイズタグ")).toBeInTheDocument();
  expect(screen.getByText("あなたの足に合うサイズです")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "購入する" })).toHaveAttribute("href", "/listings/500/purchase");
  expect(screen.queryByRole("link", { name: "編集する" })).not.toBeInTheDocument();
});

test("写真を押すと拡大し、「閉じる」で戻る", async () => {
  mockGetListing.mockResolvedValue(makeListing());
  renderPage();

  userEvent.click(await screen.findByRole("button", { name: "サイズタグの写真 2を拡大" }));
  expect(screen.getByRole("dialog", { name: "写真の拡大" })).toBeInTheDocument();
  expect(screen.getByRole("img", { name: "拡大した写真" })).toHaveAttribute("src", "https://example.com/tag.jpg");

  userEvent.click(screen.getByRole("button", { name: "閉じる" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("is_my_fit が false なら「合わない可能性があります」と出す", async () => {
  mockGetListing.mockResolvedValue(makeListing({ is_my_fit: false }));
  renderPage();
  expect(await screen.findByText("あなたの足には合わない可能性があります")).toBeInTheDocument();
});

test("ゲスト（is_my_fit が null）なら、合うかどうかを出さない", async () => {
  mockGetListing.mockResolvedValue(makeListing({ is_my_fit: null }));
  renderPage();
  await screen.findByText("¥9,000");
  expect(screen.queryByText(/あなたの足/)).not.toBeInTheDocument();
});

test("自分の出品なら、購入ボタンの代わりに「編集する」を出す", async () => {
  mockGetListing.mockResolvedValue(makeListing({ is_mine: true }));
  renderPage();

  expect(await screen.findByRole("link", { name: "編集する" })).toHaveAttribute("href", "/listings/500/edit");
  expect(screen.queryByRole("link", { name: "購入する" })).not.toBeInTheDocument();
});

test("売り切れなら「売り切れ」と出し、購入・編集のボタンは出さない", async () => {
  mockGetListing.mockResolvedValue(makeListing({ status: "sold", is_mine: true }));
  renderPage();

  expect(await screen.findByText("売り切れ")).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "購入する" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "編集する" })).not.toBeInTheDocument();
});

test("削除された出品なら「この出品は削除されました」と出し、購入ボタンは出さない", async () => {
  mockGetListing.mockResolvedValue(makeListing({ status: "deleted" }));
  renderPage();

  expect(await screen.findByText("この出品は削除されました")).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "購入する" })).not.toBeInTheDocument();
});

test("「その他」の出品（model_id などが null）は、cm・足長・モデルへのリンクを出さない", async () => {
  mockGetListing.mockResolvedValue(
    makeListing({
      model_id: null,
      model_name: "古い登山靴",
      size_label: "26.5",
      size_cm: null,
      foot_length_min: null,
      foot_length_max: null,
      is_my_fit: null,
      purpose_names: ["登山"],
      description: "2シーズン使用しました",
    })
  );
  renderPage();

  expect(await screen.findByRole("heading", { name: "古い登山靴" })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "古い登山靴" })).not.toBeInTheDocument();
  expect(screen.queryByText(/cm）/)).not.toBeInTheDocument();
  expect(screen.queryByText(/足長/)).not.toBeInTheDocument();
  expect(screen.getByText("2シーズン使用しました")).toBeInTheDocument();
});

test("ない出品（404）なら、見つからないと表示する", async () => {
  mockGetListing.mockRejectedValue(new ApiError(404, "NOT_FOUND", "見つかりません"));
  renderPage("/listings/999");
  expect(await screen.findByText("この出品は見つかりませんでした")).toBeInTheDocument();
});

test("通信に失敗したら、ApiError の message を表示する", async () => {
  mockGetListing.mockRejectedValue(new ApiError(0, "NETWORK_ERROR", "API に接続できません"));
  renderPage();
  expect(await screen.findByText("出品を読み込めませんでした（API に接続できません）")).toBeInTheDocument();
});

test("ID が数字でなければ、API を呼ばずに見つからないと表示する", async () => {
  mockGetListing.mockClear();
  renderPage("/listings/abc");
  expect(await screen.findByText("この出品は見つかりませんでした")).toBeInTheDocument();
  expect(mockGetListing).not.toHaveBeenCalled();
});
