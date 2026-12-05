import type { ReactNode } from "react";
import { Droplets, ShieldCheck, Sparkles, Waves } from "lucide-react";

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="auth">
      <section className="auth-art">
        <div className="brand">
          <div className="brand-mark">
            <Droplets size={22} />
          </div>
          <div>
            <div className="brand-name">
              Aqua<span>Sense</span> AI
            </div>
            <div className="brand-sub">Water Intelligence</div>
          </div>
        </div>

        <div>
          <h1 className="auth-headline">
            Smarter decisions for <span>every drop</span> of water.
          </h1>
          <p className="auth-copy">
            A unified command center for water quality monitoring, contamination risk,
            consumption analytics, reservoir levels and AI-driven demand forecasting.
          </p>
          <div className="auth-features">
            <div className="auth-feature">
              <Sparkles size={16} /> AI quality &amp; risk scoring
            </div>
            <div className="auth-feature">
              <Waves size={16} /> Real-time network telemetry
            </div>
            <div className="auth-feature">
              <ShieldCheck size={16} /> Role-based access control
            </div>
          </div>
        </div>

        <div className="auth-divider">Decision support · Not regulatory certification</div>
      </section>

      <section className="auth-panel">
        <div className="auth-card">{children}</div>
      </section>
    </div>
  );
}
