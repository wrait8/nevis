/* connects the interface to the real server */
let token = localStorage.getItem("token"), source, state;
const api = async (p, body, raw) => {
  const r = await fetch(p, { method: "POST", headers: token ? { Authorization: "Bearer " + token } : {}, body: raw ? body : JSON.stringify(body) });
  const j = await r.json(); if (!r.ok) { if (r.status === 401) signIn(); throw new Error(j.error); } return j;
};
let send_ = (a) => api("/api/act", a).catch((e) => alert(e.message));
const upload = async (f) => (await api("/api/upload?name=" + encodeURIComponent(f.name || "file"), f, true)).url;
const room = () => R[cur];
const FIELDS = ["status", "bio", "pronouns", "presence", "banner", "card", "ring", "friends", "pic", "banpic", "songUrl", "song"];
Object.defineProperty(DOT, "offline", { value: "⚪" });
for (const k in U) delete U[k]; for (const k in P) if (k !== "You") delete P[k];
R.length = 0; R.push({ n: "general", t: "", u: 0, m: [] }); cur = 0; me.friends = [];

store = () => {
  try { localStorage.setItem("demo-me", JSON.stringify(me)); } catch {}
  if (token) send_({ type: "profile", profile: Object.fromEntries(FIELDS.map((k) => [k, k === "song" ? me.songName || "" : me[k]])) });
};
function toMsg(m) {
  if (m.kind === "text") return m.body;
  return { emoji: m.url.startsWith("https://fonts.gstatic.com/") || m.url.startsWith("/e/"), [m.kind]: m.url, name: m.body, toString: () => ({ video: "🎬 ", img: "📷 ", audio: "🎵 ", file: "📎 " })[m.kind] + m.body };
}
function sync(s) {
  state = s; const mine = s.users[s.me], at = room()?.id, seen = Object.fromEntries(R.map((r) => [r.id, [r.m.length, r.u]]));
  for (const k of FIELDS) if (k !== "song") me[k] = mine[k];
  me.name = s.me; me.songName = mine.song; song = mine.songUrl ? { name: mine.song } : null;
  for (const [n, u] of Object.entries(s.users)) if (n !== s.me) { U[n] = { ...u, name: n }; P[n] = [u.presence, u.status]; }
  R.length = 0;
  for (const r of s.rooms) R.push({
    id: r.id, n: r.name, code: r.code, members: r.members, pin: r.pin, t: r.dm ? "Direct message" : r.desc || (r.public ? "Public room" : "Private room"),
    pic: r.pic, owner: r.owner, admins: r.admins || [], desc: r.desc, pub: r.public, readOnly: r.readOnly, ro: r.readOnly && r.owner !== s.me && !(r.admins || []).includes(s.me),
    u: seen[r.id] ? seen[r.id][1] + Math.max(0, r.msgs.length - seen[r.id][0]) : 0,
    m: r.msgs.map((m) => Object.assign([m.from === s.me ? "You" : m.from, new Date(m.at).toTimeString().slice(0, 5), toMsg(m), m.likes.length, m.reply], { id: m.id, cid: m.cid, edited: m.edited, fwd: m.fwd, text: m.kind === "text" })),
  });
  if (!R.length) R.push({ id: "", n: "No chats", t: "Search for a room to join", u: 0, m: [], ro: true });
  addWaiting();
  cur = Math.max(0, R.findIndex((r) => r.id === at));
  const log = $("log"), stick = log.scrollHeight - log.scrollTop - log.clientHeight < 80, top = log.scrollTop;
  apply(); open(cur); if (!stick) log.scrollTop = top;
  if (page !== "Messages") profile();
}
const openLocal = open;
open = function (i) {
  openLocal(i); const r = R[i];
  [...$("log").children].forEach((row, k) => {
    const x = r.m[k];
    row.querySelectorAll(".act button").forEach((b) => {
      const t = b.textContent;
      if (t.startsWith("👍")) { b.textContent = x[3] ? "👍 " + x[3] : "👍"; b.onclick = () => send_({ type: "react", room: r.id, id: x.id }); }
      if (t === "Pin") b.onclick = () => send_({ type: "pin", room: r.id, text: x[0] + ": " + x[2] });
      if (t === "Save") b.remove();
    });
  });
};
async function sendText() {
  const body = $("t").value.trim(); if (!body) return; const r = room(), quoted = reply; $("t").value = ""; reply = "";
  await send_({ type: "send", room: r.id, body, reply: quoted });
}
$("s").onclick = sendText;
$("t").onkeydown = (e) => { if (e.key === "Enter" && me.enter && !e.isComposing) sendText(); };
post = async (msg) => {
  const r = room();
  if (msg.sticker) return send_({ type: "send", room: r.id, kind: "img", url: msg.img, body: msg.name });
  if (typeof msg === "string") return send_({ type: "send", room: r.id, body: msg });
  const kind = msg.img ? "img" : msg.video ? "video" : msg.audio ? "audio" : "file";
  const wait = el("div", "dim", "Uploading " + (msg.name || "") + "…"); document.querySelector("footer").before(wait);
  try { const url = await upload(new File([await (await fetch(msg[kind])).blob()], msg.name || "image.gif")); await send_({ type: "send", room: r.id, kind, url, body: msg.name || "image" }); }
  catch (e) { alert(e.message); }
  finally { wait.remove(); }
};
const sendImage = (f) => post({ img: URL.createObjectURL(f), name: f.name });
$("file").onchange = (e) => { if (e.target.files[0]) sendImage(e.target.files[0]); e.target.value = ""; };
$("gifb").onclick = () => gifPanel(sendImage);
keepSong = async (f) => {
  try { me.songUrl = f ? await upload(f) : ""; me.songName = f ? f.name.replace(/\.[^.]+$/, "") : ""; store(); } catch (e) { alert(e.message); }
};
songCard = (u = me) => {
  const name = u === me ? me.songName : u.song;
  return u.songUrl ? track({ audio: u.songUrl, name }) : el("div", "song", "🎵 No profile song yet");
};
function show_(name) { const i = R.findIndex((r) => r.n === name); if (i < 0) return; $("prof").close(); tab("Messages"); open(i); document.body.classList.add("open"); }
message = async (n) => { await send_({ type: "dm", user: n }); setTimeout(() => show_(n), 300); };
const enter = async (a, name) => { await send_(a); setTimeout(() => show_(name), 300); };
$("q").oninput = () => {
  rooms(); const q = $("q").value.trim().toLowerCase(), code = q.match(/#\/room\/([\w-]+)/), out = [];
  if (code) out.push(btn("Join from link", async () => { await send_({ type: "join", name: code[1] }); $("q").value = ""; $("extra").replaceChildren(); }, "room"));
  else if (q) {
    Object.keys(U).filter((n) => ("@" + n).includes(q)).forEach((n) => out.push(btn("👤 " + n, () => person(n), "room")));
    state.public.filter((n) => n.includes(q.replace("#", ""))).forEach((n) => out.push(btn("🌐 Join #" + n, () => { $("q").value = ""; $("extra").replaceChildren(); enter({ type: "join", name: n }, n); }, "room")));
  }
  $("extra").replaceChildren(...out);
};
$("newroom").onclick = () => {
  const n = el("input", "field"), l = el("label", "row", "Public (anyone can find it)"), c = el("input");
  n.placeholder = "Room name"; n.maxLength = 30; c.type = "checkbox"; l.append(c);
  screen(el("h2", "", "New room"), n, l, btn("Create", () => { const name = n.value.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "-"); if (name) enter({ type: "create", name, public: c.checked }, name); }));
};
const groupAll = group;
group = function () {
  const r = room(); if (U[r.n]) return person(r.n);
  const kept = { ...P };
  for (const k in P) if (k !== "You" && !r.members.includes(k)) delete P[k];
  groupAll(); Object.assign(P, kept);
  const link = [...$("prof").querySelectorAll("button")].find((b) => b.textContent === "Copy room link");
  if (link) link.onclick = () => { link.textContent = location.origin + "/#/room/" + (r.code || r.n); navigator.clipboard?.writeText(link.textContent); };
};
$("name").parentElement.onclick = $("ha").onclick = () => group();
const editLocal = editProfile;
editProfile = () => { editLocal(); $("prof").querySelector(".box").remove(); };
$("call").hidden = true;

function connect() {
  source?.close(); source = new EventSource("/api/events?token=" + token);
  source.onmessage = (e) => sync(JSON.parse(e.data));
  // EventSource retries by itself; if it gives up, check the sign-in (a 401 opens it) and reconnect
  source.onerror = () => { if (source.readyState === 2) setTimeout(() => api("/api/act", { type: "ping" }).catch((e) => { if (e.message !== "Sign in again") connect(); }), 3000); };
}
signIn = function () {
  source?.close(); token = null; localStorage.removeItem("token");
  const d = $("login"), field = (ph, type) => { const i = el("input", "field"); i.placeholder = ph; i.type = type; return i; };
  const u = field("Username", "text"), pw = field("Password (6+ characters)", "password"), code = field("Invite code (new accounts only)", "text"), err = el("p", "dim");
  err.setAttribute("role", "alert");
  d.replaceChildren(el("div", "av big", "💬"), el("h2", "", "Welcome to Chat"), u, pw, code, btn("Sign in", async () => {
    try { token = (await api("/api/join", { name: u.value.trim(), password: pw.value, invite: code.value.trim() })).token; localStorage.setItem("token", token); me.login = true; d.close(); tab("Messages"); connect(); }
    catch (e) { token = null; err.textContent = e.message; }
  }), err);
  if (!d.open) d.showModal();
};
if ($("login").open) $("login").close();
if (token) connect(); else signIn();
$("call").style.display = "none";
$("s").addEventListener("click", () => ($("menu").hidden = true));
$("t").addEventListener("keydown", (e) => { if (e.key === "Enter") $("menu").hidden = true; });
$("inv").onclick = () => ($("code").textContent = "Send friends this address: " + location.origin + " and invite code: " + state.invite);
removeMsgs = (keys) => send_({ type: "delete", room: room().id, ids: [...keys] });

/* group settings: owner, admins, members */
const isAdmin = (r, n = state.me) => r.owner === n || (r.admins || []).includes(n);
const roleOf = (r, n) => (r.owner === n ? "Owner" : (r.admins || []).includes(n) ? "Admin" : "");
function groupSettings(id) {
  const r = R.find((x) => x.id === id); if (!r) return $("prof").close();
  const again = () => setTimeout(() => groupSettings(id), 300), owner = r.owner === state.me;
  const run = async (a) => { await send_({ ...a, room: id }); again(); };
  const check = (label, on) => { const l = el("label", "row", label), i = el("input"); i.type = "checkbox"; i.checked = !!on; l.append(i); return [l, i]; };
  const name = el("input", "field"), desc = el("input", "field"); name.value = r.n; name.maxLength = 30; desc.value = r.desc || ""; desc.maxLength = 160; desc.placeholder = "Description";
  name.setAttribute("aria-label", "Group name"); desc.setAttribute("aria-label", "Description");
  const [l1, locked] = check("Only admins can post", r.readOnly), [l2, pub] = check("Public (anyone can find it)", r.pub);
  const nodes = [el("h2", "", "Group settings"), name, desc, l1, l2, btn("Save", () => run({ type: "settings", name: name.value, desc: desc.value, readOnly: locked.checked, public: pub.checked })), el("h3", "", "Members")];
  const list = el("div", "group");
  for (const n of r.members) {
    const row = el("div", "member"), t = el("span"); t.append(el("strong", "", n), el("small", "", roleOf(r, n) || "Member")); row.append(el("span", "av", n[0]), t);
    paint(row.firstChild, n === state.me ? me : U[n]);
    if (owner && n !== state.me) row.append(btn(r.admins.includes(n) ? "Remove admin" : "Make admin", () => run({ type: "role", user: n, admin: !r.admins.includes(n) })));
    if (n !== state.me && n !== r.owner && (owner || !isAdmin(r, n))) row.append(btn("Remove", () => run({ type: "kick", user: n })));
    list.append(row);
  }
  nodes.push(list);
  const others = Object.keys(U).filter((n) => !r.members.includes(n));
  if (others.length) nodes.push(el("h3", "", "Add people"), ...others.map((n) => btn("＋ " + n, () => run({ type: "add", user: n }))));
  screen(...nodes);
}
const groupView = group;
group = function () {
  const r = room(); groupView(); if (U[r.n] || !r.members) return;
  const p = $("prof");
  p.querySelectorAll(".member").forEach((row, i) => { const role = roleOf(r, Object.keys(P).map((n) => (n === "You" ? state.me : n)).filter((n) => r.members.includes(n))[i]); if (role) row.querySelector("strong").append(" · " + role); });
  if (isAdmin(r)) p.querySelector("h2").after(btn("⚙ Group settings", () => groupSettings(r.id)));
  const danger = (label, type) => btn(label, async (e) => { if (e.target.textContent === label) return void (e.target.textContent = "Tap again to confirm"); await send_({ type, room: r.id }); p.close(); tab("Messages"); document.body.classList.remove("open"); });
  if (r.owner !== state.me) p.append(danger("Leave group", "leave"));
  else if (r.id !== "general") p.append(danger("Delete group", "destroy"));
};
$("name").parentElement.onclick = $("ha").onclick = () => group();

/* edit, forward, search and install */
const style_ = el("style", "", "#editing{display:flex;justify-content:space-between;margin:0 16px 4px;color:var(--a);font-size:12px}#editing[hidden],#find[hidden]{display:none}.fwd{display:block;font-size:11px;color:#c4a1ff}#find{padding:6px 12px;border-bottom:1px solid #222;max-height:45%;overflow-y:auto;flex:none}#find button{display:block;width:100%;text-align:left;padding:7px 0;border-bottom:1px solid #1d1d1d;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.flash{outline:2px solid var(--a);border-radius:10px}");
document.head.append(style_);
let editing = null;
const note = el("div"); note.id = "editing"; note.hidden = true; document.querySelector("footer").before(note);
function stopEdit() { if (editing) $("t").value = ""; editing = null; note.hidden = true; }
function startEdit(x) {
  editing = { id: x.id, room: room().id }; note.hidden = false; note.replaceChildren(el("span", "", "✏️ Editing message"), btn("✕", stopEdit, ""));
  $("t").value = x[2]; $("t").focus();
}
async function submit() {
  if (!editing || editing.room !== room().id) { stopEdit(); return sendText(); }
  const body = $("t").value.trim(); if (!body) return;
  const e = editing; stopEdit(); await send_({ type: "edit", room: e.room, id: e.id, body });
}
$("s").onclick = submit;
$("t").onkeydown = (e) => { if (e.key === "Enter" && me.enter && !e.isComposing) submit(); };
function forward(from, ids) {
  screen(el("h2", "", "Forward to"), ...R.filter((r) => r.id).map((r) => btn(r.n, async () => {
    await send_({ type: "forward", room: from, ids, to: r.id }); $("prof").close(); setTimeout(() => show_(r.n), 300);
  }, "row")));
}
const marks = markRows;
markRows = function () {
  marks(); if (!picked.size) return;
  const chosen = room().m.filter((x) => picked.has(keyOf(x))), from = room().id, del = selbar.querySelector(".del");
  const done = () => { picked.clear(); markRows(); };
  del.before(btn("Forward", () => { done(); forward(from, chosen.map((x) => x.id)); }, ""));
  const x = chosen[0];
  if (chosen.length === 1 && x[0] === "You" && x.text && !x.fwd) del.before(btn("Edit", () => { done(); startEdit(x); }, ""));
};
const openPlain = open;
open = function (i) {
  openPlain(i);
  [...$("log").children].forEach((row, k) => {
    const x = R[i].m[k], bub = row.querySelector(".bub"); if (!x) return;
    if (x.fwd) bub.prepend(el("span", "fwd", "↪ Forwarded from " + x.fwd));
    if (x.edited) bub.querySelector(".stamp").prepend("edited ");
  });
};
const find = el("div"); find.id = "find"; find.hidden = true; document.querySelector("main header").after(find);
const box = el("input", "field"), hits = el("div"); box.placeholder = "Search this chat"; box.setAttribute("aria-label", "Search this chat"); find.append(box, hits);
box.oninput = () => {
  const q = box.value.trim().toLowerCase();
  const found = q ? room().m.map((x, k) => [x, k]).filter(([x]) => String(x[2]).toLowerCase().includes(q)).reverse() : [];
  hits.replaceChildren(...found.map(([x, k]) => btn(x[1] + "  " + (x[0] === "You" ? me.name : x[0]) + ": " + x[2], () => {
    find.hidden = true; const row = $("log").children[k]; row.scrollIntoView({ block: "center" }); row.classList.add("flash"); setTimeout(() => row.classList.remove("flash"), 1500);
  }, "")));
  if (q && !found.length) hits.append(el("p", "dim", "No messages found"));
};
const glass = btn("🔍", () => { find.hidden = !find.hidden; box.value = ""; hits.replaceChildren(); if (!find.hidden) box.focus(); }, "x i");
glass.setAttribute("aria-label", "Search this chat"); glass.style.marginLeft = "auto"; $("call").before(glass);
$("back").addEventListener("click", () => { stopEdit(); find.hidden = true; });
let installer = null;
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installer = e; });
const prefsPlain = prefs;
prefs = function () {
  prefsPlain();
  $("pv").querySelector(".wrap").append(el("h3", "", "App"), btn("📲 Install app", async (e) => {
    if (installer) { installer.prompt(); installer = null; } else e.target.textContent = "Use your browser menu → Add to Home screen";
  }));
};

/* drafts: unsent text is kept for each chat, on this device */
let draftRoom = null;
const draftKey = () => "drafts:" + (state ? state.me : "");
const drafts = () => { try { return JSON.parse(localStorage.getItem(draftKey())) || {}; } catch { return {}; } };
function keepDraft() {
  if (!draftRoom || editing) return;
  const all = drafts(), text = $("t").value;
  if (text.trim()) all[draftRoom] = text; else delete all[draftRoom];
  try { localStorage.setItem(draftKey(), JSON.stringify(all)); } catch {}
}
$("t").addEventListener("input", keepDraft);
const stopEditPlain = stopEdit;
stopEdit = function () { const was = editing; stopEditPlain(); if (was) $("t").value = drafts()[draftRoom] || ""; };
const sendNow = () => { submit(); keepDraft(); };
$("s").onclick = sendNow;
$("t").onkeydown = (e) => { if (e.key === "Enter" && me.enter && !e.isComposing) sendNow(); };
const roomsPlain = rooms;
rooms = function () {
  roomsPlain(); const all = drafts();
  document.querySelectorAll("#list .room").forEach((b) => {
    const r = R.find((x) => x.n === b.querySelector(".info span").textContent);
    if (r && all[r.id]) { const s = b.querySelector(".info small"); s.textContent = "Draft: " + all[r.id]; s.style.color = "var(--a)"; }
  });
};

/* jump to the newest message, with a count of what arrived while you were reading back */
let away = false, unseen = 0, count = 0;
const anchor = el("div"); anchor.style.cssText = "position:relative;height:0;z-index:4";
const jump = btn("", () => { $("log").scrollTop = $("log").scrollHeight; }, "");
jump.setAttribute("aria-label", "Jump to newest message");
jump.style.cssText = "position:absolute;right:14px;bottom:8px;min-width:42px;height:42px;padding:0 10px;border-radius:21px;background:#17171a;border:1px solid var(--a);font-weight:700";
jump.hidden = true; anchor.append(jump); $("log").after(anchor);
function drawJump() { jump.hidden = !away; jump.textContent = unseen ? "↓ " + unseen : "↓"; }
$("log").addEventListener("scroll", () => {
  const l = $("log"); away = l.scrollHeight - l.scrollTop - l.clientHeight > 200; if (!away) unseen = 0; drawJump();
});
const openDrafts = open;
open = function (i) {
  const id = R[i].id, changed = id !== draftRoom;
  if (changed) { keepDraft(); stopEdit(); }
  openDrafts(i);
  if (changed) { draftRoom = id; $("t").value = drafts()[id] || ""; away = false; unseen = 0; }
  else if (away) unseen += R[i].m.slice(count).filter((x) => x[0] !== "You").length;
  count = R[i].m.length; drawJump();
};
$("back").addEventListener("click", () => { keepDraft(); rooms(); });

/* send status: a message shows at once with a clock, then a tick, or a retry if it fails */
let waiting = [];
function addWaiting() {
  for (const w of waiting) {
    const r = R.find((x) => x.id === w.a.room); if (!r) continue;
    if (r.m.some((x) => x.cid === w.a.cid)) { w.done = true; continue; }
    r.m.push(Object.assign(["You", w.time, w.msg, 0, w.a.reply || ""], { id: w.a.cid, status: w.status, retry: () => deliver(w) }));
  }
  waiting = waiting.filter((w) => !w.done);
}
function redraw() { for (const r of R) r.m = r.m.filter((x) => !x.status); addWaiting(); open(cur); }
async function deliver(w) {
  w.status = "sending"; redraw();
  try { await api("/api/act", w.a); w.done = true; waiting = waiting.filter((x) => x !== w); }
  catch { w.status = "failed"; redraw(); }
}
const actPlain = send_;
send_ = (a) => {
  if (a.type !== "send") return actPlain(a);
  a.cid = "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const kind = a.kind || "text";
  const msg = kind === "text" ? a.body : toMsg({ kind, url: a.url, body: a.body });
  const w = { a, msg, time: new Date().toTimeString().slice(0, 5), status: "sending" };
  waiting.push(w); return deliver(w);
};

/* public groups: cards in search, and a profile to look at before joining */
const hue = (n) => [...n].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
function groupFace(g, cls = "av") {
  const a = el("span", cls, g.name[0].toUpperCase());
  a.style.background = g.pic ? `url("${g.pic}") center/cover` : `linear-gradient(135deg,hsl(${hue(g.name)} 70% 55%),hsl(${(hue(g.name) + 50) % 360} 70% 30%))`;
  if (g.pic) a.textContent = "";
  return a;
}
const members_ = (n) => n + (n === 1 ? " member" : " members");
function preview(g) {
  const hero = el("div"), banner = el("div"), about = el("div", "sect"), people = el("div", "group");
  hero.style.textAlign = "center";
  banner.style.cssText = `height:130px;margin:0 -16px -48px;border-radius:18px;background:linear-gradient(135deg,hsl(${hue(g.name)} 60% 35%),#000)`;
  const face_ = groupFace(g, "av big"); face_.style.cssText += ";width:96px;height:96px;font-size:38px;border:5px solid #000;position:relative";
  about.append(el("strong", "", "About"), el("p", "", g.desc || "No description yet."));
  for (const n of g.members) {
    const b = btn("", () => person(n), "member"), a = el("span", "av", n[0]), t = el("span"); paint(a, n === state.me ? me : U[n]);
    t.append(el("strong", "", n), el("small", "", n === g.owner ? "Owner" : "Member")); b.append(a, t); people.append(b);
  }
  const join = btn("Join group", async () => { $("q").value = ""; $("extra").replaceChildren(); $("prof").close(); await enter({ type: "join", name: g.name }, g.name); }, "wide");
  const row = el("div", "acts"); row.append(join);
  hero.append(banner, face_, el("h2", "", g.name), el("p", "dim", "Public group · " + members_(g.count)), row, about);
  screen(hero, el("h3", "", "Members"), people);
}
function discover() {
  const q = $("q").value.trim().toLowerCase().replace(/^#/, ""), out = [];
  rooms();
  const code = q.match(/\/room\/([\w-]+)/);
  if (code) out.push(btn("Join from link", async () => { await send_({ type: "join", name: code[1] }); $("q").value = ""; $("extra").replaceChildren(); }, "room"));
  else {
    const groups = state.public.filter((g) => (g.name + " " + (g.desc || "")).toLowerCase().includes(q));
    const people = q ? Object.keys(U).filter((n) => n.includes(q.replace("@", ""))) : [];
    const card_ = (face_, title, sub, fn) => { const b = btn("", fn, "member"), t = el("span"); t.append(el("strong", "", title), el("small", "", sub)); b.append(face_, t, el("span", "", "›")); return b; };
    const section = (title, cards) => { if (!cards.length) return; const g = el("div", "group"); g.append(...cards); out.push(el("h3", "", title), g); };
    section("People", people.map((n) => { const a = el("span", "av", n[0]); paint(a, U[n]); return card_(a, n, U[n].status || "@" + n, () => person(n)); }));
    section("Public groups", groups.map((g) => card_(groupFace(g), g.name, members_(g.count) + (g.desc ? " · " + g.desc : ""), () => preview(g))));
    if (q && !people.length && !groups.length) out.push(el("p", "dim", "Nothing found"));
  }
  $("extra").replaceChildren(...out);
}
$("q").oninput = discover;
$("q").onfocus = discover;
document.querySelector("aside").addEventListener("keydown", (e) => { if (e.key === "Escape") { $("q").value = ""; $("extra").replaceChildren(); rooms(); } });

/* group photos */
const settingsPlain = groupSettings;
groupSettings = function (id) {
  settingsPlain(id); const r = R.find((x) => x.id === id); if (!r) return;
  $("prof").querySelector("h2").after(btn("🖼 Change group photo", () => pickFile("image/*", (f) => shrink(f, 128, 128, async (pic) => { await send_({ type: "photo", room: id, pic }); setTimeout(() => groupSettings(id), 300); }))));
};
const groupShown = group;
group = function () { const r = room(); groupShown(); if (r.pic) paint($("prof").querySelector(".av.big"), r); };
$("name").parentElement.onclick = $("ha").onclick = () => group();
const roomsPics = rooms;
rooms = function () {
  roomsPics();
  document.querySelectorAll("#list .room").forEach((b) => { const r = R.find((x) => x.n === b.querySelector(".info span").textContent); if (r?.pic) paint(b.querySelector(".av"), r); });
};
