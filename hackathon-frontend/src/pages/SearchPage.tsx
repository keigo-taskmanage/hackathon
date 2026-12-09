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
import { ErrorMessage, Loading, NoPhoto, Page } from "../components/ui";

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
    resultArea = <ErrorMessage>検索できませんでした（{error}）</ErrorMessage>;
  } else if (result === null) {
    resultArea = <Loading />;
  } else {
    const page = params.page ?? 1;
    const lastPage = Math.max(1, Math.ceil(result.total / PER_PAGE));
    // 「その他の出品」は、サイズで絞り込んでいるときは出さない（docs/03 OPEN-S2）
    const others = result.fit_applied ? [] : result.other_listings;
    resultArea = (
      <>
        {result.items.length === 0 ? (
          <p className="text text-secondary text-center search-empty">条件に合うモデルがありません</p>
        ) : (
          <ul className="card-grid">
            {result.items.map((item) => (
              <li key={item.model_id}>
                <SearchModelCard item={item} />
              </li>
            ))}
          </ul>
        )}

        {lastPage > 1 && (
          <nav aria-label="ページ" className="search-pager">
            <button
              type="button"
              className="btn btn-plain"
              disabled={page <= 1}
              onClick={() => updateParam("page", String(page - 1))}
            >
              前へ
            </button>
            <span className="note num">
              {page} / {lastPage}
            </span>
            <button
              type="button"
              className="btn btn-plain"
              disabled={page >= lastPage}
              onClick={() => updateParam("page", String(page + 1))}
            >
              次へ
            </button>
          </nav>
        )}

        {others.length > 0 && (
          <section className="search-others">
            <h2 className="h2 mt-0 mb-0">その他の出品</h2>
            <p className="note search-others-note">一覧にないモデルとして出品されたものです</p>
            <ul className="card-grid">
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
    <Page width="wide">
      <div className="search-layout">
        {/* ---- 左: 絞り込み条件（その場で変えられる） ---- */}
        <aside className="search-filters" aria-label="絞り込み条件">
          <div className="search-filter">
            <label className="field">
              <span className="field-label">用途</span>
              <select
                className="select"
                value={params.purpose_id ?? ""}
                onChange={(e) => updateParam("purpose_id", e.target.value)}
              >
                <option value="">すべて</option>
                {purposes.map((p) => (
                  <option key={p.purpose_id} value={p.purpose_id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <fieldset className="search-filter">
            <legend className="field-label">状態</legend>
            <div className="search-conditions">
              {CONDITION_RANKS.map((rank) => (
                <label key={rank} className="choice">
                  <input
                    type="checkbox"
                    checked={params.condition?.includes(rank) ?? false}
                    onChange={() => toggleCondition(rank)}
                  />
                  {rank}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="search-filter">
            <label className="field">
              <span className="field-label">ブランド</span>
              <select
                className="select"
                value={params.brand_id ?? ""}
                onChange={(e) => updateParam("brand_id", e.target.value)}
              >
                <option value="">すべて</option>
                {brands.map((b) => (
                  <option key={b.brand_id} value={b.brand_id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <form className="search-filter" onSubmit={applyPrice}>
            <span className="field-label">価格帯（円）</span>
            <div className="search-price">
              <input
                type="number"
                min={0}
                className="input num"
                placeholder="下限"
                aria-label="価格の下限"
                value={priceMin}
                onChange={(e) => setPriceMin(e.target.value)}
              />
              <span aria-hidden="true">〜</span>
              <input
                type="number"
                min={0}
                className="input num"
                placeholder="上限"
                aria-label="価格の上限"
                value={priceMax}
                onChange={(e) => setPriceMax(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-secondary btn-block search-price-apply">
              この価格で絞る
            </button>
          </form>

          <div className="search-filter">
            <label className="choice text-strong">
              <input
                type="checkbox"
                // ゲスト・足の情報が未登録の人は、絞り込めないのでオフで見せる
                checked={fitRequested && !fitUnavailable}
                disabled={fitUnavailable}
                onChange={(e) => updateParam("fit", e.target.checked ? null : "false")}
              />
              サイズに合う靴だけ表示
            </label>
          </div>
        </aside>

        {/* ---- 右: 検索結果 ---- */}
        <div className="search-main">
          <div className="search-title">
            <h1 className="h1 mb-0">検索結果</h1>
            {params.keyword && <p className="note">キーワード: 「{params.keyword}」</p>}
          </div>

          <div className="search-controls">
            <p className="text text-strong num">{result !== null && `${result.total}件のモデル`}</p>
            <select
              className="select search-sort"
              aria-label="並び替え"
              value={params.sort ?? ""}
              onChange={(e) => updateParam("sort", e.target.value)}
            >
              <option value="">指定なし</option>
              <option value="price_asc">安い順</option>
              <option value="newest">新着順</option>
            </select>
          </div>

          {fitUnavailable && (
            <p className="notice notice-warn search-notice">
              {/* ログインの後、この検索結果へ戻ってくる（docs/03 2.3） */}
              <Link to="/login" state={{ from: location.pathname + location.search }}>
                ログイン
              </Link>
              して足の情報を登録すると、合う靴だけを表示できます
            </p>
          )}

          {resultArea}
        </div>
      </div>
    </Page>
  );
}

// モデルのカード（画像・ブランド・モデル名・最安値・出品数）。押すとモデル詳細（S-03）へ
// 共通の ModelCard は名前しか出せないので、S-02 用にここで作る
function SearchModelCard({ item }: { item: ModelSearchItem }) {
  return (
    <Link to={`/models/${item.model_id}`} className="card">
      {item.image_url ? (
        <img src={item.image_url} alt={item.model_name} className="card-photo" />
      ) : (
        <NoPhoto className="card-photo" />
      )}
      <div className="card-sub">{item.brand_name}</div>
      <div className="card-name">{item.model_name}</div>
      <div className="card-bottom">
        <span className="card-price">{formatPrice(item.min_price)}〜</span>
        <span className="tag num">出品 {item.listing_count}件</span>
      </div>
    </Link>
  );
}

// 「その他」の出品のカード。押すと出品詳細（S-04）へ
function OtherListingCard({ listing }: { listing: OtherListingItem }) {
  return (
    <Link to={`/listings/${listing.listing_id}`} className="card">
      <img src={listing.thumbnail_url} alt={listing.model_name} className="card-photo" />
      <div className="card-sub">{listing.brand_name}</div>
      <div className="card-name">{listing.model_name}</div>
      <div className="tag-row">
        {/* 文言は「〇cm ／ 状態 〇」のまま。見た目は2つのタグにし、「／」は見えなくする（読み上げはする） */}
        <span className="tag">{listing.size_label}cm</span>
        <span className="visually-hidden"> ／ </span>
        <span className="tag">状態 {listing.condition_rank}</span>
      </div>
      <div className="card-price">{formatPrice(listing.price)}</div>
    </Link>
  );
}

export default SearchPage;
