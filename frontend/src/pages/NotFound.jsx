import { Link } from "react-router-dom";
import { useSeo } from "../lib/seo";

export default function NotFound() {
  useSeo({ title: "Not found", robots: "noindex" });
  return (
    <main className="mx-auto max-w-md px-4 py-20 text-center">
      <p className="text-5xl" aria-hidden="true">🏚️</p>
      <h1 className="mt-4 text-2xl font-extrabold">Listing not found</h1>
      <p className="mt-2 text-muted">It may have been removed, or the code is mistyped.</p>
      <Link to="/" className="btn btn-primary mt-6">Back to the feed</Link>
    </main>
  );
}
