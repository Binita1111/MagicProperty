
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { useUI } from "./UIProvider";
import { useAuth } from "./AuthProvider";

import { initials } from "../lib/meta";

const ROLE_LABELS = {
  buyer: "Buyer",
  seller: "Seller / owner",
  provider: "Professional",
  admin: "Administrator",
};

export default function Header() {
  const { user, booting, logout } = useAuth();
  const { toast } = useUI();

  const location = useLocation();
  const navigate = useNavigate();

  const [accountOpen, setAccountOpen] = useState(false);

  const accountRef = useRef(null);

  const displayName = user
    ? (
        user.username ||
        `${user.first_name || ""} ${user.last_name || ""}`.trim() ||
        user.name ||
        user.email?.split("@")[0] ||
        "My account"
      )
    : "";

  const onAuthPage = [
    "/login",
    "/register",
    "/signup",
    "/forgot-password",
    "/reset-password",
  ].includes(location.pathname);

  const navItems = [
    {
      label: "Home",
      path: "/",
      active: location.pathname === "/",
    },
    {
      label: "Explore",
      path: "/explore",
      active:
        location.pathname === "/explore" ||
        ["/property", "/service", "/professional"].some((path) =>
          location.pathname.startsWith(path)
        ),
    },
    {
      label: "Toolkit",
      path: "/tools",
      active: [
        "/tools", "/recommendations", "/assistant", "/documents",
        "/estimator", "/projects", "/payments",
      ].some((path) => location.pathname === path || location.pathname.startsWith(path + "/")),
    },
    {
      label: "Grow Your Assets",
      path: "/grow",
      active: location.pathname === "/grow",
    },
    {
      label: "Roadmap",
      path: "/roadmap",
      active: location.pathname === "/roadmap",
    },
    {
      label: "Register Interest",
      path: "/register-interest",
      active: location.pathname === "/register-interest",
    },
  ];

  useEffect(() => {
    function handleOutsideClick(event) {
      if (
        accountRef.current &&
        !accountRef.current.contains(event.target)
      ) {
        setAccountOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, []);

  async function signOut() {
    try {
      await logout();

      setAccountOpen(false);

      toast?.("You have been logged out.", "success");

      navigate("/", { replace: true });
    } catch (error) {
      toast?.(
        error.message || "Unable to log out. Please try again.",
        "error"
      );
    }
  }

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white">
      <div className="mx-auto grid min-h-20 max-w-7xl grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 px-3 py-3 sm:px-6 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:gap-x-6 lg:py-0">

        {/* LOGO */}
        <Link
          to="/"
          className="min-w-0 justify-self-start whitespace-nowrap text-lg font-bold tracking-tight text-brand sm:text-2xl"
        >
          MagicProperty
        </Link>

        {/* NAVIGATION */}
        {!onAuthPage && (
          <div className="col-span-2 row-start-2 flex justify-center border-t border-line pt-3 lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:border-0 lg:pt-0">
            <nav
              aria-label="Main navigation"
              className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 sm:gap-x-5 lg:gap-x-6"
            >
              {navItems.map((item) => (
                <Link
                  key={item.path}
                  to={item.path}
                  aria-current={item.active ? "page" : undefined}
                  className={`whitespace-nowrap text-sm font-semibold transition-colors duration-200 ${
                    item.active
                      ? "text-brand"
                      : "text-muted hover:text-brand"
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
        )}

        {/* RIGHT SIDE: AUTH OR USER ACCOUNT */}
        <div className="col-start-2 row-start-1 flex shrink-0 items-center justify-self-end gap-1.5 sm:gap-3 lg:col-start-3 lg:translate-x-3">

          {!user ? (
            /* LOGGED-OUT OPTIONS */
            !booting && (
              <>
                <Link
                  to="/login"
                  className="whitespace-nowrap rounded-lg px-2 py-2 text-sm font-semibold text-brand transition hover:bg-brand-50 sm:px-3"
                >
                  Login
                </Link>

                <Link
                  to="/register"
                  className="btn btn-primary whitespace-nowrap"
                >
                  Sign Up
                </Link>
              </>
            )
          ) : (
            /* LOGGED-IN OPTIONS */
            <>
              {/* NOTIFICATIONS */}
              <Link
                to="/notifications"
                aria-label="Notifications"
                title="Notifications"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-line text-brand transition hover:bg-canvas"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="21"
                  height="21"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
                  <path d="M10 21h4" />
                </svg>
              </Link>

              {/* USER PROFILE */}
              <div className="relative" ref={accountRef}>
                <button
                  type="button"
                  onClick={() => setAccountOpen((open) => !open)}
                  className="flex items-center gap-2 rounded-full border border-line p-1.5 pr-3 transition hover:bg-canvas"
                  aria-label="Open account menu"
                  aria-expanded={accountOpen}
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">
                    {initials(displayName)}
                  </span>

                  <span className="hidden max-w-32 text-left sm:block">
                    <span className="block truncate text-sm font-semibold text-ink">
                      {displayName}
                    </span>

                    <span className="block text-xs text-muted">
                      {ROLE_LABELS[user.role] || user.role}
                    </span>
                  </span>

                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className={`transition-transform ${
                      accountOpen ? "rotate-180" : ""
                    }`}
                  >
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </button>

                {accountOpen && (
                  <div className="absolute right-0 top-full mt-2 w-56 rounded-xl border border-line bg-white p-2 shadow-lg">
                    <div className="border-b border-line px-3 py-2">
                      <p className="truncate text-sm font-semibold text-ink">
                        {displayName}
                      </p>

                      <p className="text-xs text-muted">
                        {ROLE_LABELS[user.role] || user.role}
                      </p>
                    </div>

                    <Link
                      to="/dashboard"
                      onClick={() => setAccountOpen(false)}
                      className="block rounded-lg px-3 py-2.5 text-sm hover:bg-canvas"
                    >
                      Dashboard
                    </Link>

                    <Link
                      to="/tools"
                      onClick={() => setAccountOpen(false)}
                      className="block rounded-lg px-3 py-2.5 text-sm hover:bg-canvas"
                    >
                      Toolkit
                    </Link>
                    <Link
                      to="/notifications"
                      onClick={() => setAccountOpen(false)}
                      className="block rounded-lg px-3 py-2.5 text-sm hover:bg-canvas"
                    >
                      Notifications
                    </Link>

                    <button
                      type="button"
                      onClick={signOut}
                      className="block w-full rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-red-700 hover:bg-red-50"
                    >
                      Log Out
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
