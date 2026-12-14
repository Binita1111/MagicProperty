
import { useState } from "react";
import * as api from "../lib/api";
import { timeAgo } from "../lib/meta";
import { useAsync } from "../lib/useAsync";
import { useAuth } from "../components/AuthProvider";
import ToolShell from "../components/ToolsNav";
import { Async, Chip, Empty, Field, Modal, Notice } from "../components/bits";
import { useUI } from "../components/UIProvider";

const MAX_BYTES = 10 * 1024 * 1024;
const OK_EXT = ["pdf", "docx", "png", "jpg", "jpeg"];

const fileSize = (n) =>
  n >= 1048576
    ? `${(n / 1048576).toFixed(1)} MB`
    : `${Math.max(1, Math.round(n / 1024))} KB`;

const ext = (name = "") => name.split(".").pop().toLowerCase();

function checkFile(f) {
  if (!f) return "Choose a file to upload";
  if (!OK_EXT.includes(ext(f.name)))
    return "Only PDF, DOCX, PNG or JPG files are allowed";
  if (f.size > MAX_BYTES) return "File must be 10 MB or smaller";
  return null;
}

function FileType({ name }) {
  const type = ext(name);
  const label = type === "jpeg" ? "JPG" : type.toUpperCase();

  return (
    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas text-[10px] font-bold tracking-wide text-muted dark:bg-[#18221c]">
      {label}
    </div>
  );
}

function UploadModal({ cats, isAdmin, onClose, onDone }) {
  const { toast } = useUI();
  const [v, setV] = useState({
    title: "",
    category: "",
    description: "",
    is_template: false,
  });
  const [file, setFile] = useState(null);
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState(null);

  const set = (k) => (e) =>
    setV((s) => ({ ...s, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();

    const er = {};
    if (!v.title.trim()) er.title = "Title is required";
    if (!v.category) er.category = "Choose a category";

    const fe = checkFile(file);
    if (fe) er.file = fe;

    setErrs(er);
    setFormError(null);

    if (Object.keys(er).length) return;

    setBusy(true);

    try {
      await api.uploadDocument({
        ...v,
        title: v.title.trim(),
        file,
      });
      toast("Document uploaded");
      onDone();
    } catch (x) {
      setErrs(x.fieldErrors ?? {});
      setFormError(x.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Upload a document" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {formError && <Notice kind="error">{formError}</Notice>}

        <Field
          id="up-title"
          label="Title"
          required
          value={v.title}
          onChange={set("title")}
          error={errs.title}
          maxLength={200}
        />

        <Field
          id="up-cat"
          as="select"
          label="Category"
          required
          value={v.category}
          onChange={set("category")}
          error={errs.category}
        >
          <option value="">Select category</option>
          {cats.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Field>

        <Field
          id="up-desc"
          as="textarea"
          label="Description (optional)"
          value={v.description}
          onChange={set("description")}
        />

        <div>
          <label htmlFor="up-file" className="label">
            File <span className="text-red-600">*</span>
          </label>

          <input
            id="up-file"
            data-testid="doc-file"
            type="file"
            accept=".pdf,.docx,.png,.jpg,.jpeg"
            className="input dark:bg-[#18221c] dark:text-[#e8eee9]"
            onChange={(e) =>
              setFile(e.target.files?.[0] ?? null)
            }
            aria-invalid={!!errs.file}
          />

          <p className="mt-1 text-xs text-muted">
            PDF, DOCX, PNG or JPG · Maximum 10 MB.
          </p>

          {errs.file && (
            <p role="alert" className="mt-1 text-xs font-medium text-red-700">
              {errs.file}
            </p>
          )}
        </div>

        {isAdmin && (
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={v.is_template}
              onChange={(e) =>
                setV((s) => ({
                  ...s,
                  is_template: e.target.checked,
                }))
              }
            />
            Publish as a template (visible to every logged-in user)
          </label>
        )}

        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            className="btn btn-primary disabled:opacity-60"
            disabled={busy}
          >
            {busy ? "Uploading…" : "Upload document"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ShareModal({ doc, onClose }) {
  const { toast } = useUI();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [count, setCount] = useState(null);

  async function run(fn, ok) {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setErr("Enter a valid email address");
      return;
    }

    setBusy(true);
    setErr(null);

    try {
      const r = await fn(doc.id, email.trim());
      setCount(r.shared_with);
      toast(ok);
    } catch (x) {
      setErr(x.fieldErrors?.email || x.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={`Share "${doc.title}"`} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm leading-relaxed text-muted">
          The person must already have a MagicProperty account. They can view
          and download this document and will be notified when you share it.
        </p>

        {err && <Notice kind="error">{err}</Notice>}

        <Field
          id="sh-email"
          type="email"
          label="Their email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="name@example.com"
        />

        <div className="flex flex-wrap gap-2">
          <button
            className="btn btn-primary disabled:opacity-60"
            disabled={busy}
            onClick={() => run(api.shareDocument, "Document shared")}
          >
            Share document
          </button>

          <button
            className="btn border border-line disabled:opacity-60"
            disabled={busy}
            onClick={() => run(api.unshareDocument, "Access removed")}
          >
            Remove access
          </button>
        </div>

        {count !== null && (
          <p className="text-sm text-muted" role="status">
            Currently shared with {count}{" "}
            {count === 1 ? "person" : "people"}.
          </p>
        )}
      </div>
    </Modal>
  );
}

export default function DocumentsPage() {
  const { isAdmin } = useAuth();
  const { toast, confirm } = useUI();

  const [view, setView] = useState("all");
  const [category, setCategory] = useState("");
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [uploading, setUploading] = useState(false);
  const [sharing, setSharing] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const cats = useAsync(api.getDocumentCategories, []);

  const docs = useAsync(
    () =>
      api.listDocuments({
        mine: view === "mine" ? "1" : undefined,
        is_template: view === "templates" ? "true" : undefined,
        category,
        search,
      }),
    [view, category, search]
  );

  async function download(d) {
    setBusyId(d.id);
    try {
      await api.downloadDocument(d);
    } catch (e) {
      toast(e.message);
    } finally {
      setBusyId(null);
    }
  }

  async function remove(d) {
    if (
      !(await confirm({
        title: `Delete "${d.title}"?`,
        body: "The file is permanently removed and anyone it was shared with loses access.",
        confirmLabel: "Delete",
        danger: true,
      }))
    ) {
      return;
    }

    try {
      await api.deleteDocument(d.id);
      toast("Document deleted");
      docs.reload();
    } catch (e) {
      toast(e.message);
    }
  }

  const catList = cats.data ?? [];
  const noCats = !cats.loading && !cats.error && catList.length === 0;

  return (
    <ToolShell
      title="Documents"
      subtitle="Manage your property paperwork, important files and shared documents in one private place."
      path="/documents"
      wide
      actions={
        <button
          className="btn btn-primary disabled:opacity-60"
          disabled={noCats}
          onClick={() => setUploading(true)}
        >
          + Upload document
        </button>
      }
    >
      <div className="space-y-5">
        <Notice>
          Documents are stored for your convenience. They are not legal advice.
          Have important documents checked by a qualified lawyer.
        </Notice>

        {noCats && (
          <Notice kind="error">
            No document categories exist yet, so uploads are disabled.{" "}
            {isAdmin
              ? "Add some under Dashboard → Doc categories."
              : "Ask an administrator to add categories."}
          </Notice>
        )}

        {/* Filters */}
        <section className="rounded-xl border border-line bg-white p-4 dark:bg-[#202923]">
          <div className="flex flex-col gap-4">
            <div
              role="tablist"
              aria-label="Document view"
              className="flex flex-wrap gap-2 border-b border-line pb-3"
            >
              {[
                ["all", "All documents"],
                ["mine", "My documents"],
                ["templates", "Templates"],
              ].map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={view === k}
                  onClick={() => setView(k)}
                  className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                    view === k
                      ? "bg-brand text-white"
                      : "text-muted hover:bg-canvas hover:text-ink dark:hover:bg-[#18221c] dark:hover:text-white"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[220px_minmax(0,1fr)]">
              <Field
                id="doc-cat"
                as="select"
                label="Category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="">All categories</option>
                {catList.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Field>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setSearch(q.trim());
                }}
                className="flex items-end gap-2"
                role="search"
              >
                <div className="min-w-0 flex-1">
                  <Field
                    id="doc-q"
                    label="Search documents"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="Title or file name"
                  />
                </div>

                <button className="btn border border-line bg-white dark:bg-[#18221c] dark:text-[#e8eee9]">
                  Search
                </button>
              </form>
            </div>
          </div>
        </section>

        {/* Document list */}
        <Async
          state={docs}
          skeletons={2}
          empty={
            <Empty
              icon="DOC"
              title="No documents found"
            >
              {view === "templates"
                ? "No templates have been published yet."
                : "There are no documents matching your selection."}
            </Empty>
          }
        >
          {(xs) => (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">
                  {view === "mine"
                    ? "My documents"
                    : view === "templates"
                      ? "Document templates"
                      : "All documents"}
                </h2>
                <span className="text-xs text-muted">
                  {xs.length} {xs.length === 1 ? "document" : "documents"}
                </span>
              </div>

              <ul className="space-y-3">
                {xs.map((d) => (
                  <li
                    key={d.id}
                    className="flex flex-col gap-4 rounded-xl border border-line bg-white p-4 transition hover:border-brand/50 dark:bg-[#202923] sm:flex-row sm:items-center sm:justify-between"
                    data-testid="doc-row"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <FileType name={d.original_name} />

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate text-sm font-semibold">
                            {d.title}
                          </h3>

                          <Chip>{d.category_name}</Chip>

                          {d.is_template && <Chip>Template</Chip>}

                          {!d.is_owner && !d.is_template && (
                            <Chip>Shared with you</Chip>
                          )}
                        </div>

                        {d.description && (
                          <p className="mt-1 text-sm text-muted">
                            {d.description}
                          </p>
                        )}

                        <p className="mt-2 break-all text-xs text-muted">
                          {d.original_name}
                        </p>

                        <p className="mt-1 text-xs text-muted">
                          {fileSize(d.size)} · {timeAgo(d.created_at)}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap gap-2 sm:justify-end">
                      <button
                        className="btn btn-primary disabled:opacity-60"
                        disabled={busyId === d.id}
                        onClick={() => download(d)}
                      >
                        {busyId === d.id ? "Preparing…" : "Download"}
                      </button>

                      {d.is_owner && (
                        <button
                          className="btn border border-line dark:bg-[#18221c]"
                          onClick={() => setSharing(d)}
                        >
                          Share
                        </button>
                      )}

                      {(d.is_owner || isAdmin) && (
                        <button
                          className="btn border border-line text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950/30"
                          onClick={() => remove(d)}
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Async>
      </div>

      {uploading && (
        <UploadModal
          cats={catList}
          isAdmin={isAdmin}
          onClose={() => setUploading(false)}
          onDone={() => {
            setUploading(false);
            docs.reload();
          }}
        />
      )}

      {sharing && (
        <ShareModal
          doc={sharing}
          onClose={() => setSharing(null)}
        />
      )}
    </ToolShell>
  );
}
