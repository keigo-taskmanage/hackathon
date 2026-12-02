// S-03 モデル詳細
import { useParams } from "react-router-dom";

function ModelDetailPage() {
  const { modelId } = useParams(); // /models/3 なら "3"
  return (
    <div>
      <h1>モデル {modelId} の詳細</h1>
    </div>
  );
}

export default ModelDetailPage;
