<div align="center">

# AquaSense AI

### AI-powered water quality, contamination-risk, demand and distribution intelligence

[![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![Django](https://img.shields.io/badge/Django-6.1-092E20?logo=django&logoColor=white)](https://www.djangoproject.com/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=061A23)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)
[![scikit-learn](https://img.shields.io/badge/scikit--learn-1.9-F7931E?logo=scikitlearn&logoColor=white)](https://scikit-learn.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-37e0c4.svg)](LICENSE)

[Overview](#overview) · [Features](#feature-highlights) · [Architecture](#system-architecture) · [Quick Start](#quick-start) · [API](#api-overview) · [Deployment](#deployment) · [License](#license)

</div>

> **Decision-support disclaimer**
> AquaSense AI produces statistical indicators. It is **not** regulatory certification and **not** a substitute for accredited laboratory testing. Always validate results with certified laboratory analysis before operational or public-health decisions.

---

## Overview

AquaSense AI is a full-stack water-management platform that combines a **Django REST API**, **role-based operations workflows**, and **machine-learning services** with a modern **React + TypeScript** dashboard.

The platform covers the full operational chain:

- Register water sources and collect water samples.
- Record laboratory quality measurements.
- Classify potability and estimate contamination risk.
- Track consumers, consumption and leakage-style anomalies.
- Monitor reservoirs, distribution zones, schedules and interruptions.
- Generate demand forecasts and operational alerts.
- Audit activity and manage users, roles and ML models.

The repository ships with an **idempotent demo seeder** so the complete workflow can be explored locally in minutes. All generated consumption and telemetry records are clearly labelled as **SIMULATED**.

---

## Demo data footprint

The seed command produces a coherent demonstration network. The chart below reflects the default seed volume.

```mermaid
pie showData
    title Seeded demonstration records
    "Consumption records" : 600
    "Distribution records" : 120
    "Reservoir level readings" : 63
    "Supply schedules" : 28
    "Water samples" : 14
    "Quality measurements" : 14
    "Registered users" : 6
    "Water sources" : 5
    "Distribution zones" : 4
```

| Entity | Demo count | Notes |
| --- | ---: | --- |
| Water sources | 5 | Reservoir, river, lake, groundwater and treatment facility |
| Water samples | 14 | Laboratory, user-entered and simulated-sensor origins |
| Quality measurements | 14 | Synthetic demonstration values |
| Consumers | 8 | Municipal, commercial, residential, industrial, agricultural |
| Consumption records | 600 | 75 days across 8 consumers, simulated |
| Reservoirs | 3 | With 21 daily level readings each |
| Distribution zones | 4 | With weekly schedules and daily records |
| Notifications | 12+ | Generated from low reservoir levels and interruptions |

---

## Feature Highlights

| Module | What it does |
| --- | --- |
| Authentication | JWT login, refresh-token rotation, registration, password change, profile management |
| Sources | Source registry with type, status, capacity, coordinates, treatment method and status history |
| Samples | Sampling workflow with origin tracking, chain-of-custody metadata and measurement linkage |
| Quality monitoring | Laboratory measurements, verification workflow, thresholds and parameter trends |
| Quality prediction | Random-Forest potability classification with probabilities and feature contributions |
| Contamination risk | Random-Forest risk classification with contributing factors and explicit limitations |
| Consumption | Consumers, metered records, aggregate summaries, top consumers and per-consumer analysis |
| Anomaly detection | Isolation-Forest anomaly candidates with severity, investigation status and notifications |
| Reservoirs | Storage registry, level telemetry, utilization, low-level alerts and history |
| Distribution | Zones, weekly schedules, daily supply records, interruptions and resolution workflow |
| Forecasting | Demand forecasts with confidence bounds and accuracy reporting |
| Notifications | In-app alerts, unread counts, mark-as-read and role-restricted broadcasts |
| Analytics | Dashboard aggregations, quality/risk trends, consumption and distribution analytics |
| ML models | Model registry, metrics, activation, training and performance comparison |
| Audit | User activity history with filters |
| Reports | Summary views and CSV exports for quality, consumption and risk data |

---

## System Architecture

```mermaid
flowchart LR
    U[Field operators<br/>Analysts · Inspectors<br/>Managers · Admins] -->|HTTPS| SPA

    subgraph Client["React 19 + Vite 6 SPA"]
        SPA[Role-aware dashboard<br/>21 routed pages]
    end

    SPA -->|JWT bearer tokens| API

    subgraph Server["Django 6.1 REST API"]
        API[DRF viewsets & API views]
        AUTH[Auth · RBAC · Audit]
        SERVICES[Domain services]
        NOTIF[Notification service]
    end

    API --> AUTH
    API --> SERVICES
    SERVICES --> NOTIF

    API --> DB[(PostgreSQL<br/>SQLite for local demo)]
    API --> CACHE[(Redis<br/>LocMem fallback)]
    SERVICES --> ML

    subgraph ML["ML services (scikit-learn)"]
        ML[Quality · Risk<br/>Forecast · Anomaly]
        ART[Joblib artifacts]
        DATA[Datasets]
        ML --> ART
        ML --> DATA
    end

    API -. async tasks .-> CELERY[Celery workers]
    CELERY --> ML
```

### Request and prediction flow

```mermaid
sequenceDiagram
    autonumber
    participant User as Operator / Analyst
    participant UI as React SPA
    participant API as Django REST API
    participant DB as Database
    participant ML as ML Service
    participant Alert as Notification Service

    User->>UI: Submit sample / measurement
    UI->>API: POST with Bearer JWT
    API->>API: Validate role permission
    API->>DB: Persist record
    API-->>UI: 201 Created

    User->>UI: Request prediction
    UI->>API: POST /predict or /score
    API->>ML: Load active artifact
    ML->>ML: Preprocess features + infer
    ML-->>API: Class, score, contributions
    API->>Alert: Create alert when threshold/severity requires
    API-->>UI: Prediction payload
```

### ML pipeline

```mermaid
flowchart TD
    A[Water sample collected] --> B[Laboratory measurement]
    B --> C[Feature engineering<br/>ratios · imputation · scaling]
    C --> D[Quality classifier<br/>Random Forest]
    C --> E[Risk classifier<br/>Random Forest]
    D --> F[POTABLE / NOT_POTABLE<br/>probabilities + contributions]
    E --> G[LOW / MEDIUM / HIGH / CRITICAL<br/>risk score + factors]

    H[Consumption history] --> I[Anomaly detector<br/>Isolation Forest]
    H --> J[Demand forecaster<br/>Ridge regression]
    I --> K[Anomaly candidates<br/>human investigation required]
    J --> L[Forecast + confidence bounds<br/>synthetic basis flagged]

    F --> M[(Prediction records)]
    G --> M
    K --> N[(Alerts & notifications)]
    L --> O[(Forecast records)]
```

---

## Role-Based Access

AquaSense AI uses six operational roles. Superusers always pass every permission check.

| Role | Typical responsibilities | Key access |
| --- | --- | --- |
| `SUPER_ADMIN` | Platform owner | Everything, including users and model training |
| `DEPT_ADMIN` | Water department administrator | Administration, sources, users, reports |
| `ENV_ANALYST` | Environmental analyst | Analytics, predictions, ML scoring, exports |
| `QUALITY_INSPECTOR` | Laboratory / quality inspector | Samples, measurements, verification |
| `FACILITY_MANAGER` | Facility and distribution manager | Reservoirs, distribution, operations |
| `FIELD_OPERATOR` | Field data collector | Sample collection, field telemetry |

```mermaid
flowchart TD
    SA[SUPER_ADMIN] --> DA[DEPT_ADMIN]
    DA --> AN[ENV_ANALYST]
    DA --> QI[QUALITY_INSPECTOR]
    DA --> FM[FACILITY_MANAGER]
    DA --> FO[FIELD_OPERATOR]
    AN --> READ[Read + analytics + ML scoring]
    QI --> LAB[Samples + measurements + verification]
    FM --> OPS[Reservoirs + distribution]
    FO --> FIELD[Field sampling + telemetry]
```

---

## Technology Stack

| Layer | Technology |
| --- | --- |
| Backend | Python 3.12, Django 6.1, Django REST Framework 3.18 |
| Authentication | SimpleJWT with access/refresh rotation |
| API documentation | drf-spectacular / OpenAPI 3 + Swagger UI + ReDoc |
| Database | PostgreSQL via `DATABASE_URL`; SQLite by default for local evaluation |
| Cache / tasks | Redis + Celery; LocMem and eager tasks fall back automatically |
| ML | scikit-learn, pandas, NumPy, joblib |
| Frontend | React 19, TypeScript 5.7, Vite 6, React Router 7 |
| UI / charts | Custom CSS design system, Recharts 2.15, lucide-react |
| HTTP client | Axios with JWT refresh-and-retry interceptor |
| Static files | WhiteNoise |
| Deployment | Docker Compose, Render blueprint, Vercel-ready frontend |

---

## Repository Structure

```text
AQUA-SENSE-AI/                 Repository root
├── .github/workflows/          CI pipeline (paths point into the app folder)
├── docker-compose.yml          Container deployment entry point
├── render.yaml                 Render blueprint entry point
├── LICENSE
├── README.md                   Professional overview (same content as app README)
└── Aqua-Sense-AI/              Application source
    ├── backend/                Django project and domain apps
    │   ├── accounts/           Custom user, roles, JWT auth
    │   ├── users/              Profiles and user directory
    │   ├── water_sources/      Source registry and status history
    │   ├── water_samples/      Sampling workflow
    │   ├── quality_monitoring/ Measurements, thresholds, trends
    │   ├── quality_prediction/ Potability inference service
    │   ├── contamination_risk/ Risk inference service
    │   ├── consumption/        Consumers and usage records
    │   ├── anomaly_detection/  Isolation-Forest anomalies
    │   ├── reservoirs/         Storage and telemetry
    │   ├── distribution/       Zones, schedules, records, interruptions
    │   ├── forecasting/        Demand forecasts and accuracy
    │   ├── notifications/      Alerts and broadcasts
    │   ├── analytics/          Dashboard and report aggregations
    │   ├── ml_models/          Model registry + management commands
    │   ├── audit/              Activity history
    │   ├── ml/                 Feature engineering and model training
    │   ├── aquasense/          Settings, URLs, WSGI/ASGI, Celery
    │   ├── requirements.txt
    │   └── manage.py
    ├── frontend/               React + TypeScript SPA
    │   ├── src/
    │   │   ├── components/     Layout, UI primitives, charts, forms
    │   │   ├── lib/            API client, auth, hooks, types, constants
    │   │   └── pages/          21 routed pages
    │   ├── Dockerfile
    │   ├── nginx.conf
    │   ├── package.json
    │   └── vite.config.ts
    ├── datasets/               Public + clearly-labelled synthetic data
    ├── docs/                   Extended documentation
    ├── ml_artifacts/           Generated model artifacts (git-ignored)
    ├── .dockerignore
    ├── .env.example
    ├── LICENSE
    └── README.md               Same professional overview as root README
```

The application lives in the `Aqua-Sense-AI/` folder. Deployment entry points (`docker-compose.yml`, `render.yaml`, `.github/workflows/`) stay at the repository root so one-click deploys and CI keep working, while both READMEs show the same complete documentation.

---

## Quick Start

### Prerequisites

| Tool | Version |
| --- | --- |
| Python | 3.12+ |
| Node.js | 20+ (24 recommended) |
| npm | 10+ |
| Git | 2.40+ |
| PostgreSQL / Redis | Optional; SQLite / LocMem work locally |

### 1. Clone the repository

```bash
git clone https://github.com/Njbalamani/AQUA-SENSE-AI.git
cd AQUA-SENSE-AI/Aqua-Sense-AI
```

### 2. Backend setup

```bash
cd backend
python -m venv .venv
```

**Windows (PowerShell)**

```powershell
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
```

**macOS / Linux**

```bash
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt
```

Create the environment file at the project root (`Aqua-Sense-AI/`):

```bash
cd ..
cp .env.example .env      # Windows: copy .env.example .env
```

Run migrations, seed the demo network, and start the API:

```bash
cd backend
python manage.py migrate
python manage.py seed_demo
python manage.py runserver
```

- API root: `http://127.0.0.1:8000/api/`
- Swagger UI: `http://127.0.0.1:8000/api/docs/`
- ReDoc: `http://127.0.0.1:8000/api/redoc/`
- Admin: `http://127.0.0.1:8000/admin/`

### 3. Frontend setup

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open `http://127.0.0.1:5173`. The Vite dev server proxies `/api` and `/media` to `http://127.0.0.1:8000`.

### 4. Demo accounts

Password for every seeded account:

```text
AquaSense@2026
```

| Username | Role |
| --- | --- |
| `superadmin` | `SUPER_ADMIN` |
| `deptadmin` | `DEPT_ADMIN` |
| `analyst` | `ENV_ANALYST` |
| `inspector` | `QUALITY_INSPECTOR` |
| `facility` | `FACILITY_MANAGER` |
| `operator` | `FIELD_OPERATOR` |

> Change or remove demo accounts before exposing an instance publicly.

---

## Environment Variables

Copy `.env.example` to `.env` at the project root (`Aqua-Sense-AI/`).

| Variable | Default | Purpose |
| --- | --- | --- |
| `DJANGO_SECRET_KEY` | development key | **Set a strong secret in production** |
| `DJANGO_DEBUG` | `true` | Disable in production |
| `DJANGO_ALLOWED_HOSTS` | `localhost,127.0.0.1,testserver` | Comma-separated hosts |
| `DATABASE_URL` | empty | PostgreSQL URL; SQLite used when empty |
| `SQLITE_PATH` | `backend/db.sqlite3` | SQLite location override |
| `CORS_ALLOWED_ORIGINS` | local Vite origins | Allowed frontend origins |
| `REDIS_URL` | empty | Enables Redis cache / Celery broker |
| `CACHE_BACKEND` | `locmem` | Use `redis` with `REDIS_URL` |
| `CELERY_TASK_ALWAYS_EAGER` | `true` | Run tasks inline for local/demo |
| `JWT_ACCESS_MINUTES` | `60` | Access-token lifetime |
| `JWT_REFRESH_DAYS` | `7` | Refresh-token lifetime |
| `ML_ARTIFACT_DIR` | `ml_artifacts/` | Model artifact directory |
| `DATASET_DIR` | `datasets/` | Training dataset directory |
| `EMAIL_*` | console backend | Optional SMTP configuration |
| `MIN_FORECAST_HISTORY_DAYS` | `7` | Forecast history guard |
| `MIN_ANOMALY_HISTORY_RECORDS` | `14` | Anomaly history guard |

Frontend variable (`frontend/.env`):

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `/api` | API base URL; set a full URL when frontend and API are on different hosts |

---

## Seeding, Training and Telemetry

```bash
cd backend

# Full demo: users, sources, samples, measurements, consumption, reservoirs,
# distribution, predictions, anomalies, notifications and forecasts.
python manage.py seed_demo

# Skip ML training or prediction generation
python manage.py seed_demo --skip-ml
python manage.py seed_demo --skip-predictions

# Train or retrain every model and register the anomaly detector
python manage.py train_all

# Train individual models
python manage.py train_quality
python manage.py train_risk
python manage.py train_forecast --synthetic-forecast

# Download or verify the public potability dataset
python manage.py download_dataset

# Generate additional simulated telemetry / backfill forecasts
python manage.py simulate_telemetry
python manage.py backfill_forecasts
python manage.py run_anomaly_detection
```

The seeder is idempotent and safe to run after migrations.

---

## API Overview

Base URL: `http://127.0.0.1:8000/api`

Authentication header:

```http
Authorization: Bearer <access_token>
```

| Area | Base path | Highlights |
| --- | --- | --- |
| Authentication | `/auth/` | `login/`, `refresh/`, `register/`, `me/`, `change-password/` |
| Users | `/users/` | `directory/` (admin), `profile/` |
| Sources | `/sources/` | CRUD, filtering, status history |
| Samples | `/samples/` | CRUD, origin tracking, measurement linkage |
| Quality | `/quality/` | `measurements/`, `thresholds/`, `trends/` |
| Quality prediction | `/quality-predictions/` | list, `predict/`, `score/` |
| Contamination risk | `/risk/` | list, `predict/`, `score/` |
| Consumption | `/consumption/` | `consumers/`, `records/`, summaries |
| Anomalies | `/anomalies/` | list, `run/`, `stats/`, `{id}/resolve/` |
| Reservoirs | `/reservoirs/` | CRUD, `levels/`, `{id}/levels/` |
| Distribution | `/distribution/` | `zones/`, `schedules/`, `records/`, `interruptions/` |
| Forecasting | `/forecasting/` | list, `run/`, `accuracy/` |
| Notifications | `/notifications/` | list, `unread_count/`, `mark_read/`, `mark_all_read/`, `broadcast/` |
| Analytics | `/analytics/` | `dashboard/`, `quality-trends/`, `risk-trends/`, reports |
| ML models | `/ml-models/` | registry, `train/`, `performance/`, `{id}/activate/` |
| Audit | `/audit/` | activity history, `me/` |
| Health | `/health/` | service liveness probe |

Full interactive documentation is generated at `/api/docs/` and the OpenAPI schema is available at `/api/schema/`.

### Prediction quick example

```bash
curl -X POST http://127.0.0.1:8000/api/quality-predictions/score/ \
  -H "Authorization: Bearer <access_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "features": {
      "ph": 7.2,
      "Hardness": 190,
      "Solids": 21000,
      "Chloramines": 7.2,
      "Sulfate": 330,
      "Conductivity": 420,
      "Organic_carbon": 12,
      "Trihalomethanes": 60,
      "Turbidity": 3.1
    }
  }'
```

---

## Model Performance

Measured on held-out data from the public **Water Potability** dataset (`CC0 1.0`). These scores describe a demonstration model, not a certified compliance model.

| Model | Algorithm | Test rows | Key metrics |
| --- | --- | ---: | --- |
| Quality classifier | Random Forest | 656 | Accuracy 64.6%, macro-F1 61.3%, ROC-AUC 68.3% |
| Contamination risk | Random Forest | 656 | Accuracy 67.7%, macro-F1 65.6%, ROC-AUC 70.0% |
| Demand forecaster | Ridge regression | 107 | R² 0.893, MAE 2,137.7 m³, MAPE 1.61% |
| Anomaly detector | Isolation Forest | — | Unsupervised; operational review required |

The demand forecaster is trained on a **clearly labelled synthetic dataset**; forecasts carry `is_synthetic_basis` in API responses and the dashboard.

Feature importance is exposed by the API so analysts can see which measurements influenced each prediction.

---

## Testing and Quality Gates

From the repository root:

```bash
# Backend configuration and migration checks
cd Aqua-Sense-AI/backend
python manage.py check
python manage.py makemigrations --check --dry-run

# Frontend type safety and production build
cd ../frontend
npm run typecheck
npm run build
```

The GitHub Actions workflow in `.github/workflows/ci.yml` runs the backend check, frontend type check and production build on every push and pull request.

---

## Deployment

<div align="center">

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Njbalamani/AQUA-SENSE-AI)
[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/Njbalamani/AQUA-SENSE-AI&root-directory=Aqua-Sense-AI/frontend)

</div>

Deploy the **API** from the root `render.yaml`, then deploy the **frontend** from `Aqua-Sense-AI/frontend/` and set `VITE_API_BASE_URL` to the API URL. The steps below cover each option.

### Docker Compose (recommended for a self-contained demo)

Run from the repository root:

```bash
docker compose up --build
```

- Frontend: `http://localhost:8080`
- API: proxied through Nginx at `http://localhost:8080/api/`
- API docs: `http://localhost:8080/api/docs/`

The backend container migrates and seeds the demo database on startup. SQLite data is stored in the `aquasense_data` volume; model artifacts are written to the mounted `ml_artifacts/` directory.

### Render blueprint

The root `render.yaml` deploys the Django API from `Aqua-Sense-AI/backend`:

1. Create a new **Blueprint** in Render and connect this repository.
2. Set `DJANGO_ALLOWED_HOSTS` and `CORS_ALLOWED_ORIGINS` for your domains.
3. Optionally add `DATABASE_URL` for PostgreSQL and `REDIS_URL` for Redis/Celery.
4. Deploy. The build installs requirements, runs migrations and seeds the demo network.

### Vercel / Netlify frontend

Build the SPA from `Aqua-Sense-AI/frontend/` (set this as the Vercel **Root Directory**):

```text
Build command: npm run build
Output directory: dist
```

Set `VITE_API_BASE_URL` to the public API URL, for example:

```text
VITE_API_BASE_URL=https://aquasense-api.onrender.com/api
```

Add the frontend origin to `CORS_ALLOWED_ORIGINS` on the API service. `Aqua-Sense-AI/frontend/vercel.json` already contains the SPA rewrite rule.

### Production checklist

- [ ] Set a strong `DJANGO_SECRET_KEY`.
- [ ] Set `DJANGO_DEBUG=false`.
- [ ] Restrict `DJANGO_ALLOWED_HOSTS`.
- [ ] Configure PostgreSQL through `DATABASE_URL`.
- [ ] Configure Redis and a real Celery worker for background jobs.
- [ ] Configure HTTPS and secure proxy headers.
- [ ] Rotate or remove demo credentials.
- [ ] Configure SMTP for real notifications.
- [ ] Persist `ml_artifacts/` and media storage.
- [ ] Review the decision-support disclaimer with domain stakeholders.

---

## Data, Ethics and Limitations

- The water potability dataset is public and licensed **CC0 1.0**.
- The synthetic demand dataset is generated by this project and clearly labelled.
- Simulated consumption, reservoir and distribution telemetry is marked `is_simulated` or `SIMULATED_SENSOR`.
- ML outputs are **decision-support indicators**, not contamination findings or regulatory determinations.
- Anomalies are candidates for human investigation; they are not confirmed leaks.
- Forecasts do not model extreme events, policy changes or sensor outages.
- Missing quality parameters are median-imputed, which reduces per-sample certainty.

---

## Roadmap

- [ ] Server-side pagination controls for large datasets.
- [ ] PDF report generation and scheduled email delivery.
- [ ] Map view for source and sample geolocation.
- [ ] Time-series cross-validation and automated model drift monitoring.
- [ ] Multi-tenant organisation support.
- [ ] Expanded automated test coverage.
- [ ] Accessibility and internationalisation pass.

---

## Author

**N. J. Bala Manikantan**

- GitHub: [@Njbalamani](https://github.com/Njbalamani)
- Repository: [AQUA-SENSE-AI](https://github.com/Njbalamani/AQUA-SENSE-AI)

---

## License

This project is licensed under the **MIT License**.

Copyright (c) 2026 **N. J. Bala Manikantan**. See [LICENSE](LICENSE) for the full text.

---

<div align="center">

Built for safer water decisions.

</div>
