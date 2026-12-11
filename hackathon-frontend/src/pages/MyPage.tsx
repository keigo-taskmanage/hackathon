// S-10 マイページ（docs/03 4章 S-10、docs/05 A-02・A-03・A-05・A-51・A-52）。URL は /mypage
//
// 出すもの:
//   - ニックネーム（A-02）と足の情報（A-03 足長・足幅、A-05 普段の靴）→「足の情報を編集」で S-09 へ
//   - 出品した商品（A-51）を3つに分ける（docs/03 S-10）
//       出品中: status が on_sale                         →「編集する」（/listings/:listingId/edit）
//       取引中: status が sold で order_status が purchased か shipped →「取引画面へ」（/orders/:orderId）
//       売れた: order_status が delivered                 →「取引画面へ」
//   - 購入した商品（A-52）。取引の状態つきで、押すと取引画面へ
//
// 一覧は1ページ目（新しい順に20件）だけを出す。それより多いときは「ほか〇件」とだけ出す
//
// 5つの API は同時に呼ぶ。ニックネーム（A-02）以外が失敗しても、その欄にだけ失敗を出し、ほかの欄は出す
import { ReactNode, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { auth } from "../api/firebase";
import { ApiError } from "../api/client";
import {
  FootProfileResponse,
  getFootProfile,
  getMe,
  getReferenceShoes,
  ReferenceShoeResponse,
  UserResponse,
} from "../api/users";
import { getMyListings, getMyOrders, MyListingItem, MyListingsResponse, MyOrdersResponse, OrderStatus } from "../api/mypage";
import { ErrorMessage, Loading, NoPhoto, Page } from "../components/ui";

// 各欄の読み込みの状態。まだなら null、失敗したら { error: 説明 }
type Loaded<T> = { data: T } | { error: string } | null;
type FootData = { profile: FootProfileResponse; shoes: ReferenceShoeResponse[] };

// 取引の状態を画面に出す言葉（docs/03 S-10）
export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  purchased: "購入済み",
  shipped: "発送済み",
  delivered: "到着済み",
};

const FOOT_WIDTH_LABELS = { normal: "普通", wide: "幅広" } as const;

// 出品を「出品中／取引中／売れた」に分ける（ファイルの先頭の決まり）
export function groupListings(items: MyListingItem[]) {
  return {
    onSale: items.filter((i) => i.status === "on_sale"),
    trading: items.filter((i) => i.status === "sold" && i.order_status !== "delivered"),
    sold: items.filter((i) => i.status === "sold" && i.order_status === "delivered"),
  };
}

function MyPage() {
  const navigate = useNavigate();

  const [me, setMe] = useState<Loaded<UserResponse>>(null);
  const [foot, setFoot] = useState<Loaded<FootData>>(null);
  const [listings, setListings] = useState<Loaded<MyListingsResponse>>(null);
  const [orders, setOrders] = useState<Loaded<MyOrdersResponse>>(null);

  useEffect(() => {
    let active = true; // 読み込み中に画面を離れたら、何もしない
    (async () => {
      if (!auth) {
        setMe({ error: "ログインの準備ができていません（Firebase の設定がありません）" });
        return;
      }
      // ページを開いた直後は、前回のログインを Firebase が思い出している途中なので、終わるまで待つ
      await auth.authStateReady();
      if (!active) return;
      if (!auth.currentUser) {
        navigate("/login", { replace: true, state: { from: "/mypage" } });
        return;
      }

      const [meResult, profileResult, shoesResult, listingsResult, ordersResult] = await Promise.allSettled([
        getMe(),
        getFootProfile(),
        getReferenceShoes(),
        getMyListings(),
        getMyOrders(),
      ]);
      if (!active) return;

      // ログインが切れている・会員登録が途中なら、どれか1つでもそちらへ送る（docs/03 2.3）
      for (const r of [meResult, profileResult, shoesResult, listingsResult, ordersResult]) {
        if (r.status === "rejected" && r.reason instanceof ApiError) {
          if (r.reason.code === "UNAUTHORIZED") {
            navigate("/login", { replace: true, state: { from: "/mypage" } });
            return;
          }
          if (r.reason.code === "USER_NOT_REGISTERED") {
            navigate("/signup", { replace: true, state: { from: "/mypage" } });
            return;
          }
        }
      }

      setMe(toLoaded(meResult, "会員情報"));
      if (profileResult.status === "fulfilled" && shoesResult.status === "fulfilled") {
        setFoot({ data: { profile: profileResult.value, shoes: shoesResult.value } });
      } else {
        const reason = profileResult.status === "rejected" ? profileResult.reason : (shoesResult as PromiseRejectedResult).reason;
        setFoot({ error: errorMessage("足の情報", reason) });
      }
      setListings(toLoaded(listingsResult, "出品した商品"));
      setOrders(toLoaded(ordersResult, "購入した商品"));
    })();
    return () => {
      active = false;
    };
  }, [navigate]);

  if (me === null) {
    return (
      <Page width="wide">
        <Loading />
      </Page>
    );
  }
  if ("error" in me) {
    return (
      <Page width="wide">
        <ErrorMessage>{me.error}</ErrorMessage>
      </Page>
    );
  }

  return (
    <Page width="wide">
      <h1 className="h1 mb-0">マイページ</h1>
      <p className="mypage-user">
        <strong className="mypage-nickname">{me.data.nickname}</strong> さん
      </p>

      <div className="mypage-sections">
        <Section
          title="足の情報"
          action={
            <Link to="/mypage/foot-profile" className="btn btn-secondary btn-sm">
              足の情報を編集
            </Link>
          }
        >
          <FootInfo foot={foot} />
        </Section>

        <Section title="出品した商品">
          <ListingsArea listings={listings} />
        </Section>

        <Section title="購入した商品">
          <OrdersArea orders={orders} />
        </Section>
      </div>
    </Page>
  );
}

function FootInfo({ foot }: { foot: Loaded<FootData> }) {
  if (foot === null) return <Loading />;
  if ("error" in foot) return <ErrorText>{foot.error}</ErrorText>;
  const { profile, shoes } = foot.data;
  // A-03 は未登録でも 404 にならず、値が null で返る（docs/05 3章）
  if (profile.foot_length === null) {
    return <p className="text text-secondary">足の情報がまだ登録されていません。登録すると、合うサイズで絞り込めます。</p>;
  }
  return (
    <table className="table mypage-foot-table">
      <tbody>
        <tr>
          <th>足長</th>
          <td>{profile.foot_length} cm</td>
        </tr>
        <tr>
          <th>足幅</th>
          <td>{profile.foot_width !== null ? FOOT_WIDTH_LABELS[profile.foot_width] : "—"}</td>
        </tr>
        <tr>
          <th>普段の靴</th>
          <td>{shoes.length > 0 ? shoes.map((s) => `${s.brand_name} ${s.size_label}`).join("、") : "—"}</td>
        </tr>
      </tbody>
    </table>
  );
}

function ListingsArea({ listings }: { listings: Loaded<MyListingsResponse> }) {
  if (listings === null) return <Loading />;
  if ("error" in listings) return <ErrorText>{listings.error}</ErrorText>;
  const { total, items } = listings.data;
  if (items.length === 0) {
    return (
      <p className="text text-secondary text-center mypage-empty">
        まだ出品していません。
        <Link to="/sell" className="link">
          出品する
        </Link>
      </p>
    );
  }
  const groups = groupListings(items);
  return (
    <div>
      <SubList title="出品中" count={groups.onSale.length}>
        {groups.onSale.map((item) => (
          <ItemRow
            key={item.listing_id}
            item={item}
            badge="出品中"
            tone="strong"
            action={
              <Link to={`/listings/${item.listing_id}/edit`} className="link">
                編集する
              </Link>
            }
          />
        ))}
      </SubList>
      <SubList title="取引中" count={groups.trading.length}>
        {groups.trading.map((item) => (
          <ItemRow
            key={item.listing_id}
            item={item}
            badge={item.order_status !== null ? ORDER_STATUS_LABELS[item.order_status] : "取引中"}
            tone="warn"
            action={
              item.order_id !== null && (
                <Link to={`/orders/${item.order_id}`} className="link">
                  取引画面へ
                </Link>
              )
            }
          />
        ))}
      </SubList>
      <SubList title="売れた" count={groups.sold.length}>
        {groups.sold.map((item) => (
          <ItemRow
            key={item.listing_id}
            item={item}
            badge="売れた"
            tone="closed"
            action={
              item.order_id !== null && (
                <Link to={`/orders/${item.order_id}`} className="link">
                  取引画面へ
                </Link>
              )
            }
          />
        ))}
      </SubList>
      <MoreNote total={total} shown={items.length} />
    </div>
  );
}

function OrdersArea({ orders }: { orders: Loaded<MyOrdersResponse> }) {
  if (orders === null) return <Loading />;
  if ("error" in orders) return <ErrorText>{orders.error}</ErrorText>;
  const { total, items } = orders.data;
  if (items.length === 0) return <p className="text text-secondary text-center mypage-empty">まだ購入した商品はありません。</p>;
  return (
    <div>
      <ul className="list">
        {items.map((item) => (
          <ItemRow
            key={item.order_id}
            item={item}
            badge={ORDER_STATUS_LABELS[item.order_status]}
            // 到着済みは終わった取引なので灰色、それ以外は進行中なので注意の色
            tone={item.order_status === "delivered" ? "closed" : "warn"}
            note={`購入日 ${formatDate(item.purchased_at)}`}
            action={
              <Link to={`/orders/${item.order_id}`} className="link">
                取引画面へ
              </Link>
            }
          />
        ))}
      </ul>
      <MoreNote total={total} shown={items.length} />
    </div>
  );
}

// 「出品中」などの小見出しと、その下の一覧。0件なら「なし」
function SubList({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return (
    <div className="mypage-sublist">
      <h3 className="h3 num">
        {title}（{count}件）
      </h3>
      {count === 0 ? <p className="note note-muted">なし</p> : <ul className="list">{children}</ul>}
    </div>
  );
}

// 商品1件分の行（写真・名前・サイズ・価格・状態・ボタン）
// tone はタグの色: strong（出品中）/ warn（取引中）/ closed（売れた・到着済み）（docs/11 S10-06）
function ItemRow({
  item,
  badge,
  tone,
  note,
  action,
}: {
  item: { brand_name: string; model_name: string; size_label: string; price: number; thumbnail_url: string | null };
  badge: string;
  tone: "strong" | "warn" | "closed";
  note?: string;
  action: ReactNode;
}) {
  return (
    <li className="list-row mypage-row">
      {item.thumbnail_url !== null ? (
        <img src={item.thumbnail_url} alt="商品の写真" className="photo photo-cover mypage-thumb" />
      ) : (
        <NoPhoto label="写真なし" className="mypage-thumb" />
      )}
      <div className="mypage-row-body">
        <div className="note">{item.brand_name}</div>
        <div className="list-row-title">{item.model_name}</div>
        <div className="mypage-row-sub num">
          サイズ {item.size_label} ／ ¥{item.price.toLocaleString()}
          {note !== undefined && <span> ／ {note}</span>}
        </div>
      </div>
      <div className="mypage-row-end">
        <span className={`tag tag-${tone}`}>{badge}</span>
        {action}
      </div>
    </li>
  );
}

function MoreNote({ total, shown }: { total: number; shown: number }) {
  if (total <= shown) return null;
  return (
    <p className="note mypage-more">
      新しい {shown} 件を表示しています（ほか {total - shown} 件）
    </p>
  );
}

// 白いカードの1まとまり。見出しの右に操作（action）を置ける
function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="panel">
      <div className="mypage-section-head">
        <h2 className="h2 mt-0 mb-0">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function ErrorText({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="error-text">
      {children}
    </p>
  );
}

function toLoaded<T>(result: PromiseSettledResult<T>, what: string): Loaded<T> {
  return result.status === "fulfilled" ? { data: result.value } : { error: errorMessage(what, result.reason) };
}

// 失敗したときの説明
function errorMessage(what: string, err: unknown) {
  if (err instanceof ApiError) return `${what}を読み込めませんでした（${err.message}）`;
  return `${what}を読み込めませんでした（予期しないエラー）`;
}

// "2026-12-02T09:30:00Z" → 日本時間の「2026/12/2」
function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo" });
}

export default MyPage;
