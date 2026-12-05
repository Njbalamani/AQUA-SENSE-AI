import { Link } from "react-router-dom";
import {
  Activity,
  Bell,
  BrainCircuit,
  Droplet,
  Droplets,
  FlaskConical,
  Gauge,
  ShieldAlert,
  Waves,
} from "lucide-react";
import { BarSeries, Donut, ForecastChart, TrendLine } from "../components/Charts";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHead,
  EmptyState,
  LoadingBlock,
  PageHead,
  Progress,
  Stat,
} from "../components/ui";
import { useApi } from "../lib/hooks";
import { DISCLAIMER } from "../lib/constants";
import { fmtCompact, fmtNumber, fmtPct, timeAgo, titleCase } from "../lib/format";

function reservoirTone(pct: number) {
  if (pct < 15) return "danger";
  if (pct < 30) return "warn";
  return undefined;
}

export function DashboardPage() {
  const { data, loading, error, refetch } = useApi<any>("/analytics/dashboard/");

  if (loading) return <LoadingBlock label="Loading network overview…" />;
  if (error) {
    return (
      <>
        <PageHead title="Network overview" />
        <Alert tone="error">{error}</Alert>
      </>
    );
  }

  const totals = data?.totals ?? {};
  const consumption = data?.consumption_last_30_days ?? { total_m3: 0, series: [] };
  const forecasts = data?.demand_forecast ?? [];
  const sourcesByType = (data?.sources_by_type ?? []).map((row: any) => ({
    name: titleCase(row.source_type),
    count: row.count,
  }));
  const quality = (data?.quality_distribution ?? []).map((row: any) => ({
    name: titleCase(String(row.predicted_class)),
    value: row.count,
  }));
  const risk = (data?.risk_distribution ?? []).map((row: any) => ({
    name: titleCase(row.risk_level),
    value: row.count,
  }));
  const severity = (data?.anomalies_by_severity ?? []).map((row: any) => ({
    name: titleCase(row.severity),
    count: row.count,
  }));
  const reservoirs = data?.reservoirs ?? [];
  const notifications = data?.recent_notifications ?? [];

  return (
    <>
      <PageHead
        title="Network overview"
        subtitle="Live decision-support snapshot across water quality, consumption and distribution."
        actions={
          <Button onClick={refetch}>
            <Activity size={15} /> Refresh
          </Button>
        }
      />

      <div className="grid-4">
        <Stat
          icon={<Waves size={20} />}
          value={fmtNumber(totals.water_sources)}
          label="Water sources"
          hint={`${fmtNumber(totals.active_sources)} active`}
        />
        <Stat
          icon={<Droplet size={20} />}
          value={fmtNumber(totals.water_samples)}
          label="Water samples"
          hint={`${fmtNumber(totals.samples_last_7_days)} in last 7 days`}
        />
        <Stat
          icon={<FlaskConical size={20} />}
          value={fmtNumber(totals.quality_predictions)}
          label="Quality predictions"
          hint={`${fmtNumber(totals.quality_measurements)} measurements`}
        />
        <Stat
          icon={<ShieldAlert size={20} />}
          value={fmtNumber(totals.risk_predictions)}
          label="Risk predictions"
          hint="Contamination indicators"
        />
        <Stat
          icon={<Activity size={20} />}
          value={fmtNumber(totals.open_anomalies)}
          label="Open anomalies"
          hint="Awaiting investigation"
        />
        <Stat
          icon={<Gauge size={20} />}
          value={fmtNumber(totals.consumers)}
          label="Active consumers"
          hint={`${fmtCompact(consumption.total_m3)} m³ / 30 days`}
        />
        <Stat
          icon={<BrainCircuit size={20} />}
          value={fmtNumber(totals.active_models)}
          label="Active AI models"
          hint="Quality · Risk · Forecast · Anomaly"
        />
        <Stat
          icon={<Bell size={20} />}
          value={fmtNumber(totals.unread_notifications)}
          label="Unread alerts"
          hint={`${fmtNumber(totals.open_interruptions)} open interruptions`}
        />
      </div>

      <div className="grid-2 mt-lg">
        <Card>
          <CardHead
            title="Consumption trend"
            subtitle="Total metered consumption over the last 30 days (simulated telemetry)."
            actions={<Badge tone="info">{fmtCompact(consumption.total_m3)} m³</Badge>}
          />
          <div className="card-body">
            <TrendLine
              data={consumption.series}
              xKey="date"
              area
              series={[{ key: "total_m3", name: "Consumption (m³)", color: "#37e0c4" }]}
              xFormatter={(value) => new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
              yFormatter={(value) => fmtCompact(value)}
            />
          </div>
        </Card>

        <Card>
          <CardHead
            title="Demand forecast"
            subtitle="Predicted network demand with confidence bounds."
            actions={<Link className="btn btn-sm btn-ghost" to="/forecasting">Open</Link>}
          />
          <div className="card-body">
            <ForecastChart data={forecasts} />
          </div>
        </Card>
      </div>

      <div className="grid-3 mt-lg">
        <Card>
          <CardHead title="Sources by type" />
          <div className="card-body">
            <BarSeries
              data={sourcesByType}
              xKey="name"
              series={[{ key: "count", name: "Sources", color: "#35b7f0" }]}
              height={250}
            />
          </div>
        </Card>
        <Card>
          <CardHead title="Quality classification" subtitle="AI potability predictions." />
          <div className="card-body">
            <Donut data={quality} height={250} />
          </div>
        </Card>
        <Card>
          <CardHead title="Contamination risk" subtitle="Predicted risk distribution." />
          <div className="card-body">
            <Donut data={risk} height={250} colors={["#4ade80", "#ffb454", "#ff6b6b", "#ff4d6d"]} />
          </div>
        </Card>
      </div>

      <div className="grid-2 mt-lg">
        <Card>
          <CardHead
            title="Reservoir utilization"
            subtitle="Latest storage level as a share of capacity."
            actions={<Link className="btn btn-sm btn-ghost" to="/reservoirs">View all</Link>}
          />
          <div className="card-body">
            {reservoirs.length ? (
              <div className="stack" style={{ gap: 14 }}>
                {reservoirs.map((reservoir: any) => (
                  <div key={reservoir.id}>
                    <div className="row between" style={{ marginBottom: 6 }}>
                      <div className="row gap-sm">
                        <strong style={{ fontSize: "0.86rem" }}>{reservoir.name}</strong>
                        <Badge value={reservoir.status}>{titleCase(reservoir.status)}</Badge>
                        {reservoir.is_simulated ? <Badge tone="neutral">SIM</Badge> : null}
                      </div>
                      <span className="small mono">{fmtPct(reservoir.utilization_pct)}</span>
                    </div>
                    <Progress value={reservoir.utilization_pct} tone={reservoirTone(reservoir.utilization_pct)} />
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="No reservoirs registered" />
            )}
          </div>
        </Card>

        <Card>
          <CardHead
            title="Recent alerts"
            subtitle="Latest notifications for your account."
            actions={<Link className="btn btn-sm btn-ghost" to="/notifications">All alerts</Link>}
          />
          <div className="card-body">
            {notifications.length ? (
              <div className="stack" style={{ gap: 10 }}>
                {notifications.map((item: any) => (
                  <div key={item.id} className="row between" style={{ gap: 12 }}>
                    <div style={{ minWidth: 0 }}>
                      <div className="row gap-sm">
                        <Badge value={item.severity}>{item.severity}</Badge>
                        <span className="tiny faint">{titleCase(item.notification_type)}</span>
                      </div>
                      <div style={{ fontSize: "0.84rem", marginTop: 3 }}>{item.title}</div>
                    </div>
                    <span className="tiny faint nowrap">{timeAgo(item.created_at)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="No alerts" hint="You're all caught up." />
            )}
            {severity.length ? (
              <>
                <div className="divider" />
                <div className="card-sub" style={{ marginBottom: 8 }}>
                  Open anomalies by severity
                </div>
                <BarSeries
                  data={severity}
                  xKey="name"
                  series={[{ key: "count", name: "Anomalies", color: "#ff6b6b" }]}
                  height={170}
                />
              </>
            ) : null}
          </div>
        </Card>
      </div>

      <div className="notice mt-lg">
        <Droplets size={18} style={{ flex: "0 0 auto", color: "var(--accent)" }} />
        <span>{data?.disclaimer || DISCLAIMER}</span>
      </div>
    </>
  );
}
