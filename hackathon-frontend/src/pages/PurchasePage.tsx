// S-05 購入確認
import { useParams } from "react-router-dom";

function PurchasePage() {
  const { listingId } = useParams();
  return (
    <div>
      <h1>購入確認（出品 {listingId}）</h1>
    </div>
  );
}

export default PurchasePage;
