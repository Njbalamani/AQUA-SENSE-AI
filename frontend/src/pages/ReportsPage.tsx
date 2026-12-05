import { useState } from "react";
import { Download, FileSpreadsheet } from "lucide-react";
import { BarSeries, Donut, TrendLine } from "../components/Charts";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHead,
  EmptyState,
  LoadingBlock,
  Notice,
  PageHead,
  Progress,
  Stat,
} from "../components/ui";
import { api, getErrorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { ANALYST_ROLES } from "../lib/constants";
import { useApi } from "../lib/hooks";
import { fmtDateTime, fmtNumber, titleCase } from "../lib/format";

const EXPORTS = [
  { type: "quality", label: "Water quality", description: "Measurements with parameters and verification" },
  { type: "consumption", label: "Consumption", description: "Daily volumes by consumer" },
  { type: "risk", label: "Contamination risk", description: "Risk levels, scores and model versions" },
  { type: "anomaly", label: "Anomalies", description: "Detected anomalies and investigation status" },
];

function reservoirTone(status: string): "success" | "warning" | "danger" | "neutral" {
  if (status === "OPERATIONAL") return "success";
  if (status === "LOW" || status === "MAINTENANCE") return "warning";
  if (status === "CRITICAL" || status === "OFFLINE") return "danger";
  return "neutral";
}

export function ReportsPage() {
  const { hasRole } = useAuth();
  const canExport = hasRole(ANALYST_ROLES);

  const summary = useApi<any>("/analytics/reports/summary/");
  const distribution = useApi<any>("/analytics/distribution/?days=30");
  const reservoirs = useApi<any>("/analytics/reservoir-utilization/");

  const [exporting, setExporting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function exportReport(type: string) {
    setExporting(type);
    setError(null);
    try {
      const response = await api.get(`/analytics/reports/export/?type=${type}`, {
        responseType: "blob",
      });
      const disposition = response.headers["content-disposition"] as string | undefined;
      const match = disposition?.match(/filename="?([^";]+)"?/);
      const filename = match?.[1] ?? `aquasense_${type}_report.csv`;
      const blob = new Blob([response.data], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setExporting(null);
    }
  }

  const classifications = (summary.data?.quality?.classifications ?? []).map((row: any) => ({
    name: titleCase(row.label),
    value: row.count,
  }));
  const riskDistribution = (summary.data?.risk ?? []).map((row: any) => ({
    name: titleCase(row.level),
    value: row.count,
  }));
  const consumptionMonthly = (summary.data?.consumption_monthly ?? []).map((row: any) => ({
    ...row,
    total: Number(row.total_m3),
  }));
  const anomaliesMonthly = (summary.data?.anomalies_monthly ?? []).map((row: any) => ({
    ...row,
    label: row.month,
  }));
  const zoneData = (distribution.data?.by_zone ?? []).map((row: any) => ({
    ...row,
    name: row.name,
    supplied: Number(row.supplied_m3),
    allocated: Number(row.allocated_m3),
  }));

  return (
    <>
      <PageHead
        title="Reports & exports"
        subtitle="Cross-domain summaries, monthly trends and CSV data exports."
      />

      {error ? <Alert tone="error">{error}</Alert> : null}

      <div className="grid-3">
        <Stat label="Measurements" value={fmtNumber(summary.data?.quality?.measurements, 0)} hint={`${fmtNumber(summary.data?.quality?.samples, 0)} samples`} />
        <Stat label="Supplied (30d)" value={`${fmtNumber(distribution.data?.total_supplied_m3, 0)} m³`} hint={`${fmtNumber(distribution.data?.records, 0)} records`} />
        <Stat label="Open interruptions" value={fmtNumber(distribution.data?.open_interruptions, 0)} hint={`${fmtNumber(distribution.data?.zones, 0)} zones`} />
      </div>

      <div className="grid-2 mt-lg">
        <Card>
          <CardHead title="Quality classifications" subtitle="All stored predictions" />
          <div className="card-body">
            {summary.loading ? <LoadingBlock /> : <Donut data={classifications} valueLabel="predictions" />}
          </div>
        </Card>
        <Card>
          <CardHead title="Risk distribution" subtitle="All stored risk assessments" />
          <div className="card-body">
            {summary.loading ? <LoadingBlock /> : <Donut data={riskDistribution} valueLabel="predictions" />}
          </div>
        </Card>
      </div>

      <div className="grid-2 mt-lg">
        <Card>
          <CardHead title="Monthly consumption" subtitle="Last 24 months" />
          <div className="card-body">
            {summary.loading ? (
              <LoadingBlock />
            ) : (
              <TrendLine
                data={consumptionMonthly}
                xKey="month"
                area
                series={[{ key: "total", name: "m³", color: "#37e0c4" }]}
                yFormatter={(value) => Number(value).toLocaleString()}
                height={260}
              />
            )}
          </div>
        </Card>
        <Card>
          <CardHead title="Monthly anomalies" subtitle="Last 24 months" />
          <div className="card-body">
            {summary.loading ? (
              <LoadingBlock />
            ) : (
              <BarSeries
                data={anomaliesMonthly}
                xKey="label"
                series={[{ key: "count", name: "Anomalies", color: "#ffb454" }]}
                height={260}
              />
            )}
          </div>
        </Card>
      </div>

      <Card className="mt-lg">
        <CardHead title="Distribution by zone" subtitle="Supplied vs allocated (last 30 days)" />
        <div className="card-body">
          {distribution.loading ? (
            <LoadingBlock />
          ) : distribution.error ? (
            <Alert tone="error">{distribution.error}</Alert>
          ) : (
            <BarSeries
              data={zoneData}
              xKey="name"
              series={[
                { key: "allocated", name: "Allocated (m³)", color: "#35b7f0" },
                { key: "supplied", name: "Supplied (m³)", color: "#37e0c4" },
              ]}
              yFormatter={(value) => Number(value).toLocaleString()}
              height={300}
            />
          )}
        </div>
      </Card>

      <Card className="mt-lg">
        <CardHead title="Reservoir snapshot" subtitle="Latest utilization across storage facilities" />
        {reservoirs.loading ? (
          <LoadingBlock />
        ) : reservoirs.error ? (
          <div className="card-body">
            <Alert tone="error">{reservoirs.error}</Alert>
          </div>
        ) : (reservoirs.data?.reservoirs ?? []).length === 0 ? (
          <EmptyState title="No reservoirs" />
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Reservoir</th>
                  <th>Capacity</th>
                  <th>Utilization</th>
                  <th>Status</th>
                  <th>Latest reading</th>
                </tr>
              </thead>
              <tbody>
                {(reservoirs.data?.reservoirs ?? []).map((row: any) => (
                  <tr key={row.id}>
                    <td>
                      <div className="strong">{row.name}</div>
                      <div className="tiny faint mono">{row.code}</div>
                    </td>
                    <td className="mono">{fmtNumber(row.capacity_m3, 0)} m³</td>
                    <td style={{ minWidth: 160 }}>
                      <div className="row between small">
                        <span className="mono">{fmtNumber(row.utilization_pct, 1)}%</span>
                        {row.is_simulated ? <Badge tone="info">Simulated</Badge> : null}
                      </div>
                      <Progress value={row.utilization_pct ?? 0} />
                    </td>
                    <td>
                      <Badge tone={reservoirTone(row.status)}>{titleCase(row.status)}</Badge>
                    </td>
                    <td className="small">{row.latest_record_at ? fmtDateTime(row.latest_record_at) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {canExport ? (
        <Card className="mt-lg">
          <CardHead title="CSV exports" subtitle="Download full datasets for offline analysis." actions={<FileSpreadsheet size={16} className="faint" />} />
          <div className="card-body">
            <div className="grid-2">
              {EXPORTS.map((item) => (
                <div key={item.type} className="export-row">
                  <div>
                    <div className="strong">{item.label}</div>
                    <div className="small faint">{item.description}</div>
                  </div>
                  <Button onClick={() => exportReport(item.type)} disabled={exporting === item.type}>
                    <Download size={14} /> {exporting === item.type ? "Preparing…" : "CSV"}
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </Card>
      ) : (
        <Notice>CSV exports require an analyst, manager or administrator role.</Notice>
      )}

      {summary.data?.generated_at ? (
        <p className="tiny faint mt">Summary generated {fmtDateTime(summary.data.generated_at)}</p>
      ) : null}
    </>
  );
}
