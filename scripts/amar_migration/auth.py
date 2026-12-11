from __future__ import annotations

import os
import re
import time

import requests

from .config import DEFAULT_BASE


def source_login(session: requests.Session | None = None) -> requests.Session:
    session = session or requests.Session()
    base = os.environ.get("AMAR_BASE_URL", DEFAULT_BASE).rstrip("/")
    username = os.environ.get("AMAR_USERNAME")
    password = os.environ.get("AMAR_PASSWORD")
    if not username or not password:
        raise SystemExit("AMAR_USERNAME and AMAR_PASSWORD are required")

    page = session.get(f"{base}/login", timeout=60)
    page.raise_for_status()
    token = re.search(r'name="_token" value="([^"]+)', page.text)
    if not token:
        raise RuntimeError("source login CSRF token not found")

    response = session.post(
        f"{base}/login",
        data={"_token": token.group(1), "email": username, "password": password},
        allow_redirects=True,
        timeout=60,
    )
    if not response.ok:
        raise RuntimeError(f"source login HTTP {response.status_code}")
    if "/login" in response.url or "Continue to AmarSolution" in response.text:
        raise RuntimeError("source login failed")
    return session


JSON_HEADERS = {
    "Accept": "application/json",
    "X-Requested-With": "XMLHttpRequest",
}


def get_json(
    session: requests.Session,
    path: str,
    params: dict | None = None,
    retries: int = 5,
) -> object:
    base = os.environ.get("AMAR_BASE_URL", DEFAULT_BASE).rstrip("/")
    last_err: Exception | None = None
    for attempt in range(retries):
        try:
            response = session.get(
                f"{base}{path}",
                params=params,
                headers=JSON_HEADERS,
                timeout=120,
            )
            if response.status_code in (429, 500, 502, 503, 504):
                time.sleep(min(2**attempt, 30))
                continue
            if not response.ok:
                raise RuntimeError(f"GET {path} failed ({response.status_code})")
            return response.json()
        except Exception as exc:  # noqa: BLE001
            last_err = exc
            time.sleep(min(2**attempt, 30))
    raise RuntimeError(f"GET {path} failed after retries: {last_err}")
