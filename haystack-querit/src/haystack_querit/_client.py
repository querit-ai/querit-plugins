import random
import time
from datetime import UTC, datetime
from decimal import Decimal
from email.utils import parsedate_to_datetime
from typing import Any

import httpx

BASE_URL = "https://api.querit.ai"
_RETRYABLE = {429, 500, 503}


def _retry_delay(retry_after: str | None, attempt: int) -> float:
    if retry_after:
        if retry_after.isascii() and retry_after.isdecimal():
            return float(retry_after)
        try:
            retry_at = parsedate_to_datetime(retry_after)
            if retry_at.tzinfo is None:
                retry_at = retry_at.replace(tzinfo=UTC)
            return max(0, (retry_at - datetime.now(UTC)).total_seconds())
        except (ValueError, OverflowError):
            pass
    return 2**attempt * random.uniform(0.25, 0.5)


def post(
    path: str, payload: dict[str, Any], api_key: str, timeout: float
) -> dict[str, Any]:
    if not api_key.strip():
        raise ValueError("Set QUERIT_API_KEY to a Querit API key.")

    headers = {"Authorization": f"Bearer {api_key}", "Accept": "application/json"}
    with httpx.Client(base_url=BASE_URL, headers=headers, timeout=timeout) as client:
        for attempt in range(3):
            try:
                response = client.post(path, json=payload)
            except httpx.RequestError:
                raise RuntimeError(
                    f"Could not reach Querit {path} (search_id=unavailable)"
                ) from None

            try:
                decoded = response.json(parse_float=Decimal)
            except ValueError:
                decoded = None
            body = decoded if isinstance(decoded, dict) else {}
            api_code = body.get("error_code")
            if isinstance(api_code, str) and api_code in {"200", "429", "500", "503"}:
                api_code = int(api_code)
            code = response.status_code if api_code is None else api_code
            if response.is_success and api_code == 200:
                return body

            if type(code) is int and code in _RETRYABLE and attempt < 2:
                delay = _retry_delay(response.headers.get("Retry-After"), attempt)
                if delay <= 30:
                    time.sleep(delay)
                    continue

            detail = str(
                body.get("error_msg")
                or "Request failed or returned an invalid response"
            )
            detail = detail.replace(api_key, "[redacted]")
            search_id = body.get("search_id", "unavailable")
            raise RuntimeError(
                f"Querit {path} ({code}): {detail} (search_id={search_id})"
            )

    raise AssertionError("Querit request loop exited without a result")
