import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";
import { lazy, Suspense, useEffect } from "react";
import { useAuth } from "./context/AuthContext";
import { CategoriesProvider } from "./context/CategoriesContext";
import { StoreSettingsProvider } from "./context/StoreSettingsContext";

// Layout & utility components (eager — used on every page load)
import Navbar from "./components/layout/Navbar";
import Footer from "./components/layout/Footer";
import AccountLayout from "./components/layout/AccountLayout";
import DashboardLayout from "./components/layout/DashboardLayout";
import SupportWidget from "./components/support/SupportWidget";
import B2BGuard from "./components/B2BGuard";

// Public pages (lazy)
const Home = lazy(() => import("./pages/Home"));
const CategoryPage = lazy(() => import("./pages/CategoryPage"));
const SubcategoryPage = lazy(() => import("./pages/SubcategoryPage"));
const ProductDetail = lazy(() => import("./pages/ProductDetail"));
const PaymentSuccess = lazy(() => import("./pages/PaymentSuccess"));
const OrderTrack = lazy(() => import("./pages/OrderTrack"));
const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const AdminLogin = lazy(() => import("./pages/AdminLogin"));
const Cart = lazy(() => import("./pages/Cart"));
const Checkout = lazy(() => import("./pages/Checkout"));
const VerifyEmail = lazy(() => import("./pages/VerifyEmail"));
const About = lazy(() => import("./pages/About"));
const Contact = lazy(() => import("./pages/Contact"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Privacy = lazy(() => import("./pages/Privacy"));
const Terms = lazy(() => import("./pages/Terms"));

// Account pages (lazy)
const ProfilePage = lazy(() => import("./pages/account/ProfilePage"));
const OrdersPage = lazy(() => import("./pages/account/OrdersPage"));
const OrderDetailPage = lazy(() => import("./pages/account/OrderDetailPage"));
const AddressesPage = lazy(() => import("./pages/account/AddressesPage"));
const ChangePasswordPage = lazy(
  () => import("./pages/account/ChangePasswordPage"),
);
const WishlistPage = lazy(() => import("./pages/account/WishlistPage"));
const WalletPage = lazy(() => import("./pages/account/WalletPage"));
const ReturnsPage = lazy(() => import("./pages/account/ReturnsPage"));
const LoyaltyPage = lazy(() => import("./pages/account/LoyaltyPage"));

// B2B-only account pages (lazy). Access is gated by B2BGuard and by the
// backend's `requireB2B` middleware.
const NewProductsPage = lazy(
  () => import("./pages/account/b2b/NewProductsPage"),
);
const EnquiriesListPage = lazy(
  () => import("./pages/account/b2b/EnquiriesListPage"),
);
const NewEnquiryPage = lazy(() => import("./pages/account/b2b/NewEnquiryPage"));
const EnquiryDetailPage = lazy(
  () => import("./pages/account/b2b/EnquiryDetailPage"),
);
const AnnouncementsPage = lazy(
  () => import("./pages/account/b2b/AnnouncementsPage"),
);
const AccountManagerPage = lazy(
  () => import("./pages/account/b2b/AccountManagerPage"),
);

// Dashboard pages (lazy)
const DashboardHome = lazy(() => import("./pages/dashboard/DashboardHome"));
const ProductsModule = lazy(() => import("./pages/dashboard/ProductsModule"));
const AddEditProduct = lazy(() => import("./pages/dashboard/AddEditProduct"));
const UsersModule = lazy(() => import("./pages/dashboard/UsersModule"));
const OrdersModule = lazy(() => import("./pages/dashboard/OrdersModule"));
const OrderDetailAdmin = lazy(
  () => import("./pages/dashboard/OrderDetailAdmin"),
);
const CategoriesModule = lazy(
  () => import("./pages/dashboard/CategoriesModule"),
);
const FeaturesModule = lazy(() => import("./pages/dashboard/FeaturesModule"));
const UnitsModule = lazy(() => import("./pages/dashboard/UnitsModule"));
const OffersModule = lazy(() => import("./pages/dashboard/OffersModule"));
const SettingsModule = lazy(() => import("./pages/dashboard/SettingsModule"));
const AnalyticsModule = lazy(() => import("./pages/dashboard/AnalyticsModule"));
const ReviewsModule = lazy(() => import("./pages/dashboard/ReviewsModule"));
const SupportModule = lazy(() => import("./pages/dashboard/SupportModule"));
const ReturnsModule = lazy(() => import("./pages/dashboard/ReturnsModule"));
const WalletModule = lazy(() => import("./pages/dashboard/WalletModule"));
const LoyaltyModule = lazy(() => import("./pages/dashboard/LoyaltyModule"));
const EnquiriesModule = lazy(() => import("./pages/dashboard/EnquiriesModule"));
const AnnouncementsModule = lazy(
  () => import("./pages/dashboard/AnnouncementsModule"),
);

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function PublicLayout({ children }) {
  return (
    <div className="flex flex-col min-h-screen">
      <Navbar />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  );
}

function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/admin/login" replace />;
  const INTERNAL_ROLES = ["admin", "editor"];
  if (!INTERNAL_ROLES.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

function RedirectIfAuth({ children }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) {
    const dest = ["admin", "editor"].includes(user.role) ? "/dashboard" : "/";
    return <Navigate to={dest} replace />;
  }
  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <CategoriesProvider>
        <StoreSettingsProvider>
          <ScrollToTop />
          <Suspense
            fallback={
              <div className="flex justify-center items-center min-h-[60vh]">
                <div className="animate-spin h-8 w-8 border-4 border-brand-blue border-t-transparent rounded-full" />
              </div>
            }
          >
            <Routes>
              {/* Public routes */}
              <Route
                path="/"
                element={
                  <PublicLayout>
                    <Home />
                  </PublicLayout>
                }
              />
              <Route
                path="/category/:slug"
                element={
                  <PublicLayout>
                    <CategoryPage />
                  </PublicLayout>
                }
              />
              <Route
                path="/subcategory/:slug"
                element={
                  <PublicLayout>
                    <SubcategoryPage />
                  </PublicLayout>
                }
              />
              <Route
                path="/product/:slug"
                element={
                  <PublicLayout>
                    <ProductDetail />
                  </PublicLayout>
                }
              />
              <Route
                path="/payment/success"
                element={
                  <PublicLayout>
                    <PaymentSuccess />
                  </PublicLayout>
                }
              />
              <Route
                path="/order/track"
                element={
                  <PublicLayout>
                    <OrderTrack />
                  </PublicLayout>
                }
              />
              <Route
                path="/login"
                element={
                  <RedirectIfAuth>
                    <Login />
                  </RedirectIfAuth>
                }
              />
              <Route
                path="/register"
                element={
                  <RedirectIfAuth>
                    <Register />
                  </RedirectIfAuth>
                }
              />
              <Route
                path="/admin/login"
                element={
                  <RedirectIfAuth>
                    <AdminLogin />
                  </RedirectIfAuth>
                }
              />
              <Route path="/verify-email" element={<VerifyEmail />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route
                path="/cart"
                element={
                  <PublicLayout>
                    <Cart />
                  </PublicLayout>
                }
              />
              <Route
                path="/checkout"
                element={
                  <PublicLayout>
                    <Checkout />
                  </PublicLayout>
                }
              />
              <Route
                path="/about"
                element={
                  <PublicLayout>
                    <About />
                  </PublicLayout>
                }
              />
              <Route
                path="/contact"
                element={
                  <PublicLayout>
                    <Contact />
                  </PublicLayout>
                }
              />
              <Route
                path="/privacy"
                element={
                  <PublicLayout>
                    <Privacy />
                  </PublicLayout>
                }
              />
              <Route
                path="/terms"
                element={
                  <PublicLayout>
                    <Terms />
                  </PublicLayout>
                }
              />

              {/* Customer account routes */}
              <Route
                path="/account"
                element={
                  <RequireAuth>
                    <PublicLayout>
                      <AccountLayout />
                    </PublicLayout>
                  </RequireAuth>
                }
              >
                <Route index element={<ProfilePage />} />
                <Route path="orders" element={<OrdersPage />} />
                <Route path="orders/:id" element={<OrderDetailPage />} />
                <Route path="wishlist" element={<WishlistPage />} />
                <Route path="addresses" element={<AddressesPage />} />
                <Route path="wallet" element={<WalletPage />} />
                <Route path="returns" element={<ReturnsPage />} />
                <Route path="loyalty" element={<LoyaltyPage />} />
                <Route
                  path="change-password"
                  element={<ChangePasswordPage />}
                />
                {/* B2B-only pages — guarded both by B2BGuard (UX) and requireB2B middleware (auth) */}
                <Route
                  path="new-products"
                  element={
                    <B2BGuard>
                      <NewProductsPage />
                    </B2BGuard>
                  }
                />
                <Route
                  path="enquiries"
                  element={
                    <B2BGuard>
                      <EnquiriesListPage />
                    </B2BGuard>
                  }
                />
                <Route
                  path="enquiries/new"
                  element={
                    <B2BGuard>
                      <NewEnquiryPage />
                    </B2BGuard>
                  }
                />
                <Route
                  path="enquiries/:id"
                  element={
                    <B2BGuard>
                      <EnquiryDetailPage />
                    </B2BGuard>
                  }
                />
                <Route
                  path="announcements"
                  element={
                    <B2BGuard>
                      <AnnouncementsPage />
                    </B2BGuard>
                  }
                />
                <Route
                  path="account-manager"
                  element={
                    <B2BGuard>
                      <AccountManagerPage />
                    </B2BGuard>
                  }
                />
              </Route>

              {/* Protected dashboard routes */}
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <DashboardLayout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<DashboardHome />} />
                <Route path="products" element={<ProductsModule />} />
                <Route path="products/new" element={<AddEditProduct />} />
                <Route path="products/:id/edit" element={<AddEditProduct />} />
                <Route path="orders" element={<OrdersModule />} />
                <Route path="orders/:id" element={<OrderDetailAdmin />} />
                <Route path="users" element={<UsersModule />} />
                <Route path="categories" element={<CategoriesModule />} />
                <Route path="features" element={<FeaturesModule />} />
                <Route path="units" element={<UnitsModule />} />
                <Route path="offers" element={<OffersModule />} />
                <Route path="analytics" element={<AnalyticsModule />} />
                <Route path="reviews" element={<ReviewsModule />} />
                <Route path="support" element={<SupportModule />} />
                <Route path="returns" element={<ReturnsModule />} />
                <Route path="wallets" element={<WalletModule />} />
                <Route path="loyalty" element={<LoyaltyModule />} />
                <Route path="enquiries" element={<EnquiriesModule />} />
                <Route path="announcements" element={<AnnouncementsModule />} />
                <Route path="settings" element={<SettingsModule />} />
              </Route>

              {/* Fallback */}
              <Route
                path="*"
                element={
                  <PublicLayout>
                    <NotFound />
                  </PublicLayout>
                }
              />
            </Routes>
          </Suspense>
          <SupportWidget />
        </StoreSettingsProvider>
      </CategoriesProvider>
    </BrowserRouter>
  );
}
