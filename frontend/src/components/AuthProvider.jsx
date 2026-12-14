
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import * as api from "../lib/api";

/**
 * Authentication state.
 *
 * user     = /auth/me/ response
 * provider = professional profile
 * unread   = unread notification count
 */

const Ctx = createContext(null);

export function useAuth() {
  const value = useContext(Ctx);

  if (!value) {
    throw new Error("useAuth must be used inside <AuthProvider>");
  }

  return value;
}

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [provider, setProvider] = useState(null);
  const [unread, setUnread] = useState(0);
  const [booting, setBooting] = useState(api.hasSession());

  // Load professional profile for provider/admin accounts.
  const loadProvider = useCallback(async (currentUser) => {
    if (
      currentUser?.role !== "provider" &&
      currentUser?.role !== "admin"
    ) {
      setProvider(null);
      return null;
    }

    try {
      const profile = await api.myProvider();
      setProvider(profile);
      return profile;
    } catch {
      setProvider(null);
      return null;
    }
  }, []);

  // Refresh notification count.
  const refreshUnread = useCallback(async () => {
    if (!api.hasSession()) return;

    try {
      setUnread(await api.getUnreadCount());
    } catch {
      // Ignore notification errors.
    }
  }, []);

  // Load logged-in user and related data.
  const signIn = useCallback(async () => {
    const currentUser = await api.getMe();

    setUser(currentUser);

    await loadProvider(currentUser);

    api.getUnreadCount()
      .then(setUnread)
      .catch(() => {});

    return currentUser;
  }, [loadProvider]);

  // Restore saved session on page load.
  useEffect(() => {
    if (!api.hasSession()) {
      setBooting(false);
      return;
    }

    signIn()
      .catch(() => {
        api.clearTokens();
        setUser(null);
        setProvider(null);
        setUnread(0);
      })
      .finally(() => setBooting(false));
  }, [signIn]);

  // Handle expired or revoked sessions.
  useEffect(() => {
    return api.onSessionLost(() => {
      setUser(null);
      setProvider(null);
      setUnread(0);
      setBooting(false);
    });
  }, []);

  // Keep notification badge updated.
  useEffect(() => {
    if (!user) return;

    const timer = setInterval(refreshUnread, 60_000);

    return () => clearInterval(timer);
  }, [user, refreshUnread]);

  // Refresh current user.
  const refreshUser = useCallback(async () => {
    const currentUser = await api.getMe();

    setUser(currentUser);
    await loadProvider(currentUser);

    return currentUser;
  }, [loadProvider]);

  // Refresh professional profile.
  const refreshProvider = useCallback(async () => {
    return loadProvider(user);
  }, [loadProvider, user]);

  const value = useMemo(() => ({
    user,
    provider,
    unread,
    booting,

    // Account roles.
    isAdmin: user?.role === "admin",

    // Creation permissions.
    canPostProperty:
      user?.role === "seller" ||
      user?.role === "admin",

    canPostService:
      user?.role === "provider" ||
      user?.role === "admin",

    // Authentication actions.
    async login(email, password) {
      await api.login(email, password);
      return signIn();
    },

    async register(data) {
      await api.register(data);
      await api.login(data.email, data.password);
      return signIn();
    },

    async logout() {
      await api.logout();

      setUser(null);
      setProvider(null);
      setUnread(0);
    },

    // Refresh actions.
    refreshUser,
    refreshProvider,
    refreshUnread,
  }), [
    user,
    provider,
    unread,
    booting,
    signIn,
    refreshUser,
    refreshProvider,
    refreshUnread,
  ]);

  return (
    <Ctx.Provider value={value}>
      {children}
    </Ctx.Provider>
  );
}
