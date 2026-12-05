import { useMemo, useState, type FormEvent } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  LoadingBlock,
  Modal,
  PageHead,
  SearchInput,
  Select,
  Textarea,
} from "../components/ui";
import { api, apiUrl, getErrorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { ADMIN_ROLES, ANALYST_ROLES, SOURCE_STATUSES, SOURCE_TYPES } from "../lib/constants";
import { useList } from "../lib/hooks";
import { fmtNumber, titleCase } from "../lib/format";
import type { WaterSource } from "../lib/types";

const EMPTY = {
  name: "",
  code: "",
  source_type: "RESERVOIR",
  status: "ACTIVE",
  region: "",
  address: "",
  latitude: "",
  longitude: "",
  capacity_m3: "",
  daily_capacity_m3: "",
  treatment_method: "",
  description: "",
};

type FormState = typeof EMPTY;

function toPayload(form: FormState) {
  const numberOrNull = (value: string) => (value === "" ? null : Number(value));
  return {
    ...form,
    latitude: numberOrNull(form.latitude),
    longitude: numberOrNull(form.longitude),
    capacity_m3: numberOrNull(form.capacity_m3),
    daily_capacity_m3: numberOrNull(form.daily_capacity_m3),
  };
}

function toForm(source: WaterSource): FormState {
  return {
    name: source.name,
    code: source.code,
    source_type: source.source_type,
    status: source.status,
    region: source.region,
    address: source.address,
    latitude: source.latitude ?? "",
    longitude: source.longitude ?? "",
    capacity_m3: source.capacity_m3 ?? "",
    daily_capacity_m3: source.daily_capacity_m3 ?? "",
    treatment_method: source.treatment_method,
    description: source.description,
  };
}

export function SourcesPage() {
  const { hasRole } = useAuth();
  const canEdit = hasRole(ANALYST_ROLES);
  const canDelete = hasRole(ADMIN_ROLES);

  const [search, setSearch] = useState("");
  const [type, setType] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<WaterSource | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const url = useMemo(
    () =>
      apiUrl("/sources/", {
        page_size: 200,
        search,
        source_type: type,
        status,
        ordering: "name",
      }),
    [search, type, status],
  );
  const { results, loading, error, refetch } = useList<WaterSource>(url);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY);
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(source: WaterSource) {
    setEditing(source);
    setForm(toForm(source));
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
    try {
      if (editing) {
        await api.patch(`/sources/${editing.id}/`, toPayload(form));
      } else {
        await api.post("/sources/", toPayload(form));
      }
      setModalOpen(false);
      refetch();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(source: WaterSource) {
    if (!window.confirm(`Delete water source "${source.name}"? This cannot be undone.`)) return;
    setActionError(null);
    try {
      await api.delete(`/sources/${source.id}/`);
      refetch();
    } catch (err) {
      setActionError(getErrorMessage(err));
    }
  }

  return (
    <>
      <PageHead
        title="Water sources"
        subtitle="Registry of reservoirs, rivers, lakes, groundwater fields and treatment facilities."
        actions={
          canEdit ? (
            <Button variant="primary" onClick={openCreate}>
              <Plus size={16} /> New source
            </Button>
          ) : undefined
        }
      />

      {actionError ? <Alert tone="error">{actionError}</Alert> : null}

      <Card>
        <div className="card-head">
          <div className="toolbar">
            <SearchInput value={search} onChange={setSearch} placeholder="Search name, code, region…" />
            <Select value={type} onChange={(event) => setType(event.target.value)}>
              <option value="ALL">All types</option>
              {SOURCE_TYPES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
            <Select value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="ALL">All statuses</option>
              {SOURCE_STATUSES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </div>
          <span className="small faint">{results.length} sources</span>
        </div>

        {loading ? (
          <LoadingBlock />
        ) : error ? (
          <div className="card-body">
            <Alert tone="error">{error}</Alert>
          </div>
        ) : results.length === 0 ? (
          <EmptyState title="No water sources found" hint="Adjust filters or register a new source." />
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Source</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Region</th>
                  <th className="right">Capacity (m³)</th>
                  <th className="right">Samples</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {results.map((source) => (
                  <tr key={source.id}>
                    <td>
                      <div className="strong">{source.name}</div>
                      <div className="tiny faint mono">{source.code}</div>
                    </td>
                    <td>{source.source_type_display || titleCase(source.source_type)}</td>
                    <td>
                      <Badge value={source.status}>{source.status_display || titleCase(source.status)}</Badge>
                    </td>
                    <td>{source.region || "—"}</td>
                    <td className="right mono">{fmtNumber(source.capacity_m3)}</td>
                    <td className="right mono">{source.sample_count}</td>
                    <td>
                      <div className="actions" style={{ justifyContent: "flex-end" }}>
                        {canEdit ? (
                          <Button size="sm" variant="ghost" onClick={() => openEdit(source)}>
                            <Pencil size={14} /> Edit
                          </Button>
                        ) : null}
                        {canDelete ? (
                          <Button size="sm" variant="danger" onClick={() => handleDelete(source)}>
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

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.name}` : "Register water source"}
        wide
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)} type="button">
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="source-form" disabled={saving}>
              {saving ? "Saving…" : editing ? "Save changes" : "Create source"}
            </Button>
          </>
        }
      >
        <form id="source-form" onSubmit={handleSubmit}>
          {formError ? <Alert tone="error">{formError}</Alert> : null}
          <div className="form-grid mt">
            <Field label="Name">
              <Input value={form.name} onChange={(e) => update("name", e.target.value)} required />
            </Field>
            <Field label="Code">
              <Input value={form.code} onChange={(e) => update("code", e.target.value)} required />
            </Field>
            <Field label="Type">
              <Select value={form.source_type} onChange={(e) => update("source_type", e.target.value)}>
                {SOURCE_TYPES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Status">
              <Select value={form.status} onChange={(e) => update("status", e.target.value)}>
                {SOURCE_STATUSES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Region">
              <Input value={form.region} onChange={(e) => update("region", e.target.value)} />
            </Field>
            <Field label="Treatment method">
              <Input value={form.treatment_method} onChange={(e) => update("treatment_method", e.target.value)} />
            </Field>
            <Field label="Capacity (m³)">
              <Input type="number" step="0.01" value={form.capacity_m3} onChange={(e) => update("capacity_m3", e.target.value)} />
            </Field>
            <Field label="Daily capacity (m³)">
              <Input type="number" step="0.01" value={form.daily_capacity_m3} onChange={(e) => update("daily_capacity_m3", e.target.value)} />
            </Field>
            <Field label="Latitude">
              <Input type="number" step="0.000001" value={form.latitude} onChange={(e) => update("latitude", e.target.value)} />
            </Field>
            <Field label="Longitude">
              <Input type="number" step="0.000001" value={form.longitude} onChange={(e) => update("longitude", e.target.value)} />
            </Field>
            <Field label="Address" full>
              <Input value={form.address} onChange={(e) => update("address", e.target.value)} />
            </Field>
            <Field label="Description" full>
              <Textarea value={form.description} onChange={(e) => update("description", e.target.value)} />
            </Field>
          </div>
        </form>
      </Modal>
    </>
  );
}
