import { lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import { Spinner } from './components/ui';
import Home from './pages/Home';

// Route-level code splitting keeps the first load small (performance requirement).
const Catalog = lazy(() => import('./pages/Catalog'));
const ProductDetail = lazy(() => import('./pages/ProductDetail'));
const Shop = lazy(() => import('./pages/Shop'));
const Cart = lazy(() => import('./pages/Cart'));
const Checkout = lazy(() => import('./pages/Checkout'));
const CheckoutResult = lazy(() => import('./pages/CheckoutResult'));
const Orders = lazy(() => import('./pages/Orders'));
const OrderDetail = lazy(() => import('./pages/OrderDetail'));
const Deals = lazy(() => import('./pages/Deals'));
const Messages = lazy(() => import('./pages/Messages'));
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const Account = lazy(() => import('./pages/Account'));
const SellerDashboard = lazy(() => import('./pages/seller/Dashboard'));
const SellerProducts = lazy(() => import('./pages/seller/Products'));
const ProductForm = lazy(() => import('./pages/seller/ProductForm'));
const SellerOrders = lazy(() => import('./pages/seller/Orders'));
const SellerOffers = lazy(() => import('./pages/seller/Offers'));
const AdminDashboard = lazy(() => import('./pages/admin/Dashboard'));
const Saved = lazy(() => import('./pages/Saved'));
const Following = lazy(() => import('./pages/Following'));
const Together = lazy(() => import('./pages/Together'));
const NotFound = lazy(() => import('./pages/NotFound'));

const auth = (el, roles) => <ProtectedRoute roles={roles}>{el}</ProtectedRoute>;
const SELL = ['seller', 'admin'];

export default function App() {
  return (
    <Suspense fallback={<Spinner />}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="shop" element={<Catalog />} />
          <Route path="product/:slug" element={<ProductDetail />} />
          <Route path="shops/:id" element={<Shop />} />
          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
          <Route path="together/:id" element={<Together />} />

          <Route path="cart" element={auth(<Cart />)} />
          <Route path="checkout" element={auth(<Checkout />)} />
          <Route path="checkout/:result" element={auth(<CheckoutResult />)} />
          <Route path="orders" element={auth(<Orders />)} />
          <Route path="orders/:code" element={auth(<OrderDetail />)} />
          <Route path="deals" element={auth(<Deals />)} />
          <Route path="messages" element={auth(<Messages />)} />
          <Route path="account" element={auth(<Account />)} />
          <Route path="saved" element={auth(<Saved />)} />
          <Route path="following" element={auth(<Following />)} />

          <Route path="seller" element={auth(<SellerDashboard />, SELL)} />
          <Route path="seller/products" element={auth(<SellerProducts />, SELL)} />
          <Route path="seller/products/new" element={auth(<ProductForm />, SELL)} />
          <Route path="seller/products/:id" element={auth(<ProductForm />, SELL)} />
          <Route path="seller/orders" element={auth(<SellerOrders />, SELL)} />
          <Route path="seller/offers" element={auth(<SellerOffers />, SELL)} />
          <Route path="admin" element={auth(<AdminDashboard />, ['admin'])} />

          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
