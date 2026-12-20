
import { Link } from "react-router-dom";
import ThemeToggle from "./ThemeToggle";

function Navbar() {
  return (
    <nav className="navbar">
      <div className="nav-container">

        {/* Text-only brand name */}
        <Link className="brand" to="/">
          SkillOra<span>.</span>
        </Link>

        {/* Navigation links */}
        <div className="nav-links">
          <a href="/#how-it-works">How it works</a>
          <a href="/#features">Features</a>
          <a href="/#community">Community</a>
        </div>

        {/* Right actions */}
        <div className="nav-actions">
          <Link to="/login" className="login-link">
            Log in
          </Link>

          <Link to="/register" className="btn btn-primary">
            Get started
          </Link>

          <ThemeToggle />
        </div>

      </div>
    </nav>
  );
}

export default Navbar;
