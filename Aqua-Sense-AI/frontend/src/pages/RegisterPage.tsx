import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { UserPlus } from "lucide-react";
import { AuthShell } from "../components/AuthShell";
import { Alert, Button, Field, Input } from "../components/ui";
import { useAuth } from "../lib/auth";
import { getErrorMessage } from "../lib/api";

const EMPTY = {
  username: "",
  email: "",
  first_name: "",
  last_name: "",
  phone: "",
  organization: "",
  password: "",
  password_confirm: "",
};

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function update(key: keyof typeof EMPTY, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (form.password !== form.password_confirm) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      await register(form);
      navigate("/", { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell>
      <h1>Create your account</h1>
      <p className="sub">
        Self-registration creates a Field Operator account. An administrator can change
        your role afterwards.
      </p>

      <form onSubmit={handleSubmit}>
        {error ? <Alert tone="error">{error}</Alert> : null}
        <div className="form-grid mt">
          <Field label="Username">
            <Input value={form.username} onChange={(e) => update("username", e.target.value)} required />
          </Field>
          <Field label="Email">
            <Input
              type="email"
              value={form.email}
              onChange={(e) => update("email", e.target.value)}
              required
            />
          </Field>
          <Field label="First name">
            <Input value={form.first_name} onChange={(e) => update("first_name", e.target.value)} />
          </Field>
          <Field label="Last name">
            <Input value={form.last_name} onChange={(e) => update("last_name", e.target.value)} />
          </Field>
          <Field label="Phone">
            <Input value={form.phone} onChange={(e) => update("phone", e.target.value)} />
          </Field>
          <Field label="Organization">
            <Input value={form.organization} onChange={(e) => update("organization", e.target.value)} />
          </Field>
          <Field label="Password" hint="At least 8 characters.">
            <Input
              type="password"
              value={form.password}
              onChange={(e) => update("password", e.target.value)}
              minLength={8}
              required
            />
          </Field>
          <Field label="Confirm password">
            <Input
              type="password"
              value={form.password_confirm}
              onChange={(e) => update("password_confirm", e.target.value)}
              minLength={8}
              required
            />
          </Field>
        </div>

        <Button variant="primary" className="btn-block mt" type="submit" disabled={submitting}>
          {submitting ? "Creating account…" : (
            <>
              <UserPlus size={16} /> Create account
            </>
          )}
        </Button>
      </form>

      <div className="demo-note">
        Already have an account? <Link to="/login" className="accent">Sign in</Link>
      </div>
    </AuthShell>
  );
}
