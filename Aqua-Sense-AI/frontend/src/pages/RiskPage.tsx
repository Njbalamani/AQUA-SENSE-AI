import { useMemo, useState, type FormEvent } from "react";
import { ShieldAlert } from "lucide-react";
import { TrendLine } from "../components/Charts";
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
import { DISCLAIMER, RISK_LEVELS, riskTone } from "../lib/constants";
import { useApi, useList } from "../lib/hooks";
import { fmtDateTime, fmtNumber, fmtPct, titleCase } from "../lib/format";
import type { WaterSource } from "../lib/types";

export function RiskPage() {
  const [values, setValues] = useState<Record<string, string>>(emptyFeatureValues);
  const [scoreSourceId, setScoreSourceId] = useState("");
  const [result, setResult] = useState<any>(null);
  const [scoring, setScoring] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [levelFilter, setLevelFilter] = useState("ALL");
  const [sourceFilter, setSourceFilter] = useState("ALL");

  const sources = useList<WaterSource>(apiUrl("/sources/", { page_size: 200, ordering: "name" }));
  const listUrl = useMemo(
    () =>
      apiUrl("/risk/", {
        page_size: 100,
        risk_level: levelFilter,
        source: sourceFilter,
        ordering: "-predicted_at",
      }),
    [levelFilter, sourceFilter],
  );
  const { results, loading, error: listError } = useList<any>(listUrl);

  function update(key: string, value: string) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function handleScore(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!scoreSourceId) {
      setError("Select a water source before assessing risk.");
      return;
    }
    setScoring(true);
    try {
      const { data } = await api.post("/risk/score/", {
        source_id: Number(scoreSourceId),
        features: featuresPayload(values),
      });
      setResult(data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setScoring(false);
    }
  }

  return (
    <>
      <PageHead
        title="Contamination risk"
        subtitle="Estimate the probability of elevated contamination risk and explore historical risk trends."
      />

      {error ? <Alert tone="error">{error}</Alert> : null}

      <div className="grid-2">
        <Card>
          <CardHead title="Score a risk scenario" subtitle="Runs the active contamination-risk classifier." />
          <div className="card-body">
            <form onSubmit={handleScore}>
              <div className="form-grid cols-3">
                <Field label="Water source" full>
                  <Select
                    value={scoreSourceId}
                    onChange={(event) => setScoreSourceId(event.target.value)}
                    required
                  >
                    <option value="">Select a source…</option>
                    {sources.results.map((source) => (
                      <option key={source.id} value={source.id}>
                        {source.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <FeatureFields values={values} onChange={update} />
              </div>
              <div className="row between mt">
                <span className="small faint">Blank values are imputed from training medians.</span>
                <Button variant="primary" type="submit" disabled={scoring}>
                  <ShieldAlert size={16} /> {scoring ? "Scoring…" : "Assess risk"}
                </Button>
              </div>
            </form>
          </div>
        </Card>

        <Card>
          <CardHead title="Risk assessment" subtitle="Decision support only." />
          <div className="card-body">
            {!result ? (
              <EmptyState title="No assessment yet" hint="Score a scenario to see the risk level and drivers." />
            ) : (
              <>
                <div className="row between wrap">
                  <div>
                    <div className="small faint">Risk level</div>
                    <div style={{ marginTop: 6 }}>
                      <Badge tone={riskTone(result.risk_level)}>{titleCase(result.risk_level)}</Badge>
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div className="small faint">Risk score</div>
                    <div className="accent" style={{ fontSize: "1.6rem", fontWeight: 700 }}>
                      {fmtPct(Number(result.risk_score) * 100)}
                    </div>
                  </div>
                </div>

                <div className="mt">
                  <div className="row between small">
                    <span>Elevated risk probability</span>
                    <span className="mono">{fmtPct(Number(result.risk_score) * 100)}</span>
                  </div>
                  <Progress value={Number(result.risk_score) * 100} />
                </div>

                {Array.isArray(result.contributing_factors) && result.contributing_factors.length ? (
                  <div className="mt">
                    <div className="card-sub" style={{ marginBottom: 8 }}>Contributing factors</div>
                    {result.contributing_factors.map((item: any) => (
                      <div key={item.factor} className="row between" style={{ padding: "4px 0", fontSize: "0.8rem" }}>
                        <span>{titleCase(item.factor)}</span>
                        <span className="mono faint">
                          {fmtNumber(item.value, 2)} · {titleCase(item.direction)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : null}

                {result.model_version ? (
                  <div className="tiny faint mt">Model {result.model_version}</div>
                ) : null}
              </>
            )}
          </div>
        </Card>
      </div>

      <Notice tone="warning">
        <span>{DISCLAIMER} {result?.limitations || ""}</span>
      </Notice>

      <RiskTrend sources={sources.results} />

      <Card className="mt-lg">
        <CardHead
          title="Risk predictions"
          subtitle="Stored assessments across sources."
          actions={
            <div className="toolbar">
              <Select value={sourceFilter} onChange={(event) => setSourceFilter(event.target.value)}>
                <option value="ALL">All sources</option>
                {sources.results.map((source) => (
                  <option key={source.id} value={source.id}>
                    {source.name}
                  </option>
                ))}
              </Select>
              <Select value={levelFilter} onChange={(event) => setLevelFilter(event.target.value)}>
                <option value="ALL">All levels</option>
                {RISK_LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {titleCase(level)}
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
          <EmptyState title="No risk predictions" />
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Source</th>
                  <th>Risk level</th>
                  <th className="right">Risk score</th>
                  <th>Sample</th>
                  <th>Model</th>
                  <th>Predicted at</th>
                </tr>
              </thead>
              <tbody>
                {results.map((prediction) => (
                  <tr key={prediction.id}>
                    <td>
                      <div className="strong">{prediction.source_name}</div>
                      <div className="tiny faint mono">{prediction.source_code}</div>
                    </td>
                    <td>
                      <Badge tone={riskTone(prediction.risk_level)}>{titleCase(prediction.risk_level)}</Badge>
                    </td>
                    <td className="right mono">{fmtPct(Number(prediction.risk_score) * 100)}</td>
                    <td className="mono small">{prediction.sample_code || "—"}</td>
                    <td className="small">{prediction.model_name || "—"}</td>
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

function RiskTrend({ sources }: { sources: WaterSource[] }) {
  const [sourceId, setSourceId] = useState("");
  const [days, setDays] = useState("90");
  const { data, loading, error } = useApi<any>(
    apiUrl("/analytics/risk-trends/", { source: sourceId, days }),
    [sourceId, days],
  );

  const points = (data?.series ?? []).map((point: any) => ({
    ...point,
    label: new Date(point.date).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
  }));

  return (
    <Card className="mt-lg">
      <CardHead
        title="Risk trend"
        subtitle={
          data?.average_risk_score != null
            ? `Average risk score ${fmtPct(Number(data.average_risk_score) * 100)} over ${data.days ?? days} days.`
            : "Daily prediction counts by risk level."
        }
        actions={
          <div className="toolbar">
            <Select value={sourceId} onChange={(event) => setSourceId(event.target.value)}>
              <option value="ALL">All sources</option>
              {sources.map((source) => (
                <option key={source.id} value={source.id}>
                  {source.name}
                </option>
              ))}
            </Select>
            <Select value={days} onChange={(event) => setDays(event.target.value)}>
              <option value="30">30 days</option>
              <option value="90">90 days</option>
              <option value="180">180 days</option>
              <option value="365">1 year</option>
            </Select>
          </div>
        }
      />
      <div className="card-body">
        {loading ? (
          <LoadingBlock />
        ) : error ? (
          <Alert tone="error">{error}</Alert>
        ) : points.length === 0 ? (
          <EmptyState title="No risk trend data" />
        ) : (
          <TrendLine
            data={points}
            xKey="label"
            series={[
              { key: "LOW", name: "Low", color: "#4ade80" },
              { key: "MEDIUM", name: "Medium", color: "#ffb454" },
              { key: "HIGH", name: "High", color: "#ff6b6b" },
              { key: "CRITICAL", name: "Critical", color: "#ff4d6d" },
            ]}
            height={280}
          />
        )}
      </div>
    </Card>
  );
}
