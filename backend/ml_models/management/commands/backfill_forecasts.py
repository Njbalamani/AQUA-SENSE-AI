from django.core.management.base import BaseCommand

from ml.forecasting import backfill_actuals


class Command(BaseCommand):
    help = "Fill actual values for forecasts whose target date has passed."

    def handle(self, *args, **options):
        updated = backfill_actuals()
        self.stdout.write(self.style.SUCCESS(f"Backfilled {updated} forecast actual values."))
