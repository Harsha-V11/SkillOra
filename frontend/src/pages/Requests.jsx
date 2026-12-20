
import PageHeaderActions from "../components/PageHeaderActions";
import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import Sidebar from "../components/Sidebar";

const WEEK_DAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const normalizeAvailabilityTime = (value) => {
  if (!value) return null;

  const parts = value.split(/\s*[-–—]\s*/);

  if (parts.length !== 2) return null;

  const convert = (time) => {
    const trimmed = time.trim();

    if (/^\d{2}:\d{2}$/.test(trimmed)) return trimmed;

    const match = trimmed.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);

    if (!match) return null;

    let hour = Number(match[1]);
    const minute = Number(match[2]);

    if (hour < 1 || hour > 12 || minute > 59) return null;

    if (match[3].toUpperCase() === "PM" && hour !== 12) hour += 12;
    if (match[3].toUpperCase() === "AM" && hour === 12) hour = 0;

    return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  };

  const start = convert(parts[0]);
  const end = convert(parts[1]);

  if (!start || !end || start >= end) return null;

  return { start, end };
};

const getAvailableDates = (availabilityDays, availabilityTime) => {
  if (!availabilityDays || !availabilityTime) return [];

  const availableTime = normalizeAvailabilityTime(availabilityTime);

  if (!availableTime) return [];

  const dayRange = availabilityDays.match(
    /monday\s*[-–—]\s*friday/i
  );

  const days = dayRange
    ? ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]
    : availabilityDays.split(",").map((day) => day.trim());

  const today = new Date();
  const dates = [];

  const now = `${String(today.getHours()).padStart(2, "0")}:${String(
    today.getMinutes()
  ).padStart(2, "0")}`;

  for (let i = 0; i <= 90; i++) {
    const date = new Date(today);
    date.setDate(today.getDate() + i);

    const dayName = WEEK_DAYS[date.getDay()];

    if (!days.includes(dayName)) continue;

    if (i === 0 && availableTime.end <= now) continue;

    dates.push({
      value: `${date.getFullYear()}-${String(
        date.getMonth() + 1
      ).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`,
      label: date.toLocaleDateString("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
    });
  }

  return dates;
};

const API_URL = "http://localhost:5000/api";

function formatStatus(status) {
  return status
    ? status.charAt(0).toUpperCase() + status.slice(1).toLowerCase()
    : "Pending";
}

function getUserInitials(name) {
  if (!name) return "U";

  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function getRequestDetails(request) {
  const exchangeMode = request.exchangeMode || "teacher-learner";

  return {
    exchangeMode,
    isMutual: exchangeMode === "mutual",
    requestedSkill: request.requestedSkill || request.skill || "Not specified",
    offeredSkill: request.offeredSkill || "",
  };
}

function getSessionRequestId(session) {
  return session.request?._id || session.request;
}

function Requests() {
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState("incoming");
  const [incoming, setIncoming] = useState([]);
  const [sent, setSent] = useState([]);
  const [sessions, setSessions] = useState([]);

  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState("");
  const [scheduling, setScheduling] = useState(false);

  const [scheduleTarget, setScheduleTarget] = useState(null);
  const [selectedDate, setSelectedDate] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [duration, setDuration] = useState("60");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const token = localStorage.getItem("token");

  // Fetch requests and existing sessions
  const fetchRequests = useCallback(async () => {
    if (!token) {
      setError("Please log in to view your requests.");
      setLoading(false);
      return;
    }

    const headers = {
      Authorization: `Bearer ${token}`,
    };

    try {
      const [receivedResponse, sentResponse, sessionsResponse] =
        await Promise.all([
          fetch(`${API_URL}/requests/received`, { headers }),
          fetch(`${API_URL}/requests/sent`, { headers }),
          fetch(`${API_URL}/sessions`, { headers }),
        ]);

      const [receivedData, sentData, sessionsData] = await Promise.all([
        receivedResponse.json(),
        sentResponse.json(),
        sessionsResponse.json(),
      ]);

      if (!receivedResponse.ok) {
        throw new Error(
          receivedData.message || "Unable to load incoming requests."
        );
      }

      if (!sentResponse.ok) {
        throw new Error(
          sentData.message || "Unable to load sent requests."
        );
      }

      if (!sessionsResponse.ok) {
        throw new Error(
          sessionsData.message || "Unable to load your sessions."
        );
      }

      setIncoming(receivedData.requests || []);
      setSent(sentData.requests || []);
      setSessions(sessionsData.sessions || []);
    } catch (error) {
      setError(error.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    Promise.resolve().then(fetchRequests);
  }, [fetchRequests]);

  // Open another user's profile
  const handleViewProfile = (user) => {
    if (!user || !user._id) {
      setError("Unable to open this user's profile.");
      return;
    }

    navigate("/profile", {
      state: { user },
    });
  };

  // Accept or reject an incoming request
  const handleRequest = async (id, status) => {
    if (!token) {
      setError("Please log in again.");
      return;
    }

    setUpdatingId(id);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `${API_URL}/requests/${id}/respond`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            status: status.toLowerCase(),
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || `Unable to ${status.toLowerCase()} request.`
        );
      }

      setIncoming((previous) =>
        previous.map((request) =>
          request._id === id
            ? {
                ...request,
                ...data.request,
                status: status.toLowerCase(),
              }
            : request
        )
      );

      setSuccess(`Request ${status.toLowerCase()} successfully.`);
    } catch (error) {
      setError(error.message);
    } finally {
      setUpdatingId("");
    }
  };

  // Check whether a direction already has a session
  const hasScheduledSession = (requestId, direction) => {
    return sessions.some(
      (session) =>
        String(getSessionRequestId(session)) === String(requestId) &&
        session.direction === direction
    );
  };

  // Open the scheduling form
  const openScheduleForm = (request, direction, skill) => {
    const teacher =
      direction === "requested" ? request.receiver : request.sender;

    if (!teacher) {
      setError("Unable to retrieve the teacher's availability.");
      return;
    }

    if (teacher.isTeachingOpen === false) {
      setError("This member is currently unavailable for teaching.");
      return;
    }

    setScheduleTarget({
      requestId: request._id,
      direction,
      skill,
      teacherName: teacher.name || "Teacher",
      availabilityDays: teacher.availabilityDays || "",
      availabilityTime: teacher.availabilityTime || "",
    });

    setSelectedDate("");
    setScheduledAt("");
    setDuration("60");
    setError("");
    setSuccess("");
  };

  // Close the scheduling form
  const closeScheduleForm = () => {
    setScheduleTarget(null);
    setSelectedDate("");
    setScheduledAt("");
    setDuration("60");
  };

  // Create a session
  const handleScheduleSession = async (event) => {
    event.preventDefault();

    if (!token || !scheduleTarget) {
      setError("Please log in again and try scheduling.");
      return;
    }

    if (
      hasScheduledSession(
        scheduleTarget.requestId,
        scheduleTarget.direction
      )
    ) {
      setError("A session has already been scheduled for this direction.");
      return;
    }

    if (!scheduledAt || scheduledAt.endsWith("T")) {
      setError("Please select both a date and time.");
      return;
    }

    const selectedDateTime = new Date(scheduledAt);

    const availableDates = getAvailableDates(
      scheduleTarget.availabilityDays,
      scheduleTarget.availabilityTime
    );

    const availableTime = normalizeAvailabilityTime(
      scheduleTarget.availabilityTime
    );

    if (
      Number.isNaN(selectedDateTime.getTime()) ||
      selectedDateTime <= new Date()
    ) {
      setError("Please select a future date and time.");
      return;
    }

    const selectedTime = scheduledAt.split("T")[1];

    if (
      !availableDates.some(
        (date) => date.value === scheduledAt.split("T")[0]
      ) ||
      !scheduleTarget.availabilityDays ||
      !availableTime
    ) {
      setError("Please select a date when the teacher is available.");
      return;
    }

    if (
      selectedTime < availableTime.start ||
      selectedTime >= availableTime.end
    ) {
      setError(
        `The teacher is available between ${availableTime.start} and ${availableTime.end}.`
      );
      return;
    }

    setScheduling(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(`${API_URL}/sessions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          requestId: scheduleTarget.requestId,
          direction: scheduleTarget.direction,
          scheduledAt: selectedDateTime.toISOString(),
          duration: Number(duration),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to schedule the session.");
      }

      setSessions((previous) => [...previous, data.session]);

      setSuccess(
        `${scheduleTarget.skill} session scheduled successfully.`
      );

      closeScheduleForm();
    } catch (error) {
      setError(error.message);
    } finally {
      setScheduling(false);
    }
  };

  const getStatusClass = (status) => {
    return `request-status ${status?.toLowerCase() || "pending"}`;
  };

  // Scheduling options for an accepted request
  const renderScheduleOptions = (request, details) => {
    if (request.status?.toLowerCase() !== "accepted") {
      return null;
    }

    const options = [
      {
        direction: "requested",
        skill: details.requestedSkill,
        label: "Schedule Requested Skill",
      },
    ];

    if (details.isMutual) {
      options.push({
        direction: "offered",
        skill: details.offeredSkill,
        label: "Schedule Offered Skill",
      });
    }

    return (
      <div className="request-schedule-section">
        <h4>Schedule Learning Sessions</h4>

        <p>
          Choose a teaching direction to arrange a session with this member.
        </p>

        <div className="request-actions">
          {options.map((option) => {
            const alreadyScheduled = hasScheduledSession(
              request._id,
              option.direction
            );

            return (
              <button
                key={option.direction}
                type="button"
                className="discover-view-button"
                disabled={alreadyScheduled}
                onClick={() =>
                  openScheduleForm(
                    request,
                    option.direction,
                    option.skill
                  )
                }
              >
                {alreadyScheduled
                  ? `${option.skill} Scheduled`
                  : option.label}
              </button>
            );
          })}
        </div>

        {scheduleTarget?.requestId === request._id && (
          <form
            className="session-schedule-form"
            onSubmit={handleScheduleSession}
          >
            <h4>Schedule: {scheduleTarget.skill}</h4>

            <p>
              {scheduleTarget.direction === "requested"
                ? "The request receiver will teach this skill."
                : "The request sender will teach this skill."}
            </p>

            {(() => {
              const availableTime = normalizeAvailabilityTime(
                scheduleTarget.availabilityTime
              );

              const selectedTime = scheduledAt
                ? scheduledAt.split("T")[1]
                : "";

              const today = new Date();

              const todayString = `${today.getFullYear()}-${String(
                today.getMonth() + 1
              ).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

              const minimumTime =
                selectedDate === todayString
                  ? `${String(today.getHours()).padStart(2, "0")}:${String(
                      today.getMinutes()
                    ).padStart(2, "0")}`
                  : availableTime?.start || "00:00";

              return (
                <>
                  <div>
                    <label htmlFor={`sessionDate-${request._id}`}>
                      Select Session Date
                    </label>

                    <input
                      id={`sessionDate-${request._id}`}
                      type="date"
                      value={selectedDate}
                      min={todayString}
                      required
                      onChange={(event) => {
                        const date = event.target.value;

                        setSelectedDate(date);
                        setScheduledAt(date ? `${date}T` : "");
                        setError("");
                      }}
                    />

                    <small>
                      Select a date when the teacher is available.
                    </small>
                  </div>

                  <div>
                    <label htmlFor={`sessionTime-${request._id}`}>
                      Available Time
                    </label>

                    <input
                      id={`sessionTime-${request._id}`}
                      type="time"
                      value={selectedTime}
                      min={minimumTime || availableTime?.start || "00:00"}
                      max={availableTime?.end || "23:59"}
                      required
                      disabled={!selectedDate}
                      onChange={(event) => {
                        setScheduledAt(`${selectedDate}T${event.target.value}`);
                        setError("");
                      }}
                    />

                    {availableTime && (
                      <small>
                        Teacher's available hours: {availableTime.start} – {availableTime.end}
                      </small>
                    )}
                  </div>
                </>
              );
            })()}

            <div>
              <label htmlFor={`duration-${request._id}`}>
                Session Duration
              </label>

              <select
                id={`duration-${request._id}`}
                value={duration}
                onChange={(event) => setDuration(event.target.value)}
              >
                <option value="15">15 minutes</option>
                <option value="30">30 minutes</option>
                <option value="45">45 minutes</option>
                <option value="60">1 hour</option>
                <option value="90">1 hour 30 minutes</option>
                <option value="120">2 hours</option>
                <option value="180">3 hours</option>
                <option value="240">4 hours</option>
              </select>
            </div>

            <div className="request-actions">
              <button
                type="submit"
                className="request-accept-button"
                disabled={scheduling}
              >
                {scheduling ? "Scheduling..." : "Confirm Session"}
              </button>

              <button
                type="button"
                className="request-reject-button"
                disabled={scheduling}
                onClick={closeScheduleForm}
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="dashboard-layout">
        <Sidebar />

        <main className="dashboard-main">
          <div className="profile-page requests-page">
            <p>Loading your requests...</p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="dashboard-layout">
      <Sidebar />

      <main className="dashboard-main">
        <header className="dashboard-header">
          <div>
            <h1>My Requests</h1>
            <p>Manage your learning exchange requests.</p>
          </div>

          <PageHeaderActions />
        </header>

        <div className="profile-page requests-page">
          <section className="requests-heading">
            <h2>Learning Requests</h2>
            <p>
              Connect with people and start exchanging skills.
            </p>
          </section>

          {/* MESSAGES */}
          {error && <p role="alert">{error}</p>}
          {success && <p role="status">{success}</p>}

          {/* REQUEST STATISTICS */}
          <section className="request-stats">
            <div className="request-stat-card">
              <h3>{incoming.length}</h3>
              <p>Incoming Requests</p>
            </div>

            <div className="request-stat-card">
              <h3>{sent.length}</h3>
              <p>Sent Requests</p>
            </div>

            <div className="request-stat-card">
              <h3>
                {
                  incoming.filter(
                    (item) => item.status?.toLowerCase() === "pending"
                  ).length
                }
              </h3>
              <p>Pending Incoming</p>
            </div>
          </section>

          {/* REQUEST TYPE SELECTION */}
          <div className="request-type-selection">
            <button
              type="button"
              className={`request-type-card ${
                activeTab === "incoming" ? "selected" : ""
              }`}
              onClick={() => {
                setActiveTab("incoming");
                setError("");
                setSuccess("");
                closeScheduleForm();
              }}
            >
              <div className="request-type-icon">📥</div>

              <div className="request-type-content">
                <h3>Incoming Requests</h3>
                <p>Requests from people who want to learn from you.</p>
                <span>{incoming.length} Requests</span>
              </div>

              <div className="request-type-indicator">
                {activeTab === "incoming" ? "✓" : "+"}
              </div>
            </button>

            <button
              type="button"
              className={`request-type-card ${
                activeTab === "sent" ? "selected" : ""
              }`}
              onClick={() => {
                setActiveTab("sent");
                setError("");
                setSuccess("");
                closeScheduleForm();
              }}
            >
              <div className="request-type-icon">📤</div>

              <div className="request-type-content">
                <h3>Sent Requests</h3>
                <p>Track the learning requests you've sent to others.</p>
                <span>{sent.length} Requests</span>
              </div>

              <div className="request-type-indicator">
                {activeTab === "sent" ? "✓" : "+"}
              </div>
            </button>
          </div>

          {/* INCOMING REQUESTS */}
          {activeTab === "incoming" && (
            <section className="request-list">
              {incoming.length > 0 ? (
                incoming.map((request) => {
                  const sender = request.sender || {};
                  const details = getRequestDetails(request);
                  const status = request.status?.toLowerCase() || "pending";

                  return (
                    <article
                      className="request-card redesigned-request-card"
                      key={request._id}
                    >
                      <div className="redesigned-request-header">
                        <div className="request-person">
                          <div className="request-avatar">
                            {getUserInitials(sender.name)}
                          </div>

                          <div className="request-user-info">
                            <h3>{sender.name || "SkillOra Member"}</h3>
                            <p>{sender.profession || "SkillOra Member"}</p>
                          </div>
                        </div>

                        <span className={getStatusClass(status)}>
                          {formatStatus(status)}
                        </span>
                      </div>

                      <div className="request-exchange-heading">
                        <div>
                          <span className="request-section-label">
                            LEARNING ARRANGEMENT
                          </span>

                          <h4>
                            {details.isMutual
                              ? "Mutual Skill Exchange"
                              : "Teacher–Learner"}
                          </h4>
                        </div>

                        <span className="request-exchange-icon">
                          {details.isMutual ? "⇄" : "↗"}
                        </span>
                      </div>

                      <div className="redesigned-skill-grid">
                        <div className="redesigned-skill-box">
                          <span>THEY WANT TO LEARN</span>
                          <strong>{details.requestedSkill}</strong>
                          <small>From you</small>
                        </div>

                        <div className="redesigned-skill-box">
                          <span>YOU WILL TEACH</span>
                          <strong>{details.requestedSkill}</strong>
                          <small>To this learner</small>
                        </div>

                        {details.isMutual && (
                          <>
                            <div className="redesigned-skill-box">
                              <span>THEY CAN TEACH</span>
                              <strong>
                                {details.offeredSkill || "Not specified"}
                              </strong>
                              <small>To you</small>
                            </div>

                            <div className="redesigned-skill-box">
                              <span>YOU WILL LEARN</span>
                              <strong>
                                {details.offeredSkill || "Not specified"}
                              </strong>
                              <small>From this teacher</small>
                            </div>
                          </>
                        )}
                      </div>

                      <div className="redesigned-request-message">
                        <span>MESSAGE</span>
                        <p>
                          {request.message ||
                            "Interested in exchanging skills."}
                        </p>
                      </div>

                      <div className="redesigned-request-actions">
                        <button
                          type="button"
                          className="discover-view-button"
                          onClick={() => handleViewProfile(sender)}
                        >
                          View Profile
                        </button>

                        {status === "pending" && (
                          <div className="request-response-actions">
                            <button
                              type="button"
                              className="request-accept-button"
                              disabled={updatingId === request._id}
                              onClick={() =>
                                handleRequest(request._id, "Accepted")
                              }
                            >
                              {updatingId === request._id
                                ? "Please wait..."
                                : "Accept Request"}
                            </button>

                            <button
                              type="button"
                              className="request-reject-button"
                              disabled={updatingId === request._id}
                              onClick={() =>
                                handleRequest(request._id, "Rejected")
                              }
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </div>

                      {renderScheduleOptions(request, details)}
                    </article>
                  );
                })
              ) : (
                <p className="request-empty">
                  No incoming requests yet.
                </p>
              )}
            </section>
          )}

          {/* SENT REQUESTS */}
          {activeTab === "sent" && (
            <section className="request-list">
              {sent.length > 0 ? (
                sent.map((request) => {
                  const receiver = request.receiver || {};
                  const details = getRequestDetails(request);
                  const status = request.status?.toLowerCase() || "pending";

                  return (
                    <article
                      className="request-card redesigned-request-card"
                      key={request._id}
                    >
                      {/* PROFILE HEADER */}
                      <div className="redesigned-request-header">
                        <div className="request-person">
                          <div className="request-avatar">
                            {getUserInitials(receiver.name)}
                          </div>

                          <div className="request-user-info">
                            <h3>{receiver.name || "SkillOra Member"}</h3>
                            <p>{receiver.profession || "SkillOra Member"}</p>
                          </div>
                        </div>

                        <span className={getStatusClass(status)}>
                          {formatStatus(status)}
                        </span>
                      </div>

                      {/* LEARNING ARRANGEMENT */}
                      <div className="request-exchange-heading">
                        <div>
                          <span className="request-section-label">
                            LEARNING ARRANGEMENT
                          </span>

                          <h4>
                            {details.isMutual
                              ? "Mutual Skill Exchange"
                              : "Teacher–Learner"}
                          </h4>
                        </div>

                        <span className="request-exchange-icon">
                          {details.isMutual ? "⇄" : "↗"}
                        </span>
                      </div>

                      {/* SKILL DETAILS */}
                      <div className="redesigned-skill-grid">
                        <div className="redesigned-skill-box">
                          <span>YOU WANT TO LEARN</span>
                          <strong>{details.requestedSkill}</strong>
                          <small>From this person</small>
                        </div>

                        <div className="redesigned-skill-box">
                          <span>THEY WILL TEACH</span>
                          <strong>{details.requestedSkill}</strong>
                          <small>To you</small>
                        </div>

                        {details.isMutual && (
                          <>
                            <div className="redesigned-skill-box">
                              <span>YOU CAN TEACH</span>
                              <strong>
                                {details.offeredSkill || "Not specified"}
                              </strong>
                              <small>To this person</small>
                            </div>

                            <div className="redesigned-skill-box">
                              <span>THEY WILL LEARN</span>
                              <strong>
                                {details.offeredSkill || "Not specified"}
                              </strong>
                              <small>From you</small>
                            </div>
                          </>
                        )}
                      </div>

                      {/* MESSAGE */}
                      <div className="redesigned-request-message">
                        <span>YOUR MESSAGE</span>
                        <p>
                          {request.message ||
                            "Skill exchange request sent."}
                        </p>
                      </div>

                      {/* ACTIONS */}
                      <div className="redesigned-request-actions">
                        <button
                          type="button"
                          className="discover-view-button"
                          onClick={() => handleViewProfile(receiver)}
                        >
                          View Profile
                        </button>
                      </div>

                      {/* SESSION SCHEDULING */}
                      {renderScheduleOptions(request, details)}
                    </article>
                  );
                })
              ) : (
                <p className="request-empty">
                  No sent requests yet.
                </p>
              )}
            </section>
          )}
        </div>
      </main>
    </div>
  );
}

export default Requests;
