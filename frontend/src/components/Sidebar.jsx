import { Link, NavLink, useNavigate } from "react-router-dom";
import {
  LuLayoutDashboard,
  LuCompass,
  LuSend,
  LuCalendarDays,
  LuStar,
  LuBookOpen,
  LuUserRound,
  LuSettings,
  LuLogOut,
  LuMessageCircle,
  LuClipboardCheck,
} from "react-icons/lu";

const navigation = [
  { to: "/dashboard", label: "Overview", icon: LuLayoutDashboard },
  { to: "/discover", label: "Discover People", icon: LuCompass },
  { to: "/requests", label: "My Requests", icon: LuSend },
  { to: "/sessions", label: "My Sessions", icon: LuCalendarDays },
  { to: "/reviews", label: "Reviews & Ratings", icon: LuStar },
  { to: "/my-skills", label: "My Skills", icon: LuBookOpen },
  { to: "/messages", label: "Messages", icon: LuMessageCircle },
  { to: "/assessments", label: "Assessments", icon: LuClipboardCheck },
  { to: "/profile", label: "My Profile", icon: LuUserRound },
  { to: "/settings", label: "Settings", icon: LuSettings },
];

function Sidebar() {
  const navigate = useNavigate();
  const user = (() => {
    try { return JSON.parse(localStorage.getItem("user")) || {}; }
    catch { return {}; }
  })();

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/login", { replace: true });
  };

  const initials = user.name
    ? user.name.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase()
    : "U";

  return (
    <aside className="dashboard-sidebar">
      <Link to="/dashboard" className="dashboard-logo" aria-label="SkillOra Dashboard">
        <span className="dashboard-logo-icon">S</span>
        <span>SkillOra<span className="logo-dot">.</span></span>
      </Link>

      <div className="sidebar-section-label">WORKSPACE</div>
      <nav className="dashboard-nav" aria-label="Main navigation">
        {navigation.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) => `dashboard-nav-link${isActive ? " active" : ""}`}
          >
            <span className="nav-icon"><Icon size={18} strokeWidth={1.9} /></span>
            <span className="nav-label">{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="dashboard-sidebar-bottom">
        <button type="button" className="dashboard-nav-link sidebar-logout" onClick={handleLogout}>
          <span className="nav-icon"><LuLogOut size={18} /></span>
          <span className="nav-label">Log out</span>
        </button>
        <div className="sidebar-user">
          <div className="sidebar-avatar">{initials}</div>
          <div className="sidebar-user-copy">
            <strong>{user.name || "Your account"}</strong>
            <small>{user.email || "SkillOra Member"}</small>
          </div>
        </div>
      </div>
    </aside>
  );
}

export default Sidebar;
