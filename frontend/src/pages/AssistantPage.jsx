import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import * as api from "../lib/api";
import { detailHref, money, timeAgo } from "../lib/meta";
import { useAsync } from "../lib/useAsync";
import ToolShell from "../components/ToolsNav";
import { Notice } from "../components/bits";
import { useUI } from "../components/UIProvider";

const SUGGESTIONS = [
  "Find a house in Pokhara",
  "What are the stages of building a house?",
  "How does the cost estimator work?",
  "Which documents do I need to buy land?",
];

function refHref(r) {
  return r.type === "property" ? detailHref("property", r.id) : r.type === "provider" ? detailHref("professional", r.id) : null;
}

function Bubble({ m }) {
  const mine = m.role === "user";
  return (
    <div className={`flex ${mine ? "justify-end" : "justify-start"}`} data-testid={mine ? "user-message" : "assistant-message"}>
      <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${mine ? "bg-brand text-white" : "border border-line bg-white"}`}>
        <p className="whitespace-pre-wrap break-words">{m.content}</p>
        {!mine && m.is_fallback && (
          <p className="mt-1.5 rounded-lg bg-[#fbf0dc] px-2 py-1 text-xs text-warn">
            The AI service is not available right now, so this is a general answer. Listings are shown only when they match your words.
          </p>
        )}
        {!mine && m.ai_generated && <p className="mt-1 text-[11px] text-muted">AI-generated · may be inaccurate</p>}
        {!mine && m.references?.length > 0 && (
          <ul className="mt-2 space-y-1.5 border-t border-line pt-2" aria-label="Referenced listings">
            {m.references.map((r) => {
              const href = refHref(r);
              const body = (
                <>
                  <span aria-hidden="true">{r.type === "property" ? "🏠" : "🧰"}</span>{" "}
                  <span className="font-semibold">{r.title || r.name}</span>
                  {r.district && <span className="text-muted"> · {r.district}</span>}
                  {r.price != null && <span className="text-muted"> · {money(r.price)}</span>}
                </>
              );
              return (
                <li key={`${r.type}-${r.id}`}>
                  {href ? <Link to={href} className="block rounded-lg bg-canvas px-2 py-1.5 text-ink hover:bg-brand-50">{body}</Link> : <span>{body}</span>}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

export default function AssistantPage() {
  const { toast, confirm } = useUI();
  const convs = useAsync(api.listConversations, []);
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [disclaimer, setDisclaimer] = useState("");
  const [loadingThread, setLoadingThread] = useState(false);
  const [sending, setSending] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState(null);
  const [showList, setShowList] = useState(false);
  const endRef = useRef(null);

  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [messages, sending]);

  async function open(id) {
    setActiveId(id); setShowList(false); setError(null); setLoadingThread(true);
    try {
      const c = await api.getConversation(id);
      setMessages(c.messages); setDisclaimer(c.disclaimer);
    } catch (e) { setError(e.message); setMessages([]); }
    finally { setLoadingThread(false); }
  }

  function newChat() { setActiveId(null); setMessages([]); setError(null); setShowList(false); }

  async function remove(c) {
    if (!(await confirm({ title: "Delete this conversation?", body: "The messages will be permanently removed.", confirmLabel: "Delete", danger: true }))) return;
    try {
      await api.deleteConversation(c.id);
      if (c.id === activeId) newChat();
      convs.reload(); toast("Conversation deleted");
    } catch (e) { toast(e.message); }
  }

  async function send(content) {
    const body = content.trim();
    if (!body || sending) return;
    setSending(true); setError(null); setText("");
    // optimistic user bubble
    const temp = { id: `tmp-${Date.now()}`, role: "user", content: body };
    setMessages((m) => [...m, temp]);
    try {
      let id = activeId;
      if (!id) { const c = await api.createConversation(); id = c.id; setActiveId(id); }
      const r = await api.sendChatMessage(id, body);
      setDisclaimer(r.disclaimer);
      setMessages((m) => [...m.filter((x) => x.id !== temp.id), r.user_message, r.assistant_message]);
      convs.reload();
    } catch (e) {
      setMessages((m) => m.filter((x) => x.id !== temp.id));
      setText(body); // give the text back so nothing is lost
      setError(e.fieldErrors?.content || e.message);
    } finally { setSending(false); }
  }

  const list = convs.data ?? [];
  return (
    <ToolShell
      title="AI Assistant"
      subtitle="General information about listings, providers and construction. It only names real approved listings from the platform."
      path="/assistant"
      wide
      actions={<>
        <button className="btn border border-line bg-white lg:hidden" onClick={() => setShowList((s) => !s)} aria-expanded={showList}>History</button>
        <button className="btn btn-primary" onClick={newChat}>＋ New chat</button>
      </>}
    >
      <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className={`${showList ? "block" : "hidden"} lg:block`} aria-label="Conversations">
          <div className="card max-h-[60vh] overflow-y-auto p-2">
            {convs.loading && !convs.data ? <p className="p-3 text-sm text-muted" role="status">Loading…</p>
              : convs.error && !convs.data ? <p className="p-3 text-sm text-red-700">{convs.error} <button className="underline" onClick={convs.reload}>Retry</button></p>
              : list.length === 0 ? <p className="p-3 text-sm text-muted">No conversations yet. Ask your first question.</p> : (
                <ul>
                  {list.map((c) => (
                    <li key={c.id} className={`group flex items-center gap-1 rounded-lg ${c.id === activeId ? "bg-brand-50" : "hover:bg-canvas"}`}>
                      <button className="min-w-0 flex-1 px-3 py-2 text-left" onClick={() => open(c.id)} aria-current={c.id === activeId ? "true" : undefined}>
                        <span className="block truncate text-sm font-semibold">{c.title || "New conversation"}</span>
                        <span className="text-xs text-muted">{timeAgo(c.updated_at)}</span>
                      </button>
                      <button className="px-2 text-muted hover:text-red-700" aria-label={`Delete conversation ${c.title || c.id}`} onClick={() => remove(c)}>🗑</button>
                    </li>
                  ))}
                </ul>
              )}
          </div>
        </aside>

        <section className="card flex min-h-[420px] flex-col" aria-label="Chat">
          <div className="flex-1 space-y-3 overflow-y-auto p-4" style={{ maxHeight: "55vh" }} aria-live="polite">
            {loadingThread ? <p className="text-sm text-muted" role="status">Loading conversation…</p>
              : messages.length === 0 ? (
                <div className="py-6 text-center">
                  <p className="text-4xl" aria-hidden="true">💬</p>
                  <p className="mt-2 font-bold">How can I help?</p>
                  <div className="mt-3 flex flex-wrap justify-center gap-2">
                    {SUGGESTIONS.map((s) => <button key={s} className="btn border border-line bg-white text-xs" onClick={() => send(s)} disabled={sending}>{s}</button>)}
                  </div>
                </div>
              ) : messages.map((m) => <Bubble key={m.id} m={m} />)}
            {sending && <p className="text-sm text-muted" role="status" data-testid="typing">Assistant is typing…</p>}
            <div ref={endRef} />
          </div>
          <div className="space-y-2 border-t border-line p-3">
            {error && <Notice kind="error">{error}</Notice>}
            <form onSubmit={(e) => { e.preventDefault(); send(text); }} className="flex gap-2">
              <label htmlFor="chat-input" className="sr-only">Your message</label>
              <input id="chat-input" className="input" value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} placeholder="Ask about properties, providers or construction…" disabled={sending} />
              <button className="btn btn-primary disabled:opacity-60" disabled={sending || !text.trim()}>{sending ? "…" : "Send"}</button>
            </form>
            <p className="text-[11px] leading-snug text-muted">{disclaimer || "This assistant gives general information only. It is AI-generated and is not legal, financial, valuation or engineering advice."}</p>
          </div>
        </section>
      </div>
    </ToolShell>
  );
}
