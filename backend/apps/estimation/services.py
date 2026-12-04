"""Pure calculation logic (no HTTP). Easy to test and reuse."""
from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal

from django.conf import settings

from .models import COST_CATEGORIES, CostRate

CENT = Decimal("0.01")


def _q(x):
    return Decimal(x).quantize(CENT, rounding=ROUND_HALF_UP)


def resolve_rate(category, district, building_type, quality):
    """Pick the MOST SPECIFIC active rate: district > building type > quality > generic default."""
    best, best_score = None, -1
    for r in CostRate.objects.filter(category=category, is_active=True):
        if r.district and r.district.lower() != district.lower():
            continue
        if r.building_type and r.building_type != building_type:
            continue
        if r.quality and r.quality != quality:
            continue
        score = (4 if r.district else 0) + (2 if r.building_type else 0) + (1 if r.quality else 0)
        if score > best_score:
            best, best_score = r, score
    return best


def _quantity(basis, area, floors):
    return {
        CostRate.Basis.BUILTUP: area,
        CostRate.Basis.FOOTPRINT: area / Decimal(floors),
        CostRate.Basis.PER_FLOOR: Decimal(floors),
        CostRate.Basis.LUMP_SUM: Decimal(1),
    }[basis]


def calculate_estimate(district, building_type, area, floors, quality, material_cost=None, labor_cost=None):
    """Return {"total_cost", "breakdown", "warnings"}. Never invents a rate: missing ones are reported."""
    area = Decimal(area)
    lines, warnings, total = [], [], Decimal(0)
    stale_before = date.today() - timedelta(days=getattr(settings, "RATE_STALE_DAYS", 365))
    user_costs = {"materials": material_cost, "labor": labor_cost}
    for key, label in COST_CATEGORIES:
        entered = user_costs.get(key)
        if entered is not None:
            amount = _q(entered)
            lines.append({"category": key, "label": label, "basis": "user_entered", "quantity": "1",
                          "rate": str(amount), "amount": str(amount), "source": "Entered by you",
                          "effective_date": None, "rate_id": None})
            total += amount
            continue
        rate = resolve_rate(key, district, building_type, quality)
        if rate is None:
            warnings.append(f"No configured rate for '{label}'; it is not included in the total.")
            lines.append({"category": key, "label": label, "basis": None, "quantity": None, "rate": None,
                          "amount": None, "source": None, "effective_date": None, "rate_id": None})
            continue
        qty = _quantity(rate.basis, area, floors)
        amount = _q(qty * rate.rate_npr)
        total += amount
        if rate.effective_date < stale_before:
            warnings.append(f"The rate for '{label}' is dated {rate.effective_date} and may be out of date.")
        lines.append({"category": key, "label": label, "basis": rate.basis, "quantity": str(_q(qty)),
                      "rate": str(rate.rate_npr), "amount": str(amount), "source": rate.source,
                      "effective_date": rate.effective_date.isoformat(), "rate_id": rate.id})
    if material_cost is not None or labor_cost is not None:
        warnings.append("Your entered material/labor amounts are added on top of configured rates. "
                        "If those rates already include materials or labor, avoid counting them twice.")
    return {"total_cost": _q(total), "breakdown": lines, "warnings": warnings,
            "priced_lines": sum(1 for l in lines if l["amount"] is not None)}
