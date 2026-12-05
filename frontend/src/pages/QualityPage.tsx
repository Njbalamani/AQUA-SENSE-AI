import { useMemo, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { BadgeCheck, Pencil, Plus, Trash2 } from "lucide-react";
import { TrendLine } from "../components/Charts";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHead,
  EmptyState,
  Field,
  Input,
  LoadingBlock,
  Modal,
  PageHead,
  SearchInput,
  Select,
  Tabs,
  Textarea,
} from "../components/ui";
import { api, apiUrl, getErrorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import {
  ADMIN_ROLES,
  INSPECTOR_ROLES,
  ORIGINS,
  QUALITY_PARAMETERS,
} from "../lib/constants";
import { useApi, useList } from "../lib/hooks";
import { fmtDateTime, fmtNumber, toLocalInput, titleCase } from "../lib/format";
import type { QualityMeasurement, WaterSample, WaterSource } from "../lib/types";

const NUMERIC_FIELDS = [
  "ph",
  "turbidity_ntu",
  "dissolved_oxygen_mgl",
  "conductivity_us_cm",
  "temperature_c",
  "tds_mgl",
  "nitrate_mgl",
  "phosphate_mgl",
  "chloride_mgl",
  "hardness_mgl",
  "sulfate_mgl",
  "chloramines_mgl",
  "organic_carbon_mgl",
  "trihalomethanes_ugl",
] as const;

type NumericField = (typeof NUMERIC_FIELDS)[number];

const EMPTY: { sample: string; measured_at: string; origin: string; notes: string } & Record<NumericField, string> =
  {
    sample: "",
    ph: "",
    turbidity_ntu: "",
    dissolved_oxygen_mgl: "",
    conductivity_us_cm: "",
    temperature_c: "",
    tds_mgl: "",
    nitrate_mgl: "",
    phosphate_mgl: "",
    chloride_mgl: "",
    hardness_mgl: "",
    sulfate_mgl: "",
    chloramines_mgl: "",
    organic_carbon_mgl: "",
    trihalomethanes_ugl: "",
    measured_at: toLocalInput(),
    origin: "LABORATORY",
    notes: "",
  };

type FormState = typeof EMPTY;

type Tab = "measurements" | "trends" | "thresholds";

export function QualityPage() {
  const { hasRole } = useAuth();
  const canEdit = hasRole(INSPECTOR_ROLES);
  const canDelete = hasRole(ADMIN_ROLES);
  const canVerify = hasRole(INSPECTOR_ROLES);

  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>("measurements");

  const [search, setSearch] = useState("");
  const [sourceId, setSourceId] = useState("");
  const [sampleFilter, setSampleFilter] = useState(searchParams.get("sample") ?? "");
  const [origin, setOrigin] = useState("ALL");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<QualityMeasurement | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const sources = useList<WaterSource>(apiUrl("/sources/", { page_size: 200, ordering: "name" }));
  const samples = useList<WaterSample>(apiUrl("/samples/", { page_size: 300, ordering: "-collected_at" }));

  const url = useMemo(
    () =>
      apiUrl("/quality/measurements/", {
        page_size: 150,
        search,
        source: sourceId,
        sample: sampleFilter,
        origin,
        ordering: "-measured_at",
      }),
    [search, sourceId, sampleFilter, origin],
  );
  const { results, loading, error, refetch } = useList<QualityMeasurement>(url);

  function openCreate() {
    setEditing(null);
    setForm({ ...EMPTY, sample: samples.results[0] ? String(samples.results[0].id) : "" });
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(measurement: QualityMeasurement) {
    setEditing(measurement);
    const next: FormState = { ...EMPTY, sample: String(measurement.sample) };
    for (const field of NUMERIC_FIELDS) {
      const value = measurement[field];
      next[field] = value === null || value === undefined ? "" : String(value);
    }
    next.measured_at = toLocalInput(measurement.measured_at);
    next.origin = measurement.origin;
    next.notes = measurement.notes;
    setForm(next);
    setFormError(null);
    setModalOpen(true);
  }

  function update(key: keyof FormState, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFormError(null);
    const payload: Record<string, unknown> = {
      sample: Number(form.sample),
      measured_at: new Date(form.measured_at).toISOString(),
      origin: form.origin,
      notes: form.notes,
    };
    for (const field of NUMERIC_FIELDS) {
      payload[field] = form[field] === "" ? null : Number(form[field]);
    }
    try {
      if (editing) {
        await api.patch(`/quality/measurements/${editing.id}/`, payload);
      } else {
        await api.post("/quality/measurements/", payload);
      }
      setModalOpen(false);
      refetch();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleVerify(measurement: QualityMeasurement) {
    const notes = window.prompt("Verification notes (optional):", measurement.verification_notes || "");
    if (notes === null) return;
    try {
      await api.post(`/quality/measurements/${measurement.id}/verify/`, { verification_notes: notes });
      refetch();
    } catch (err) {
      setActionError(getErrorMessage(err));
    }
  }

  async function handleDelete(measurement: QualityMeasurement) {
    if (!window.confirm(`Delete measurement for ${measurement.sample_code}?`)) return;
    try {
      await api.delete(`/quality/measurements/${measurement.id}/`);
      refetch();
    } catch (err) {
      setActionError(getErrorMessage(err));
    }
  }

  return (
    <>
      <PageHead
        title="Quality monitoring"
        subtitle="Laboratory and field measurements, parameter trends and reference thresholds."
        actions={
          <>
            <Tabs<Tab>
              value={tab}
              onChange={setTab}
              tabs={[
                { value: "measurements", label: "Measurements" },
                { value: "trends", label: "Trends" },
                { value: "thresholds", label: "Thresholds" },
              ]}
            />
            {canEdit ? (
              <Button variant="primary" onClick={openCreate}>
                <Plus size={16} /> New measurement
              </Button>
            ) : null}
          </>
        }
      />

      {actionError ? <Alert tone="error">{actionError}</Alert> : null}

      {tab === "measurements" ? (
        <Card>
          <div className="card-head">
            <div className="toolbar">
              <SearchInput value={search} onChange={setSearch} placeholder="Search sample, source…" />
              <Select value={sourceId} onChange={(event) => setSourceId(event.target.value)}>
                <option value="ALL">All sources</option>
                {sources.results.map((source) => (
                  <option key={source.id} value={source.id}>
                    {source.name}
                  </option>
                ))}
              </Select>
              <Select value={origin} onChange={(event) => setOrigin(event.target.value)}>
                <option value="ALL">All origins</option>
                {ORIGINS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
              {sampleFilter ? (
                <Button size="sm" variant="ghost" onClick={() => setSampleFilter("")}>
                  Clear sample filter
                </Button>
              ) : null}
            </div>
            <span className="small faint">{results.length} measurements</span>
          </div>

          {loading ? (
            <LoadingBlock />
          ) : error ? (
            <div className="card-body">
              <Alert tone="error">{error}</Alert>
            </div>
          ) : results.length === 0 ? (
            <EmptyState title="No measurements found" />
          ) : (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Sample / source</th>
                    <th>Measured</th>
                    <th className="right">pH</th>
                    <th className="right">Turbidity</th>
                    <th className="right">DO</th>
                    <th className="right">Cond.</th>
                    <th className="right">TDS</th>
                    <th className="right">Nitrate</th>
                    <th>Verified</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {results.map((measurement) => (
                    <tr key={measurement.id}>
                      <td>
                        <div className="strong mono">{measurement.sample_code}</div>
                        <div className="tiny faint">{measurement.source_name}</div>
                      </td>
                      <td className="nowrap">{fmtDateTime(measurement.measured_at)}</td>
                      <td className="right mono">{fmtNumber(measurement.ph, 2)}</td>
                      <td className="right mono">{fmtNumber(measurement.turbidity_ntu, 2)}</td>
                      <td className="right mono">{fmtNumber(measurement.dissolved_oxygen_mgl, 2)}</td>
                      <td className="right mono">{fmtNumber(measurement.conductivity_us_cm)}</td>
                      <td className="right mono">{fmtNumber(measurement.tds_mgl)}</td>
                      <td className="right mono">{fmtNumber(measurement.nitrate_mgl, 2)}</td>
                      <td>
                        {measurement.lab_verified ? (
                          <Badge tone="success">Verified</Badge>
                        ) : (
                          <Badge tone="neutral">Pending</Badge>
                        )}
                      </td>
                      <td>
                        <div className="actions" style={{ justifyContent: "flex-end" }}>
                          {canVerify && !measurement.lab_verified ? (
                            <Button size="sm" variant="ghost" onClick={() => handleVerify(measurement)} title="Verify">
                              <BadgeCheck size={14} />
                            </Button>
                          ) : null}
                          {canEdit ? (
                            <Button size="sm" variant="ghost" onClick={() => openEdit(measurement)}>
                              <Pencil size={14} />
                            </Button>
                          ) : null}
                          {canDelete ? (
                            <Button size="sm" variant="danger" onClick={() => handleDelete(measurement)}>
                              <Trash2 size={14} />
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
      ) : null}

      {tab === "trends" ? <QualityTrends sources={sources.results} /> : null}
      {tab === "thresholds" ? <QualityThresholds /> : null}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit measurement ${editing.sample_code}` : "Record quality measurement"}
        wide
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)} type="button">
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="measurement-form" disabled={saving}>
              {saving ? "Saving…" : editing ? "Save changes" : "Save measurement"}
            </Button>
          </>
        }
      >
        <form id="measurement-form" onSubmit={handleSubmit}>
          {formError ? <Alert tone="error">{formError}</Alert> : null}
          <div className="form-grid cols-3 mt">
            <Field label="Sample">
              <Select value={form.sample} onChange={(e) => update("sample", e.target.value)} required>
                <option value="">Select a sample…</option>
                {samples.results.map((sample) => (
                  <option key={sample.id} value={sample.id}>
                    {sample.sample_code} — {sample.source_name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Measured at">
              <Input
                type="datetime-local"
                value={form.measured_at}
                onChange={(e) => update("measured_at", e.target.value)}
                required
              />
            </Field>
            <Field label="Origin">
              <Select value={form.origin} onChange={(e) => update("origin", e.target.value)}>
                {ORIGINS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>
            {NUMERIC_FIELDS.map((field) => (
              <Field key={field} label={parameterLabel(field)}>
                <Input
                  type="number"
                  step="any"
                  value={form[field]}
                  onChange={(e) => update(field, e.target.value)}
                  placeholder="—"
                />
              </Field>
            ))}
            <Field label="Notes" full>
              <Textarea value={form.notes} onChange={(e) => update("notes", e.target.value)} />
            </Field>
          </div>
        </form>
      </Modal>
    </>
  );
}

function parameterLabel(field: string): string {
  return QUALITY_PARAMETERS.find((item) => item.value === field)?.label ?? field;
}

function QualityTrends({ sources }: { sources: WaterSource[] }) {
  const [parameter, setParameter] = useState("ph");
  const [days, setDays] = useState("90");
  const [sourceId, setSourceId] = useState("");
  const url = apiUrl("/quality/trends/", { parameter, days, source: sourceId });
  const { data, loading, error } = useApi<any>(url, [parameter, days, sourceId]);

  const points = (data?.points ?? []).map((point: any) => ({
    ...point,
    label: new Date(point.measured_at).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
    value: Number(point.value),
  }));

  return (
    <Card>
      <CardHead
        title="Parameter trends"
        subtitle={data?.detail || "Average, minimum and maximum for the selected window."}
        actions={
          <div className="toolbar">
            <Select value={parameter} onChange={(event) => setParameter(event.target.value)}>
              {QUALITY_PARAMETERS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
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
        ) : (
          <>
            <div className="grid-3" style={{ marginBottom: 18 }}>
              <div className="kv">
                <span className="k">Average</span>
                <span className="v mono">{fmtNumber(data?.summary?.average, 3)}</span>
              </div>
              <div className="kv">
                <span className="k">Minimum</span>
                <span className="v mono">{fmtNumber(data?.summary?.minimum, 3)}</span>
              </div>
              <div className="kv">
                <span className="k">Maximum</span>
                <span className="v mono">{fmtNumber(data?.summary?.maximum, 3)}</span>
              </div>
            </div>
            <TrendLine
              data={points}
              xKey="label"
              series={[{ key: "value", name: data?.label || parameter, color: "#37e0c4" }]}
              height={320}
            />
          </>
        )}
      </div>
    </Card>
  );
}

function QualityThresholds() {
  const { results, loading, error } = useList<any>(apiUrl("/quality/thresholds/", { page_size: 200 }));
  return (
    <Card>
      <CardHead
        title="Reference thresholds"
        subtitle="For display only — not used as training labels or regulatory limits."
      />
      {loading ? (
        <LoadingBlock />
      ) : error ? (
        <div className="card-body">
          <Alert tone="error">{error}</Alert>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Parameter</th>
                <th>Unit</th>
                <th className="right">Min</th>
                <th className="right">Max</th>
                <th>Reference</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {results.map((threshold) => (
                <tr key={threshold.id}>
                  <td className="strong">{threshold.parameter}</td>
                  <td>{threshold.unit || "—"}</td>
                  <td className="right mono">{fmtNumber(threshold.min_value, 2)}</td>
                  <td className="right mono">{fmtNumber(threshold.max_value, 2)}</td>
                  <td>{threshold.reference || "—"}</td>
                  <td className="small">{threshold.notes || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
