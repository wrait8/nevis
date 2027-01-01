const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto"), os = require("os");
const PORT = process.env.PORT || 3000, DIR = process.env.DATA || path.join(__dirname, "data"), FILE = path.join(DIR, "db.json");
fs.mkdirSync(path.join(DIR, "u"), { recursive: true });
const rand = (n) => crypto.randomBytes(n).toString("hex");
const db = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE)) : { invite: rand(4), users: {}, sessions: {}, rooms: [{ id: "general", name: "general", public: true, members: [], msgs: [] }] };
const save = () => { fs.writeFileSync(FILE + ".tmp", JSON.stringify(db)); fs.renameSync(FILE + ".tmp", FILE); };
// rooms made before roles existed get their first member as owner
const roles = () => { for (const r of db.rooms) if (!r.dm) { r.owner ||= r.members[0]; r.admins ||= []; r.banned ||= []; } };
const live = new Map(); // response -> username
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const str = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");

function view(me) {
  roles();
  const online = new Set(live.values()), users = {};
  for (const [n, u] of Object.entries(db.users))
    users[n] = { ...u.profile, presence: n === me ? u.profile.presence : !online.has(n) || u.profile.presence === "invisible" ? "offline" : u.profile.presence, friends: n === me ? u.profile.friends : [] };
  return {
    me, users, invite: db.invite,
    rooms: db.rooms.filter((r) => r.members.includes(me)).map((r) => ({ ...r, msgs: r.msgs.filter((m) => !(m.hidden || []).includes(me)), name: r.dm ? r.members.find((m) => m !== me) : r.name })),
    public: db.rooms.filter((r) => r.public && !r.members.includes(me) && !r.banned?.includes(me))
      .map((r) => ({ name: r.name, desc: r.desc, pic: r.pic, owner: r.owner, count: r.members.length, members: r.members.slice(0, 20) })),
  };
}
const push = () => { for (const [res, n] of live) res.write(`data: ${JSON.stringify(view(n))}\n\n`); };

const clean = {
  status: (v) => str(v, 60), bio: (v) => str(v, 160), pronouns: (v) => str(v, 20),
  presence: (v) => (["online", "idle", "dnd", "invisible"].includes(v) ? v : "online"),
  banner: (v) => (/^#[0-9a-f]{6}$/i.test(v) ? v : "#3b3b98"), card: (v) => (/^#[0-9a-f]{6}$/i.test(v) ? v : "#111111"),
  ring: (v) => !!v, friends: (v) => (Array.isArray(v) ? v.filter((n) => has(db.users, n)).slice(0, 500) : []),
  pic: (v) => (/^data:image\/jpeg;base64,[A-Za-z0-9+/=]{0,200000}$/.test(v) ? v : ""),
  banpic: (v) => clean.pic(v), songUrl: (v) => (/^\/u\/[\w.]+$/.test(v) ? v : ""), song: (v) => str(v, 80),
};

function join({ name, password, invite }) {
  name = str(name, 20).toLowerCase(); password = str(password, 100);
  if (!/^[a-z0-9_]{2,20}$/.test(name) || ["you", "constructor", "__proto__"].includes(name)) throw "Username: 2-20 letters, numbers or _";
  const hash = (salt) => crypto.scryptSync(password, salt, 32).toString("hex");
  if (has(db.users, name)) {
    if (hash(db.users[name].salt) !== db.users[name].hash) throw "Wrong password";
  } else {
    if (invite !== db.invite) throw "Wrong invite code";
    if (password.length < 6) throw "Password needs 6 or more characters";
    if (db.rooms.some((r) => r.name === name)) throw "That name is taken";
    const salt = rand(16), profile = {};
    for (const k in clean) profile[k] = clean[k]("");
    db.users[name] = { salt, hash: hash(salt), profile };
    db.rooms[0].members.push(name);
  }
  const token = rand(24); db.sessions[token] = name; return { token };
}

function act(me, a) {
  roles();
  const room = db.rooms.find((r) => r.id === a.room && r.members.includes(me));
  const owner = room && !room.dm && room.owner === me, admin = owner || !!(room && !room.dm && room.admins.includes(me));
  if (["settings", "role", "kick", "add", "photo"].includes(a.type)) {
    if (!admin) throw "Admins only";
    const user = a.user;
    if (a.type === "photo") room.pic = clean.pic(a.pic);
    else if (a.type === "settings") {
      const name = str(a.name, 30).toLowerCase().replace(/[^a-z0-9_-]+/g, "-");
      if (!name || has(db.users, name) || db.rooms.some((r) => r !== room && r.name === name)) throw "That name is taken";
      Object.assign(room, { name, desc: str(a.desc, 160), readOnly: !!a.readOnly, public: !!a.public });
    } else if (!has(db.users, user)) throw "No such person";
    else if (a.type === "role") {
      if (!owner || user === me || !room.members.includes(user)) throw "Only the owner can change admins";
      room.admins = room.admins.filter((n) => n !== user); if (a.admin) room.admins.push(user);
    } else if (a.type === "kick") {
      if (user === room.owner || (!owner && room.admins.includes(user))) throw "Not allowed";
      room.members = room.members.filter((n) => n !== user); room.admins = room.admins.filter((n) => n !== user); room.banned.push(user);
    } else { room.banned = room.banned.filter((n) => n !== user); if (!room.members.includes(user)) room.members.push(user); }
  } else if (a.type === "leave" && room && !room.dm && !owner) {
    room.members = room.members.filter((n) => n !== me); room.admins = room.admins.filter((n) => n !== me);
  } else if (a.type === "destroy" && owner && room.id !== "general") db.rooms = db.rooms.filter((r) => r !== room);
  else if (a.type === "send" && room) {
    if (room.readOnly && !admin) throw "Only admins can post here";
    const kind = ["img", "video", "audio", "file"].includes(a.kind) ? a.kind : "text", body = str(a.body, 4000), url = /^https:\/\/fonts\.gstatic\.com\/s\/e\/notoemoji\/latest\/[0-9a-f_]+\/512\.webp$/.test(a.url) || /^\/e\/[a-z0-9]+\.gif$/.test(a.url) ? a.url : clean.songUrl(a.url);
    if (kind === "text" ? !body.trim() : !url) throw "Empty message";
    room.msgs.push({ id: rand(6), cid: str(a.cid, 24), from: me, at: Date.now(), kind, body, url, reply: str(a.reply, 100), likes: [] });
    room.msgs = room.msgs.slice(-500);
  } else if (a.type === "edit" && room) {
    const m = room.msgs.find((x) => x.id === a.id && x.from === me && x.kind === "text" && !x.fwd), body = str(a.body, 4000);
    if (!m || !body.trim() || (room.readOnly && !admin)) throw "Can't edit that message";
    m.body = body; m.edited = true;
  } else if (a.type === "forward" && room && Array.isArray(a.ids)) {
    const to = db.rooms.find((r) => r.id === a.to && r.members.includes(me));
    if (!to || (to.readOnly && to.owner !== me && !to.admins.includes(me))) throw "You can't post there";
    for (const m of room.msgs.filter((x) => a.ids.includes(x.id) && !(x.hidden || []).includes(me)))
      to.msgs.push({ id: rand(6), from: me, at: Date.now(), kind: m.kind, body: m.body, url: m.url, fwd: m.fwd || m.from, reply: "", likes: [] });
    to.msgs = to.msgs.slice(-500);
  } else if (a.type === "react" && room) {
    const m = room.msgs.find((x) => x.id === a.id);
    if (m) m.likes = m.likes.includes(me) ? m.likes.filter((n) => n !== me) : [...m.likes, me];
  } else if (a.type === "delete" && room && Array.isArray(a.ids)) {
    // your own messages are removed for everyone, other people's only from your view
    room.msgs = room.msgs.filter((m) => !(a.ids.includes(m.id) && (m.from === me || admin)));
    for (const m of room.msgs) if (a.ids.includes(m.id)) m.hidden = [...new Set([...(m.hidden || []), me])];
  } else if (a.type === "pin" && room && (!room.readOnly || admin)) room.pin = str(a.text, 200);
  else if (a.type === "profile") { for (const k in clean) if (a.profile && has(a.profile, k)) db.users[me].profile[k] = clean[k](a.profile[k]); }
  else if (a.type === "dm" && has(db.users, a.user) && a.user !== me) {
    if (!db.rooms.some((r) => r.dm && r.members.includes(me) && r.members.includes(a.user))) db.rooms.push({ id: rand(8), dm: true, members: [me, a.user], msgs: [] });
  } else if (a.type === "create") {
    const name = str(a.name, 30).toLowerCase().replace(/[^a-z0-9_-]+/g, "-");
    if (!name || has(db.users, name) || db.rooms.some((r) => r.name === name)) throw "That name is taken";
    db.rooms.push({ id: rand(8), name, public: !!a.public, code: rand(6), members: [me], msgs: [] });
  } else if (a.type === "join") {
    const r = db.rooms.find((x) => !x.dm && ((x.public && x.name === a.name) || (x.code && x.code === a.name)));
    if (!r) throw "Room not found";
    if (r.banned?.includes(me)) throw "You were removed from this group";
    if (!r.members.includes(me)) r.members.push(me);
  } else throw "Not allowed";
}

const emojiFile = (p) => /^\/e\/[a-z0-9]+\.gif$/.test(p) && path.join(__dirname, "public", p);
const types = { ".mp4": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".gif": "image/gif", ".webp": "image/webp", ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".ogg": "audio/ogg", ".wav": "audio/wav" };
const read = (req, max) => new Promise((ok, no) => {
  const parts = []; let size = 0;
  req.on("data", (c) => { size += c.length; if (size > max) { no("Too large (50 MB max)"); req.destroy(); } else parts.push(c); });
  req.on("end", () => ok(Buffer.concat(parts))); req.on("error", no);
});

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x"), p = url.pathname;
  const reply = (code, obj) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(obj)); };
  const token = url.searchParams.get("token") || (req.headers.authorization || "").slice(7);
  const me = has(db.sessions, token) ? db.sessions[token] : null;
  try {
    if (req.method === "GET" && (p === "/" || p === "/live.js")) {
      res.writeHead(200, { "Content-Type": p === "/" ? "text/html; charset=utf-8" : "text/javascript" });
      return res.end(fs.readFileSync(path.join(__dirname, "public", p === "/" ? "index.html" : "live.js")));
    }
    if (req.method === "GET" && /^\/u\/[a-f0-9]+(\.[a-z0-9]{1,5})?$/.test(p)) {
      const f = path.join(DIR, p), type = types[path.extname(p)];
      if (!fs.existsSync(f)) return reply(404, {});
      // length and range support let players show the duration and seek
      const size = fs.statSync(f).size, m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || "");
      const from = m ? Number(m[1]) : 0, to = m && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
      if (m && from > to) { res.writeHead(416, { "Content-Range": `bytes */${size}` }); return res.end(); }
      res.writeHead(m ? 206 : 200, { "Content-Type": type || "application/octet-stream", "X-Content-Type-Options": "nosniff", "Accept-Ranges": "bytes",
        "Content-Length": size ? to - from + 1 : 0, ...(m ? { "Content-Range": `bytes ${from}-${to}/${size}` } : {}), ...(type ? {} : { "Content-Disposition": "attachment" }) });
      return size ? fs.createReadStream(f, { start: from, end: to }).pipe(res) : res.end();
    }
    const e = req.method === "GET" && emojiFile(p);
    if (e && fs.existsSync(e)) { res.writeHead(200, { "Content-Type": "image/gif", "Cache-Control": "max-age=86400" }); return fs.createReadStream(e).pipe(res); }
    const asset = { "/manifest.webmanifest": "application/manifest+json", "/icon-192.png": "image/png", "/icon-512.png": "image/png" };
    if (req.method === "GET" && has(asset, p)) { res.writeHead(200, { "Content-Type": asset[p] }); return res.end(fs.readFileSync(path.join(__dirname, "public", p))); }
    if (p === "/api/join" && req.method === "POST") { const out = join(JSON.parse(await read(req, 2000))); save(); push(); return reply(200, out); }
    if (!me) return reply(401, { error: "Sign in again" });
    if (p === "/api/events") {
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" });
      live.set(res, me); req.on("close", () => { live.delete(res); push(); }); return push();
    }
    if (p === "/api/upload" && req.method === "POST") {
      const ext = path.extname(url.searchParams.get("name") || "").toLowerCase();
      const name = rand(12) + (/^\.[a-z0-9]{1,5}$/.test(ext) ? ext : "");
      fs.writeFileSync(path.join(DIR, "u", name), await read(req, 50e6)); return reply(200, { url: "/u/" + name });
    }
    if (p === "/api/act" && req.method === "POST") { act(me, JSON.parse(await read(req, 600000))); save(); push(); return reply(200, {}); }
    reply(404, {});
  } catch (e) { if (!res.headersSent) reply(400, { error: typeof e === "string" ? e : "Bad request" }); }
}).listen(PORT, "0.0.0.0", () => {
  save();
  console.log(`\nChat is running. Invite code: ${db.invite}\n  This device:  http://localhost:${PORT}`);
  try { for (const i of Object.values(os.networkInterfaces()).flat()) if (i.family === "IPv4" && !i.internal) console.log(`  Same Wi-Fi:   http://${i.address}:${PORT}`); } catch {}
});
