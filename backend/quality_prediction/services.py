from django.utils import timezone

from core.services import log_activity
from ml.quality import predict_quality
from notifications.services import notify
from quality_prediction.models import QualityPrediction


def predict_for_measurement(measurement, user=None, request=None, send_alert: bool = True):
    result = predict_quality(measurement.feature_payload)
    from ml_models.models import MLModel

    model = MLModel.objects.filter(pk=result.get("model_id")).first()
    prediction = QualityPrediction.objects.create(
        measurement=measurement,
        sample=measurement.sample,
        predicted_class=result["predicted_class"],
        predicted_label=result["predicted_label"],
        confidence=result["confidence"],
        probabilities=result["probabilities"],
        contributing_features=result["contributing_features"],
        feature_values=result["feature_values"],
        model=model,
        model_version=result["model_version"],
        predicted_at=timezone.now(),
    )
    log_activity(
        user=user, action="PREDICT", entity_type="QualityPrediction",
        entity_id=prediction.id, request=request,
        description=(
            f"Quality classification {result['predicted_class']} "
            f"({result['confidence']:.2f}) for {measurement.sample.sample_code}."
        ),
        metadata={"model_version": result["model_version"]},
    )
    if send_alert and result["predicted_class"] == "NOT_POTABLE":
        notify(
            title=f"Water quality concern: {measurement.sample.sample_code}",
            message=(
                f"The AI classifier estimated '{result['predicted_label']}' with "
                f"confidence {result['confidence']:.2f} for sample "
                f"{measurement.sample.sample_code} at {measurement.sample.source.name}. "
                "This is decision support only; confirm with laboratory testing."
            ),
            notification_type="QUALITY",
            severity="MEDIUM",
            related_app="quality_prediction",
            related_object_id=str(prediction.id),
            metadata={
                "measurement_id": measurement.id,
                "sample_code": measurement.sample.sample_code,
                "model_version": result["model_version"],
            },
        )
    return prediction, result
