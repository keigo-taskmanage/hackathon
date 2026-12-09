// SellDonePage（S-14）のテスト。Firebase は偽物に差し替えて、ログイン中・未ログインを作る
// 実行: npm test
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import SellDonePage from "./SellDonePage";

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

// /login に移ったとき、渡された state.from を画面に出して確かめる
function LoginStub() {
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  return <p>ログイン画面 from={from}</p>;
}

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/sell/done/:listingId" element={<SellDonePage />} />
        <Route path="/login" element={<LoginStub />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  mockAuth.currentUser = { uid: "u1" };
});

test("ログイン中なら、完了の文と2つのリンクを出す", async () => {
  renderAt("/sell/done/500");
  expect(await screen.findByRole("heading", { name: "出品が完了しました" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "出品詳細を見る" })).toHaveAttribute("href", "/listings/500");
  expect(screen.getByRole("link", { name: "続けて出品する" })).toHaveAttribute("href", "/sell");
});

test("ID が数字でなければ、出品詳細へのリンクは出さない", async () => {
  renderAt("/sell/done/abc");
  expect(await screen.findByRole("heading", { name: "出品が完了しました" })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "出品詳細を見る" })).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "続けて出品する" })).toBeInTheDocument();
});

test("未ログインなら、元の URL を from に入れてログインへ送る", async () => {
  mockAuth.currentUser = null;
  renderAt("/sell/done/500");
  expect(await screen.findByText("ログイン画面 from=/sell/done/500")).toBeInTheDocument();
});
