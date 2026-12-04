import { useState } from "react";
import { getFeed } from "../lib/api";
import { Empty } from "./bits";
import FeedCard from "./FeedCard";

export default function Feed({ initial, type, q, filters }) {
  const [items, setItems] = useState(initial.results);
  const [next, setNext] = useState(initial.next);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  async function loadMore() {
    if (!next || loading) return;

    setLoading(true);
    setError(null);

    try {
      const page = await getFeed({
        type,
        q,
        page: next,
        filters,
      });

      setItems((current) => {
        const seen = new Set(
          current.map((item) => `${item.type}-${item.id}`)
        );

        return [
          ...current,
          ...page.results.filter(
            (item) => !seen.has(`${item.type}-${item.id}`)
          ),
        ];
      });

      setNext(page.next);
    } catch (error) {
      setError(error.message || "Could not load more. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (items.length === 0) {
    return (
      <Empty title={`No results${q ? ` for “${q}”` : ""}`}>
        Try another search word or clear the filters.
      </Empty>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 items-stretch gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:gap-4">
        {items.map((card) => (
          <FeedCard
            key={`${card.type}-${card.id}`}
            card={card}
          />
        ))}
      </div>

      {next && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={loadMore}
            disabled={loading}
            className="rounded-lg border border-[#dce6dc] bg-white px-7 py-3 text-sm font-semibold text-[#315c3b] shadow-sm transition hover:border-[#315c3b] hover:bg-[#f5f8f3] disabled:opacity-60"
          >
            {loading ? "Loading…" : "Load more"}
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="text-center text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
