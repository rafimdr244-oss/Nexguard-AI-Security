# NEXA iManager AI

Intelligent Personal Device Management Platform combining AI-powered spam & scam detection, smart health monitoring, device performance analytics, cybersecurity auditing, digital wellbeing, privacy controls, and smart automation.

## Architecture

- **Frontend**: React + TypeScript + Tailwind CSS + Chart.js (`src/`)
- **Live Full-Stack Server**: Node.js + Express + SQLite (`better-sqlite3`) + `@google/genai` (`server.ts`, `server/db.ts`, `server/ai.ts`)
- **Python FastAPI Backend**: Complete FastAPI + SQLite + `google-genai` mirror (`backend/main.py`, `backend/database.py`, `backend/ai_engine.py`, `backend/requirements.txt`)
- **Database**: Shared SQLite database (`nexa_imanager.db`) storing users, device info, storage files, spam scan history, health activities, heart-rate records, security alerts, app permissions, screen-time records, automation rules, user settings, notifications, and assistant history.

## Running Locally

### Option 1: Integrated Full-Stack Web App (Port 3000)

```bash
npm install
export GEMINI_API_KEY="your-gemini-api-key"
npm run dev
```

Open `http://localhost:3000`.

### Option 2: Standalone Python FastAPI Backend (Port 8000)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
export GEMINI_API_KEY="your-gemini-api-key"
uvicorn main:app --reload --port 8000
```

Interactive OpenAPI / Swagger documentation is available at `http://localhost:8000/docs`.

## REST API Endpoints

| Module | Method & Path | Description |
| :--- | :--- | :--- |
| Dashboard | `GET /api/dashboard/summary` | Aggregated live overview across all modules |
| Spam Shield | `GET /api/spam/history` | List persisted SMS & URL scans |
| Spam Shield | `POST /api/spam/scan-message` | Analyze SMS message with Gemini AI + rule fallback |
| Spam Shield | `POST /api/spam/scan-url` | Static lexical + AI URL phishing inspection |
| Spam Shield | `DELETE /api/spam/history/:id` | Delete scan history record |
| Health Monitor | `GET /api/health/activities` | Fetch step history, goals, and heart-rate records |
| Health Monitor | `POST /api/health/activities` | Log walking/running steps (auto-calculates distance & calories) |
| Health Monitor | `POST /api/health/heart-rate` | Record wearable or labeled demo BPM reading |
| Device Manager | `GET /api/device`, `PUT /api/device` | Read/sync device telemetry & large storage files |
| Device Manager | `POST /api/device/optimize` | Run memory optimization and update performance score |
| Device Manager | `DELETE /api/device/files/:id` | Clean flagged cache/download file and reclaim storage |
| Security Center | `GET /api/security/overview`, `POST /api/security/scan` | Live security score, recommendations, and full audit |
| Security Center | `PUT /api/security/alerts/:id`, `DELETE /api/security/alerts/:id` | Resolve, reopen, or remove security alerts |
| Privacy Center | `GET /api/privacy/permissions`, `PUT /api/privacy/permissions/:id` | Audit and toggle app background access & tracker blocking |
| Digital Wellbeing | `GET /api/wellbeing/screen-time`, `POST /api/wellbeing/screen-time` | Daily/weekly screen-time statistics and session logging |
| Smart Automation | `GET / POST / PUT / DELETE /api/automation/rules` | Manage, toggle, test-run, and create automation rules |
| Notifications | `GET / PUT / DELETE /api/notifications` | Real-time notification feed management |
| Settings | `GET /api/settings`, `PUT /api/settings` | Persist user profile, theme, goals, and notification toggles |
| AI Assistant | `GET / POST / DELETE /api/assistant/chat` | Context-aware AI assistant backed by live SQLite telemetry |

## Device & Web Access Limitations

- **SMS & Calls**: Web browsers cannot silently intercept carrier SMS or live calls. Spam Shield provides manual scanning, `.txt`/`.csv` sample upload, and REST endpoints ready for companion mobile bridges.
- **Heart Rate**: Simulated BPM values are explicitly labeled as non-medical demo telemetry. Real physiological pulse readings require compatible Web Bluetooth Heart Rate hardware (GATT `0x180D`) or supported wearable integrations.
- **Hardware Telemetry**: Supported browser APIs (`navigator.getBattery`, `navigator.deviceMemory`, `navigator.hardwareConcurrency`, `navigator.storage.estimate`, `navigator.permissions`, `DeviceMotionEvent`) are probed transparently; OS-level metrics unavailable in a browser fall back to paired device demo mode.
