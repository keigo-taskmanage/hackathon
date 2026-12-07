// Header のテスト。本物の Firebase は使わず、「ログイン中の人」を偽物で決めて確かめる
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { onAuthStateChanged, signOut } from "firebase/auth";
import Header from "./Header";

// auth を「準備できている」ことにする（中身は使わない）
jest.mock("../api/firebase", () => ({ auth: {} }));
jest.mock("firebase/auth", () => ({
  onAuthStateChanged: jest.fn(),
  signOut: jest.fn(),
}));

const mockOnAuthStateChanged = onAuthStateChanged as jest.Mock;
const mockSignOut = signOut as jest.Mock;

// Firebase が「この人がログイン中です」と知らせてきたことにする
function loginAs(user: { email: string } | null) {
  mockOnAuthStateChanged.mockImplementation((_auth, callback) => {
    callback(user);
    return () => {};
  });
}

function renderHeader() {
  render(
    <MemoryRouter>
      <Header />
    </MemoryRouter>
  );
}

afterEach(() => {
  jest.clearAllMocks();
});

test("ログインしていないときは「ログイン」を出す", () => {
  loginAs(null);
  renderHeader();

  expect(screen.getByRole("link", { name: "ログイン" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "ログアウト" })).not.toBeInTheDocument();
});

test("ログイン中は、メールアドレスと「ログアウト」を出す", () => {
  loginAs({ email: "user@example.com" });
  renderHeader();

  expect(screen.getByText("user@example.com でログイン中")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "ログアウト" })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "ログイン" })).not.toBeInTheDocument();
});

test("「ログアウト」を押すと Firebase のログアウトを呼ぶ", async () => {
  loginAs({ email: "user@example.com" });
  mockSignOut.mockResolvedValue(undefined);
  renderHeader();

  userEvent.click(screen.getByRole("button", { name: "ログアウト" }));

  await waitFor(() => expect(mockSignOut).toHaveBeenCalledTimes(1));
});
