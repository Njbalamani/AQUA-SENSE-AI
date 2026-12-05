#!/bin/sh
set -e

python manage.py migrate --noinput

if [ "${SEED_DEMO:-true}" = "true" ]; then
    python manage.py seed_demo
fi

exec gunicorn aquasense.wsgi:application \
    --bind "0.0.0.0:${PORT:-8000}" \
    --workers "${GUNICORN_WORKERS:-1}" \
    --timeout "${GUNICORN_TIMEOUT:-180}"
