import { useMemo, useState, type FormEvent } from "react";
import { BrainCircuit, Play, Zap } from "lucide-react";
import { BarSeries } from "../components/Charts";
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
  Notice,
  PageHead,
  Select,
} from "../components/ui";
import { api, apiUrl, getErrorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { ADMIN_ROLES } from "../lib/constants";
import { useApi, useList } from "../lib/hooks";
import { fmtDateTime, fmtNumber, titleCase } from "../lib/format";
import type { MLModel } from "../lib/types";

const MODEL_TYPES = [
  { value: "QUALITY_CLASSIFIER", label: "Water quality classifier" },
  { value: "CONTAMINATION_RISK", label: "Contamination risk" },
  { value: "DEMAND_FORECAST", label: "Demand forecasting" },
  { value: "ANOMALY_DETECTOR", label: "Anomaly detector" },
];

export function ModelsPage() {
  const { hasRole } = useAuth();
  const isAdmin = hasRole(ADMIN_ROLES);

  const [typeFilter, setTypeFilter] = useState("ALL");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const url = useMemo(
    () => apiUrl("/ml-models/", { page_size: 100, model_type: typeFilter, ordering: "-trained_at" }),
    [typeFilter],
  );
  const { results, loading, error: listError, refetch } = useList<MLModel>(url);
  const performance = useApi<any>("/ml-models/performance/");

  const [trainOpen, setTrainOpen] = useState(false);
  const [trainType, setTrainType] = useState("QUALITY_CLASSIFIER");
  const [training, setTraining] = useState(false);
  const [trainError, setTrainError] = useState<string | null>(null);
  const [activating, setActivating] = useState<number | null>(null);

  async function activate(model: MLModel) {
    setActivating(model.id);
    setError(null);
    try {
      await api.post(`/ml-models/${model.id}/activate/`);
      setNotice(`Activated ${model.name} v${model.version}.`);
      refetch();
      performance.refetch();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setActivating(null);
    }
  }

  async function train(event: FormEvent) {
    event.preventDefault();
    setTraining(true);
    setTrainError(null);
    try {
      const { data } = await api.post("/ml-models/train/", { model_type: trainType });
      setTrainOpen(false);
      setNotice(data.detail || "Training task started.");
      refetch();
    } catch (err) {
      setTrainError(getErrorMessage(err));
    } finally {
      setTraining(false);
    }
  }

  const qualitySeries = (performance.data?.quality_predictions_by_day ?? []).map((row: any) => ({
    ...row,
    label: new Date(row.date).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
  }));
  const riskSeries = (performance.data?.risk_predictions_by_day ?? []).map((row: any) => ({
    ...row,
    label: new Date(row.date).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
  }));

  return (
    <>
      <PageHead
        title="ML models"
        subtitle="Model registry, evaluation metrics, active versions and prediction volume."
        actions={
          <div className="toolbar">
            <Select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>
              <option value="ALL">All types</option>
              {MODEL_TYPES.map((type) => (
                <option key={type.value} value={type.value}>{type.label}</option>
              ))}
            </Select>
            {isAdmin ? (
              <Button variant="primary" onClick={() => setTrainOpen(true)}>
                <BrainCircuit size={16} /> Train model
              </Button>
            ) : null}
          </div>
        }
      />

      {notice ? <Alert tone="success">{notice}</Alert> : null}
      {error ? <Alert tone="error">{error}</Alert> : null}

      <div className="grid-2">
        <Card>
          <CardHead title="Quality predictions / day" subtitle="Last 30 days" />
          <div className="card-body">
            {performance.loading ? (
              <LoadingBlock />
            ) : (
              <BarSeries
                data={qualitySeries}
                xKey="label"
                series={[{ key: "count", name: "Predictions", color: "#37e0c4" }]}
                yFormatter={(value) => Number(value).toLocaleString()}
                height={220}
              />
            )}
          </div>
        </Card>
        <Card>
          <CardHead title="Risk predictions / day" subtitle="Last 30 days" />
          <div className="card-body">
            {performance.loading ? (
              <LoadingBlock />
            ) : (
              <BarSeries
                data={riskSeries}
                xKey="label"
                series={[{ key: "count", name: "Predictions", color: "#8b5cf6" }]}
                yFormatter={(value) => Number(value).toLocaleString()}
                height={220}
              />
            )}
          </div>
        </Card>
      </div>

      {loading ? (
        <LoadingBlock />
      ) : listError ? (
        <Alert tone="error">{listError}</Alert>
      ) : results.length === 0 ? (
        <Card className="mt-lg">
          <EmptyState title="No models registered" />
        </Card>
      ) : (
        <div className="grid-2 mt-lg">
          {results.map((model) => (
            <Card key={model.id}>
              <div className="card-body">
                <div className="row between">
                  <div>
                    <div className="row" style={{ gap: 8 }}>
                      <BrainCircuit size={18} className="accent" />
                      <span className="strong" style={{ fontSize: "1.02rem" }}>{model.name}</span>
                      <span className="faint mono">v{model.version}</span>
                    </div>
                    <div className="small faint">{model.model_type_display} · {model.algorithm}</div>
                  </div>
                  {model.is_active ? <Badge tone="success">Active</Badge> : <Badge tone="neutral">Inactive</Badge>}
                </div>

                <div className="grid-3 mt">
                  <div className="kv">
                    <span className="k">Training rows</span>
                    <span className="v mono">{fmtNumber(model.training_rows, 0)}</span>
                  </div>
                  <div className="kv">
                    <span className="k">Test rows</span>
                    <span className="v mono">{fmtNumber(model.test_rows, 0)}</span>
                  </div>
                  <div className="kv">
                    <span className="k">Trained</span>
                    <span className="v small">{model.trained_at ? fmtDateTime(model.trained_at) : "—"}</span>
                  </div>
                </div>

                {model.metrics && Object.keys(model.metrics).length ? (
                  <div className="metric-grid mt">
                    {Object.entries(model.metrics).map(([key, value]) => (
                      <div key={key} className="metric">
                        <span className="k">{titleCase(key)}</span>
                        <span className="v mono">
                          {typeof value === "number" ? fmtNumber(value, 4) : String(value)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : null}

                {model.feature_names?.length ? (
                  <div className="chip-row mt">
                    {model.feature_names.slice(0, 12).map((feature) => (
                      <span key={feature} className="chip">{feature}</span>
                    ))}
                    {model.feature_names.length > 12 ? (
                      <span className="chip">+{model.feature_names.length - 12}</span>
                    ) : null}
                  </div>
                ) : null}

                <div className="row between mt small">
                  <span className="faint">
                    Predictions: {fmtNumber(model.prediction_counts?.quality_predictions, 0)} quality ·{" "}
                    {fmtNumber(model.prediction_counts?.risk_predictions, 0)} risk ·{" "}
                    {fmtNumber(model.prediction_counts?.demand_forecasts, 0)} forecasts
                  </span>
                  {isAdmin && !model.is_active ? (
                    <Button size="sm" onClick={() => activate(model)} disabled={activating === model.id}>
                      <Zap size={14} /> {activating === model.id ? "Activating…" : "Activate"}
                    </Button>
                  ) : null}
                </div>

                {model.dataset_name ? (
                  <div className="tiny faint mt">Dataset: {model.dataset_name}</div>
                ) : null}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Notice tone="warning">
        Models trained on synthetic or public datasets are labelled. AI outputs are decision support only and are not regulatory certification.
      </Notice>

      <Modal
        open={trainOpen}
        onClose={() => setTrainOpen(false)}
        title="Train a model"
        footer={
          <>
            <Button variant="ghost" type="button" onClick={() => setTrainOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit" form="train-form" disabled={training}>
              <Play size={14} /> {training ? "Starting…" : "Start training"}
            </Button>
          </>
        }
      >
        <form id="train-form" onSubmit={train}>
          {trainError ? <Alert tone="error">{trainError}</Alert> : null}
          <Field label="Model type">
            <Select value={trainType} onChange={(event) => setTrainType(event.target.value)}>
              {MODEL_TYPES.map((type) => (
                <option key={type.value} value={type.value}>{type.label}</option>
              ))}
            </Select>
          </Field>
          <p className="small faint mt">
            Training runs as a background task. If the task queue is unavailable the request will return a service error.
          </p>
        </form>
      </Modal>
    </>
  );
}
