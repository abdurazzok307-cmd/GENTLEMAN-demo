import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import StoreLayout from './layouts/StoreLayout';
import { RequireStaff } from './layouts/DashboardLayout';
import Home from './pages/store/Home';
import Catalog from './pages/store/Catalog';
import ProductPage, { ProductWindow } from './pages/store/ProductDetails';
import Cart from './pages/store/Cart';
import Stylist from './pages/store/Stylist';
import Checkout, { OrderSuccess } from './pages/store/Checkout';
import { CustomerSettings, Favorites, Login, NotFound, OrderDetails, Orders, Profile } from './pages/store/Account';
import { CustomerDetailPage, CustomersPage, OrderDetailPage, OrdersPage, ProductsPage, StaffLogin } from './pages/admin/Shared';
import { AdminDashboard, CategoriesPage, InventoryPage, ProductForm, StoreSettingsPage } from './pages/admin/Admin';
import { StaffSettings } from './pages/admin/Shared';
import { ActivityLogs, AdminManagement, Analytics, AnalyticsScope, Overview, SalesReports, SystemOverview } from './pages/super/Super';

export default function App() {
  const location = useLocation();
  // A product opened from a list carries the page it came from as "background":
  // that page keeps rendering underneath and the product is shown in a window on top.
  const background = location.state?.background;
  return (
    <>
    <Routes location={background || location}>
      {/* Storefront — public browsing; checkout and account need a CUSTOMER session */}
      <Route element={<StoreLayout />}>
        <Route index element={<Home />} />
        <Route path="catalog" element={<Catalog />} />
        <Route path="product/:slug" element={<ProductPage />} />
        <Route path="cart" element={<Cart />} />
        <Route path="stylist" element={<Stylist />} />
        <Route path="checkout" element={<Checkout />} />
        <Route path="order-success/:id" element={<OrderSuccess />} />
        <Route path="favorites" element={<Favorites />} />
        <Route path="login" element={<Login />} />
        <Route path="account" element={<Profile />} />
        <Route path="account/orders" element={<Orders />} />
        <Route path="account/settings" element={<CustomerSettings />} />
        <Route path="account/orders/:id" element={<OrderDetails />} />
        <Route path="*" element={<NotFound />} />
      </Route>

      <Route path="staff/login" element={<StaffLogin />} />

      {/* ADMIN dashboard — daily store management */}
      <Route path="admin" element={<RequireStaff role="ADMIN" />}>
        <Route index element={<AdminDashboard />} />
        <Route path="products" element={<ProductsPage />} />
        <Route path="products/new" element={<ProductForm />} />
        <Route path="products/:id/edit" element={<ProductForm />} />
        <Route path="categories" element={<CategoriesPage />} />
        <Route path="orders" element={<OrdersPage />} />
        <Route path="orders/:id" element={<OrderDetailPage />} />
        <Route path="customers" element={<CustomersPage />} />
        <Route path="customers/:id" element={<CustomerDetailPage />} />
        <Route path="inventory" element={<InventoryPage />} />
        <Route path="store" element={<StoreSettingsPage />} />
        <Route path="settings" element={<StaffSettings />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Route>

      {/* SUPER_ADMIN dashboard — analytics + admin management, read-only store data */}
      <Route path="super" element={<RequireStaff role="SUPER_ADMIN" />}>
        <Route element={<AnalyticsScope />}>
          <Route index element={<Overview />} />
          <Route path="analytics" element={<Analytics />} />
          <Route path="reports" element={<SalesReports />} />
        </Route>
        <Route path="products" element={<ProductsPage readOnly />} />
        <Route path="orders" element={<OrdersPage />} />
        <Route path="orders/:id" element={<OrderDetailPage readOnly />} />
        <Route path="customers" element={<CustomersPage />} />
        <Route path="customers/:id" element={<CustomerDetailPage />} />
        <Route path="admins" element={<AdminManagement />} />
        <Route path="activity" element={<ActivityLogs />} />
        <Route path="system" element={<SystemOverview />} />
        <Route path="settings" element={<StaffSettings />} />
        <Route path="*" element={<Navigate to="/super" replace />} />
      </Route>
    </Routes>
    {background && (
      <Routes>
        <Route path="product/:slug" element={<ProductWindow />} />
        <Route path="*" element={null} />
      </Routes>
    )}
    </>
  );
}
