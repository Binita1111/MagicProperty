"""One small JSON-over-HTTPS helper for gateway calls. Tests replace `request_json` in the adapter modules."""
import json
import logging
import urllib.error
import urllib.parse
import urllib.request

from .base import GatewayError

logger = logging.getLogger(__name__)
TIMEOUT_SECONDS = 15


def request_json(method, url, *, headers=None, body=None, params=None, timeout=TIMEOUT_SECONDS):
    """Return (http_status, parsed_json). Raises GatewayError on network failure or a non-JSON reply.
    Request headers (which carry secret keys) are never logged."""
    if params:
        url = f"{url}?{urllib.parse.urlencode(params)}"
    data = json.dumps(body).encode() if body is not None else None
    hdrs = {"Accept": "application/json", **({"Content-Type": "application/json"} if data is not None else {}), **(headers or {})}
    req = urllib.request.Request(url, data=data, method=method, headers=hdrs)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:  # noqa: S310 - https URLs from our own settings
            status, raw = resp.status, resp.read()
    except urllib.error.HTTPError as exc:  # 4xx/5xx still carry a JSON explanation from the gateway
        status, raw = exc.code, exc.read()
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        logger.warning("Gateway request to %s failed: %s", urllib.parse.urlsplit(url).netloc, type(exc).__name__)
        raise GatewayError("The payment gateway could not be reached. Please try again in a moment.") from exc
    try:
        return status, json.loads(raw or b"{}")
    except ValueError as exc:
        logger.warning("Gateway %s returned non-JSON (HTTP %s)", urllib.parse.urlsplit(url).netloc, status)
        raise GatewayError("The payment gateway returned an unexpected response.") from exc
