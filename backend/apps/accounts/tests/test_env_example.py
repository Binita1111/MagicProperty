"""Load the settings with EXACTLY the values in .env.example (as a new developer would after `cp .env.example .env`)
and check that every blank line falls back to a safe default."""
import json
import os
import re
import subprocess
import sys
from pathlib import Path

from django.conf import settings
from django.test import SimpleTestCase

PROBE = """
import json, os
os.environ["DJANGO_SETTINGS_MODULE"] = "config.settings"
import django; django.setup()
from django.conf import settings as s
print(json.dumps({k: (list(v) if isinstance(v, (list, tuple)) else v if isinstance(v, (bool, int)) else str(v)) for k, v in {
  "PRIVATE_MEDIA_ROOT": s.PRIVATE_MEDIA_ROOT, "EMAIL_BACKEND": s.EMAIL_BACKEND, "ADMIN_URL": s.ADMIN_URL, "CHANNELS": s.NOTIFICATION_EXTRA_CHANNELS,
  "PAYMENT_PROVIDERS": s.PAYMENT_PROVIDERS, "PAYMENT_PROVIDER": s.PAYMENT_PROVIDER, "AI_PROVIDER": s.AI_PROVIDER, "DB_NAME": s.DATABASES["default"]["NAME"],
  "DB_ENGINE": s.DATABASES["default"]["ENGINE"], "EMAIL_HOST": s.EMAIL_HOST, "ALLOWED_HOSTS": s.ALLOWED_HOSTS, "BACKEND_PUBLIC_URL": s.BACKEND_PUBLIC_URL,
  "NUM_PROXIES": s.REST_FRAMEWORK["NUM_PROXIES"], "LOG_FILE_HANDLER": "file" in s.LOGGING["handlers"], "EMAIL_PORT": s.EMAIL_PORT}.items()}))
"""


class EnvExampleBehaviourTests(SimpleTestCase):
    def load(self, text):
        env = {k: v for k, v in os.environ.items() if re.fullmatch(r"[A-Z0-9_]+", k) is None or k in ("PATH", "PYTHONPATH", "HOME", "LANG")}
        env.update({k: v for k, v in (m.groups() for m in re.finditer(r"^([A-Z][A-Z0-9_]+)=(.*)$", text, re.M))})
        env["SECRET_KEY"] = env.get("SECRET_KEY") or "t" * 60
        out = subprocess.run([sys.executable, "-c", PROBE], cwd=settings.BASE_DIR, env=env, capture_output=True, text=True, timeout=60)
        self.assertEqual(out.returncode, 0, out.stderr[-800:])
        return json.loads(out.stdout.strip().splitlines()[-1])

    def test_copying_env_example_unchanged_gives_a_safe_working_configuration(self):
        text = (Path(settings.BASE_DIR) / ".env.example").read_text(encoding="utf-8")
        got = self.load(text)
        self.assertTrue(got["PRIVATE_MEDIA_ROOT"].endswith("private_media") and os.path.isabs(got["PRIVATE_MEDIA_ROOT"]),
                        f"private documents must never default to the current directory: {got['PRIVATE_MEDIA_ROOT']!r}")
        self.assertIn("console.EmailBackend", got["EMAIL_BACKEND"], "no SMTP host -> console backend, not an empty backend")
        self.assertTrue(got["ADMIN_URL"].endswith("/") and got["ADMIN_URL"] != "/")
        self.assertEqual(got["CHANNELS"], ["apps.notifications.channels.EmailChannel"])
        self.assertEqual((got["PAYMENT_PROVIDER"], got["PAYMENT_PROVIDERS"]), ("sandbox", []))
        self.assertEqual(got["AI_PROVIDER"], "none")
        self.assertTrue(got["DB_ENGINE"].endswith("sqlite3"), "blank DB_NAME means SQLite")
        self.assertEqual(got["NUM_PROXIES"], 1)
        self.assertFalse(got["LOG_FILE_HANDLER"])

    def test_blank_lines_never_override_defaults_even_for_every_variable_at_once(self):
        blank = "\n".join(f"{m}=" for m in re.findall(r"^([A-Z][A-Z0-9_]+)=", (Path(settings.BASE_DIR) / ".env.example").read_text(encoding="utf-8"), re.M)
                          if m != "SECRET_KEY")
        got = self.load(blank + "\nDEBUG=True\n")
        self.assertTrue(got["PRIVATE_MEDIA_ROOT"].endswith("private_media"))
        self.assertIn("EmailBackend", got["EMAIL_BACKEND"])
        self.assertEqual(got["ADMIN_URL"], "admin/")
        self.assertIn("localhost", got["ALLOWED_HOSTS"])
        self.assertEqual(got["EMAIL_PORT"], 587)

    def test_a_real_value_still_wins_over_the_default(self):
        got = self.load("PRIVATE_MEDIA_ROOT=/srv/secure/docs\nADMIN_URL=staff-portal-x9/\nEMAIL_HOST=smtp.example.com\nPAYMENT_PROVIDERS=esewa,khalti\nLOG_FILE=/tmp/x.log\nDEBUG=True\n")
        self.assertEqual((got["PRIVATE_MEDIA_ROOT"], got["ADMIN_URL"], got["PAYMENT_PROVIDERS"], got["LOG_FILE_HANDLER"]),
                         ("/srv/secure/docs", "staff-portal-x9/", ["esewa", "khalti"], True))
        self.assertIn("smtp.EmailBackend", got["EMAIL_BACKEND"])
