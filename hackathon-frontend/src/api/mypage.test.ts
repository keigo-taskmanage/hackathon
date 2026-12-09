// mypage.ts（A-51, A-52）のテスト。apiFetch を偽物にして、呼ぶ URL を確かめる
import { apiFetch } from "./client";
import { getMyListings, getMyOrders } from "./mypage";

jest.mock("./client");
const mockApiFetch = apiFetch as jest.MockedFunction<typeof apiFetch>;

beforeEach(() => {
  mockApiFetch.mockReset();
  mockApiFetch.mockResolvedValue({ total: 0, items: [] });
});

test("A-51: 何も指定しなければ ? を付けない", async () => {
  await getMyListings();
  expect(mockApiFetch).toHaveBeenCalledWith("/users/me/listings");
});

test("A-51: status・page・per_page を ? 以降に付ける", async () => {
  await getMyListings({ status: "on_sale", page: 2, per_page: 10 });
  expect(mockApiFetch).toHaveBeenCalledWith("/users/me/listings?status=on_sale&page=2&per_page=10");
});

test("A-52: page を ? 以降に付ける", async () => {
  await getMyOrders({ page: 1 });
  expect(mockApiFetch).toHaveBeenCalledWith("/users/me/orders?page=1");
  await getMyOrders();
  expect(mockApiFetch).toHaveBeenLastCalledWith("/users/me/orders");
});
