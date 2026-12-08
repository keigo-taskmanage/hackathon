// ModelDetailPage（S-03）のテスト。本物の API は呼ばず、getModel を「決まった返事を返す偽物」に差し替えて確かめる
// 実行: npm test
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ModelDetailPage from "./ModelDetailPage";
import { ApiError } from "../api/client";
import { getModel, ModelDetailResponse } from "../api/search";

jest.mock("../api/search");
const mockGetModel = getModel as jest.MockedFunction<typeof getModel>;

// docs/05 A-22 の例と同じ形の返事（listings は安い順）
function makeModel(overrides: Partial<ModelDetailResponse> = {}): ModelDetailResponse {
  return {
    model_id: 10,
    brand_name: "ブランドA",
    model_name: "登山靴モデルA",
    model_code: "ABC-123",
    is_wide: false,
    purpose_names: ["登山", "キャンプ"],
    image_url: null,
    my_fit_size: "26.5",
    size_chart: [
      { size_label: "26.0", size_cm: 26.0, foot_length_min: 25.5, foot_length_max: 25.9 },
      { size_label: "26.5", size_cm: 26.5, foot_length_min: 26.0, foot_length_max: 26.4 },
    ],
    listings: [
      { listing_id: 501, size_label: "26.0", size_cm: 26.0, condition_rank: "A", price: 7000, thumbnail_url: "https://example.com/501.jpg" },
      { listing_id: 500, size_label: "26.5", size_cm: 26.5, condition_rank: "B", price: 9000, thumbnail_url: "https://example.com/500.jpg" },
    ],
    ...overrides,
  };
}

// /models/:modelId の URL で開いたことにする
function renderPage(path = "/models/10") {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/models/:modelId" element={<ModelDetailPage />} />
      </Routes>
    </MemoryRouter>
  );
}

test("モデルの情報と、あなたに合うサイズを表示する。画像がなければ仮の画像を出す", async () => {
  mockGetModel.mockResolvedValue(makeModel());
  renderPage();

  expect(screen.getByText("読み込み中…")).toBeInTheDocument();
  expect(await screen.findByRole("heading", { name: "登山靴モデルA" })).toBeInTheDocument();
  expect(mockGetModel).toHaveBeenCalledWith(10);
  expect(screen.getByText("ブランドA")).toBeInTheDocument();
  expect(screen.getByText("用途: 登山・キャンプ")).toBeInTheDocument();
  expect(screen.getByRole("img", { name: "登山靴モデルA（画像なし）" })).toBeInTheDocument();
  expect(screen.getByText("足長 26.0〜26.4cm の人に合うサイズです")).toBeInTheDocument();
});

test("合うサイズの出品だけを先に出し、「他のサイズも見る」で残りを出す", async () => {
  mockGetModel.mockResolvedValue(makeModel());
  renderPage();

  // 合うサイズ（26.5）の出品は最初から出ていて、出品詳細へのリンクになる
  const fitLink = await screen.findByRole("link", { name: /状態 B/ });
  expect(fitLink).toHaveAttribute("href", "/listings/500");
  // 他のサイズ（26.0）は、まだ出ていない
  expect(screen.queryByRole("link", { name: /状態 A/ })).not.toBeInTheDocument();

  userEvent.click(screen.getByRole("button", { name: "他のサイズも見る（1件）" }));
  expect(screen.getByRole("link", { name: /状態 A/ })).toHaveAttribute("href", "/listings/501");
});

test("ゲスト（my_fit_size が null）なら全部の出品を出し、ログインを案内する", async () => {
  mockGetModel.mockResolvedValue(makeModel({ my_fit_size: null, image_url: "https://example.com/model.jpg" }));
  renderPage();

  expect(await screen.findByRole("heading", { name: "出品（全部のサイズ）" })).toBeInTheDocument();
  expect(screen.getAllByRole("link", { name: /状態/ })).toHaveLength(2);
  expect(screen.getByRole("link", { name: "ログイン" })).toHaveAttribute("href", "/login");
  expect(screen.queryByText("あなたに合うサイズ")).not.toBeInTheDocument();
  // 画像があれば、その画像を出す
  expect(screen.getByRole("img", { name: "登山靴モデルA" })).toHaveAttribute("src", "https://example.com/model.jpg");
});

test("ないモデル（404）なら、見つからないと表示する", async () => {
  mockGetModel.mockRejectedValue(new ApiError(404, "NOT_FOUND", "見つかりません"));
  renderPage("/models/999");

  expect(await screen.findByText("このモデルは見つかりませんでした")).toBeInTheDocument();
});

test("通信に失敗したら、ApiError の message を表示する", async () => {
  mockGetModel.mockRejectedValue(new ApiError(0, "NETWORK_ERROR", "API に接続できません"));
  renderPage();

  expect(await screen.findByText("モデルを読み込めませんでした（API に接続できません）")).toBeInTheDocument();
});

test("ID が数字でなければ、API を呼ばずに見つからないと表示する", async () => {
  mockGetModel.mockClear();
  renderPage("/models/abc");

  expect(await screen.findByText("このモデルは見つかりませんでした")).toBeInTheDocument();
  expect(mockGetModel).not.toHaveBeenCalled();
});
