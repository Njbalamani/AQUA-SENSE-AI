import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { LogIn } from "lucide-react";
import { AuthShell } from "../components/AuthShell";
import { Alert, Button, Field, Input } from "../components/ui";
import { useAuth } from "../lib/auth";
import { getErrorMessage } from "../lib/api";

const DEMO_PASSWORD = "AquaSense@2026";
const DEMO_USERS = [
  { username: "superadmin", label: "Super admin" },
  { username: "analyst", label: "Analyst" },
  { username: "inspector", label: "Inspector" },
  { username: "operator", label: "Operator" },
];

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState("superadmin");
  const [password, setPassword] = useState(DEMO_PASSWORD);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const from = (location.state as { from?: string } | null)?.from || "/";

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(username.trim(), password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell>
      <h1>Welcome back</h1>
      <p className="sub">Sign in to the AquaSense AI operations console.</p>

      <form onSubmit={handleSubmit}>
        {error ? <Alert tone="error">{error}</Alert> : null}
        <div className="mt">
          <Field label="Username">
            <Input
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
              placeholder="e.g. superadmin"
              required
            />
          </Field>
        </div>
        <Field label="Password">
          <Input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            placeholder="••••••••"
            required
          />
        </Field>

        <Button variant="primary" className="btn-block mt" type="submit" disabled={submitting}>
          {submitting ? "Signing in…" : (
            <>
              <LogIn size={16} /> Sign in
            </>
          )}
        </Button>
      </form>

      <div className="mt">
        <div className="label">Demo accounts (password: {DEMO_PASSWORD})</div>
        <div className="demo-chips">
          {DEMO_USERS.map((demo) => (
            <button
              key={demo.username}
              type="button"
              className="chip"
              onClick={() => {
                setUsername(demo.username);
                setPassword(DEMO_PASSWORD);
              }}
            >
              {demo.label}
            </button>
          ))}
        </div>
      </div>

      <div className="demo-note">
        New here? <Link to="/register" className="accent">Create an account</Link>
        <br />
        All seeded telemetry is simulated demonstration data.
      </div>
    </AuthShell>
  );
}
