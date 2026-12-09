import { Routes, Route } from "react-router-dom";
import "./App.css";
import Header from "./components/Header";
import HomePage from "./pages/HomePage";
import SearchPage from "./pages/SearchPage";
import ModelDetailPage from "./pages/ModelDetailPage";
import ListingDetailPage from "./pages/ListingDetailPage";
import PurchasePage from "./pages/PurchasePage";
import SignupPage from "./pages/SignupPage";
import LoginPage from "./pages/LoginPage";
import MyPage from "./pages/MyPage";
import FootProfilePage from "./pages/FootProfilePage";
import SellModelPage from "./pages/SellModelPage";
import SellDetailsPage from "./pages/SellDetailsPage";
import SellDonePage from "./pages/SellDonePage";
import ListingEditPage from "./pages/ListingEditPage";
import OrderPage from "./pages/OrderPage";
import NotFoundPage from "./pages/NotFoundPage";

// URL とページの対応表
function App() {
  return (
    <>
      <Header /> {/* Routes の外に置いたものは全ページに出る */}
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/models/:modelId" element={<ModelDetailPage />} />
        <Route path="/listings/:listingId" element={<ListingDetailPage />} />
        <Route path="/listings/:listingId/purchase" element={<PurchasePage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/mypage" element={<MyPage />} />
        <Route path="/mypage/foot-profile" element={<FootProfilePage />} />
        <Route path="/sell" element={<SellModelPage />} />
        <Route path="/sell/details" element={<SellDetailsPage />} />
        <Route path="/sell/done/:listingId" element={<SellDonePage />} />
        <Route path="/listings/:listingId/edit" element={<ListingEditPage />} />
        <Route path="/orders/:orderId" element={<OrderPage />} />
        <Route path="*" element={<NotFoundPage />} /> {/* どれにも当てはまらないとき */}
      </Routes>
    </>
  );
}

export default App;
