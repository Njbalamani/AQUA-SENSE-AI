import { useMemo, useState } from "react";
import { ScrollText } from "lucide-react";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHead,
  EmptyState,
  LoadingBlock,
  Modal,
  PageHead,
  Select,
} from "../components/ui";
import { apiUrl } from "../lib/api";
import { useAuth } from "../lib/auth";
import { ADMIN_ROLES } from "../lib/constants";
import { useList } from "../lib/hooks";
import { fmtDateTime, titleCase } from "../lib/format";
import type { User } from "../lib/types";

const ACTIONS = ["LOGIN", "LOGOUT", "CREATE", "UPDATE", "DELETE", "PREDICT", "TRAIN", "ALERT", "OTHER"];

const ENTITY_TYPES = [
  "WaterSource",
  "WaterSample",
  "QualityMeasurement",
  "QualityPrediction",
  "ContaminationRiskPrediction",
  "Consumer",
  "ConsumptionRecord",
  "ConsumptionAnomaly",
  "Reservoir",
  "ReservoirLevelRecord",
  "DistributionZone",
  "SupplySchedule",
  "DistributionRecord",
  "SupplyInterruption",
  "DemandForecast",
  "MLModel",
  "Notification",
  "User",
];

function actionTone(action: string): string {
  if (action === "CREATE") return "success";
  if (action === "DELETE") return "danger";
  if (action === "UPDATE" || action === "ALERT") return "warning";
  if (action === "PREDICT" || action === "TRAIN") return "info";
  return "neutral";
}

export function AuditPage() {
  const { hasRole } = useAuth();
  const isAdmin = hasRole(ADMIN_ROLES);

  const [action, setAction] = useState("ALL");
  const [entityType, setEntityType] = useState("ALL");
  const [userFilter, setUserFilter] = useState("ALL");
  const [days, setDays] = useState("30");
  const [selected, setSelected] = useState<any>(null);

  const users = useList<User>(
    isAdmin ? apiUrl("/users/directory/", { page_size: 200, ordering: "username" }) : null,
  );

  const url = useMemo(() => {
    const from = new Date(Date.now() - Number(days) * 86400000).toISOString().slice(0, 10);
    return apiUrl("/audit/", {
      page_size: 200,
      action,
      entity_type: entityType,
      user: isAdmin ? userFilter : "ALL",
      from,
      ordering: "-created_at",
    });
  }, [action, entityType, userFilter, days, isAdmin]);

  const { results, loading, error } = useList<any>(url);

  return (
    <>
      <PageHead
        title="Audit trail"
        subtitle={
          isAdmin
            ? "All platform activity, including logins, record changes, predictions and alerts."
            : "Your activity history across the platform."
        }
      />

      <Card>
        <CardHead
          title="Activity log"
          subtitle={`${results.length} entries${results.length === 200 ? " (most recent 200)" : ""}`}
          actions={
            <div className="toolbar">
              <Select value={days} onChange={(event) => setDays(event.target.value)}>
                <option value="7">7 days</option>
                <option value="30">30 days</option>
                <option value="90">90 days</option>
                <option value="365">1 year</option>
              </Select>
              <Select value={action} onChange={(event) => setAction(event.target.value)}>
                <option value="ALL">All actions</option>
                {ACTIONS.map((item) => (
                  <option key={item} value={item}>{titleCase(item)}</option>
                ))}
              </Select>
              <Select value={entityType} onChange={(event) => setEntityType(event.target.value)}>
                <option value="ALL">All entities</option>
                {ENTITY_TYPES.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </Select>
              {isAdmin ? (
                <Select value={userFilter} onChange={(event) => setUserFilter(event.target.value)}>
                  <option value="ALL">All users</option>
                  {users.results.map((user) => (
                    <option key={user.id} value={user.id}>{user.username}</option>
                  ))}
                </Select>
              ) : null}
            </div>
          }
        />
        {loading ? (
          <LoadingBlock />
        ) : error ? (
          <div className="card-body">
            <Alert tone="error">{error}</Alert>
          </div>
        ) : results.length === 0 ? (
          <EmptyState title="No activity found" />
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>When</th>
                  <th>User</th>
                  <th>Action</th>
                  <th>Entity</th>
                  <th>Description</th>
                  <th>IP</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {results.map((log: any) => (
                  <tr key={log.id}>
                    <td className="nowrap small">{fmtDateTime(log.created_at)}</td>
                    <td>
                      <div className="strong">{log.username || "system"}</div>
                      <div className="tiny faint">{log.role ? titleCase(log.role) : ""}</div>
                    </td>
                    <td>
                      <Badge tone={actionTone(log.action)}>{titleCase(log.action)}</Badge>
                    </td>
                    <td className="small">
                      {log.entity_type || "—"}
                      {log.entity_id ? <span className="faint"> #{log.entity_id}</span> : null}
                    </td>
                    <td className="small" style={{ maxWidth: 380 }}>{log.description || "—"}</td>
                    <td className="small mono">{log.ip_address || "—"}</td>
                    <td>
                      {log.metadata && Object.keys(log.metadata).length ? (
                        <Button size="sm" variant="ghost" onClick={() => setSelected(log)}>
                          <ScrollText size={14} />
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title="Activity details"
        footer={
          <Button variant="ghost" onClick={() => setSelected(null)}>
            Close
          </Button>
        }
      >
        {selected ? (
          <>
            <div className="grid-3">
              <div className="kv">
                <span className="k">Action</span>
                <span className="v">{titleCase(selected.action)}</span>
              </div>
              <div className="kv">
                <span className="k">Entity</span>
                <span className="v small">{selected.entity_type || "—"} {selected.entity_id ? `#${selected.entity_id}` : ""}</span>
              </div>
              <div className="kv">
                <span className="k">When</span>
                <span className="v small">{fmtDateTime(selected.created_at)}</span>
              </div>
            </div>
            <p className="small mt">{selected.description}</p>
            <pre className="code-block">{JSON.stringify(selected.metadata, null, 2)}</pre>
          </>
        ) : null}
      </Modal>
    </>
  );
}
