import { useState, useEffect, useContext } from "react";
import { ThemeContext } from "../context/ThemeContext";
import { Link, useNavigate } from "react-router-dom";
import PageHeaderActions from "../components/PageHeaderActions";

import {
  LuSearch,
  LuArrowUpRight,
  LuCalendarDays,
  LuUsers,
  LuMail,
  LuStar,
  LuGraduationCap,
  LuBookOpen,
  LuClock,
  LuCheck,
  LuX,
  LuVideo,
  LuSparkles,
} from "react-icons/lu";

import Sidebar from "../components/Sidebar";

// Dashboard styles
import "../styles/global/variables.css";
import "../styles/global/typography.css";
import "../styles/dashboard/Dashboard.css";
import "../styles/dashboard/DashboardLayout.css";
import "../styles/dashboard/DashboardCards.css";
import "../styles/dashboard/DashboardDark.css";

const API_URL = "http://localhost:5000/api";

// Get user initials
function getUserInitials(name) {
  if (!name) return "U";

  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

// Format date
function formatDate(date) {
  if (!date) return "Date not available";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return "Date not available";
  }

  return parsedDate.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function Dashboard() {
  const navigate = useNavigate();

  // Get the shared theme from ThemeContext
  const { theme } = useContext(ThemeContext);

  // Dashboard data
  const [profile, setProfile] = useState({});
  const [receivedRequests, setReceivedRequests] = useState([]);
  const [sentRequests, setSentRequests] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [users, setUsers] = useState([]);

  // UI states
  const [dashboardSearch, setDashboardSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [actionLoading, setActionLoading] = useState("");
  const [activeSkillTab, setActiveSkillTab] = useState("learning");

  // Fetch dashboard information
  useEffect(() => {
    const fetchDashboardData = async () => {
      const token = localStorage.getItem("token");

      if (!token) {
        navigate("/login");
        return;
      }

      try {
        const headers = {
          Authorization: `Bearer ${token}`,
        };

        const responses = await Promise.all([
          fetch(`${API_URL}/users/me`, { headers }),
          fetch(`${API_URL}/requests/received`, { headers }),
          fetch(`${API_URL}/requests/sent`, { headers }),
          fetch(`${API_URL}/sessions`, { headers }),
          fetch(`${API_URL}/discover`, { headers }),
        ]);

        const [
          profileResponse,
          receivedResponse,
          sentResponse,
          sessionsResponse,
          usersResponse,
        ] = responses;

        const [
          profileData,
          receivedData,
          sentData,
          sessionsData,
          usersData,
        ] = await Promise.all(
          responses.map((response) => response.json())
        );

        const allResponses = [
          profileResponse,
          receivedResponse,
          sentResponse,
          sessionsResponse,
          usersResponse,
        ];

        const allData = [
          profileData,
          receivedData,
          sentData,
          sessionsData,
          usersData,
        ];

        const failedIndex = allResponses.findIndex(
          (response) => !response.ok
        );

        if (failedIndex !== -1) {
          throw new Error(
            allData[failedIndex].message ||
              "Unable to load dashboard."
          );
        }

        setProfile(profileData.user || {});
        setReceivedRequests(receivedData.requests || []);
        setSentRequests(sentData.requests || []);
        setSessions(sessionsData.sessions || []);
        setUsers(usersData.users || []);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, [navigate]);

  // Pending requests
  const pendingReceived = receivedRequests.filter(
    (request) => request.status === "pending"
  );

  // Sessions
  const upcomingSessions = sessions.filter(
    (session) => session.status === "upcoming"
  );

  const completedSessions = sessions.filter(
    (session) => session.status === "completed"
  );

  // Available teachers
  const availableTeachers = users.filter(
    (user) =>
      String(user._id) !== String(profile._id) &&
      user.isTeachingOpen !== false &&
      Array.isArray(user.teachSkills) &&
      user.teachSkills.length > 0
  );

  // Learning skills
  const myLearnSkills = (profile.learnSkills || []).map((skill) =>
    String(skill).trim().toLowerCase()
  );

  // Recommended members
  const recommendedUsers = availableTeachers
    .map((user) => {
      const matchingSkills = (user.teachSkills || []).filter(
        (skill) =>
          myLearnSkills.includes(
            String(skill).trim().toLowerCase()
          )
      );

      return { ...user, matchingSkills };
    })
    .filter((user) => user.matchingSkills.length > 0);

  const membersToShow =
    recommendedUsers.length > 0
      ? recommendedUsers.slice(0, 3)
      : availableTeachers.slice(0, 3);

  // Recent activities
  const recentActivities = [
    ...receivedRequests.map((request) => ({
      ...request,
      activityType: "received",
      personName: request.sender?.name || "a SkillOra member",
    })),
    ...sentRequests.map((request) => ({
      ...request,
      activityType: "sent",
      personName: request.receiver?.name || "a SkillOra member",
    })),
  ]
    .sort(
      (a, b) =>
        new Date(b.createdAt || 0).getTime() -
        new Date(a.createdAt || 0).getTime()
    )
    .slice(0, 4);

  // Available skills
  const availableSkills = [
    ...new Set(
      users.flatMap((user) => user.teachSkills || []).filter(Boolean)
    ),
  ];

  // Dashboard statistics
  const stats = [
    {
      title: "Connections",
      value: users.length,
      icon: LuUsers,
      color: "blue",
      detail: "Explore the community",
    },
    {
      title: "Pending Requests",
      value: pendingReceived.length,
      icon: LuMail,
      color: "purple",
      detail: "Awaiting your response",
    },
    {
      title: "Upcoming Sessions",
      value: upcomingSessions.length,
      icon: LuCalendarDays,
      color: "green",
      detail: "Your learning schedule",
    },
    {
      title: "Completed Sessions",
      value: completedSessions.length,
      icon: LuStar,
      color: "orange",
      detail: "Learning milestones",
    },
  ];

  // Search
  const handleSearch = (event) => {
    event.preventDefault();

    navigate(
      dashboardSearch.trim()
        ? `/discover?search=${encodeURIComponent(
            dashboardSearch.trim()
          )}`
        : "/discover"
    );
  };

  // Accept or reject request
  const handleRequestResponse = async (requestId, status) => {
    const token = localStorage.getItem("token");

    try {
      setActionLoading(requestId);
      setError("");
      setSuccessMessage("");

      const response = await fetch(
        `${API_URL}/requests/${requestId}/respond`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ status }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Unable to update request."
        );
      }

      setReceivedRequests((previous) =>
        previous.map((request) =>
          request._id === requestId
            ? { ...request, status }
            : request
        )
      );

      setSuccessMessage(`Request ${status} successfully.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading("");
    }
  };

  // View profile
  const handleViewProfile = (user) => {
    navigate("/profile", { state: { user } });
  };

  // Loading screen
  if (loading) {
    return (
      <div
        className="dashboard-layout skillora-dashboard"
        data-theme={theme}
      >
        <Sidebar />

        <main className="dashboard-main">
          <div className="dashboard-loading">
            Loading your SkillOra dashboard...
          </div>
        </main>
      </div>
    );
  }

  return (
    <div
      className="dashboard-layout skillora-dashboard"
      data-theme={theme}
    >
      <Sidebar />

      <main className="dashboard-main">

        {/* TOP HEADER */}

        <header className="new-dashboard-header">
          <form
            className="new-dashboard-search"
            onSubmit={handleSearch}
          >
            <LuSearch size={19} />

            <input
              type="search"
              placeholder="Search for skills, people..."
              value={dashboardSearch}
              onChange={(event) =>
                setDashboardSearch(event.target.value)
              }
            />
          </form>

          <PageHeaderActions />
        </header>

        {/* ALERTS */}

        {error && (
          <div className="dashboard-alert error-alert" role="alert">
            {error}
          </div>
        )}

        {successMessage && (
          <div className="dashboard-alert success-alert" role="status">
            {successMessage}
          </div>
        )}

        {/* WELCOME HERO */}

        <section className="dashboard-hero">
          <div className="hero-content">
            <span className="hero-eyebrow">
              <LuSparkles />
              YOUR SKILLORA JOURNEY
            </span>

            <h1>
              Good morning,{" "}
              {profile.name?.split(" ")[0] || "Member"}! 👋
            </h1>

            <p>
              Ready to learn something new today?
              <br />
              Share your knowledge, connect with people and grow your skills.
            </p>

            <div className="hero-buttons">
              <button
                type="button"
                className="hero-primary-button"
                onClick={() => navigate("/discover")}
              >
                Explore Skills <LuArrowUpRight />
              </button>

              <button
                type="button"
                className="hero-secondary-button"
                onClick={() => navigate("/my-skills")}
              >
                Teach a Skill <LuGraduationCap />
              </button>
            </div>
          </div>

          <div className="hero-illustration" aria-hidden="true">
            <div className="hero-illustration-circle" />
            <div className="hero-lightbulb">💡</div>
            <div className="hero-student">👨‍💻</div>

            <div className="hero-floating-card hero-card-one">
              <LuBookOpen />
            </div>

            <div className="hero-floating-card hero-card-two">
              <LuStar />
            </div>
          </div>
        </section>

        {/* STATISTICS */}

        <section className="new-dashboard-stats">
          {stats.map((stat) => {
            const Icon = stat.icon;

            return (
              <article
                className={`new-stat-card stat-${stat.color}`}
                key={stat.title}
              >
                <div className="new-stat-top">
                  <div className="new-stat-icon">
                    <Icon size={21} />
                  </div>

                  <span className="stat-mini-label">
                    YOUR ACTIVITY
                  </span>
                </div>

                <h2>{stat.value}</h2>
                <h3>{stat.title}</h3>
                <p>{stat.detail}</p>
              </article>
            );
          })}
        </section>

        {/* MAIN DASHBOARD GRID */}

        <div className="new-dashboard-grid">

          {/* LEFT COLUMN */}

          <div className="new-dashboard-left">

            {/* RECOMMENDED MEMBERS */}

            <section className="new-dashboard-panel recommended-panel">
              <div className="new-panel-heading">
                <div>
                  <h2>Recommended Members</h2>
                  <p>
                    People who can help you learn and grow.
                  </p>
                </div>

                <Link to="/discover" className="new-view-all">
                  View All <LuArrowUpRight />
                </Link>
              </div>

              <div className="member-cards">
                {membersToShow.length > 0 ? (
                  membersToShow.map((user) => (
                    <article
                      className="member-card"
                      key={user._id}
                    >
                      <div className="member-card-top">
                        <div className="member-avatar">
                          {getUserInitials(user.name)}
                        </div>

                        <span className="member-online-dot" />
                      </div>

                      <h3>{user.name}</h3>

                      <p className="member-profession">
                        {user.profession || "SkillOra Member"}
                      </p>

                      <div className="member-skill-tags">
                        {(user.matchingSkills?.length
                          ? user.matchingSkills
                          : user.teachSkills || []
                        )
                          .slice(0, 2)
                          .map((skill) => (
                            <span key={skill}>{skill}</span>
                          ))}
                      </div>

                      <button
                        type="button"
                        className="member-connect-button"
                        onClick={() => handleViewProfile(user)}
                      >
                        View Profile
                      </button>
                    </article>
                  ))
                ) : (
                  <p className="empty-dashboard-message">
                    No recommended members available yet.
                  </p>
                )}
              </div>
            </section>

            {/* RECENT ACTIVITY */}

            <section className="new-dashboard-panel activity-panel">
              <div className="new-panel-heading">
                <div>
                  <h2>Recent Activity</h2>
                  <p>
                    Stay updated with your SkillOra journey.
                  </p>
                </div>

                <Link to="/requests" className="new-view-all">
                  View All <LuArrowUpRight />
                </Link>
              </div>

              <div className="activity-timeline">
                {recentActivities.length > 0 ? (
                  recentActivities.map((activity) => (
                    <div
                      className="new-activity-item"
                      key={`${activity.activityType}-${activity._id}`}
                    >
                      <div
                        className={`activity-icon ${
                          activity.activityType === "received"
                            ? "activity-purple"
                            : "activity-blue"
                        }`}
                      >
                        {activity.activityType === "received" ? (
                          <LuMail />
                        ) : (
                          <LuArrowUpRight />
                        )}
                      </div>

                      <div className="activity-copy">
                        <p>
                          {activity.activityType === "received"
                            ? "You received a request from "
                            : "You sent a request to "}

                          <strong>{activity.personName}</strong>
                        </p>

                        <span>
                          {activity.status} ·{" "}
                          {formatDate(activity.createdAt)}
                        </span>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="empty-dashboard-message">
                    Your recent activities will appear here.
                  </p>
                )}
              </div>
            </section>

            {/* INCOMING REQUESTS */}

            <section className="new-dashboard-panel incoming-panel">
              <div className="new-panel-heading">
                <div>
                  <h2>Incoming Requests</h2>
                  <p>
                    People interested in learning from you.
                  </p>
                </div>

                <Link to="/requests" className="new-view-all">
                  View All <LuArrowUpRight />
                </Link>
              </div>

              {pendingReceived.slice(0, 3).length > 0 ? (
                pendingReceived.slice(0, 3).map((request) => (
                  <div
                    className="incoming-request-row"
                    key={request._id}
                  >
                    <div className="member-avatar small-member-avatar">
                      {getUserInitials(request.sender?.name)}
                    </div>

                    <div className="incoming-request-info">
                      <strong>
                        {request.sender?.name || "SkillOra Member"}
                      </strong>

                      <span>
                        Wants to learn{" "}
                        {request.requestedSkill || request.skill}
                      </span>
                    </div>

                    <div className="incoming-request-actions">
                      <button
                        type="button"
                        className="request-accept-button"
                        disabled={actionLoading === request._id}
                        onClick={() =>
                          handleRequestResponse(
                            request._id,
                            "accepted"
                          )
                        }
                      >
                        {actionLoading === request._id
                          ? "..."
                          : <LuCheck />}
                      </button>

                      <button
                        type="button"
                        className="request-decline-button"
                        disabled={actionLoading === request._id}
                        onClick={() =>
                          handleRequestResponse(
                            request._id,
                            "rejected"
                          )
                        }
                      >
                        <LuX />
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <p className="empty-dashboard-message">
                  No pending incoming requests.
                </p>
              )}
            </section>
          </div>

          {/* RIGHT COLUMN */}

          <div className="new-dashboard-right">

            {/* UPCOMING SESSIONS */}

            <section className="new-dashboard-panel sessions-panel">
              <div className="new-panel-heading">
                <div>
                  <h2>Upcoming Sessions</h2>
                  <p>Your next learning activities.</p>
                </div>

                <Link to="/sessions" className="new-view-all">
                  View All
                </Link>
              </div>

              {upcomingSessions.slice(0, 3).length > 0 ? (
                upcomingSessions.slice(0, 3).map((session) => {
                  const teacher = session.teacher || {};
                  const student = session.student || {};

                  const otherUser =
                    String(teacher._id) === String(profile._id)
                      ? student
                      : teacher;

                  const sessionDate = new Date(session.scheduledAt);
                  const validDate = !Number.isNaN(
                    sessionDate.getTime()
                  );

                  return (
                    <article
                      className="new-session-card"
                      key={session._id}
                    >
                      <div className="session-date-box">
                        <LuCalendarDays />

                        <span>
                          {validDate ? sessionDate.getDate() : "--"}
                        </span>

                        <small>
                          {validDate
                            ? sessionDate.toLocaleDateString(
                                "en-IN",
                                { month: "short" }
                              )
                            : "Date"}
                        </small>
                      </div>

                      <div className="new-session-info">
                        <h3>{session.skill} Learning Session</h3>

                        <p>
                          With {otherUser.name || "SkillOra Member"}
                        </p>

                        <span>
                          <LuClock /> {formatDate(session.scheduledAt)}
                        </span>
                      </div>

                      <span className="upcoming-status">
                        Upcoming
                      </span>

                      <button
                        type="button"
                        className="join-learning-button"
                        onClick={() =>
                          navigate(`/learning-room/${session._id}`)
                        }
                      >
                        <LuVideo /> Join Learning Room
                      </button>
                    </article>
                  );
                })
              ) : (
                <div className="empty-sessions">
                  <LuCalendarDays size={30} />
                  <p>No upcoming sessions.</p>
                  <Link to="/sessions">
                    View your sessions
                  </Link>
                </div>
              )}
            </section>

            {/* MY LEARNING AND TEACHING */}

            <section className="new-dashboard-panel skills-panel">
              <div className="new-panel-heading">
                <div>
                  <h2>My Learning & Teaching</h2>
                  <p>Keep growing your skills.</p>
                </div>

                <Link to="/my-skills" className="new-view-all">
                  Manage
                </Link>
              </div>

              <div className="skill-tabs">
                <button
                  type="button"
                  className={
                    activeSkillTab === "learning" ? "active" : ""
                  }
                  onClick={() => setActiveSkillTab("learning")}
                >
                  Learning
                </button>

                <button
                  type="button"
                  className={
                    activeSkillTab === "teaching" ? "active" : ""
                  }
                  onClick={() => setActiveSkillTab("teaching")}
                >
                  Teaching
                </button>
              </div>

              <div className="my-skill-list">
                {(activeSkillTab === "learning"
                  ? profile.learnSkills || []
                  : profile.teachSkills || []
                ).length > 0 ? (
                  (activeSkillTab === "learning"
                    ? profile.learnSkills || []
                    : profile.teachSkills || []
                  ).map((skill, index) => (
                    <div
                      className="my-skill-item"
                      key={`${skill}-${index}`}
                    >
                      <span className="my-skill-bullet" />
                      <span>{skill}</span>
                      <LuArrowUpRight />
                    </div>
                  ))
                ) : (
                  <p className="empty-dashboard-message">
                    No {activeSkillTab} skills added yet.
                  </p>
                )}
              </div>

              <Link
                to="/my-skills"
                className="manage-skills-link"
              >
                Manage My Skills <LuArrowUpRight />
              </Link>
            </section>

            {/* COMMUNITY SNAPSHOT */}

            <section className="new-dashboard-panel community-panel">
              <div className="new-panel-heading">
                <div>
                  <h2>SkillOra Community</h2>
                  <p>Explore what members are sharing.</p>
                </div>
              </div>

              <div className="community-mini-stats">
                <div>
                  <LuUsers />
                  <strong>{users.length}</strong>
                  <span>Members</span>
                </div>

                <div>
                  <LuGraduationCap />
                  <strong>{availableTeachers.length}</strong>
                  <span>Teachers</span>
                </div>

                <div>
                  <LuBookOpen />
                  <strong>{availableSkills.length}</strong>
                  <span>Skills</span>
                </div>
              </div>
            </section>
          </div>
        </div>
      
        <section className="feature-quick-links">
          <div><span className="feature-eyebrow">KEEP GROWING</span><h2>Continue your learning journey</h2><p>Plan your next steps, connect with peers and celebrate your progress.</p></div>
          <div className="quick-link-grid">
            <Link to="/chat"><strong>Messages</strong><span>Continue accepted connections</span></Link>
            <Link to="/roadmaps"><strong>Learning roadmaps</strong><span>Build a step-by-step plan</span></Link>
            <Link to="/assessments"><strong>Skill assessments</strong><span>Check your knowledge</span></Link>
            <Link to="/rewards"><strong>Rewards & XP</strong><span>View achievements and ranking</span></Link>
          </div>
        </section>
</main>
    </div>
  );
}

export default Dashboard;
