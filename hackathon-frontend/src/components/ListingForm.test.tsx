// ListingForm（S-13・S-15 の入力欄）のテスト。S-15 のように、最初の値とボタンの文字を外から渡して確かめる
// S-13 として使ったときの流れは pages/SellDetailsPage.test.tsx で確かめている
// 実行: npm test
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ListingForm from "./ListingForm";
import { ApiError } from "../api/client";
import { getConditionRanks, getPurposes } from "../api/masters";
import { ModelDetailResponse } from "../api/search";
import { predictPrice, uploadImage } from "../api/listings";

jest.mock("../api/masters");
// IMAGE_TYPES などの定数は本物を使い、関数だけ偽物にする
jest.mock("../api/listings", () => ({
  ...jest.requireActual("../api/listings"),
  uploadImage: jest.fn(),
  predictPrice: jest.fn(),
}));

const mockGetConditionRanks = getConditionRanks as jest.MockedFunction<typeof getConditionRanks>;
const mockGetPurposes = getPurposes as jest.MockedFunction<typeof getPurposes>;
const mockPredictPrice = predictPrice as jest.MockedFunction<typeof predictPrice>;
const mockUploadImage = uploadImage as jest.MockedFunction<typeof uploadImage>;

const model: ModelDetailResponse = {
  model_id: 10,
  brand_name: "ブランドA",
  model_name: "登山靴モデルA",
  model_code: "ABC-123",
  is_wide: false,
  purpose_names: ["登山"],
  image_url: null,
  my_fit_size: null,
  size_chart: [
    { size_label: "26.0", size_cm: 26.0, foot_length_min: 25.5, foot_length_max: 25.9 },
    { size_label: "26.5", size_cm: 26.5, foot_length_min: 26.0, foot_length_max: 26.4 },
  ],
  listings: [],
};

// S-15 で今の出品の中身を入れたときの例
const initial = {
  size_label: "26.5",
  condition_rank: "B" as const,
  image_urls: ["https://example.com/1.jpg", "https://example.com/2.jpg", "https://example.com/3.jpg"],
  purchase_year: 2022,
  price: 8000,
  description: "前の説明",
  item_name: "前の商品名",
  color: "ブラック",
};

beforeEach(() => {
  jest.resetAllMocks();
  mockGetConditionRanks.mockResolvedValue([
    { condition_rank: "A", description: "未決" },
    { condition_rank: "B", description: "未決" },
  ]);
  mockGetPurposes.mockResolvedValue([{ purpose_id: 2, name: "登山" }]);
  mockPredictPrice.mockResolvedValue({ predicted_price: 9500 });
});

test("最初の値を入れて開き、そのまま押すと同じ値を onSubmit に渡す（価格は予測価格で上書きしない）", async () => {
  const onSubmit = jest.fn().mockResolvedValue(undefined);
  render(
    <ListingForm
      model={model}
      other={null}
      sizeTagImageUrl="https://example.com/tag.jpg"
      initial={initial}
      submitLabel="変更を保存する"
      onSubmit={onSubmit}
    />
  );

  expect(await screen.findByText("9,500 円")).toBeInTheDocument();
  expect(screen.getByLabelText("表記サイズ")).toHaveValue("26.5");
  expect(screen.getByLabelText("B")).toBeChecked();
  expect(screen.getByRole("img", { name: "写真 1" })).toHaveAttribute("src", "https://example.com/1.jpg");
  expect(screen.getByText(/今 3 枚/)).toBeInTheDocument();
  expect(screen.getByLabelText("価格（円）")).toHaveValue(8000);
  expect(screen.getByLabelText("商品名（任意）")).toHaveValue("前の商品名");
  expect(screen.getByLabelText("色（任意）")).toHaveValue("ブラック");

  userEvent.click(screen.getByRole("button", { name: "変更を保存する" }));
  await screen.findByRole("button", { name: "変更を保存する" });
  expect(onSubmit).toHaveBeenCalledWith({
    size_label: "26.5",
    condition_rank: "B",
    image_urls: initial.image_urls,
    purchase_year: 2022,
    other_purpose_id: null,
    price: 8000,
    predicted_price: 9500,
    description: "前の説明",
    item_name: "前の商品名",
    color: "ブラック",
  });
  expect(mockPredictPrice).toHaveBeenLastCalledWith({
    model_id: 10,
    size_label: "26.5",
    condition_rank: "B",
    item_name: "前の商品名",
    color: "ブラック",
  });
  expect(mockUploadImage).not.toHaveBeenCalled();
});

test("最初の写真を消して2枚になったら、onSubmit を呼ばずに枚数を伝える", async () => {
  const onSubmit = jest.fn();
  render(
    <ListingForm model={model} other={null} sizeTagImageUrl="https://example.com/tag.jpg" initial={initial} submitLabel="変更を保存する" onSubmit={onSubmit} />
  );
  await screen.findByText("9,500 円");

  userEvent.click(screen.getAllByRole("button", { name: "消す" })[0]);
  userEvent.click(screen.getByRole("button", { name: "変更を保存する" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("写真はサイズタグとは別に 3〜9 枚入れてください");
  expect(onSubmit).not.toHaveBeenCalled();
});

test("「その他」は用途の最初の値も入り、onSubmit が投げたエラーのメッセージを出す", async () => {
  const onSubmit = jest.fn().mockRejectedValue(new ApiError(409, "LISTING_SOLD_OUT", "この商品はすでに売り切れです"));
  render(
    <ListingForm
      model={null}
      other={{ brand_name: "ブランドZ", model_name: "古い登山靴" }}
      sizeTagImageUrl="https://example.com/tag.jpg"
      initial={{ ...initial, size_label: "27.0", other_purpose_id: 2 }}
      submitLabel="変更を保存する"
      onSubmit={onSubmit}
    />
  );
  expect(await screen.findByText("古い登山靴")).toBeInTheDocument();
  expect(screen.getByLabelText("表記サイズ")).toHaveValue("27.0");
  expect(screen.getByLabelText("用途")).toHaveValue("2");

  userEvent.click(screen.getByRole("button", { name: "変更を保存する" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("この商品はすでに売り切れです");
  expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ other_purpose_id: 2, size_label: "27.0" }));
});

test("conditionPhoto を付けない（S-15）ときは、履き口の写真の欄を出さない", async () => {
  render(
    <ListingForm model={model} other={null} sizeTagImageUrl="https://example.com/tag.jpg" initial={initial} submitLabel="変更を保存する" onSubmit={jest.fn()} />
  );
  await screen.findByText("9,500 円");
  expect(screen.queryByText("履き口の写真（任意）")).not.toBeInTheDocument();
});
