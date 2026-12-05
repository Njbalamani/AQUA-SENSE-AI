import { useMemo, useState, type FormEvent } from "react";
import { BellRing, CheckCheck, MailOpen } from "lucide-react";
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
  Select,
  Tabs,
  Textarea,
} from "../components/ui";
import { api, apiUrl, getErrorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { ADMIN_ROLES, SEVERITIES, severityTone } from "../lib/constants";
import { useList } from "../lib/hooks";
import { fmtDateTime, titleCase } from "../lib/format";

const NOTIFICATION_TYPES = [
  { value: "QUALITY", label: "Water quality" },
  { value: "CONSUMPTION", label: "Abnormal consumption" },
  { value: "RESERVOIR", label: "Reservoir level" },
  { value: "RISK", label: "Contamination risk" },
  { value: "DISTRIBUTION", label: "Distribution interruption" },
  { value: "FORECAST", label: "Demand forecast" },
  { value: "SYSTEM", label: "System" },
];

export function NotificationsPage() {
  const { hasRole } = useAuth();
  const canBroadcast = hasRole(ADMIN_ROLES);

  const [tab, setTab] = useState<"all" | "unread">("all");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [severityFilter, setSeverityFilter] = useState("ALL");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const url = useMemo(
    () =>
      apiUrl("/notifications/", {
        page_size: 100,
        notification_type: typeFilter,
        severity: severityFilter,
        is_read: tab === "unread" ? "false" : "ALL",
        ordering: "-created_at",
      }),
    [tab, typeFilter, severityFilter],
  );
  const { results, loading, error: listError, refetch } = useList<any>(url);

  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [broadcastForm, setBroadcastForm] = useState({
    title: "",
    message: "",
    notification_type: "SYSTEM",
    severity: "INFO",
    channel: "IN_APP",
  });
  const [sending, setSending] = useState(false);
  const [broadcastError, setBroadcastError] = useState<string | null>(null);

  async function markRead(notification: any) {
    if (notification.is_read) return;
    try {
      await api.post(`/notifications/${notification.id}/mark_read/`);
      refetch();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  async function markAll() {
    try {
      const { data } = await api.post("/notifications/mark_all_read/");
      setNotice(`Marked ${data.updated ?? 0} notification(s) as read.`);
      refetch();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  async function sendBroadcast(event: FormEvent) {
    event.preventDefault();
    setSending(true);
    setBroadcastError(null);
    try {
      const { data } = await api.post("/notifications/broadcast/", broadcastForm);
      setBroadcastOpen(false);
      setNotice(`${data.detail} (${data.recipients ?? 0} recipients)`);
      setBroadcastForm({ title: "", message: "", notification_type: "SYSTEM", severity: "INFO", channel: "IN_APP" });
      refetch();
    } catch (err) {
      setBroadcastError(getErrorMessage(err));
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <PageHead
        title="Notifications"
        subtitle="Quality, risk, reservoir and distribution alerts across the platform."
        actions={
          <>
            <Tabs<"all" | "unread">
              value={tab}
              onChange={setTab}
              tabs={[
                { value: "all", label: "All" },
                { value: "unread", label: "Unread" },
              ]}
            />
            <Button onClick={markAll}>
              <CheckCheck size={16} /> Mark all read
            </Button>
            {canBroadcast ? (
              <Button variant="primary" onClick={() => setBroadcastOpen(true)}>
                <BellRing size={16} /> Broadcast
              </Button>
            ) : null}
          </>
        }
      />

      {notice ? <Alert tone="success">{notice}</Alert> : null}
      {error ? <Alert tone="error">{error}</Alert> : null}

      <Card>
        <div className="card-head">
          <div className="toolbar">
            <Select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>
              <option value="ALL">All types</option>
              {NOTIFICATION_TYPES.map((type) => (
                <option key={type.value} value={type.value}>{type.label}</option>
              ))}
            </Select>
            <Select value={severityFilter} onChange={(event) => setSeverityFilter(event.target.value)}>
              <option value="ALL">All severities</option>
              {SEVERITIES.map((severity) => (
                <option key={severity} value={severity}>{titleCase(severity)}</option>
              ))}
            </Select>
          </div>
          <span className="small faint">{results.length} notifications</span>
        </div>
        {loading ? (
          <LoadingBlock />
        ) : listError ? (
          <div className="card-body">
            <Alert tone="error">{listError}</Alert>
          </div>
        ) : results.length === 0 ? (
          <EmptyState title="No notifications" hint="Alerts generated by monitoring and ML will appear here." />
        ) : (
          <ul className="notice-list">
            {results.map((notification: any) => (
              <li
                key={notification.id}
                className={`notice-item${notification.is_read ? "" : " unread"}`}
                onClick={() => markRead(notification)}
              >
                <div className="row between wrap" style={{ gap: 8 }}>
                  <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                    <Badge tone={severityTone(notification.severity)}>{titleCase(notification.severity)}</Badge>
                    <span className="small faint">{titleCase(notification.notification_type)}</span>
                  </div>
                  <span className="tiny faint">{fmtDateTime(notification.created_at)}</span>
                </div>
                <div className="strong" style={{ marginTop: 6 }}>{notification.title}</div>
                <div className="small" style={{ color: "var(--text-muted)", marginTop: 4 }}>{notification.message}</div>
                {!notification.is_read ? (
                  <div className="tiny accent" style={{ marginTop: 6 }}>
                    <MailOpen size={12} /> Click to mark as read
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Modal
        open={broadcastOpen}
        onClose={() => setBroadcastOpen(false)}
        title="Broadcast notification"
        footer={
          <>
            <Button variant="ghost" type="button" onClick={() => setBroadcastOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit" form="broadcast-form" disabled={sending}>
              {sending ? "Sending…" : "Send broadcast"}
            </Button>
          </>
        }
      >
        <form id="broadcast-form" onSubmit={sendBroadcast}>
          {broadcastError ? <Alert tone="error">{broadcastError}</Alert> : null}
          <div className="form-grid cols-2 mt">
            <Field label="Title" full>
              <Input
                value={broadcastForm.title}
                onChange={(e) => setBroadcastForm({ ...broadcastForm, title: e.target.value })}
                required
              />
            </Field>
            <Field label="Type">
              <Select
                value={broadcastForm.notification_type}
                onChange={(e) => setBroadcastForm({ ...broadcastForm, notification_type: e.target.value })}
              >
                {NOTIFICATION_TYPES.map((type) => (
                  <option key={type.value} value={type.value}>{type.label}</option>
                ))}
              </Select>
            </Field>
            <Field label="Severity">
              <Select
                value={broadcastForm.severity}
                onChange={(e) => setBroadcastForm({ ...broadcastForm, severity: e.target.value })}
              >
                {SEVERITIES.map((severity) => (
                  <option key={severity} value={severity}>{titleCase(severity)}</option>
                ))}
              </Select>
            </Field>
            <Field label="Channel">
              <Select
                value={broadcastForm.channel}
                onChange={(e) => setBroadcastForm({ ...broadcastForm, channel: e.target.value })}
              >
                <option value="IN_APP">In-app</option>
                <option value="EMAIL">Email</option>
                <option value="BOTH">Both</option>
              </Select>
            </Field>
            <Field label="Message" full>
              <Textarea
                value={broadcastForm.message}
                onChange={(e) => setBroadcastForm({ ...broadcastForm, message: e.target.value })}
                required
                rows={4}
              />
            </Field>
          </div>
        </form>
      </Modal>
    </>
  );
}
