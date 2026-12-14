
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "./AuthProvider";
import CreateModal from "./CreateModal";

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
  const [editing, setEditing] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [version, setVersion] = useState(0);
  const [msg, setMsg] = useState(null);
  const timer = useRef(null);

  const toast = useCallback((message) => {
    setMsg(message);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(null), 3200);
  }, []);

  const openCreate = useCallback((requestedType) => {
    if (!user) {
      toast("Log in to add a listing");
      navigate("/login", {
        state: { from: location.pathname + location.search },
      });
      return;
    }

    if (!canPostProperty && !canPostService) {
      toast("Buyer accounts cannot create listings.");
      return;
    }

    let selectedType = requestedType;

    // Choose the correct form for the requested action.
    if (selectedType === "property" && !canPostProperty) {
      toast("Your account cannot create property listings.");
      return;
    }

    if (selectedType === "service") {
      if (!canPostService) {
        toast("Your account cannot create services.");
        return;
      }

      if (!provider) {
        toast("Create your professional profile first.");
        selectedType = "professional";
      }
    }

    if (selectedType === "professional") {
      if (!canPostService) {
        toast("Only professional accounts can create a professional profile.");
        return;
      }

      if (provider) {
        toast("You already have a professional profile. You can add a service.");
        selectedType = "service";
      }
    }

    if (!selectedType) {
      selectedType = canPostProperty
        ? "property"
        : provider
          ? "service"
          : "professional";
    }

    setCreateType(selectedType);
  }, [
    user,
    canPostProperty,
    canPostService,
    provider,
    navigate,
    location,
    toast,
  ]);

  const openEdit = useCallback((card) => {
    setEditing(card);
  }, []);

  const confirm = useCallback(
    (opts) => new Promise((resolve) => {
      setDialog({ kind: "confirm", ...opts, resolve });
    }),
    []
  );

  const ask = useCallback(
    (opts) => new Promise((resolve) => {
      setDialog({ kind: "ask", ...opts, resolve });
    }),
    []
  );

  const closeDialog = useCallback((result) => {
    setDialog((current) => {
      current?.resolve(result);
      return null;
    });
  }, []);

  useEffect(() => {
    return () => clearTimeout(timer.current);
  }, []);

  return (
    <Ctx.Provider
      value={{
        openCreate,
        openEdit,
        confirm,
        ask,
        version,
        toast,
        bump: () => setVersion((v) => v + 1),
      }}
    >
      {children}

      {createType && (
        <CreateModal
          key={createType}
          initialType={createType}
          onClose={() => setCreateType(null)}
          onCreated={(card, note) => {
            setVersion((v) => v + 1);
            setCreateType(null);
            toast(
              note ||
              (card.status === "pending"
                ? `${card.code} submitted for review`
                : `${card.code} posted`)
            );
          }}
        />
      )}

      {editing && (
        <CreateModal
          key={`edit-${editing.id}`}
          initialType="property"
          editing={editing}
          onClose={() => setEditing(null)}
          onCreated={(card, note) => {
            setVersion((v) => v + 1);
            setEditing(null);
            toast(note || `${card.code} updated`);
          }}
        />
      )}

      {dialog && <DialogBox dialog={dialog} onClose={closeDialog} />}

      <div
        aria-live="polite"
        className={`pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4 transition-all duration-200 ${
          msg
            ? "translate-y-0 opacity-100"
            : "translate-y-3 opacity-0"
        }`}
      >
        {msg && (
          <div className="max-w-md rounded-2xl bg-ink px-4 py-2 text-center text-sm font-medium text-white shadow-lg">
            {msg}
          </div>
        )}
      </div>
    </Ctx.Provider>
  );
}

function DialogBox({ dialog, onClose }) {
  const [text, setText] = useState("");
  const ref = useRef(null);
  const isAsk = dialog.kind === "ask";

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose(isAsk ? null : false);
    };

    document.addEventListener("keydown", onKey);
    ref.current?.querySelector("textarea,input,button[data-primary]")?.focus();

    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, isAsk]);

  const ok = () => (
    isAsk
      ? text.trim() && onClose(text.trim())
      : onClose(true)
  );

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(e) =>
        e.target === e.currentTarget && onClose(isAsk ? null : false)
      }
    >
      <div
        ref={ref}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="dlg-title"
        className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl"
      >
        <h2 id="dlg-title" className="text-lg font-extrabold">
          {dialog.title}
        </h2>

        {dialog.body && (
          <p className="mt-2 text-sm text-muted">{dialog.body}</p>
        )}

        {isAsk && (
          <div className="mt-3">
            <label htmlFor="dlg-input" className="label">
              {dialog.label || "Your answer"}
            </label>
            <textarea
              id="dlg-input"
              className="input"
              rows={3}
              maxLength={dialog.maxLength || 255}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => onClose(isAsk ? null : false)}
          >
            Cancel
          </button>

          <button
            type="button"
            data-primary
            disabled={isAsk && !text.trim()}
            onClick={ok}
            className={`btn disabled:opacity-50 ${
              dialog.danger
                ? "bg-[#b3261e] text-white hover:bg-[#8f1d17]"
                : "btn-primary"
            }`}
          >
            {dialog.confirmLabel || (isAsk ? "Submit" : "Confirm")}
          </button>
        </div>
      </div>
    </div>
  );
}
