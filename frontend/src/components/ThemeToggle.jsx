import { useContext } from "react";
import { LuSun, LuMoon } from "react-icons/lu";
import { ThemeContext } from "../context/ThemeContext";

function ThemeToggle() {
  const { theme, toggleTheme } = useContext(ThemeContext);

  return (
    <button
      type="button"
      className="theme-toggle-button"
      onClick={toggleTheme}
      aria-label="Toggle theme"
    >
      {theme === "light" ? <LuMoon /> : <LuSun />}
    </button>
  );
}

export default ThemeToggle;