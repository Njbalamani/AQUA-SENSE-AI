import { useMemo, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { FlaskConical, Pencil, Plus, Trash2 } from "lucide-react";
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
import { ADMIN_ROLES, FIELD_ROLES, ORIGINS, SAMPLE_STATUSES, SOURCE_TYPES } from "../lib/constants";
import { useList } from "../lib/hooks";
import { fmtDateTime, titleCase, toLocalInput } from "../lib/format";
import type { WaterSample, WaterSource } from "../lib/types";

const EMPTY = {
  sample_code: "",
  source: "",
  collected_at: toLocalInput(),
  sampling_location: "",
  laboratory_name: "",
  lab_reference: "",
  origin: "LABORATORY",
  status: "PENDING",
  notes: "",
};

type FormState = typeof EMPTY;

export function SamplesPage() {
  const navigate = useNavigate();
  const { hasRole } = useAuth();
  const canEdit = hasRole(FIELD_ROLES);
  const canDelete = hasRole(ADMIN_ROLES);

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [sourceId, setSourceId] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<WaterSample | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const sources = useList<WaterSource>(apiUrl("/sources/", { page_size: 200, ordering: "name" }));
  const url = useMemo(
    () =>
      apiUrl("/samples/", {
        page_size: 200,
        search,
        status,
        source: sourceId,
        ordering: "-collected_at",
      }),
    [search, status, sourceId],
  );
  const { results, loading, error, refetch } = useList<WaterSample>(url);

  function openCreate() {
    setEditing(null);
    setForm({ ...EMPTY, source: sources.results[0] ? String(sources.results[0].id) : "" });
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(sample: WaterSample) {
    setEditing(sample);
    setForm({
      sample_code: sample.sample_code,
      source: String(sample.source),
      collected_at: toLocalInput(sample.collected_at),
      sampling_location: sample.sampling_location,
      laboratory_name: sample.laboratory_name ?? "",
      lab_reference: sample.lab_reference ?? "",
      origin: sample.origin,
      status: sample.status,
      notes: sample.notes,
    });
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
    const payload = {
      ...form,
      source: Number(form.source),
      collected_at: new Date(form.collected_at).toISOString(),
    };
    try {
      if (editing) {
        await api.patch(`/samples/${editing.id}/`, payload);
      } else {
        await api.post("/samples/", payload);
      }
      setModalOpen(false);
      refetch();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(sample: WaterSample) {
    if (!window.confirm(`Delete sample "${sample.sample_code}"?`)) return;
    try {
      await api.delete(`/samples/${sample.id}/`);
      refetch();
    } catch (err) {
      window.alert(getErrorMessage(err));
    }
  }

  return (
    <>
      <PageHead
        title="Water samples"
        subtitle="Sample collection records linked to their source, origin and laboratory workflow."
        actions={
          canEdit ? (
            <Button variant="primary" onClick={openCreate}>
              <Plus size={16} /> New sample
            </Button>
          ) : undefined
        }
      />

      <Card>
        <div className="card-head">
          <div className="toolbar">
            <SearchInput value={search} onChange={setSearch} placeholder="Search sample, source, lab…" />
            <Select value={sourceId} onChange={(event) => setSourceId(event.target.value)}>
              <option value="ALL">All sources</option>
              {sources.results.map((source) => (
                <option key={source.id} value={source.id}>
                  {source.name}
                </option>
              ))}
            </Select>
            <Select value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="ALL">All statuses</option>
              {SAMPLE_STATUSES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </div>
          <span className="small faint">{results.length} samples</span>
        </div>

        {loading ? (
          <LoadingBlock />
        ) : error ? (
          <div className="card-body">
            <Alert tone="error">{error}</Alert>
          </div>
        ) : results.length === 0 ? (
          <EmptyState title="No samples found" hint="Adjust filters or register a new sample." />
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Sample</th>
                  <th>Source</th>
                  <th>Collected</th>
                  <th>Origin</th>
                  <th>Status</th>
                  <th>Measurement</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {results.map((sample) => (
                  <tr key={sample.id}>
                    <td>
                      <div className="strong mono">{sample.sample_code}</div>
                      {sample.sampling_location ? (
                        <div className="tiny faint">{sample.sampling_location}</div>
                      ) : null}
                    </td>
                    <td>
                      <div>{sample.source_name}</div>
                      <div className="tiny faint">{titleCase(sample.source_type)}</div>
                    </td>
                    <td className="nowrap">{fmtDateTime(sample.collected_at)}</td>
                    <td>{sample.origin_display || titleCase(sample.origin)}</td>
                    <td>
                      <Badge value={sample.status}>{sample.status_display || titleCase(sample.status)}</Badge>
                    </td>
                    <td>
                      {sample.has_measurement ? (
                        <Badge tone="success">Recorded</Badge>
                      ) : (
                        <Badge tone="neutral">None</Badge>
                      )}
                    </td>
                    <td>
                      <div className="actions" style={{ justifyContent: "flex-end" }}>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            navigate(`/quality?sample=${sample.id}`)
                          }
                          title="Open quality measurements"
                        >
                          <FlaskConical size={14} />
                        </Button>
                        {canEdit ? (
                          <Button size="sm" variant="ghost" onClick={() => openEdit(sample)}>
                            <Pencil size={14} />
                          </Button>
                        ) : null}
                        {canDelete ? (
                          <Button size="sm" variant="danger" onClick={() => handleDelete(sample)}>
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
        title={editing ? `Edit ${editing.sample_code}` : "Register sample"}
        wide
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)} type="button">
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="sample-form" disabled={saving}>
              {saving ? "Saving…" : editing ? "Save changes" : "Create sample"}
            </Button>
          </>
        }
      >
        <form id="sample-form" onSubmit={handleSubmit}>
          {formError ? <Alert tone="error">{formError}</Alert> : null}
          <div className="form-grid mt">
            <Field label="Sample code" hint="Leave blank to auto-generate.">
              <Input value={form.sample_code} onChange={(e) => update("sample_code", e.target.value)} />
            </Field>
            <Field label="Source">
              <Select value={form.source} onChange={(e) => update("source", e.target.value)} required>
                <option value="">Select a source…</option>
                {sources.results.map((source) => (
                  <option key={source.id} value={source.id}>
                    {source.name} ({source.code})
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Collected at">
              <Input
                type="datetime-local"
                value={form.collected_at}
                onChange={(e) => update("collected_at", e.target.value)}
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
            <Field label="Status">
              <Select value={form.status} onChange={(e) => update("status", e.target.value)}>
                {SAMPLE_STATUSES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Sampling location">
              <Input value={form.sampling_location} onChange={(e) => update("sampling_location", e.target.value)} />
            </Field>
            <Field label="Laboratory">
              <Input value={form.laboratory_name} onChange={(e) => update("laboratory_name", e.target.value)} />
            </Field>
            <Field label="Lab reference">
              <Input value={form.lab_reference} onChange={(e) => update("lab_reference", e.target.value)} />
            </Field>
            <Field label="Notes" full>
              <Textarea value={form.notes} onChange={(e) => update("notes", e.target.value)} />
            </Field>
          </div>
        </form>
      </Modal>
    </>
  );
}
