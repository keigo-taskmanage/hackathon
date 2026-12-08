// S-02 検索結果（モデルの一覧）（docs/03 S-02・2.2、docs/05 A-21）
//
// しくみ:
// - 条件はすべてページの URL の ? 以降に持つ（例: /search?purpose_id=2&condition=A,B）
// - URL を読んで A-21 に渡し、返ってきたモデルを並べる
// - 条件を変えたら URL を書き換える → URL が変わると A-21 を呼び直す
//   （ページは開き直さない。ブラウザの「戻る」や URL の共有でも同じ結果になる）
import { FormEvent, ReactNode, useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { ApiError } from "../api/client";
import { BrandResponse, getBrands, getPurposes, PurposeResponse } from "../api/masters";
import {
  ConditionRank,
  ModelSearchItem,
  ModelSearchParams,
  ModelSearchResponse,
  OtherListingItem,
  searchModels,
} from "../api/search";

// 状態ランク（docs/05 1.6）。A〜D は決まった値なので、A-14 は呼ばずにここに書く
const CONDITION_RANKS: ConditionRank[] = ["A", "B", "C", "D"];

// 1ページの件数（docs/05 1.4 の per_page の初期値と同じ）
const PER_PAGE = 20;

// 数字の項目を読む。数字でなければ「書いていない」扱いにする
function readNumber(value: string | null): number | undefined {
  if (value === null || value.trim() === "") return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

// ページの URL の ? 以降 → A-21 に送る値
function toModelSearchParams(searchParams: URLSearchParams): ModelSearchParams {
  const condition = (searchParams.get("condition") ?? "")
    .split(",")
    .filter((c): c is ConditionRank => (CONDITION_RANKS as string[]).includes(c));
  const fit = searchParams.get("fit");
  const sort = searchParams.get("sort");
  return {
    keyword: searchParams.get("keyword") || undefined,
    purpose_id: readNumber(searchParams.get("purpose_id")),
    condition: condition.length > 0 ? condition : undefined,
    brand_id: readNumber(searchParams.get("brand_id")),
    price_min: readNumber(searchParams.get("price_min")),
    price_max: readNumber(searchParams.get("price_max")),
    fit: fit === "true" ? true : fit === "false" ? false : undefined,
    sort: sort === "price_asc" || sort === "newest" ? sort : undefined,
    page: readNumber(searchParams.get("page")),
  };
}

function errorMessage(e: unknown): string {
  // apiFetch は失敗すると必ず ApiError を投げる（docs/05 1.8）
  return e instanceof ApiError ? e.message : "予期しないエラー";
}

function formatPrice(price: number): string {
  return `¥${price.toLocaleString("ja-JP")}`;
}

function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const params = toModelSearchParams(searchParams);
  const queryKey = searchParams.toString(); // URL の ? 以降が変わったら検索し直す目印

  // A-21 の返事。読み込み中は null
  const [result, setResult] = useState<ModelSearchResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 絞り込みの選択肢（A-13 用途・A-11 ブランド）。読めなくても検索結果は出す
  const [purposes, setPurposes] = useState<PurposeResponse[]>([]);
  const [brands, setBrands] = useState<BrandResponse[]>([]);

  // 価格帯は入力のたびに検索しないよう、「この価格で絞る」を押したときに URL へ入れる
  const [priceMin, setPriceMin] = useState(searchParams.get("price_min") ?? "");
  const [priceMax, setPriceMax] = useState(searchParams.get("price_max") ?? "");

  // 選択肢は最初に1回だけ読む
  useEffect(() => {
    getPurposes().then(setPurposes).catch(() => setPurposes([]));
    getBrands().then(setBrands).catch(() => setBrands([]));
  }, []);

  // 「戻る」などで URL が変わったら、価格の入力欄も URL に合わせる
  useEffect(() => {
    const query = new URLSearchParams(queryKey);
    setPriceMin(query.get("price_min") ?? "");
    setPriceMax(query.get("price_max") ?? "");
  }, [queryKey]);

  // URL が変わるたびに A-21 を呼ぶ
  useEffect(() => {
    // 前の検索の返事が後から届いても、画面を上書きしないための印
    let ignore = false;
    setResult(null);
    setError(null);
    searchModels(toModelSearchParams(new URLSearchParams(queryKey)))
      .then((data) => {
        if (!ignore) setResult(data);
      })
      .catch((e) => {
        if (!ignore) setError(errorMessage(e));
      });
    return () => {
      ignore = true;
    };
  }, [queryKey]);

  // 条件を1つ変えて URL を書き換える（空なら外す）。条件が変わったら1ページ目に戻す
  function updateParam(name: string, value: string | null) {
    const next = new URLSearchParams(searchParams);
    if (value === null || value === "") {
      next.delete(name);
    } else {
      next.set(name, value);
    }
    if (name !== "page") next.delete("page");
    setSearchParams(next);
  }

  function toggleCondition(rank: ConditionRank) {
    const current = params.condition ?? [];
    const next = current.includes(rank) ? current.filter((r) => r !== rank) : [...current, rank];
    // URL では A,B,C,D の順にそろえる
    updateParam("condition", CONDITION_RANKS.filter((r) => next.includes(r)).join(","));
  }

  function applyPrice(e: FormEvent) {
    e.preventDefault();
    const next = new URLSearchParams(searchParams);
    const prices: [string, string][] = [
      ["price_min", priceMin],
      ["price_max", priceMax],
    ];
    for (const [name, value] of prices) {
      if (readNumber(value) === undefined) next.delete(name);
      else next.set(name, value.trim());
    }
    next.delete("page");
    setSearchParams(next);
  }

  // 「サイズに合う」: URL に fit=false がなければオン（A-21 の初期値は true）
  const fitRequested = params.fit !== false;
  // オンなのに絞り込まれなかった = ゲスト、または足の情報が未登録（docs/02 OPEN-06）
  const fitUnavailable = fitRequested && result !== null && !result.fit_applied;

  // ---- 検索結果の部分 ----
  let resultArea: ReactNode;
  if (error !== null) {
    resultArea = <p>検索できませんでした（{error}）</p>;
  } else if (result === null) {
    resultArea = <p>読み込み中…</p>;
  } else {
    const page = params.page ?? 1;
    const lastPage = Math.max(1, Math.ceil(result.total / PER_PAGE));
    // 「その他の出品」は、サイズで絞り込んでいるときは出さない（docs/03 OPEN-S2）
    const others = result.fit_applied ? [] : result.other_listings;
    resultArea = (
      <>
        <p>{result.total}件のモデル</p>
        {result.items.length === 0 ? (
          <p>条件に合うモデルがありません</p>
        ) : (
          <ul className="search-grid">
            {result.items.map((item) => (
              <li key={item.model_id}>
                <SearchModelCard item={item} />
              </li>
            ))}
          </ul>
        )}

        {lastPage > 1 && (
          <nav aria-label="ページ">
            <button type="button" disabled={page <= 1} onClick={() => updateParam("page", String(page - 1))}>
              前へ
            </button>
            <span>
              {" "}
              {page} / {lastPage}{" "}
            </span>
            <button
              type="button"
              disabled={page >= lastPage}
              onClick={() => updateParam("page", String(page + 1))}
            >
              次へ
            </button>
          </nav>
        )}

        {others.length > 0 && (
          <section>
            <h2>その他の出品</h2>
            <p>一覧にないモデルとして出品されたものです</p>
            <ul className="search-grid">
              {others.map((listing) => (
                <li key={listing.listing_id}>
                  <OtherListingCard listing={listing} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </>
    );
  }

  return (
    <div className="search-page">
      <style>{SEARCH_PAGE_CSS}</style>
      <h1>検索結果</h1>
      {params.keyword && <p>キーワード: 「{params.keyword}」</p>}

      {/* ---- 絞り込み条件（その場で変えられる） ---- */}
      <section className="search-filters" aria-label="絞り込み条件">
        <label>
          用途{" "}
          <select value={params.purpose_id ?? ""} onChange={(e) => updateParam("purpose_id", e.target.value)}>
            <option value="">すべて</option>
            {purposes.map((p) => (
              <option key={p.purpose_id} value={p.purpose_id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>

        <fieldset>
          <legend>状態</legend>
          {CONDITION_RANKS.map((rank) => (
            <label key={rank}>
              <input
                type="checkbox"
                checked={params.condition?.includes(rank) ?? false}
                onChange={() => toggleCondition(rank)}
              />
              {rank}
            </label>
          ))}
        </fieldset>

        <label>
          ブランド{" "}
          <select value={params.brand_id ?? ""} onChange={(e) => updateParam("brand_id", e.target.value)}>
            <option value="">すべて</option>
            {brands.map((b) => (
              <option key={b.brand_id} value={b.brand_id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>

        <form onSubmit={applyPrice}>
          価格{" "}
          <input
            type="number"
            min={0}
            placeholder="下限"
            aria-label="価格の下限"
            value={priceMin}
            onChange={(e) => setPriceMin(e.target.value)}
          />
          〜
          <input
            type="number"
            min={0}
            placeholder="上限"
            aria-label="価格の上限"
            value={priceMax}
            onChange={(e) => setPriceMax(e.target.value)}
          />
          円 <button type="submit">この価格で絞る</button>
        </form>

        <label>
          <input
            type="checkbox"
            // ゲスト・足の情報が未登録の人は、絞り込めないのでオフで見せる
            checked={fitRequested && !fitUnavailable}
            disabled={fitUnavailable}
            onChange={(e) => updateParam("fit", e.target.checked ? null : "false")}
          />
          サイズに合う靴だけ表示
        </label>

        <label>
          並び替え{" "}
          <select value={params.sort ?? ""} onChange={(e) => updateParam("sort", e.target.value)}>
            <option value="">指定なし</option>
            <option value="price_asc">安い順</option>
            <option value="newest">新着順</option>
          </select>
        </label>
      </section>

      {fitUnavailable && (
        <p className="search-notice">
          {/* ログインの後、この検索結果へ戻ってくる（docs/03 2.3） */}
          <Link to="/login" state={{ from: location.pathname + location.search }}>
            ログイン
          </Link>
          して足の情報を登録すると、合う靴だけを表示できます
        </p>
      )}

      {resultArea}
    </div>
  );
}

// モデルのカード（画像・ブランド・モデル名・最安値・出品数）。押すとモデル詳細（S-03）へ
// 共通の ModelCard は名前しか出せないので、S-02 用にここで作る
function SearchModelCard({ item }: { item: ModelSearchItem }) {
  return (
    <Link to={`/models/${item.model_id}`} className="search-card">
      {item.image_url ? (
        <img src={item.image_url} alt={item.model_name} />
      ) : (
        <div className="search-card-noimage">画像なし</div>
      )}
      <div>{item.brand_name}</div>
      <div className="search-card-name">{item.model_name}</div>
      <div>{formatPrice(item.min_price)}〜</div>
      <div>出品 {item.listing_count}件</div>
    </Link>
  );
}

// 「その他」の出品のカード。押すと出品詳細（S-04）へ
function OtherListingCard({ listing }: { listing: OtherListingItem }) {
  return (
    <Link to={`/listings/${listing.listing_id}`} className="search-card">
      <img src={listing.thumbnail_url} alt={listing.model_name} />
      <div>{listing.brand_name}</div>
      <div className="search-card-name">{listing.model_name}</div>
      <div>
        {listing.size_label}cm ／ 状態 {listing.condition_rank}
      </div>
      <div>{formatPrice(listing.price)}</div>
    </Link>
  );
}

// このページだけで使う見た目（共通の *.css は変えない決まりのため、ここに書く）
const SEARCH_PAGE_CSS = `
.search-page { padding: 16px; max-width: 960px; margin: 0 auto; }
.search-filters { display: flex; flex-wrap: wrap; gap: 12px 24px; align-items: center; margin-bottom: 16px; }
.search-filters fieldset { border: none; padding: 0; margin: 0; display: flex; gap: 8px; }
.search-filters legend { float: left; margin-right: 8px; padding: 0; }
.search-filters input[type="number"] { width: 6em; }
.search-notice { background: #fff6dd; padding: 8px 12px; border-radius: 6px; }
.search-grid { list-style: none; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 16px; }
.search-card { display: block; border: 1px solid #ddd; border-radius: 8px; padding: 8px; color: inherit; text-decoration: none; }
.search-card img, .search-card-noimage { width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 4px; }
.search-card-noimage { display: flex; align-items: center; justify-content: center; background: #eee; color: #888; }
.search-card-name { font-weight: bold; }
`;

export default SearchPage;
