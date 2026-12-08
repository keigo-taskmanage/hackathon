// HomePage のテスト。本物の API は呼ばず、getPurposes を「決まった返事を返す偽物」に差し替えて確かめる
// 実行: npm test
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import HomePage from "./HomePage";
import { ApiError } from "../api/client";
import { getPurposes } from "../api/masters";

// masters.ts の関数を、すべて中身のない偽物にする（返す値はテストごとに決める）
jest.mock("../api/masters");
const mockGetPurposes = getPurposes as jest.MockedFunction<typeof getPurposes>;

// Link を使う画面は Router の中でないと動かないので、MemoryRouter で包む
function renderHome() {
  render(
    <MemoryRouter>
      <HomePage />
    </MemoryRouter>
  );
}

test("用途の一覧を表示し、それぞれ用途で検索する URL へのリンクになる", async () => {
  mockGetPurposes.mockResolvedValue([
    { purpose_id: 2, name: "登山" },
    { purpose_id: 3, name: "ゴルフ" },
  ]);
  renderHome();

  // 返事が来るまでは読み込み中
  expect(screen.getByText("読み込み中…")).toBeInTheDocument();

  // findBy… は、表示されるまで少し待ってくれる（API の返事は後から来るため）
  const link = await screen.findByRole("link", { name: "登山" });
  expect(link).toHaveAttribute("href", "/search?purpose_id=2");
  expect(screen.getByRole("link", { name: "ゴルフ" })).toHaveAttribute(
    "href",
    "/search?purpose_id=3"
  );
});

test("用途が0件なら、そう表示する", async () => {
  mockGetPurposes.mockResolvedValue([]);
  renderHome();

  expect(await screen.findByText("用途がありません")).toBeInTheDocument();
});

test("「出品する」は S-12（/sell）へのリンクになる", async () => {
  mockGetPurposes.mockResolvedValue([]);
  renderHome();

  expect(screen.getByRole("link", { name: "出品する" })).toHaveAttribute("href", "/sell");
  // 用途の読み込みが終わるまで待つ（待たないと、テストの後に画面が変わって警告が出る）
  expect(await screen.findByText("用途がありません")).toBeInTheDocument();
});

test("失敗したら、ApiError の message を表示する", async () => {
  mockGetPurposes.mockRejectedValue(
    new ApiError(0, "NETWORK_ERROR", "API に接続できません")
  );
  renderHome();

  expect(
    await screen.findByText("用途を読み込めませんでした（API に接続できません）")
  ).toBeInTheDocument();
});
