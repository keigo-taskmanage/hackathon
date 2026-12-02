// S-04 出品詳細
import { Link, useParams } from "react-router-dom";

function ListingDetailPage() {
  const { listingId } = useParams();
  return (
    <div>
      <h1>出品 {listingId} の詳細</h1>
      <Link to={`/listings/${listingId}/purchase`}>購入する</Link>
    </div>
  );
}

export default ListingDetailPage;
