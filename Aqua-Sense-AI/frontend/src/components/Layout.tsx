import { useMemo, useState, type ReactNode } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  Bell,
  BrainCircuit,
  Database,
  Droplet,
  Droplets,
  FileBarChart,
  FlaskConical,
  Gauge,
  LayoutDashboard,
  LogOut,
  Menu,
  Network,
  ScrollText,
  ShieldAlert,
  TrendingUp,
  UserCircle,
  Users,
  Waves,
} from "lucide-react";
import { useAuth } from "../lib/auth";
import { useApi } from "../lib/hooks";
import { ADMIN_ROLES } from "../lib/constants";
import { classNames } from "../lib/format";

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
  adminOnly?: boolean;
  end?: boolean;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const ICON = 17;

const NAV_GROUPS: NavGroup[] = [
  {
    label: "Overview",
    items: [
      { to: "/", label: "Dashboard", icon: <LayoutDashboard size={ICON} />, end: true },
      { to: "/reports", label: "Reports", icon: <FileBarChart size={ICON} /> },
    ],
  },
  {
    label: "Water quality",
    items: [
      { to: "/sources", label: "Water sources", icon: <Waves size={ICON} /> },
      { to: "/samples", label: "Samples", icon: <Droplet size={ICON} /> },
      { to: "/quality", label: "Quality monitoring", icon: <FlaskConical size={ICON} /> },
      { to: "/predictions", label: "Quality AI", icon: <Droplets size={ICON} /> },
      { to: "/risk", label: "Contamination risk", icon: <ShieldAlert size={ICON} /> },
    ],
  },
  {
    label: "Operations",
    items: [
      { to: "/consumption", label: "Consumption", icon: <Gauge size={ICON} /> },
      { to: "/anomalies", label: "Anomalies", icon: <Activity size={ICON} /> },
      { to: "/reservoirs", label: "Reservoirs", icon: <Database size={ICON} /> },
      { to: "/distribution", label: "Distribution", icon: <Network size={ICON} /> },
      { to: "/forecasting", label: "Demand forecasting", icon: <TrendingUp size={ICON} /> },
    ],
  },
  {
    label: "System",
    items: [
      { to: "/notifications", label: "Notifications", icon: <Bell size={ICON} /> },
      { to: "/models", label: "ML models", icon: <BrainCircuit size={ICON} /> },
      { to: "/audit", label: "Audit log", icon: <ScrollText size={ICON} /> },
      { to: "/users", label: "Users", icon: <Users size={ICON} />, adminOnly: true },
      { to: "/profile", label: "My profile", icon: <UserCircle size={ICON} /> },
    ],
  },
];

export function Layout() {
  const { user, logout, hasRole } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const unread = useApi<{ unread: number }>("/notifications/unread_count/", [location.pathname]);

  const title = useMemo(() => {
    for (const group of NAV_GROUPS) {
      for (const item of group.items) {
        if (item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)) {
          return item.label;
        }
      }
    }
    return "AquaSense AI";
  }, [location.pathname]);

  const initials = (user?.full_name || user?.username || "?")
    .split(" ")
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();

  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  return (
    <div className="shell">
      {open ? <div className="scrim" onClick={() => setOpen(false)} /> : null}
      <aside className={classNames("sidebar", open && "open")}>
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

        <nav className="nav">
          {NAV_GROUPS.map((group) => {
            const items = group.items.filter((item) => !item.adminOnly || hasRole(ADMIN_ROLES));
            if (!items.length) return null;
            return (
              <div className="nav-group" key={group.label}>
                <div className="nav-label">{group.label}</div>
                {items.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setOpen(false)}
                    className={({ isActive }) => classNames("nav-link", isActive && "active")}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </NavLink>
                ))}
              </div>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="user-chip">
            <div className="avatar">{initials}</div>
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="name" style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                {user?.full_name || user?.username}
              </div>
              <div className="role">{user?.role_display}</div>
            </div>
            <button className="icon-btn" onClick={handleLogout} title="Sign out" aria-label="Sign out">
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button className="icon-btn menu-toggle" onClick={() => setOpen((value) => !value)} aria-label="Menu">
            <Menu size={18} />
          </button>
          <div>
            <div className="topbar-title">{title}</div>
            <div className="topbar-sub">AquaSense AI operations console</div>
          </div>
          <div className="topbar-spacer" />
          <button className="icon-btn" onClick={() => navigate("/notifications")} title="Notifications">
            <Bell size={18} />
            {unread.data?.unread ? (
              <span className="dot">{unread.data.unread > 99 ? "99+" : unread.data.unread}</span>
            ) : null}
          </button>
        </header>
        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
