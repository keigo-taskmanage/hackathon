// 存在しない URL のときに表示するページ
import { BackLink, Page } from "../components/ui";

function NotFoundPage() {
  return (
    <Page width="form">
      <div className="panel done-panel">
        <h1 className="h1 mb-0">ページが見つかりません</h1>
        <BackLink to="/">ホームへ戻る</BackLink>
      </div>
    </Page>
  );
}

export default NotFoundPage;
