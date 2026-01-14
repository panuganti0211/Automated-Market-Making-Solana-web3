// App.jsx - Updated version
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import PublicRoute from "./components/PublicRoute";

// Solana Wallet Providers
import {
  ConnectionProvider,
  WalletProvider,
} from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import {
  PhantomWalletAdapter,
  SolflareWalletAdapter,
} from "@solana/wallet-adapter-wallets";
import { useMemo } from "react";

// Network config
import { NETWORK } from "./config/network";

// Layouts
import UserLayout from "./components/user/UserLayout";

// Auth Pages
import Login from "./pages/Auth/Login";
import Signup from "./pages/Auth/Signup";

// Admin Pages

// User Pages
import UserDashboard from "./pages/user/Dashboard";
import Tokens from "./pages/user/Tokens";
import OnBoarding from "./pages/user/OnBoarding";
import Pairs from "./pages/user/Pairs";
import Reconciliation from "./pages/user/Reconciliation";
import Network from "./pages/user/Network";
import Rebalance from "./pages/user/Rebalance";
import MainWallet from "./pages/user/MainWallet";
import Raydium from "./pages/user/Raydium";
import HarvestedPoolsData from "./pages/user/HarvestedPoolsData";
import RebackData from "./pages/user/RebackData";
import DepositHistory from "./pages/user/DepositHistory";

import NotFound from "./pages/NotFound";
import "./App.css";
import AllUsers from "./pages/admin/AllUsers";
import AdminSettings from "./pages/admin/Settings";
import BundleBot from "./pages/admin/BundleBot";
import SingleBot from "./pages/admin/SingleBot";
import MultipleBot from "./pages/admin/MultipleBot";
import MultipleBundleBot from "./pages/admin/MultipleBundleBot";
import Useractivity from "./pages/admin/Useractivity";

const WalletConfig = ({ children }) => {
  const endpoint = useMemo(() => NETWORK.rpcUrl, []);

  const wallets = useMemo(
    () => [new PhantomWalletAdapter(), new SolflareWalletAdapter()],
    []
  );

  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>{children}</WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
};

const AppRoutes = () => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  return (
    <Routes>
      {/* Public Routes */}
      <Route
        path="/login"
        element={
          <PublicRoute>
            <Login />
          </PublicRoute>
        }
      />
      <Route
        path="/signup"
        element={
          <PublicRoute>
            <Signup />
          </PublicRoute>
        }
      />

      {/* All protected routes under UserLayout */}
      <Route
        path="/*"
        element={
          <ProtectedRoute>
            <UserLayout>
              <WalletConfig>
                <Routes>
                  {/* Common routes for both admin and subadmin */}
                  <Route
                    path="/"
                    element={<Navigate to="/network" replace />}
                  />
                  <Route path="/dashboard" element={<UserDashboard />} />
                  <Route path="/mainwallet" element={<MainWallet />} />
                  <Route path="/network" element={<Network />} />
                  <Route path="/tokens" element={<Tokens />} />
                  <Route path="/pairs" element={<Pairs />} />
                  <Route path="/onboarding" element={<OnBoarding />} />
                  <Route path="/reconciliation" element={<Reconciliation />} />
                  <Route path="/rebalance" element={<Rebalance />} />
                  <Route path="/raydium" element={<Raydium />} />
                  <Route
                    path="/harvested-pools"
                    element={<HarvestedPoolsData />}
                  />
                  <Route path="/reback-data" element={<RebackData />} />
                  <Route path="/deposit-history" element={<DepositHistory />} />

                  {/* Admin-only routes - protected with adminOnly */}
                  <Route
                    path="/users"
                    element={
                      <ProtectedRoute adminOnly>
                        <AllUsers />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/settings"
                    element={
                      <ProtectedRoute adminOnly>
                        <AdminSettings />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/useractivity"
                    element={
                      <ProtectedRoute adminOnly>
                        <Useractivity />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/singlebot"
                    element={
                      <ProtectedRoute adminOnly>
                        <SingleBot />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/multiplebot"
                    element={
                      <ProtectedRoute adminOnly>
                        <MultipleBot />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/bundlebot"
                    element={
                      <ProtectedRoute adminOnly>
                        <BundleBot />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/multiplebundlebot"
                    element={
                      <ProtectedRoute adminOnly>
                        <MultipleBundleBot />
                      </ProtectedRoute>
                    }
                  />

                  <Route path="*" element={<NotFound />} />
                </Routes>
              </WalletConfig>
            </UserLayout>
          </ProtectedRoute>
        }
      />

      {/* Default redirect to login for root path */}
      <Route path="/" element={<Navigate to="/login" replace />} />
    </Routes>
  );
};

function App() {
  return (
    <Router>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </Router>
  );
}

export default App;
