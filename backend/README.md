# Backend

The backend contains the Python CLI, FastAPI service, market/analysis packages,
and Docker deployment configuration. It can be installed and run independently
of the React frontend.

## Run locally

Requirements: Python 3.11 or newer.

From this directory:

```bash
python -m venv .venv
# macOS/Linux
source .venv/bin/activate
# Windows PowerShell
# .\.venv\Scripts\Activate.ps1

python -m pip install --upgrade pip
python -m pip install -e .
```

Copy `.env.example` to `.env` and set an AI provider and its API key:

```bash
# macOS/Linux
cp .env.example .env
# Windows PowerShell
# Copy-Item .env.example .env
```

Start the API:

```bash
uvicorn web.api:app --host 127.0.0.1 --port 8765
```

The health endpoint is `http://127.0.0.1:8765/health`. To run the terminal CLI
instead, use `trade --no-broker` from the same environment.

For frontend development, start the frontend separately with `cd ../frontend`
and `npm run dev`. The Vite development server proxies API requests to port
8765 by default.

## Deploy with Docker Compose

Install Docker Engine and the Docker Compose plugin. From this directory:

```bash
cp .env.example .env
# Edit .env and provide at least one AI provider API key.
docker compose up --build -d
docker compose ps
docker compose logs -f api
```

Compose publishes the API on `127.0.0.1:8765` by default and persists runtime
data in the `backend-data` volume. Set `API_BIND=0.0.0.0` in `.env` only when
the service must be reachable outside the host, and place it behind an HTTPS
reverse proxy with appropriate access controls.

To stop the service without deleting persisted data:

```bash
docker compose down
```

To remove the persisted data as well:

```bash
docker compose down --volumes
```

## Deploy frontend separately

Build the React application from `../frontend` with `npm run build` and host
`frontend/dist` using your static hosting provider. Configure
`VITE_API_BASE_URL` to the backend's public HTTPS origin at build time. Add the
frontend origin to `FRONTEND_ORIGINS` in this directory's `.env`. For a
cross-site frontend/API deployment, also set:

```dotenv
SESSION_COOKIE_SAMESITE=none
SESSION_COOKIE_SECURE=true
```

Use HTTPS for both the frontend and API when using cross-site cookies.

## Tests

From this directory, run the backend test suite with:

```bash
python -m pytest
```
