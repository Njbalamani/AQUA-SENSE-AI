from django.utils import timezone

from core.services import log_activity
from ml.risk import predict_risk
from notifications.services import notify
from contamination_risk.models import ContaminationRiskPrediction


def predict_for_measurement(source, measurement, user=None, request=None, send_alert: bool = True):
    result = predict_risk(measurement.feature_payload)
    from ml_models.models import MLModel

    model = MLModel.objects.filter(pk=result.get("model_id")).first()
    prediction = ContaminationRiskPrediction.objects.create(
        source=source,
        measurement=measurement,
        sample=measurement.sample,
        risk_level=result["risk_level"],
        risk_score=result["risk_score"],
        probabilities=result["probabilities"],
        contributing_factors=result["contributing_factors"],
        feature_values=result["feature_values"],
        model=model,
        model_version=result["model_version"],
        predicted_at=timezone.now(),
    )
    log_activity(
        user=user, action="PREDICT", entity_type="ContaminationRiskPrediction",
        entity_id=prediction.id, request=request,
        description=(
            f"Contamination risk {result['risk_level']} ({result['risk_score']:.2f}) "
            f"for source {source.code}."
        ),
        metadata={"model_version": result["model_version"]},
    )
    if send_alert and result["risk_level"] in {"HIGH", "CRITICAL"}:
        notify(
            title=f"Potential contamination risk ({result['risk_level']}): {source.name}",
            message=(
                f"The risk model estimates a {result['risk_level'].lower()} potential "
                f"contamination risk (score {result['risk_score']:.2f}) for {source.name}. "
                "This is not a confirmed contamination event. Investigate and perform "
                "certified laboratory testing."
            ),
            notification_type="RISK",
            severity=result["risk_level"],
            related_app="contamination_risk",
            related_object_id=str(prediction.id),
            metadata={
                "source_id": source.id,
                "measurement_id": measurement.id,
                "model_version": result["model_version"],
            },
        )
    return prediction, result
