# Deployment

## Docker Compose

The repository root includes a production-style Compose stack that builds the source in `Aqua-Sense-AI/`:

- `Aqua-Sense-AI/backend/Dockerfile` builds the Django API with Gunicorn.
- `Aqua-Sense-AI/frontend/Dockerfile` builds the SPA and serves it through Nginx.
- Nginx proxies `/api/` and `/media/` to the backend service.
- SQLite data is stored in the `aquasense_data` volume.
- Model artifacts are written to the mounted `Aqua-Sense-AI/ml_artifacts/` directory.

Run from the repository root:

```bash
docker compose up --build
```

Open `http://localhost:8080`.

### First start

The backend container runs:

```text
python manage.py migrate
python manage.py seed_demo
gunicorn aquasense.wsgi:application
```

The seeder trains missing models, generates predictions and creates demo alerts. This can take a few minutes on the first start.

## Render

The root `render.yaml` contains a blueprint for the API in `Aqua-Sense-AI/backend`.

1. Create a new Blueprint in Render and connect the repository.
2. After the first deploy, set:
   - `DJANGO_ALLOWED_HOSTS` to include the Render hostname.
   - `CORS_ALLOWED_ORIGINS` to the deployed frontend origin.
3. Optional production services:
   - PostgreSQL: set `DATABASE_URL`.
   - Redis and Celery: set `REDIS_URL` and `CELERY_TASK_ALWAYS_EAGER=false`, then add a worker service.
4. Set a persistent disk if you want model artifacts and the SQLite database to survive redeploys.

## Frontend on Vercel or Netlify

Build settings:

```text
Root directory: Aqua-Sense-AI/frontend
Build command: npm run build
Output directory: dist
```

Environment variable:

```text
VITE_API_BASE_URL=https://<api-host>/api
```

`Aqua-Sense-AI/frontend/vercel.json` provides the SPA rewrite rule. For Netlify, add an equivalent redirect from `/*` to `/index.html` with status `200`.

## PostgreSQL

Set:

```text
DATABASE_URL=postgresql://user:password@host:5432/aquasense
```

The backend automatically selects the PostgreSQL engine when the URL starts with `postgres://` or `postgresql://`.

Run migrations after deployment:

```bash
python manage.py migrate
```

## Redis and Celery

For asynchronous training and anomaly jobs:

```text
REDIS_URL=redis://host:6379/0
CACHE_BACKEND=redis
CELERY_TASK_ALWAYS_EAGER=false
```

Start a worker:

```bash
celery -A aquasense worker -l info
```

## Production checklist

- [ ] Strong `DJANGO_SECRET_KEY`.
- [ ] `DJANGO_DEBUG=false`.
- [ ] Explicit `DJANGO_ALLOWED_HOSTS`.
- [ ] PostgreSQL configured.
- [ ] Redis and Celery worker configured.
- [ ] HTTPS terminated at the proxy or platform.
- [ ] Demo accounts removed or passwords rotated.
- [ ] CORS restricted to the production frontend.
- [ ] SMTP configured for email notifications.
- [ ] Persistent storage for media and model artifacts.
- [ ] Static files collected with `python manage.py collectstatic --noinput`.
- [ ] Health checks pointed at `/api/health/`.
