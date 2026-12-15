# Well Control Simulator -- public demo server.
#
#     docker compose up -d --build
#
# This is the simulator as it is on main: single-user sessions, no logins.
# docker-compose.yml runs it with WELLCONTROL_PUBLIC_DEMO=1, which blocks the
# teacher API and custom-scenario writes and caps the number of sessions. The
# classroom server with instructor logins lives on the classroom-simulator
# branch, with its own Docker files.
#
# **One worker, and that is not a tuning choice.** Every session's engine lives
# in this process's memory. A second worker would have its own empty set of
# sessions and half the requests would land on the wrong one.

FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

COPY pyproject.toml README.md ./
COPY src/ ./src/
RUN pip install --no-cache-dir ".[sim,plots]"

RUN useradd --create-home --uid 10001 wellcontrol && chown -R wellcontrol /app
USER wellcontrol

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD python -c "import urllib.request as u; u.urlopen('http://127.0.0.1:8000/api/speeds').read()" || exit 1

CMD ["uvicorn", "wellcontrol.sim.api:app", \
     "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
