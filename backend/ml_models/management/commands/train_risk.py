from django.core.management.base import BaseCommand

from ml.risk import train_risk_model


class Command(BaseCommand):
    help = "Train and register the contamination-risk proxy model."

    def handle(self, *args, **options):
        model = train_risk_model()
        metrics = model.metrics
        self.stdout.write(self.style.SUCCESS(f"Trained {model.name} v{model.version} ({model.algorithm})"))
        self.stdout.write(
            f"accuracy={metrics.get('accuracy'):.3f} f1_macro={metrics.get('f1_macro'):.3f} "
            f"roc_auc={metrics.get('roc_auc')}"
        )
        self.stdout.write(self.style.WARNING("Risk model is a proxy indicator, not confirmed contamination."))
