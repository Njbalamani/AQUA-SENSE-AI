# API Guide

Base URL:

```text
http://127.0.0.1:8000/api
```

Interactive documentation:

- Swagger UI: `/api/docs/`
- ReDoc: `/api/redoc/`
- OpenAPI schema: `/api/schema/`
- Health check: `/api/health/`

## Authentication

Obtain tokens:

```http
POST /api/auth/login/
Content-Type: application/json

{
  "username": "analyst",
  "password": "AquaSense@2026"
}
```

Response:

```json
{
  "access": "<jwt>",
  "refresh": "<jwt>",
  "user": {
    "id": 3,
    "username": "analyst",
    "role": "ENV_ANALYST"
  }
}
```

Send the access token on every protected request:

```http
Authorization: Bearer <access_token>
```

Refresh a token:

```http
POST /api/auth/refresh/
Content-Type: application/json

{ "refresh": "<refresh_token>" }
```

## Pagination, search and ordering

List endpoints return:

```json
{
  "count": 14,
  "next": null,
  "previous": null,
  "results": []
}
```

Common query parameters:

| Parameter | Meaning |
| --- | --- |
| `page` | Page number |
| `page_size` | Page size (bounded by the backend) |
| `search` | Text search where supported |
| `ordering` | Ordering field, prefix `-` for descending |
| domain filters | e.g. `status`, `source`, `origin`, `risk_level`, `days` |

## Core endpoints

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/auth/login/` | Obtain JWT pair |
| `POST` | `/auth/refresh/` | Rotate access token |
| `POST` | `/auth/register/` | Register an account |
| `GET/PATCH` | `/auth/me/` | Current account |
| `POST` | `/auth/change-password/` | Change password |
| `GET` | `/users/directory/` | User directory (admin) |
| `GET/PATCH` | `/users/profile/` | Current profile |
| `GET/POST` | `/sources/` | List or create sources |
| `GET/PATCH/DELETE` | `/sources/{id}/` | Source detail |
| `GET/POST` | `/samples/` | List or create samples |
| `GET/POST` | `/quality/measurements/` | Quality measurements |
| `POST` | `/quality/measurements/{id}/verify/` | Verify a measurement |
| `GET` | `/quality/trends/` | Parameter trend series |
| `GET/POST` | `/quality-predictions/` | Prediction records |
| `POST` | `/quality-predictions/predict/` | Predict for a measurement |
| `POST` | `/quality-predictions/score/` | Score raw features |
| `GET/POST` | `/risk/` | Risk prediction records |
| `POST` | `/risk/score/` | Score a source + features |
| `GET/POST` | `/consumption/consumers/` | Consumers |
| `GET/POST` | `/consumption/records/` | Consumption records |
| `GET` | `/consumption/records/summary/` | Consumption aggregate |
| `GET` | `/consumption/records/top_consumers/` | Top consumers |
| `GET/POST` | `/anomalies/` | Anomaly candidates |
| `POST` | `/anomalies/run/` | Run detection |
| `GET` | `/anomalies/stats/` | Anomaly statistics |
| `POST` | `/anomalies/{id}/resolve/` | Resolve an anomaly |
| `GET/POST` | `/reservoirs/` | Reservoirs |
| `GET/POST` | `/reservoirs/levels/` | Level records |
| `GET` | `/reservoirs/{id}/levels/` | Reservoir history |
| `GET/POST` | `/distribution/zones/` | Distribution zones |
| `GET/POST` | `/distribution/schedules/` | Supply schedules |
| `GET/POST` | `/distribution/records/` | Distribution records |
| `GET/POST` | `/distribution/interruptions/` | Interruptions |
| `POST` | `/distribution/interruptions/{id}/resolve/` | Resolve interruption |
| `GET/POST` | `/forecasting/` | Forecast records |
| `POST` | `/forecasting/run/` | Generate a forecast |
| `GET` | `/forecasting/accuracy/` | Forecast accuracy |
| `GET` | `/notifications/` | Notifications |
| `GET` | `/notifications/unread_count/` | Unread count |
| `POST` | `/notifications/mark_all_read/` | Mark all read |
| `POST` | `/notifications/broadcast/` | Broadcast (admin) |
| `GET` | `/analytics/dashboard/` | Dashboard aggregate |
| `GET` | `/analytics/quality-trends/` | Quality analytics |
| `GET` | `/analytics/risk-trends/` | Risk analytics |
| `GET` | `/analytics/reports/summary/` | Report summary |
| `GET` | `/analytics/reports/export/?type=quality` | CSV export |
| `GET` | `/ml-models/` | Model registry |
| `POST` | `/ml-models/train/` | Train a model type |
| `POST` | `/ml-models/{id}/activate/` | Activate a model |
| `GET` | `/ml-models/performance/` | Model performance |
| `GET` | `/audit/` | Audit history |
| `GET` | `/audit/me/` | Current user activity |

## Error format

Validation errors:

```json
{
  "ph": ["pH must be between 0 and 14."],
  "detail": "Invalid input."
}
```

Common status codes:

| Status | Meaning |
| --- | --- |
| `400` | Validation error |
| `401` | Missing or expired token |
| `403` | Role does not permit the action |
| `404` | Resource not found |
| `422` | Domain precondition failed (for example, insufficient forecast history) |
| `429` | Throttled |
| `503` | ML model unavailable |
