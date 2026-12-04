"""AI provider integration. Only this file knows about the external API.

Configure with environment variables (never hardcode keys):
    AI_PROVIDER=anthropic   (or "none" to always use the safe fallback)
    AI_API_KEY=...
    AI_MODEL=...
    AI_TIMEOUT_SECONDS=20
To support another provider, add a class with `complete(system, messages)` and register it in CLIENTS.
"""
import json
import logging
import urllib.error
import urllib.request

from django.conf import settings

logger = logging.getLogger(__name__)


class AIUnavailable(Exception):
    """Raised for any reason the AI could not answer (no key, timeout, HTTP error, bad response)."""


class BaseClient:
    def complete(self, system, messages):  # -> str
        raise NotImplementedError


class AnthropicClient(BaseClient):
    URL = "https://api.anthropic.com/v1/messages"

    def __init__(self, api_key, model, timeout, max_tokens):
        self.api_key, self.model, self.timeout, self.max_tokens = api_key, model, timeout, max_tokens

    def complete(self, system, messages):
        body = json.dumps({"model": self.model, "max_tokens": self.max_tokens, "system": system,
                           "messages": messages}).encode()
        req = urllib.request.Request(self.URL, data=body, method="POST", headers={
            "content-type": "application/json", "x-api-key": self.api_key, "anthropic-version": "2023-06-01"})
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:  # noqa: S310 - fixed https URL
                data = json.loads(resp.read().decode())
            text = "".join(b.get("text", "") for b in data.get("content", []) if b.get("type") == "text").strip()
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError, ValueError) as exc:
            # Log the type only: never log headers or the key.
            logger.warning("AI request failed: %s", type(exc).__name__)
            raise AIUnavailable(type(exc).__name__) from exc
        if not text:
            raise AIUnavailable("empty response")
        return text


CLIENTS = {"anthropic": AnthropicClient}


def get_client():
    """Return a configured client, or raise AIUnavailable if AI is turned off / not configured."""
    provider = getattr(settings, "AI_PROVIDER", "none")
    key, model = getattr(settings, "AI_API_KEY", ""), getattr(settings, "AI_MODEL", "")
    if provider not in CLIENTS or not key or not model:
        raise AIUnavailable("AI provider not configured")
    return CLIENTS[provider](key, model, getattr(settings, "AI_TIMEOUT_SECONDS", 20),
                             getattr(settings, "AI_MAX_TOKENS", 700))
