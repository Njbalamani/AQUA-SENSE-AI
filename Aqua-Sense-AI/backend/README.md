# AquaSense AI - Backend

Django REST API for water-quality monitoring, contamination-risk prediction, consumption analytics, reservoirs, distribution and demand forecasting.

## Stack

- Python 3.12
- Django 6.1
- Django REST Framework 3.18
- SimpleJWT authentication
- drf-spectacular OpenAPI documentation
- scikit-learn / pandas / NumPy / joblib
- SQLite by default, PostgreSQL through `DATABASE_URL`
- Celery + Redis optional

## Local setup

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS / Linux: source .venv/bin/activate

python -m pip install --upgrade pip
pip install -r requirements.txt
```

Create the environment file at the project root (`Aqua-Sense-AI/`):

```bash
cp ../.env.example ../.env
```

Prepare the database:

```bash
python manage.py migrate
python manage.py seed_demo
python manage.py runserver
```

## URLs

| URL | Purpose |
| --- | --- |
| `http://127.0.0.1:8000/api/` | API root |
| `http://127.0.0.1:8000/api/docs/` | Swagger UI |
| `http://127.0.0.1:8000/api/redoc/` | ReDoc |
| `http://127.0.0.1:8000/api/schema/` | OpenAPI schema |
| `http://127.0.0.1:8000/api/health/` | Health check |
| `http://127.0.0.1:8000/admin/` | Django admin |

## Demo accounts

Password: `AquaSense@2026`

| Username | Role |
| --- | --- |
| `superadmin` | `SUPER_ADMIN` |
| `deptadmin` | `DEPT_ADMIN` |
| `analyst` | `ENV_ANALYST` |
| `inspector` | `QUALITY_INSPECTOR` |
| `facility` | `FACILITY_MANAGER` |
| `operator` | `FIELD_OPERATOR` |

## Management commands

```bash
# Seed users, sources, samples, measurements, consumption, reservoirs,
# distribution, predictions, anomalies and forecasts (idempotent).
python manage.py seed_demo

# Seed without training or predictions.
python manage.py seed_demo --skip-ml
python manage.py seed_demo --skip-predictions

# Train every model and register the anomaly detector.
python manage.py train_all

# Individual models.
python manage.py train_quality
python manage.py train_risk
python manage.py train_forecast
python manage.py train_forecast --synthetic-forecast

# Dataset and telemetry utilities.
python manage.py download_dataset
python manage.py simulate_telemetry
python manage.py backfill_forecasts
python manage.py run_anomaly_detection
```

## Permissions

The permission classes live in `core/permissions.py`.

| Permission | Roles |
| --- | --- |
| `IsAdministrator` | `SUPER_ADMIN`, `DEPT_ADMIN` |
| `IsAnalystOrAbove` | Administrators + `ENV_ANALYST` |
| `IsInspectorOrAbove` | Administrators + `QUALITY_INSPECTOR` |
| `IsOperationsOrAbove` | Administrators + `FACILITY_MANAGER` |
| `IsFieldOrAbove` | Administrators + `FIELD_OPERATOR`, `QUALITY_INSPECTOR` |

Superusers bypass role checks.

## Configuration

Settings are environment-driven and read `.env` from the project root (`Aqua-Sense-AI/`) and `backend/.env`. See `.env.example` for all variables.

Key production settings:

```text
DJANGO_SECRET_KEY=<strong secret>
DJANGO_DEBUG=false
DJANGO_ALLOWED_HOSTS=api.example.com
DATABASE_URL=postgresql://user:password@host:5432/aquasense
CORS_ALLOWED_ORIGINS=https://app.example.com
REDIS_URL=redis://host:6379/0
CELERY_TASK_ALWAYS_EAGER=false
```

## Checks

```bash
python manage.py check
python manage.py makemigrations --check --dry-run
```
