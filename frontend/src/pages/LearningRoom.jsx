
import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { JitsiMeeting } from "@jitsi/react-sdk";
import Sidebar from "../components/Sidebar";

const API_URL = "http://localhost:5000/api";

function LearningRoom() {
  const { sessionId } = useParams();
  const navigate = useNavigate();

  const [session, setSession] = useState(null);
  const [user, setUser] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let isMounted = true;

    const loadSession = async () => {
      const token = localStorage.getItem("token");

      if (!token) {
        navigate("/login");
        return;
      }

      try {
        const storedUser = JSON.parse(
          localStorage.getItem("user") || "{}"
        );

        const response = await fetch(
          `${API_URL}/sessions/${sessionId}`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Unable to access this session.");
        }

        if (!data.session?.roomName) {
          throw new Error("The learning room is not available for this session.");
        }

        if (data.session.status !== "upcoming") {
          throw new Error("This session is no longer available.");
        }

        if (isMounted) {
          setUser(storedUser);
          setSession(data.session);
        }
      } catch (err) {
        if (isMounted) {
          setError(err.message || "Unable to load the learning room.");
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadSession();

    return () => {
      isMounted = false;
    };
  }, [sessionId, navigate]);

  return (
    <div className="dashboard-layout">
      <Sidebar />

      <main className="dashboard-main">
        <header className="dashboard-header">
          <div>
            <h2>SkillOra Learning Room</h2>
            <p>Connect, learn and exchange skills.</p>
          </div>
        </header>

        <div className="profile-page">
          <Link to="/sessions" className="session-back-button">
            ← Back to My Sessions
          </Link>

          {loading && <p>Loading your learning room...</p>}

          {error && (
            <p role="alert">
              {error}
            </p>
          )}

          {!loading && session && !error && (
            <section className="session-detail-card">
              <h2>{session.skill} Learning Session</h2>
              <p>
                You are joining your scheduled SkillOra session.
              </p>

              <div className="learning-room-container">
  <JitsiMeeting
                  domain="meet.jit.si"
                  roomName={session.roomName}
                  userInfo={{
                    displayName:
                      user.name || user.fullName || "SkillOra Member",
                  }}
                  configOverwrite={{
                    startWithAudioMuted: true,
                    startWithVideoMuted: false,
                  }}
                  getIFrameRef={(iframeRef) => {
                    iframeRef.style.width = "100%";
                    iframeRef.style.height = "650px";
                    iframeRef.style.border = "0";
                    iframeRef.style.borderRadius = "12px";
                  }}
                />
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}

export default LearningRoom;
