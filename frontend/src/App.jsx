
import { useEffect, useLayoutEffect } from "react";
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

import ChatbotPage from "./pages/ChatbotPage";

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

function ScrollToTop() {
  const { pathname, hash } = useLocation();

  useLayoutEffect(() => {
    if (hash) {
      requestAnimationFrame(() => {
        const target = document.getElementById(
          decodeURIComponent(hash.slice(1)),
        );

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
        <Route path="/" element={<LandingPage />} />

        <Route
          path="/explore"
          element={<Navigate to="/#explore" replace />}
        />

        <Route path="/grow" element={<GrowAssetsPage />} />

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

        {/* Dashboard and its sections */}
        <Route
          path="/dashboard/:tab?"
          element={
            <ProtectedRoute>
              <DashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/chatbot"
          element={
            <ProtectedRoute>
              <ChatbotPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/notifications"
          element={
            <ProtectedRoute>
              <NotificationsPage />
            </ProtectedRoute>
          }
        />

        {/* Property, service and professional details */}
        <Route path="/:type/:code" element={<DetailPage />} />

        {/* Listing feeds */}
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
