import { useMemo, useState, type FormEvent } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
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
import { ADMIN_ROLES, OPERATIONS_ROLES, ORIGINS, RISK_LEVELS, statusTone } from "../lib/constants";
import { useList } from "../lib/hooks";
import { fmtDate, fmtDateTime, fmtNumber, titleCase, toLocalInput } from "../lib/format";
import type { DistributionZone, WaterSource } from "../lib/types";

type Tab = "zones" | "schedules" | "records" | "interruptions";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const ZONE_STATUSES = ["ACTIVE", "PARTIAL", "SUSPENDED", "MAINTENANCE"];
const INTERRUPTION_STATUSES = ["PLANNED", "ONGOING", "RESOLVED"];

const today = () => new Date().toISOString().slice(0, 10);

const EMPTY_ZONE = {
  name: "",
  code: "",
  region: "",
  source: "",
  population_served: "0",
  status: "ACTIVE",
  description: "",
};

const EMPTY_SCHEDULE = {
  zone: "",
  day_of_week: "0",
  start_time: "06:00",
  end_time: "09:00",
  allocated_m3: "",
  is_active: true,
};

const EMPTY_RECORD = {
  zone: "",
  source: "",
  record_date: today(),
  allocated_m3: "",
  supplied_m3: "",
  origin: "USER_ENTERED",
  notes: "",
};

const EMPTY_INTERRUPTION = {
  zone: "",
  start_time: toLocalInput(),
  end_time: "",
  reason: "",
  severity: "MEDIUM",
  status: "ONGOING",
  estimated_affected_population: "0",
  notes: "",
};

export function DistributionPage() {
  const { hasRole } = useAuth();
  const canEdit = hasRole(OPERATIONS_ROLES);
  const canDelete = hasRole(ADMIN_ROLES);

  const [tab, setTab] = useState<Tab>("zones");
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const sources = useList<WaterSource>(apiUrl("/sources/", { page_size: 200, ordering: "name" }));
  const zones = useList<DistributionZone>(apiUrl("/distribution/zones/", { page_size: 200, ordering: "name" }));

  const [zoneSearch, setZoneSearch] = useState("");
  const [zoneStatus, setZoneStatus] = useState("ALL");
  const zoneUrl = useMemo(
    () => apiUrl("/distribution/zones/", { page_size: 200, search: zoneSearch, status: zoneStatus, ordering: "name" }),
    [zoneSearch, zoneStatus],
  );
  const zoneList = useList<DistributionZone>(zoneUrl);

  const [scheduleZone, setScheduleZone] = useState("ALL");
  const scheduleUrl = useMemo(
    () => apiUrl("/distribution/schedules/", { page_size: 200, zone: scheduleZone, ordering: "day_of_week" }),
    [scheduleZone],
  );
  const schedules = useList<any>(scheduleUrl);

  const [recordZone, setRecordZone] = useState("ALL");
  const [recordDays, setRecordDays] = useState("30");
  const recordUrl = useMemo(() => {
    const from = new Date(Date.now() - Number(recordDays) * 86400000).toISOString().slice(0, 10);
    return apiUrl("/distribution/records/", { page_size: 200, zone: recordZone, from, ordering: "-record_date" });
  }, [recordZone, recordDays]);
  const records = useList<any>(recordUrl);

  const [interruptionZone, setInterruptionZone] = useState("ALL");
  const [interruptionStatus, setInterruptionStatus] = useState("ALL");
  const interruptionUrl = useMemo(
    () =>
      apiUrl("/distribution/interruptions/", {
        page_size: 200,
        zone: interruptionZone,
        status: interruptionStatus,
        ordering: "-start_time",
      }),
    [interruptionZone, interruptionStatus],
  );
  const interruptions = useList<any>(interruptionUrl);

  const [zoneModal, setZoneModal] = useState(false);
  const [zoneEditing, setZoneEditing] = useState<DistributionZone | null>(null);
  const [zoneForm, setZoneForm] = useState(EMPTY_ZONE);
  const [zoneSaving, setZoneSaving] = useState(false);
  const [zoneError, setZoneError] = useState<string | null>(null);

  const [scheduleModal, setScheduleModal] = useState(false);
  const [scheduleEditing, setScheduleEditing] = useState<any>(null);
  const [scheduleForm, setScheduleForm] = useState(EMPTY_SCHEDULE);
  const [scheduleSaving, setScheduleSaving] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);

  const [recordModal, setRecordModal] = useState(false);
  const [recordEditing, setRecordEditing] = useState<any>(null);
  const [recordForm, setRecordForm] = useState(EMPTY_RECORD);
  const [recordSaving, setRecordSaving] = useState(false);
  const [recordError, setRecordError] = useState<string | null>(null);

  const [interruptionModal, setInterruptionModal] = useState(false);
  const [interruptionEditing, setInterruptionEditing] = useState<any>(null);
  const [interruptionForm, setInterruptionForm] = useState(EMPTY_INTERRUPTION);
  const [interruptionSaving, setInterruptionSaving] = useState(false);
  const [interruptionError, setInterruptionError] = useState<string | null>(null);

  function openZone(zone?: DistributionZone) {
    setZoneEditing(zone ?? null);
    setZoneForm(
      zone
        ? {
            name: zone.name,
            code: zone.code,
            region: zone.region,
            source: zone.source ? String(zone.source) : "",
            population_served: String(zone.population_served ?? 0),
            status: zone.status,
            description: zone.description,
          }
        : EMPTY_ZONE,
    );
    setZoneError(null);
    setZoneModal(true);
  }

  async function saveZone(event: FormEvent) {
    event.preventDefault();
    setZoneSaving(true);
    setZoneError(null);
    const payload = {
      ...zoneForm,
      source: zoneForm.source ? Number(zoneForm.source) : null,
      population_served: Number(zoneForm.population_served || 0),
    };
    try {
      if (zoneEditing) await api.patch(`/distribution/zones/${zoneEditing.id}/`, payload);
      else await api.post("/distribution/zones/", payload);
      setZoneModal(false);
      zoneList.refetch();
      zones.refetch();
    } catch (err) {
      setZoneError(getErrorMessage(err));
    } finally {
      setZoneSaving(false);
    }
  }

  async function deleteZone(zone: DistributionZone) {
    if (!window.confirm(`Delete zone ${zone.name}? Schedules, records and interruptions will be removed.`)) return;
    try {
      await api.delete(`/distribution/zones/${zone.id}/`);
      zoneList.refetch();
      zones.refetch();
    } catch (err) {
      setActionError(getErrorMessage(err));
    }
  }

  function openSchedule(schedule?: any) {
    setScheduleEditing(schedule ?? null);
    setScheduleForm(
      schedule
        ? {
            zone: String(schedule.zone),
            day_of_week: String(schedule.day_of_week),
            start_time: schedule.start_time?.slice(0, 5) ?? "06:00",
            end_time: schedule.end_time?.slice(0, 5) ?? "09:00",
            allocated_m3: schedule.allocated_m3 ?? "",
            is_active: schedule.is_active,
          }
        : { ...EMPTY_SCHEDULE, zone: zones.results[0] ? String(zones.results[0].id) : "" },
    );
    setScheduleError(null);
    setScheduleModal(true);
  }

  async function saveSchedule(event: FormEvent) {
    event.preventDefault();
    setScheduleSaving(true);
    setScheduleError(null);
    const payload = {
      ...scheduleForm,
      zone: Number(scheduleForm.zone),
      day_of_week: Number(scheduleForm.day_of_week),
      allocated_m3: scheduleForm.allocated_m3 || null,
    };
    try {
      if (scheduleEditing) await api.patch(`/distribution/schedules/${scheduleEditing.id}/`, payload);
      else await api.post("/distribution/schedules/", payload);
      setScheduleModal(false);
      schedules.refetch();
    } catch (err) {
      setScheduleError(getErrorMessage(err));
    } finally {
      setScheduleSaving(false);
    }
  }

  async function deleteSchedule(schedule: any) {
    if (!window.confirm("Delete this schedule slot?")) return;
    try {
      await api.delete(`/distribution/schedules/${schedule.id}/`);
      schedules.refetch();
    } catch (err) {
      setActionError(getErrorMessage(err));
    }
  }

  function openRecord(record?: any) {
    setRecordEditing(record ?? null);
    setRecordForm(
      record
        ? {
            zone: String(record.zone),
            source: record.source ? String(record.source) : "",
            record_date: record.record_date,
            allocated_m3: record.allocated_m3,
            supplied_m3: record.supplied_m3,
            origin: record.origin,
            notes: record.notes,
          }
        : { ...EMPTY_RECORD, zone: zones.results[0] ? String(zones.results[0].id) : "" },
    );
    setRecordError(null);
    setRecordModal(true);
  }

  async function saveRecord(event: FormEvent) {
    event.preventDefault();
    setRecordSaving(true);
    setRecordError(null);
    const payload = {
      ...recordForm,
      zone: Number(recordForm.zone),
      source: recordForm.source ? Number(recordForm.source) : null,
    };
    try {
      if (recordEditing) await api.patch(`/distribution/records/${recordEditing.id}/`, payload);
      else await api.post("/distribution/records/", payload);
      setRecordModal(false);
      records.refetch();
    } catch (err) {
      setRecordError(getErrorMessage(err));
    } finally {
      setRecordSaving(false);
    }
  }

  async function deleteRecord(record: any) {
    if (!window.confirm("Delete this distribution record?")) return;
    try {
      await api.delete(`/distribution/records/${record.id}/`);
      records.refetch();
    } catch (err) {
      setActionError(getErrorMessage(err));
    }
  }

  function openInterruption(item?: any) {
    setInterruptionEditing(item ?? null);
    setInterruptionForm(
      item
        ? {
            zone: String(item.zone),
            start_time: toLocalInput(item.start_time),
            end_time: item.end_time ? toLocalInput(item.end_time) : "",
            reason: item.reason,
            severity: item.severity,
            status: item.status,
            estimated_affected_population: String(item.estimated_affected_population ?? 0),
            notes: item.notes,
          }
        : { ...EMPTY_INTERRUPTION, zone: zones.results[0] ? String(zones.results[0].id) : "" },
    );
    setInterruptionError(null);
    setInterruptionModal(true);
  }

  async function saveInterruption(event: FormEvent) {
    event.preventDefault();
    setInterruptionSaving(true);
    setInterruptionError(null);
    const payload = {
      ...interruptionForm,
      zone: Number(interruptionForm.zone),
      start_time: new Date(interruptionForm.start_time).toISOString(),
      end_time: interruptionForm.end_time ? new Date(interruptionForm.end_time).toISOString() : null,
      estimated_affected_population: Number(interruptionForm.estimated_affected_population || 0),
    };
    try {
      if (interruptionEditing) await api.patch(`/distribution/interruptions/${interruptionEditing.id}/`, payload);
      else await api.post("/distribution/interruptions/", payload);
      setInterruptionModal(false);
      interruptions.refetch();
    } catch (err) {
      setInterruptionError(getErrorMessage(err));
    } finally {
      setInterruptionSaving(false);
    }
  }

  async function resolveInterruption(item: any) {
    const notes = window.prompt("Resolution notes (optional):", item.notes || "");
    if (notes === null) return;
    try {
      await api.post(`/distribution/interruptions/${item.id}/resolve/`, { notes });
      setNotice("Interruption marked resolved.");
      interruptions.refetch();
    } catch (err) {
      setActionError(getErrorMessage(err));
    }
  }

  async function deleteInterruption(item: any) {
    if (!window.confirm("Delete this interruption?")) return;
    try {
      await api.delete(`/distribution/interruptions/${item.id}/`);
      interruptions.refetch();
    } catch (err) {
      setActionError(getErrorMessage(err));
    }
  }

  return (
    <>
      <PageHead
        title="Distribution"
        subtitle="Service zones, supply schedules, daily volumes and interruption tracking."
        actions={
          <Tabs<Tab>
            value={tab}
            onChange={setTab}
            tabs={[
              { value: "zones", label: "Zones" },
              { value: "schedules", label: "Schedules" },
              { value: "records", label: "Supply" },
              { value: "interruptions", label: "Interruptions" },
            ]}
          />
        }
      />

      {notice ? <Alert tone="success">{notice}</Alert> : null}
      {actionError ? <Alert tone="error">{actionError}</Alert> : null}

      {tab === "zones" ? (
        <Card>
          <CardHead
            title="Distribution zones"
            actions={
              <div className="toolbar">
                <SearchInput value={zoneSearch} onChange={setZoneSearch} placeholder="Search zone…" />
                <Select value={zoneStatus} onChange={(e) => setZoneStatus(e.target.value)}>
                  <option value="ALL">All statuses</option>
                  {ZONE_STATUSES.map((item) => (
                    <option key={item} value={item}>
                      {titleCase(item)}
                    </option>
                  ))}
                </Select>
                {canEdit ? (
                  <Button variant="primary" onClick={() => openZone()}>
                    <Plus size={16} /> Zone
                  </Button>
                ) : null}
              </div>
            }
          />
          {zoneList.loading ? (
            <LoadingBlock />
          ) : zoneList.error ? (
            <div className="card-body">
              <Alert tone="error">{zoneList.error}</Alert>
            </div>
          ) : zoneList.results.length === 0 ? (
            <EmptyState title="No zones found" />
          ) : (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Zone</th>
                    <th>Region</th>
                    <th>Source</th>
                    <th className="right">Population</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {zoneList.results.map((zone) => (
                    <tr key={zone.id}>
                      <td>
                        <div className="strong">{zone.name}</div>
                        <div className="tiny faint mono">{zone.code}</div>
                      </td>
                      <td>{zone.region || "—"}</td>
                      <td>{zone.source_name || "—"}</td>
                      <td className="right mono">{fmtNumber(zone.population_served, 0)}</td>
                      <td>
                        <Badge tone={statusTone(zone.status)}>{zone.status_display}</Badge>
                      </td>
                      <td>
                        <div className="actions" style={{ justifyContent: "flex-end" }}>
                          {canEdit ? (
                            <Button size="sm" variant="ghost" onClick={() => openZone(zone)}>
                              <Pencil size={14} />
                            </Button>
                          ) : null}
                          {canDelete ? (
                            <Button size="sm" variant="danger" onClick={() => deleteZone(zone)}>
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

      {tab === "schedules" ? (
        <Card>
          <CardHead
            title="Supply schedules"
            subtitle="Weekly supply windows by zone (0 = Monday)."
            actions={
              <div className="toolbar">
                <Select value={scheduleZone} onChange={(e) => setScheduleZone(e.target.value)}>
                  <option value="ALL">All zones</option>
                  {zones.results.map((zone) => (
                    <option key={zone.id} value={zone.id}>
                      {zone.name}
                    </option>
                  ))}
                </Select>
                {canEdit ? (
                  <Button variant="primary" onClick={() => openSchedule()}>
                    <Plus size={16} /> Slot
                  </Button>
                ) : null}
              </div>
            }
          />
          {schedules.loading ? (
            <LoadingBlock />
          ) : schedules.error ? (
            <div className="card-body">
              <Alert tone="error">{schedules.error}</Alert>
            </div>
          ) : schedules.results.length === 0 ? (
            <EmptyState title="No schedule slots" />
          ) : (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Zone</th>
                    <th>Day</th>
                    <th>Window</th>
                    <th className="right">Allocated</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {schedules.results.map((schedule: any) => (
                    <tr key={schedule.id}>
                      <td>
                        <div className="strong">{schedule.zone_name}</div>
                        <div className="tiny faint mono">{schedule.zone_code}</div>
                      </td>
                      <td>{DAYS[schedule.day_of_week]}</td>
                      <td className="mono">
                        {schedule.start_time?.slice(0, 5)}–{schedule.end_time?.slice(0, 5)}
                      </td>
                      <td className="right mono">
                        {schedule.allocated_m3 ? `${fmtNumber(schedule.allocated_m3, 0)} m³` : "—"}
                      </td>
                      <td>
                        <Badge tone={schedule.is_active ? "success" : "neutral"}>
                          {schedule.is_active ? "Active" : "Inactive"}
                        </Badge>
                      </td>
                      <td>
                        <div className="actions" style={{ justifyContent: "flex-end" }}>
                          {canEdit ? (
                            <Button size="sm" variant="ghost" onClick={() => openSchedule(schedule)}>
                              <Pencil size={14} />
                            </Button>
                          ) : null}
                          {canDelete ? (
                            <Button size="sm" variant="danger" onClick={() => deleteSchedule(schedule)}>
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

      {tab === "records" ? (
        <Card>
          <CardHead
            title="Daily supply records"
            actions={
              <div className="toolbar">
                <Select value={recordDays} onChange={(e) => setRecordDays(e.target.value)}>
                  <option value="7">7 days</option>
                  <option value="30">30 days</option>
                  <option value="90">90 days</option>
                </Select>
                <Select value={recordZone} onChange={(e) => setRecordZone(e.target.value)}>
                  <option value="ALL">All zones</option>
                  {zones.results.map((zone) => (
                    <option key={zone.id} value={zone.id}>
                      {zone.name}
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
            <EmptyState title="No supply records" />
          ) : (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Zone</th>
                    <th>Date</th>
                    <th className="right">Allocated</th>
                    <th className="right">Supplied</th>
                    <th className="right">Coverage</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {records.results.map((record: any) => {
                    const allocated = Number(record.allocated_m3);
                    const supplied = Number(record.supplied_m3);
                    const coverage = allocated ? (supplied / allocated) * 100 : 0;
                    return (
                      <tr key={record.id}>
                        <td>
                          <div className="strong">{record.zone_name}</div>
                          <div className="tiny faint mono">{record.zone_code}</div>
                        </td>
                        <td className="nowrap">{fmtDate(record.record_date)}</td>
                        <td className="right mono">{fmtNumber(allocated, 0)} m³</td>
                        <td className="right mono">{fmtNumber(supplied, 0)} m³</td>
                        <td className="right mono">{fmtNumber(coverage, 1)}%</td>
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
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : null}

      {tab === "interruptions" ? (
        <Card>
          <CardHead
            title="Supply interruptions"
            actions={
              <div className="toolbar">
                <Select value={interruptionZone} onChange={(e) => setInterruptionZone(e.target.value)}>
                  <option value="ALL">All zones</option>
                  {zones.results.map((zone) => (
                    <option key={zone.id} value={zone.id}>
                      {zone.name}
                    </option>
                  ))}
                </Select>
                <Select value={interruptionStatus} onChange={(e) => setInterruptionStatus(e.target.value)}>
                  <option value="ALL">All statuses</option>
                  {INTERRUPTION_STATUSES.map((item) => (
                    <option key={item} value={item}>
                      {titleCase(item)}
                    </option>
                  ))}
                </Select>
                {canEdit ? (
                  <Button variant="primary" onClick={() => openInterruption()}>
                    <Plus size={16} /> Interruption
                  </Button>
                ) : null}
              </div>
            }
          />
          {interruptions.loading ? (
            <LoadingBlock />
          ) : interruptions.error ? (
            <div className="card-body">
              <Alert tone="error">{interruptions.error}</Alert>
            </div>
          ) : interruptions.results.length === 0 ? (
            <EmptyState title="No interruptions recorded" />
          ) : (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Zone</th>
                    <th>Reason</th>
                    <th>Start</th>
                    <th>Severity</th>
                    <th className="right">Affected</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {interruptions.results.map((item: any) => (
                    <tr key={item.id}>
                      <td>
                        <div className="strong">{item.zone_name}</div>
                        <div className="tiny faint mono">{item.zone_code}</div>
                      </td>
                      <td className="small" style={{ maxWidth: 220 }}>{item.reason}</td>
                      <td className="nowrap small">{fmtDateTime(item.start_time)}</td>
                      <td>
                        <Badge tone={item.severity === "CRITICAL" || item.severity === "HIGH" ? "danger" : item.severity === "MEDIUM" ? "warning" : "info"}>
                          {titleCase(item.severity)}
                        </Badge>
                      </td>
                      <td className="right mono">{fmtNumber(item.estimated_affected_population, 0)}</td>
                      <td>
                        <Badge tone={item.status === "RESOLVED" ? "success" : item.status === "ONGOING" ? "danger" : "warning"}>
                          {titleCase(item.status)}
                        </Badge>
                      </td>
                      <td>
                        <div className="actions" style={{ justifyContent: "flex-end" }}>
                          {canEdit && item.status !== "RESOLVED" ? (
                            <Button size="sm" variant="ghost" onClick={() => resolveInterruption(item)}>
                              Resolve
                            </Button>
                          ) : null}
                          {canEdit ? (
                            <Button size="sm" variant="ghost" onClick={() => openInterruption(item)}>
                              <Pencil size={14} />
                            </Button>
                          ) : null}
                          {canDelete ? (
                            <Button size="sm" variant="danger" onClick={() => deleteInterruption(item)}>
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
        open={zoneModal}
        onClose={() => setZoneModal(false)}
        title={zoneEditing ? `Edit ${zoneEditing.name}` : "New distribution zone"}
        footer={
          <>
            <Button variant="ghost" type="button" onClick={() => setZoneModal(false)}>Cancel</Button>
            <Button variant="primary" type="submit" form="zone-form" disabled={zoneSaving}>
              {zoneSaving ? "Saving…" : "Save"}
            </Button>
          </>
        }
      >
        <form id="zone-form" onSubmit={saveZone}>
          {zoneError ? <Alert tone="error">{zoneError}</Alert> : null}
          <div className="form-grid cols-2 mt">
            <Field label="Name">
              <Input value={zoneForm.name} onChange={(e) => setZoneForm({ ...zoneForm, name: e.target.value })} required />
            </Field>
            <Field label="Code">
              <Input value={zoneForm.code} onChange={(e) => setZoneForm({ ...zoneForm, code: e.target.value })} required />
            </Field>
            <Field label="Region">
              <Input value={zoneForm.region} onChange={(e) => setZoneForm({ ...zoneForm, region: e.target.value })} />
            </Field>
            <Field label="Source">
              <Select value={zoneForm.source} onChange={(e) => setZoneForm({ ...zoneForm, source: e.target.value })}>
                <option value="">No linked source</option>
                {sources.results.map((source) => (
                  <option key={source.id} value={source.id}>{source.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Population served">
              <Input
                type="number"
                min="0"
                value={zoneForm.population_served}
                onChange={(e) => setZoneForm({ ...zoneForm, population_served: e.target.value })}
              />
            </Field>
            <Field label="Status">
              <Select value={zoneForm.status} onChange={(e) => setZoneForm({ ...zoneForm, status: e.target.value })}>
                {ZONE_STATUSES.map((item) => (
                  <option key={item} value={item}>{titleCase(item)}</option>
                ))}
              </Select>
            </Field>
            <Field label="Description" full>
              <Textarea value={zoneForm.description} onChange={(e) => setZoneForm({ ...zoneForm, description: e.target.value })} />
            </Field>
          </div>
        </form>
      </Modal>

      <Modal
        open={scheduleModal}
        onClose={() => setScheduleModal(false)}
        title={scheduleEditing ? "Edit schedule slot" : "New schedule slot"}
        footer={
          <>
            <Button variant="ghost" type="button" onClick={() => setScheduleModal(false)}>Cancel</Button>
            <Button variant="primary" type="submit" form="schedule-form" disabled={scheduleSaving}>
              {scheduleSaving ? "Saving…" : "Save"}
            </Button>
          </>
        }
      >
        <form id="schedule-form" onSubmit={saveSchedule}>
          {scheduleError ? <Alert tone="error">{scheduleError}</Alert> : null}
          <div className="form-grid cols-2 mt">
            <Field label="Zone" full>
              <Select value={scheduleForm.zone} onChange={(e) => setScheduleForm({ ...scheduleForm, zone: e.target.value })} required>
                <option value="">Select zone…</option>
                {zones.results.map((zone) => (
                  <option key={zone.id} value={zone.id}>{zone.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Day">
              <Select
                value={scheduleForm.day_of_week}
                onChange={(e) => setScheduleForm({ ...scheduleForm, day_of_week: e.target.value })}
              >
                {DAYS.map((day, index) => (
                  <option key={day} value={index}>{day}</option>
                ))}
              </Select>
            </Field>
            <Field label="Status">
              <Select
                value={scheduleForm.is_active ? "active" : "inactive"}
                onChange={(e) => setScheduleForm({ ...scheduleForm, is_active: e.target.value === "active" })}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </Select>
            </Field>
            <Field label="Start time">
              <Input
                type="time"
                value={scheduleForm.start_time}
                onChange={(e) => setScheduleForm({ ...scheduleForm, start_time: e.target.value })}
                required
              />
            </Field>
            <Field label="End time">
              <Input
                type="time"
                value={scheduleForm.end_time}
                onChange={(e) => setScheduleForm({ ...scheduleForm, end_time: e.target.value })}
                required
              />
            </Field>
            <Field label="Allocated (m³)">
              <Input
                type="number"
                step="any"
                min="0"
                value={scheduleForm.allocated_m3}
                onChange={(e) => setScheduleForm({ ...scheduleForm, allocated_m3: e.target.value })}
              />
            </Field>
          </div>
        </form>
      </Modal>

      <Modal
        open={recordModal}
        onClose={() => setRecordModal(false)}
        title={recordEditing ? "Edit supply record" : "New supply record"}
        footer={
          <>
            <Button variant="ghost" type="button" onClick={() => setRecordModal(false)}>Cancel</Button>
            <Button variant="primary" type="submit" form="record-form" disabled={recordSaving}>
              {recordSaving ? "Saving…" : "Save"}
            </Button>
          </>
        }
      >
        <form id="record-form" onSubmit={saveRecord}>
          {recordError ? <Alert tone="error">{recordError}</Alert> : null}
          <div className="form-grid cols-2 mt">
            <Field label="Zone" full>
              <Select value={recordForm.zone} onChange={(e) => setRecordForm({ ...recordForm, zone: e.target.value })} required>
                <option value="">Select zone…</option>
                {zones.results.map((zone) => (
                  <option key={zone.id} value={zone.id}>{zone.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Source">
              <Select value={recordForm.source} onChange={(e) => setRecordForm({ ...recordForm, source: e.target.value })}>
                <option value="">Inherit from zone</option>
                {sources.results.map((source) => (
                  <option key={source.id} value={source.id}>{source.name}</option>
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
            <Field label="Allocated (m³)">
              <Input
                type="number"
                step="any"
                min="0"
                value={recordForm.allocated_m3}
                onChange={(e) => setRecordForm({ ...recordForm, allocated_m3: e.target.value })}
                required
              />
            </Field>
            <Field label="Supplied (m³)">
              <Input
                type="number"
                step="any"
                min="0"
                value={recordForm.supplied_m3}
                onChange={(e) => setRecordForm({ ...recordForm, supplied_m3: e.target.value })}
                required
              />
            </Field>
            <Field label="Origin">
              <Select value={recordForm.origin} onChange={(e) => setRecordForm({ ...recordForm, origin: e.target.value })}>
                {ORIGINS.map((origin) => (
                  <option key={origin.value} value={origin.value}>{origin.label}</option>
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
        open={interruptionModal}
        onClose={() => setInterruptionModal(false)}
        title={interruptionEditing ? "Edit interruption" : "Log interruption"}
        wide
        footer={
          <>
            <Button variant="ghost" type="button" onClick={() => setInterruptionModal(false)}>Cancel</Button>
            <Button variant="primary" type="submit" form="interruption-form" disabled={interruptionSaving}>
              {interruptionSaving ? "Saving…" : "Save"}
            </Button>
          </>
        }
      >
        <form id="interruption-form" onSubmit={saveInterruption}>
          {interruptionError ? <Alert tone="error">{interruptionError}</Alert> : null}
          <div className="form-grid cols-3 mt">
            <Field label="Zone">
              <Select
                value={interruptionForm.zone}
                onChange={(e) => setInterruptionForm({ ...interruptionForm, zone: e.target.value })}
                required
              >
                <option value="">Select zone…</option>
                {zones.results.map((zone) => (
                  <option key={zone.id} value={zone.id}>{zone.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Severity">
              <Select
                value={interruptionForm.severity}
                onChange={(e) => setInterruptionForm({ ...interruptionForm, severity: e.target.value })}
              >
                {RISK_LEVELS.map((item) => (
                  <option key={item} value={item}>{titleCase(item)}</option>
                ))}
              </Select>
            </Field>
            <Field label="Status">
              <Select
                value={interruptionForm.status}
                onChange={(e) => setInterruptionForm({ ...interruptionForm, status: e.target.value })}
              >
                {INTERRUPTION_STATUSES.map((item) => (
                  <option key={item} value={item}>{titleCase(item)}</option>
                ))}
              </Select>
            </Field>
            <Field label="Start">
              <Input
                type="datetime-local"
                value={interruptionForm.start_time}
                onChange={(e) => setInterruptionForm({ ...interruptionForm, start_time: e.target.value })}
                required
              />
            </Field>
            <Field label="End (optional)">
              <Input
                type="datetime-local"
                value={interruptionForm.end_time}
                onChange={(e) => setInterruptionForm({ ...interruptionForm, end_time: e.target.value })}
              />
            </Field>
            <Field label="Affected population">
              <Input
                type="number"
                min="0"
                value={interruptionForm.estimated_affected_population}
                onChange={(e) =>
                  setInterruptionForm({ ...interruptionForm, estimated_affected_population: e.target.value })
                }
              />
            </Field>
            <Field label="Reason" full>
              <Textarea
                value={interruptionForm.reason}
                onChange={(e) => setInterruptionForm({ ...interruptionForm, reason: e.target.value })}
                required
              />
            </Field>
            <Field label="Notes" full>
              <Textarea
                value={interruptionForm.notes}
                onChange={(e) => setInterruptionForm({ ...interruptionForm, notes: e.target.value })}
              />
            </Field>
          </div>
        </form>
      </Modal>
    </>
  );
}
