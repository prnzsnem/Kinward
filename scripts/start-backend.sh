#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")/.."
if [ ! -f .env ]; then
  echo 'Run ./scripts/setup.sh first.' >&2
  exit 1
fi
set -a
. ./.env
set +a
cd backend
exec ./mvnw spring-boot:run
