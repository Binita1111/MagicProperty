import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import * as api from "../lib/api";
import { useLocations } from "../lib/useLocations";
import { useAsync } from "../lib/useAsync";
import ToolShell from "../components/ToolsNav";
import { Async, Empty, Field, Modal, Notice, ProgressBar, StatusPill } from "../components/bits";
import { useUI } from "../components/UIProvider";

export function ProjectForm({ initial, onSubmit, onClose, title, submitLabel }) {
  const { districts } = useLocations();
  const [v, setV] = useState({ title: "", description: "", district: "", start_date: "", expected_completion: "", ...initial });
  const [errs, setErrs] = useState({});
  const [formError, setFormError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setV((s) => ({ ...s, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    const er = {};
    if (!v.title.trim()) er.title = "Give the project a name";
    if (v.start_date && v.expected_completion && v.expected_completion < v.start_date) er.expected_completion = "Completion cannot be before the start date";
    setErrs(er); setFormError(null);
    if (Object.keys(er).length) return;
    setBusy(true);
    try { await onSubmit({ ...v, title: v.title.trim(), start_date: v.start_date || null, expected_completion: v.expected_completion || null }); }
    catch (x) { setErrs(x.fieldErrors ?? {}); setFormError(x.message); }
    finally { setBusy(false); }
  }

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-3">
        {formError && <Notice kind="error">{formError}</Notice>}
        <Field id="pj-title" label="Project name" required value={v.title} onChange={set("title")} error={errs.title} maxLength={200} />
        <Field id="pj-desc" as="textarea" label="Description" value={v.description} onChange={set("description")} error={errs.description} />
        <Field id="pj-district" label="District" list="pj-districts" value={v.district} onChange={set("district")} error={errs.district} />
        <datalist id="pj-districts">{districts.map((d) => <option key={d} value={d} />)}</datalist>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="pj-start" type="date" label="Start date" value={v.start_date ?? ""} onChange={set("start_date")} error={errs.start_date} />
          <Field id="pj-end" type="date" label="Expected completion" value={v.expected_completion ?? ""} onChange={set("expected_completion")} error={errs.expected_completion} />
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary disabled:opacity-60" disabled={busy}>{busy ? "Saving…" : submitLabel}</button>
        </div>
      </form>
    </Modal>
  );
}

export default function ProjectsPage() {
  const nav = useNavigate();
  const { toast } = useUI();
  const [creating, setCreating] = useState(false);
  const projects = useAsync(api.listProjects, []);

  async function create(data) {
    const p = await api.createProject(data);
    toast("Project created with the standard construction stages");
    nav(`/projects/${p.id}`);
  }

  return (
    <ToolShell
      title="Construction projects"
      subtitle="Every new project starts with the standard construction stages. Add tasks, track progress and invite your team."
      path="/projects"
      actions={<button className="btn btn-primary" onClick={() => setCreating(true)}>＋ New project</button>}
    >
      <Async state={projects} skeletons={2}
        empty={<Empty icon="🏗️" title="No projects yet">Create a project to plan your construction stage by stage.</Empty>}>
        {(xs) => (
          <ul className="grid gap-4 sm:grid-cols-2">
            {xs.map((p) => (
              <li key={p.id}>
                <Link to={`/projects/${p.id}`} className="card block h-full space-y-3 p-4 transition hover:-translate-y-0.5 hover:shadow-lg" data-testid="project-card">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="min-w-0 truncate font-extrabold">{p.title}</h2>
                    <StatusPill status={p.status} />
                  </div>
                  <p className="text-xs text-muted">{p.district || "No district"}{p.my_access !== "owner" ? ` · you are ${p.my_access === "editor" ? "an editor" : "a viewer"}` : ""}</p>
                  <ProgressBar value={p.progress.percent_complete} label={`${p.title} progress`} />
                  <p className="text-xs text-muted">{p.progress.percent_complete}% · {p.progress.stages_completed}/{p.progress.stages_total} stages · {p.progress.tasks_completed}/{p.progress.tasks_total} tasks</p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Async>
      {creating && <ProjectForm title="New construction project" submitLabel="Create project" onClose={() => setCreating(false)} onSubmit={create} />}
    </ToolShell>
  );
}
