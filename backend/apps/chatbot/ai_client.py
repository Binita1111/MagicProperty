"""AI provider integration. Only this file knows about the external APIs.

Configure with environment variables (never hardcode keys):
    AI_PROVIDER=anthropic | openai | none
    AI_API_KEY=...            (secret: never logged, never sent to the browser)
    AI_MODEL=...              (see your provider's current model list)
    AI_BASE_URL=...           (openai only; e.g. https://generativelanguage.googleapis.com/v1beta/openai/ for Gemini)
    AI_TIMEOUT_SECONDS=20
To support another provider, add a class with `complete(system, messages)` and register it in CLIENTS.
"""
import json
import logging
import time
import urllib.error
import urllib.request
from urllib.parse import urlsplit

from django.conf import settings
from django.core.cache import cache

logger = logging.getLogger(__name__)


class AIUnavailable(Exception):
    """Raised for any reason the AI could not answer (no key, timeout, HTTP error, bad response, breaker open)."""


class Completion(str):
    """The reply text (a plain str, so callers that only want text keep working) plus usage information."""

    def __new__(cls, text, model="", input_tokens=None, output_tokens=None):
        obj = super().__new__(cls, text)
        obj.model, obj.input_tokens, obj.output_tokens = model, input_tokens, output_tokens
        return obj


def _post_json(url, headers, body, timeout):
    """POST JSON and return the parsed reply. Logs the failure TYPE (and HTTP status) only: never headers, bodies or keys."""
    req = urllib.request.Request(url, data=json.dumps(body).encode(), method="POST",
                                 headers={"content-type": "application/json", **headers})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:  # noqa: S310 - https URL from our own settings
            return json.loads(resp.read().decode())
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError, ValueError) as exc:
        logger.warning("AI request failed: %s%s", type(exc).__name__, f" (HTTP {exc.code})" if isinstance(exc, urllib.error.HTTPError) else "")
        raise AIUnavailable(type(exc).__name__) from exc


def _int_or_none(v):
    return v if isinstance(v, int) and v >= 0 else None


class BaseClient:
    def complete(self, system, messages):  # -> Completion
        raise NotImplementedError


class AnthropicClient(BaseClient):
    URL = "https://api.anthropic.com/v1/messages"

    def __init__(self, api_key, model, timeout, max_tokens):
        self.api_key, self.model, self.timeout, self.max_tokens = api_key, model, timeout, max_tokens

    def complete(self, system, messages):
        data = _post_json(self.URL, {"x-api-key": self.api_key, "anthropic-version": "2023-06-01"},
                          {"model": self.model, "max_tokens": self.max_tokens, "system": system, "messages": messages}, self.timeout)
        try:
            text = "".join(b.get("text", "") for b in data.get("content", []) if b.get("type") == "text").strip()
            usage = data.get("usage") or {}
        except (AttributeError, TypeError) as exc:
            raise AIUnavailable("bad response") from exc
        if not text:
            raise AIUnavailable("empty response")
        return Completion(text, data.get("model") or self.model, _int_or_none(usage.get("input_tokens")), _int_or_none(usage.get("output_tokens")))


class OpenAICompatibleClient(BaseClient):
    """Any server that speaks the OpenAI chat/completions protocol (OpenAI, Google Gemini's compatibility endpoint, Groq, Ollama ...)."""

    def __init__(self, api_key, model, timeout, max_tokens, base_url="https://api.openai.com/v1", tokens_param="max_tokens"):
        self.api_key, self.model, self.timeout, self.max_tokens = api_key, model, timeout, max_tokens
        self.url = base_url.rstrip("/") + "/chat/completions"
        self.tokens_param = tokens_param

    def complete(self, system, messages):
        data = _post_json(self.url, {"Authorization": f"Bearer {self.api_key}"},
                          {"model": self.model, self.tokens_param: self.max_tokens,
                           "messages": [{"role": "system", "content": system}, *messages]}, self.timeout)
        try:
            text = (data["choices"][0]["message"]["content"] or "").strip()
            usage = data.get("usage") or {}
        except (KeyError, IndexError, TypeError, AttributeError) as exc:
            raise AIUnavailable("bad response") from exc
        if not text:
            raise AIUnavailable("empty response")
        return Completion(text, data.get("model") or self.model, _int_or_none(usage.get("prompt_tokens")), _int_or_none(usage.get("completion_tokens")))


CLIENTS = {"anthropic": AnthropicClient, "openai": OpenAICompatibleClient}


def _safe_base_url(url):
    """https only, except a local model server (Ollama etc.) which may use http on this machine."""
    parts = urlsplit(url)
    return parts.scheme == "https" or (parts.scheme == "http" and parts.hostname in ("localhost", "127.0.0.1", "::1"))


def get_client():
    """Return a configured client, or raise AIUnavailable if AI is turned off / not configured."""
    provider = getattr(settings, "AI_PROVIDER", "none")
    key, model = getattr(settings, "AI_API_KEY", ""), getattr(settings, "AI_MODEL", "")
    local = provider == "openai" and urlsplit(getattr(settings, "AI_BASE_URL", "") or "").hostname in ("localhost", "127.0.0.1", "::1")
    if provider not in CLIENTS or not model or (not key and not local):  # a local model server needs no key
        raise AIUnavailable("AI provider not configured")
    timeout, max_tokens = getattr(settings, "AI_TIMEOUT_SECONDS", 20), getattr(settings, "AI_MAX_TOKENS", 700)
    if provider == "openai":
        base = getattr(settings, "AI_BASE_URL", "") or "https://api.openai.com/v1"
        if not _safe_base_url(base):
            raise AIUnavailable("AI_BASE_URL must be https")
        return OpenAICompatibleClient(key or "none", model, timeout, max_tokens, base, getattr(settings, "AI_TOKENS_PARAM", "max_tokens") or "max_tokens")
    return CLIENTS[provider](key, model, timeout, max_tokens)


# ---- circuit breaker: when the provider is down, stop making every user wait for a timeout ---------------------------
_FAILS, _OPEN_UNTIL = "chatbot:ai_failures", "chatbot:ai_open_until"


def breaker_open():
    return (cache.get(_OPEN_UNTIL) or 0) > time.time()


def _record(success):
    if success:
        cache.delete(_FAILS)
        return
    n = (cache.get(_FAILS) or 0) + 1
    cache.set(_FAILS, n, 300)
    if n >= getattr(settings, "AI_BREAKER_THRESHOLD", 3):
        cooldown = getattr(settings, "AI_BREAKER_COOLDOWN_SECONDS", 60)
        cache.set(_OPEN_UNTIL, time.time() + cooldown, cooldown)
        cache.delete(_FAILS)
        logger.error("AI provider failed %s times in a row; using fallback answers for %ss", n, cooldown)


def complete(system, messages):
    """Ask the configured AI. Raises AIUnavailable for any reason it cannot answer (including an open breaker)."""
    if breaker_open():
        raise AIUnavailable("temporarily disabled after repeated failures")
    client = get_client()  # "not configured" is not a failure and does not trip the breaker
    try:
        out = client.complete(system, messages)
    except AIUnavailable:
        _record(False)
        raise
    _record(True)
    return out


def describe():
    """Non-secret summary for admin screens and the setup check."""
    provider = getattr(settings, "AI_PROVIDER", "none")
    try:
        get_client()
        configured = True
    except AIUnavailable:
        configured = False
    return {"provider": provider, "model": getattr(settings, "AI_MODEL", ""), "configured": configured, "breaker_open": breaker_open()}
