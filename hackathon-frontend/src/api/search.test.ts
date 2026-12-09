// search.ts のテスト。A-21 へ送る URL の形を確かめる
import { toSearchQuery } from "./search";

test("A-21 のパラメータの名前と書き方で ? 以降を作る", () => {
  expect(
    decodeURIComponent(
      toSearchQuery({
        keyword: "モデルA",
        purpose_id: 2,
        condition: ["A", "B"],
        price_max: 15000,
        fit: false,
        sort: "price_asc",
        page: 2,
      })
    )
  ).toBe("keyword=モデルA&purpose_id=2&condition=A,B&price_max=15000&fit=false&sort=price_asc&page=2");
});

test("何も書かなければ空（A-21 の初期値を使う）", () => {
  expect(toSearchQuery({})).toBe("");
});
