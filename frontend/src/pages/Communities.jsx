import { useCallback, useEffect, useState } from "react";
import Sidebar from "../components/Sidebar";
import PageHeaderActions from "../components/PageHeaderActions";
import { apiRequest } from "../utils/api";
import "../styles/features.css";

export default function Communities() {
  const [communities, setCommunities] = useState([]);
  const [groups, setGroups] = useState([]);
  const [search, setSearch] = useState("");
  const [groupForm, setGroupForm] = useState({ title: "", description: "", memberIds: "" });
  const [communityForm, setCommunityForm] = useState({ name: "", category: "Technology", description: "", membershipApproval: true });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const load = useCallback(async () => {
    try { const [c, g] = await Promise.all([apiRequest(`/community/communities?search=${encodeURIComponent(search)}`), apiRequest("/community/groups")]); setCommunities(c.communities || []); setGroups(g.groups || []); }
    catch (e) { setError(e.message); }
  }, [search]);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  const createGroup = async (e) => { e.preventDefault(); setBusy(true); setError(""); try { await apiRequest("/community/groups", { method: "POST", body: JSON.stringify({ ...groupForm, memberIds: groupForm.memberIds.split(/[ ,\n]+/).map((x) => x.trim()).filter(Boolean) }) }); setNotice("Private group created."); setGroupForm({ title: "", description: "", memberIds: "" }); await load(); } catch (e2) { setError(e2.message); } finally { setBusy(false); } };
  const createCommunity = async (e) => { e.preventDefault(); setBusy(true); setError(""); try { await apiRequest("/community/communities", { method: "POST", body: JSON.stringify(communityForm) }); setNotice("Community created successfully."); setCommunityForm({ name: "", category: "Technology", description: "", membershipApproval: true }); await load(); } catch (e2) { setError(e2.message); } finally { setBusy(false); } };
  const join = async (id) => { setError(""); setNotice(""); try { const data = await apiRequest(`/community/communities/${id}/join`, { method: "POST", body: JSON.stringify({}) }); setNotice(data.message); await load(); } catch (e) { setError(e.message); } };
  return <div className="dashboard-layout"><Sidebar/><main className="dashboard-main"><header className="dashboard-header"><div><h1>Groups & Communities</h1><p>Build private learning circles and join public skill communities.</p></div><PageHeaderActions/></header>
    {error && <div className="feature-alert">{error}</div>}{notice && <div className="feature-success">{notice}</div>}
    <section className="community-create-grid"><div className="feature-panel"><span className="feature-eyebrow">PRIVATE · INVITE ONLY</span><h2>Create a group</h2><form className="community-form" onSubmit={createGroup}><label>Group name<input required minLength={2} maxLength={100} value={groupForm.title} onChange={(e)=>setGroupForm({...groupForm,title:e.target.value})}/></label><label>Description<input maxLength={1000} value={groupForm.description} onChange={(e)=>setGroupForm({...groupForm,description:e.target.value})}/></label><label>Invite member IDs (optional, comma separated)<textarea rows="2" value={groupForm.memberIds} onChange={(e)=>setGroupForm({...groupForm,memberIds:e.target.value})}/></label><button disabled={busy}>Create private group</button></form></div>
      <div className="feature-panel"><span className="feature-eyebrow">PUBLIC · DISCOVERABLE</span><h2>Create a community</h2><form className="community-form" onSubmit={createCommunity}><label>Community name<input required minLength={3} maxLength={80} value={communityForm.name} onChange={(e)=>setCommunityForm({...communityForm,name:e.target.value})}/></label><label>Category<input required maxLength={60} value={communityForm.category} onChange={(e)=>setCommunityForm({...communityForm,category:e.target.value})}/></label><label>Description<input maxLength={1000} value={communityForm.description} onChange={(e)=>setCommunityForm({...communityForm,description:e.target.value})}/></label><label className="community-check"><input type="checkbox" checked={communityForm.membershipApproval} onChange={(e)=>setCommunityForm({...communityForm,membershipApproval:e.target.checked})}/> Require admin approval for joining</label><button disabled={busy}>Create community</button></form></div></section>
    <section className="feature-section"><div className="feature-section-heading"><div><h2>Your private groups</h2><p>Only invited members can access these conversations.</p></div></div>{groups.length ? <div className="community-grid">{groups.map((g)=><article className="community-card" key={g._id}><h3>{g.title}</h3><p>{g.description || "Private SkillOra learning group"}</p><small>{g.participants.filter((p)=>!p.leftAt).length} members</small><a href="/messages">Open messages →</a></article>)}</div> : <div className="feature-empty">You haven't joined or created a private group yet.</div>}</section>
    <section className="feature-section"><div className="feature-section-heading"><div><h2>Explore communities</h2><p>Find public spaces built around the skills you want to learn.</p></div><input className="community-search" placeholder="Search communities" value={search} onChange={(e)=>setSearch(e.target.value)} onKeyDown={(e)=>{if(e.key==="Enter")load();}}/></div>{communities.length ? <div className="community-grid">{communities.map((c)=><article className="community-card" key={c._id}><span className="feature-eyebrow">{c.category}</span><h3>{c.name}</h3><p>{c.description || "A SkillOra public learning community."}</p><small>{c.memberCount} members · {c.membershipApproval ? "Approval required" : "Open membership"}</small><button onClick={()=>join(c._id)}>Request to join</button></article>)}</div> : <div className="feature-empty">No communities found. Create the first one.</div>}</section>
  </main></div>;
}
