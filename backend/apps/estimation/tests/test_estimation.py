from datetime import date, timedelta
from decimal import Decimal

from rest_framework.test import APIClient

from apps.accounts.tests.base import BaseAPITest
from apps.estimation import services
from apps.estimation.models import CostEstimate, CostRate

TODAY = date.today()


def rate(category, value, basis="per_sqft_builtup", district="", btype="", quality="", eff=None, **kw):
    return CostRate.objects.create(category=category, rate_npr=value, basis=basis, district=district,
                                   building_type=btype, quality=quality, source="Test schedule",
                                   effective_date=eff or TODAY, **kw)


class CalculationTests(BaseAPITest):
    def calc(self, **kw):
        a = dict(district="Kathmandu", building_type="residential", area=1000, floors=2, quality="standard")
        a.update(kw)
        return services.calculate_estimate(a["district"], a["building_type"], a["area"], a["floors"], a["quality"],
                                           a.get("material_cost"), a.get("labor_cost"))

    def test_bases_and_totals(self):
        rate("structure", 100)                                   # 1000 * 100
        rate("foundation", 50, basis="per_sqft_footprint")       # (1000/2) * 50
        rate("plumbing", 1000, basis="per_floor")                # 2 * 1000
        rate("electrical", 7777, basis="lump_sum")
        r = self.calc()
        amounts = {l["category"]: l["amount"] for l in r["breakdown"] if l["amount"]}
        self.assertEqual(amounts, {"structure": "100000.00", "foundation": "25000.00", "plumbing": "2000.00",
                                   "electrical": "7777.00"})
        self.assertEqual(r["total_cost"], Decimal("134777.00"))

    def test_most_specific_rate_wins(self):
        rate("structure", 100)
        rate("structure", 120, quality="standard")
        rate("structure", 150, district="Kathmandu")
        rate("structure", 200, district="Pokhara")
        self.assertEqual(self.calc()["breakdown"][3]["rate"], "150.00")
        self.assertEqual(self.calc(district="Chitwan")["breakdown"][3]["rate"], "120.00")
        self.assertEqual(self.calc(district="Chitwan", quality="basic")["breakdown"][3]["rate"], "100.00")
        self.assertEqual(self.calc(district="pokhara")["breakdown"][3]["rate"], "200.00")

    def test_inactive_rates_ignored_and_missing_reported(self):
        rate("structure", 100, is_active=False)
        r = self.calc()
        self.assertEqual(r["priced_lines"], 0)
        self.assertEqual(len([w for w in r["warnings"] if w.startswith("No configured rate")]), 9)

    def test_user_entered_material_labor_and_warning(self):
        rate("structure", 100)
        r = self.calc(material_cost="500000", labor_cost=250000)
        self.assertEqual(r["total_cost"], Decimal("100000") + Decimal("750000"))
        self.assertTrue(any("twice" in w for w in r["warnings"]))

    def test_stale_rate_warning_and_traceability(self):
        rate("structure", 100, eff=TODAY - timedelta(days=800))
        r = self.calc()
        line = r["breakdown"][3]
        self.assertEqual(line["source"], "Test schedule")
        self.assertIsNotNone(line["effective_date"])
        self.assertTrue(any("out of date" in w for w in r["warnings"]))

    def test_rounding(self):
        rate("structure", "33.33")  # rates are stored to 2 decimals
        self.assertEqual(self.calc(area=Decimal("10.01"))["total_cost"], Decimal("333.63"))


class EstimateAPITests(BaseAPITest):
    URL = "/api/estimates/"
    body = {"district": "Kathmandu", "building_type": "residential", "built_up_area_sqft": "1500",
            "floors": 2, "quality": "standard", "title": "My house"}

    def test_auth_required(self):
        self.assertEqual(APIClient().post(self.URL, self.body, format="json").status_code, 401)
        self.assertEqual(APIClient().get(self.URL).status_code, 401)

    def test_create_store_and_retrieve_with_disclaimer(self):
        rate("structure", 100)
        rate("finishing", 50)
        c = self.client_for(self.buyer)
        r = c.post(self.URL, self.body, format="json")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.data["total_cost"], "225000.00")
        self.assertEqual(r.data["currency"], "NPR")
        self.assertIn("INDICATIVE", r.data["disclaimer"])
        self.assertEqual(len(r.data["breakdown"]), 9)
        # later rate changes must not change a stored estimate
        CostRate.objects.update(rate_npr=999)
        self.assertEqual(c.get(f"{self.URL}{r.data['id']}/").data["total_cost"], "225000.00")
        self.assertEqual(c.get(self.URL).data["count"], 1)

    def test_no_rates_configured_is_rejected_not_zero(self):
        r = self.client_for(self.buyer).post(self.URL, self.body, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertEqual(CostEstimate.objects.count(), 0)

    def test_user_costs_alone_can_make_an_estimate(self):
        r = self.client_for(self.buyer).post(self.URL, {**self.body, "material_cost": "1000000", "labor_cost": "400000"}, format="json")
        self.assertEqual((r.status_code, r.data["total_cost"]), (201, "1400000.00"))

    def test_input_validation(self):
        rate("structure", 100)
        c = self.client_for(self.buyer)
        for bad in ({"built_up_area_sqft": "0"}, {"built_up_area_sqft": "-5"}, {"floors": 0}, {"floors": 99},
                    {"quality": "luxury"}, {"building_type": "castle"}, {"material_cost": "-1"}, {"district": ""}):
            self.assertEqual(c.post(self.URL, {**self.body, **bad}, format="json").status_code, 400, bad)
        incomplete = {k: v for k, v in self.body.items() if k != "district"}
        self.assertEqual(c.post(self.URL, incomplete, format="json").status_code, 400)

    def test_estimates_are_private_and_deletable(self):
        rate("structure", 100)
        eid = self.client_for(self.buyer).post(self.URL, self.body, format="json").data["id"]
        o = self.client_for(self.seller)
        self.assertEqual(o.get(f"{self.URL}{eid}/").status_code, 404)
        self.assertEqual(o.get(self.URL).data["count"], 0)
        self.assertEqual(o.delete(f"{self.URL}{eid}/").status_code, 404)
        self.assertEqual(self.client_for(self.buyer).delete(f"{self.URL}{eid}/").status_code, 204)

    def test_rate_management_admin_only_and_transparent(self):
        body = {"category": "structure", "rate_npr": "1200", "source": "Dept. schedule 2026", "effective_date": "2026-01-01",
                "district": "Kathmandu"}
        self.assertEqual(self.client_for(self.seller).post(self.URL + "rates/", body, format="json").status_code, 403)
        self.assertEqual(APIClient().get(self.URL + "rates/").status_code, 401)
        a = self.client_for(self.admin)
        r = a.post(self.URL + "rates/", body, format="json")
        self.assertEqual(r.status_code, 201)
        self.assertIn("last_updated", r.data)
        self.assertEqual(a.post(self.URL + "rates/", body, format="json").status_code, 400)  # duplicate scope
        self.assertEqual(a.post(self.URL + "rates/", {**body, "category": "labor", "source": " "}, format="json").status_code, 400)
        self.assertEqual(a.post(self.URL + "rates/", {**body, "category": "labor", "rate_npr": "-1"}, format="json").status_code, 400)
        seen = self.client_for(self.buyer).get(self.URL + "rates/").data
        self.assertEqual(seen[0]["source"], "Dept. schedule 2026")
        a.patch(f"{self.URL}rates/{r.data['id']}/", {"is_active": False}, format="json")
        self.assertEqual(len(self.client_for(self.buyer).get(self.URL + "rates/").data), 0)
