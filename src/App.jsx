import React, { useEffect, useMemo, useState } from "react";
import {
  CalendarDays, List, MapPin, Users, Settings, LogOut, Plus, Search,
  Pencil, Trash2, X, Music2, Clock3, MapPinned, RefreshCw, Menu
} from "lucide-react";
import { supabase } from "./supabase";

const thaiDate = (value, options = {}) => {
  if (!value) return "-";
  return new Intl.DateTimeFormat("th-TH-u-ca-buddhist", {
    day: "numeric", month: "long", year: "numeric", ...options
  }).format(new Date(`${value}T00:00:00`));
};
const shortDate = (value) => {
  if (!value) return "-";
  return new Intl.DateTimeFormat("th-TH-u-ca-buddhist", {
    day: "numeric", month: "short", year: "2-digit"
  }).format(new Date(`${value}T00:00:00`));
};
const emptyEvent = {
  event_name: "", event_date: "", event_time: "", location: "",
  latitude: "", longitude: "", status: "กำหนดการ", responsible_person: "", notes: ""
};

export default function App() {
  const [session, setSession] = useState(null);
  const [booting, setBooting] = useState(true);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [teams, setTeams] = useState([]);
  const [teamId, setTeamId] = useState("");
  const [events, setEvents] = useState([]);
  const [profile, setProfile] = useState(null);
  const [role, setRole] = useState("");
  const [tab, setTab] = useState("events");
  const [query, setQuery] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyEvent);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!supabase) { setBooting(false); return; }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setBooting(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session?.user) loadWorkspace();
    else { setTeams([]); setEvents([]); setProfile(null); setRole(""); setTeamId(""); }
  }, [session?.user?.id]);

  useEffect(() => { if (teamId) loadEvents(); }, [teamId]);

  async function loadWorkspace() {
    const uid = session.user.id;
    const [{ data: p }, { data: memberships, error }] = await Promise.all([
      supabase.from("profiles").select("id, username, display_name").eq("id", uid).maybeSingle(),
      supabase.from("team_members").select("team_id, role, teams(id, team_name)").eq("user_id", uid)
    ]);
    if (error) { setNotice(`โหลดทีมไม่สำเร็จ: ${error.message}`); return; }
    setProfile(p);
    const mapped = (memberships || []).map(m => ({
      id: m.team_id, team_name: m.teams?.team_name || "ทีมที่ไม่มีชื่อ", role: m.role
    }));
    setTeams(mapped);
    if (mapped.length) {
      setTeamId(current => mapped.some(t => t.id === current) ? current : mapped[0].id);
      setRole(mapped[0].role);
    }
  }

  async function loadEvents() {
    const { data, error } = await supabase.from("events")
      .select("id, team_id, event_name, event_date, event_time, location, latitude, longitude, status, responsible_person, notes, created_by, created_at, updated_at")
      .eq("team_id", teamId).order("event_date", { ascending: true });
    if (error) setNotice(`โหลดคิวงานไม่สำเร็จ: ${error.message}`);
    else setEvents(data || []);
    const selected = teams.find(t => t.id === teamId);
    if (selected) setRole(selected.role);
  }

  async function login(e) {
    e.preventDefault(); setLoginError(""); setBusy(true);
    try {
      // Username sign-in is handled by a Supabase Edge Function.
      const { data, error } = await supabase.functions.invoke("login-username", {
        body: { username: username.trim(), password }
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (!data?.access_token || !data?.refresh_token) throw new Error("ระบบเข้าสู่ระบบส่ง token กลับมาไม่ครบ");
      const { error: setError } = await supabase.auth.setSession({
        access_token: data.access_token, refresh_token: data.refresh_token
      });
      if (setError) throw setError;
    } catch (err) { setLoginError(err.message || "เข้าสู่ระบบไม่สำเร็จ"); }
    finally { setBusy(false); }
  }

  async function logout() { await supabase.auth.signOut(); }
  function openNew() { setEditing(null); setForm(emptyEvent); setShowForm(true); }
  function openEdit(item) {
    setEditing(item);
    setForm({ ...emptyEvent, ...item, latitude: item.latitude ?? "", longitude: item.longitude ?? "" });
    setShowForm(true);
  }
  async function saveEvent(e) {
    e.preventDefault(); setBusy(true); setNotice("");
    const payload = {
      team_id: teamId, event_name: form.event_name.trim(), event_date: form.event_date,
      event_time: form.event_time || null, location: form.location.trim() || null,
      latitude: form.latitude === "" ? null : Number(form.latitude),
      longitude: form.longitude === "" ? null : Number(form.longitude),
      status: form.status || "กำหนดการ",
      responsible_person: form.responsible_person.trim() || null,
      notes: form.notes.trim() || null
    };
    try {
      const result = editing
        ? await supabase.from("events").update(payload).eq("id", editing.id).eq("team_id", teamId)
        : await supabase.from("events").insert({ ...payload, created_by: session.user.id });
      if (result.error) throw result.error;
      setShowForm(false); await loadEvents(); setNotice(editing ? "บันทึกการแก้ไขแล้ว" : "เพิ่มคิวงานแล้ว");
    } catch (err) { setNotice(`บันทึกไม่สำเร็จ: ${err.message}`); }
    finally { setBusy(false); }
  }
  async function deleteEvent(item) {
    if (!confirm(`ยืนยันลบงาน “${item.event_name}” หรือไม่?`)) return;
    const { error } = await supabase.from("events").delete().eq("id", item.id).eq("team_id", teamId);
    if (error) setNotice(`ลบไม่สำเร็จ: ${error.message}`);
    else { setNotice("ลบคิวงานแล้ว"); loadEvents(); }
  }
  async function useCurrentLocation() {
    if (!navigator.geolocation) return setNotice("อุปกรณ์นี้ไม่รองรับ GPS");
    navigator.geolocation.getCurrentPosition(
      pos => setForm(f => ({ ...f, latitude: String(pos.coords.latitude), longitude: String(pos.coords.longitude) })),
      err => setNotice(`อ่านตำแหน่งไม่ได้: ${err.message}`),
      { enableHighAccuracy: true, timeout: 12000 }
    );
  }

  const selectedTeam = teams.find(t => t.id === teamId);
  const canEdit = ["admin", "editor"].includes(role);
  const filteredEvents = useMemo(() => events.filter(e =>
    [e.event_name, e.location, e.responsible_person, e.notes].filter(Boolean)
      .some(v => v.toLowerCase().includes(query.toLowerCase()))
  ), [events, query]);
  const upcoming = filteredEvents.filter(e => e.event_date >= new Date().toISOString().slice(0, 10));

  if (!supabase) return <SetupScreen />;
  if (booting) return <div className="center-screen">กำลังเชื่อมต่อระบบ...</div>;
  if (!session) return <main className="login-page">
    <section className="login-card">
      <div className="brand-mark"><Music2 size={30}/></div>
      <p className="eyebrow">MOLAM SCHEDULE</p>
      <h1>คิวงานหมอลำ</h1>
      <p className="muted">เข้าสู่ระบบเพื่อดูตารางงานของทีม</p>
      <form onSubmit={login} className="form-stack">
        <label>ชื่อผู้ใช้<input value={username} onChange={e=>setUsername(e.target.value)} autoComplete="username" required placeholder="กรอกชื่อผู้ใช้"/></label>
        <label>รหัสผ่าน<input type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" required placeholder="กรอกรหัสผ่าน"/></label>
        {loginError && <p className="error">{loginError}</p>}
        <button className="primary full" disabled={busy}>{busy ? "กำลังเข้าสู่ระบบ..." : "เข้าสู่ระบบ"}</button>
      </form>
      <p className="tiny muted">ข้อมูลคิวงานจะแสดงเฉพาะสมาชิกที่ได้รับอนุญาต</p>
    </section>
  </main>;

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark small"><Music2 size={20}/></span><div><b>คิวงานหมอลำ</b><small>จัดการงานแสดง</small></div></div>
      <div className="team-picker"><label>ทีมที่ใช้งาน</label><select value={teamId} onChange={e=>setTeamId(e.target.value)}>
        {teams.map(t=><option key={t.id} value={t.id}>{t.team_name}</option>)}
      </select></div>
      <nav>
        <button className={tab==="events"?"nav-item active":"nav-item"} onClick={()=>setTab("events")}><CalendarDays/>คิวงาน</button>
        <button className={tab==="members"?"nav-item active":"nav-item"} onClick={()=>setTab("members")}><Users/>สมาชิก</button>
        <button className={tab==="settings"?"nav-item active":"nav-item"} onClick={()=>setTab("settings")}><Settings/>ตั้งค่า</button>
      </nav>
      <div className="sidebar-bottom"><div className="user-chip"><div className="avatar">{(profile?.display_name || username || "U").slice(0,1)}</div><div><b>{profile?.display_name || profile?.username || "สมาชิก"}</b><small>{role || "member"}</small></div></div><button className="logout" onClick={logout}><LogOut size={17}/>ออกจากระบบ</button></div>
    </aside>
    <main className="main">
      <header className="topbar"><div><p className="eyebrow">DASHBOARD / {selectedTeam?.team_name || "ทีมของคุณ"}</p><h1>{tab==="events"?"ตารางคิวงาน":tab==="members"?"สมาชิกทีม":"ตั้งค่า"}</h1></div><div className="top-actions"><span className="today">{thaiDate(new Date().toISOString().slice(0,10))}</span>{canEdit && tab==="events" && <button className="primary" onClick={openNew}><Plus size={18}/>เพิ่มคิวงาน</button>}</div></header>
      {notice && <div className="notice" role="status">{notice}<button onClick={()=>setNotice("")}><X size={16}/></button></div>}
      {tab==="events" && <>
        <section className="stats">
          <div className="stat-card"><span>คิวงานทั้งหมด</span><b>{events.length}</b><small>ในทีมนี้</small></div>
          <div className="stat-card"><span>งานที่กำลังจะมาถึง</span><b>{upcoming.length}</b><small>ตั้งแต่วันนี้เป็นต้นไป</small></div>
          <div className="stat-card"><span>บทบาทของคุณ</span><b className="role-value">{role || "-"}</b><small>{selectedTeam?.team_name || "ยังไม่ได้เลือกทีม"}</small></div>
        </section>
        <section className="panel">
          <div className="panel-head"><div><h2>รายการคิวงาน</h2><p className="muted">เรียงตามวันที่แสดง</p></div><div className="search-box"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="ค้นหาชื่องานหรือสถานที่"/></div></div>
          {!teams.length ? <div className="empty"><Users size={34}/><b>บัญชีนี้ยังไม่มีทีม</b><p>ให้ผู้ดูแลเพิ่มบัญชีนี้เข้า team_members ก่อน</p></div> :
          !filteredEvents.length ? <div className="empty"><CalendarDays size={34}/><b>ยังไม่มีคิวงาน</b><p>เมื่อเพิ่มงานแล้ว รายการจะแสดงที่นี่</p>{canEdit && <button className="primary" onClick={openNew}><Plus size={17}/>เพิ่มคิวงานแรก</button>}</div> :
          <div className="event-list">{filteredEvents.map(item=><article className="event-row" key={item.id}>
            <div className="date-tile"><b>{new Intl.DateTimeFormat("th-TH-u-ca-buddhist",{day:"2-digit"}).format(new Date(`${item.event_date}T00:00:00`))}</b><small>{new Intl.DateTimeFormat("th-TH-u-ca-buddhist",{month:"short",year:"2-digit"}).format(new Date(`${item.event_date}T00:00:00`))}</small></div>
            <div className="event-info"><div className="event-title-line"><h3>{item.event_name}</h3><span className="status">{item.status}</span></div><div className="event-meta"><span><Clock3 size={14}/>{item.event_time?.slice(0,5) || "ไม่ระบุเวลา"}</span><span><MapPin size={14}/>{item.location || "ไม่ระบุสถานที่"}</span>{item.responsible_person && <span><Users size={14}/>{item.responsible_person}</span>}</div>{item.notes && <p className="notes">{item.notes}</p>}</div>
            <div className="row-actions">{item.latitude && item.longitude && <a title="เปิดแผนที่" target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${item.latitude},${item.longitude}`}><MapPinned size={17}/></a>}{canEdit && <><button title="แก้ไข" onClick={()=>openEdit(item)}><Pencil size={17}/></button><button title="ลบ" onClick={()=>deleteEvent(item)}><Trash2 size={17}/></button></>}</div>
          </article>)}</div>}
        </section>
      </>}
      {tab==="members" && <section className="panel"><div className="panel-head"><div><h2>สมาชิกทีม</h2><p className="muted">แสดงเฉพาะสมาชิกของทีมที่เลือก</p></div></div><div className="empty"><Users size={34}/><b>หน้าจัดการสมาชิกอยู่ในขั้นตอนถัดไป</b><p>ฐานข้อมูลปัจจุบันมี team_members แล้ว เราจะเพิ่มการจัดการสมาชิกโดยตรวจสิทธิ์ Admin ก่อน</p></div></section>}
      {tab==="settings" && <section className="panel"><h2>ตั้งค่า</h2><div className="setting-row"><div><b>ทีมที่ใช้งาน</b><p className="muted">เปลี่ยนทีมที่ต้องการดูคิวงาน</p></div><select value={teamId} onChange={e=>setTeamId(e.target.value)}>{teams.map(t=><option key={t.id} value={t.id}>{t.team_name}</option>)}</select></div><div className="setting-row"><div><b>บัญชีผู้ใช้</b><p className="muted">{profile?.username || session.user.email || session.user.id}</p></div><button className="secondary" onClick={logout}>ออกจากระบบ</button></div></section>}
    </main>
    {showForm && <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setShowForm(false)}}><section className="modal">
      <div className="modal-head"><div><p className="eyebrow">{editing?"EDIT EVENT":"NEW EVENT"}</p><h2>{editing?"แก้ไขคิวงาน":"เพิ่มคิวงานใหม่"}</h2></div><button className="icon-button" onClick={()=>setShowForm(false)}><X/></button></div>
      <form onSubmit={saveEvent} className="event-form">
        <label className="wide">ชื่องานแสดง *<input required value={form.event_name} onChange={e=>setForm({...form,event_name:e.target.value})} placeholder="เช่น งานบุญบั้งไฟ"/></label>
        <label>วันที่แสดง *<input required type="date" value={form.event_date} onChange={e=>setForm({...form,event_date:e.target.value})}/>{form.event_date && <small className="muted">แสดงผล: {thaiDate(form.event_date)}</small>}</label>
        <label>เวลา<input type="time" value={form.event_time || ""} onChange={e=>setForm({...form,event_time:e.target.value})}/></label>
        <label className="wide">สถานที่<input value={form.location || ""} onChange={e=>setForm({...form,location:e.target.value})} placeholder="ชื่อสถานที่ / ที่อยู่"/></label>
        <label>ละติจูด<input type="number" step="any" value={form.latitude} onChange={e=>setForm({...form,latitude:e.target.value})} placeholder="เช่น 15.1234"/></label>
        <label>ลองจิจูด<input type="number" step="any" value={form.longitude} onChange={e=>setForm({...form,longitude:e.target.value})} placeholder="เช่น 103.1234"/></label>
        <div className="wide"><button type="button" className="secondary" onClick={useCurrentLocation}><MapPin size={16}/>ใช้ตำแหน่ง GPS ปัจจุบัน</button></div>
        <label>สถานะ<select value={form.status} onChange={e=>setForm({...form,status:e.target.value})}><option>กำหนดการ</option><option>ยืนยันแล้ว</option><option>เสร็จสิ้น</option><option>ยกเลิก</option></select></label>
        <label>ผู้รับผิดชอบ<input value={form.responsible_person || ""} onChange={e=>setForm({...form,responsible_person:e.target.value})}/></label>
        <label className="wide">หมายเหตุ<textarea rows="3" value={form.notes || ""} onChange={e=>setForm({...form,notes:e.target.value})}/></label>
        <div className="modal-actions wide"><button type="button" className="secondary" onClick={()=>setShowForm(false)}>ยกเลิก</button><button className="primary" disabled={busy}>{busy?"กำลังบันทึก...":"บันทึกคิวงาน"}</button></div>
      </form>
    </section></div>}
  </div>;
}

function SetupScreen() {
  return <main className="login-page"><section className="login-card"><div className="brand-mark"><Music2/></div><h1>ตั้งค่า Supabase</h1><p className="muted">สร้างไฟล์ <code>.env</code> จาก <code>.env.example</code> แล้วใส่ Project URL และ Publishable/anon key ของโปรเจกต์</p><pre>VITE_SUPABASE_URL=...{"\n"}VITE_SUPABASE_ANON_KEY=...</pre><p className="tiny muted">ห้ามใส่ service_role key ในเว็บเบราว์เซอร์เด็ดขาด</p></section></main>;
}
