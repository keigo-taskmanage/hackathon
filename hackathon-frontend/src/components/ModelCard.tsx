// 商品カード（ホームや検索結果で使い回す部品）
import { Link } from "react-router-dom";

type Props = {
  modelId: number;
  name: string;
};

function ModelCard({ modelId, name }: Props) {
  return (
    <Link to={`/models/${modelId}`}>
      <div>{name}</div>
    </Link>
  );
}

export default ModelCard;
