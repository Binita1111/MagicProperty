import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import * as api from "../lib/api";
import { useAsync } from "../lib/useAsync";
import ToolShell from "../components/ToolsNav";
import { Async, Chip, Field, Notice, ProgressBar, StatusPill } from "../components/bits";
import { useUI } from "../components/UIProvider";
import { ProjectForm } from "./ProjectsPage";

const STAGE_STATUSES = [["not_started", "Not started"], ["in_progress", "In progress"], ["completed", "Completed"], ["skipped", "Skipped"]];

function Stat({ label, value }) {
  return (
    <div className="rounded-xl bg-canvas p-3 text-center">
      <p className="text-xl font-extrabold">{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}

function Stage({ stage, canEdit, reload, run }) {
  const [title, setTitle] = useState("");
  const [open, setOpen] = useState(stage.status === "in_progress");
  const [optimistic, setOptimistic] = useState({}); // taskId → checked, shown instantly while the server call is in flight
  const isDone = (t) => optimistic[t.id] ?? t.is_done;
  const done = stage.tasks.filter(isDone).length;

  async function toggle(t, checked) {
    setOptimistic((o) => ({ ...o, [t.id]: checked }));
    const ok = await run(() => api.updateTask(t.id, { is_done: checked }));
    // success reloads the project (server truth); on failure the box reverts and run() already showed the error
    setOptimistic((o) => { const { [t.id]: _drop, ...rest } = o; return rest; });
    return ok;
  }

  return (
    <li className="card overflow-hidden" data-testid="stage">
      <button className="flex w-full items-center justify-between gap-3 p-4 text-left" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="min-w-0">
          <span className="block truncate font-bold">{stage.order}. {stage.name}</span>
          <span className="text-xs text-muted">{stage.tasks.length ? `${done}/${stage.tasks.length} tasks` : "No tasks"}{stage.estimated_days ? ` · ~${stage.estimated_days} days` : ""}</span>
        </span>
        <StatusPill status={stage.status} />
      </button>
      {open && (
        <div className="space-y-3 border-t border-line p-4">
          {stage.description && <p className="text-sm text-muted">{stage.description}</p>}
          <div className="grid gap-3 sm:grid-cols-3">
            <Field id={`st-${stage.id}`} as="select" label="Stage status" value={stage.status} disabled={!canEdit}
              onChange={(e) => run(() => api.updateStage(stage.id, { status: e.target.value }), "Stage updated")}>
              {STAGE_STATUSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </Field>
            <Field id={`ss-${stage.id}`} type="date" label="Start" value={stage.start_date ?? ""} disabled={!canEdit}
              onChange={(e) => run(() => api.updateStage(stage.id, { start_date: e.target.value || null }), "Dates saved")} />
            <Field id={`se-${stage.id}`} type="date" label="Expected end" value={stage.expected_end_date ?? ""} disabled={!canEdit}
              onChange={(e) => run(() => api.updateStage(stage.id, { expected_end_date: e.target.value || null }), "Dates saved")} />
          </div>
          <ul className="space-y-1.5" aria-label={`Tasks for ${stage.name}`}>
            {stage.tasks.map((t) => (
              <li key={t.id} className="flex items-center gap-2 rounded-lg bg-canvas px-3 py-2">
                <input id={`t-${t.id}`} type="checkbox" checked={isDone(t)} disabled={!canEdit}
                  onChange={(e) => toggle(t, e.target.checked)} className="h-4 w-4" />
                <label htmlFor={`t-${t.id}`} className={`min-w-0 flex-1 text-sm ${isDone(t) ? "text-muted line-through" : ""}`}>{t.title}</label>
                {canEdit && <button className="text-muted hover:text-red-700" aria-label={`Delete task ${t.title}`} onClick={() => run(() => api.deleteTask(t.id), "Task removed")}>✕</button>}
              </li>
            ))}
          </ul>
          {canEdit && (
            <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (!title.trim()) return; await run(() => api.addTask(stage.id, title.trim()), "Task added"); setTitle(""); }}>
              <label htmlFor={`nt-${stage.id}`} className="sr-only">New task</label>
              <input id={`nt-${stage.id}`} className="input" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} placeholder="Add a task…" />
              <button className="btn btn-primary" disabled={!title.trim()}>Add</button>
            </form>
          )}
        </div>
      )}
    </li>
  );
}

function Members({ project, isOwner, run }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("viewer");
  const [err, setErr] = useState(null);
  const { confirm } = useUI();

  async function add(e) {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setErr("Enter a valid email address"); return; }
    setErr(null);
    const ok = await run(() => api.addProjectMember(project.id, email.trim(), role), "Member added", (x) => setErr(x.fieldErrors?.email || x.message));
    if (ok) setEmail("");
  }
  async function remove(m) {
    if (!(await confirm({ title: `Remove ${m.email}?`, body: "They will lose access to this project.", confirmLabel: "Remove", danger: true }))) return;
    run(() => api.removeProjectMember(project.id, m.user), "Member removed");
  }

  return (
    <section className="card space-y-3 p-4" aria-label="Project members">
      <h2 className="font-extrabold">Team</h2>
      {project.members.length === 0 ? <p className="text-sm text-muted">Only you can see this project. {isOwner && "Invite someone below."}</p> : (
        <ul className="divide-y divide-line">
          {project.members.map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-2 py-2 text-sm">
              <span className="min-w-0 truncate">{m.email} <Chip>{m.role}</Chip></span>
              {isOwner && <button className="btn border border-line text-red-700" onClick={() => remove(m)}>Remove</button>}
            </li>
          ))}
        </ul>
      )}
      {isOwner && (
        <form onSubmit={add} className="space-y-2" noValidate>
          {err && <Notice kind="error">{err}</Notice>}
          <div className="grid gap-2 sm:grid-cols-[1fr_180px_auto] sm:items-end">
            <Field id="pm-email" type="email" label="Invite by email" value={email} onChange={(e) => setEmail(e.target.value)} hint="They need a MagicProperty account." />
            <Field id="pm-role" as="select" label="Access" value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="viewer">Viewer (read only)</option>
              <option value="editor">Editor (can update progress)</option>
            </Field>
            <button className="btn btn-primary">Add</button>
          </div>
        </form>
      )}
    </section>
  );
}

export default function ProjectDetailPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const { toast, confirm } = useUI();
  const state = useAsync(() => api.getProject(id), [id]);
  const [editing, setEditing] = useState(false);
  const p = state.data;

  /** Runs a mutation, then reloads the project so progress numbers always come from the server. */
  async function run(fn, okMsg, onError) {
    try { await fn(); if (okMsg) toast(okMsg); state.reload(); return true; }
    catch (x) { (onError ?? ((e) => toast(e.message)))(x); return false; }
  }

  async function removeProject() {
    if (!(await confirm({ title: "Delete this project?", body: "All stages, tasks and members are permanently removed.", confirmLabel: "Delete project", danger: true }))) return;
    try { await api.deleteProject(id); toast("Project deleted"); nav("/projects", { replace: true }); } catch (x) { toast(x.message); }
  }

  return (
    <ToolShell
      title={p?.title ?? "Project"}
      subtitle={p ? [p.district, p.start_date && `Starts ${p.start_date}`, p.expected_completion && `Target ${p.expected_completion}`].filter(Boolean).join(" · ") : undefined}
      path={`/projects/${id}`}
      actions={p?.my_access === "owner" && <>
        <button className="btn border border-line bg-white" onClick={() => setEditing(true)}>Edit details</button>
        <button className="btn border border-line bg-white text-red-700" onClick={removeProject}>Delete</button>
      </>}
    >
      <Link to="/projects" className="text-sm font-semibold text-brand">← All projects</Link>
      <Async state={state} skeletons={2}>
        {(proj) => {
          const canEdit = proj.my_access === "owner" || proj.my_access === "editor";
          return (
            <>
              <section className="card space-y-4 p-5" aria-label="Progress">
                <div className="flex items-center justify-between gap-2">
                  <StatusPill status={proj.status} />
                  <p className="text-sm font-bold" data-testid="percent">{proj.progress.percent_complete}% complete</p>
                </div>
                <ProgressBar value={proj.progress.percent_complete} label="Overall progress" />
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <Stat label="Stages done" value={`${proj.progress.stages_completed}/${proj.progress.stages_total}`} />
                  <Stat label="In progress" value={proj.progress.stages_in_progress} />
                  <Stat label="Tasks done" value={`${proj.progress.tasks_completed}/${proj.progress.tasks_total}`} />
                  <Stat label="Tasks pending" value={proj.progress.tasks_pending} />
                </div>
                {proj.description && <p className="text-sm text-muted">{proj.description}</p>}
                {!canEdit && <Notice>You have read-only access to this project.</Notice>}
              </section>
              <ul className="space-y-3" aria-label="Stages">
                {proj.stages.map((s) => <Stage key={s.id} stage={s} canEdit={canEdit} reload={state.reload} run={run} />)}
              </ul>
              <Members project={proj} isOwner={proj.my_access === "owner"} run={run} />
              {editing && (
                <ProjectForm title="Edit project" submitLabel="Save changes" initial={proj} onClose={() => setEditing(false)}
                  onSubmit={async (d) => { await api.updateProject(id, d); toast("Project updated"); setEditing(false); state.reload(); }} />
              )}
            </>
          );
        }}
      </Async>
    </ToolShell>
  );
}
