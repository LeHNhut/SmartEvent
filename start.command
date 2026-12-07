#!/bin/zsh
cd "$(dirname "$0")"
echo "Dang khoi dong MySQL (Docker)..."
docker compose up -d || { echo "Hay mo Docker Desktop truoc roi thu lai."; exit 1; }
echo "Dang mo SmartEvent tai http://127.0.0.1:8000 ..."
(sleep 1 && open "http://127.0.0.1:8000") &
DB_HOST=127.0.0.1 DB_PORT=3307 DB_NAME=smartevent DB_USER=smartevent DB_PASSWORD=smartevent php -S 127.0.0.1:8000 -t public
