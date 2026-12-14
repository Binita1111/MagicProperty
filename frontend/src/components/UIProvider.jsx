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
  const [editing, setEditing] = useState(null); // a property card being edited
  const [dialog, setDialog] = useState(null); // { kind: confirm|ask, ...options, resolve }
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

  /** Opens the edit form for one of the viewer's own property cards. */
  const openEdit = useCallback((card) => setEditing(card), []);

  /** Promise<boolean>. Used before every destructive action. */
  const confirm = useCallback(
    (opts) => new Promise((resolve) => setDialog({ kind: "confirm", ...opts, resolve })),
    []
  );

  /** Promise<string|null> — a short required text answer (e.g. a rejection reason). */
  const ask = useCallback(
    (opts) => new Promise((resolve) => setDialog({ kind: "ask", ...opts, resolve })),
    []
  );

  const closeDialog = useCallback((result) => {
    setDialog((d) => {
      d?.resolve(result);
      return null;
    });
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <Ctx.Provider value={{ openCreate, openEdit, confirm, ask, version, toast, bump: () => setVersion((v) => v + 1) }}>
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
      {editing && (
        <CreateModal
          initialType="property"
          editing={editing}
          onClose={() => setEditing(null)}
          onCreated={(card, note) => {
            setVersion((v) => v + 1);
            setEditing(null);
            toast(note || `${card.code} updated — it will be reviewed again before buyers see the changes`);
          }}
        />
      )}
      {dialog && <DialogBox dialog={dialog} onClose={closeDialog} />}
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

function DialogBox({ dialog, onClose }) {
  const [text, setText] = useState("");
  const ref = useRef(null);
  const isAsk = dialog.kind === "ask";
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose(isAsk ? null : false);
    document.addEventListener("keydown", onKey);
    ref.current?.querySelector("textarea,input,button[data-primary]")?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, isAsk]);
  const ok = () => (isAsk ? text.trim() && onClose(text.trim()) : onClose(true));
  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose(isAsk ? null : false)}
    >
      <div ref={ref} role="alertdialog" aria-modal="true" aria-labelledby="dlg-title" className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
        <h2 id="dlg-title" className="text-lg font-extrabold">{dialog.title}</h2>
        {dialog.body && <p className="mt-2 text-sm text-muted">{dialog.body}</p>}
        {isAsk && (
          <div className="mt-3">
            <label htmlFor="dlg-input" className="label">{dialog.label || "Your answer"}</label>
            <textarea id="dlg-input" className="input" rows={3} maxLength={dialog.maxLength || 255} value={text} onChange={(e) => setText(e.target.value)} />
          </div>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={() => onClose(isAsk ? null : false)}>Cancel</button>
          <button
            type="button"
            data-primary
            disabled={isAsk && !text.trim()}
            onClick={ok}
            className={`btn disabled:opacity-50 ${dialog.danger ? "bg-[#b3261e] text-white hover:bg-[#8f1d17]" : "btn-primary"}`}
          >
            {dialog.confirmLabel || (isAsk ? "Submit" : "Confirm")}
          </button>
        </div>
      </div>
    </div>
  );
}
