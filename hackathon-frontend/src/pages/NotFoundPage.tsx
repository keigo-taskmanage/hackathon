// 存在しない URL のときに表示するページ
import { Link } from "react-router-dom";

function NotFoundPage() {
  return (
    <div>
      <h1>ページが見つかりません</h1>
      <Link to="/">ホームへ戻る</Link>
    </div>
  );
}

export default NotFoundPage;
