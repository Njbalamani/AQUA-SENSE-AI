# Architecture

AquaSense AI is a decoupled full-stack application:

- **Frontend:** React 19 single-page application built with Vite and TypeScript.
- **Backend:** Django 6.1 REST API with JWT authentication and role-based access control.
- **ML layer:** scikit-learn pipelines loaded from joblib artifacts and exposed through domain services.
- **Data:** PostgreSQL in production, SQLite for local evaluation.
- **Async:** Celery for background ML tasks, with eager execution enabled by default for local demos.

## Component diagram

```mermaid
flowchart LR
    Browser[Browser SPA] -->|HTTPS + JWT| API[Django REST API]
    API --> Auth[Auth and RBAC]
    API --> Domains[Domain viewsets and services]
    Domains --> ORM[Django ORM]
    ORM --> DB[(PostgreSQL or SQLite)]
    Domains --> ML[ML services]
    ML --> Artifacts[(Joblib artifacts)]
    ML --> Datasets[(Training datasets)]
    Domains --> Notifications[Notification service]
    API --> Celery[Celery worker]
    Celery --> ML
    Celery --> Notifications
    API --> Cache[(Redis or LocMem)]
```

## Backend applications

| App | Responsibility |
| --- | --- |
| `accounts` | Custom user model, roles, JWT login/refresh, registration and password change |
| `users` | Profiles and administrator-only user directory |
| `water_sources` | Source registry, geolocation, capacity and status history |
| `water_samples` | Sample collection, origin tracking and measurement linkage |
| `quality_monitoring` | Measurements, verification, thresholds and trends |
| `quality_prediction` | Potability inference, stored predictions and feature contributions |
| `contamination_risk` | Risk inference, risk score and contributing factors |
| `consumption` | Consumers, consumption records and summaries |
| `anomaly_detection` | Isolation-Forest anomalies and investigation workflow |
| `reservoirs` | Reservoir registry and level telemetry |
| `distribution` | Zones, schedules, supply records and interruptions |
| `forecasting` | Demand forecasts and accuracy reporting |
| `notifications` | User alerts, unread counts and broadcasts |
| `analytics` | Dashboard aggregations and report exports |
| `ml_models` | Model registry, activation, training commands and performance |
| `audit` | User activity history |
| `core` | Shared permissions, pagination, exceptions and base models |

## Authentication and authorization

1. The SPA calls `POST /api/auth/login/` and stores the access and refresh tokens in local storage.
2. Every request carries `Authorization: Bearer <access_token>`.
3. A `401` response triggers the Axios interceptor to refresh the token once and retry the original request.
4. Backend permissions are role-based. Superusers bypass role checks.

Role groups are defined once in `core/permissions.py` and mirrored in the frontend routing constants.

## ML lifecycle

```mermaid
flowchart TD
    Data[Datasets and records] --> Train[Training commands]
    Train --> Evaluate[Train / test split and metrics]
    Evaluate --> Register[Register model version]
    Register --> Activate[Activate one model per type]
    Activate --> Infer[Inference services]
    Infer --> Store[Store prediction records]
    Store --> Alert[Generate alerts when required]
```

Key properties:

- One active model per model type.
- Every prediction stores the model version and feature values for traceability.
- Forecasting flags synthetic training basis in both API and UI.
- Risk output includes explicit limitations.
- Anomaly detection is unsupervised and always requires human investigation.

## Non-functional decisions

- Environment-driven configuration via `.env`.
- WhiteNoise serves static files when not behind a reverse proxy.
- CORS is restricted to explicitly configured origins.
- API throttling is enabled for anonymous and authenticated users.
- Demo seed data is idempotent and clearly labelled as simulated.
