
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import * as api from "../lib/api";

export default function ChatbotPage() {
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [disclaimer, setDisclaimer] = useState("");
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const bottomRef = useRef(null);

  useEffect(() => {
    loadConversations();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function loadConversations() {
    try {
      setLoading(true);
      setError("");

      const data = await api.getConversations();
      setConversations(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Could not load conversations.");
    } finally {
      setLoading(false);
    }
  }

  async function openConversation(id) {
    try {
      setError("");
      setActiveId(id);
      setMessages([]);

      const data = await api.getConversation(id);

      setMessages(data.messages || []);
      setDisclaimer(data.disclaimer || "");
    } catch (err) {
      setError(err.message || "Could not open this conversation.");
    }
  }

  async function createNewConversation() {
    try {
      setError("");

      const conversation = await api.createConversation();

      setConversations((previous) => [
        conversation,
        ...previous,
      ]);

      setActiveId(conversation.id);
      setMessages([]);
      setDisclaimer("");
      setInput("");
    } catch (err) {
      setError(err.message || "Could not create a conversation.");
    }
  }

  async function handleSend(event) {
    event.preventDefault();

    const content = input.trim();

    if (!content || !activeId || sending) return;

    if (content.length > 2000) {
      setError("Your message cannot exceed 2000 characters.");
      return;
    }

    try {
      setSending(true);
      setError("");
      setInput("");

      const response = await api.sendChatMessage(activeId, content);

      setMessages((previous) => [
        ...previous,
        response.user_message,
        response.assistant_message,
      ]);

      setDisclaimer(response.disclaimer || disclaimer);

      setConversations((previous) =>
        previous.map((conversation) =>
          conversation.id === activeId
            ? {
                ...conversation,
                title:
                  conversation.title === "New conversation"
                    ? content.slice(0, 60)
                    : conversation.title,
                updated_at: new Date().toISOString(),
              }
            : conversation
        )
      );
    } catch (err) {
      setInput(content);
      setError(err.message || "Message could not be sent. Please try again.");
    } finally {
      setSending(false);
    }
  }

  async function handleDelete(id) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this conversation?"
    );

    if (!confirmed) return;

    try {
      await api.deleteConversation(id);

      setConversations((previous) =>
        previous.filter((conversation) => conversation.id !== id)
      );

      if (activeId === id) {
        setActiveId(null);
        setMessages([]);
        setDisclaimer("");
      }
    } catch (err) {
      setError(err.message || "Could not delete this conversation.");
    }
  }

  function renderReferences(references) {
    if (!Array.isArray(references) || references.length === 0) return null;

    return (
      <div className="mt-3 border-t border-gray-200 pt-2">
        <p className="mb-2 text-xs font-semibold text-gray-500">
          Related results
        </p>

        <div className="flex flex-wrap gap-2">
          {references.map((reference, index) => {
            const href =
              reference.type === "property"
                ? `/property/${reference.id}`
                : reference.type === "provider"
                  ? `/professional/${reference.id}`
                  : null;

            if (!href) return null;

            return (
              <Link
                key={`${reference.type}-${reference.id}-${index}`}
                to={href}
                className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-medium text-brand hover:bg-gray-50"
              >
                {reference.title || "View details"} →
              </Link>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6">
          <p className="text-sm font-semibold text-brand">
            MAGICPROPERTY ASSISTANT
          </p>
          <h1 className="mt-1 text-2xl font-bold text-gray-900">
            Property Assistant
          </h1>
          <p className="mt-2 text-sm text-gray-500">
            Ask questions about properties, real estate services, and property
            related topics.
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="grid min-h-[650px] overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm md:grid-cols-[280px_1fr]">
          {/* Conversation sidebar */}
          <aside className="border-b border-gray-200 bg-white p-4 md:border-b-0 md:border-r">
            <button
              type="button"
              onClick={createNewConversation}
              className="btn btn-primary w-full"
            >
              + New conversation
            </button>

            <h2 className="mb-3 mt-6 text-xs font-semibold uppercase tracking-wider text-gray-400">
              Your conversations
            </h2>

            {loading ? (
              <p className="text-sm text-gray-500">Loading conversations...</p>
            ) : conversations.length === 0 ? (
              <p className="text-sm text-gray-500">
                No conversations yet.
              </p>
            ) : (
              <div className="max-h-[480px] space-y-2 overflow-y-auto">
                {conversations.map((conversation) => (
                  <div
                    key={conversation.id}
                    className={`flex items-center gap-2 rounded-xl border p-2 ${
                      activeId === conversation.id
                        ? "border-green-200 bg-green-50"
                        : "border-transparent hover:bg-gray-50"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => openConversation(conversation.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-sm font-medium text-gray-800">
                        {conversation.title || "New conversation"}
                      </p>
                      <p className="mt-1 text-xs text-gray-400">
                        {conversation.updated_at
                          ? new Date(conversation.updated_at).toLocaleDateString()
                          : ""}
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDelete(conversation.id)}
                      title="Delete conversation"
                      className="rounded-lg px-2 py-1 text-gray-400 hover:bg-red-50 hover:text-red-600"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </aside>

          {/* Chat area */}
          <section className="flex min-h-[650px] flex-col">
            <div className="border-b border-gray-100 px-5 py-4">
              <h2 className="font-semibold text-gray-900">
                MagicProperty AI Assistant
              </h2>
              <p className="mt-1 text-xs text-gray-500">
                Responses are generated using the available backend services.
              </p>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {!activeId ? (
                <div className="flex h-full min-h-[400px] flex-col items-center justify-center text-center">
                  <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-green-50 text-3xl">
                    ✦
                  </div>
                  <h3 className="text-lg font-semibold text-gray-900">
                    How can I help you?
                  </h3>
                  <p className="mt-2 max-w-sm text-sm text-gray-500">
                    Start a new conversation to ask about properties,
                    construction, or real estate services.
                  </p>
                  <button
                    type="button"
                    onClick={createNewConversation}
                    className="btn btn-primary mt-5"
                  >
                    Start chatting
                  </button>
                </div>
              ) : messages.length === 0 ? (
                <div className="flex min-h-[400px] items-center justify-center text-center">
                  <div>
                    <h3 className="font-semibold text-gray-800">
                      Start your conversation
                    </h3>
                    <p className="mt-2 text-sm text-gray-500">
                      Type your question below.
                    </p>
                  </div>
                </div>
              ) : (
                messages.map((message) => (
                  <div
                    key={message.id}
                    className={`flex ${
                      message.role === "user" ? "justify-end" : "justify-start"
                    }`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 ${
                        message.role === "user"
                          ? "bg-green-700 text-white"
                          : "border border-gray-100 bg-gray-50 text-gray-800"
                      }`}
                    >
                      <p className="whitespace-pre-wrap text-sm leading-6">
                        {message.content}
                      </p>

                      {message.is_fallback && (
                        <p className="mt-2 text-xs opacity-70">
                          Backup response
                        </p>
                      )}

                      {message.role !== "user" &&
                        renderReferences(message.references)}
                    </div>
                  </div>
                ))
              )}

              {sending && (
                <div className="text-sm text-gray-500">
                  Assistant is thinking...
                </div>
              )}

              <div ref={bottomRef} />
            </div>

            <div className="border-t border-gray-100 p-4">
              {disclaimer && (
                <p className="mb-3 text-xs leading-5 text-gray-500">
                  {disclaimer}
                </p>
              )}

              <form onSubmit={handleSend}>
                <div className="flex items-end gap-2">
                  <textarea
                    value={input}
                    onChange={(event) => setInput(event.target.value)}
                    disabled={!activeId || sending}
                    maxLength={2000}
                    rows={2}
                    placeholder={
                      activeId
                        ? "Ask your property-related question..."
                        : "Start a new conversation first"
                    }
                    className="min-h-[52px] flex-1 resize-none rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-green-600 focus:ring-1 focus:ring-green-600 disabled:bg-gray-50"
                  />

                  <button
                    type="submit"
                    disabled={!activeId || !input.trim() || sending}
                    className="btn btn-primary h-[52px] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {sending ? "..." : "Send"}
                  </button>
                </div>

                <p className="mt-2 text-right text-xs text-gray-400">
                  {input.length}/2000 characters
                </p>
              </form>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
