
import { useEffect } from "react";
import {
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";

import Header from "./components/Header";
import Footer from "./components/Footer";
import AuthProvider, { useAuth } from "./components/AuthProvider";
import UIProvider from "./components/UIProvider";

import {
  LoginPage,
  RegisterPage,
  ForgotPasswordPage,
  ResetPasswordPage,
} from "./pages/AuthPages";

import InterestRegistrationPage from "./pages/InterestRegistrationPage";
import RoadmapPage from "./pages/RoadmapPage";
import LandingPage from "./pages/LandingPage";
import GrowAssetsPage from "./pages/GrowAssetsPage";
import FeedPage from "./pages/FeedPage";
import DetailPage from "./pages/DetailPage";
import DashboardPage from "./pages/DashboardPage";
import NotificationsPage from "./pages/NotificationsPage";
import NotFound from "./pages/NotFound";
import ToolsHubPage from "./pages/ToolsHubPage";
import RecommendationsPage from "./pages/RecommendationsPage";
import AssistantPage from "./pages/AssistantPage";
import DocumentsPage from "./pages/DocumentsPage";
import EstimatorPage from "./pages/EstimatorPage";
import ProjectsPage from "./pages/ProjectsPage";
import ProjectDetailPage from "./pages/ProjectDetailPage";
import PaymentsPage from "./pages/PaymentsPage";
import PaymentResultPage from "./pages/PaymentResultPage";
import ReceiptPage from "./pages/ReceiptPage";
import VerifyEmailPage from "./pages/VerifyEmailPage";

function ScrollToTop() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      requestAnimationFrame(() => {
        const target = document.getElementById(hash.slice(1));

        target?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      });

      return;
    }

    window.scrollTo({
      top: 0,
      left: 0,
      behavior: "instant",
    });
  }, [pathname, hash]);

  return null;
}

function LoadingPage() {
  return (
    <main className="flex min-h-[60vh] items-center justify-center">
      <div className="text-center">
        <div className="mx-auto h-9 w-9 animate-spin rounded-full border-4 border-brand border-t-transparent" />
        <p className="mt-4 text-sm text-muted">
          Loading MagicProperty...
        </p>
      </div>
    </main>
  );
}

function ProtectedRoute({ children }) {
  const { user, booting } = useAuth();
  const location = useLocation();

  if (booting) {
    return <LoadingPage />;
  }

  if (!user) {
    return (
      <Navigate
        to="/login"
        state={{
          from: location.pathname + location.search,
        }}
        replace
      />
    );
  }

  return children;
}

function AppRoutes() {
  return (
    <>
      <ScrollToTop />

      <Header />

      <Routes>
        {/* Homepage with the embedded marketplace */}
        <Route path="/" element={<LandingPage />} />

        {/* Old Explore URL redirects to the homepage marketplace */}
        <Route
          path="/explore"
          element={<Navigate to="/#explore" replace />}
        />

        {/* Asset growth remains a separate page */}
        <Route path="/grow" element={<GrowAssetsPage />} />

        {/* Authentication */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/signup" element={<RegisterPage />} />

        <Route
          path="/register-interest"
          element={<InterestRegistrationPage />}
        />

        <Route path="/roadmap" element={<RoadmapPage />} />

        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />

        {/* Protected pages */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <DashboardPage />
            </ProtectedRoute>
          }
        />

        {/* BUG FIX: dashboard tabs (/dashboard/inquiries, /dashboard/saved ...) had no route and fell through to the detail page */}
        <Route
          path="/dashboard/:tab"
          element={
            <ProtectedRoute>
              <DashboardPage />
            </ProtectedRoute>
          }
        />
        {/* Toolkit modules */}
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/tools" element={<ToolsHubPage />} />
        <Route path="/recommendations" element={<RecommendationsPage />} />
        <Route path="/assistant" element={<ProtectedRoute><AssistantPage /></ProtectedRoute>} />
        <Route path="/documents" element={<ProtectedRoute><DocumentsPage /></ProtectedRoute>} />
        <Route path="/estimator" element={<ProtectedRoute><EstimatorPage /></ProtectedRoute>} />
        <Route path="/projects" element={<ProtectedRoute><ProjectsPage /></ProtectedRoute>} />
        <Route path="/projects/:id" element={<ProtectedRoute><ProjectDetailPage /></ProtectedRoute>} />
        <Route path="/payments" element={<ProtectedRoute><PaymentsPage /></ProtectedRoute>} />
        <Route path="/payments/result/:reference" element={<ProtectedRoute><PaymentResultPage /></ProtectedRoute>} />
        <Route path="/payments/:id/receipt" element={<ProtectedRoute><ReceiptPage /></ProtectedRoute>} />
        <Route
          path="/notifications"
          element={
            <ProtectedRoute>
              <NotificationsPage />
            </ProtectedRoute>
          }
        />

        {/* Individual listing detail pages */}
        <Route path="/:type/:code" element={<DetailPage />} />

        {/* Existing standalone category URLs remain available */}
        <Route path="/:type" element={<FeedPage />} />

        <Route path="*" element={<NotFound />} />
      </Routes>

      <Footer />
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <UIProvider>
        <AppRoutes />
      </UIProvider>
    </AuthProvider>
  );
}
