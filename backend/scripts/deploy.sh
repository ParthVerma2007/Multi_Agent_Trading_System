#!/usr/bin/env bash
# deploy.sh — Build and start the backend with Docker Compose
#
# Usage:
#   ./scripts/deploy.sh          Build and start the API
#   ./scripts/deploy.sh --pull   Pull the latest Git changes first
#   ./scripts/deploy.sh --stop   Stop the API

set -euo pipefail

BACKEND_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REPO_ROOT="$(cd "$BACKEND_DIR/.." && pwd)"
PROJECT_NAME="india-trade"

WANTS_PULL=false
WANTS_STOP=false

for arg in "$@"; do
  case $arg in
    --pull) WANTS_PULL=true ;;
    --stop) WANTS_STOP=true ;;
    *)
      echo "Unknown option: $arg" >&2
      exit 2
      ;;
  esac
done

if ! docker compose version >/dev/null 2>&1; then
  echo "Docker Compose v2 is required." >&2
  exit 1
fi

compose() {
  docker compose \
    --project-name "$PROJECT_NAME" \
    --project-directory "$BACKEND_DIR" \
    --file "$BACKEND_DIR/docker-compose.yml" \
    "$@"
}

echo "==> Vibe Trading backend"

if $WANTS_STOP; then
  compose down
  echo "==> Stopped."
  exit 0
fi

if $WANTS_PULL; then
  git -C "$REPO_ROOT" pull --ff-only
fi

if [[ ! -f "$BACKEND_DIR/.env" ]]; then
  echo "Missing $BACKEND_DIR/.env. Copy .env.example to .env and configure an AI provider." >&2
  exit 1
fi

compose up --build --detach --remove-orphans
compose ps
API_ADDRESS="$(compose port api 8765)"
echo "==> API health: http://${API_ADDRESS}/health"
