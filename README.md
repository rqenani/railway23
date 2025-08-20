
# Qenani Chat (Full v3)

**FastAPI + SQLite + JWT + WebSockets**. UI stil Telegram (e gjelbër), global chat + DM, presence (online), beep, endpoints kompatibile.

## Start lokal
```bash
pip install -r requirements.txt
uvicorn server:app --host 0.0.0.0 --port 8787
# Hap http://localhost:8787  (UI)
# Health: http://localhost:8787/healthz
# Version: http://localhost:8787/api/version
```

## Docker
```bash
docker compose up --build
# UI:    http://localhost:8787
# Health http://localhost:8787/healthz
```

## Railway (fix 502)
- Service → Settings:
  - Install Command: `pip install -r requirements.txt`
  - Start Command:   `uvicorn server:app --host 0.0.0.0 --port $PORT`
  - Health check:    Path `/healthz`
  - (Opsionale) Env: `JWT_SECRET`, `SQLITE_PATH=/data/chat.db`, dhe Disk me mount `/data`

**Nëse projekti është në nën-dosje**, vendos `Root Directory` te ai folder.

## Render / Heroku
- Render përdor `render.yaml` (Health `/healthz`)
- Heroku përdor `Procfile` (PORT automatik).

## Seeds
```bash
python seeds/seed.py
```
Kjo krijon disa përdorues/mesazhe shembull.

## Endpoints kryesore
- `POST /api/signup`, `POST /api/login`
- `GET /api/me`
- `GET /api/users`, `/users`, `GET /api/users-online`
- `GET /messages?peer=global|{username}`
- `POST /api/messages/global`
- `POST /api/messages` (DM)
- `GET /api/version`, `GET /healthz`
- WebSockets: `/ws/notify`, `/ws/room/global`, `/ws/dm/{peer}?token=<JWT>`
