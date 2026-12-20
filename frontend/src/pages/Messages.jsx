import { useCallback, useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import Sidebar from "../components/Sidebar";
import PageHeaderActions from "../components/PageHeaderActions";
import { API_URL, apiRequest, getToken } from "../utils/api";
import { useLocation, useNavigate } from "react-router-dom";
import "../styles/features.css";

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || API_URL.replace(/\/api\/?$/, "");
const formatTime = (value) => value ? new Date(value).toLocaleString([], { dateStyle: "short", timeStyle: "short" }) : "";

export default function Messages() {
  const location = useLocation();
const navigate = useNavigate();
  const [conversations, setConversations] = useState([]);
  const [received, setReceived] = useState([]);
  const [sent, setSent] = useState([]);
  const [activeId, setActiveId] = useState("");
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [tab, setTab] = useState("chats");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const socketRef = useRef(null);
  const bottomRef = useRef(null);
  const typingTimerRef = useRef(null);
  const [otherTyping, setOtherTyping] = useState(false);
  const currentUserId = (() => { try { const user = JSON.parse(localStorage.getItem("user")) || {}; return String(user._id || user.id || ""); } catch { return ""; } })();
  const activeIdRef = useRef("");
  useEffect(() => { activeIdRef.current = activeId; }, [activeId]);

const refresh = useCallback(async () => {
  try {
    const [c, r, s, g, cm] = await Promise.all([
      apiRequest("/messaging/conversations"),
      apiRequest("/messaging/requests/received"),
      apiRequest("/messaging/requests/sent"),
      apiRequest("/community/groups"),
      apiRequest("/community/communities/mine"),
    ]);

    const nextConversations = [
      ...(c.conversations || []),
      ...(g.groups || []).map((group) => ({
        ...group,
        otherUser: null,
        isGroup: true,
      })),
      ...(cm.communities || []),
    ];

    setConversations(nextConversations);
    setReceived(r.requests || []);
    setSent(s.requests || []);

    return nextConversations;
  } catch (e) {
    setError(e.message);
    return [];
  } finally {
    setLoading(false);
  }
}, []);

  const loadMessages = useCallback(async (id) => {
    if (!id) return;
    try { const data = await apiRequest(`/messaging/conversations/${id}/messages`); setMessages(data.messages || []); }
    catch (e) { setError(e.message); }
  }, []);
  useEffect(() => {
  Promise.resolve().then(refresh);
}, [refresh]);
  useEffect(() => {
  const conversationId = location.state?.conversationId;

  if (!conversationId) return;

  let cancelled = false;

  const openConversation = async () => {
    setTab("chats");
    setError("");

    const list = await refresh();

    if (cancelled) return;

    const exists = list.some(
      (c) => String(c._id) === String(conversationId)
    );

    if (exists) {
      setActiveId(String(conversationId));
    } else {
      setError("Conversation was created, but it was not found in your inbox.");
    }

    navigate("/messages", {
      replace: true,
      state: null,
    });
  };

  openConversation();

  return () => {
    cancelled = true;
  };
}, [location.state, navigate, refresh]);


 
  useEffect(() => {
    const token = getToken(); if (!token) return undefined;
    const socket = io(SOCKET_URL, { auth: { token }, transports: ["polling", "websocket"], upgrade: true, reconnection: true, reconnectionAttempts: 8, reconnectionDelay: 800 }); socketRef.current = socket;
    socket.on("messaging:message", (message) => { if (String(message.conversation) === String(activeIdRef.current)) setMessages((old) => old.some((m) => m._id === message._id) ? old : [...old, message]); refresh(); });
    socket.on("messaging:message-updated", (message) => setMessages((old) => old.map((m) => m._id === message._id ? message : m)));
    socket.on("messaging:message-deleted", ({ messageId, mode, userId }) => { if (mode === "everyone" || String(userId) === currentUserId) setMessages((old) => old.filter((m) => m._id !== messageId)); });
    socket.on("messaging:reaction", ({ messageId, reactions }) => setMessages((old) => old.map((m) => m._id === messageId ? { ...m, reactions } : m)));
    socket.on("messaging:typing", ({ userId, isTyping }) => { if (String(userId) !== currentUserId) setOtherTyping(isTyping); });
    socket.on("notification:new-message", refresh);
    socket.on("notification:new", refresh);
    socket.on("connect_error", (e) => setError(`Live messaging unavailable: ${e.message}`));
    return () => { socket.disconnect(); socketRef.current = null; if (typingTimerRef.current) clearTimeout(typingTimerRef.current); };
  }, [currentUserId, refresh]);

  useEffect(() => {
    if (!activeId) return;
    Promise.resolve().then(() => loadMessages(activeId));
    socketRef.current?.emit("messaging:join", activeId, (result) => { if (!result?.ok) setError(result?.message || "Unable to join this conversation."); });
  }, [activeId, loadMessages]);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  const active = conversations.find((c) => String(c._id) === String(activeId));
  const updateDraft = (value) => {
    setDraft(value);
    if (!activeId) return;
    socketRef.current?.emit("messaging:typing", { conversationId: activeId, isTyping: true });
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => socketRef.current?.emit("messaging:typing", { conversationId: activeId, isTyping: false }), 900);
  };
  const send = async (e) => {
    e.preventDefault(); const body = draft.trim(); if (!body || !activeId || sending) return;
    setSending(true); setError("");
    try {
      const data = await apiRequest(`/messaging/conversations/${activeId}/messages`, { method: "POST", body: JSON.stringify({ body, clientMessageId: crypto.randomUUID() }) });
      setMessages((old) => old.some((m) => m._id === data.message._id) ? old : [...old, data.message]); setDraft(""); refresh();
    } catch (e2) { setError(e2.message); }
    finally { setSending(false); }
  };
  const respond = async (requestId, action) => {
    setError(""); setNotice("");
    try { const data = await apiRequest(`/messaging/requests/${requestId}/respond`, { method: "PATCH", body: JSON.stringify({ action }) }); setNotice(data.message); await refresh(); if (data.conversationId) { setTab("chats"); setActiveId(String(data.conversationId)); } }
    catch (e) { setError(e.message); }
  };
  const react = async (messageId, emoji) => { try { const data = await apiRequest(`/messaging/messages/${messageId}/reactions`, { method: "POST", body: JSON.stringify({ emoji }) }); setMessages((old) => old.map((m) => m._id === messageId ? { ...m, reactions: data.reactions } : m)); } catch (e) { setError(e.message); } };
  const remove = async (messageId, mode) => { if (!window.confirm(mode === "everyone" ? "Delete this message for everyone?" : "Remove this message from your view?")) return; try { await apiRequest(`/messaging/messages/${messageId}`, { method: "DELETE", body: JSON.stringify({ mode }) }); setMessages((old) => old.filter((m) => m._id !== messageId)); } catch (e) { setError(e.message); } };
  const edit = async (message) => { const body = window.prompt("Edit your message", message.body); if (body == null || !body.trim() || body.trim() === message.body) return; try { const data = await apiRequest(`/messaging/messages/${message._id}`, { method: "PATCH", body: JSON.stringify({ body }) }); setMessages((old) => old.map((m) => m._id === message._id ? data.message : m)); } catch (e) { setError(e.message); } };

  return <div className="dashboard-layout"><Sidebar /><main className="dashboard-main"><header className="dashboard-header"><div><h1>Messages</h1>
  <p>Connect directly with SkillOra members and start learning together.</p>
  </div><PageHeaderActions /></header>
    <section className="feature-panel chat-layout messaging-layout">
      <aside className="chat-conversations"><div className="messaging-tabs"><button className={tab === "chats" ? "active" : ""} onClick={() => setTab("chats")}>Chats <span>{conversations.length}</span></button><button className={tab === "received" ? "active" : ""} onClick={() => setTab("received")}>Requests <span>{received.length}</span></button><button className={tab === "sent" ? "active" : ""} onClick={() => setTab("sent")}>Sent</button></div>
        {tab === "chats" && (loading ? <p>Loading conversations…</p> : conversations.length ? conversations.map((c) => <button key={c._id} className={`conversation-item ${String(activeId) === String(c._id) ? "selected" : ""}`} onClick={() => { setOtherTyping(false); setActiveId(String(c._id)); setError(""); }}><span className="conversation-avatar">{c.otherUser?.name?.slice(0, 1)?.toUpperCase() || "U"}</span><span className="conversation-copy"><strong>{c.isGroup || c.isCommunity ? c.title : c.otherUser?.name || "SkillOra member"}</strong><small>{c.lastMessage?.body || (c.isGroup ? "Group conversation" : c.isCommunity ? "Community conversation" : "Start a conversation")}</small></span>{c.unreadCount > 0 && <b className="unread-pill">{c.unreadCount}</b>}</button>) : <div className="feature-empty">No direct conversations yet. Visit Discover People to start one.</div>)}
        {tab === "received" && (received.length ? received.map((r) => <article className="message-request-card" key={r._id}><strong>{r.sender?.name || "SkillOra member"}</strong><p>{r.initialMessage}</p><small>{formatTime(r.createdAt)}</small><div><button onClick={() => respond(r._id, "accept")}>Accept</button><button className="subtle-button" onClick={() => respond(r._id, "reject")}>Reject</button></div></article>) : <div className="feature-empty">No new message requests.</div>)}
        {tab === "sent" && (sent.length ? sent.map((r) => <article className="message-request-card" key={r._id}><strong>To {r.recipient?.name || "SkillOra member"}</strong><p>{r.initialMessage}</p><small>{r.status} · {formatTime(r.createdAt)}</small></article>) : <div className="feature-empty">You haven't sent any direct message requests.</div>)}
      </aside>
      <div className="chat-main">{error && <div className="feature-alert">{error}</div>}{notice && <div className="feature-success">{notice}</div>}{active && tab === "chats" ? <><div className="chat-topline"><div><strong>{active.isGroup || active.isCommunity ? active.title : active.otherUser?.name || "SkillOra member"}</strong><small>{otherTyping ? "Typing…" : active.isGroup ? "Private group" : active.isCommunity ? "Public community" : "Direct conversation"}</small></div><span className="live-indicator">Private chat</span></div><div className="chat-messages">{messages.length ? messages.map((m) => { const mine = String(m.sender?._id || m.sender) === currentUserId; return <div key={m._id} className={`chat-bubble-row ${mine ? "mine" : ""}`}><div className="chat-bubble"><p>{m.deletedForEveryoneAt ? "Message deleted" : m.body}</p><time>{formatTime(m.createdAt)} {m.editedAt ? "· edited" : ""}</time><div className="message-actions"><button onClick={() => react(m._id, "👍")}>👍</button><button onClick={() => react(m._id, "❤️")}>❤️</button>{mine && <><button onClick={() => edit(m)}>Edit</button><button onClick={() => remove(m._id, "everyone")}>Delete all</button></>}<button onClick={() => remove(m._id, "me")}>Remove</button></div>{m.reactions?.length > 0 && <small>{m.reactions.map((r) => r.emoji).join(" ")}</small>}</div></div>; }) : <div className="feature-empty">Say hello and start the conversation.</div>}<div ref={bottomRef} /></div><form className="chat-compose" onSubmit={send}><input value={draft} onChange={(e) => updateDraft(e.target.value)} maxLength={10000} placeholder="Write a message…" aria-label="Message"/><button disabled={!draft.trim() || sending}>{sending ? "Sending…" : "Send"}</button></form></> :
       <div className="chat-placeholder">
  <span>✉</span>

  <h2>
    {tab === "received"
      ? "Message requests"
      : tab === "sent"
      ? "Sent requests"
      : "Your conversations"}
  </h2>

  <p>
    {tab === "chats"
      ? "Choose a conversation or discover members to start chatting."
      : "Select a request from the list to review it."}
  </p>
</div>}</div>
    </section></main></div>;
}
