import { useEffect, useState, type FormEvent } from "react";
import { KeyRound, Save, UserRound } from "lucide-react";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHead,
  Field,
  Input,
  LoadingBlock,
  PageHead,
  Select,
  Textarea,
} from "../components/ui";
import { api, getErrorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { ROLE_LABELS } from "../lib/constants";
import { useApi } from "../lib/hooks";
import { fmtDateTime } from "../lib/format";

const TIMEZONES = [
  "UTC",
  "Africa/Accra",
  "Africa/Lagos",
  "Africa/Nairobi",
  "Africa/Johannesburg",
  "Europe/London",
  "Europe/Paris",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "Asia/Dubai",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Australia/Sydney",
];

const EMPTY_ACCOUNT = {
  first_name: "",
  last_name: "",
  email: "",
  phone: "",
  organization: "",
};

const EMPTY_PROFILE = {
  job_title: "",
  department: "",
  bio: "",
  avatar_url: "",
  timezone: "UTC",
  notify_email: true,
};

export function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const me = useApi<any>("/auth/me/");
  const profile = useApi<any>("/users/profile/");

  const [account, setAccount] = useState(EMPTY_ACCOUNT);
  const [details, setDetails] = useState(EMPTY_PROFILE);
  const [accountSaving, setAccountSaving] = useState(false);
  const [detailsSaving, setDetailsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [passwords, setPasswords] = useState({ old_password: "", new_password: "", confirm: "" });
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  useEffect(() => {
    if (me.data) {
      setAccount({
        first_name: me.data.first_name ?? "",
        last_name: me.data.last_name ?? "",
        email: me.data.email ?? "",
        phone: me.data.phone ?? "",
        organization: me.data.organization ?? "",
      });
    }
  }, [me.data]);

  useEffect(() => {
    if (profile.data) {
      setDetails({
        job_title: profile.data.job_title ?? "",
        department: profile.data.department ?? "",
        bio: profile.data.bio ?? "",
        avatar_url: profile.data.avatar_url ?? "",
        timezone: profile.data.timezone || "UTC",
        notify_email: !!profile.data.notify_email,
      });
    }
  }, [profile.data]);

  async function saveAccount(event: FormEvent) {
    event.preventDefault();
    setAccountSaving(true);
    setError(null);
    setNotice(null);
    try {
      await api.patch("/auth/me/", account);
      setNotice("Account details updated.");
      me.refetch();
      refreshUser();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setAccountSaving(false);
    }
  }

  async function saveDetails(event: FormEvent) {
    event.preventDefault();
    setDetailsSaving(true);
    setError(null);
    setNotice(null);
    try {
      await api.patch("/users/profile/", details);
      setNotice("Profile preferences updated.");
      profile.refetch();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setDetailsSaving(false);
    }
  }

  async function changePassword(event: FormEvent) {
    event.preventDefault();
    setPasswordError(null);
    if (passwords.new_password !== passwords.confirm) {
      setPasswordError("New passwords do not match.");
      return;
    }
    setPasswordSaving(true);
    try {
      await api.post("/auth/change-password/", {
        old_password: passwords.old_password,
        new_password: passwords.new_password,
      });
      setPasswords({ old_password: "", new_password: "", confirm: "" });
      setNotice("Password changed successfully.");
    } catch (err) {
      setPasswordError(getErrorMessage(err));
    } finally {
      setPasswordSaving(false);
    }
  }

  const displayUser = me.data ?? user;

  return (
    <>
      <PageHead title="Profile" subtitle="Manage your account details, preferences and password." />

      {notice ? <Alert tone="success">{notice}</Alert> : null}
      {error ? <Alert tone="error">{error}</Alert> : null}

      <Card>
        <div className="card-body row between wrap">
          <div className="row" style={{ gap: 14 }}>
            <div className="avatar-lg">{(displayUser?.username || "?").slice(0, 2).toUpperCase()}</div>
            <div>
              <div className="strong" style={{ fontSize: "1.15rem" }}>{displayUser?.full_name || displayUser?.username}</div>
              <div className="small faint">{displayUser?.email}</div>
              <div className="row mt" style={{ gap: 6 }}>
                <Badge tone="info">{displayUser?.role_display || ROLE_LABELS[displayUser?.role] || "—"}</Badge>
                {displayUser?.last_login ? (
                  <span className="tiny faint">Last login {fmtDateTime(displayUser.last_login)}</span>
                ) : null}
              </div>
            </div>
          </div>
          <div className="kv" style={{ minWidth: 160 }}>
            <span className="k">Organization</span>
            <span className="v">{displayUser?.organization || "—"}</span>
          </div>
        </div>
      </Card>

      <div className="grid-2 mt-lg">
        <Card>
          <CardHead title="Account details" subtitle="Applies to your user account." actions={<UserRound size={16} className="faint" />} />
          <div className="card-body">
            {me.loading ? (
              <LoadingBlock />
            ) : (
              <form onSubmit={saveAccount}>
                <div className="form-grid cols-2">
                  <Field label="First name">
                    <Input value={account.first_name} onChange={(e) => setAccount({ ...account, first_name: e.target.value })} />
                  </Field>
                  <Field label="Last name">
                    <Input value={account.last_name} onChange={(e) => setAccount({ ...account, last_name: e.target.value })} />
                  </Field>
                  <Field label="Email">
                    <Input type="email" value={account.email} onChange={(e) => setAccount({ ...account, email: e.target.value })} />
                  </Field>
                  <Field label="Phone">
                    <Input value={account.phone} onChange={(e) => setAccount({ ...account, phone: e.target.value })} />
                  </Field>
                  <Field label="Organization" full>
                    <Input value={account.organization} onChange={(e) => setAccount({ ...account, organization: e.target.value })} />
                  </Field>
                </div>
                <div className="row between mt">
                  <span className="small faint">Username and role are managed by administrators.</span>
                  <Button variant="primary" type="submit" disabled={accountSaving}>
                    <Save size={14} /> {accountSaving ? "Saving…" : "Save changes"}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </Card>

        <Card>
          <CardHead title="Profile preferences" subtitle="Shown across the platform." />
          <div className="card-body">
            {profile.loading ? (
              <LoadingBlock />
            ) : (
              <form onSubmit={saveDetails}>
                <div className="form-grid cols-2">
                  <Field label="Job title">
                    <Input value={details.job_title} onChange={(e) => setDetails({ ...details, job_title: e.target.value })} />
                  </Field>
                  <Field label="Department">
                    <Input value={details.department} onChange={(e) => setDetails({ ...details, department: e.target.value })} />
                  </Field>
                  <Field label="Timezone">
                    <Select value={details.timezone} onChange={(e) => setDetails({ ...details, timezone: e.target.value })}>
                      {TIMEZONES.map((zone) => (
                        <option key={zone} value={zone}>{zone}</option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Email notifications">
                    <Select
                      value={details.notify_email ? "yes" : "no"}
                      onChange={(e) => setDetails({ ...details, notify_email: e.target.value === "yes" })}
                    >
                      <option value="yes">Enabled</option>
                      <option value="no">Disabled</option>
                    </Select>
                  </Field>
                  <Field label="Avatar URL" full>
                    <Input value={details.avatar_url} onChange={(e) => setDetails({ ...details, avatar_url: e.target.value })} placeholder="https://…" />
                  </Field>
                  <Field label="Bio" full>
                    <Textarea value={details.bio} onChange={(e) => setDetails({ ...details, bio: e.target.value })} rows={3} />
                  </Field>
                </div>
                <div className="row between mt">
                  <span className="small faint">Profile data is separate from account identity.</span>
                  <Button variant="primary" type="submit" disabled={detailsSaving}>
                    <Save size={14} /> {detailsSaving ? "Saving…" : "Save preferences"}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </Card>
      </div>

      <Card className="mt-lg">
        <CardHead title="Change password" subtitle="Minimum 8 characters; validated against Django rules." actions={<KeyRound size={16} className="faint" />} />
        <div className="card-body">
          <form onSubmit={changePassword}>
            {passwordError ? <Alert tone="error">{passwordError}</Alert> : null}
            <div className="form-grid cols-3">
              <Field label="Current password">
                <Input
                  type="password"
                  value={passwords.old_password}
                  onChange={(e) => setPasswords({ ...passwords, old_password: e.target.value })}
                  required
                  autoComplete="current-password"
                />
              </Field>
              <Field label="New password">
                <Input
                  type="password"
                  value={passwords.new_password}
                  onChange={(e) => setPasswords({ ...passwords, new_password: e.target.value })}
                  required
                  minLength={8}
                  autoComplete="new-password"
                />
              </Field>
              <Field label="Confirm new password">
                <Input
                  type="password"
                  value={passwords.confirm}
                  onChange={(e) => setPasswords({ ...passwords, confirm: e.target.value })}
                  required
                  minLength={8}
                  autoComplete="new-password"
                />
              </Field>
            </div>
            <div className="row between mt">
              <span className="small faint">Changing your password does not sign out existing sessions.</span>
              <Button variant="primary" type="submit" disabled={passwordSaving}>
                {passwordSaving ? "Updating…" : "Update password"}
              </Button>
            </div>
          </form>
        </div>
      </Card>
    </>
  );
}
