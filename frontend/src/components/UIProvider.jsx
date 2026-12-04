import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "./AuthProvider";
import CreateModal from "./CreateModal";

/** App-wide UI state: the Create modal, a "something changed" counter that makes feeds reload, and the toast. */
const Ctx = createContext(null);

export function useUI() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useUI must be used inside <UIProvider>");
  return v;
}

export default function UIProvider({ children }) {
  const { user, provider, canPostProperty, canPostService } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [createType, setCreateType] = useState(null);
  const [version, setVersion] = useState(0); // bumped after a listing is created → feeds refetch
  const [msg, setMsg] = useState(null);
  const timer = useRef(null);

  const toast = useCallback((m) => {
    setMsg(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(null), 3200);
  }, []);

  /** Opens the Create modal when this account may post; otherwise explains why / sends to login. */
  const openCreate = useCallback((t) => {
    if (!user) {
      toast("Log in to add a listing");
      navigate("/login", { state: { from: location.pathname + location.search } });
      return;
    }
    if (!canPostProperty && !canPostService) {
      toast("Buyer accounts can’t post. Sign up as a seller or professional to add listings.");
      return;
    }
    const first = canPostProperty ? "property" : provider ? "service" : "professional";
    const wanted = t && ((t === "property" && canPostProperty) || (t !== "property" && canPostService)) ? t : first;
    setCreateType(wanted);
  }, [user, canPostProperty, canPostService, provider, navigate, location, toast]);

  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <Ctx.Provider value={{ openCreate, version, toast }}>
      {children}
      {createType && (
        <CreateModal
          initialType={createType}
          onClose={() => setCreateType(null)}
          onCreated={(card, note) => {
            setVersion((v) => v + 1);
            setCreateType(null);
            toast(note || (card.status === "pending" ? `${card.code} submitted — visible after admin approval` : `${card.code} posted`));
          }}
        />
      )}
      <div
        aria-live="polite"
        className={`pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4 transition-all duration-200 ${
          msg ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
        }`}
      >
        {msg && <div className="max-w-md rounded-2xl bg-ink px-4 py-2 text-center text-sm font-medium text-white shadow-lg">{msg}</div>}
      </div>
    </Ctx.Provider>
  );
}
