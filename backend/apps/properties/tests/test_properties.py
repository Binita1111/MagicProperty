
import io

from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image
from rest_framework.test import APIClient

from apps.accounts.tests.base import BaseAPITest
from apps.properties.models import Property


def make_image(name="a.jpg", fmt="JPEG"):
    buf = io.BytesIO()
    Image.new("RGB", (20, 20), "red").save(buf, fmt)
    return SimpleUploadedFile(name, buf.getvalue(), content_type="image/jpeg")


class PropertyTests(BaseAPITest):
    def create(self, **kw):
        return self.client_for(self.seller).post(
            "/api/properties/",
            self.property_payload(**kw),
            format="json"
        )

    def test_seller_can_create_and_listing_is_auto_published(self):
        r = self.create(status="approved", seller=self.seller2.id)
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.data["status"], "approved")
        self.assertEqual(r.data["seller"], self.seller.id)

    def test_buyer_and_anonymous_cannot_create(self):
        self.assertEqual(
            self.client_for(self.buyer).post(
                "/api/properties/",
                self.property_payload(),
                format="json"
            ).status_code,
            403
        )
        self.assertEqual(
            APIClient().post(
                "/api/properties/",
                self.property_payload(),
                format="json"
            ).status_code,
            401
        )

    def test_validation(self):
        self.assertEqual(self.create(price="-5").status_code, 400)
        self.assertEqual(self.create(category=self.mason.id).status_code, 400)
        self.assertEqual(self.create(title="").status_code, 400)

    def test_new_listing_is_visible_to_buyers_immediately(self):
        pid = self.create().data["id"]
        self.assertEqual(APIClient().get("/api/properties/").data["count"], 1)
        self.assertEqual(APIClient().get(f"/api/properties/{pid}/").status_code, 200)
        self.assertEqual(self.client_for(self.buyer).get(f"/api/properties/{pid}/").status_code, 200)
        self.assertEqual(self.client_for(self.seller2).get(f"/api/properties/{pid}/").status_code, 200)
        self.assertEqual(self.client_for(self.buyer).post(f"/api/properties/{pid}/approve/").status_code, 403)
        self.assertEqual(self.client_for(self.seller).post(f"/api/properties/{pid}/approve/").status_code, 403)

    def test_other_seller_cannot_edit_or_delete(self):
        pid = self.create().data["id"]
        self.client_for(self.admin).post(f"/api/properties/{pid}/approve/")
        c2 = self.client_for(self.seller2)
        self.assertEqual(c2.patch(f"/api/properties/{pid}/", {"title": "Hacked"}, format="json").status_code, 403)
        self.assertEqual(c2.delete(f"/api/properties/{pid}/").status_code, 403)
        self.assertEqual(Property.objects.get(pk=pid).title, "Nice house")

    def test_owner_edit_stays_published_and_delete_deactivates(self):
        pid = self.create().data["id"]
        self.client_for(self.admin).post(f"/api/properties/{pid}/approve/")
        c = self.client_for(self.seller)
        r = c.patch(f"/api/properties/{pid}/", {"price": "100"}, format="json")
        self.assertEqual((r.status_code, r.data["status"]), (200, "approved"))
        self.assertEqual(c.delete(f"/api/properties/{pid}/").status_code, 204)
        self.assertEqual(Property.objects.get(pk=pid).status, "inactive")

    def test_inactive_listing_can_be_republished_by_owner(self):
        pid = self.create().data["id"]
        c = self.client_for(self.seller)
        self.assertEqual(
            c.post(
                f"/api/properties/{pid}/set-status/",
                {"status": "inactive"},
                format="json"
            ).status_code,
            200
        )
        r = c.post(
            f"/api/properties/{pid}/set-status/",
            {"status": "approved"},
            format="json"
        )
        self.assertEqual((r.status_code, r.data["status"]), (200, "approved"))

    def test_reject_needs_reason(self):
        pid = self.create().data["id"]
        a = self.client_for(self.admin)
        self.assertEqual(a.post(f"/api/properties/{pid}/reject/", {}).status_code, 400)
        r = a.post(
            f"/api/properties/{pid}/reject/",
            {"reason": "Blurry photos"},
            format="json"
        )
        self.assertEqual(r.data["status"], "rejected")

    def test_search_and_filters(self):
        def mk(**kw):
            pid = self.create(**kw).data["id"]
            self.client_for(self.admin).post(f"/api/properties/{pid}/approve/")

        mk(title="Cheap land", price="1000000", district="Lalitpur", municipality="Godawari", land_area="10")
        mk(title="Big villa", price="50000000", bedrooms=6)
        c = APIClient()
        q = lambda s: c.get("/api/properties/" + s).data["count"]

        self.assertEqual(q(""), 2)
        self.assertEqual(q("?district=lalitpur"), 1)
        self.assertEqual(q("?min_price=5000000"), 1)
        self.assertEqual(q("?max_price=5000000"), 1)
        self.assertEqual(q("?search=villa"), 1)
        self.assertEqual(q("?min_land_area=5"), 1)
        self.assertEqual(q(f"?category={self.house.id}&municipality=godawari"), 1)
        self.assertEqual(q("?ordering=-price&page_size=1"), 2)

    def test_image_upload_rules(self):
        pid = self.create().data["id"]
        url = f"/api/properties/{pid}/images/"
        c = self.client_for(self.seller)

        r = c.post(url, {"image": make_image()}, format="multipart")
        self.assertEqual(r.status_code, 201)

        bad_ext = SimpleUploadedFile(
            "evil.exe",
            b"MZ...",
            content_type="application/octet-stream"
        )
        self.assertEqual(
            c.post(url, {"image": bad_ext}, format="multipart").status_code,
            400
        )

        fake = SimpleUploadedFile(
            "fake.jpg",
            b"not really an image",
            content_type="image/jpeg"
        )
        self.assertEqual(
            c.post(url, {"image": fake}, format="multipart").status_code,
            400
        )

        # Another seller must be forbidden from uploading images.
        self.assertEqual(
            self.client_for(self.seller2).post(
                url,
                {"image": make_image()},
                format="multipart"
            ).status_code,
            403
        )

        img_id = r.data["id"]
        self.assertEqual(c.delete(f"{url}{img_id}/").status_code, 204)

    def test_favorites(self):
        pid = self.create().data["id"]
        self.client_for(self.admin).post(f"/api/properties/{pid}/approve/")
        b = self.client_for(self.buyer)

        self.assertEqual(b.post(f"/api/properties/{pid}/favorite/").status_code, 201)
        self.assertEqual(b.post(f"/api/properties/{pid}/favorite/").status_code, 200)
        self.assertEqual(b.get("/api/favorites/").data["count"], 1)
        self.assertEqual(APIClient().post(f"/api/properties/{pid}/favorite/").status_code, 401)
        self.assertEqual(b.delete(f"/api/properties/{pid}/favorite/").status_code, 204)
        self.assertEqual(b.get("/api/favorites/").data["count"], 0)


class InquiryTests(BaseAPITest):
    def setUp(self):
        super().setUp()
        self.prop = Property.objects.create(
            seller=self.seller,
            category=self.house,
            title="P",
            price=1,
            district="K",
            municipality="M",
            status="approved"
        )

    def test_full_flow(self):
        b = self.client_for(self.buyer)
        r = b.post(
            "/api/inquiries/",
            {"property": self.prop.id, "message": "Is it available?"},
            format="json"
        )
        self.assertEqual(r.status_code, 201)
        iid = r.data["id"]

        self.assertEqual(self.client_for(self.seller).get("/api/inquiries/?box=received").data["count"], 1)
        self.assertEqual(self.client_for(self.seller2).get("/api/inquiries/").data["count"], 0)
        self.assertEqual(self.client_for(self.seller2).get(f"/api/inquiries/{iid}/").status_code, 404)
        self.assertEqual(b.post(f"/api/inquiries/{iid}/respond/", {"response": "x"}, format="json").status_code, 403)

        r = self.client_for(self.seller).post(
            f"/api/inquiries/{iid}/respond/",
            {"response": "Yes!"},
            format="json"
        )
        self.assertEqual(r.data["status"], "responded")
        self.assertEqual(b.post(f"/api/inquiries/{iid}/close/").data["status"], "closed")

    def test_rules(self):
        self.assertEqual(
            APIClient().post(
                "/api/inquiries/",
                {"property": self.prop.id, "message": "hi"},
                format="json"
            ).status_code,
            401
        )
        self.assertEqual(
            self.client_for(self.seller).post(
                "/api/inquiries/",
                {"property": self.prop.id, "message": "hi"},
                format="json"
            ).status_code,
            400
        )

        self.prop.status = "pending"
        self.prop.save()

        self.assertEqual(
            self.client_for(self.buyer).post(
                "/api/inquiries/",
                {"property": self.prop.id, "message": "hi"},
                format="json"
            ).status_code,
            400
        )
