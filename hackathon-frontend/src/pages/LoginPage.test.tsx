// LoginPage のテスト。本物の Firebase と API は呼ばず、偽物に差し替えて確かめる
// 実行: npm test
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { signInWithEmailAndPassword } from "firebase/auth";
import { FirebaseError } from "firebase/app";
import LoginPage from "./LoginPage";
import { ApiError } from "../api/client";
import { getMe } from "../api/users";

jest.mock("firebase/auth");
jest.mock("../api/users");
// auth は「何かが入っている」ことだけ分かればよい
jest.mock("../api/firebase", () => ({ auth: {} }));

const mockSignIn = signInWithEmailAndPassword as jest.MockedFunction<typeof signInWithEmailAndPassword>;
const mockGetMe = getMe as jest.MockedFunction<typeof getMe>;

// /listings/3 から「ログインして」と送られてきた状態で開く
function renderLogin() {
  render(
    <MemoryRouter initialEntries={[{ pathname: "/login", state: { from: "/listings/3" } }]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/listings/3" element={<p>出品詳細の画面</p>} />
        <Route path="/signup" element={<p>会員登録の画面</p>} />
      </Routes>
    </MemoryRouter>
  );
}

function fillAndSubmit() {
  userEvent.type(screen.getByLabelText("メールアドレス"), "a@example.com");
  userEvent.type(screen.getByLabelText("パスワード"), "secret123");
  userEvent.click(screen.getByRole("button", { name: "ログイン" }));
}

beforeEach(() => {
  jest.resetAllMocks();
});

test("ログインできたら、ログイン前に見ていた画面へ戻る", async () => {
  mockSignIn.mockResolvedValue({} as never);
  mockGetMe.mockResolvedValue({ user_id: 1, email: "a@example.com", nickname: "けいご" });
  renderLogin();
  fillAndSubmit();

  expect(await screen.findByText("出品詳細の画面")).toBeInTheDocument();
  expect(mockSignIn).toHaveBeenCalledWith({}, "a@example.com", "secret123");
});

test("パスワードが違うと、日本語で知らせる", async () => {
  mockSignIn.mockRejectedValue(new FirebaseError("auth/invalid-credential", "x"));
  renderLogin();
  fillAndSubmit();

  expect(await screen.findByRole("alert")).toHaveTextContent("メールアドレスかパスワードが違います");
  expect(mockGetMe).not.toHaveBeenCalled();
});

test("A-01 がまだの人（USER_NOT_REGISTERED）は、会員登録へ送る", async () => {
  mockSignIn.mockResolvedValue({} as never);
  mockGetMe.mockRejectedValue(new ApiError(403, "USER_NOT_REGISTERED", "会員登録がまだです"));
  renderLogin();
  fillAndSubmit();

  expect(await screen.findByText("会員登録の画面")).toBeInTheDocument();
});
