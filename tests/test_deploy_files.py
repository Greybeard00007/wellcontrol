"""The Docker files must describe the code on this branch.

They once documented four environment variables that only the
classroom-simulator branch reads, and served the teacher API to anything
behind the proxy because public-demo mode was never switched on.
"""

from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def _source() -> str:
    return "\n".join(p.read_text(encoding="utf-8") for p in (ROOT / "src").rglob("*.py"))


def test_compose_runs_the_public_demo_mode():
    compose = (ROOT / "docker-compose.yml").read_text(encoding="utf-8")
    assert 'WELLCONTROL_PUBLIC_DEMO: "1"' in compose


def test_every_variable_the_deploy_files_set_is_read_by_the_code():
    source = _source()
    for name in ("Dockerfile", "docker-compose.yml"):
        for var in set(re.findall(r"\bWELLCONTROL_[A-Z_]+", (ROOT / name).read_text(encoding="utf-8"))):
            assert f'"{var}"' in source, f"{name} sets {var}, which nothing in src/ reads"
