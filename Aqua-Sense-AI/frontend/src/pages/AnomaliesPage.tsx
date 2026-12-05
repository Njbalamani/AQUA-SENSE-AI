import { useMemo, useState, type FormEvent } from "react";
import { Play, ShieldCheck } from "lucide-react";
import { Donut } from "../components/Charts";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHead,
  EmptyState,
  Field,
  LoadingBlock,
  Modal,
  PageHead,
  Select,
  Stat,
  Textarea,
} from "../components/ui";
import { api, apiUrl, getErrorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { ANALYST_ROLES, OPERATIONS_ROLES, SEVERITIES, severityTone } from "../lib/constants";
import { useApi, useList } from "../lib/hooks";
import { fmtDateTime, fmtNumber, titleCase } from "../lib/format";

const ANOMALY_TYPES = [
  { value: "SPIKE", label: "Consumption spike" },
  { value: "DROP", label: "Consumption drop" },
  { value: "UNUSUAL", label: "Unusual pattern" },
];

const INVESTIGATION_STATUSES = ["OPEN", "INVESTIGATING", "RESOLVED", "DISMISSED"];

export function AnomaliesPage() {
  const { hasRole } = useAuth();
  const canRun = hasRole([...ANALYST_ROLES, ...OPERATIONS_ROLES]);
  const canResolve = hasRole([...ANALYST_ROLES, ...OPERATIONS_ROLES]);

  const [severity, setSeverity] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [anomalyType, setAnomalyType] = useState("ALL");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const url = useMemo(
    () =>
      apiUrl("/anomalies/", {
        page_size: 150,
        severity,
        status,
        anomaly_type: anomalyType,
        ordering: "-detected_at",
      }),
    [severity, status, anomalyType],
  );
  const { results, loading, error: listError, refetch } = useList<any>(url);
  const stats = useApi<any>("/anomalies/stats/", [notice ?? ""]);

  const [selected, setSelected] = useState<any>(null);
  const [resolveForm, setResolveForm] = useState({ status: "RESOLVED", notes: "" });
  const [resolving, setResolving] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);

  async function runDetection() {
    setRunning(true);
    setError(null);
    setNotice(null);
    try {
      const { data } = await api.post("/anomalies/run/", { notify: true });
      setNotice(
        `Detection complete — ${data.anomalies_created ?? 0} new anomalies across ${data.consumers_checked ?? 0} consumer(s) checked.`,
      );
      refetch();
      stats.refetch();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setRunning(false);
    }
  }

  function openResolve(anomaly: any) {
    setSelected(anomaly);
    setResolveForm({ status: anomaly.investigation_status === "OPEN" ? "INVESTIGATING" : "RESOLVED", notes: anomaly.notes || "" });
    setResolveError(null);
  }

  async function submitResolve(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setResolving(true);
    setResolveError(null);
    try {
      await api.post(`/anomalies/${selected.id}/resolve/`, {
        investigation_status: resolveForm.status,
        notes: resolveForm.notes,
      });
      setSelected(null);
      refetch();
      stats.refetch();
    } catch (err) {
      setResolveError(getErrorMessage(err));
    } finally {
      setResolving(false);
    }
  }

  const severityData = Object.entries(stats.data?.by_severity ?? {}).map(([name, value]) => ({
    name: titleCase(name),
    value: Number(value),
  }));
  const typeData = Object.entries(stats.data?.by_type ?? {}).map(([name, value]) => ({
    name: titleCase(name),
    value: Number(value),
  }));

  return (
    <>
      <PageHead
        title="Consumption anomalies"
        subtitle="Isolation-forest detection of spikes, drops and unusual consumption patterns."
        actions={
          canRun ? (
            <Button variant="primary" onClick={runDetection} disabled={running}>
              <Play size={16} /> {running ? "Running…" : "Run detection"}
            </Button>
          ) : null
        }
      />

      {notice ? <Alert tone="success">{notice}</Alert> : null}
      {error ? <Alert tone="error">{error}</Alert> : null}

      <div className="grid-3">
        <Stat label="Anomalies (30d)" value={fmtNumber(stats.data?.total, 0)} />
        <Stat label="Open" value={fmtNumber(stats.data?.by_status?.OPEN, 0)} hint="Awaiting investigation" />
        <Stat
          label="High / critical"
          value={fmtNumber((stats.data?.by_severity?.HIGH ?? 0) + (stats.data?.by_severity?.CRITICAL ?? 0), 0)}
        />
      </div>

      <div className="grid-2 mt-lg">
        <Card>
          <CardHead title="By severity" subtitle="Last 30 days" />
          <div className="card-body">
            {stats.loading ? <LoadingBlock /> : <Donut data={severityData} />}
          </div>
        </Card>
        <Card>
          <CardHead title="By type" subtitle="Last 30 days" />
          <div className="card-body">
            {stats.loading ? <LoadingBlock /> : <Donut data={typeData} />}
          </div>
        </Card>
      </div>

      <Card className="mt-lg">
        <CardHead
          title="Detected anomalies"
          actions={
            <div className="toolbar">
              <Select value={severity} onChange={(event) => setSeverity(event.target.value)}>
                <option value="ALL">All severities</option>
                {SEVERITIES.filter((item) => item !== "INFO").map((item) => (
                  <option key={item} value={item}>
                    {titleCase(item)}
                  </option>
                ))}
              </Select>
              <Select value={anomalyType} onChange={(event) => setAnomalyType(event.target.value)}>
                <option value="ALL">All types</option>
                {ANOMALY_TYPES.map((type) => (
                  <option key={type.value} value={type.value}>
                    {type.label}
                  </option>
                ))}
              </Select>
              <Select value={status} onChange={(event) => setStatus(event.target.value)}>
                <option value="ALL">All statuses</option>
                {INVESTIGATION_STATUSES.map((item) => (
                  <option key={item} value={item}>
                    {titleCase(item)}
                  </option>
                ))}
              </Select>
            </div>
          }
        />
        {loading ? (
          <LoadingBlock />
        ) : listError ? (
          <div className="card-body">
            <Alert tone="error">{listError}</Alert>
          </div>
        ) : results.length === 0 ? (
          <EmptyState title="No anomalies" hint="Run detection to scan consumption records." />
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Consumer</th>
                  <th>Type</th>
                  <th>Severity</th>
                  <th className="right">Score</th>
                  <th>Detected</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {results.map((anomaly) => (
                  <tr key={anomaly.id}>
                    <td>
                      <div className="strong">{anomaly.consumer_name}</div>
                      <div className="tiny faint mono">
                        {anomaly.consumer_code}
                        {anomaly.record_date ? ` · ${anomaly.record_date}` : ""}
                      </div>
                    </td>
                    <td>{titleCase(anomaly.anomaly_type)}</td>
                    <td>
                      <Badge tone={severityTone(anomaly.severity)}>{titleCase(anomaly.severity)}</Badge>
                    </td>
                    <td className="right mono">{fmtNumber(anomaly.score, 3)}</td>
                    <td className="nowrap small">{fmtDateTime(anomaly.detected_at)}</td>
                    <td>
                      <Badge tone={anomaly.investigation_status === "RESOLVED" ? "success" : anomaly.investigation_status === "DISMISSED" ? "neutral" : "warning"}>
                        {titleCase(anomaly.investigation_status)}
                      </Badge>
                    </td>
                    <td>
                      <div className="actions" style={{ justifyContent: "flex-end" }}>
                        {canResolve ? (
                          <Button size="sm" variant="ghost" onClick={() => openResolve(anomaly)}>
                            <ShieldCheck size={14} /> Review
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected ? `Investigate ${selected.consumer_name}` : "Investigate"}
        footer={
          <>
            <Button variant="ghost" type="button" onClick={() => setSelected(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="resolve-form" disabled={resolving}>
              {resolving ? "Saving…" : "Update investigation"}
            </Button>
          </>
        }
      >
        {selected ? (
          <>
            <div className="grid-3">
              <div className="kv">
                <span className="k">Type</span>
                <span className="v">{titleCase(selected.anomaly_type)}</span>
              </div>
              <div className="kv">
                <span className="k">Severity</span>
                <span className="v">{titleCase(selected.severity)}</span>
              </div>
              <div className="kv">
                <span className="k">Score</span>
                <span className="v mono">{fmtNumber(selected.score, 3)}</span>
              </div>
            </div>
            {selected.details && Object.keys(selected.details).length ? (
              <div className="mt">
                <div className="card-sub">Details</div>
                <pre className="code-block">{JSON.stringify(selected.details, null, 2)}</pre>
              </div>
            ) : null}
            <form id="resolve-form" onSubmit={submitResolve}>
              {resolveError ? <Alert tone="error">{resolveError}</Alert> : null}
              <div className="form-grid mt">
                <Field label="Investigation status">
                  <Select
                    value={resolveForm.status}
                    onChange={(event) => setResolveForm({ ...resolveForm, status: event.target.value })}
                  >
                    {INVESTIGATION_STATUSES.map((item) => (
                      <option key={item} value={item}>
                        {titleCase(item)}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Notes" full>
                  <Textarea
                    value={resolveForm.notes}
                    onChange={(event) => setResolveForm({ ...resolveForm, notes: event.target.value })}
                    placeholder="Findings, follow-up actions, validation notes…"
                  />
                </Field>
              </div>
            </form>
          </>
        ) : null}
      </Modal>
    </>
  );
}
