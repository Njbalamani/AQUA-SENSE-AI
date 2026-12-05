from celery import shared_task


def _user(user_id):
    if not user_id:
        return None
    from django.contrib.auth import get_user_model

    return get_user_model().objects.filter(pk=user_id).first()


@shared_task
def train_quality_task(user_id=None):
    from ml.quality import train_quality_model

    model = train_quality_model(created_by=_user(user_id))
    return {
        "model_id": model.id,
        "name": model.name,
        "version": model.version,
        "metrics": model.metrics,
    }


@shared_task
def train_risk_task(user_id=None):
    from ml.risk import train_risk_model

    model = train_risk_model(created_by=_user(user_id))
    return {
        "model_id": model.id,
        "name": model.name,
        "version": model.version,
        "metrics": model.metrics,
    }


@shared_task
def train_forecast_task(user_id=None):
    from ml.forecasting import train_forecast_model

    model = train_forecast_model(created_by=_user(user_id))
    return {
        "model_id": model.id,
        "name": model.name,
        "version": model.version,
        "metrics": model.metrics,
    }


@shared_task
def register_anomaly_task():
    from ml.anomaly import register_anomaly_detector

    model = register_anomaly_detector()
    return {"model_id": model.id, "name": model.name, "version": model.version}


@shared_task
def detect_anomalies_task():
    from ml.anomaly import detect_all

    return detect_all(notify=True)
