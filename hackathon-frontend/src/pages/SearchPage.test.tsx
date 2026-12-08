// SearchPage（S-02）のテスト。本物の API は呼ばず、偽物の返事で確かめる
// 実行: npm test
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import SearchPage from "./SearchPage";
import { ApiError } from "../api/client";
import { getBrands, getPurposes } from "../api/masters";
import { ModelSearchResponse, searchModels } from "../api/search";

jest.mock("../api/masters");
jest.mock("../api/search");
const mockSearchModels = searchModels as jest.MockedFunction<typeof searchModels>;
const mockGetPurposes = getPurposes as jest.MockedFunction<typeof getPurposes>;
const mockGetBrands = getBrands as jest.MockedFunction<typeof getBrands>;

const MODEL = {
  model_id: 10,
  brand_name: "ブランドA",
  model_name: "登山靴モデルA",
  image_url: null,
  purpose_names: ["登山"],
  min_price: 9000,
  listing_count: 3,
};
const OTHER = {
  listing_id: 600,
  brand_name: "ブランドB",
  model_name: "古い登山靴",
  purpose_names: ["登山"],
  size_label: "26.5",
  condition_rank: "C" as const,
  price: 5000,
  thumbnail_url: "https://example.com/600.jpg",
};

function response(overrides: Partial<ModelSearchResponse> = {}): ModelSearchResponse {
  return { total: 1, fit_applied: true, items: [MODEL], other_listings: [], ...overrides };
}

// 今の URL を画面に出して、テストから読めるようにする
function ShowLocation() {
  const location = useLocation();
  return <div data-testid="location">{location.pathname + location.search}</div>;
}

// ログインへのリンクで渡された state.from を確かめるための偽のログイン画面
function FakeLogin() {
  const location = useLocation();
  return <div data-testid="from">{(location.state as { from?: string } | null)?.from}</div>;
}

function renderSearch(url: string) {
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/search" element={<SearchPage />} />
        <Route path="/login" element={<FakeLogin />} />
      </Routes>
      <ShowLocation />
    </MemoryRouter>
  );
}

beforeEach(() => {
  mockGetPurposes.mockResolvedValue([{ purpose_id: 2, name: "登山" }]);
  mockGetBrands.mockResolvedValue([{ brand_id: 5, name: "ブランドA" }]);
});

test("URL の ? 以降を A-21 に渡し、モデルのカードを出す", async () => {
  mockSearchModels.mockResolvedValue(response());
  renderSearch("/search?purpose_id=2&condition=A,B&sort=price_asc");

  expect(screen.getByText("読み込み中…")).toBeInTheDocument();
  const card = await screen.findByRole("link", { name: /登山靴モデルA/ });
  expect(card).toHaveAttribute("href", "/models/10");
  expect(card).toHaveTextContent("ブランドA");
  expect(card).toHaveTextContent("¥9,000〜");
  expect(card).toHaveTextContent("出品 3件");
  expect(card).toHaveTextContent("画像なし"); // image_url が null のとき
  expect(mockSearchModels).toHaveBeenCalledWith({
    purpose_id: 2,
    condition: ["A", "B"],
    sort: "price_asc",
  });
});

test("条件を変えると URL が変わり、A-21 を呼び直す", async () => {
  mockSearchModels.mockResolvedValue(response());
  renderSearch("/search?purpose_id=2&page=2");
  await screen.findByRole("link", { name: /登山靴モデルA/ });

  userEvent.click(screen.getByRole("checkbox", { name: "A" }));
  // 条件が変わったら1ページ目に戻す
  expect(screen.getByTestId("location")).toHaveTextContent("/search?purpose_id=2&condition=A");
  await waitFor(() =>
    expect(mockSearchModels).toHaveBeenLastCalledWith({ purpose_id: 2, condition: ["A"] })
  );

  userEvent.click(screen.getByRole("checkbox", { name: "サイズに合う靴だけ表示" }));
  expect(screen.getByTestId("location")).toHaveTextContent("fit=false");
  await screen.findByRole("link", { name: /登山靴モデルA/ }); // 検索し直しを待つ
});

test("価格は「この価格で絞る」を押したときに URL へ入る", async () => {
  mockSearchModels.mockResolvedValue(response());
  renderSearch("/search");
  await screen.findByRole("link", { name: /登山靴モデルA/ });

  userEvent.type(screen.getByLabelText("価格の上限"), "15000");
  expect(screen.getByTestId("location")).toHaveTextContent(/^\/search$/);
  userEvent.click(screen.getByRole("button", { name: "この価格で絞る" }));
  expect(screen.getByTestId("location")).toHaveTextContent("/search?price_max=15000");
  await screen.findByRole("link", { name: /登山靴モデルA/ }); // 検索し直しを待つ
});

test("ゲスト・足の情報が未登録なら、案内を出し「その他の出品」も並べる", async () => {
  mockSearchModels.mockResolvedValue(response({ fit_applied: false, other_listings: [OTHER] }));
  renderSearch("/search?purpose_id=2");

  expect(
    await screen.findByText(/して足の情報を登録すると、合う靴だけを表示できます/)
  ).toBeInTheDocument();
  const fit = screen.getByRole("checkbox", { name: "サイズに合う靴だけ表示" });
  expect(fit).not.toBeChecked();

  const other = screen.getByRole("link", { name: /古い登山靴/ });
  expect(other).toHaveAttribute("href", "/listings/600");
  expect(other).toHaveTextContent("26.5cm ／ 状態 C");
  expect(other).toHaveTextContent("¥5,000");

  // ログインの後、この検索結果へ戻れるように state.from を渡す
  userEvent.click(screen.getByRole("link", { name: "ログイン" }));
  expect(screen.getByTestId("from")).toHaveTextContent("/search?purpose_id=2");
});

test("サイズで絞り込めたときは、案内も「その他の出品」も出さない", async () => {
  mockSearchModels.mockResolvedValue(response({ other_listings: [OTHER] }));
  renderSearch("/search");

  await screen.findByRole("link", { name: /登山靴モデルA/ });
  expect(screen.getByRole("checkbox", { name: "サイズに合う靴だけ表示" })).toBeChecked();
  expect(screen.queryByText(/合う靴だけを表示できます/)).not.toBeInTheDocument();
  expect(screen.queryByText("その他の出品")).not.toBeInTheDocument();
});

test("fit=false を自分で選んだときは、案内を出さない", async () => {
  mockSearchModels.mockResolvedValue(response({ fit_applied: false }));
  renderSearch("/search?fit=false");

  await screen.findByRole("link", { name: /登山靴モデルA/ });
  expect(screen.queryByText(/合う靴だけを表示できます/)).not.toBeInTheDocument();
  expect(mockSearchModels).toHaveBeenCalledWith({ fit: false });
});

test("21件以上ならページ送りを出す", async () => {
  mockSearchModels.mockResolvedValue(response({ total: 45 }));
  renderSearch("/search?purpose_id=2");

  await screen.findByText("1 / 3");
  expect(screen.getByRole("button", { name: "前へ" })).toBeDisabled();
  userEvent.click(screen.getByRole("button", { name: "次へ" }));
  expect(screen.getByTestId("location")).toHaveTextContent("/search?purpose_id=2&page=2");
  expect(await screen.findByText("2 / 3")).toBeInTheDocument();
});

test("0件なら、そう表示する", async () => {
  mockSearchModels.mockResolvedValue(response({ total: 0, items: [] }));
  renderSearch("/search");

  expect(await screen.findByText("条件に合うモデルがありません")).toBeInTheDocument();
});

test("失敗したら、ApiError の message を表示する", async () => {
  mockSearchModels.mockRejectedValue(new ApiError(0, "NETWORK_ERROR", "API に接続できません"));
  renderSearch("/search");

  expect(
    await screen.findByText("検索できませんでした（API に接続できません）")
  ).toBeInTheDocument();
});
