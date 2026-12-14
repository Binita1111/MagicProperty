"""Documentation must not drift from the code: every environment variable the code reads must be listed in .env.example."""
import re
from pathlib import Path

from django.conf import settings
from django.test import SimpleTestCase


class EnvExampleTests(SimpleTestCase):
    def test_every_variable_read_by_the_code_is_documented_in_env_example(self):
        root = Path(settings.BASE_DIR)
        used = set()
        for path in list((root / "config").glob("*.py")) + list((root / "apps").rglob("*.py")):
            if "/tests/" in path.as_posix() or "migrations" in path.parts:
                continue
            used |= set(re.findall(r'config\(\s*"([A-Z][A-Z0-9_]+)"', path.read_text(encoding="utf-8")))
        documented = set(re.findall(r"^#?\s*([A-Z][A-Z0-9_]+)=", (root / ".env.example").read_text(encoding="utf-8"), re.M))
        self.assertEqual(sorted(used - documented), [], "add these variables to backend/.env.example")
        self.assertEqual(sorted(documented - used), [], "these are documented in .env.example but no code reads them")
