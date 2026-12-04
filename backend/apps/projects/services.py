from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from .models import ConstructionProject, ProjectMember, ProjectStage, StageTask, StageTemplate


def access_level(user, project):
    """'owner' | 'editor' | 'viewer' | None. Admins count as owners."""
    if user.is_platform_admin or project.owner_id == user.id:
        return "owner"
    m = ProjectMember.objects.filter(project=project, user=user).first()
    return m.role if m else None


def can_edit(user, project):
    return access_level(user, project) in ("owner", "editor")


@transaction.atomic
def create_stages(project):
    """Copy active stage templates into the project and schedule them one after another."""
    cursor = project.start_date
    last_end = None
    for t in StageTemplate.objects.filter(is_active=True):
        start = end = None
        if cursor:
            start = cursor
            end = start + timedelta(days=max(t.estimated_days - 1, 0))
            cursor, last_end = end + timedelta(days=1), end
        stage = ProjectStage.objects.create(project=project, template=t, order=t.order, name=t.name,
                                            description=t.description, estimated_days=t.estimated_days,
                                            start_date=start, expected_end_date=end)
        StageTask.objects.bulk_create(
            [StageTask(stage=stage, title=title, order=i) for i, title in enumerate(t.default_checklist or [])])
    if last_end and not project.expected_completion:
        project.expected_completion = last_end
        project.save(update_fields=["expected_completion"])


def progress(project):
    stages = list(project.stages.all())
    tasks = StageTask.objects.filter(stage__project=project)
    total, done = tasks.count(), tasks.filter(is_done=True).count()
    finished = sum(1 for s in stages if s.status in ("completed", "skipped"))
    if total:
        pct = round(done * 100 / total, 1)
    else:
        pct = round(finished * 100 / len(stages), 1) if stages else 0.0
    return {"stages_total": len(stages), "stages_completed": finished,
            "stages_in_progress": sum(1 for s in stages if s.status == "in_progress"),
            "tasks_total": total, "tasks_completed": done, "tasks_pending": total - done,
            "percent_complete": pct}


def refresh_status(project):
    """Keep the project's overall status in step with its stages (never overrides 'on hold')."""
    if project.status == ConstructionProject.Status.ON_HOLD:
        return
    stages = list(project.stages.all())
    if stages and all(s.status in ("completed", "skipped") for s in stages):
        new = ConstructionProject.Status.COMPLETED
    elif any(s.status in ("in_progress", "completed") for s in stages):
        new = ConstructionProject.Status.IN_PROGRESS
    else:
        new = ConstructionProject.Status.PLANNING
    if new != project.status:
        project.status = new
        project.save(update_fields=["status", "updated_at"])


def set_stage_status(stage, status):
    stage.status = status
    stage.completed_at = timezone.now() if status == ProjectStage.Status.COMPLETED else None
    stage.save()
    refresh_status(stage.project)
