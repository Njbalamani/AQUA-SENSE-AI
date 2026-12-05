from django.core.management.base import BaseCommand

from ml.forecasting import train_forecast_model


class Command(BaseCommand):
    help = "Train and register the water-demand forecasting model."

    def add_arguments(self, parser):
        parser.add_argument(
            "--synthetic",
            action="store_true",
            help="Force training on the clearly-labelled synthetic dataset.",
        )

    def handle(self, *args, **options):
        model = train_forecast_model(force_synthetic=options["synthetic"])
        metrics = model.metrics
        synthetic = model.params.get("is_synthetic_basis")
        self.stdout.write(self.style.SUCCESS(f"Trained {model.name} v{model.version}"))
        self.stdout.write(
            f"mae={metrics.get('mae')} rmse={metrics.get('rmse')} "
            f"mape_pct={metrics.get('mape_pct')} r2={metrics.get('r2')}"
        )
        if synthetic:
            self.stdout.write(
                self.style.WARNING(
                    "Model trained on SYNTHETIC demo data. Forecasts are flagged accordingly."
                )
            )
        else:
            self.stdout.write("Model trained on recorded (non-simulated) consumption data.")
