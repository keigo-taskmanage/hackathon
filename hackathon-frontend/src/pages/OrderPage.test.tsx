// OrderPage（S-11 取引画面）のテスト。本物の API は呼ばず、各関数を「決まった返事を返す偽物」に差し替えて確かめる
// 実行: npm test
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import OrderPage from "./OrderPage";
import { ApiError } from "../api/client";
import { createFitReport, deliverOrder, getOrder, OrderDetailResponse, shipOrder } from "../api/orders";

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

const mockGetOrder = getOrder as jest.MockedFunction<typeof getOrder>;
const mockShipOrder = shipOrder as jest.MockedFunction<typeof shipOrder>;
const mockDeliverOrder = deliverOrder as jest.MockedFunction<typeof deliverOrder>;
const mockCreateFitReport = createFitReport as jest.MockedFunction<typeof createFitReport>;

// A-42 の返事（買い手・購入済み）。テストごとに一部を変えて使う
const base: OrderDetailResponse = {
  order_id: 900,
  listing_id: 500,
  my_role: "buyer",
  status: "purchased",
  brand_name: "ブランドA",
  model_name: "登山靴モデルA",
  size_label: "26.5",
  condition_rank: "B",
  price: 9000,
  thumbnail_url: "https://example.com/a.jpg",
  purchased_at: "2026-12-02T09:30:00Z",
  shipped_at: null,
  delivered_at: null,
  fit_report: null,
};

// ログイン画面へ送られたかを見るための部品
function LoginStub() {
  const location = useLocation();
  return <p>ログイン画面（from: {(location.state as { from?: string } | null)?.from}）</p>;
}

function renderPage(path = "/orders/900") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/orders/:orderId" element={<OrderPage />} />
        <Route path="/login" element={<LoginStub />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  jest.resetAllMocks();
  mockAuth.currentUser = { uid: "u1" };
});

afterEach(() => {
  jest.restoreAllMocks();
});

test("取引の中身と状態を出す", async () => {
  mockGetOrder.mockResolvedValue(base);
  renderPage();
  expect(await screen.findByText("登山靴モデルA")).toHaveAttribute("href", "/listings/500");
  expect(mockGetOrder).toHaveBeenCalledWith(900);
  expect(screen.getByText("¥9,000")).toBeInTheDocument();
  expect(screen.getByText("買い手")).toBeInTheDocument();
  // 購入日時は日本時間で出す（09:30Z → 18:30）
  expect(screen.getByText(/18:30/)).toBeInTheDocument();
});

test("買い手・購入済みなら、ボタンを出さずに待つ", async () => {
  mockGetOrder.mockResolvedValue(base);
  renderPage();
  expect(await screen.findByText("売り手の発送を待っています")).toBeInTheDocument();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

test("売り手・購入済みなら「発送した」を押すと A-43 を呼び、画面を書き換える", async () => {
  mockGetOrder.mockResolvedValue({ ...base, my_role: "seller" });
  mockShipOrder.mockResolvedValue({ ...base, my_role: "seller", status: "shipped", shipped_at: "2026-12-03T01:00:00Z" });
  renderPage();
  await userEvent.click(await screen.findByRole("button", { name: "発送した" }));
  // 確認の小窓で「はい」を押す
  await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "はい" }));
  expect(mockShipOrder).toHaveBeenCalledWith(900);
  expect(await screen.findByText("買い手の受け取りを待っています")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "発送した" })).not.toBeInTheDocument();
});

test("確認でキャンセルしたら A-43 を呼ばない", async () => {
  mockGetOrder.mockResolvedValue({ ...base, my_role: "seller" });
  renderPage();
  await userEvent.click(await screen.findByRole("button", { name: "発送した" }));
  // 確認の小窓に「取り消せません」と出る
  const dialog = screen.getByRole("dialog");
  expect(dialog).toHaveTextContent("取り消せません");
  await userEvent.click(within(dialog).getByRole("button", { name: "キャンセル" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(mockShipOrder).not.toHaveBeenCalled();
});

test("買い手・発送済みなら「受け取った」を押すと A-44 を呼び、フィット報告の案内を出す", async () => {
  mockGetOrder.mockResolvedValue({ ...base, status: "shipped" });
  mockDeliverOrder.mockResolvedValue({ ...base, status: "delivered", delivered_at: "2026-12-04T01:00:00Z" });
  renderPage();
  await userEvent.click(await screen.findByRole("button", { name: "受け取った" }));
  // 確認の小窓で「はい」を押す
  await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "はい" }));
  expect(mockDeliverOrder).toHaveBeenCalledWith(900);
  expect(await screen.findByText("フィット報告をお願いします")).toBeInTheDocument();
});

test("売り手・発送済みなら待つ", async () => {
  mockGetOrder.mockResolvedValue({ ...base, my_role: "seller", status: "shipped" });
  renderPage();
  expect(await screen.findByText("買い手の受け取りを待っています")).toBeInTheDocument();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

test("売り手・到着済みならフィット報告は出さない", async () => {
  mockGetOrder.mockResolvedValue({ ...base, my_role: "seller", status: "delivered" });
  renderPage();
  expect(await screen.findByText("取引が完了しました")).toBeInTheDocument();
  expect(screen.queryByText("フィット報告をお願いします")).not.toBeInTheDocument();
});

test("フィット報告: 長さ・幅の両方を選ぶまで送れず、送ると内容を出す（変更はできない）", async () => {
  mockGetOrder.mockResolvedValue({ ...base, status: "delivered" });
  mockCreateFitReport.mockResolvedValue({ length_fit: "just", width_fit: "slightly_small" });
  renderPage();
  const submit = await screen.findByRole("button", { name: "報告する" });
  expect(submit).toBeDisabled();

  await userEvent.click(within(screen.getByRole("group", { name: "長さ" })).getByRole("radio", { name: "ちょうど" }));
  expect(submit).toBeDisabled(); // 長さだけでは送れない
  await userEvent.click(within(screen.getByRole("group", { name: "幅" })).getByRole("radio", { name: "やや小さい" }));
  expect(submit).toBeEnabled();

  await userEvent.click(submit);
  expect(mockCreateFitReport).toHaveBeenCalledWith(900, { length_fit: "just", width_fit: "slightly_small" });
  expect(await screen.findByText("フィット報告ありがとうございました")).toBeInTheDocument();
  expect(screen.getByText("ちょうど")).toBeInTheDocument();
  expect(screen.getByText("やや小さい")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "報告する" })).not.toBeInTheDocument();
});

test("報告済みなら内容だけを出す", async () => {
  mockGetOrder.mockResolvedValue({ ...base, status: "delivered", fit_report: { length_fit: "too_large", width_fit: "just" } });
  renderPage();
  expect(await screen.findByText("フィット報告ありがとうございました")).toBeInTheDocument();
  expect(screen.getByText("大きい")).toBeInTheDocument();
  expect(screen.queryByText("フィット報告をお願いします")).not.toBeInTheDocument();
});

test("状態がずれていたら（409）、説明を出して最新の取引を読み直す", async () => {
  mockGetOrder
    .mockResolvedValueOnce({ ...base, my_role: "seller" })
    .mockResolvedValueOnce({ ...base, my_role: "seller", status: "shipped" });
  mockShipOrder.mockRejectedValue(new ApiError(409, "INVALID_ORDER_STATUS", "順番が違います"));
  renderPage();
  await userEvent.click(await screen.findByRole("button", { name: "発送した" }));
  await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "はい" }));
  expect(await screen.findByText("取引の状態が変わっていました。最新の状態を表示しています")).toBeInTheDocument();
  expect(await screen.findByText("買い手の受け取りを待っています")).toBeInTheDocument();
  expect(mockGetOrder).toHaveBeenCalledTimes(2);
});

test("ログインしていなければ、戻り先を付けてログイン画面へ送る", async () => {
  mockAuth.currentUser = null;
  renderPage();
  expect(await screen.findByText("ログイン画面（from: /orders/900）")).toBeInTheDocument();
  expect(mockGetOrder).not.toHaveBeenCalled();
});

test("他人の取引（403）なら説明を出す", async () => {
  mockGetOrder.mockRejectedValue(new ApiError(403, "FORBIDDEN", "権限がありません"));
  renderPage();
  expect(await screen.findByText("この取引は見られません（自分の取引だけ見られます）")).toBeInTheDocument();
});

test("ない取引・数字でない ID なら「見つかりませんでした」", async () => {
  renderPage("/orders/abc");
  expect(await screen.findByText("この取引は見つかりませんでした")).toBeInTheDocument();
  expect(mockGetOrder).not.toHaveBeenCalled();
});

test("A-42 が 404 なら「見つかりませんでした」", async () => {
  mockGetOrder.mockRejectedValue(new ApiError(404, "NOT_FOUND", "見つかりません"));
  renderPage();
  await waitFor(() => expect(screen.getByText("この取引は見つかりませんでした")).toBeInTheDocument());
});
