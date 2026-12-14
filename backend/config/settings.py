"""Magic Property settings. Secrets come from the .env file, never hardcoded."""
from datetime import timedelta
from pathlib import Path

from decouple import Csv, UndefinedValueError
from decouple import config as _config

_UNSET = object()


def config(name, default=_UNSET, cast=_UNSET):
    """python-decouple, except a BLANK value (a line such as `NAME=` copied from .env.example) counts as "not set" and uses the default.
    Without this, `PRIVATE_MEDIA_ROOT=` would mean "store private documents in the current directory" and `EMAIL_BACKEND=` would break email."""
    kwargs = {} if cast is _UNSET else {"cast": cast}
    if str(_config(name, default="")).strip() == "":
        if default is _UNSET:
            raise UndefinedValueError(f"{name} not found. Declare it as environment variable or in .env.")
        return _config("__BLANK_FALLBACK__" + name, default=default, **kwargs)  # a name that is never set: decouple applies default + cast
    return _config(name, **kwargs)

BASE_DIR = Path(__file__).resolve().parent.parent

SECRET_KEY = config("SECRET_KEY")
DEBUG = config("DEBUG", default=False, cast=bool)
# The OpenAPI schema and Swagger page expose every endpoint: enabled in development, disabled in production unless you opt in.
API_DOCS_ENABLED = config("API_DOCS_ENABLED", default=DEBUG, cast=bool)
# Path of the Django admin site (must end with "/"). Change it in production so scanners do not find the login page at /admin/.
ADMIN_URL = config("ADMIN_URL", default="admin/")
ALLOWED_HOSTS = config("ALLOWED_HOSTS", default="localhost,127.0.0.1", cast=Csv())

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    # third party
    "rest_framework",
    "rest_framework_simplejwt",
    "rest_framework_simplejwt.token_blacklist",
    "corsheaders",
    "django_filters",
    "drf_spectacular",
    # our apps
    "apps.accounts",
    "apps.categories",
    "apps.locations",
    "apps.properties",
    "apps.services",
    "apps.inquiries",
    "apps.notifications",
    "apps.reviews",
    "apps.recommendations",
    "apps.chatbot",
    "apps.documents",
    "apps.estimation",
    "apps.projects",
    "apps.payments",
    "apps.interest",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ]
        },
    }
]

# Database: SQLite locally, PostgreSQL when DB_NAME is set.
if config("DB_NAME", default=""):
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": config("DB_NAME"),
            "USER": config("DB_USER"),
            "PASSWORD": config("DB_PASSWORD"),
            "HOST": config("DB_HOST", default="localhost"),
            "PORT": config("DB_PORT", default="5432"),
            "CONN_MAX_AGE": config("CONN_MAX_AGE", default=60, cast=int),
        }
    }
else:
    DATABASES = {
        "default": {"ENGINE": "django.db.backends.sqlite3", "NAME": BASE_DIR / "db.sqlite3"}
    }

AUTH_USER_MODEL = "accounts.User"
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "en-us"
TIME_ZONE = "Asia/Kathmandu"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
MEDIA_URL = "media/"
MEDIA_ROOT = BASE_DIR / "media"
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# Private documents live OUTSIDE MEDIA_ROOT and are never served by a public URL.
PRIVATE_MEDIA_ROOT = config("PRIVATE_MEDIA_ROOT", default=str(BASE_DIR / "private_media"))
MAX_DOCUMENT_SIZE_MB = 10

# Cost rates older than this many days trigger a warning in estimates
RATE_STALE_DAYS = 365

# Upload limits
DATA_UPLOAD_MAX_MEMORY_SIZE = 10 * 1024 * 1024
MAX_IMAGE_SIZE_MB = 5
MAX_IMAGE_PIXELS = config("MAX_IMAGE_PIXELS", default=40_000_000, cast=int)  # width x height; blocks decompression-bomb uploads

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": ["rest_framework_simplejwt.authentication.JWTAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticatedOrReadOnly"],
    "DEFAULT_PAGINATION_CLASS": "rest_framework.pagination.PageNumberPagination",
    "PAGE_SIZE": 12,
    "EXCEPTION_HANDLER": "config.exceptions.api_exception_handler",
    # Rate limits identify a client by IP. Behind nginx the real client is the LAST address in X-Forwarded-For (the one nginx appended);
    # anything before it is attacker-controlled. 1 = trust exactly one proxy (nginx). Set 0 only if gunicorn is exposed directly.
    "NUM_PROXIES": config("TRUSTED_PROXY_COUNT", default=1, cast=int),
    "DEFAULT_FILTER_BACKENDS": [
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ],
    "DEFAULT_THROTTLE_CLASSES": [
        "rest_framework.throttling.AnonRateThrottle",
        "rest_framework.throttling.UserRateThrottle",
    ],
    # Per-client request limits. Tune with THROTTLE_<NAME> (e.g. THROTTLE_AUTH=10/minute). Format: <count>/<second|minute|hour|day>.
    "DEFAULT_THROTTLE_RATES": {
        "anon": config("THROTTLE_ANON", default="200/hour"), "user": config("THROTTLE_USER", default="2000/hour"),
        "auth": config("THROTTLE_AUTH", default="20/minute"), "chatbot": config("THROTTLE_CHATBOT", default="30/minute"),
        "webhook": config("THROTTLE_WEBHOOK", default="120/minute"), "download": config("THROTTLE_DOWNLOAD", default="60/minute"),
    },
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=30),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=7),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
}

SPECTACULAR_SETTINGS = {
    "TITLE": "Magic Property API",
    "VERSION": "1.0.0",
    "DESCRIPTION": "Real estate and construction marketplace for Nepal. Authenticate with `Authorization: Bearer <access token>`.",
    "COMPONENT_SPLIT_REQUEST": True,
    "ENUM_NAME_OVERRIDES": {
        "UserRoleEnum": "apps.accounts.models.User.Role",
        "PropertyStatusEnum": "apps.properties.models.Property.Status",
        "ServiceRequestStatusEnum": "apps.services.models.ServiceRequest.Status",
        "InquiryStatusEnum": "apps.inquiries.models.PropertyInquiry.Status",
        "PaymentStatusEnum": "apps.payments.models.Payment.Status",
        "ProjectStatusEnum": "apps.projects.models.ConstructionProject.Status",
        "StageStatusEnum": "apps.projects.models.ProjectStage.Status",
        "MemberRoleEnum": "apps.projects.models.ProjectMember.Role",
        "MessageRoleEnum": "apps.chatbot.models.Message.Role",
    },
}

CORS_ALLOWED_ORIGINS = config("CORS_ALLOWED_ORIGINS", default="http://localhost:5173,http://localhost:3000", cast=Csv())

# Extra notification channels (the database channel is always on). Example: ["apps.notifications.channels.EmailChannel"]
# Every in-app notification is also emailed (users can opt out of non-security mail). The console backend is used until EMAIL_HOST is set.
# Blank (or unset) means the default email channel; write "none" to turn emailing off completely.
NOTIFICATION_EXTRA_CHANNELS = [c for c in (config("NOTIFICATION_EXTRA_CHANNELS", default="", cast=Csv()) or ["apps.notifications.channels.EmailChannel"]) if c.lower() != "none"]
# Send emails from a background thread so a slow SMTP server never delays an API response (recommended in production).
EMAIL_SEND_IN_BACKGROUND = config("EMAIL_SEND_IN_BACKGROUND", default=False, cast=bool)
EMAIL_VERIFICATION_MAX_AGE_DAYS = config("EMAIL_VERIFICATION_MAX_AGE_DAYS", default=3, cast=int)

# AI assistant. Keys come ONLY from environment variables. AI_PROVIDER=none uses the safe fallback.
AI_PROVIDER = config("AI_PROVIDER", default="none")
AI_API_KEY = config("AI_API_KEY", default="")
AI_MODEL = config("AI_MODEL", default="")
AI_TIMEOUT_SECONDS = config("AI_TIMEOUT_SECONDS", default=20, cast=int)
AI_MAX_TOKENS = config("AI_MAX_TOKENS", default=700, cast=int)
# AI_PROVIDER: "anthropic" | "openai" (any OpenAI-compatible chat/completions API: OpenAI, Gemini, Groq, a local Ollama ...) | "none".
# For "openai" set AI_BASE_URL (default https://api.openai.com/v1). AI_TOKENS_PARAM is the name of the output-limit field some APIs rename.
AI_BASE_URL = config("AI_BASE_URL", default="")
AI_TOKENS_PARAM = config("AI_TOKENS_PARAM", default="max_tokens")
# After this many consecutive AI failures the assistant answers from the fallback for AI_BREAKER_COOLDOWN_SECONDS instead of making users wait for timeouts.
AI_BREAKER_THRESHOLD = config("AI_BREAKER_THRESHOLD", default=3, cast=int)
AI_BREAKER_COOLDOWN_SECONDS = config("AI_BREAKER_COOLDOWN_SECONDS", default=60, cast=int)
CHATBOT_DAILY_MESSAGE_LIMIT = config("CHATBOT_DAILY_MESSAGE_LIMIT", default=100, cast=int)  # per user per 24 h: cost control

# Payments.
#   PAYMENT_MODE      "sandbox" -> test gateways (default, no real money) | "live" -> production gateways (needs production credentials)
#   PAYMENT_PROVIDERS comma list of enabled gateways, e.g. "esewa,khalti" (falls back to PAYMENT_PROVIDER). "sandbox" (the built-in fake) is refused in live mode.
#   eSewa: ESEWA_PRODUCT_CODE / ESEWA_SECRET_KEY (sandbox falls back to eSewa's published test values). Khalti: KHALTI_SECRET_KEY (from your Khalti merchant dashboard).
#   BACKEND_PUBLIC_URL must be the public https URL of THIS API: gateways redirect the customer back to it.
PAYMENT_MODE = config("PAYMENT_MODE", default="sandbox")
PAYMENT_PROVIDER = config("PAYMENT_PROVIDER", default="sandbox")
PAYMENT_PROVIDERS = config("PAYMENT_PROVIDERS", default="", cast=Csv())
PAYMENT_PENDING_TTL_MINUTES = config("PAYMENT_PENDING_TTL_MINUTES", default=60, cast=int)
BACKEND_PUBLIC_URL = config("BACKEND_PUBLIC_URL", default="http://127.0.0.1:8000")
ESEWA_PRODUCT_CODE = config("ESEWA_PRODUCT_CODE", default="")
ESEWA_SECRET_KEY = config("ESEWA_SECRET_KEY", default="")
KHALTI_SECRET_KEY = config("KHALTI_SECRET_KEY", default="")
KHALTI_WEBSITE_URL = config("KHALTI_WEBSITE_URL", default="")
PAYMENT_WEBHOOK_SECRET = config("PAYMENT_WEBHOOK_SECRET", default="")  # shared secret used to sign webhooks

# Email: prints to the terminal until EMAIL_HOST is set; then real SMTP is used. Credentials come ONLY from the environment.
EMAIL_HOST = config("EMAIL_HOST", default="")
# EMAIL_BACKEND may be set explicitly (e.g. django.core.mail.backends.filebased.EmailBackend with EMAIL_FILE_PATH for development).
EMAIL_BACKEND = config("EMAIL_BACKEND", default="django.core.mail.backends.smtp.EmailBackend" if EMAIL_HOST else "django.core.mail.backends.console.EmailBackend")
EMAIL_FILE_PATH = config("EMAIL_FILE_PATH", default="/tmp/magicproperty-emails")
EMAIL_PORT = config("EMAIL_PORT", default=587, cast=int)
EMAIL_HOST_USER = config("EMAIL_HOST_USER", default="")
EMAIL_HOST_PASSWORD = config("EMAIL_HOST_PASSWORD", default="")
EMAIL_USE_TLS = config("EMAIL_USE_TLS", default=True, cast=bool)
EMAIL_USE_SSL = config("EMAIL_USE_SSL", default=False, cast=bool)
EMAIL_TIMEOUT = config("EMAIL_TIMEOUT", default=10, cast=int)
DEFAULT_FROM_EMAIL = config("DEFAULT_FROM_EMAIL", default="Magic Property <no-reply@localhost>")
FRONTEND_URL = config("FRONTEND_URL", default="http://localhost:5173")

CSRF_TRUSTED_ORIGINS = config("CSRF_TRUSTED_ORIGINS", default="", cast=Csv())
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = "DENY"
SECURE_REFERRER_POLICY = "same-origin"
CORS_ALLOW_CREDENTIALS = False

# Rate limits and the AI circuit breaker keep counters in the cache. The default (per-process memory) is fine for development, but with several
# gunicorn workers every worker counts separately. Set REDIS_URL (and `pip install redis`) so all workers share one set of counters.
_REDIS_URL = config("REDIS_URL", default="")
if _REDIS_URL:
    CACHES = {"default": {"BACKEND": "django.core.cache.backends.redis.RedisCache", "LOCATION": _REDIS_URL}}

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {"std": {"format": "%(asctime)s %(levelname)s %(name)s: %(message)s"}},
    "handlers": {"console": {"class": "logging.StreamHandler", "formatter": "std"}},
    "root": {"handlers": ["console"], "level": config("LOG_LEVEL", default="INFO")},
}
# LOG_FILE=/var/log/magicproperty/app.log  -> also write a rotating file (10 MB x 5). Console/journald logging stays on either way.
_LOG_FILE = config("LOG_FILE", default="")
if _LOG_FILE:
    LOGGING["handlers"]["file"] = {"class": "logging.handlers.RotatingFileHandler", "filename": _LOG_FILE, "maxBytes": 10_000_000,
                                   "backupCount": 5, "formatter": "std", "encoding": "utf-8"}
    LOGGING["root"]["handlers"].append("file")

if not DEBUG:
    SECURE_SSL_REDIRECT = True
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_HSTS_SECONDS = 31536000
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SECURE_HSTS_PRELOAD = True
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")

# Faster password hashing ONLY while running tests
import sys  # noqa: E402

# Exactly `manage.py test ...`: a stray "test" argument to gunicorn or any other process must never weaken password hashing.
if len(sys.argv) > 1 and sys.argv[0].endswith("manage.py") and sys.argv[1] == "test":
    PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]
    MEDIA_ROOT = BASE_DIR / "test_media"
    PRIVATE_MEDIA_ROOT = str(BASE_DIR / "test_private_media")
