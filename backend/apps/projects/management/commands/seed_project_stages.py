from django.core.management.base import BaseCommand

from apps.projects.models import StageTemplate

# (name, [checklist], default_days). Durations and checklists are GENERIC STARTING POINTS only:
# administrators should edit them to match real practice.
STAGES = [
    ("Land and site verification", ["Verify ownership documents", "Check access road and boundaries", "Confirm land use / zoning"], 7),
    ("Survey", ["Boundary and topographic survey", "Soil testing"], 7),
    ("Architectural design", ["Gather requirements", "Draft plans", "Finalize drawings"], 21),
    ("Structural design", ["Structural analysis", "Structural drawings reviewed"], 14),
    ("Cost estimation and BOQ", ["Prepare bill of quantities", "Compare estimates"], 7),
    ("Approvals", ["Submit for municipal approval", "Obtain building permit"], 30),
    ("Contractor selection", ["Request quotations", "Check references", "Sign contract"], 14),
    ("Site preparation", ["Clear and level site", "Arrange water and power for construction"], 7),
    ("Foundation", ["Excavation", "Reinforcement inspection", "Concrete pour"], 30),
    ("Structure", ["Columns and beams", "Slabs", "Curing"], 60),
    ("Masonry", ["Wall construction", "Lintels and openings"], 30),
    ("Electrical and plumbing", ["Conduit and pipe layout", "Pressure and continuity tests"], 21),
    ("Plastering", ["Internal plaster", "External plaster"], 21),
    ("Flooring", ["Floor preparation", "Tiling / flooring"], 21),
    ("Painting", ["Primer", "Final coats"], 14),
    ("Fixtures", ["Doors and windows", "Sanitary and electrical fixtures"], 14),
    ("Inspection", ["Snag list", "Engineer inspection"], 7),
    ("Handover", ["Fix snag items", "Collect documents and warranties", "Handover"], 3),
]


class Command(BaseCommand):
    help = "Create the default construction workflow stages (safe to re-run; existing stages are kept)."

    def handle(self, *args, **opts):
        n = 0
        for order, (name, checklist, days) in enumerate(STAGES, start=1):
            _, created = StageTemplate.objects.get_or_create(
                order=order, name=name, defaults={"default_checklist": checklist, "estimated_days": days})
            n += created
        if opts.get("verbosity", 1):
            self.stdout.write(self.style.SUCCESS(f"{n} stage templates created."))
