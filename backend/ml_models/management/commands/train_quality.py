from django.core.management.base import BaseCommand

from ml.quality import train_quality_model


class Command(BaseCommand):
    help = "Train and register the water potability classifier."

    def handle(self, *args, **options):
        model = train_quality_model()
        metrics = model.metrics
        self.stdout.write(self.style.SUCCESS(f"Trained {model.name} v{model.version} ({model.algorithm})"))
        self.stdout.write(
            f"accuracy={metrics.get('accuracy'):.3f} f1_macro={metrics.get('f1_macro'):.3f} "
            f"f1_weighted={metrics.get('f1_weighted'):.3f} roc_auc={metrics.get('roc_auc')}"
        )
        self.stdout.write(f"artifact={model.artifact_path}")
