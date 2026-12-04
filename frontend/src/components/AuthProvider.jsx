import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import * as api from "../lib/api";

/**
 * Who is logged in. `user` is the /auth/me/ payload (role: buyer | seller | provider | admin),
 * `provider` is that user's professional profile (providers only), `unread` the notification badge.
 */
const Ctx = createContext(null);

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth must be used inside <AuthProvider>");
  return v;
}

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [provider, setProvider] = useState(null);
  const [unread, setUnread] = useState(0);
  const [booting, setBooting] = useState(api.hasSession());

  const loadProvider = useCallback(async (u) => {
    if (u && (u.role === "provider" || u.role === "admin")) {
      try { setProvider(await api.myProvider()); } catch { setProvider(null); }
    } else setProvider(null);
  }, []);

  const refreshUnread = useCallback(async () => {
    if (!api.hasSession()) return;
    try { setUnread(await api.getUnreadCount()); } catch { /* ignore */ }
  }, []);

  const signIn = useCallback(async () => {
    const u = await api.getMe();
    setUser(u);
    await loadProvider(u);
    api.getUnreadCount().then(setUnread).catch(() => {});
    return u;
  }, [loadProvider]);

  // restore a saved session on page load
  useEffect(() => {
    if (!api.hasSession()) return;
    signIn().catch(() => api.clearTokens()).finally(() => setBooting(false));
  }, [signIn]);

  // refresh token expired / revoked → drop to logged-out state
  useEffect(() => api.onSessionLost(() => { setUser(null); setProvider(null); setUnread(0); }), []);

  // keep the bell badge fresh
  useEffect(() => {
    if (!user) return;
    const t = setInterval(refreshUnread, 60_000);
    return () => clearInterval(t);
  }, [user, refreshUnread]);

  const value = useMemo(() => ({
    user, provider, unread, booting,
    isAdmin: user?.role === "admin",
    canPostProperty: user?.role === "seller" || user?.role === "admin",
    canPostService: user?.role === "provider" || user?.role === "admin",
    async login(email, password) { await api.login(email, password); return signIn(); },
    async register(data) { await api.register(data); await api.login(data.email, data.password); return signIn(); },
    async logout() { await api.logout(); setUser(null); setProvider(null); setUnread(0); },
    refreshUser: async () => setUser(await api.getMe()),
    refreshProvider: () => loadProvider(user),
    refreshUnread,
  }), [user, provider, unread, booting, signIn, loadProvider, refreshUnread]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
