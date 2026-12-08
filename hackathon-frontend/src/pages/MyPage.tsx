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
      <div style={pageStyle}>
        <p>読み込み中…</p>
      </div>
    );
  }
  if ("error" in me) {
    return (
      <div style={pageStyle}>
        <p role="alert">{me.error}</p>
      </div>
    );
  }

  return (
    <div style={pageStyle}>
      <h1 style={{ marginBottom: "4px" }}>マイページ</h1>
      <p style={{ margin: 0, color: "#666" }}>
        <strong style={{ color: "#222", fontSize: "1.2em" }}>{me.data.nickname}</strong> さん
      </p>

      <Section title="足の情報">
        <FootInfo foot={foot} />
        <Link to="/mypage/foot-profile" style={linkButtonStyle}>
          足の情報を編集
        </Link>
      </Section>

      <Section title="出品した商品">
        <ListingsArea listings={listings} />
      </Section>

      <Section title="購入した商品">
        <OrdersArea orders={orders} />
      </Section>
    </div>
  );
}

function FootInfo({ foot }: { foot: Loaded<FootData> }) {
  if (foot === null) return <p>読み込み中…</p>;
  if ("error" in foot) return <ErrorText>{foot.error}</ErrorText>;
  const { profile, shoes } = foot.data;
  // A-03 は未登録でも 404 にならず、値が null で返る（docs/05 3章）
  if (profile.foot_length === null) {
    return <p>足の情報がまだ登録されていません。登録すると、合うサイズで絞り込めます。</p>;
  }
  return (
    <dl style={dlStyle}>
      <dt>足長</dt>
      <dd style={{ margin: 0 }}>{profile.foot_length} cm</dd>
      <dt>足幅</dt>
      <dd style={{ margin: 0 }}>{profile.foot_width !== null ? FOOT_WIDTH_LABELS[profile.foot_width] : "—"}</dd>
      <dt>普段の靴</dt>
      <dd style={{ margin: 0 }}>{shoes.length > 0 ? shoes.map((s) => `${s.brand_name} ${s.size_label}`).join("、") : "—"}</dd>
    </dl>
  );
}

function ListingsArea({ listings }: { listings: Loaded<MyListingsResponse> }) {
  if (listings === null) return <p>読み込み中…</p>;
  if ("error" in listings) return <ErrorText>{listings.error}</ErrorText>;
  const { total, items } = listings.data;
  if (items.length === 0) {
    return (
      <p>
        まだ出品していません。<Link to="/sell">出品する</Link>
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
            action={<Link to={`/listings/${item.listing_id}/edit`}>編集する</Link>}
          />
        ))}
      </SubList>
      <SubList title="取引中" count={groups.trading.length}>
        {groups.trading.map((item) => (
          <ItemRow
            key={item.listing_id}
            item={item}
            badge={item.order_status !== null ? ORDER_STATUS_LABELS[item.order_status] : "取引中"}
            action={item.order_id !== null && <Link to={`/orders/${item.order_id}`}>取引画面へ</Link>}
          />
        ))}
      </SubList>
      <SubList title="売れた" count={groups.sold.length}>
        {groups.sold.map((item) => (
          <ItemRow
            key={item.listing_id}
            item={item}
            badge="売れた"
            action={item.order_id !== null && <Link to={`/orders/${item.order_id}`}>取引画面へ</Link>}
          />
        ))}
      </SubList>
      <MoreNote total={total} shown={items.length} />
    </div>
  );
}

function OrdersArea({ orders }: { orders: Loaded<MyOrdersResponse> }) {
  if (orders === null) return <p>読み込み中…</p>;
  if ("error" in orders) return <ErrorText>{orders.error}</ErrorText>;
  const { total, items } = orders.data;
  if (items.length === 0) return <p>まだ購入した商品はありません。</p>;
  return (
    <div>
      <ul style={listStyle}>
        {items.map((item) => (
          <ItemRow
            key={item.order_id}
            item={item}
            badge={ORDER_STATUS_LABELS[item.order_status]}
            note={`購入日 ${formatDate(item.purchased_at)}`}
            action={<Link to={`/orders/${item.order_id}`}>取引画面へ</Link>}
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
    <div style={{ marginBottom: "16px" }}>
      <h3 style={{ margin: "8px 0" }}>
        {title}（{count}件）
      </h3>
      {count === 0 ? <p style={{ color: "#888", margin: 0 }}>なし</p> : <ul style={listStyle}>{children}</ul>}
    </div>
  );
}

// 商品1件分の行（写真・名前・サイズ・価格・状態・ボタン）
function ItemRow({
  item,
  badge,
  note,
  action,
}: {
  item: { brand_name: string; model_name: string; size_label: string; price: number; thumbnail_url: string | null };
  badge: string;
  note?: string;
  action: ReactNode;
}) {
  return (
    <li style={rowStyle}>
      {item.thumbnail_url !== null ? (
        <img src={item.thumbnail_url} alt="商品の写真" style={thumbStyle} />
      ) : (
        <div style={{ ...thumbStyle, ...noThumbStyle }}>写真なし</div>
      )}
      <div style={{ flex: 1 }}>
        <div style={{ color: "#666", fontSize: "0.85em" }}>{item.brand_name}</div>
        <div style={{ fontWeight: "bold" }}>{item.model_name}</div>
        <div style={{ fontSize: "0.9em" }}>
          サイズ {item.size_label} ／ ¥{item.price.toLocaleString()}
          {note !== undefined && <span style={{ color: "#666" }}> ／ {note}</span>}
        </div>
      </div>
      <span style={badgeStyle}>{badge}</span>
      <div style={{ minWidth: "90px", textAlign: "right" }}>{action}</div>
    </li>
  );
}

function MoreNote({ total, shown }: { total: number; shown: number }) {
  if (total <= shown) return null;
  return (
    <p style={{ color: "#666", fontSize: "0.9em" }}>
      新しい {shown} 件を表示しています（ほか {total - shown} 件）
    </p>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section style={{ marginTop: "24px" }}>
      <h2 style={{ borderBottom: "1px solid #ddd", paddingBottom: "4px" }}>{title}</h2>
      {children}
    </section>
  );
}

function ErrorText({ children }: { children: ReactNode }) {
  return (
    <p role="alert" style={{ color: "#c62828" }}>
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

const pageStyle = { maxWidth: "720px", margin: "0 auto", padding: "16px" };
const listStyle = { listStyle: "none", padding: 0, margin: 0 };
const rowStyle = { display: "flex", alignItems: "center", gap: "12px", padding: "8px 0", borderBottom: "1px solid #eee" };
const thumbStyle = { width: "64px", height: "64px", objectFit: "cover" as const, borderRadius: "6px", flexShrink: 0 };
const noThumbStyle = {
  background: "#eee",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  color: "#888",
  fontSize: "0.8em",
};
const badgeStyle = {
  fontSize: "0.8em",
  padding: "2px 8px",
  borderRadius: "999px",
  background: "#e8f5e9",
  color: "#2e7d32",
  whiteSpace: "nowrap" as const,
};
const dlStyle = { display: "grid", gridTemplateColumns: "auto 1fr", gap: "4px 16px", margin: "0 0 12px" };
const linkButtonStyle = {
  display: "inline-block",
  padding: "6px 14px",
  border: "1px solid #4caf50",
  borderRadius: "6px",
  color: "#2e7d32",
  textDecoration: "none",
};

export default MyPage;
