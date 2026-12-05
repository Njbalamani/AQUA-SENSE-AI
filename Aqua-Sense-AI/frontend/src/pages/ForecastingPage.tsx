import { useMemo, useState, type FormEvent } from "react";
import { LineChart } from "lucide-react";
import { ForecastChart } from "../components/Charts";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHead,
  EmptyState,
  Field,
  LoadingBlock,
  Notice,
  PageHead,
  Select,
  Stat,
} from "../components/ui";
import { api, apiUrl, getErrorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { ANALYST_ROLES, DISCLAIMER, OPERATIONS_ROLES } from "../lib/constants";
import { useApi, useList } from "../lib/hooks";
import { fmtDate, fmtDateTime, fmtNumber, fmtPct, titleCase } from "../lib/format";
import type { DistributionZone, WaterSource } from "../lib/types";

export function ForecastingPage() {
  const { hasRole } = useAuth();
  const canRun = hasRole([...ANALYST_ROLES, ...OPERATIONS_ROLES]);

  const [scopeType, setScopeType] = useState("OVERALL");
  const [sourceId, setSourceId] = useState("");
  const [zoneId, setZoneId] = useState("");
  const [horizon, setHorizon] = useState("14");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [runDetail, setRunDetail] = useState<string | null>(null);

  const sources = useList<WaterSource>(apiUrl("/sources/", { page_size: 200, ordering: "name" }));
  const zones = useList<DistributionZone>(apiUrl("/distribution/zones/", { page_size: 200, ordering: "name" }));
  const accuracy = useApi<any>("/forecasting/accuracy/");

  const [scopeFilter, setScopeFilter] = useState("ALL");
  const forecastUrl = useMemo(
    () => apiUrl("/forecasting/", { page_size: 200, scope_type: scopeFilter, ordering: "forecast_date" }),
    [scopeFilter],
  );
  const forecasts = useList<any>(forecastUrl);

  async function runForecast(event: FormEvent) {
    event.preventDefault();
    setRunning(true);
    setRunError(null);
    setRunDetail(null);
    setResult(null);
    const payload: Record<string, unknown> = {
      scope_type: scopeType,
      horizon: Number(horizon),
    };
    if (scopeType === "SOURCE") payload.source_id = Number(sourceId);
    if (scopeType === "ZONE") payload.zone_id = Number(zoneId);
    try {
      const { data } = await api.post("/forecasting/run/", payload);
      setResult(data);
      forecasts.refetch();
      accuracy.refetch();
    } catch (err: any) {
      setRunError(getErrorMessage(err));
      const requirements = err?.response?.data?.requirements;
      if (requirements) {
        setRunDetail(
          `Minimum history required: ${requirements.minimum_history_days ?? requirements.minimum_days ?? "—"} days; available: ${requirements.available_days ?? "—"}.`,
        );
      }
    } finally {
      setRunning(false);
    }
  }

  const chartData = (result?.forecast ?? []).map((row: any) => ({
    ...row,
    predicted_m3: Number(row.predicted_m3),
    lower_bound_m3: Number(row.lower_bound_m3),
    upper_bound_m3: Number(row.upper_bound_m3),
  }));

  return (
    <>
      <PageHead
        title="Demand forecasting"
        subtitle="Generate short-term demand forecasts with prediction intervals and review stored forecasts."
      />

      {runError ? <Alert tone="error">{runError}</Alert> : null}
      {runDetail ? <Alert tone="info">{runDetail}</Alert> : null}

      <div className="grid-2">
        <Card>
          <CardHead title="Generate forecast" subtitle="Forecasts require sufficient recent real history." />
          <div className="card-body">
            <form onSubmit={runForecast}>
              <div className="form-grid cols-2">
                <Field label="Scope">
                  <Select value={scopeType} onChange={(event) => setScopeType(event.target.value)}>
                    <option value="OVERALL">Overall network</option>
                    <option value="SOURCE">Water source</option>
                    <option value="ZONE">Distribution zone</option>
                  </Select>
                </Field>
                <Field label="Horizon (days)">
                  <Select value={horizon} onChange={(event) => setHorizon(event.target.value)}>
                    <option value="7">7 days</option>
                    <option value="14">14 days</option>
                    <option value="30">30 days</option>
                    <option value="60">60 days</option>
                  </Select>
                </Field>
                {scopeType === "SOURCE" ? (
                  <Field label="Source" full>
                    <Select value={sourceId} onChange={(event) => setSourceId(event.target.value)} required>
                      <option value="">Select source…</option>
                      {sources.results.map((source) => (
                        <option key={source.id} value={source.id}>{source.name}</option>
                      ))}
                    </Select>
                  </Field>
                ) : null}
                {scopeType === "ZONE" ? (
                  <Field label="Zone" full>
                    <Select value={zoneId} onChange={(event) => setZoneId(event.target.value)} required>
                      <option value="">Select zone…</option>
                      {zones.results.map((zone) => (
                        <option key={zone.id} value={zone.id}>{zone.name}</option>
                      ))}
                    </Select>
                  </Field>
                ) : null}
              </div>
              <div className="row between mt">
                <span className="small faint">Handles 1–60 day horizon.</span>
                {canRun ? (
                  <Button variant="primary" type="submit" disabled={running}>
                    <LineChart size={16} /> {running ? "Generating…" : "Run forecast"}
                  </Button>
                ) : null}
              </div>
            </form>
          </div>
        </Card>

        <Card>
          <CardHead title="Forecast accuracy" subtitle="Backfilled against actuals where available." />
          <div className="card-body">
            {accuracy.loading ? (
              <LoadingBlock />
            ) : (
              <>
                <div className="grid-3">
                  <Stat label="Evaluated" value={fmtNumber(accuracy.data?.evaluated_forecasts, 0)} />
                  <Stat label="MAE" value={`${fmtNumber(accuracy.data?.mae, 1)} m³`} />
                  <Stat label="MAPE" value={accuracy.data?.mape_pct != null ? fmtPct(accuracy.data.mape_pct) : "—"} />
                </div>
                <p className="small faint mt">{accuracy.data?.detail}</p>
              </>
            )}
          </div>
        </Card>
      </div>

      {result ? (
        <Card className="mt-lg">
          <CardHead
            title="Generated forecast"
            subtitle={`${titleCase(result.scope_type)} · ${result.horizon_days} days · ${result.history_days} days history`}
            actions={
              <div className="row" style={{ gap: 8 }}>
                <Badge tone="info">Model {result.model_version}</Badge>
                {result.is_synthetic_basis ? <Badge tone="warning">Synthetic training basis</Badge> : null}
              </div>
            }
          />
          <div className="card-body">
            <ForecastChart data={chartData} />
            {result.is_synthetic_basis ? (
              <Notice tone="warning">
                This model was trained on a documented synthetic dataset. Results illustrate capability, not live conditions.
              </Notice>
            ) : null}
          </div>
        </Card>
      ) : null}

      <Notice>{DISCLAIMER}</Notice>

      <Card className="mt-lg">
        <CardHead
          title="Stored forecasts"
          subtitle={`${forecasts.count} forecasts`}
          actions={
            <Select value={scopeFilter} onChange={(event) => setScopeFilter(event.target.value)}>
              <option value="ALL">All scopes</option>
              <option value="OVERALL">Overall</option>
              <option value="SOURCE">Source</option>
              <option value="ZONE">Zone</option>
            </Select>
          }
        />
        {forecasts.loading ? (
          <LoadingBlock />
        ) : forecasts.error ? (
          <div className="card-body">
            <Alert tone="error">{forecasts.error}</Alert>
          </div>
        ) : forecasts.results.length === 0 ? (
          <EmptyState title="No stored forecasts" hint="Generate a forecast to populate this table." />
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Scope</th>
                  <th>Target</th>
                  <th>Date</th>
                  <th className="right">Predicted</th>
                  <th className="right">Interval</th>
                  <th className="right">Actual</th>
                  <th>Generated</th>
                </tr>
              </thead>
              <tbody>
                {forecasts.results.map((forecast: any) => (
                  <tr key={forecast.id}>
                    <td>{titleCase(forecast.scope_type)}</td>
                    <td className="small">{forecast.source_name || forecast.zone_name || "Network"}</td>
                    <td className="nowrap">{fmtDate(forecast.forecast_date)}</td>
                    <td className="right mono">{fmtNumber(forecast.predicted_m3, 1)} m³</td>
                    <td className="right mono small">
                      {fmtNumber(forecast.lower_bound_m3, 0)} – {fmtNumber(forecast.upper_bound_m3, 0)}
                    </td>
                    <td className="right mono">{forecast.actual_m3 != null ? `${fmtNumber(forecast.actual_m3, 1)} m³` : "—"}</td>
                    <td className="nowrap small">{fmtDateTime(forecast.generated_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
