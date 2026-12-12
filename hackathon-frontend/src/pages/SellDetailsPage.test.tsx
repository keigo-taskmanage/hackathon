// SellDetailsPage（S-13）のテスト。本物の API は呼ばず、各関数を「決まった返事を返す偽物」に差し替えて確かめる
// 実行: npm test
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import SellDetailsPage from "./SellDetailsPage";
import { ApiError } from "../api/client";
import { getConditionRanks, getPurposes } from "../api/masters";
import { getModel, ModelDetailResponse } from "../api/search";
import { createListing, predictPrice, uploadImage } from "../api/listings";
import { predictCondition } from "../api/ai";

jest.mock("../api/masters");
jest.mock("../api/ai");
jest.mock("../api/search");
// IMAGE_TYPES などの定数は本物を使い、関数だけ偽物にする
jest.mock("../api/listings", () => ({
  ...jest.requireActual("../api/listings"),
  uploadImage: jest.fn(),
  predictPrice: jest.fn(),
  createListing: jest.fn(),
}));
// ログイン済みの人として開く
jest.mock("../api/firebase", () => ({
  auth: { authStateReady: () => Promise.resolve(), currentUser: { uid: "u1" } },
}));

const mockGetConditionRanks = getConditionRanks as jest.MockedFunction<typeof getConditionRanks>;
const mockGetPurposes = getPurposes as jest.MockedFunction<typeof getPurposes>;
const mockGetModel = getModel as jest.MockedFunction<typeof getModel>;
const mockPredictPrice = predictPrice as jest.MockedFunction<typeof predictPrice>;
const mockUploadImage = uploadImage as jest.MockedFunction<typeof uploadImage>;
const mockCreateListing = createListing as jest.MockedFunction<typeof createListing>;
const mockPredictCondition = predictCondition as jest.MockedFunction<typeof predictCondition>;

const TAG_URL = "https://example.com/tag.jpg";

const model: ModelDetailResponse = {
  model_id: 10,
  brand_name: "ブランドA",
  model_name: "登山靴モデルA",
  model_code: "ABC-123",
  is_wide: false,
  purpose_names: ["登山", "キャンプ"],
  image_url: null,
  my_fit_size: null,
  size_chart: [
    { size_label: "26.0", size_cm: 26.0, foot_length_min: 25.5, foot_length_max: 25.9 },
    { size_label: "26.5", size_cm: 26.5, foot_length_min: 26.0, foot_length_max: 26.4 },
  ],
  listings: [],
};

beforeAll(() => {
  // jsdom には写真を画面に出すための URL を作る関数がないので、偽物を入れる
  URL.createObjectURL = jest.fn(() => "blob:preview");
  URL.revokeObjectURL = jest.fn();
});

beforeEach(() => {
  jest.resetAllMocks();
  mockGetConditionRanks.mockResolvedValue([
    { condition_rank: "A", description: "未決" },
    { condition_rank: "B", description: "未決" },
    { condition_rank: "C", description: "未決" },
    { condition_rank: "D", description: "未決" },
  ]);
  mockGetPurposes.mockResolvedValue([
    { purpose_id: 2, name: "登山" },
    { purpose_id: 6, name: "キャンプ" },
  ]);
  mockGetModel.mockResolvedValue(model);
  mockPredictPrice.mockResolvedValue({ predicted_price: 9500 });
  let n = 0;
  mockUploadImage.mockImplementation(async () => {
    n += 1;
    return { url: `https://example.com/${n}.jpg` };
  });
  mockCreateListing.mockResolvedValue({ listing_id: 500 });
});

// state を付けて /sell/details を開く。進んだ先は見出しだけ出す
function renderPage(state: unknown) {
  render(
    <MemoryRouter initialEntries={[{ pathname: "/sell/details", state }]}>
      <Routes>
        <Route path="/sell/details" element={<SellDetailsPage />} />
        <Route path="/sell" element={<h1>S-12 モデル選び</h1>} />
        <Route path="/sell/done/:listingId" element={<h1>S-14 出品完了</h1>} />
      </Routes>
    </MemoryRouter>
  );
}

function makeFiles(count: number, type = "image/jpeg") {
  return Array.from({ length: count }, (_, i) => new File(["x"], `p${i}.jpg`, { type }));
}

async function uploadPhotos(count: number) {
  userEvent.upload(screen.getByLabelText("写真を選ぶ"), makeFiles(count));
  await waitFor(() => expect(screen.queryByText("アップロード中…")).not.toBeInTheDocument());
}

test("state なしで開いたら S-12（/sell）へ戻す", async () => {
  renderPage(null);
  expect(await screen.findByRole("heading", { name: "S-12 モデル選び" })).toBeInTheDocument();
});

test("モデルあり: サイズを選ぶと cm を出し、予測価格を価格に入れ、出品できたら S-14 へ進む", async () => {
  renderPage({ model_id: 10, other_brand_name: null, other_model_name: null, size_tag_image_url: TAG_URL });

  expect(await screen.findByText("登山靴モデルA")).toBeInTheDocument();
  expect(mockGetModel).toHaveBeenCalledWith(10);
  expect(screen.getByText("用途: 登山・キャンプ")).toBeInTheDocument();
  expect(screen.getByRole("img", { name: "サイズタグの写真" })).toHaveAttribute("src", TAG_URL);

  userEvent.selectOptions(screen.getByLabelText("表記サイズ"), "26.5");
  expect(screen.getByText("このサイズは 26.5 cm です")).toBeInTheDocument();

  userEvent.click(screen.getByLabelText("B"));
  expect(await screen.findByText("9,500 円")).toBeInTheDocument();
  expect(mockPredictPrice).toHaveBeenLastCalledWith({
    model_id: 10,
    size_label: "26.5",
    condition_rank: "B",
    item_name: null,
    color: null,
  });
  expect(screen.getByLabelText("価格（円）")).toHaveValue(9500);

  await uploadPhotos(3);
  expect(mockUploadImage).toHaveBeenCalledTimes(3);
  expect(screen.getByText(/今 3 枚/)).toBeInTheDocument();

  userEvent.type(screen.getByLabelText("購入年度（西暦）"), "2023");
  userEvent.clear(screen.getByLabelText("価格（円）"));
  userEvent.type(screen.getByLabelText("価格（円）"), "9000");
  userEvent.type(screen.getByLabelText("説明文（任意）"), "2シーズン使用しました");
  userEvent.click(screen.getByRole("button", { name: "出品する" }));

  expect(await screen.findByRole("heading", { name: "S-14 出品完了" })).toBeInTheDocument();
  expect(mockCreateListing).toHaveBeenCalledWith({
    model_id: 10,
    other_brand_name: null,
    other_model_name: null,
    other_purpose_id: null,
    size_label: "26.5",
    condition_rank: "B",
    price: 9000,
    predicted_price: 9500,
    purchase_year: 2023,
    description: "2シーズン使用しました",
    item_name: null,
    color: null,
    image_urls: ["https://example.com/1.jpg", "https://example.com/2.jpg", "https://example.com/3.jpg"],
    size_tag_image_url: TAG_URL,
  });
});

test("その他: サイズは自由入力、用途を1つ選び、model_id を null で送る", async () => {
  renderPage({ model_id: null, other_brand_name: "ブランドZ", other_model_name: "古い登山靴", size_tag_image_url: TAG_URL });

  expect(await screen.findByText("古い登山靴")).toBeInTheDocument();
  expect(mockGetModel).not.toHaveBeenCalled();

  userEvent.type(screen.getByLabelText("表記サイズ"), "27.0");
  userEvent.click(screen.getByLabelText("C"));
  // 打ち終わってから少し待って A-33 を呼ぶ
  expect(await screen.findByText("9,500 円")).toBeInTheDocument();
  expect(mockPredictPrice).toHaveBeenCalledTimes(1);
  expect(mockPredictPrice).toHaveBeenCalledWith({
    model_id: null,
    size_label: "27.0",
    condition_rank: "C",
    item_name: null,
    color: null,
  });

  await uploadPhotos(3);
  userEvent.type(screen.getByLabelText("購入年度（西暦）"), "2020");
  userEvent.selectOptions(screen.getByLabelText("用途"), "2");
  userEvent.click(screen.getByRole("button", { name: "出品する" }));

  expect(await screen.findByRole("heading", { name: "S-14 出品完了" })).toBeInTheDocument();
  expect(mockCreateListing).toHaveBeenCalledWith(
    expect.objectContaining({
      model_id: null,
      other_brand_name: "ブランドZ",
      other_model_name: "古い登山靴",
      other_purpose_id: 2,
      size_label: "27.0",
      price: 9500,
      description: null,
    })
  );
});

test("写真が2枚なら出品せず、枚数を伝える", async () => {
  renderPage({ model_id: 10, other_brand_name: null, other_model_name: null, size_tag_image_url: TAG_URL });
  await screen.findByText("登山靴モデルA");

  userEvent.selectOptions(screen.getByLabelText("表記サイズ"), "26.0");
  userEvent.click(screen.getByLabelText("A"));
  await screen.findByText("9,500 円");
  await uploadPhotos(2);
  userEvent.type(screen.getByLabelText("購入年度（西暦）"), "2023");
  userEvent.click(screen.getByRole("button", { name: "出品する" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("写真はサイズタグとは別に 3〜9 枚入れてください");
  expect(mockCreateListing).not.toHaveBeenCalled();
});

test("JPEG・PNG でない写真はアップロードせず、その写真にエラーを出す", async () => {
  renderPage({ model_id: 10, other_brand_name: null, other_model_name: null, size_tag_image_url: TAG_URL });
  await screen.findByText("登山靴モデルA");

  // accept に合わないファイルも選べるようにして試す
  userEvent.upload(screen.getByLabelText("写真を選ぶ"), makeFiles(1, "image/gif"), undefined, { applyAccept: false });
  expect(await screen.findByText("JPEG か PNG の写真だけ送れます")).toBeInTheDocument();
  expect(mockUploadImage).not.toHaveBeenCalled();
});

test("出品に失敗したら、API のメッセージを出してこの画面に残る", async () => {
  mockCreateListing.mockRejectedValue(new ApiError(400, "VALIDATION_ERROR", "入力が正しくありません（body.price）"));
  renderPage({ model_id: 10, other_brand_name: null, other_model_name: null, size_tag_image_url: TAG_URL });
  await screen.findByText("登山靴モデルA");

  userEvent.selectOptions(screen.getByLabelText("表記サイズ"), "26.5");
  userEvent.click(screen.getByLabelText("B"));
  await screen.findByText("9,500 円");
  await uploadPhotos(3);
  userEvent.type(screen.getByLabelText("購入年度（西暦）"), "2023");
  userEvent.click(screen.getByRole("button", { name: "出品する" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("入力が正しくありません（body.price）");
  expect(screen.getByRole("button", { name: "出品する" })).toBeEnabled();
});

test("S-12 で読み取ったサイズ・色を最初に入れ、商品名・色を予測価格と出品に送る", async () => {
  renderPage({
    model_id: 10,
    other_brand_name: null,
    other_model_name: null,
    size_tag_image_url: TAG_URL,
    size_label: "26.5",
    color: "ホワイト/ブラック",
  });
  expect(await screen.findByText("登山靴モデルA")).toBeInTheDocument();
  expect(screen.getByLabelText("表記サイズ")).toHaveValue("26.5");
  expect(screen.getByLabelText("色（任意）")).toHaveValue("ホワイト/ブラック");

  userEvent.click(screen.getByLabelText("B"));
  await screen.findByText("9,500 円");
  expect(mockPredictPrice).toHaveBeenLastCalledWith({
    model_id: 10,
    size_label: "26.5",
    condition_rank: "B",
    item_name: null,
    color: "ホワイト/ブラック",
  });

  // 商品名を打つと、打ち終わってから予測価格を取り直す
  userEvent.type(screen.getByLabelText("商品名（任意）"), "  限定カラー ");
  await waitFor(() =>
    expect(mockPredictPrice).toHaveBeenLastCalledWith(expect.objectContaining({ item_name: "限定カラー" }))
  );

  await uploadPhotos(3);
  userEvent.type(screen.getByLabelText("購入年度（西暦）"), "2023");
  userEvent.click(screen.getByRole("button", { name: "出品する" }));
  expect(await screen.findByRole("heading", { name: "S-14 出品完了" })).toBeInTheDocument();
  expect(mockCreateListing).toHaveBeenCalledWith(
    expect.objectContaining({ item_name: "限定カラー", color: "ホワイト/ブラック", size_label: "26.5" })
  );
});

test("S-12 のサイズがサイズ表にないときは入れない", async () => {
  renderPage({
    model_id: 10,
    other_brand_name: null,
    other_model_name: null,
    size_tag_image_url: TAG_URL,
    size_label: "30.0",
    color: null,
  });
  expect(await screen.findByText("登山靴モデルA")).toBeInTheDocument();
  expect(screen.getByLabelText("表記サイズ")).toHaveValue("");
  expect(screen.getByLabelText("色（任意）")).toHaveValue("");
});

// ---- 6-8 履き口の写真と状態の判定（A-38） ----

const MODEL_STATE = { model_id: 10, other_brand_name: null, other_model_name: null, size_tag_image_url: TAG_URL };

async function uploadHeel(type = "image/jpeg") {
  userEvent.upload(screen.getByLabelText("履き口の写真を選ぶ"), new File(["x"], "heel.jpg", { type }));
}

test("履き口の写真: A-31 で上げて A-38 で判定し、状態を選んだ形にして理由を出す。写真の1枚に数える", async () => {
  mockPredictCondition.mockResolvedValue({ level: 2, condition_rank: "B", reason: "毛玉があるが、表地は破れていない" });
  renderPage(MODEL_STATE);
  await screen.findByText("登山靴モデルA");

  await uploadHeel();
  expect(await screen.findByText(/AI の判定: B（毛玉があるが、表地は破れていない）/)).toBeInTheDocument();
  expect(mockPredictCondition).toHaveBeenCalledWith({ image_url: "https://example.com/1.jpg" });
  expect(screen.getByLabelText("B")).toBeChecked();
  expect(screen.getByText(/今 1 枚/)).toBeInTheDocument();

  // 売り手は選び直せる
  userEvent.click(screen.getByLabelText("C"));
  expect(screen.getByLabelText("C")).toBeChecked();

  // 履き口の写真 + 2枚 = 3枚で出品できる。履き口の写真が image_urls の先頭
  await uploadPhotos(2);
  userEvent.selectOptions(screen.getByLabelText("表記サイズ"), "26.5");
  userEvent.type(screen.getByLabelText("購入年度（西暦）"), "2023");
  await screen.findByText("9,500 円");
  userEvent.click(screen.getByRole("button", { name: "出品する" }));
  expect(await screen.findByRole("heading", { name: "S-14 出品完了" })).toBeInTheDocument();
  expect(mockCreateListing).toHaveBeenCalledWith(
    expect.objectContaining({
      condition_rank: "C",
      image_urls: ["https://example.com/1.jpg", "https://example.com/2.jpg", "https://example.com/3.jpg"],
    })
  );
});

test("履き口の写真: 判定できない（null）ときは、状態を選んでもらう", async () => {
  mockPredictCondition.mockResolvedValue({ level: null, condition_rank: null, reason: "履き口が写っていません" });
  renderPage(MODEL_STATE);
  await screen.findByText("登山靴モデルA");

  await uploadHeel();
  expect(await screen.findByText("判定できませんでした。状態を選んでください")).toBeInTheDocument();
  expect(screen.getByLabelText("B")).not.toBeChecked();
});

test("履き口の写真: 503 AI_UNAVAILABLE のときも、状態を選んでもらう", async () => {
  mockPredictCondition.mockRejectedValue(new ApiError(503, "AI_UNAVAILABLE", "AI が使えません"));
  renderPage(MODEL_STATE);
  await screen.findByText("登山靴モデルA");

  await uploadHeel();
  expect(await screen.findByText("判定できませんでした。状態を選んでください")).toBeInTheDocument();
  ["A", "B", "C", "D"].forEach((r) => expect(screen.getByLabelText(r)).not.toBeChecked());
});

test("履き口の写真: JPEG・PNG でなければ、アップロードも判定もしない", async () => {
  renderPage(MODEL_STATE);
  await screen.findByText("登山靴モデルA");

  await uploadHeel("image/gif");
  expect(await screen.findByText("JPEG か PNG の写真だけ送れます")).toBeInTheDocument();
  expect(mockUploadImage).not.toHaveBeenCalled();
  expect(mockPredictCondition).not.toHaveBeenCalled();
});
