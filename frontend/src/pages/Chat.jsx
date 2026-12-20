import { useCallback, useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import Sidebar from "../components/Sidebar";
import PageHeaderActions from "../components/PageHeaderActions";
import { API_URL, apiRequest, getToken } from "../utils/api";
import "../styles/features.css";

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || API_URL.replace(/\/api\/?$/, "");

export default function Chat() {
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState("");
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const socketRef = useRef(null);
  const bottomRef = useRef(null);
  const currentUser = (() => { try { return JSON.parse(localStorage.getItem("user")) || {}; } catch { return {}; } })();

  const loadConversations = useCallback(async () => {
    try { const data = await apiRequest("/chat/conversations"); setConversations(data.conversations || []); }
    catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, []);

  const loadMessages = useCallback(async (id) => {
    if (!id) return;
    try { const data = await apiRequest(`/chat/${id}/messages`); setMessages(data.messages || []); }
    catch (e) { setError(e.message); }
  }, []);

  useEffect(() => { Promise.resolve().then(loadConversations); }, [loadConversations]);

  useEffect(() => {
    const token = getToken();
    if (!token) return;
    const socket = io(SOCKET_URL, { auth: { token }, transports: ["websocket", "polling"] });
    socketRef.current = socket;
    socket.on("chat:message", (message) => {
      if (String(message.request) === String(activeId)) setMessages((old) => old.some((m) => m._id === message._id) ? old : [...old, message]);
      loadConversations();
    });
    socket.on("notification:new-message", loadConversations);
    socket.on("connect_error", (e) => setError(`Live chat connection: ${e.message}`));
    return () => { socket.disconnect(); socketRef.current = null; };
  }, [activeId, loadConversations]);

  useEffect(() => {
    if (!activeId) return;
    Promise.resolve().then(() => loadMessages(activeId));
    socketRef.current?.emit("chat:join", activeId, (result) => { if (!result?.ok) setError(result?.message || "Unable to join this chat."); });
  }, [activeId, loadMessages]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  const activeConversation = conversations.find((c) => String(c.requestId) === String(activeId));
  const send = async (event) => {
    event.preventDefault();
    const body = draft.trim();
    if (!body || !activeId || sending) return;
    setSending(true); setError("");
    try {
      const data = await apiRequest(`/chat/${activeId}/messages`, { method: "POST", body: JSON.stringify({ body }) });
      setMessages((old) => old.some((m) => m._id === data.message._id) ? old : [...old, data.message]);
      setDraft(""); loadConversations();
    } catch (e) { setError(e.message); }
    finally { setSending(false); }
  };

  return <div className="dashboard-layout"><Sidebar /><main className="dashboard-main"><header className="dashboard-header"><div><h1>Messages</h1><p>Chat with people whose skill-exchange requests you've accepted.</p></div><PageHeaderActions /></header>
    <section className="feature-panel chat-layout">
      <aside className="chat-conversations"><h2>Conversations</h2>{loading ? <p>Loading conversations…</p> : conversations.length === 0 ? <div className="feature-empty">No accepted connections yet. Accept a skill request to start chatting.</div> : conversations.map((item) => <button key={item.requestId} className={`conversation-item ${String(activeId) === String(item.requestId) ? "selected" : ""}`} onClick={() => { setActiveId(String(item.requestId)); setError(""); }}><span className="conversation-avatar">{item.otherUser?.name?.slice(0,1)?.toUpperCase() || "U"}</span><span className="conversation-copy"><strong>{item.otherUser?.name || "SkillOra member"}</strong><small>{item.skill}</small><small className="conversation-preview">{item.lastMessage?.body || "Start a conversation"}</small></span>{item.unreadCount > 0 && <b className="unread-pill">{item.unreadCount}</b>}</button>)}</aside>
      <div className="chat-main">{activeConversation ? <><div className="chat-topline"><div><strong>{activeConversation.otherUser?.name}</strong><small>{activeConversation.skill} · {activeConversation.exchangeMode === "mutual" ? "Mutual exchange" : "Teacher–learner"}</small></div><span className="live-indicator">Live chat</span></div>{error && <div className="feature-alert">{error}</div>}<div className="chat-messages">{messages.map((message) => { const mine = String(message.sender?._id || message.sender) === String(currentUser._id || currentUser.id); return <div key={message._id} className={`chat-bubble-row ${mine ? "mine" : ""}`}><div className="chat-bubble"><p>{message.body}</p><time>{new Date(message.createdAt).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}</time></div></div>; })}<div ref={bottomRef} /></div><form className="chat-compose" onSubmit={send}><input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={4000} placeholder="Write a message…" aria-label="Message"/><button disabled={!draft.trim() || sending}>{sending ? "Sending…" : "Send"}</button></form></> : <div className="chat-placeholder"><span>✉</span><h2>Your learning conversations</h2><p>Select an accepted connection to view messages and coordinate your next session.</p>{error && <div className="feature-alert">{error}</div>}</div>}</div>
    </section></main></div>;
}
