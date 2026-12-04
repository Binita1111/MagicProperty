import io
import shutil
import zipfile

from django.conf import settings
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient

from apps.accounts.tests.base import BaseAPITest
from apps.documents.models import Document, DocumentCategory
from apps.properties.models import Property

PDF = b"%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF"


def docx_bytes():
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w") as z:
        z.writestr("word/document.xml", "<x/>")
    return b.getvalue()


class DocumentTests(BaseAPITest):
    def setUp(self):
        super().setUp()
        self.cat = DocumentCategory.objects.create(name="Sale deeds", slug="sale-deeds", kind="property_document")

    def tearDown(self):
        shutil.rmtree(settings.PRIVATE_MEDIA_ROOT, ignore_errors=True)

    def upload(self, user=None, name="deed.pdf", data=PDF, **extra):
        f = SimpleUploadedFile(name, data, content_type="application/pdf")
        body = {"title": "My deed", "category": self.cat.id, "file": f, **extra}
        return self.client_for(user or self.seller).post("/api/documents/", body, format="multipart")

    def test_upload_and_metadata_never_leaks_path(self):
        r = self.upload()
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.data["original_name"], "deed.pdf")
        self.assertEqual(r.data["download_url"], f"/api/documents/{r.data['id']}/download/")
        self.assertNotIn("file", r.data)
        self.assertIn("not legal advice", r.data["disclaimer"])
        doc = Document.objects.get(pk=r.data["id"])
        self.assertNotIn("deed", doc.file.name)  # stored under a random name
        with self.assertRaises(ValueError):
            doc.file.url  # no public URL exists

    def test_auth_required(self):
        self.assertEqual(APIClient().get("/api/documents/").status_code, 401)
        self.assertEqual(APIClient().post("/api/documents/", {}).status_code, 401)

    def test_validation_rules(self):
        self.assertEqual(self.upload(name="x.exe", data=b"MZ").status_code, 400)
        self.assertEqual(self.upload(name="fake.pdf", data=b"not a pdf").status_code, 400)
        self.assertEqual(self.upload(name="e.pdf", data=b"").status_code, 400)
        self.assertEqual(self.upload(name="big.pdf", data=PDF + b"0" * (10 * 1024 * 1024 + 1)).status_code, 400)
        self.assertEqual(self.upload(name="a.docx", data=docx_bytes()).status_code, 201)
        self.assertEqual(self.upload(name="../../evil.pdf").status_code, 201)
        self.assertEqual(Document.objects.latest("id").original_name, "evil.pdf")
        inactive = DocumentCategory.objects.create(name="Old", slug="old", is_active=False)
        f = SimpleUploadedFile("a.pdf", PDF)
        self.assertEqual(self.client_for(self.seller).post("/api/documents/", {"title": "t", "category": inactive.id, "file": f}, format="multipart").status_code, 400)

    def test_private_documents_are_private(self):
        did = self.upload().data["id"]
        for u in (self.buyer, self.seller2):
            c = self.client_for(u)
            self.assertEqual(c.get(f"/api/documents/{did}/").status_code, 404)
            self.assertEqual(c.get(f"/api/documents/{did}/download/").status_code, 404)
            self.assertEqual(c.delete(f"/api/documents/{did}/").status_code, 404)
            self.assertEqual(c.get("/api/documents/").data["count"], 0)
        r = self.client_for(self.seller).get(f"/api/documents/{did}/download/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(b"".join(r.streaming_content), PDF)
        self.assertIn("attachment", r["Content-Disposition"])
        self.assertEqual(r["X-Content-Type-Options"], "nosniff")
        self.assertEqual(self.client_for(self.admin).get(f"/api/documents/{did}/download/").status_code, 200)
        self.assertEqual(APIClient().get(f"/api/documents/{did}/download/").status_code, 401)

    def test_sharing(self):
        did = self.upload().data["id"]
        o = self.client_for(self.seller)
        self.assertEqual(o.post(f"/api/documents/{did}/share/", {"email": "buyer@x.com"}, format="json").data["shared_with"], 1)
        self.assertEqual(self.client_for(self.buyer).get(f"/api/documents/{did}/download/").status_code, 200)
        self.assertEqual(self.buyer.notifications.count(), 1)
        self.assertEqual(self.client_for(self.buyer).post(f"/api/documents/{did}/share/", {"email": "seller2@x.com"}, format="json").status_code, 404)  # only owner shares
        self.assertEqual(o.post(f"/api/documents/{did}/share/", {"email": "nobody@x.com"}, format="json").status_code, 400)
        o.post(f"/api/documents/{did}/unshare/", {"email": "buyer@x.com"}, format="json")
        self.assertEqual(self.client_for(self.buyer).get(f"/api/documents/{did}/download/").status_code, 404)

    def test_templates_admin_only_publish_everyone_download(self):
        r = self.upload(is_template="true")
        self.assertEqual(r.status_code, 400)
        r = self.upload(user=self.admin, name="tpl.pdf", is_template="true")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(self.client_for(self.buyer).get(f"/api/documents/{r.data['id']}/download/").status_code, 200)
        self.assertEqual(self.client_for(self.buyer).get("/api/documents/?is_template=true").data["count"], 1)

    def test_edit_and_delete_own_only(self):
        did = self.upload().data["id"]
        o = self.client_for(self.seller)
        self.assertEqual(o.patch(f"/api/documents/{did}/", {"title": "Renamed"}, format="multipart").data["title"], "Renamed")
        path = Document.objects.get(pk=did).file.path
        self.assertEqual(o.delete(f"/api/documents/{did}/").status_code, 204)
        import os
        self.assertFalse(os.path.exists(path))

    def test_property_attachment_must_be_own(self):
        prop = Property.objects.create(seller=self.seller2, category=self.house, title="P", price=1, district="K", municipality="M")
        self.assertEqual(self.upload(property=prop.id).status_code, 400)
        self.assertEqual(self.upload(user=self.seller2, property=prop.id).status_code, 201)

    def test_category_admin_management(self):
        body = {"name": "Contracts", "slug": "contracts", "kind": "contract_template"}
        self.assertEqual(self.client_for(self.seller).post("/api/documents/categories/", body, format="json").status_code, 403)
        self.assertEqual(self.client_for(self.admin).post("/api/documents/categories/", body, format="json").status_code, 201)
        self.assertEqual(APIClient().get("/api/documents/categories/").status_code, 401)
        self.assertEqual(len(self.client_for(self.buyer).get("/api/documents/categories/").data), 2)
