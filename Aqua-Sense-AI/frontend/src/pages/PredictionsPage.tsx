import { useMemo, useState, type FormEvent } from "react";
import { Sparkles } from "lucide-react";
import { Donut } from "../components/Charts";
import { FeatureFields, emptyFeatureValues, featuresPayload } from "../components/FeatureFields";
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
  Progress,
  Select,
} from "../components/ui";
import { api, apiUrl, getErrorMessage } from "../lib/api";
import { DISCLAIMER } from "../lib/constants";
import { useList } from "../lib/hooks";
import { fmtDateTime, fmtNumber, fmtPct, titleCase } from "../lib/format";
import type { QualityMeasurement, QualityMeasurement as Measurement } from "../lib/types";

export function PredictionsPage() {
  const [values, setValues] = useState<Record<string, string>>(emptyFeatureValues);
  const [result, setResult] = useState<any>(null);
  const [scoring, setScoring] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [predictedClass, setPredictedClass] = useState("ALL");
  const [measurementId, setMeasurementId] = useState("");
  const [predicting, setPredicting] = useState(false);

  const measurements = useList<Measurement>(apiUrl("/quality/measurements/", { page_size: 200, ordering: "-measured_at" }));
  const listUrl = useMemo(
    () => apiUrl("/quality-predictions/", { page_size: 100, predicted_class: predictedClass, ordering: "-predicted_at" }),
    [predictedClass],
  );
  const { results, loading, error: listError, refetch } = useList<any>(listUrl);

  function update(key: string, value: string) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function handleScore(event: FormEvent) {
    event.preventDefault();
    setScoring(true);
    setError(null);
    try {
      const { data } = await api.post("/quality-predictions/score/", { features: featuresPayload(values) });
      setResult(data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setScoring(false);
    }
  }

  async function handlePredictMeasurement() {
    if (!measurementId) return;
    setPredicting(true);
    setError(null);
    try {
      const { data } = await api.post("/quality-predictions/predict/", {
        measurement_id: Number(measurementId),
      });
      setResult(data.result ?? data);
      refetch();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setPredicting(false);
    }
  }

  return (
    <>
      <PageHead
        title="Quality AI"
        subtitle="Score water quality features with the active potability classifier and review prediction history."
      />

      {error ? <Alert tone="error">{error}</Alert> : null}

      <div className="grid-2">
        <Card>
          <CardHead
            title="Score a sample"
            subtitle="Enter the parameters used by the potability model."
            actions={<Badge tone="info">Random Forest / active model</Badge>}
          />
          <div className="card-body">
            <form onSubmit={handleScore}>
              <div className="form-grid cols-3">
                <FeatureFields values={values} onChange={update} />
              </div>
              <div className="row between mt">
                <span className="small faint">Blank values are imputed from training medians.</span>
                <Button variant="primary" type="submit" disabled={scoring}>
                  <Sparkles size={16} /> {scoring ? "Scoring…" : "Run prediction"}
                </Button>
              </div>
            </form>

            <div className="divider" />
            <div className="row wrap">
              <div className="grow">
                <Field label="Or predict for a recorded measurement">
                  <Select value={measurementId} onChange={(event) => setMeasurementId(event.target.value)}>
                    <option value="">Select a measurement…</option>
                    {measurements.results.map((measurement) => (
                      <option key={measurement.id} value={measurement.id}>
                        {measurement.sample_code} — {measurement.source_name}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <Button onClick={handlePredictMeasurement} disabled={!measurementId || predicting}>
                {predicting ? "Predicting…" : "Predict & save"}
              </Button>
            </div>
          </div>
        </Card>

        <Card>
          <CardHead title="Prediction result" subtitle="Interpretable output of the active model." />
          <div className="card-body">
            {!result ? (
              <EmptyState title="No prediction yet" hint="Run a score to see the classification and explanation." />
            ) : (
              <>
                <div className="row between wrap">
                  <div>
                    <div className="small faint">Classification</div>
                    <div style={{ fontSize: "1.5rem", fontWeight: 700, marginTop: 4 }}>
                      {result.predicted_label || titleCase(result.predicted_class)}
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div className="small faint">Confidence</div>
                    <div className="accent" style={{ fontSize: "1.5rem", fontWeight: 700 }}>
                      {fmtPct(Number(result.confidence) * 100)}
                    </div>
                  </div>
                </div>
                <div className="mt">
                  <Badge
                    tone={result.predicted_class === "POTABLE" ? "success" : "danger"}
                  >
                    {result.predicted_label || titleCase(result.predicted_class)}
                  </Badge>
                  {result.model_version ? (
                    <span className="tiny faint" style={{ marginLeft: 8 }}>
                      Model {result.model_version}
                    </span>
                  ) : null}
                </div>

                {result.probabilities ? (
                  <div className="mt">
                    <div className="card-sub" style={{ marginBottom: 8 }}>Class probabilities</div>
                    {Object.entries(result.probabilities).map(([label, value]: any) => (
                      <div key={label} style={{ marginBottom: 8 }}>
                        <div className="row between small">
                          <span>{titleCase(label)}</span>
                          <span className="mono">{fmtPct(Number(value) * 100)}</span>
                        </div>
                        <Progress value={Number(value) * 100} />
                      </div>
                    ))}
                  </div>
                ) : null}

                {Array.isArray(result.contributing_features) && result.contributing_features.length ? (
                  <div className="mt">
                    <div className="card-sub" style={{ marginBottom: 8 }}>Top contributing features</div>
                    {result.contributing_features.map((item: any) => (
                      <div key={item.feature} className="row between" style={{ padding: "4px 0", fontSize: "0.8rem" }}>
                        <span>{titleCase(item.feature)}</span>
                        <span className="mono faint">
                          {fmtNumber(item.value, 2)} · z {fmtNumber(item.z_score, 2)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : null}

                {Array.isArray(result.imputed_features) && result.imputed_features.length ? (
                  <div className="small faint mt">
                    Imputed: {result.imputed_features.map((item: string) => titleCase(item)).join(", ")}
                  </div>
                ) : null}
              </>
            )}
          </div>
        </Card>
      </div>

      <Notice>
        <span>{DISCLAIMER}</span>
      </Notice>

      <Card className="mt-lg">
        <CardHead
          title="Prediction history"
          subtitle="Stored classifications with confidence and model version."
          actions={
            <Select value={predictedClass} onChange={(event) => setPredictedClass(event.target.value)}>
              <option value="ALL">All classes</option>
              <option value="POTABLE">Potable</option>
              <option value="NOT_POTABLE">Not potable</option>
            </Select>
          }
        />
        {loading ? (
          <LoadingBlock />
        ) : listError ? (
          <div className="card-body">
            <Alert tone="error">{listError}</Alert>
          </div>
        ) : results.length === 0 ? (
          <EmptyState title="No predictions stored" hint="Score a sample or predict for a measurement." />
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Sample</th>
                  <th>Source</th>
                  <th>Result</th>
                  <th className="right">Confidence</th>
                  <th>Model</th>
                  <th>Predicted at</th>
                </tr>
              </thead>
              <tbody>
                {results.map((prediction) => (
                  <tr key={prediction.id}>
                    <td className="strong mono">{prediction.sample_code}</td>
                    <td>{prediction.source_name}</td>
                    <td>
                      <Badge tone={prediction.predicted_class === "POTABLE" ? "success" : "danger"}>
                        {prediction.predicted_label || titleCase(prediction.predicted_class)}
                      </Badge>
                    </td>
                    <td className="right mono">{fmtPct(Number(prediction.confidence) * 100)}</td>
                    <td className="small">{prediction.model_name || "—"} <span className="faint">{prediction.model_version}</span></td>
                    <td className="nowrap">{fmtDateTime(prediction.predicted_at)}</td>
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
