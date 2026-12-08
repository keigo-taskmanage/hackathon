// SignupPage のテスト。本物の Firebase と API は呼ばず、偽物に差し替えて確かめる
// 実行: npm test
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { createUserWithEmailAndPassword } from "firebase/auth";
import { FirebaseError } from "firebase/app";
import SignupPage from "./SignupPage";
import { createUser } from "../api/users";
import { getFromPath } from "./LoginPage";

// 進んだ先の画面の代わり。受け取った戻り先（state.from）を表示する
function FromProbe({ label }: { label: string }) {
  const location = useLocation();
  return <p>{`${label}（from: ${getFromPath(location.state)}）`}</p>;
}

jest.mock("firebase/auth");
jest.mock("../api/users");
// currentUser をテストごとに変えられる偽物の auth
const mockAuth: { currentUser: object | null; authStateReady: () => Promise<void> } = {
  currentUser: null,
  authStateReady: () => Promise.resolve(),
};
jest.mock("../api/firebase", () => ({
  get auth() {
    return mockAuth;
  },
}));

const mockCreateAccount = createUserWithEmailAndPassword as jest.MockedFunction<
  typeof createUserWithEmailAndPassword
>;
const mockCreateUser = createUser as jest.MockedFunction<typeof createUser>;

function renderSignup() {
  render(
    <MemoryRouter initialEntries={[{ pathname: "/signup", state: { from: "/listings/3" } }]}>
      <Routes>
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/mypage/foot-profile" element={<FromProbe label="足の情報の画面" />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  jest.resetAllMocks();
  mockAuth.currentUser = null;
});

test("Firebase のアカウントを作り、A-01 にニックネームを送って、戻り先を持ったまま S-09 へ進む", async () => {
  mockCreateAccount.mockResolvedValue({} as never);
  mockCreateUser.mockResolvedValue({ user_id: 1, email: "a@example.com", nickname: "けいご" });
  renderSignup();

  userEvent.type(await screen.findByLabelText("メールアドレス"), "a@example.com");
  userEvent.type(screen.getByLabelText("パスワード（6文字以上）"), "secret123");
  userEvent.type(screen.getByLabelText(/ニックネーム/), "  けいご ");
  userEvent.click(screen.getByRole("button", { name: "登録する" }));

  expect(await screen.findByText("足の情報の画面（from: /listings/3）")).toBeInTheDocument();
  expect(mockCreateAccount).toHaveBeenCalledWith(mockAuth, "a@example.com", "secret123");
  // 前後の空白は取ってから送る
  expect(mockCreateUser).toHaveBeenCalledWith({ nickname: "けいご" });
});

test("Firebase にログイン済み（A-01 がまだ）の人には、ニックネームだけを聞く", async () => {
  mockAuth.currentUser = {};
  mockCreateUser.mockResolvedValue({ user_id: 1, email: "a@example.com", nickname: "けいご" });
  renderSignup();

  userEvent.type(await screen.findByLabelText(/ニックネーム/), "けいご");
  expect(screen.queryByLabelText("メールアドレス")).not.toBeInTheDocument();
  userEvent.click(screen.getByRole("button", { name: "登録する" }));

  expect(await screen.findByText("足の情報の画面（from: /listings/3）")).toBeInTheDocument();
  expect(mockCreateAccount).not.toHaveBeenCalled();
});

test("登録済みのメールアドレスなら、日本語で知らせる", async () => {
  mockCreateAccount.mockRejectedValue(new FirebaseError("auth/email-already-in-use", "x"));
  renderSignup();

  userEvent.type(await screen.findByLabelText("メールアドレス"), "a@example.com");
  userEvent.type(screen.getByLabelText("パスワード（6文字以上）"), "secret123");
  userEvent.type(screen.getByLabelText(/ニックネーム/), "けいご");
  userEvent.click(screen.getByRole("button", { name: "登録する" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("もう登録されています");
  expect(mockCreateUser).not.toHaveBeenCalled();
});
