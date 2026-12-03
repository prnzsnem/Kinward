#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")/.."
if [ -e .env ]; then
  echo '.env already exists; keeping your settings.'
  exit 0
fi
umask 077
password=$(openssl rand -hex 32)
cat > .env <<ENV
DB_PASSWORD=$password
SECURE_COOKIES=false
DB_URL=jdbc:postgresql://localhost:5432/kinward
DB_USERNAME=kinward
CORS_ALLOWED_ORIGIN=http://localhost:5173
ENV
echo 'Local settings created. Start Kinward with: docker compose up --build'
