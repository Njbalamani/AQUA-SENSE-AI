from django.urls import path

from analytics.views import (
    ConsumptionTrendView,
    DashboardView,
    DistributionAnalyticsView,
    ReportsExportView,
    ReportsSummaryView,
    ReservoirUtilizationView,
    RiskTrendView,
)

urlpatterns = [
    path("dashboard/", DashboardView.as_view(), name="dashboard"),
    path("consumption-trends/", ConsumptionTrendView.as_view(), name="consumption-trends"),
    path("risk-trends/", RiskTrendView.as_view(), name="risk-trends"),
    path("reservoir-utilization/", ReservoirUtilizationView.as_view(), name="reservoir-utilization"),
    path("distribution/", DistributionAnalyticsView.as_view(), name="distribution-analytics"),
    path("reports/summary/", ReportsSummaryView.as_view(), name="reports-summary"),
    path("reports/export/", ReportsExportView.as_view(), name="reports-export"),
]
