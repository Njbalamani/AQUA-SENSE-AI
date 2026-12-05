import { useMemo, useState, type FormEvent } from "react";
import { Pencil, Plus, ShieldAlert, Trash2 } from "lucide-react";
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
} from "../components/ui";
import { api, apiUrl, getErrorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { ROLE_LABELS } from "../lib/constants";
import { useList } from "../lib/hooks";
import { fmtDate, fmtDateTime, titleCase } from "../lib/format";

interface AdminUser {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  full_name: string;
  role: string;
  role_display: string;
  phone: string;
  organization: string;
  is_active: boolean;
  is_staff: boolean;
  date_joined: string;
  last_login: string | null;
}

const ROLES = Object.keys(ROLE_LABELS);

const EMPTY = {
  username: "",
  email: "",
  first_name: "",
  last_name: "",
  role: "FIELD_OPERATOR",
  phone: "",
  organization: "",
  is_active: true,
  is_staff: false,
  password: "",
};

export function UsersPage() {
  const { user, hasRole } = useAuth();
  const isAdmin = hasRole(["SUPER_ADMIN", "DEPT_ADMIN"]);

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [activeFilter, setActiveFilter] = useState("ALL");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const url = useMemo(
    () => apiUrl("/users/directory/", { page_size: 200, search, role: roleFilter, ordering: "username" }),
    [search, roleFilter],
  );
  const { results, loading, error: listError, refetch } = useList<AdminUser>(
    isAdmin ? url : null,
  );

  const filtered = useMemo(() => {
    if (activeFilter === "ALL") return results;
    const wantActive = activeFilter === "active";
    return results.filter((item) => item.is_active === wantActive);
  }, [results, activeFilter]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  function openUser(target?: AdminUser) {
    setEditing(target ?? null);
    setForm(
      target
        ? {
            username: target.username,
            email: target.email,
            first_name: target.first_name,
            last_name: target.last_name,
            role: target.role,
            phone: target.phone,
            organization: target.organization,
            is_active: target.is_active,
            is_staff: target.is_staff,
            password: "",
          }
        : EMPTY,
    );
    setFormError(null);
    setModalOpen(true);
  }

  async function saveUser(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFormError(null);
    const payload: Record<string, unknown> = { ...form };
    if (!form.password) delete payload.password;
    try {
      if (editing) {
        await api.patch(`/users/directory/${editing.id}/`, payload);
      } else {
        await api.post("/users/directory/", payload);
      }
      setModalOpen(false);
      setNotice(editing ? "User updated." : "User created.");
      refetch();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function deleteUser(target: AdminUser) {
    if (target.id === user?.id) {
      setError("You cannot delete your own account.");
      return;
    }
    if (!window.confirm(`Delete user ${target.username}? This cannot be undone.`)) return;
    try {
      await api.delete(`/users/directory/${target.id}/`);
      setNotice(`Deleted ${target.username}.`);
      refetch();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  if (!isAdmin) {
    return (
      <>
        <PageHead title="Users" subtitle="User administration" />
        <Card>
          <EmptyState
            title="Administrator access required"
            hint="Only super administrators and department administrators can manage users."
          />
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHead
        title="Users"
        subtitle="Manage accounts, roles and access across the platform."
        actions={
          <Button variant="primary" onClick={() => openUser()}>
            <Plus size={16} /> New user
          </Button>
        }
      />

      {notice ? <Alert tone="success">{notice}</Alert> : null}
      {error ? <Alert tone="error">{error}</Alert> : null}

      <Card>
        <CardHead
          title="User directory"
          subtitle={`${filtered.length} of ${results.length} users`}
          actions={
            <div className="toolbar">
              <SearchInput value={search} onChange={setSearch} placeholder="Search username, email…" />
              <Select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)}>
                <option value="ALL">All roles</option>
                {ROLES.map((role) => (
                  <option key={role} value={role}>{ROLE_LABELS[role]}</option>
                ))}
              </Select>
              <Select value={activeFilter} onChange={(event) => setActiveFilter(event.target.value)}>
                <option value="ALL">All statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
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
        ) : filtered.length === 0 ? (
          <EmptyState title="No users found" />
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Joined</th>
                  <th>Last login</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div className="strong">{item.full_name || item.username}</div>
                      <div className="tiny faint mono">@{item.username}{item.id === user?.id ? " · you" : ""}</div>
                    </td>
                    <td className="small">{item.email || "—"}</td>
                    <td>
                      <Badge tone={item.role === "SUPER_ADMIN" ? "danger" : item.role === "DEPT_ADMIN" ? "warning" : "info"}>
                        {item.role_display || ROLE_LABELS[item.role]}
                      </Badge>
                    </td>
                    <td>
                      <div className="row" style={{ gap: 4, flexWrap: "wrap" }}>
                        <Badge tone={item.is_active ? "success" : "neutral"}>{item.is_active ? "Active" : "Inactive"}</Badge>
                        {item.is_staff ? <Badge tone="neutral">Staff</Badge> : null}
                      </div>
                    </td>
                    <td className="nowrap small">{fmtDate(item.date_joined)}</td>
                    <td className="nowrap small">{item.last_login ? fmtDateTime(item.last_login) : "—"}</td>
                    <td>
                      <div className="actions" style={{ justifyContent: "flex-end" }}>
                        <Button size="sm" variant="ghost" onClick={() => openUser(item)}>
                          <Pencil size={14} />
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => deleteUser(item)}
                          disabled={item.id === user?.id}
                        >
                          <Trash2 size={14} />
                        </Button>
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
        title={editing ? `Edit ${editing.username}` : "Create user"}
        wide
        footer={
          <>
            <Button variant="ghost" type="button" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit" form="user-form" disabled={saving}>
              {saving ? "Saving…" : editing ? "Save changes" : "Create user"}
            </Button>
          </>
        }
      >
        <form id="user-form" onSubmit={saveUser}>
          {formError ? <Alert tone="error">{formError}</Alert> : null}
          <div className="form-grid cols-3 mt">
            <Field label="Username">
              <Input
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                required
                autoComplete="off"
              />
            </Field>
            <Field label="Email">
              <Input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                required
              />
            </Field>
            <Field label="Role">
              <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                {ROLES.map((role) => (
                  <option key={role} value={role}>{ROLE_LABELS[role]}</option>
                ))}
              </Select>
            </Field>
            <Field label="First name">
              <Input value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} />
            </Field>
            <Field label="Last name">
              <Input value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} />
            </Field>
            <Field label="Phone">
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </Field>
            <Field label="Organization">
              <Input value={form.organization} onChange={(e) => setForm({ ...form, organization: e.target.value })} />
            </Field>
            <Field label={editing ? "New password (optional)" : "Password"}>
              <Input
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                required={!editing}
                minLength={form.password ? 8 : undefined}
                autoComplete="new-password"
              />
            </Field>
            <Field label="Account status">
              <Select
                value={form.is_active ? "active" : "inactive"}
                onChange={(e) => setForm({ ...form, is_active: e.target.value === "active" })}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </Select>
            </Field>
            <Field label="Django staff access">
              <Select
                value={form.is_staff ? "yes" : "no"}
                onChange={(e) => setForm({ ...form, is_staff: e.target.value === "yes" })}
              >
                <option value="no">No</option>
                <option value="yes">Yes</option>
              </Select>
            </Field>
          </div>
          <p className="small faint mt">
            {editing
              ? "Leave the password blank to keep the current password."
              : "Passwords must satisfy Django's configured validators (minimum 8 characters)."}
          </p>
        </form>
      </Modal>

      {results.some((item) => !item.is_active) ? (
        <div className="row mt" style={{ gap: 6 }}>
          <ShieldAlert size={14} className="faint" />
          <span className="tiny faint">Inactive users cannot authenticate. Staff access enables the Django admin.</span>
        </div>
      ) : null}
    </>
  );
}
