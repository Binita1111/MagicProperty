from datetime import date

from django.core.management import call_command
from rest_framework.test import APIClient

from apps.accounts.tests.base import BaseAPITest
from apps.projects.models import ConstructionProject, StageTask, StageTemplate


class ProjectTests(BaseAPITest):
    URL = "/api/projects/"

    def setUp(self):
        super().setUp()
        call_command("seed_project_stages", verbosity=0)

    def make(self, user=None, **kw):
        body = {"title": "My home", "district": "Kathmandu", "start_date": "2026-03-01"}
        body.update(kw)
        return self.client_for(user or self.buyer).post(self.URL, body, format="json")

    def test_seed_has_all_18_stages_and_is_idempotent(self):
        self.assertEqual(StageTemplate.objects.count(), 18)
        call_command("seed_project_stages", verbosity=0)
        self.assertEqual(StageTemplate.objects.count(), 18)
        r = self.client_for(self.buyer).get(self.URL + "templates/")
        self.assertEqual((r.data[0]["name"], r.data[-1]["name"]), ("Land and site verification", "Handover"))

    def test_create_copies_stages_checklists_and_schedules(self):
        r = self.make()
        self.assertEqual(r.status_code, 201)
        d = self.client_for(self.buyer).get(f"{self.URL}{r.data['id']}/").data
        self.assertEqual(len(d["stages"]), 18)
        first, second = d["stages"][0], d["stages"][1]
        self.assertEqual(first["start_date"], "2026-03-01")
        self.assertEqual(first["expected_end_date"], "2026-03-07")           # 7 days
        self.assertEqual(second["start_date"], "2026-03-08")                 # sequential
        self.assertEqual(len(first["tasks"]), 3)
        self.assertIsNotNone(d["expected_completion"])
        self.assertEqual(d["progress"]["tasks_completed"], 0)
        self.assertEqual(d["my_access"], "owner")

    def test_no_start_date_means_no_schedule(self):
        pid = self.make(start_date=None).data["id"]
        d = self.client_for(self.buyer).get(f"{self.URL}{pid}/").data
        self.assertIsNone(d["stages"][0]["start_date"])

    def test_inactive_template_excluded_and_admin_edits_workflow(self):
        StageTemplate.objects.filter(name="Painting").update(is_active=False)
        pid = self.make().data["id"]
        self.assertEqual(ConstructionProject.objects.get(pk=pid).stages.count(), 17)
        self.assertEqual(self.client_for(self.buyer).post(self.URL + "templates/", {"order": 99, "name": "x"}, format="json").status_code, 403)
        r = self.client_for(self.admin).post(self.URL + "templates/", {"order": 19, "name": "Landscaping", "default_checklist": ["Plant"], "estimated_days": 5}, format="json")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(self.client_for(self.admin).post(self.URL + "templates/", {"order": 20, "name": "Bad", "default_checklist": "oops"}, format="json").status_code, 400)

    def test_validation(self):
        self.assertEqual(self.make(expected_completion="2026-01-01").status_code, 400)
        self.assertEqual(self.make(title="").status_code, 400)
        self.assertEqual(APIClient().post(self.URL, {"title": "x"}, format="json").status_code, 401)

    def test_project_privacy(self):
        pid = self.make().data["id"]
        o = self.client_for(self.seller)
        self.assertEqual(o.get(f"{self.URL}{pid}/").status_code, 404)
        self.assertEqual(o.get(self.URL).data["count"], 0)
        self.assertEqual(o.patch(f"{self.URL}{pid}/", {"title": "x"}, format="json").status_code, 404)
        self.assertEqual(o.delete(f"{self.URL}{pid}/").status_code, 404)
        stage_id = ConstructionProject.objects.get(pk=pid).stages.first().id
        self.assertEqual(o.patch(f"{self.URL}stages/{stage_id}/", {"status": "completed"}, format="json").status_code, 404)
        task_id = StageTask.objects.filter(stage_id=stage_id).first().id
        self.assertEqual(o.patch(f"{self.URL}tasks/{task_id}/", {"is_done": True}, format="json").status_code, 404)

    def test_members_view_vs_edit(self):
        pid = self.make().data["id"]
        owner = self.client_for(self.buyer)
        self.assertEqual(owner.post(f"{self.URL}{pid}/members/", {"email": "seller@x.com", "role": "viewer"}, format="json").status_code, 201)
        self.assertEqual(owner.post(f"{self.URL}{pid}/members/", {"email": "pro@x.com", "role": "editor"}, format="json").status_code, 201)
        self.assertEqual(owner.post(f"{self.URL}{pid}/members/", {"email": "ghost@x.com"}, format="json").status_code, 400)
        self.assertEqual(self.seller.notifications.count(), 1)
        stage = ConstructionProject.objects.get(pk=pid).stages.first()
        task = stage.tasks.first()
        viewer, editor = self.client_for(self.seller), self.client_for(self.provider_user)
        self.assertEqual(viewer.get(f"{self.URL}{pid}/").status_code, 200)
        self.assertEqual(viewer.get(f"{self.URL}{pid}/").data["my_access"], "viewer")
        self.assertEqual(viewer.get(f"{self.URL}{pid}/progress/").status_code, 200)
        self.assertEqual(viewer.patch(f"{self.URL}tasks/{task.id}/", {"is_done": True}, format="json").status_code, 403)
        self.assertEqual(viewer.patch(f"{self.URL}stages/{stage.id}/", {"status": "in_progress"}, format="json").status_code, 403)
        self.assertEqual(viewer.patch(f"{self.URL}{pid}/", {"title": "hijack"}, format="json").status_code, 403)
        self.assertEqual(viewer.delete(f"{self.URL}{pid}/").status_code, 403)
        self.assertEqual(viewer.post(f"{self.URL}{pid}/members/", {"email": "admin@x.com"}, format="json").status_code, 403)
        self.assertEqual(editor.patch(f"{self.URL}tasks/{task.id}/", {"is_done": True}, format="json").status_code, 200)
        self.assertEqual(editor.patch(f"{self.URL}{pid}/", {"title": "hijack"}, format="json").status_code, 403)  # editors can't change the project itself
        self.assertEqual(owner.delete(f"{self.URL}{pid}/members/{self.seller.id}/").status_code, 204)
        self.assertEqual(viewer.get(f"{self.URL}{pid}/").status_code, 404)

    def test_progress_and_status_flow(self):
        pid = self.make().data["id"]
        c = self.client_for(self.buyer)
        project = ConstructionProject.objects.get(pk=pid)
        stage = project.stages.first()
        for t in stage.tasks.all():
            r = c.patch(f"{self.URL}tasks/{t.id}/", {"is_done": True}, format="json")
            self.assertIsNotNone(r.data["completed_at"])
        p = c.get(f"{self.URL}{pid}/progress/").data
        self.assertEqual(p["tasks_completed"], 3)
        self.assertEqual(p["tasks_pending"], p["tasks_total"] - 3)
        self.assertGreater(p["percent_complete"], 0)
        r = c.patch(f"{self.URL}stages/{stage.id}/", {"status": "completed"}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertIsNotNone(r.data["completed_at"])
        project.refresh_from_db()
        self.assertEqual(project.status, "in_progress")
        t = stage.tasks.first()
        self.assertIsNone(c.patch(f"{self.URL}tasks/{t.id}/", {"is_done": False}, format="json").data["completed_at"])
        for s in project.stages.exclude(pk=stage.pk):
            c.patch(f"{self.URL}stages/{s.id}/", {"status": "skipped"}, format="json")
        project.refresh_from_db()
        self.assertEqual(project.status, "completed")

    def test_stage_updates_and_custom_tasks(self):
        pid = self.make().data["id"]
        c = self.client_for(self.buyer)
        stage = ConstructionProject.objects.get(pk=pid).stages.first()
        r = c.patch(f"{self.URL}stages/{stage.id}/", {"description": "Updated", "estimated_days": 10}, format="json")
        self.assertEqual(r.data["description"], "Updated")
        self.assertEqual(c.patch(f"{self.URL}stages/{stage.id}/", {"start_date": "2026-05-01", "expected_end_date": "2026-04-01"}, format="json").status_code, 400)
        self.assertEqual(c.patch(f"{self.URL}stages/{stage.id}/", {"status": "bogus"}, format="json").status_code, 400)
        self.assertEqual(c.patch(f"{self.URL}stages/{stage.id}/", {"name": "Renamed"}, format="json").data["name"], stage.name)  # name is fixed
        t = c.post(f"{self.URL}stages/{stage.id}/tasks/", {"title": "Buy cement"}, format="json")
        self.assertEqual(t.status_code, 201)
        self.assertEqual(c.delete(f"{self.URL}tasks/{t.data['id']}/").status_code, 204)

    def test_admin_can_see_everything(self):
        pid = self.make().data["id"]
        self.assertEqual(self.client_for(self.admin).get(f"{self.URL}{pid}/").status_code, 200)

    def test_property_link_must_be_own(self):
        from apps.properties.models import Property
        prop = Property.objects.create(seller=self.seller2, category=self.house, title="P", price=1, district="K", municipality="M")
        self.assertEqual(self.make(property=prop.id).status_code, 400)
        self.assertEqual(self.make(user=self.seller2, property=prop.id).status_code, 201)
