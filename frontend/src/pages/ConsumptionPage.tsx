import { useMemo, useState, type FormEvent } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { BarSeries, TrendLine } from "../components/Charts";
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
  Stat,
  Tabs,
  Textarea,
} from "../components/ui";
import { api, apiUrl, getErrorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { ADMIN_ROLES, CONSUMER_TYPES, OPERATIONS_ROLES, ORIGINS } from "../lib/constants";
import { useApi, useList } from "../lib/hooks";
import { fmtDate, fmtNumber, titleCase } from "../lib/format";
import type { Consumer, ConsumptionRecord, WaterSource } from "../lib/types";

type Tab = "overview" | "records" | "consumers";

const today = () => new Date().toISOString().slice(0, 10);

const EMPTY_RECORD = {
  consumer: "",
  source: "",
  record_date: today(),
  consumption_m3: "",
  origin: "USER_ENTERED",
  notes: "",
};

const EMPTY_CONSUMER = {
  name: "",
  code: "",
  consumer_type: "MUNICIPAL",
  source: "",
  population_served: "0",
  contact_person: "",
  phone: "",
  email: "",
  address: "",
  is_active: true,
};

export function ConsumptionPage() {
  const { hasRole } = useAuth();
  const canEdit = hasRole(OPERATIONS_ROLES);
  const canDelete = hasRole(ADMIN_ROLES);

  const [tab, setTab] = useState<Tab>("overview");
  const [days, setDays] = useState("30");
  const [actionError, setActionError] = useState<string | null>(null);

  const sources = useList<WaterSource>(apiUrl("/sources/", { page_size: 200, ordering: "name" }));
  const allConsumers = useList<Consumer>(apiUrl("/consumption/consumers/", { page_size: 300, ordering: "name" }));

  const summary = useApi<any>(apiUrl("/consumption/records/summary/", { days }));
  const top = useApi<any[]>(apiUrl("/consumption/records/top_consumers/", { days }));

  const [consumerType, setConsumerType] = useState("ALL");
  const [search, setSearch] = useState("");
  const [recordConsumer, setRecordConsumer] = useState("");
  const [recordSource, setRecordSource] = useState("");
  const [recordDays, setRecordDays] = useState("30");

  const recordUrl = useMemo(() => {
    const from = new Date(Date.now() - Number(recordDays) * 86400000).toISOString().slice(0, 10);
    return apiUrl("/consumption/records/", {
      page_size: 150,
      consumer: recordConsumer,
      source: recordSource,
      from,
      ordering: "-record_date",
    });
  }, [recordConsumer, recordSource, recordDays]);
  const records = useList<ConsumptionRecord>(recordUrl);

  const consumerUrl = useMemo(
    () =>
      apiUrl("/consumption/consumers/", {
        page_size: 150,
        consumer_type: consumerType,
        search,
        ordering: "name",
      }),
    [consumerType, search],
  );
  const consumers = useList<Consumer>(consumerUrl);

  const [recordModal, setRecordModal] = useState(false);
  const [recordEditing, setRecordEditing] = useState<ConsumptionRecord | null>(null);
  const [recordForm, setRecordForm] = useState(EMPTY_RECORD);
  const [recordSaving, setRecordSaving] = useState(false);
  const [recordError, setRecordError] = useState<string | null>(null);

  const [consumerModal, setConsumerModal] = useState(false);
  const [consumerEditing, setConsumerEditing] = useState<Consumer | null>(null);
  const [consumerForm, setConsumerForm] = useState(EMPTY_CONSUMER);
  const [consumerSaving, setConsumerSaving] = useState(false);
  const [consumerError, setConsumerError] = useState<string | null>(null);

  function openRecord(record?: ConsumptionRecord) {
    setRecordEditing(record ?? null);
    setRecordForm(
      record
        ? {
            consumer: String(record.consumer),
            source: record.source ? String(record.source) : "",
            record_date: record.record_date,
            consumption_m3: record.consumption_m3,
            origin: record.origin,
            notes: record.notes,
          }
        : EMPTY_RECORD,
    );
    setRecordError(null);
    setRecordModal(true);
  }

  async function saveRecord(event: FormEvent) {
    event.preventDefault();
    setRecordSaving(true);
    setRecordError(null);
    const payload = {
      consumer: Number(recordForm.consumer),
      source: recordForm.source ? Number(recordForm.source) : null,
      record_date: recordForm.record_date,
      consumption_m3: recordForm.consumption_m3,
      origin: recordForm.origin,
      notes: recordForm.notes,
    };
    try {
      if (recordEditing) {
        await api.patch(`/consumption/records/${recordEditing.id}/`, payload);
      } else {
        await api.post("/consumption/records/", payload);
      }
      setRecordModal(false);
      records.refetch();
      summary.refetch();
      top.refetch();
    } catch (err) {
      setRecordError(getErrorMessage(err));
    } finally {
      setRecordSaving(false);
    }
  }

  async function deleteRecord(record: ConsumptionRecord) {
    if (!window.confirm(`Delete ${record.consumption_m3} m³ for ${record.consumer_name} on ${record.record_date}?`)) return;
    try {
      await api.delete(`/consumption/records/${record.id}/`);
      records.refetch();
      summary.refetch();
    } catch (err) {
      setActionError(getErrorMessage(err));
    }
  }

  function openConsumer(consumer?: Consumer) {
    setConsumerEditing(consumer ?? null);
    setConsumerForm(
      consumer
        ? {
            name: consumer.name,
            code: consumer.code,
            consumer_type: consumer.consumer_type,
            source: consumer.source ? String(consumer.source) : "",
            population_served: String(consumer.population_served ?? 0),
            contact_person: consumer.contact_person,
            phone: consumer.phone,
            email: consumer.email,
            address: consumer.address,
            is_active: consumer.is_active,
          }
        : EMPTY_CONSUMER,
    );
    setConsumerError(null);
    setConsumerModal(true);
  }

  async function saveConsumer(event: FormEvent) {
    event.preventDefault();
    setConsumerSaving(true);
    setConsumerError(null);
    const payload = {
      ...consumerForm,
      source: consumerForm.source ? Number(consumerForm.source) : null,
      population_served: Number(consumerForm.population_served || 0),
    };
    try {
      if (consumerEditing) {
        await api.patch(`/consumption/consumers/${consumerEditing.id}/`, payload);
      } else {
        await api.post("/consumption/consumers/", payload);
      }
      setConsumerModal(false);
      consumers.refetch();
      allConsumers.refetch();
    } catch (err) {
      setConsumerError(getErrorMessage(err));
    } finally {
      setConsumerSaving(false);
    }
  }

  async function deleteConsumer(consumer: Consumer) {
    if (!window.confirm(`Delete consumer ${consumer.name}? Its consumption records will also be removed.`)) return;
    try {
      await api.delete(`/consumption/consumers/${consumer.id}/`);
      consumers.refetch();
      allConsumers.refetch();
    } catch (err) {
      setActionError(getErrorMessage(err));
    }
  }

  const daily = (summary.data?.daily ?? []).map((row: any) => ({
    ...row,
    label: new Date(row.date).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
    total: Number(row.total_m3),
  }));

  const topData = (top.data ?? []).map((row: any) => ({ ...row, total: Number(row.total_m3) }));

  return (
    <>
      <PageHead
        title="Consumption"
        subtitle="Track consumer demand, daily usage and the highest-consuming accounts."
        actions={
          <Tabs<Tab>
            value={tab}
            onChange={setTab}
            tabs={[
              { value: "overview", label: "Overview" },
              { value: "records", label: "Records" },
              { value: "consumers", label: "Consumers" },
            ]}
          />
        }
      />

      {actionError ? <Alert tone="error">{actionError}</Alert> : null}

      {tab === "overview" ? (
        <>
          <div className="card-head" style={{ padding: "0 0 14px", border: "none", background: "none" }}>
            <div className="toolbar">
              <Select value={days} onChange={(event) => setDays(event.target.value)}>
                <option value="7">Last 7 days</option>
                <option value="30">Last 30 days</option>
                <option value="90">Last 90 days</option>
                <option value="365">Last year</option>
              </Select>
            </div>
          </div>
          <div className="grid-3">
            <Stat label="Total consumption" value={`${fmtNumber(summary.data?.total_m3, 0)} m³`} hint={`${days} day window`} />
            <Stat label="Average per day" value={`${fmtNumber(summary.data?.average_per_day_m3, 1)} m³`} />
            <Stat label="Records" value={fmtNumber(summary.data?.record_count, 0)} hint="Daily consumer entries" />
          </div>

          <Card className="mt-lg">
            <CardHead title="Daily consumption" subtitle="Total metered volume per day." />
            <div className="card-body">
              {summary.loading ? (
                <LoadingBlock />
              ) : summary.error ? (
                <Alert tone="error">{summary.error}</Alert>
              ) : (
                <TrendLine
                  data={daily}
                  xKey="label"
                  area
                  series={[{ key: "total", name: "m³", color: "#37e0c4" }]}
                  yFormatter={(value) => Number(value).toLocaleString()}
                  height={320}
                />
              )}
            </div>
          </Card>

          <Card className="mt-lg">
            <CardHead title="Top consumers" subtitle="Highest cumulative volume in the window." />
            <div className="card-body">
              {top.loading ? (
                <LoadingBlock />
              ) : (top.data ?? []).length === 0 ? (
                <EmptyState title="No consumption in this window" />
              ) : (
                <BarSeries
                  data={topData}
                  xKey="name"
                  layout="vertical"
                  series={[{ key: "total", name: "m³", color: "#35b7f0" }]}
                  yFormatter={(value) => Number(value).toLocaleString()}
                  height={Math.max(220, topData.length * 42)}
                />
              )}
            </div>
          </Card>
        </>
      ) : null}

      {tab === "records" ? (
        <Card>
          <CardHead
            title="Consumption records"
            actions={
              <div className="toolbar">
                <Select value={recordDays} onChange={(e) => setRecordDays(e.target.value)}>
                  <option value="7">7 days</option>
                  <option value="30">30 days</option>
                  <option value="90">90 days</option>
                  <option value="365">1 year</option>
                </Select>
                <Select value={recordConsumer} onChange={(e) => setRecordConsumer(e.target.value)}>
                  <option value="ALL">All consumers</option>
                  {allConsumers.results.map((consumer) => (
                    <option key={consumer.id} value={consumer.id}>
                      {consumer.name}
                    </option>
                  ))}
                </Select>
                <Select value={recordSource} onChange={(e) => setRecordSource(e.target.value)}>
                  <option value="ALL">All sources</option>
                  {sources.results.map((source) => (
                    <option key={source.id} value={source.id}>
                      {source.name}
                    </option>
                  ))}
                </Select>
                {canEdit ? (
                  <Button variant="primary" onClick={() => openRecord()}>
                    <Plus size={16} /> Record
                  </Button>
                ) : null}
              </div>
            }
          />
          {records.loading ? (
            <LoadingBlock />
          ) : records.error ? (
            <div className="card-body">
              <Alert tone="error">{records.error}</Alert>
            </div>
          ) : records.results.length === 0 ? (
            <EmptyState title="No records in this window" />
          ) : (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Consumer</th>
                    <th>Source</th>
                    <th>Date</th>
                    <th className="right">Volume</th>
                    <th>Origin</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {records.results.map((record) => (
                    <tr key={record.id}>
                      <td>
                        <div className="strong">{record.consumer_name}</div>
                        <div className="tiny faint mono">{record.consumer_code}</div>
                      </td>
                      <td>{record.source_name || "—"}</td>
                      <td className="nowrap">{fmtDate(record.record_date)}</td>
                      <td className="right mono">{fmtNumber(record.consumption_m3, 1)} m³</td>
                      <td className="small">{record.origin_display}</td>
                      <td>
                        <div className="actions" style={{ justifyContent: "flex-end" }}>
                          {canEdit ? (
                            <Button size="sm" variant="ghost" onClick={() => openRecord(record)}>
                              <Pencil size={14} />
                            </Button>
                          ) : null}
                          {canDelete ? (
                            <Button size="sm" variant="danger" onClick={() => deleteRecord(record)}>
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

      {tab === "consumers" ? (
        <Card>
          <CardHead
            title="Registered consumers"
            subtitle={`${consumers.count} accounts`}
            actions={
              <div className="toolbar">
                <SearchInput value={search} onChange={setSearch} placeholder="Search name, code…" />
                <Select value={consumerType} onChange={(e) => setConsumerType(e.target.value)}>
                  <option value="ALL">All types</option>
                  {CONSUMER_TYPES.map((type) => (
                    <option key={type.value} value={type.value}>
                      {type.label}
                    </option>
                  ))}
                </Select>
                {canEdit ? (
                  <Button variant="primary" onClick={() => openConsumer()}>
                    <Plus size={16} /> New consumer
                  </Button>
                ) : null}
              </div>
            }
          />
          {consumers.loading ? (
            <LoadingBlock />
          ) : consumers.error ? (
            <div className="card-body">
              <Alert tone="error">{consumers.error}</Alert>
            </div>
          ) : consumers.results.length === 0 ? (
            <EmptyState title="No consumers found" />
          ) : (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Consumer</th>
                    <th>Type</th>
                    <th>Source</th>
                    <th className="right">Population</th>
                    <th className="right">Records</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {consumers.results.map((consumer) => (
                    <tr key={consumer.id}>
                      <td>
                        <div className="strong">{consumer.name}</div>
                        <div className="tiny faint mono">{consumer.code}</div>
                      </td>
                      <td>{consumer.consumer_type_display}</td>
                      <td>{consumer.source_name || "—"}</td>
                      <td className="right mono">{fmtNumber(consumer.population_served, 0)}</td>
                      <td className="right mono">{consumer.record_count}</td>
                      <td>
                        <Badge tone={consumer.is_active ? "success" : "neutral"}>
                          {consumer.is_active ? "Active" : "Inactive"}
                        </Badge>
                      </td>
                      <td>
                        <div className="actions" style={{ justifyContent: "flex-end" }}>
                          {canEdit ? (
                            <Button size="sm" variant="ghost" onClick={() => openConsumer(consumer)}>
                              <Pencil size={14} />
                            </Button>
                          ) : null}
                          {canDelete ? (
                            <Button size="sm" variant="danger" onClick={() => deleteConsumer(consumer)}>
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

      <Modal
        open={recordModal}
        onClose={() => setRecordModal(false)}
        title={recordEditing ? "Edit consumption record" : "Record consumption"}
        footer={
          <>
            <Button variant="ghost" type="button" onClick={() => setRecordModal(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="record-form" disabled={recordSaving}>
              {recordSaving ? "Saving…" : "Save"}
            </Button>
          </>
        }
      >
        <form id="record-form" onSubmit={saveRecord}>
          {recordError ? <Alert tone="error">{recordError}</Alert> : null}
          <div className="form-grid cols-2 mt">
            <Field label="Consumer" full>
              <Select
                value={recordForm.consumer}
                onChange={(e) => setRecordForm({ ...recordForm, consumer: e.target.value })}
                required
              >
                <option value="">Select a consumer…</option>
                {allConsumers.results.map((consumer) => (
                  <option key={consumer.id} value={consumer.id}>
                    {consumer.name} ({consumer.code})
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Source">
              <Select value={recordForm.source} onChange={(e) => setRecordForm({ ...recordForm, source: e.target.value })}>
                <option value="">Inherit from consumer</option>
                {sources.results.map((source) => (
                  <option key={source.id} value={source.id}>
                    {source.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Date">
              <Input
                type="date"
                max={today()}
                value={recordForm.record_date}
                onChange={(e) => setRecordForm({ ...recordForm, record_date: e.target.value })}
                required
              />
            </Field>
            <Field label="Volume (m³)">
              <Input
                type="number"
                step="any"
                min="0"
                value={recordForm.consumption_m3}
                onChange={(e) => setRecordForm({ ...recordForm, consumption_m3: e.target.value })}
                required
              />
            </Field>
            <Field label="Origin">
              <Select value={recordForm.origin} onChange={(e) => setRecordForm({ ...recordForm, origin: e.target.value })}>
                {ORIGINS.map((origin) => (
                  <option key={origin.value} value={origin.value}>
                    {origin.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Notes" full>
              <Textarea value={recordForm.notes} onChange={(e) => setRecordForm({ ...recordForm, notes: e.target.value })} />
            </Field>
          </div>
        </form>
      </Modal>

      <Modal
        open={consumerModal}
        onClose={() => setConsumerModal(false)}
        title={consumerEditing ? `Edit ${consumerEditing.name}` : "Register consumer"}
        wide
        footer={
          <>
            <Button variant="ghost" type="button" onClick={() => setConsumerModal(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="consumer-form" disabled={consumerSaving}>
              {consumerSaving ? "Saving…" : "Save"}
            </Button>
          </>
        }
      >
        <form id="consumer-form" onSubmit={saveConsumer}>
          {consumerError ? <Alert tone="error">{consumerError}</Alert> : null}
          <div className="form-grid cols-3 mt">
            <Field label="Name">
              <Input value={consumerForm.name} onChange={(e) => setConsumerForm({ ...consumerForm, name: e.target.value })} required />
            </Field>
            <Field label="Code">
              <Input value={consumerForm.code} onChange={(e) => setConsumerForm({ ...consumerForm, code: e.target.value })} required />
            </Field>
            <Field label="Type">
              <Select
                value={consumerForm.consumer_type}
                onChange={(e) => setConsumerForm({ ...consumerForm, consumer_type: e.target.value })}
              >
                {CONSUMER_TYPES.map((type) => (
                  <option key={type.value} value={type.value}>
                    {type.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Source">
              <Select value={consumerForm.source} onChange={(e) => setConsumerForm({ ...consumerForm, source: e.target.value })}>
                <option value="">No linked source</option>
                {sources.results.map((source) => (
                  <option key={source.id} value={source.id}>
                    {source.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Population served">
              <Input
                type="number"
                min="0"
                value={consumerForm.population_served}
                onChange={(e) => setConsumerForm({ ...consumerForm, population_served: e.target.value })}
              />
            </Field>
            <Field label="Contact person">
              <Input
                value={consumerForm.contact_person}
                onChange={(e) => setConsumerForm({ ...consumerForm, contact_person: e.target.value })}
              />
            </Field>
            <Field label="Phone">
              <Input value={consumerForm.phone} onChange={(e) => setConsumerForm({ ...consumerForm, phone: e.target.value })} />
            </Field>
            <Field label="Email">
              <Input
                type="email"
                value={consumerForm.email}
                onChange={(e) => setConsumerForm({ ...consumerForm, email: e.target.value })}
              />
            </Field>
            <Field label="Status">
              <Select
                value={consumerForm.is_active ? "active" : "inactive"}
                onChange={(e) => setConsumerForm({ ...consumerForm, is_active: e.target.value === "active" })}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </Select>
            </Field>
            <Field label="Address" full>
              <Textarea value={consumerForm.address} onChange={(e) => setConsumerForm({ ...consumerForm, address: e.target.value })} />
            </Field>
          </div>
        </form>
      </Modal>
    </>
  );
}
