import React from 'react'
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { UserProvider, useUser } from './context/UserContext'
import ErrorBoundary from './components/ErrorBoundary'
import Login from './pages/auth/Login'
import Dashboard from './pages/dashboard/Dashboard'
import Orders from './pages/orders/Orders'
import OrderView from './pages/orders/OrderView'
import Users from './pages/users/Users'
import Customers from './pages/customers/Customers'
import Campaigns from './pages/campaigns/Campaigns'
import Profile from './pages/profile/Profile'
import Products from './pages/products/Products'
import Promos from './pages/promos/Promos'
import Tickets from './pages/tickets/Tickets'
import Banners from './pages/banners/Banners'
import Notifications from './pages/notifications/Notifications'
import Draws from './pages/draws/Draws'
import NotFound from './pages/notfound/NotFound'
import Settings from './pages/settings/Settings'
import { isTokenExpired } from './utils/session'
import { canOpenPath, homePathFor } from './utils/roles'
import NoAccess from './pages/notfound/NoAccess'

// Public legal pages are static files in public/<slug>/index.html. If the web
// server hands /<slug> to the admin app instead, load the static file.
const LEGAL_PAGES = ['privacy-policy', 'terms', 'delete-account']
const StaticPage = ({ slug }) => {
  React.useEffect(() => {
    window.location.replace(`/${slug}/index.html`)
  }, [slug])
  return null
}

// Protected Route Component
const ProtectedRoute = ({ children }) => {
  const token = localStorage.getItem('token');
  const location = useLocation();
  const { user } = useUser();

  if (!token) {
    return <Navigate to="/signin" replace />;
  }
  // A sign-in past its expiry (7 days without use): sign in again (the login page clears it).
  if (isTokenExpired(token)) {
    return <Navigate to="/login?session=expired" replace />;
  }
  // Manager and staff open only the sections their account was given (the
  // server refuses the rest). Overview without access → their first page.
  const current = user || undefined;
  if (!canOpenPath(location.pathname, current)) {
    if (['/dashboard', '/home'].includes(location.pathname)) {
      return <Navigate to={homePathFor(current)} replace />;
    }
    return <NoAccess />;
  }

  return children;
};

function App() {
  return (
    <ErrorBoundary>
      <UserProvider>
        <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <Routes>
            {/* Auth Routes */}
            <Route path="/" element={<Login />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signin" element={<Login />} />
            {/* No public sign-up: admins are added from Admin Users */}
            <Route path="/signup" element={<Navigate to="/login" replace />} />
            {LEGAL_PAGES.map((slug) => (
              <Route key={slug} path={`/${slug}`} element={<StaticPage slug={slug} />} />
            ))}
            
            {/* Protected Routes */}
            <Route path="/dashboard" element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            } />
            <Route path="/home" element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            } />
            <Route path="/orders" element={
              <ProtectedRoute>
                <Orders />
              </ProtectedRoute>
            } />
            <Route path="/orders/:id" element={
              <ProtectedRoute>
                <OrderView />
              </ProtectedRoute>
            } />

            <Route path="/users" element={
              <ProtectedRoute>
                <Users />
              </ProtectedRoute>
            } />
            <Route path="/customers" element={
              <ProtectedRoute>
                <Customers />
              </ProtectedRoute>
            } />
            <Route path="/campaigns" element={
              <ProtectedRoute>
                <Campaigns />
              </ProtectedRoute>
            } />
            <Route path="/products" element={
              <ProtectedRoute>
                <Products />
              </ProtectedRoute>
            } />
            <Route path="/promos" element={
              <ProtectedRoute>
                <Promos />
              </ProtectedRoute>
            } />
            <Route path="/tickets" element={
              <ProtectedRoute>
                <Tickets />
              </ProtectedRoute>
            } />
            <Route path="/banners" element={
              <ProtectedRoute>
                <Banners />
              </ProtectedRoute>
            } />
            <Route path="/notifications" element={
              <ProtectedRoute>
                <Notifications />
              </ProtectedRoute>
            } />
            <Route path="/draws" element={
              <ProtectedRoute>
                <Draws />
              </ProtectedRoute>
            } />
            <Route path="/profile" element={
              <ProtectedRoute>
                <Profile />
              </ProtectedRoute>
            } />
            <Route path="/settings" element={
              <ProtectedRoute>
                <Settings />
              </ProtectedRoute>
            } />
            <Route path="*" element={
              <ProtectedRoute>
                <NotFound />
              </ProtectedRoute>
            } />
          </Routes>
        </Router>
      </UserProvider>
    </ErrorBoundary>
  );
}

export default App


//test