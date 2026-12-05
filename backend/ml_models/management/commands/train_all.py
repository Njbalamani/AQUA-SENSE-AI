from django.core.management.base import BaseCommand

from ml.anomaly import register_anomaly_detector
from ml.forecasting import train_forecast_model
from ml.quality import train_quality_model
from ml.risk import train_risk_model


class Command(BaseCommand):
    help = "Train the quality, risk and demand models and register the anomaly detector."

    def add_arguments(self, parser):
        parser.add_argument(
            "--synthetic-forecast",
            action="store_true",
            help="Force the forecasting model onto the labelled synthetic dataset.",
        )

    def handle(self, *args, **options):
        for label, trainer in (
            ("quality classifier", lambda: train_quality_model()),
            ("contamination risk", lambda: train_risk_model()),
            (
                "demand forecaster",
                lambda: train_forecast_model(force_synthetic=options["synthetic_forecast"]),
            ),
        ):
            self.stdout.write(f"Training {label} ...")
            model = trainer()
            self.stdout.write(self.style.SUCCESS(f"  {model.name} v{model.version} active."))
        detector = register_anomaly_detector()
        self.stdout.write(self.style.SUCCESS(f"  {detector.name} v{detector.version} registered."))
        self.stdout.write(self.style.SUCCESS("All models are ready."))
