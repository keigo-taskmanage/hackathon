// SellModelPage（S-12）のテスト。本物の API・Firebase は呼ばず、偽物の返事で確かめる
// 実行: npm test
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import SellModelPage from "./SellModelPage";
import { ApiError } from "../api/client";
import { getBrandModels, getBrands } from "../api/masters";
import { createModel, uploadImage } from "../api/listings";
import { recognizeSizeTag } from "../api/ai";

jest.mock("../api/masters");
// IMAGE_TYPES などの定数は本物を使い、uploadImage だけ偽物にする
jest.mock("../api/listings", () => ({
  ...jest.requireActual("../api/listings"),
  uploadImage: jest.fn(),
  createModel: jest.fn(),
}));
jest.mock("../api/ai");
const mockAuth: { currentUser: object | null; authStateReady: () => Promise<void> } = {
  currentUser: {},
  authStateReady: () => Promise.resolve(),
};
jest.mock("../api/firebase", () => ({
  get auth() {
    return mockAuth;
  },
}));

const mockGetBrands = getBrands as jest.MockedFunction<typeof getBrands>;
const mockGetBrandModels = getBrandModels as jest.MockedFunction<typeof getBrandModels>;
const mockUploadImage = uploadImage as jest.MockedFunction<typeof uploadImage>;
const mockRecognize = recognizeSizeTag as jest.MockedFunction<typeof recognizeSizeTag>;
const mockCreateModel = createModel as jest.MockedFunction<typeof createModel>;

// A-32 で何も読めなかったときの返事
const NOTHING_READ = {
  brand_id: null,
  brand_name: null,
  model_id: null,
  model_name: null,
  model_code: null,
  color: null,
  size_label: null,
};

const TAG_URL = "https://storage.googleapis.com/bucket/listings/tag.jpg";

// 移った先の画面で、渡された state を JSON で出す
function StateProbe({ label }: { label: string }) {
  const location = useLocation();
  return <p data-testid="probe">{`${label} ${JSON.stringify(location.state)}`}</p>;
}

function renderPage() {
  render(
    <MemoryRouter initialEntries={["/sell"]}>
      <Routes>
        <Route path="/sell" element={<SellModelPage />} />
        <Route path="/sell/details" element={<StateProbe label="S-13" />} />
        <Route path="/login" element={<StateProbe label="ログイン" />} />
        <Route path="/signup" element={<StateProbe label="会員登録" />} />
      </Routes>
    </MemoryRouter>
  );
}

function jpeg(name = "tag.jpg", size = 1000) {
  const file = new File(["x"], name, { type: "image/jpeg" });
  Object.defineProperty(file, "size", { value: size });
  return file;
}

beforeEach(() => {
  jest.resetAllMocks();
  mockAuth.currentUser = {};
  mockGetBrands.mockResolvedValue([{ brand_id: 1, name: "ブランドA" }]);
  mockGetBrandModels.mockResolvedValue([
    { model_id: 10, name: "登山靴モデルA", model_code: "ABC-123", purpose_ids: [2] },
  ]);
  mockUploadImage.mockResolvedValue({ url: TAG_URL });
  mockRecognize.mockResolvedValue(NOTHING_READ);
});

test("未ログインなら state.from を付けてログインへ送る", async () => {
  mockAuth.currentUser = null;
  renderPage();
  expect(await screen.findByTestId("probe")).toHaveTextContent('ログイン {"from":"/sell"}');
});

test("写真を送り、ブランド → モデルを選んで、S-13 へ state で渡す", async () => {
  renderPage();
  await userEvent.upload(await screen.findByLabelText(/サイズタグの写真/), jpeg());
  expect(mockUploadImage).toHaveBeenCalledTimes(1);
  expect(await screen.findByAltText("サイズタグの写真")).toHaveAttribute("src", TAG_URL);

  await userEvent.selectOptions(screen.getByLabelText("ブランド"), "ブランドA");
  expect(mockGetBrandModels).toHaveBeenCalledWith(1);
  await userEvent.selectOptions(await screen.findByLabelText("モデル"), "登山靴モデルA（ABC-123）");
  await userEvent.click(screen.getByRole("button", { name: "次へ" }));

  expect(JSON.parse((await screen.findByTestId("probe")).textContent!.replace("S-13 ", ""))).toEqual({
    model_id: 10,
    other_brand_name: null,
    other_model_name: null,
    size_tag_image_url: TAG_URL,
    size_label: null,
    color: null,
  });
});

test("ブランドが「その他」なら、ブランド名・モデル名を手で入れて渡す", async () => {
  renderPage();
  await userEvent.upload(await screen.findByLabelText(/サイズタグの写真/), jpeg());
  await screen.findByAltText("サイズタグの写真");
  await userEvent.selectOptions(screen.getByLabelText("ブランド"), "一覧にない（その他）");
  expect(screen.queryByLabelText("モデル")).not.toBeInTheDocument();
  await userEvent.type(screen.getByLabelText("ブランド名"), "ブランドZ");
  await userEvent.type(screen.getByLabelText("モデル名"), "古い登山靴");
  await userEvent.click(screen.getByRole("button", { name: "次へ" }));

  expect(await screen.findByTestId("probe")).toHaveTextContent(
    `S-13 {"model_id":null,"other_brand_name":"ブランドZ","other_model_name":"古い登山靴","size_tag_image_url":"${TAG_URL}","size_label":null,"color":null}`
  );
});

test("モデルが「その他」なら、選んだブランドの名前と、入れたモデル名を渡す", async () => {
  renderPage();
  await userEvent.upload(await screen.findByLabelText(/サイズタグの写真/), jpeg());
  await screen.findByAltText("サイズタグの写真");
  await userEvent.selectOptions(screen.getByLabelText("ブランド"), "ブランドA");
  await userEvent.selectOptions(await screen.findByLabelText("モデル"), "一覧にない（その他）");
  expect(screen.queryByLabelText("ブランド名")).not.toBeInTheDocument();
  await userEvent.type(screen.getByLabelText("モデル名"), "新しいモデル");
  await userEvent.click(screen.getByRole("button", { name: "次へ" }));

  expect(await screen.findByTestId("probe")).toHaveTextContent(
    `S-13 {"model_id":null,"other_brand_name":"ブランドA","other_model_name":"新しいモデル","size_tag_image_url":"${TAG_URL}","size_label":null,"color":null}`
  );
});

test("写真がないと次へ進めない", async () => {
  renderPage();
  await userEvent.selectOptions(await screen.findByLabelText("ブランド"), "ブランドA");
  await userEvent.selectOptions(await screen.findByLabelText("モデル"), "登山靴モデルA（ABC-123）");
  await userEvent.click(screen.getByRole("button", { name: "次へ" }));
  expect(screen.getByRole("alert")).toHaveTextContent("サイズタグの写真を選んでください");
  expect(screen.queryByTestId("probe")).not.toBeInTheDocument();
});

test("10MB を超える写真は送らない", async () => {
  renderPage();
  await userEvent.upload(await screen.findByLabelText(/サイズタグの写真/), jpeg("big.jpg", 11 * 1024 * 1024));
  expect(screen.getByRole("alert")).toHaveTextContent("10MB まで");
  expect(mockUploadImage).not.toHaveBeenCalled();
});

test("アップロードに失敗したら、エラーを出す", async () => {
  mockUploadImage.mockRejectedValue(new ApiError(400, "VALIDATION_ERROR", "入力が正しくありません（file）"));
  renderPage();
  await userEvent.upload(await screen.findByLabelText(/サイズタグの写真/), jpeg());
  expect(await screen.findByRole("alert")).toHaveTextContent("入力が正しくありません（file）");
  expect(screen.queryByAltText("サイズタグの写真")).not.toBeInTheDocument();
});

test("会員登録がまだ（USER_NOT_REGISTERED）なら、会員登録へ送る", async () => {
  mockUploadImage.mockRejectedValue(new ApiError(403, "USER_NOT_REGISTERED", "会員登録がまだです"));
  renderPage();
  await userEvent.upload(await screen.findByLabelText(/サイズタグの写真/), jpeg());
  await waitFor(() =>
    expect(screen.getByTestId("probe")).toHaveTextContent('会員登録 {"from":"/sell"}')
  );
});

test("タグからモデルを読み取れたら、選んだ形にして、サイズ・色も S-13 へ渡す", async () => {
  mockRecognize.mockResolvedValue({
    ...NOTHING_READ,
    brand_id: 1,
    brand_name: "ブランドA",
    model_id: 10,
    model_name: "登山靴モデルA",
    model_code: "ABC-123",
    color: "ブラウン",
    size_label: "26.5",
  });
  renderPage();
  await userEvent.upload(await screen.findByLabelText(/サイズタグの写真/), jpeg());
  await waitFor(() => expect(mockRecognize).toHaveBeenCalledWith({ image_url: TAG_URL }));
  expect(await screen.findByText(/タグから読み取りました/)).toBeInTheDocument();
  expect(screen.getByLabelText("ブランド")).toHaveValue("1");
  await waitFor(() => expect(screen.getByLabelText("モデル")).toHaveValue("10"));
  await userEvent.click(screen.getByRole("button", { name: "次へ" }));

  expect(JSON.parse((await screen.findByTestId("probe")).textContent!.replace("S-13 ", ""))).toEqual({
    model_id: 10,
    other_brand_name: null,
    other_model_name: null,
    size_tag_image_url: TAG_URL,
    size_label: "26.5",
    color: "ブラウン",
  });
});

test("モデルが一覧にないときは「新しいモデルとして登録する」で A-37 を呼び、そのモデルを選ぶ", async () => {
  mockRecognize.mockResolvedValue({
    ...NOTHING_READ,
    brand_id: 1,
    brand_name: "ブランドA",
    model_name: "新モデルX",
    model_code: "X-1",
    size_label: "27.0",
  });
  mockCreateModel.mockResolvedValue({
    model_id: 60,
    brand_id: 1,
    name: "新モデルX",
    model_code: "X-1",
    is_verified: false,
  });
  renderPage();
  await userEvent.upload(await screen.findByLabelText(/サイズタグの写真/), jpeg());
  await userEvent.click(await screen.findByRole("button", { name: "新しいモデルとして登録する" }));
  expect(mockCreateModel).toHaveBeenCalledWith({ brand_id: 1, name: "新モデルX", model_code: "X-1" });
  // A-12 の一覧にまだなくても、足したモデルを選んだ形にする
  await waitFor(() => expect(screen.getByLabelText("モデル")).toHaveValue("60"));
  await userEvent.click(screen.getByRole("button", { name: "次へ" }));

  expect(JSON.parse((await screen.findByTestId("probe")).textContent!.replace("S-13 ", ""))).toEqual({
    model_id: 60,
    other_brand_name: null,
    other_model_name: null,
    size_tag_image_url: TAG_URL,
    size_label: "27.0",
    color: null,
  });
});

test("ブランドも一覧にないときは「その他」にして、読んだ名前を入れておく", async () => {
  mockRecognize.mockResolvedValue({ ...NOTHING_READ, brand_name: "ブランドZ", model_name: "Z-1" });
  renderPage();
  await userEvent.upload(await screen.findByLabelText(/サイズタグの写真/), jpeg());
  expect(await screen.findByLabelText("ブランド名")).toHaveValue("ブランドZ");
  expect(screen.getByLabelText("モデル名")).toHaveValue("Z-1");
  expect(screen.getByLabelText("ブランド")).toHaveValue("other");
});

test("AI が使えない（503）ときは「手で選んでください」と出し、手で選んで進める", async () => {
  mockRecognize.mockRejectedValue(new ApiError(503, "AI_UNAVAILABLE", "AI が使えません"));
  renderPage();
  await userEvent.upload(await screen.findByLabelText(/サイズタグの写真/), jpeg());
  expect(await screen.findByText("読み取れませんでした。手で選んでください")).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();

  await userEvent.selectOptions(screen.getByLabelText("ブランド"), "ブランドA");
  await userEvent.selectOptions(await screen.findByLabelText("モデル"), "登山靴モデルA（ABC-123）");
  await userEvent.click(screen.getByRole("button", { name: "次へ" }));
  expect(await screen.findByTestId("probe")).toHaveTextContent('"model_id":10');
});
