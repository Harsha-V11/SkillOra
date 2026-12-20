
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LuBell } from "react-icons/lu";
import ThemeToggle from "./ThemeToggle";

const API_URL = "http://localhost:5000/api";

function getUserInitials(name) {
  if (!name) return "U";

  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function PageHeaderActions() {
  const navigate = useNavigate();

  const [profile, setProfile] = useState({});
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    const fetchHeaderData = async () => {
      const token = localStorage.getItem("token");

      if (!token) return;

      try {
        const response = await fetch(
          `${API_URL}/users/me`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        const data = await response.json();

        if (response.ok) {
          setProfile(data.user || {});
        }

        const requestsResponse = await fetch(
          `${API_URL}/requests/received`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        const requestsData = await requestsResponse.json();

        if (requestsResponse.ok) {
          const pending = (requestsData.requests || []).filter(
            (request) => request.status === "pending"
          );

          setPendingCount(pending.length);
        }
      } catch (error) {
        console.error("Unable to load header data:", error);
      }
    };

    fetchHeaderData();
  }, []);

  return (
    <div className="new-header-actions">
      <ThemeToggle />

      <button
        type="button"
        className="new-notification-button"
        onClick={() => navigate("/requests")}
        aria-label="Notifications and requests"
      >
        <LuBell />

        {pendingCount > 0 && (
          <span className="notification-indicator" />
        )}
      </button>

      <button
        type="button"
        className="new-profile-button"
        onClick={() => navigate("/profile")}
      >
        <span className="new-header-avatar">
          {getUserInitials(profile.name)}
        </span>

        <span>
          {profile.name?.split(" ")[0] || "Member"}
        </span>
      </button>
    </div>
  );
}

export default PageHeaderActions;
