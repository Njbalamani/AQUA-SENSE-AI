from django.core.management.base import BaseCommand

from ml.datasets import DATASET_LICENSE, DATASET_SOURCE, ensure_quality_dataset


class Command(BaseCommand):
    help = "Download/verify the public water potability dataset used for training."

    def add_arguments(self, parser):
        parser.add_argument("--force", action="store_true", help="Re-download even if present.")

    def handle(self, *args, **options):
        path = ensure_quality_dataset(force=options["force"])
        self.stdout.write(self.style.SUCCESS(f"Dataset ready: {path}"))
        self.stdout.write(f"Source: {DATASET_SOURCE}")
        self.stdout.write(f"License: {DATASET_LICENSE}")
