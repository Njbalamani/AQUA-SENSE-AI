from django.core.management.base import BaseCommand

from ml.anomaly import detect_all


class Command(BaseCommand):
    help = "Run Isolation Forest / z-score anomaly detection across active consumers."

    def handle(self, *args, **options):
        summary = detect_all(notify=True)
        self.stdout.write(self.style.SUCCESS(
            f"Checked {summary['consumers_checked']} consumers, "
            f"created {summary['anomalies_created']} anomaly records."
        ))
        for skipped in summary["skipped"]:
            self.stdout.write(f"  skipped {skipped['consumer']}: {skipped['reason']}")
        for error in summary["errors"]:
            self.stdout.write(self.style.ERROR(f"  error {error['consumer']}: {error['error']}"))
