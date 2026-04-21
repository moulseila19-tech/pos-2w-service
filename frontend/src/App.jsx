import React from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext.jsx'
import { SyncProvider } from './context/SyncContext.jsx'
import MainLayout from './components/common/MainLayout.jsx'
import StoreLayout from './layouts/StoreLayout.jsx'
import LoginPage from './pages/LoginPage.jsx'
import DashboardPage from './pages/DashboardPage.jsx'
import SalesPage from './pages/SalesPage.jsx'
import OrdersPage from './pages/OrdersPage.jsx'
import InventoryPage from './pages/InventoryPage.jsx'
import CustomersPage from './pages/CustomersPage.jsx'
import ReportsPage from './pages/ReportsPage.jsx'
import StorePage from './pages/store/StorePage.jsx'
import CheckoutPage from './pages/store/CheckoutPage.jsx'
import ConfirmationPage from './pages/store/ConfirmationPage.jsx'

function ProtectedRoute({ children }) {
  const { isAuthenticated } = useAuth()
  return isAuthenticated ? children : <Navigate to="/login" replace />
}

export default function App() {
  return (
    <AuthProvider>
      <SyncProvider>
        <Routes>
          {/* Public store — no auth required */}
          <Route path="/store" element={<StoreLayout />}>
            <Route index element={<StorePage />} />
            <Route path="checkout" element={<CheckoutPage />} />
            <Route path="confirmation" element={<ConfirmationPage />} />
          </Route>

          {/* Staff app — auth required */}
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <MainLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="sales" element={<SalesPage />} />
            <Route path="orders" element={<OrdersPage />} />
            <Route path="inventory" element={<InventoryPage />} />
            <Route path="customers" element={<CustomersPage />} />
            <Route path="reports" element={<ReportsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </SyncProvider>
    </AuthProvider>
  )
}
