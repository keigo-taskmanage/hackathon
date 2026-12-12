/*
  S-01 ホーム（docs/03 4章 S-01、見た目は docs/11 2章 S-01）
  上から
  - ヒーロー（ロゴ・キャッチコピー・出品するボタン）
  - クイック検索（キーワード・状態 A〜D・「サイズに合う靴だけ表示」）→ 押すと S-02（/search?…）へ
  - あなたへのおすすめ（A-61）。ログインしていて、グループが決まり、出品が1件以上あるときだけ
  - 用途から探す（6つ）
*/
import { FormEvent, ReactNode, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import logo from "../S-buy_Rogo.png";
import { ApiError } from "../api/client";
import { auth } from "../api/firebase";
import { getPurposes, PurposeResponse } from "../api/masters";
import { getRecommendations, RecommendationItem, RecommendationResponse } from "../api/recommendations";
import { ConditionRank, ModelSearchParams, toSearchQuery } from "../api/search";
import { ErrorMessage, Loading, NoPhoto, Page } from "../components/ui";

const CONDITIONS: ConditionRank[] = ["A", "B", "C", "D"];

function HomePage() {
  // 用途の一覧（A-13）。まだ返事が来ていない間は null
  // （null と空の配列 [] を分けておくと、「読み込み中」と「0件」を区別できる）
  const [purposes, setPurposes] = useState<PurposeResponse[] | null>(null);
  // 失敗したときの説明。失敗していなければ null
  const [error, setError] = useState<string | null>(null);

  // [] を渡すと、この画面が出たときに1回だけ動く
  // （開発中は React の StrictMode がわざと2回動かすので、API も2回呼ばれる。本番では1回）
  useEffect(() => {
    async function loadPurposes() {
      try {
        const data = await getPurposes();
        setPurposes(data);
      } catch (e) {
        // apiFetch は失敗すると必ず ApiError を投げる（docs/05 1.8）
        // 通信できないときも ApiError（code: NETWORK_ERROR）になるので、message をそのまま出せばよい
        if (e instanceof ApiError) {
          setError(e.message);
        } else {
          setError("予期しないエラー");
        }
      }
    }
    loadPurposes();
  }, []);

  // 3つの状態（失敗・読み込み中・成功）で表示を変える
  let purposeList: ReactNode;
  if (error !== null) {
    purposeList = (
      <ErrorMessage>用途を読み込めませんでした（{error}）</ErrorMessage>
    );
  } else if (purposes === null) {
    purposeList = <Loading />;
  } else if (purposes.length === 0) {
    purposeList = <p className="text text-secondary">用途がありません</p>;
  } else {
    purposeList = (
      <ul className="home-purpose-grid">
        {/* key は React が「どの行がどれか」を見分けるための印。重ならない purpose_id を使う */}
        {purposes.map((purpose) => (
          <li key={purpose.purpose_id}>
            {/* 押したら、その用途で検索した結果（S-02）へ。名前は A-21 のパラメータ purpose_id に合わせる */}
            <Link
              className="home-purpose-button"
              to={`/search?purpose_id=${purpose.purpose_id}`}
            >
              {purpose.name}
            </Link>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <Page width="wide">
      {/* ヒーロー（docs/11 S-01 の 1） */}
      <section className="home-hero">
        <div className="home-hero-text">

          <img src={hasimoto} className="home-hero-logo" alt="hasimoto" />
          <p className="home-hero-catch">ほしい靴がみつかる</p>
          <p className="home-hero-sub">そんな、あなたに</p>
        </div>
        {/* 出品ボタン（docs/03 S-01）。押したら S-12（/sell）へ
            ログインが要るかどうかは S-12 が確かめて、未ログインならログインへ送る（docs/03 S-12・2.3）
            画面を移るだけなので <button> ではなく Link を使い、見た目だけボタンにする */}
        <Link to="/sell" className="btn btn-lg home-hero-sell">
          出品する
        </Link>
      </section>

      {/* クイック検索（docs/03 S-01、docs/11 S-01 の 2） */}
      <QuickSearch />

      {/* あなたへのおすすめ（docs/03 S-01、F-15、A-61） */}
      <Recommendations />

      {/* 用途の選択肢（docs/03 S-01、docs/08 の 3-6） */}
      <section className="home-purposes">
        <h2 className="h2 mt-0">用途から探す</h2>
        {purposeList}
      </section>
    </Page>
  );
}

// クイック検索。押したら、入れた条件で S-02 へ移るだけ（docs/11 3章）
// URL の ? 以降は A-21 のパラメータと同じ形にする（docs/03 2.2）
function QuickSearch() {
  const navigate = useNavigate();
  const [keyword, setKeyword] = useState("");
  const [conditions, setConditions] = useState<ConditionRank[]>([]);
  const [fit, setFit] = useState(true); // 初期はオン（docs/03 S-01）

  function toggleCondition(rank: ConditionRank) {
    setConditions((prev) =>
      prev.includes(rank) ? prev.filter((r) => r !== rank) : [...prev, rank],
    );
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault(); // ページの読み込み直しを止める
    const params: ModelSearchParams = {
      keyword: keyword.trim() || undefined,
      // A〜D の順にそろえる（押した順にしない）
      condition: CONDITIONS.filter((r) => conditions.includes(r)),
      // fit は書かなければ true（docs/03 2.2）。オフのときだけ書く
      fit: fit ? undefined : false,
    };
    const query = toSearchQuery(params);
    navigate(query ? `/search?${query}` : "/search");
  }

  return (
    <form className="home-search" onSubmit={handleSubmit} role="search">
      <input
        type="search"
        className="input home-search-keyword"
        placeholder="キーワードを入れて検索"
        aria-label="キーワード"
        value={keyword}
        onChange={(e) => setKeyword(e.target.value)}
      />
      <fieldset className="home-search-conditions">
        <legend className="field-label">状態</legend>
        {CONDITIONS.map((rank) => (
          <label key={rank} className="choice">
            <input
              type="checkbox"
              checked={conditions.includes(rank)}
              onChange={() => toggleCondition(rank)}
            />
            {rank}
          </label>
        ))}
      </fieldset>
      <label className="choice home-search-fit">
        <input
          type="checkbox"
          checked={fit}
          onChange={(e) => setFit(e.target.checked)}
        />
        サイズに合う靴だけ表示
      </label>
      <button type="submit" className="btn btn-primary">
        検索
      </button>
    </form>
  );
}

// あなたへのおすすめ（docs/03 S-01、docs/05 A-61）
// 出すのは「ログインしている」「cluster_id がある（グループが決まった）」「items が1件以上」のときだけ。
// それ以外（未ログイン・グループなし・0件・失敗）は、この欄ごと出さない
// （おすすめは「あればうれしい」欄なので、失敗してもホームの他の部分を邪魔しない）
function Recommendations() {
  const [data, setData] = useState<RecommendationResponse | null>(null);

  useEffect(() => {
    // Firebase の設定がない（ログインが使えない）ときは何もしない
    if (!auth) return;
    // ログインした・ログアウトしたときに毎回呼ばれる（ヘッダーのログアウトにもついていく）
    let current = 0;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      const myTurn = ++current; // 古い返事が後から来ても上書きしないための番号
      setData(null);
      if (!user) return;
      try {
        const res = await getRecommendations();
        if (myTurn === current) setData(res);
      } catch {
        // 失敗したら欄を出さないだけ（上のコメント）
      }
    });
    return () => {
      current = -1; // 画面を離れた後に返事が来ても setData しない
      unsubscribe();
    };
  }, []);

  if (data === null || data.cluster_id === null || data.items.length === 0) {
    return null;
  }

  return (
    <section className="home-recommendations" style={{ marginTop: "var(--space-8)" }}>
      <h2 className="h2 mt-0">あなたへのおすすめ</h2>
      {data.cluster_name && (
        <p className="text text-secondary">好みのグループ: {data.cluster_name}</p>
      )}
      <ul className="card-grid">
        {data.items.map((item) => (
          <li key={item.listing_id}>
            <RecommendationCard item={item} />
          </li>
        ))}
      </ul>
    </section>
  );
}

// おすすめの出品のカード。S-02 の出品のカード（「その他の出品」）と同じ形。押すと出品詳細（S-04）へ
function RecommendationCard({ item }: { item: RecommendationItem }) {
  return (
    <Link to={`/listings/${item.listing_id}`} className="card">
      {item.thumbnail_url ? (
        <img src={item.thumbnail_url} alt={item.model_name} className="card-photo" />
      ) : (
        <NoPhoto className="card-photo" />
      )}
      <div className="card-sub">{item.brand_name}</div>
      <div className="card-name">{item.model_name}</div>
      <div className="tag-row">
        <span className="tag">{item.size_label}cm</span>
        <span className="visually-hidden"> ／ </span>
        <span className="tag">状態 {item.condition_rank}</span>
        {item.is_my_fit && <span className="tag tag-strong">サイズが合う</span>}
      </div>
      <div className="card-price">¥{item.price.toLocaleString("ja-JP")}</div>
    </Link>
  );
}

export default HomePage;
