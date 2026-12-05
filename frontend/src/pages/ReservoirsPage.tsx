import { useMemo, useState, type FormEvent } from "react";
import { Droplets, Pencil, Plus, Trash2 } from "lucide-react";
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
  Progress,
  SearchInput,
  Select,
  Textarea,
} from "../components/ui";
import { api, apiUrl, getErrorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { ADMIN_ROLES, OPERATIONS_ROLES } from "../lib/constants";
import { useApi, useList } from "../lib/hooks";
import { fmtDateTime, fmtNumber, titleCase, toLocalInput } from "../lib/format";
import type { Reservoir, WaterSource } from "../lib/types";

const RESERVOIR_STATUSES = [
  { value: "OPERATIONAL", label: "Operational" },
  { value: "LOW", label: "Low level" },
  { value: "CRITICAL", label: "Critical level" },
  { value: "MAINTENANCE", label: "Maintenance" },
  { value: "OFFLINE", label: "Offline" },
];

function reservoirTone(status: string): "success" | "warning" | "danger" | "neutral" {
  if (status === "OPERATIONAL") return "success";
  if (status === "LOW" || status === "MAINTENANCE") return "warning";
  if (status === "CRITICAL" || status === "OFFLINE") return "danger";
  return "neutral";
}

const EMPTY_RESERVOIR = {
  name: "",
  code: "",
  source: "",
  capacity_m3: "",
  dead_storage_m3: "0",
  max_level_m: "",
  current_level_m: "",
  low_level_threshold_pct: "20",
  status: "OPERATIONAL",
  latitude: "",
  longitude: "",
};

const EMPTY_READING = {
  recorded_at: toLocalInput(),
  level_m: "",
  storage_m3: "",
  inflow_m3: "",
  outflow_m3: "",
  data_origin: "SIMULATED_SENSOR",
  is_simulated: true,
  notes: "",
};

export function ReservoirsPage() {
  const { hasRole } = useAuth();
  const canEdit = hasRole(OPERATIONS_ROLES);
  const canDelete = hasRole(ADMIN_ROLES);

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const sources = useList<WaterSource>(apiUrl("/sources/", { page_size: 200, ordering: "name" }));
  const url = useMemo(
    () => apiUrl("/reservoirs/", { page_size: 100, search, status, ordering: "name" }),
    [search, status],
  );
  const { results, loading, error, refetch } = useList<Reservoir>(url);

  const [selected, setSelected] = useState<Reservoir | null>(null);
  const levels = useApi<any[]>(
    selected ? `/reservoirs/${selected.id}/levels/` : null,
    [selected?.id ?? 0],
  );

  const [reservoirModal, setReservoirModal] = useState(false);
  const [editing, setEditing] = useState<Reservoir | null>(null);
  const [form, setForm] = useState(EMPTY_RESERVOIR);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [readingForm, setReadingForm] = useState(EMPTY_READING);
  const [readingSaving, setReadingSaving] = useState(false);
  const [readingError, setReadingError] = useState<string | null>(null);

  function openReservoir(reservoir?: Reservoir) {
    setEditing(reservoir ?? null);
    setForm(
      reservoir
        ? {
            name: reservoir.name,
            code: reservoir.code,
            source: String(reservoir.source),
            capacity_m3: reservoir.capacity_m3,
            dead_storage_m3: reservoir.dead_storage_m3,
            max_level_m: reservoir.max_level_m ?? "",
            current_level_m: reservoir.current_level_m ?? "",
            low_level_threshold_pct: reservoir.low_level_threshold_pct,
            status: reservoir.status,
            latitude: (reservoir as any).latitude ?? "",
            longitude: (reservoir as any).longitude ?? "",
          }
        : EMPTY_RESERVOIR,
    );
    setFormError(null);
    setReservoirModal(true);
  }

  async function saveReservoir(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFormError(null);
    const payload = {
      ...form,
      source: form.source ? Number(form.source) : null,
      capacity_m3: form.capacity_m3,
      dead_storage_m3: form.dead_storage_m3 || "0",
      max_level_m: form.max_level_m || null,
      current_level_m: form.current_level_m || null,
      latitude: form.latitude || null,
      longitude: form.longitude || null,
    };
    try {
      if (editing) {
        await api.patch(`/reservoirs/${editing.id}/`, payload);
      } else {
        await api.post("/reservoirs/", payload);
      }
      setReservoirModal(false);
      refetch();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function deleteReservoir(reservoir: Reservoir) {
    if (!window.confirm(`Delete reservoir ${reservoir.name}? Level history will be removed.`)) return;
    try {
      await api.delete(`/reservoirs/${reservoir.id}/`);
      refetch();
      if (selected?.id === reservoir.id) setSelected(null);
    } catch (err) {
      setActionError(getErrorMessage(err));
    }
  }

  async function addReading(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setReadingSaving(true);
    setReadingError(null);
    try {
      await api.post("/reservoirs/levels/", {
        reservoir: selected.id,
        recorded_at: new Date(readingForm.recorded_at).toISOString(),
        level_m: readingForm.level_m,
        storage_m3: readingForm.storage_m3,
        inflow_m3: readingForm.inflow_m3 || null,
        outflow_m3: readingForm.outflow_m3 || null,
        data_origin: readingForm.data_origin,
        is_simulated: readingForm.data_origin === "SIMULATED_SENSOR",
        notes: readingForm.notes,
      });
      setReadingForm(EMPTY_READING);
      setNotice("Level reading recorded.");
      refetch();
      levels.refetch();
    } catch (err) {
      setReadingError(getErrorMessage(err));
    } finally {
      setReadingSaving(false);
    }
  }

  const levelPoints = (levels.data ?? [])
    .map((row: any) => ({
      ...row,
      label: new Date(row.recorded_at).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      storage: Number(row.storage_m3),
      level: Number(row.level_m),
    }))
    .reverse();

  return (
    <>
      <PageHead
        title="Reservoirs"
        subtitle="Storage capacity, live levels and low-level alerts. Simulated telemetry is labelled."
        actions={
          canEdit ? (
            <Button variant="primary" onClick={() => openReservoir()}>
              <Plus size={16} /> New reservoir
            </Button>
          ) : null
        }
      />

      {notice ? <Alert tone="success">{notice}</Alert> : null}
      {actionError ? <Alert tone="error">{actionError}</Alert> : null}

      <div className="card-head" style={{ padding: "0 0 14px", border: "none", background: "none" }}>
        <div className="toolbar">
          <SearchInput value={search} onChange={setSearch} placeholder="Search reservoir…" />
          <Select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="ALL">All statuses</option>
            {RESERVOIR_STATUSES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </Select>
        </div>
        <span className="small faint">{results.length} reservoirs</span>
      </div>

      {loading ? (
        <LoadingBlock />
      ) : error ? (
        <Alert tone="error">{error}</Alert>
      ) : results.length === 0 ? (
        <Card>
          <EmptyState title="No reservoirs found" />
        </Card>
      ) : (
        <div className="grid-2">
          {results.map((reservoir) => {
            const utilization = reservoir.utilization_pct ?? 0;
            const latest = reservoir.latest_record;
            return (
              <Card key={reservoir.id}>
                <div className="card-body">
                  <div className="row between">
                    <div>
                      <div className="row" style={{ gap: 8 }}>
                        <Droplets size={18} className="accent" />
                        <span className="strong" style={{ fontSize: "1.05rem" }}>{reservoir.name}</span>
                      </div>
                      <div className="tiny faint mono">{reservoir.code} · {reservoir.source_name}</div>
                    </div>
                    <Badge tone={reservoirTone(reservoir.status)}>{reservoir.status_display}</Badge>
                  </div>

                  <div className="mt">
                    <div className="row between small">
                      <span className="faint">Utilization</span>
                      <span className="mono">{fmtNumber(utilization, 1)}%</span>
                    </div>
                    <Progress value={utilization} />
                  </div>

                  <div className="grid-3 mt">
                    <div className="kv">
                      <span className="k">Capacity</span>
                      <span className="v mono">{fmtNumber(reservoir.capacity_m3, 0)} m³</span>
                    </div>
                    <div className="kv">
                      <span className="k">Storage</span>
                      <span className="v mono">{latest ? `${fmtNumber(latest.storage_m3, 0)} m³` : "—"}</span>
                    </div>
                    <div className="kv">
                      <span className="k">Level</span>
                      <span className="v mono">{latest ? `${fmtNumber(latest.level_m, 2)} m` : "—"}</span>
                    </div>
                  </div>

                  {latest ? (
                    <div className="small faint mt row wrap" style={{ gap: 8 }}>
                      <span>{fmtDateTime(latest.recorded_at)}</span>
                      {latest.is_simulated ? <Badge tone="info">Simulated</Badge> : <Badge tone="neutral">Observed</Badge>}
                    </div>
                  ) : null}

                  <div className="actions mt" style={{ justifyContent: "flex-end" }}>
                    <Button size="sm" onClick={() => setSelected(reservoir)}>
                      View levels
                    </Button>
                    {canEdit ? (
                      <Button size="sm" variant="ghost" onClick={() => openReservoir(reservoir)}>
                        <Pencil size={14} />
                      </Button>
                    ) : null}
                    {canDelete ? (
                      <Button size="sm" variant="danger" onClick={() => deleteReservoir(reservoir)}>
                        <Trash2 size={14} />
                      </Button>
                    ) : null}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected ? `${selected.name} — level history` : "Reservoir"}
        wide
      >
        {selected ? (
          <>
            <div className="grid-3">
              <div className="kv">
                <span className="k">Capacity</span>
                <span className="v mono">{fmtNumber(selected.capacity_m3, 0)} m³</span>
              </div>
              <div className="kv">
                <span className="k">Low threshold</span>
                <span className="v mono">{fmtNumber(selected.low_level_threshold_pct, 1)}%</span>
              </div>
              <div className="kv">
                <span className="k">Status</span>
                <span className="v">{selected.status_display}</span>
              </div>
            </div>

            {levels.loading ? (
              <LoadingBlock />
            ) : (levels.data ?? []).length === 0 ? (
              <EmptyState title="No level readings" hint="Add a reading below to start tracking." />
            ) : (
              <div className="mt-lg">
                <TrendLine
                  data={levelPoints}
                  xKey="label"
                  area
                  series={[{ key: "storage", name: "Storage (m³)", color: "#35b7f0" }]}
                  yFormatter={(value) => Number(value).toLocaleString()}
                  height={260}
                />
              </div>
            )}

            <Card className="mt-lg">
              <CardHead title="Recent readings" />
              <div className="table-wrap" style={{ maxHeight: 240, overflow: "auto" }}>
                <table className="data">
                  <thead>
                    <tr>
                      <th>Recorded</th>
                      <th className="right">Level</th>
                      <th className="right">Storage</th>
                      <th>Origin</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(levels.data ?? []).slice(0, 30).map((row: any) => (
                      <tr key={row.id}>
                        <td className="nowrap small">{fmtDateTime(row.recorded_at)}</td>
                        <td className="right mono">{fmtNumber(row.level_m, 2)} m</td>
                        <td className="right mono">{fmtNumber(row.storage_m3, 0)} m³</td>
                        <td>
                          {row.is_simulated ? <Badge tone="info">Simulated</Badge> : <Badge tone="neutral">Observed</Badge>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            {canEdit ? (
              <Card className="mt-lg">
                <CardHead title="Add level reading" subtitle="New readings update the reservoir's current level and may raise low-level alerts." />
                <div className="card-body">
                  <form onSubmit={addReading}>
                    {readingError ? <Alert tone="error">{readingError}</Alert> : null}
                    <div className="form-grid cols-3">
                      <Field label="Recorded at">
                        <Input
                          type="datetime-local"
                          value={readingForm.recorded_at}
                          onChange={(e) => setReadingForm({ ...readingForm, recorded_at: e.target.value })}
                          required
                        />
                      </Field>
                      <Field label="Level (m)">
                        <Input
                          type="number"
                          step="any"
                          min="0"
                          value={readingForm.level_m}
                          onChange={(e) => setReadingForm({ ...readingForm, level_m: e.target.value })}
                          required
                        />
                      </Field>
                      <Field label="Storage (m³)">
                        <Input
                          type="number"
                          step="any"
                          min="0"
                          value={readingForm.storage_m3}
                          onChange={(e) => setReadingForm({ ...readingForm, storage_m3: e.target.value })}
                          required
                        />
                      </Field>
                      <Field label="Inflow (m³)">
                        <Input
                          type="number"
                          step="any"
                          min="0"
                          value={readingForm.inflow_m3}
                          onChange={(e) => setReadingForm({ ...readingForm, inflow_m3: e.target.value })}
                        />
                      </Field>
                      <Field label="Outflow (m³)">
                        <Input
                          type="number"
                          step="any"
                          min="0"
                          value={readingForm.outflow_m3}
                          onChange={(e) => setReadingForm({ ...readingForm, outflow_m3: e.target.value })}
                        />
                      </Field>
                      <Field label="Data origin">
                        <Select
                          value={readingForm.data_origin}
                          onChange={(e) => setReadingForm({ ...readingForm, data_origin: e.target.value })}
                        >
                          <option value="SIMULATED_SENSOR">Simulated sensor</option>
                          <option value="USER_ENTERED">User entered</option>
                          <option value="LABORATORY">Laboratory</option>
                        </Select>
                      </Field>
                      <Field label="Notes" full>
                        <Textarea
                          value={readingForm.notes}
                          onChange={(e) => setReadingForm({ ...readingForm, notes: e.target.value })}
                        />
                      </Field>
                    </div>
                    <div className="row between mt">
                      <span className="small faint">Simulated telemetry must remain labelled as simulated.</span>
                      <Button variant="primary" type="submit" disabled={readingSaving}>
                        {readingSaving ? "Saving…" : "Add reading"}
                      </Button>
                    </div>
                  </form>
                </div>
              </Card>
            ) : null}
          </>
        ) : null}
      </Modal>

      <Modal
        open={reservoirModal}
        onClose={() => setReservoirModal(false)}
        title={editing ? `Edit ${editing.name}` : "New reservoir"}
        wide
        footer={
          <>
            <Button variant="ghost" type="button" onClick={() => setReservoirModal(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="reservoir-form" disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </Button>
          </>
        }
      >
        <form id="reservoir-form" onSubmit={saveReservoir}>
          {formError ? <Alert tone="error">{formError}</Alert> : null}
          <div className="form-grid cols-3 mt">
            <Field label="Name">
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </Field>
            <Field label="Code">
              <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
            </Field>
            <Field label="Source">
              <Select value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })}>
                <option value="">No linked source</option>
                {sources.results.map((source) => (
                  <option key={source.id} value={source.id}>
                    {source.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Capacity (m³)">
              <Input
                type="number"
                step="any"
                min="0"
                value={form.capacity_m3}
                onChange={(e) => setForm({ ...form, capacity_m3: e.target.value })}
                required
              />
            </Field>
            <Field label="Dead storage (m³)">
              <Input
                type="number"
                step="any"
                min="0"
                value={form.dead_storage_m3}
                onChange={(e) => setForm({ ...form, dead_storage_m3: e.target.value })}
              />
            </Field>
            <Field label="Max level (m)">
              <Input
                type="number"
                step="any"
                value={form.max_level_m}
                onChange={(e) => setForm({ ...form, max_level_m: e.target.value })}
              />
            </Field>
            <Field label="Current level (m)">
              <Input
                type="number"
                step="any"
                value={form.current_level_m}
                onChange={(e) => setForm({ ...form, current_level_m: e.target.value })}
              />
            </Field>
            <Field label="Low-level threshold (%)">
              <Input
                type="number"
                step="any"
                min="0"
                max="100"
                value={form.low_level_threshold_pct}
                onChange={(e) => setForm({ ...form, low_level_threshold_pct: e.target.value })}
              />
            </Field>
            <Field label="Status">
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                {RESERVOIR_STATUSES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Latitude">
              <Input
                type="number"
                step="any"
                value={form.latitude}
                onChange={(e) => setForm({ ...form, latitude: e.target.value })}
              />
            </Field>
            <Field label="Longitude">
              <Input
                type="number"
                step="any"
                value={form.longitude}
                onChange={(e) => setForm({ ...form, longitude: e.target.value })}
              />
            </Field>
          </div>
        </form>
      </Modal>
    </>
  );
}
