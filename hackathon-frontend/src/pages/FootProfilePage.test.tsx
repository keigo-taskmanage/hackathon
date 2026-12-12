// FootProfilePage（S-09）のテスト。本物の API・Firebase は呼ばず、偽物の返事で確かめる
// 実行: npm test
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import FootProfilePage from "./FootProfilePage";
import { getBrandModels, getBrands } from "../api/masters";
import { recognizeSizeTag } from "../api/ai";
import { createModel, uploadImage } from "../api/listings";
import { ApiError } from "../api/client";
import {
  createReferenceShoe,
  deleteReferenceShoe,
  getFootProfile,
  getReferenceShoes,
  saveFootProfile,
} from "../api/users";

jest.mock("../api/masters");
jest.mock("../api/users");
jest.mock("../api/ai");
// IMAGE_TYPES などの定数は本物を使い、uploadImage・createModel だけ偽物にする
jest.mock("../api/listings", () => ({
  ...jest.requireActual("../api/listings"),
  uploadImage: jest.fn(),
  createModel: jest.fn(),
}));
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
const mockGetFootProfile = getFootProfile as jest.MockedFunction<typeof getFootProfile>;
const mockGetReferenceShoes = getReferenceShoes as jest.MockedFunction<typeof getReferenceShoes>;
const mockSaveFootProfile = saveFootProfile as jest.MockedFunction<typeof saveFootProfile>;
const mockCreateReferenceShoe = createReferenceShoe as jest.MockedFunction<typeof createReferenceShoe>;
const mockDeleteReferenceShoe = deleteReferenceShoe as jest.MockedFunction<typeof deleteReferenceShoe>;

const mockRecognize = recognizeSizeTag as jest.MockedFunction<typeof recognizeSizeTag>;
const mockUploadImage = uploadImage as jest.MockedFunction<typeof uploadImage>;
const mockCreateModel = createModel as jest.MockedFunction<typeof createModel>;

const TAG_URL = "https://storage.googleapis.com/bucket/listings/tag.jpg";
const EMPTY_TAG = {
  brand_id: null,
  brand_name: null,
  model_id: null,
  model_name: null,
  model_code: null,
  color: null,
  size_label: null,
};

function jpeg() {
  return new File(["x"], "tag.jpg", { type: "image/jpeg" });
}

const SAVED_SHOE = {
  reference_shoe_id: 5,
  brand_id: 2,
  brand_name: "adidas",
  model_id: 31,
  model_name: "Samba OG",
  size_label: "27.0",
};

function renderPage() {
  render(
    <MemoryRouter initialEntries={["/mypage/foot-profile"]}>
      <Routes>
        <Route path="/mypage/foot-profile" element={<FootProfilePage />} />
        <Route path="/mypage" element={<p>マイページ</p>} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  jest.resetAllMocks();
  mockAuth.currentUser = {};
  mockGetBrands.mockResolvedValue([
    { brand_id: 1, name: "モンベル" },
    { brand_id: 2, name: "adidas" },
    { brand_id: 3, name: "NIKE" },
    { brand_id: 4, name: "asics" },
    { brand_id: 5, name: "New Balance" },
  ]);
  mockGetBrandModels.mockImplementation(async (brandId) =>
    brandId === 2
      ? [
          { model_id: 31, name: "Samba OG", model_code: "B75806", purpose_ids: [7] },
          { model_id: 32, name: "Gazelle", model_code: "BB5476", purpose_ids: [7] },
        ]
      : [{ model_id: 40, name: "GEL-KAYANO 14", model_code: "1201A019", purpose_ids: [7] }]
  );
  mockGetFootProfile.mockResolvedValue({ foot_length: null, foot_width: null });
  mockGetReferenceShoes.mockResolvedValue([]);
  mockSaveFootProfile.mockResolvedValue({ foot_length: 26.5, foot_width: "normal" });
  mockCreateReferenceShoe.mockResolvedValue(SAVED_SHOE);
  mockDeleteReferenceShoe.mockResolvedValue(undefined);
  mockUploadImage.mockResolvedValue({ url: TAG_URL });
});

async function fillFootAndSize() {
  await userEvent.type(await screen.findByPlaceholderText("26.5"), "26.5");
  await userEvent.click(screen.getByLabelText("普通"));
  await userEvent.type(screen.getByPlaceholderText("27.0"), "27");
}

test("ブランドは4つに絞り、選ぶとそのブランドのモデルが出る", async () => {
  renderPage();
  const brand = await screen.findByLabelText("ブランド");
  const names = Array.from((brand as HTMLSelectElement).options).map((o) => o.textContent);
  expect(names).toEqual(["選んでください", "adidas", "NIKE", "asics", "New Balance"]);

  expect(screen.getByLabelText("モデル")).toBeDisabled();
  await userEvent.selectOptions(brand, "adidas");
  expect(mockGetBrandModels).toHaveBeenCalledWith(2);
  await waitFor(() => expect(screen.getByLabelText("モデル")).toBeEnabled());
  expect(screen.getByRole("option", { name: "Gazelle" })).toBeInTheDocument();
  expect(screen.getByRole("option", { name: "一覧にない" })).toBeInTheDocument();
});

test("モデルを選んで保存すると、A-06 に model_id を送る", async () => {
  renderPage();
  await fillFootAndSize();
  await userEvent.selectOptions(screen.getByLabelText("ブランド"), "adidas");
  await waitFor(() => expect(screen.getByLabelText("モデル")).toBeEnabled());
  await userEvent.selectOptions(screen.getByLabelText("モデル"), "Gazelle");
  await userEvent.click(screen.getByRole("button", { name: "保存する" }));

  expect(await screen.findByText("マイページ")).toBeInTheDocument();
  expect(mockCreateReferenceShoe).toHaveBeenCalledWith({ brand_id: 2, model_id: 32, size_label: "27.0" });
});

test("「一覧にない」なら model_id は null で送る", async () => {
  renderPage();
  await fillFootAndSize();
  await userEvent.selectOptions(screen.getByLabelText("ブランド"), "asics");
  await waitFor(() => expect(screen.getByLabelText("モデル")).toBeEnabled());
  await userEvent.selectOptions(screen.getByLabelText("モデル"), "一覧にない");
  await userEvent.click(screen.getByRole("button", { name: "保存する" }));

  expect(await screen.findByText("マイページ")).toBeInTheDocument();
  expect(mockCreateReferenceShoe).toHaveBeenCalledWith({ brand_id: 4, model_id: null, size_label: "27.0" });
});

test("モデルを選ばないと保存できない", async () => {
  renderPage();
  await fillFootAndSize();
  await userEvent.selectOptions(screen.getByLabelText("ブランド"), "adidas");
  await waitFor(() => expect(screen.getByLabelText("モデル")).toBeEnabled());
  // required を外して、画面のチェックまで届くようにする（ブラウザの入力チェックはテストでは動かない）
  screen.getByLabelText("モデル").removeAttribute("required");
  await userEvent.click(screen.getByRole("button", { name: "保存する" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("モデルを選んでください");
  expect(mockCreateReferenceShoe).not.toHaveBeenCalled();
});

test("登録済みの靴はモデルまで入った状態で出し、変えなければ A-06 を呼ばない", async () => {
  mockGetFootProfile.mockResolvedValue({ foot_length: 26.5, foot_width: "normal" });
  mockGetReferenceShoes.mockResolvedValue([SAVED_SHOE]);
  renderPage();

  await waitFor(() => expect(screen.getByLabelText("モデル")).toHaveValue("31"));
  expect(screen.getByLabelText("ブランド")).toHaveValue("2");
  await userEvent.click(screen.getByRole("button", { name: "保存する" }));

  expect(await screen.findByText("マイページ")).toBeInTheDocument();
  expect(mockCreateReferenceShoe).not.toHaveBeenCalled();
  expect(mockDeleteReferenceShoe).not.toHaveBeenCalled();
});

test("タグの写真から、ブランド・モデル・サイズを最初に入れる（直してから保存できる）", async () => {
  mockRecognize.mockResolvedValue({
    ...EMPTY_TAG,
    brand_id: 2,
    brand_name: "adidas",
    model_id: 31,
    model_name: "Samba OG",
    size_label: "26.5",
  });
  renderPage();
  await userEvent.upload(await screen.findByLabelText(/サイズタグの写真/), jpeg());

  expect(await screen.findByText(/タグから読み取りました/)).toBeInTheDocument();
  expect(mockRecognize).toHaveBeenCalledWith({ image_url: TAG_URL });
  expect(screen.getByLabelText("ブランド")).toHaveValue("2");
  await waitFor(() => expect(screen.getByLabelText("モデル")).toHaveValue("31"));
  expect(screen.getByPlaceholderText("27.0")).toHaveValue(26.5);

  // 会員が直す
  await userEvent.selectOptions(screen.getByLabelText("モデル"), "Gazelle");
  await userEvent.type(screen.getByPlaceholderText("26.5"), "26.5");
  await userEvent.click(screen.getByLabelText("普通"));
  await userEvent.click(screen.getByRole("button", { name: "保存する" }));
  expect(await screen.findByText("マイページ")).toBeInTheDocument();
  expect(mockCreateReferenceShoe).toHaveBeenCalledWith({ brand_id: 2, model_id: 32, size_label: "26.5" });
});

test("AI が使えない（503）ときは、手で選ぶよう伝える", async () => {
  mockRecognize.mockRejectedValue(new ApiError(503, "AI_UNAVAILABLE", "AI が使えません"));
  renderPage();
  await userEvent.upload(await screen.findByLabelText(/サイズタグの写真/), jpeg());

  expect(await screen.findByText(/読み取れませんでした。手で選んでください/)).toBeInTheDocument();
  expect(screen.getByLabelText("ブランド")).toHaveValue("");
  expect(screen.getByRole("button", { name: "保存する" })).toBeEnabled();
});

test("読んだモデルが一覧にないとき、新しいモデルとして登録して選べる", async () => {
  mockRecognize.mockResolvedValue({
    ...EMPTY_TAG,
    brand_id: 2,
    brand_name: "adidas",
    model_name: "Taekwondo",
    model_code: "JQ4774",
  });
  mockCreateModel.mockResolvedValue({
    model_id: 60,
    brand_id: 2,
    name: "Taekwondo",
    model_code: "JQ4774",
    is_verified: false,
  });
  renderPage();
  await userEvent.upload(await screen.findByLabelText(/サイズタグの写真/), jpeg());

  expect(await screen.findByText(/「Taekwondo」はモデルの一覧にありません/)).toBeInTheDocument();
  await waitFor(() => expect(screen.getByLabelText("モデル")).toBeEnabled());
  await userEvent.click(screen.getByRole("button", { name: "新しいモデルとして登録する" }));

  expect(mockCreateModel).toHaveBeenCalledWith({ brand_id: 2, name: "Taekwondo", model_code: "JQ4774" });
  expect(await screen.findByText(/新しいモデルとして登録しました/)).toBeInTheDocument();
  expect(screen.getByLabelText("モデル")).toHaveValue("60");
});

test("4つ以外のブランドが読めたときは入れない", async () => {
  mockRecognize.mockResolvedValue({ ...EMPTY_TAG, brand_id: 1, brand_name: "モンベル" });
  renderPage();
  await userEvent.upload(await screen.findByLabelText(/サイズタグの写真/), jpeg());

  expect(await screen.findByText(/ブランド「モンベル」は選べません/)).toBeInTheDocument();
  expect(screen.getByLabelText("ブランド")).toHaveValue("");
});
