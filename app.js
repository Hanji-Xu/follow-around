(function () {
  "use strict";
  var APP_URL = "https://hanji-xu.github.io/follow-around/"; // set to the GitHub Pages address after deploying
  var PEER_OPTS = window.FR_PEER_OPTS || { debug: 0 };
  var PREFIX = "followaround-v6-", MAX_ROOM = 60, MAX_MSG = 8000;

  var $ = function (id) { return document.getElementById(id); };
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { toast("This browser won't save. Export to keep things."); return false; } }
  };
  var toastT;
  function toast(m) { var t = $("toast"), a = $("announce"); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 5000); a.textContent = ""; setTimeout(function () { a.textContent = m; }, 50); } // shown for sighted users, spoken once through the live region
  function el(tag, props, kids) { var e = document.createElement(tag); if (props) Object.keys(props).forEach(function (k) { if (k === "text") e.textContent = props[k]; else if (k === "cls") e.className = props[k]; else e.setAttribute(k, props[k]); }); (kids || []).forEach(function (c) { if (c) e.appendChild(c); }); return e; }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function sub(m) { return [m.pro, m.aff, m.about].filter(Boolean).join(" · "); }
  function rid() { var a = new Uint8Array(6); crypto.getRandomValues(a); return Array.from(a, function (b) { return b.toString(16).padStart(2, "0"); }).join(""); }
  function strip(s, n) { return String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, "").trim().slice(0, n); }

  // ---------- networks: parse(input) -> canonical value or "", url(value) -> link built from a fixed template ----------
  function handle(re, ok) { return function (s) { var h = (String(s).match(re) || [0, s])[1].trim().replace(/^@/, ""); return ok.test(h) ? h : ""; }; }
  var PLATFORMS = [
    { k: "linkedin", label: "LinkedIn", verb: "Connect", main: true, ph: "linkedin.com/in/your-name",
      parse: function (s) { s = String(s).trim(); var m = s.match(/linkedin\.com\/in\/([^\/?#\s]+)/i); var h = m ? m[1] : s.replace(/^@/, ""); try { h = decodeURIComponent(h); } catch (e) {} return /^[\p{L}\p{N}\-_.]{3,100}$/u.test(h) ? h : ""; },
      url: function (v) { return "https://www.linkedin.com/in/" + encodeURIComponent(v) + "/"; } },
    { k: "instagram", label: "Instagram", verb: "Follow", main: true, ph: "@yourname", parse: handle(/instagram\.com\/([^\/?#\s]+)/i, /^[A-Za-z0-9._]{1,30}$/), url: function (v) { return "https://www.instagram.com/" + v + "/"; } },
    { k: "x", label: "X", verb: "Follow", main: true, ph: "@yourname", parse: handle(/(?:x|twitter)\.com\/([^\/?#\s]+)/i, /^[A-Za-z0-9_]{1,15}$/), url: function (v) { return "https://x.com/" + v; } },
    { k: "github", label: "GitHub", verb: "Follow", main: true, ph: "your-username", parse: handle(/github\.com\/([^\/?#\s]+)/i, /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/), url: function (v) { return "https://github.com/" + v; } },
    { k: "email", label: "Email", verb: "Email", main: true, ph: "you@school.edu", type: "email", parse: function (s) { s = String(s).trim(); return /^[^\s@<>"?&]{1,64}@[a-z0-9.-]+\.[a-z]{2,}$/i.test(s) && s.length < 120 ? s : ""; }, url: function (v) { return "mailto:" + v; } },
    { k: "phone", label: "Phone", verb: "Call", main: true, ph: "+1 412 555 0127", type: "tel", parse: function (s) { var d = String(s).trim().replace(/[\s().\-]/g, ""); return /^\+?[0-9]{6,15}$/.test(d) ? d : ""; }, url: function (v) { return "tel:" + v; } },
    { k: "bluesky", label: "Bluesky", verb: "Follow", ph: "you.bsky.social", parse: function (s) { var h = handle(/bsky\.app\/profile\/([^\/?#\s]+)/i, /^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/)(s).toLowerCase(); return h.length <= 253 ? h : ""; }, url: function (v) { return "https://bsky.app/profile/" + v; } },
    { k: "mastodon", label: "Mastodon", verb: "Follow", ph: "@you@hci.social",
      parse: function (s) { s = String(s).trim(); var m = s.match(/^https?:\/\/([a-z0-9.-]+\.[a-z]{2,})\/@([A-Za-z0-9_]{1,30})\/?$/i); if (m) return m[2] + "@" + m[1].toLowerCase(); m = s.match(/^@?([A-Za-z0-9_]{1,30})@([a-z0-9.-]+\.[a-z]{2,})$/i); return m ? m[1] + "@" + m[2].toLowerCase() : ""; },
      url: function (v) { var p = v.split("@"); return "https://" + p[1] + "/@" + p[0]; } },
    { k: "threads", label: "Threads", verb: "Follow", ph: "@yourname", parse: handle(/threads\.(?:net|com)\/@?([^\/?#\s]+)/i, /^[A-Za-z0-9._]{1,30}$/), url: function (v) { return "https://www.threads.net/@" + v; } },
    { k: "website", label: "Website", verb: "Visit", ph: "your.site",
      parse: function (s) { s = String(s).trim(); if (!s) return ""; if (!/^https?:\/\//i.test(s)) s = "https://" + s; try { var u = new URL(s); if (!/^https?:$/.test(u.protocol) || !/\./.test(u.hostname) || u.username || u.password) return ""; return ("https://" + u.host + u.pathname + u.search).replace(/\/$/, "").slice(0, 200); } catch (e) { return ""; } },
      url: function (v) { return /^https:\/\/[^\s"<>]+$/.test(v) ? v : null; } }
  ];

  // ---------- my card ----------
  function myCard() { return store.get("fr:card", null); }
  function hasCard() { var c = myCard(); return !!(c && c.name && c.links && Object.keys(c.links).length); }
  // Identity: each browser makes an ECDSA P-256 key pair once. Your id is a hash of the public key, so nobody
  // can claim your id without your private key. The private key never leaves this browser.
  var MYID = null, PRIV = null, PUB = "", ALG = { name: "ECDSA", namedCurve: "P-256" }, SIG = { name: "ECDSA", hash: "SHA-256" };
  function myId() { return MYID; }
  function bytesB64(buf) { var b = new Uint8Array(buf), x = ""; for (var i = 0; i < b.length; i++) x += String.fromCharCode(b[i]); return btoa(x); }
  function b64Bytes(x) { var bin = atob(x), b = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return b; }
  function idOf(pub) { return crypto.subtle.digest("SHA-256", b64Bytes(pub)).then(function (h) { return Array.from(new Uint8Array(h).slice(0, 12), function (x) { return x.toString(16).padStart(2, "0"); }).join(""); }); }
  function ensureIdentity() {
    var S = window.crypto && crypto.subtle; if (!S) return Promise.reject(new Error("no crypto"));
    var k = store.get("fr:key", null);
    var p = k && k.d && k.p ? Promise.resolve(k) : S.generateKey(ALG, true, ["sign", "verify"]).then(function (kp) { return Promise.all([S.exportKey("jwk", kp.privateKey), S.exportKey("raw", kp.publicKey)]); }).then(function (x) { var n = { d: x[0], p: bytesB64(x[1]) }; store.set("fr:key", n); return n; });
    return p.then(function (n) { PUB = n.p; return Promise.all([S.importKey("jwk", n.d, ALG, false, ["sign"]), idOf(n.p)]); }).then(function (x) { PRIV = x[0]; MYID = x[1]; });
  }
  function proofText(nonce, prover, verifier) { return new TextEncoder().encode("followaround-v6|" + nonce + "|" + prover + "|" + verifier); }
  function signProof(nonce, prover, verifier) { return crypto.subtle.sign(SIG, PRIV, proofText(nonce, prover, verifier)).then(bytesB64); }
  function checkProof(pub, sig, nonce, prover, verifier) { return crypto.subtle.importKey("raw", b64Bytes(pub), ALG, false, ["verify"]).then(function (k) { return crypto.subtle.verify(SIG, k, b64Bytes(sig), proofText(nonce, prover, verifier)); }); }
  var chips = Array.prototype.slice.call($("pros").querySelectorAll(".chip"));
  function setPro(v) { var hit = false; chips.forEach(function (b) { var on = b.textContent === v; b.setAttribute("aria-pressed", on ? "true" : "false"); if (on) hit = true; }); $("f-pro").value = hit ? "" : v; }
  function getPro() { var on = chips.filter(function (b) { return b.getAttribute("aria-pressed") === "true"; })[0]; return on ? on.textContent : strip($("f-pro").value, 30); }
  chips.forEach(function (b) { b.addEventListener("click", function () { setPro(b.getAttribute("aria-pressed") === "true" ? "" : b.textContent); }); });
  $("f-pro").addEventListener("input", function () { chips.forEach(function (b) { b.setAttribute("aria-pressed", "false"); }); });
  function buildCardForm() {
    var c = myCard() || { name: "", about: "", links: {} };
    $("f-name").value = c.name || ""; setPro(c.pro || ""); $("f-aff").value = c.aff || ""; $("f-about").value = c.about || c.note || "";
    clear($("fLinks")); clear($("fMore"));
    var anyMore = false;
    PLATFORMS.forEach(function (p) {
      var at = p.ph.charAt(0) === "@", id = "f-" + p.k, inp = el("input", { id: id, type: p.type || "text", placeholder: at ? p.ph.slice(1) : p.ph, autocomplete: p.k === "email" ? "email" : p.k === "phone" ? "tel" : "off", autocapitalize: "off", spellcheck: "false", maxlength: "200" });
      inp.value = (c.links || {})[p.k] || "";
      var err = el("p", { cls: "err", id: id + "-err" });
      inp.setAttribute("aria-describedby", id + "-err");
      if (at) inp.addEventListener("input", function () { if (inp.value.charAt(0) === "@") inp.value = inp.value.slice(1); });
      inp.addEventListener("blur", function () { err.textContent = inp.value.trim() && !p.parse(inp.value) ? "That doesn't look like a " + p.label + (p.k === "phone" ? " number." : p.k === "email" ? " address." : " handle or link.") : ""; });
      var f = el("div", { cls: "field" }, [el("label", { for: id, text: p.label }), at ? el("div", { cls: "at" }, [el("span", { text: "@", "aria-hidden": "true" }), inp]) : inp, err]);
      if (p.main) $("fLinks").appendChild(f); else { $("fMore").appendChild(f); if (inp.value) anyMore = true; }
    });
    $("moreNets").open = anyMore;
  }
  $("cardForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var name = strip($("f-name").value, 60), links = {}, bad = null;
    PLATFORMS.forEach(function (p) { var raw = $("f-" + p.k).value; if (!raw.trim()) return; var v = p.parse(raw); if (v) links[p.k] = v; else bad = bad || p; });
    if (!name) { $("cardErr").textContent = "Add your name."; $("f-name").focus(); return; }
    if (bad) { $("cardErr").textContent = "Check your " + bad.label + "."; if (!bad.main) $("moreNets").open = true; $("f-" + bad.k).focus(); return; }
    if (!Object.keys(links).length) { $("cardErr").textContent = "Add at least one contact: any network, email or phone."; $("f-linkedin").focus(); return; }
    $("cardErr").textContent = "";
    store.set("fr:card", { name: name, pro: getPro(), aff: strip($("f-aff").value, 60), about: strip($("f-about").value, 80), links: links });
    toast("Card saved.");
    if (room && !room.closed && !room.started && !demo) { members[myId()] = mine(); tellAll({ t: "card", card: mine() }); renderLobby(); show("viewLobby"); }
    else if (room && !room.closed && room.started) { members[myId()] = mine(); tellAll({ t: "card", card: mine() }); openDeck(); }
    else enterLobby(pendingCode);
    pendingCode = null;
  });

  // ---------- views ----------
  var VIEWS = ["viewCard", "viewLobby", "viewDeck", "viewRooms", "viewQr"];
  function show(id) { VIEWS.forEach(function (v) { $(v).hidden = v !== id; }); $("retBtn").hidden = id === "viewLobby" || (id === "viewCard" && !hasCard()); window.scrollTo(0, 0); if (id !== "viewLobby") { var h = $(id).querySelector("h1, label"); if (h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); } } }
  var pendingCode = null;
  function setCode(c) { var n = $("lobbyCode"); clear(n); String(c).split("").forEach(function (ch) { n.appendChild(el("span", { cls: "d", text: ch })); }); n.setAttribute("data-code", c); }
  function newCode() { var a = new Uint32Array(1); crypto.getRandomValues(a); return String(a[0] % 10000).padStart(4, "0"); }

  function paintCells() { var v = $("joinCode").value, s = $("cells").querySelectorAll("span"); s.forEach(function (x, i) { x.textContent = v[i] || ""; x.className = i === Math.min(v.length, 3) ? "cur" : ""; }); }
  $("joinCode").addEventListener("input", function () {
    this.value = this.value.replace(/\D/g, "").slice(0, 4); paintCells();
    if (this.value.length === 4) { var c = this.value; this.value = ""; paintCells(); this.blur(); if (room && !room.closed && room.code === c && !demo) return; joinRoom(c, false); }
  });
  paintCells();

  function enterLobby(code) {
    if (!hasCard()) { pendingCode = code || null; buildCardForm(); show("viewCard"); return; }
    if (code) joinRoom(code, false); else joinRoom(newCode(), true);
  }

  // ---------- room transport: a WebRTC mesh over PeerJS. Nobody hosts. ----------
  // The code is only a meeting point: whichever phone holds the name "followaround-v6-<code>" hands
  // newcomers the list of phones already there, and they all connect directly. If it leaves, another takes over.
  var room = null, members = {}, demo = false;
  function mine() {
    var c = myCard() || { name: "?", links: {} }, out = { id: myId(), name: c.name, pro: c.pro || "", aff: c.aff || "", about: c.about || "", lobby: true, links: {} };
    if (room && room.started) { out.lobby = false; out.links = c.links || {}; }
    return out;
  }
  // everything another phone sends is untrusted: rebuild it field by field, never render it as HTML
  function cleanCard(x) {
    if (!x || typeof x !== "object" || typeof x.id !== "string" || !/^[A-Za-z0-9-]{4,64}$/.test(x.id)) return null;
    var name = strip(x.name, 60); if (!name) return null;
    var out = { id: x.id, name: name, pro: strip(x.pro, 30), aff: strip(x.aff, 60), about: strip(x.about, 80), lobby: !!x.lobby, links: {} };
    if (x.links && typeof x.links === "object") PLATFORMS.forEach(function (p) { var v = x.links[p.k]; if (typeof v === "string" && v.length < 300) { var c = p.parse(v); if (c) out.links[p.k] = c; } });
    return out;
  }
  function setStatus(text, state) { ["lobbyStatus", "deckStatus"].forEach(function (id) { var s = $(id); s.textContent = text; s.className = "status" + (state ? " " + state : ""); }); }

  function joinRoom(code, fresh, resume) {
    leaveRoom(); viewing = null;
    room = { code: code, fresh: !!fresh, creating: !!fresh, codeTries: 0, peer: null, lobby: null, links: {}, closed: false, failures: 0, started: false, roster: null, startedAt: 0, group: null };
    members = {};
    if (resume) { room.started = true; room.roster = resume.roster; room.startedAt = resume.at; room.group = resume.group || null; (resume.members || []).forEach(function (m) { var c = cleanCard(m); if (c) { c.lobby = false; c.offline = true; members[c.id] = c; } }); }
    members[myId()] = mine();
    try { history.replaceState(null, "", "#r" + code); } catch (e) {}
    setCode(code); $("lobbyCap").textContent = fresh ? "Your table" : "Table";
    if (room.started) { deckIdx = 0; openDeck(); } else { renderLobby(); show("viewLobby"); }
    if (!window.Peer) { setStatus("Offline: tables need a connection. Your saved tables still work.", "bad"); return; }
    if (!PRIV) { setStatus("This browser can't make secure tables (needs https).", "bad"); return; }
    setStatus(fresh ? "Share this code" : room.started ? "Reconnecting…" : "Joining " + code + "…");
    startPeer();
  }
  function startPeer() {
    var r = room; if (!r || r.closed) return;
    var peer;
    try { peer = new Peer("fr-" + myId() + "-" + rid().slice(0, 6), PEER_OPTS); } catch (e) { setStatus("Couldn't start a connection. Tap ↻.", "bad"); return; }
    r.peer = peer;
    peer.on("open", function () {
      if (r !== room || r.closed) return peer.destroy();
      r.failures = 0;
      if (r.fresh) { r.fresh = false; claimLobby(true); } else askLobby();
      clearInterval(r.timer); r.timer = setInterval(function () { tick(r); }, 15000);
    });
    peer.on("connection", function (conn) { if (r === room) wire(conn, false); else conn.close(); });
    peer.on("disconnected", function () { if (r === room && !r.closed) setTimeout(function () { try { if (!peer.destroyed && peer.disconnected) peer.reconnect(); } catch (e) {} }, 1000); });
    peer.on("error", function (err) {
      if (r !== room || !err) return;
      if (err.type === "peer-unavailable") return;
      if (err.type === "browser-incompatible") { setStatus("This browser can't make direct connections. Try Safari, Chrome or Firefox.", "bad"); return; }
      if (err.type === "unavailable-id") { restartSoon(r, peer); return; }
      if (/network|server-error|socket|disconnected|webrtc/.test(err.type)) { r.failures++; setStatus("Connection dropped. Reconnecting…", "bad"); restartSoon(r, peer); }
    });
  }
  function restartSoon(r, peer) { if (r.restarting) return; r.restarting = true; setTimeout(function () { r.restarting = false; if (r !== room || r.closed || r.peer !== peer) return; try { if (r.lobby) r.lobby.destroy(); } catch (e) {} r.lobby = null; try { peer.destroy(); } catch (e) {} startPeer(); }, Math.min(1500 * Math.max(1, r.failures), 15000)); }
  // every 15 s: hold the meeting point if nobody does; after Start, look for anyone from the room who dropped
  function tick(r) {
    if (r !== room || r.closed || r.locked) return;
    if (r.peer && r.peer.destroyed) { startPeer(); return; }
    if (!r.lobby) claimLobby();
    if (r.started && missing().length) askLobby();
  }
  function missing() { if (!room || !room.roster) return []; var linked = {}; Object.keys(room.links).forEach(function (k) { if (room.links[k].open && room.links[k].card) linked[room.links[k].card] = 1; }); return room.roster.filter(function (id) { return id !== myId() && !linked[id]; }); }
  document.addEventListener("visibilitychange", function () {
    if (document.hidden || !room || room.closed || room.locked || demo || !window.Peer) return;
    var p = room.peer; if (!p || p.destroyed) { startPeer(); return; }
    if (p.disconnected) { try { p.reconnect(); } catch (e) {} }
    setTimeout(function () { if (room && !room.closed && room.peer && room.peer.open) { askLobby(); if (!room.lobby) claimLobby(); } }, 800);
  });
  window.addEventListener("online", function () { if (room && !room.closed && !demo && room.peer && (room.peer.disconnected || room.peer.destroyed)) { room.failures = 0; restartSoon(room, room.peer); } });

  function askLobby() {
    var r = room; if (!r || r.closed || !r.peer || !r.peer.open || r.asking || r.locked) return;
    r.asking = true;
    var c = r.peer.connect(PREFIX + r.code, { reliable: true, serialization: "json" }), answered = false;
    c.on("data", function (d) {
      if (!d || d.t !== "peers" || !Array.isArray(d.peers) || answered) return;
      answered = true; r.asking = false;
      if (d.locked && !(r.started && r.roster && r.roster.indexOf(myId()) >= 0)) lockedOut(r);
      else if (d.full) setStatus("This table is full (" + MAX_ROOM + "). Tap ↻ for a new code.", "bad");
      else { dial(d.peers); if (!openPids().length && d.peers.length <= 1 && !r.started) setStatus("Waiting for others…", "on"); }
      setTimeout(function () { try { c.close(); } catch (e) {} }, 200);
    });
    c.on("error", function () {});
    setTimeout(function () { r.asking = false; if (!answered && r === room) { try { c.close(); } catch (e) {} claimLobby(true); } }, 5000);
  }
  function lockedOut(r) {
    if (r !== room) return;
    r.locked = true;
    setStatus("Table " + r.code + " has already started. Tap ↻ for a new code.", "bad");
    clearInterval(r.timer); try { if (r.lobby) r.lobby.destroy(); } catch (e) {} try { r.peer.destroy(); } catch (e) {}
    Object.keys(members).forEach(function (id) { if (id !== myId()) delete members[id]; }); renderLobby();
    $("startBtn").disabled = true; $("newCodeBtn").focus();
  }
  function claimLobby(first) {
    var r = room; if (!r || r.closed || r.lobby || r.claiming || r.locked) return;
    r.claiming = true;
    var lp;
    try { lp = new Peer(PREFIX + r.code, PEER_OPTS); } catch (e) { r.claiming = false; return; }
    lp.on("open", function () {
      r.claiming = false;
      if (r !== room || r.closed) return lp.destroy();
      r.lobby = lp; r.creating = false;
      if (first && !openPids().length && !r.started) setStatus($("lobbyCap").textContent === "Your table" ? "Share this code" : "Nobody else yet. Waiting…", "on");
    });
    var served = 0, t0 = Date.now();
    lp.on("connection", function (conn) {
      served++; if (served > 120 && Date.now() - t0 < 60000) { conn.close(); return; } // someone hammering the code
      conn.on("open", function () {
        var list = [r.peer.id].concat(authPids()), full = list.length >= MAX_ROOM;
        send(conn, { t: "peers", peers: full ? [] : list, full: full, locked: !!r.started });
        setTimeout(function () { try { conn.close(); } catch (e) {} }, 3000);
      });
      conn.on("error", function () {});
    });
    lp.on("error", function (err) {
      r.claiming = false; try { lp.destroy(); } catch (e) {}
      if (r !== room || !err || err.type !== "unavailable-id") return;
      if (r.creating) { // a live room already uses this number: pick another, never share it
        if (++r.codeTries > 8) { setStatus("Couldn't find a free code. Tap ↻.", "bad"); return; }
        r.code = newCode(); setCode(r.code); try { history.replaceState(null, "", "#r" + r.code); } catch (e) {}
        claimLobby(true);
      } else if (first) askLobby();
    });
    lp.on("disconnected", function () { if (r.lobby === lp) { r.lobby = null; try { lp.destroy(); } catch (e) {} } });
  }
  var PID_RE = /^fr-[a-f0-9]{24}-[a-f0-9]{6}$/;
  function dial(list) {
    var r = room; if (!r || r.closed || !r.peer || !Array.isArray(list)) return;
    if (!r.dialing) r.dialing = {};
    list.slice(0, MAX_ROOM).forEach(function (pid) {
      if (typeof pid !== "string" || !PID_RE.test(pid) || pid === r.peer.id || r.links[pid] || r.dialing[pid]) return;
      if (pid.slice(3, 27) === myId()) return; // an older copy of me
      if (Object.keys(r.links).length >= MAX_ROOM) return;
      r.dialing[pid] = 1; setTimeout(function () { if (r.dialing) delete r.dialing[pid]; }, 8000);
      wire(r.peer.connect(pid, { reliable: true, serialization: "json" }), true);
    });
  }
  function openPids() { return room ? Object.keys(room.links).filter(function (k) { return room.links[k].open; }) : []; }
  function inRoster(id) { return !room.started || (room.roster && room.roster.indexOf(id) >= 0); }

  // One link to one other phone. Nothing is sent or accepted on it until the other side has proved, by signing a
  // fresh nonce bound to both connection ids, that it holds the private key behind the id it claims.
  function wire(conn, outbound) {
    var r = room; if (!r || r.closed) { try { conn.close(); } catch (e) {} return; }
    var L = { conn: conn, open: false, card: null, n: 0, t0: Date.now(), out: outbound, full: false, auth: false, pub: null, pid: null, nonce: rid() + rid(), q: Promise.resolve() };
    conn.on("open", function () {
      if (r !== room || r.closed || Object.keys(r.links).length >= MAX_ROOM) { conn.close(); return; }
      var prev = r.links[conn.peer];
      if (prev && prev !== L && prev.open) { // both dialled at once: keep the link started by the smaller id
        var keepOut = r.peer.id < conn.peer;
        if (L.out === keepOut) { r.links[conn.peer] = L; L.open = true; prev.dup = true; try { prev.conn.close(); } catch (e) {} }
        else { L.dup = true; conn.close(); return; }
      } else { r.links[conn.peer] = L; L.open = true; }
      send(conn, { t: "hello", pub: PUB, n: L.nonce });
      setTimeout(function () { if (!L.auth && !L.dup) { try { conn.close(); } catch (e) {} } }, 10000); // no proof in 10 s: hang up
    });
    function handle(d) {
      if (r !== room || r.closed || !L.open || L.dup) return;
      if (d.t === "hello") {
        if (L.pub || typeof d.pub !== "string" || d.pub.length > 200 || !/^[a-f0-9]{24}$/.test(String(d.n))) return;
        return idOf(d.pub).then(function (id) {
          if (id === myId() || id !== conn.peer.slice(3, 27)) { conn.close(); return; }
          L.pub = d.pub; L.pid = id;
          return signProof(d.n, r.peer.id, conn.peer).then(function (sg) { send(conn, { t: "sig", s: sg }); });
        });
      }
      if (d.t === "sig") {
        if (!L.pub || L.auth || typeof d.s !== "string" || d.s.length > 200) return;
        return checkProof(L.pub, d.s, L.nonce, conn.peer, r.peer.id).then(function (ok) {
          if (!ok || r !== room || r.closed) { conn.close(); return; }
          if (r.started && !inRoster(L.pid)) { conn.close(); return; } // the table is closed to newcomers
          L.auth = true; L.card = L.pid; if (r.started) L.full = true;
          // before Start: name, pronouns, affiliation, work. After Start: links too, only to ids on the table's list.
          send(conn, { t: "card", card: mine() });
          if (r.started && r.group) send(conn, { t: "group", g: r.group });
          send(conn, { t: "peers", peers: authPids() });
          if (!r.started) { setStatus("Connected", "on"); setTimeout(function () { if (r === room && !r.started) renderLobby(); }, 1500); }
        });
      }
      if (!L.auth) return; // everything below needs a proven identity
      if (d.t === "card") {
        var c = cleanCard(d.card); if (!c || c.id !== L.pid) return;
        if (r.started && !inRoster(c.id)) { conn.close(); return; }
        if (r.started) c.lobby = false;
        var old = members[c.id], isNew = !old || old.offline;
        if (old && !Object.keys(c.links).length && (r.started || !c.lobby)) c.links = old.links;
        members[c.id] = c;
        if (isNew) announce(c.name + (r.started ? " is back." : " joined" + (sub(c) ? ", " + sub(c) : "") + "."));
        refresh();
      } else if (d.t === "start" && members[L.pid]) onStart(d); // only someone visible at the table can start it
      else if (d.t === "group" && r.started && inRoster(L.pid)) onGroup(d.g);
      else if (d.t === "peers") dial(d.peers);
    }
    conn.on("data", function (d) {
      if (!d || typeof d !== "object" || Array.isArray(d)) return;
      L.n++; if (L.n > 60 && Date.now() - L.t0 < 10000) { conn.close(); return; } // flood guard
      try { if (JSON.stringify(d).length > MAX_MSG) { conn.close(); return; } } catch (e) { return; }
      L.q = L.q.then(function () { return handle(d); }).catch(function () { try { conn.close(); } catch (e) {} }); // one at a time, in order
    });
    conn.on("close", function () {
      L.open = false;
      if (L.dup) return;
      if (r.links[conn.peer] === L) delete r.links[conn.peer];
      if (r !== room || r.closed) return;
      if (L.card && members[L.card] && !Object.keys(r.links).some(function (k) { return r.links[k].card === L.card; })) {
        if (r.started) members[L.card].offline = true; // cards stay; they will reconnect
        else { announce(members[L.card].name + " left."); delete members[L.card]; }
        refresh();
      }
      if (!r.lobby) setTimeout(claimLobby, 300 + Math.random() * 1500);
    });
    conn.on("error", function () {});
  }
  function authPids() { return room ? Object.keys(room.links).filter(function (k) { return room.links[k].open && room.links[k].auth; }) : []; }
  function send(conn, msg) { try { conn.send(msg); } catch (e) {} }
  function tellAll(msg) { if (!room || demo) return; Object.keys(room.links).forEach(function (k) { var L = room.links[k]; if (L.open && L.auth && (!room.started || inRoster(L.card))) send(L.conn, msg); }); }
  function refresh() { if (!room) return; if (room.started) { renderDeck(); if (!demo) setStatus(connectedText(), missing().length ? "" : "on"); keep(); } else renderLobby(); }
  function connectedText() { var m = missing().length; return (m ? "Reconnecting to " + m + (m === 1 ? " person…" : " people…") : "Everyone connected") + " · saved on this phone"; }
  function announce(t) { toast(t); }

  function leaveRoom() {
    var r = room; if (!r) return;
    r.closed = true; clearInterval(r.timer);
    try { Object.keys(r.links).forEach(function (k) { r.links[k].conn.close(); }); } catch (e) {}
    try { if (r.lobby) r.lobby.destroy(); } catch (e) {}
    try { if (r.peer) r.peer.destroy(); } catch (e) {}
    room = null; members = {}; demo = false; store.set("fr:active", null);
  }
  document.addEventListener("visibilitychange", function () { if (document.hidden) keepNow(); }); // closing or switching away never loses a card
  window.addEventListener("pagehide", function (e) { keepNow(); if (room && !e.persisted) { try { if (room.lobby) room.lobby.destroy(); if (room.peer) room.peer.destroy(); } catch (x) {} } });
  window.addEventListener("pageshow", function (e) { if (e.persisted && room && !room.closed && !demo) { room.failures = 0; if (!room.peer || room.peer.destroyed) startPeer(); } });

  // ---------- lobby ----------
  function list() { return Object.keys(members).map(function (k) { return members[k]; }).sort(function (a, b) { return a.id === myId() ? -1 : b.id === myId() ? 1 : a.name.localeCompare(b.name); }); }
  function renderLobby() {
    var ul = $("lobbyPeople"); clear(ul);
    var all = list();
    all.forEach(function (m) { ul.appendChild(el("li", { cls: m.id === myId() ? "me" : "" }, [el("b", { text: m.name + (m.id === myId() ? " (you)" : "") }), sub(m) ? el("span", { text: sub(m) }) : null])); });
    var ghosts = room && room.links ? Object.keys(room.links).filter(function (k) { var L = room.links[k]; return L.open && L.auth && !members[L.card]; }).length : 0;
    if (ghosts) ul.appendChild(el("li", { cls: "warn" }, [el("b", { text: "⚠ " + ghosts + " unnamed device" + (ghosts > 1 ? "s" : "") }), el("span", { text: "sees names here, not links" })]));
    $("startBtn").disabled = all.length < 2 || !!(room && room.locked);
    $("startBtn").textContent = all.length < 2 ? "Start" : "Start · " + all.length;
  }
  $("startBtn").addEventListener("click", function () {
    if (!room || room.started || room.closed) return;
    if (demo) return startDemo();
    var s = { t: "start", at: Date.now(), by: myId(), roster: Object.keys(members) };
    onStart(s);
  });
  function onStart(d) {
    var r = room; if (!r || r.closed || !Array.isArray(d.roster)) return;
    var roster = d.roster.filter(function (x) { return typeof x === "string" && /^[A-Za-z0-9-]{4,64}$/.test(x); }).slice(0, MAX_ROOM), at = Math.min(+d.at || Date.now(), Date.now() + 60000);
    if (roster.indexOf(myId()) < 0) { if (!r.started) { lockedOut(r); toast("That table started without you."); } return; }
    if (r.started) { // two people pressed Start at once: merge the lists, keep the earliest time
      var grew = false; roster.forEach(function (id) { if (r.roster.indexOf(id) < 0 && r.roster.length < MAX_ROOM) { r.roster.push(id); grew = true; } });
      if (grew) { tellAll({ t: "card", card: mine() }); refresh(); }
      return;
    }
    r.started = true; r.roster = roster; r.startedAt = at;
    Object.keys(members).forEach(function (id) { if (roster.indexOf(id) < 0) delete members[id]; else members[id].lobby = false; });
    Object.keys(r.links).forEach(function (k) { var L = r.links[k]; if (L.card && roster.indexOf(L.card) < 0) { try { L.conn.close(); } catch (e) {} } else L.full = true; });
    members[myId()] = mine();
    tellAll({ t: "start", at: at, by: String(d.by || "").slice(0, 64), roster: roster }); // to people on the list only; passed on so nobody misses it
    tellAll({ t: "card", card: mine() });
    deckIdx = 0; openDeck(); keepNow(); announce("Started. " + (roster.length - 1) + (roster.length === 2 ? " card" : " cards") + " to see.");
  }

  // ---------- group name: shared, anyone can edit, the newest edit wins ----------
  function defaultGroup(code) { return "CHI Group #" + (code || (room ? room.code : "")); }
  function onGroup(g) {
    if (!room || !g || typeof g !== "object") return;
    var name = strip(g.name, 80), at = Math.min(+g.at || 0, Date.now() + 60000), by = strip(g.by, 64);
    if (!name) return;
    var cur = room.group;
    if (cur && (at < cur.at || (at === cur.at && by <= cur.by))) return;
    room.group = { name: name, at: at, by: by };
    if (document.activeElement !== $("grpName")) $("grpName").value = name;
    tellAll({ t: "group", g: room.group }); // relay, so phones that are not directly linked still hear it
    keep();
  }
  function commitGroup() {
    var v = strip($("grpName").value, 80);
    if (viewing) { if (v) { viewing.group = { name: v, at: Date.now(), by: myId() }; saveRec(viewing); } return; }
    if (!room || !room.started) return;
    if (!v) { $("grpName").value = room.group ? room.group.name : defaultGroup(); return; }
    if (room.group && room.group.name === v) return;
    if (!room.group && v === defaultGroup()) return;
    room.group = { name: v, at: Date.now(), by: myId() }; tellAll({ t: "group", g: room.group }); keep();
    
  }
  $("grpName").addEventListener("change", commitGroup);
  $("grpName").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); this.blur(); } });

  // ---------- deck ----------
  var deckIdx = 0, viewing = null; // viewing = a saved room opened from My rooms
  function deckPeople() { if (viewing) return viewing.members; return list().filter(function (m) { return m.id !== myId() && !m.lobby; }); }
  function recKey() { return viewing ? viewing.key : room ? room.code + "-" + room.startedAt : ""; }
  function openDeck() {
    show("viewDeck");
    var g = viewing ? viewing.group : room.group;
    $("grpName").value = g ? g.name : defaultGroup(viewing && viewing.code);
    $("grpNotes").value = store.get("fr:gnotes", {})[recKey()] || "";
    if (viewing) setStatus("Saved on this phone, " + new Date(viewing.at).toLocaleDateString(), "");
    else if (demo) setStatus("Demo table", "on");
    else setStatus(connectedText(), missing().length ? "" : "on");
    renderDeck(); keep();
  }
  function renderDeck() {
    if ($("viewDeck").hidden) return;
    var ppl = deckPeople(), deck = $("deck"); clear(deck);
    var n = ppl.length; if (deckIdx > n - 1) deckIdx = Math.max(0, n - 1);
    if (!n) { deck.appendChild(el("div", { cls: "card top" }, [el("p", { cls: "nm", text: "Waiting for cards…" }), el("p", { cls: "ab", text: "Cards arrive as each phone connects." })])); $("deckN").textContent = ""; $("noteBox").hidden = true; $("prevBtn").disabled = $("nextBtn").disabled = true; return; }
    for (var j = Math.min(deckIdx + 2, n - 1); j >= deckIdx; j--) {
      var pos = j - deckIdx, cls = pos === 0 ? "card top" : "card under" + pos;
      deck.appendChild(personCard(ppl[j], cls));
    }
    $("deckN").textContent = (deckIdx + 1) + " / " + n;
    $("prevBtn").disabled = deckIdx === 0; $("nextBtn").disabled = deckIdx >= n - 1;
    var cur = ppl[deckIdx];
    $("noteBox").hidden = !cur;
    if (cur) { $("noteLabel").textContent = "Why I connected · private"; if (document.activeElement !== $("noteTa")) $("noteTa").value = getNote(cur.id); }
  }
  function personCard(m, cls) {
    var links = el("div", { cls: "lk" });
    PLATFORMS.forEach(function (p) {
      var v = m.links[p.k]; if (!v) return; var u = p.url(v); if (!u) return;
      var a = el("a", { cls: "btn " + (p.k === "linkedin" ? "go" : "ghost") + (isDone(p.k, v) ? " did" : ""), href: u, target: "_blank", rel: "noopener noreferrer", text: p.label, "aria-label": p.verb + " with " + m.name + " on " + p.label });
      a.addEventListener("click", function () { setDone(p.k, v); a.classList.add("did"); });
      links.appendChild(a);
    });
    var art = { cls: cls, "aria-label": m.name }; if (cls !== "card top") art["aria-hidden"] = "true";
    return el("article", art, [el("p", { cls: "nm", text: m.name }), m.pro ? el("p", { cls: "pr", text: m.pro }) : null, m.aff ? el("p", { cls: "af", text: m.aff }) : null, m.about ? el("p", { cls: "ab", text: m.about }) : null, m.offline && !viewing ? el("p", { cls: "small muted", text: "Reconnecting…" }) : null, links]);
  }
  function go(dir) { var ppl = deckPeople(), k = Math.max(0, Math.min(ppl.length - 1, deckIdx + dir)); if (k === deckIdx) return; deckIdx = k; renderDeck(); var cur = ppl[deckIdx]; $("announce").textContent = cur ? cur.name + (cur.about ? ", " + cur.about : "") + ". " + (deckIdx + 1) + " of " + ppl.length : "End of the deck."; }
  $("prevBtn").addEventListener("click", function () { go(-1); });
  $("nextBtn").addEventListener("click", function () { go(1); });
  document.addEventListener("keydown", function (e) { if ($("viewDeck").hidden || /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return; if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); });
  (function () { // swipe the top card left for the next person, right to go back
    var x0 = null, dx = 0, top = null, deck = $("deck");
    deck.addEventListener("pointerdown", function (e) { if (e.target.closest("a")) return; top = deck.querySelector(".card.top"); if (!top) return; x0 = e.clientX; dx = 0; top.style.transition = "none"; });
    deck.addEventListener("pointermove", function (e) { if (x0 == null || !top) return; dx = e.clientX - x0; top.style.transform = "translateX(" + dx + "px) rotate(" + dx / 20 + "deg)"; });
    function end() { if (x0 == null || !top) return; top.style.transition = ""; top.style.transform = ""; var d = dx; x0 = null; top = null; if (d < -70) go(1); else if (d > 70) go(-1); }
    deck.addEventListener("pointerup", end); deck.addEventListener("pointercancel", end); deck.addEventListener("pointerleave", end);
  })();

  // private notes: never sent anywhere
  var noteT = {};
  function getNote(id) { return (store.get("fr:notes", {})[id] || {}).t || ""; }
  function setNote(id, text) { clearTimeout(noteT[id]); noteT[id] = setTimeout(function () { var n = store.get("fr:notes", {}); if (text.trim()) n[id] = { t: text.slice(0, 500), at: Date.now() }; else delete n[id]; store.set("fr:notes", n); }, 300); }
  $("noteTa").addEventListener("input", function () { var cur = deckPeople()[deckIdx]; if (cur) setNote(cur.id, this.value); });
  $("grpNotes").addEventListener("input", function () { var k = recKey(), v = this.value; if (!k) return; clearTimeout(noteT._g); noteT._g = setTimeout(function () { var g = store.get("fr:gnotes", {}); if (v.trim()) g[k] = v.slice(0, 1000); else delete g[k]; store.set("fr:gnotes", g); }, 300); });
  function isDone(k, v) { return !!store.get("fr:done", {})[k + ":" + String(v).toLowerCase()]; }
  function setDone(k, v) { var d = store.get("fr:done", {}); d[k + ":" + String(v).toLowerCase()] = 1; store.set("fr:done", d); }

  // ---------- keeping rooms in this browser: the room is never gone for you ----------
  function rooms() { var s = store.get("fr:saved", []); return Array.isArray(s) ? s.filter(function (x) { return x && x.key && Array.isArray(x.members); }) : []; }
  function saveRec(rec) { var s = rooms().filter(function (x) { return x.key !== rec.key; }); s.unshift(rec); store.set("fr:saved", s.slice(0, 300)); }
  var keepT;
  function keep() {
    var r = room; if (viewing || !r || !r.started) return;
    clearTimeout(keepT);
    keepT = setTimeout(keepNow, 400);
  }
  function keepNow() {
      var r = room; clearTimeout(keepT); if (viewing || !r || !r.started) return;
      var key = r.code + "-" + r.startedAt, old = rooms().filter(function (x) { return x.key === key; })[0], by = {};
      if (old) old.members.forEach(function (m) { by[m.id] = m; });
      list().forEach(function (m) { if (m.id !== myId() && !m.lobby) by[m.id] = { id: m.id, name: m.name, pro: m.pro, aff: m.aff, about: m.about, links: m.links }; });
      if (demo) store.set("fr:saved", rooms().filter(function (x) { return !x.demo || x.key === key; }));
      saveRec({ key: key, demo: demo || undefined, code: r.code, at: r.startedAt, group: r.group || { name: defaultGroup(r.code), at: 0, by: "" }, roster: r.roster, members: Object.keys(by).map(function (k) { return by[k]; }) });
      if (!demo) store.set("fr:active", { code: r.code, at: r.startedAt, roster: r.roster, group: r.group, t: Date.now() });
  }
  function renderRooms() {
    var ul = $("roomsList"); clear(ul);
    var s = rooms();
    if (!s.length) ul.appendChild(el("li", {}, [el("span", { cls: "wrapok", text: "No tables yet. They appear here after Start." })]));
    $("expAllRow").parentNode.hidden = !s.length;
    s.forEach(function (x) {
      var b = el("button", { cls: "link", type: "button", text: (x.group ? x.group.name : "Table " + x.code) + " · " + x.members.length + " · " + new Date(x.at).toLocaleDateString() });
      b.addEventListener("click", function () { leaveRoom(); viewing = x; deckIdx = 0; try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {} openDeck(); });
      ul.appendChild(el("li", {}, [b]));
    });
  }

  // ---------- export: Excel (.xlsx), CSV for Google Sheets, contacts (.vcf) ----------
  var COLS = [["name", "Name"], ["pro", "Pronouns"], ["aff", "Affiliation"], ["about", "Work or project"], ["note", "Why I connected"], ["group", "Group"], ["date", "Date"]].concat(PLATFORMS.map(function (p) { return [p.k, p.label]; })).concat([["did", "Connect pressed"]]);
  function rowsOf(recs) {
    var notes = store.get("fr:notes", {}), out = [];
    recs.forEach(function (r) { r.members.forEach(function (m) {
      var row = { name: m.name, pro: m.pro || "", aff: m.aff || "", about: m.about || "", note: (notes[m.id] || {}).t || "", group: r.group ? r.group.name : "Table " + r.code, date: new Date(r.at || Date.now()).toISOString().slice(0, 10), did: m.links.linkedin && isDone("linkedin", m.links.linkedin) ? "yes" : "" };
      PLATFORMS.forEach(function (p) { var v = m.links[p.k]; row[p.k] = v ? (p.k === "email" || p.k === "phone" ? v : p.url(v) || "") : ""; });
      out.push(row);
    }); });
    return out;
  }
  function currentRecs() { if (viewing) return [viewing]; if (!room) return []; return [{ code: room.code, at: room.startedAt || Date.now(), group: room.group || { name: defaultGroup() }, members: deckPeople() }]; }
  function stem(recs) { var r = recs[0]; return "Follow Around " + (recs.length === 1 && r ? (r.group ? r.group.name : r.code) : "everyone") + " " + new Date().toISOString().slice(0, 10); }
  function download(name, mime, data) { var url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: mime })), a = el("a", { href: url, download: name.replace(/[\\\/:*?"<>|#\u0000-\u001f]/g, "").slice(0, 120) }); document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 4000); }
  function safe(v) { v = String(v == null ? "" : v); return /^[=+\-@\t\r|]/.test(v) ? "'" + v : v; } // stops spreadsheet formulas
  function toCsv(rows) { var q = function (v) { v = safe(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }; return "﻿" + [COLS.map(function (c) { return c[1]; }).join(",")].concat(rows.map(function (r) { return COLS.map(function (c) { return q(r[c[0]]); }).join(","); })).join("\r\n") + "\r\n"; }
  // a minimal .xlsx: five XML files in an uncompressed zip, no library. Cells are plain text, so nothing can run as a formula.
  var CRC = (function () { var t = [], c; for (var n = 0; n < 256; n++) { c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { var c = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) {
    var enc = new TextEncoder(), parts = [], dir = [], off = 0;
    var u16 = function (v) { return [v & 255, (v >>> 8) & 255]; }, u32 = function (v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; };
    files.forEach(function (f) {
      var name = enc.encode(f[0]), data = enc.encode(f[1]), crc = crc32(data);
      var common = [].concat(u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0));
      var head = new Uint8Array([].concat(u32(0x04034b50), common)); parts.push(head, name, data);
      dir.push(new Uint8Array([].concat(u32(0x02014b50), u16(20), common, u16(0), u16(0), u16(0), u32(0), u32(off))), name);
      off += head.length + name.length + data.length;
    });
    var dirLen = dir.reduce(function (s, p) { return s + p.length; }, 0);
    parts = parts.concat(dir, [new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length), u32(dirLen), u32(off), u16(0)))]);
    return new Blob(parts, { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }
  function toXlsx(rows) {
    var x = function (s) { return String(s == null ? "" : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); };
    var col = function (i) { var s = ""; i++; while (i) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
    var line = function (vals, r) { return '<row r="' + r + '">' + vals.map(function (v, i) { return '<c r="' + col(i) + r + '" t="inlineStr"><is><t xml:space="preserve">' + x(v) + "</t></is></c>"; }).join("") + "</row>"; };
    var X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    var sheet = X + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' + line(COLS.map(function (c) { return c[1]; }), 1) + rows.map(function (r, i) { return line(COLS.map(function (c) { return r[c[0]]; }), i + 2); }).join("") + "</sheetData></worksheet>";
    return zip([
      ["[Content_Types].xml", X + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'],
      ["_rels/.rels", X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ["xl/workbook.xml", X + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="People" sheetId="1" r:id="rId1"/></sheets></workbook>'],
      ["xl/_rels/workbook.xml.rels", X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'],
      ["xl/worksheets/sheet1.xml", sheet]
    ]);
  }
  function vEsc(s) { return String(s).replace(/[\r\n]+/g, " ").replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1"); }
  function vcard(r) {
    var L = ["BEGIN:VCARD", "VERSION:3.0", "FN:" + vEsc(r.name)];
    if (r.aff) L.push("ORG:" + vEsc(r.aff));
    L.push("NOTE:" + [r.pro ? "Pronouns: " + r.pro : "", r.about, "Met at " + r.group + ", " + r.date, r.note ? "Why I connected: " + r.note : ""].filter(Boolean).map(vEsc).join("\\n"));
    if (r.phone) L.push("TEL;TYPE=CELL:" + r.phone);
    if (r.email) L.push("EMAIL:" + vEsc(r.email));
    PLATFORMS.forEach(function (p) { if (r[p.k] && p.k !== "phone" && p.k !== "email") L.push("URL;TYPE=" + p.label.toUpperCase() + ":" + r[p.k]); });
    L.push("END:VCARD"); return L.join("\r\n");
  }
  function exp(kind, recs) {
    var rows = rowsOf(recs); if (!rows.length) { toast("Nobody to export yet."); return false; }
    var s = stem(recs);
    if (kind === "xlsx") download(s + ".xlsx", "", toXlsx(rows));
    else if (kind === "csv") download(s + ".csv", "text/csv;charset=utf-8", toCsv(rows));
    else download(s + ".vcf", "text/vcard", rows.map(vcard).join("\r\n") + "\r\n");
    return true;
  }
  // One Export menu. Contacts first: on a phone a .vcf opens straight into the address book. Text goes through the share sheet.
  function asText(recs) { return rowsOf(recs).map(function (r) { return [r.name + (r.pro ? " (" + r.pro + ")" : ""), [r.aff, r.about].filter(Boolean).join(" · "), r.group + ", " + r.date, r.note ? "Note: " + r.note : ""].concat(PLATFORMS.map(function (p) { return r[p.k]; })).filter(Boolean).join("\n"); }).join("\n\n"); }
  function shareText(recs) {
    var t = asText(recs); if (!t) { toast("Nobody to export yet."); return; }
    if (navigator.share) navigator.share({ title: stem(recs), text: t }).catch(function () {});
    else if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { toast("Copied."); }, function () { download(stem(recs) + ".txt", "text/plain", t); });
    else download(stem(recs) + ".txt", "text/plain", t);
  }
  // Email to myself: opens the phone's mail app with a tidy list; nothing is sent by this page.
  function emailSelf(recs) {
    var rows = rowsOf(recs); if (!rows.length) { toast("Nobody to export yet."); return; }
    var out = [], last = null;
    rows.forEach(function (r) {
      var g = r.group + " · " + r.date; if (g !== last) { out.push((last ? "\n" : "") + "== " + g + " =="); last = g; }
      out.push(""); out.push(r.name + (r.pro ? " (" + r.pro + ")" : ""));
      var w = [r.aff, r.about].filter(Boolean).join(" · "); if (w) out.push(w);
      if (r.note) out.push("Why I connected: " + r.note);
      PLATFORMS.forEach(function (p) { if (r[p.k]) out.push(p.label + ": " + r[p.k]); });
    });
    var body = out.join("\r\n"), me = myCard(), to = me && me.links && me.links.email ? String(me.links.email).replace(/[^A-Za-z0-9.@_+\-]/g, "") : "";
    if (body.length > 6000) body = body.slice(0, 6000) + "\r\n… (use Export for the full list)";
    location.href = "mailto:" + to + "?subject=" + encodeURIComponent(stem(recs)) + "&body=" + encodeURIComponent(body);
  }
  function exportMenu(box, get) {
    [["Email to myself", function () { emailSelf(get()); }], [navigator.share ? "Notes / text" : "Copy as text", function () { shareText(get()); }], ["Contacts (.vcf)", function () { exp("vcf", get()); }], ["Excel (.xlsx)", function () { exp("xlsx", get()); }], ["Sheets (.csv)", function () { exp("csv", get()); }]]
      .forEach(function (o) { var b = el("button", { cls: "ghost block", type: "button", text: o[0] }); b.addEventListener("click", o[1]); box.appendChild(b); });
  }
  exportMenu($("expRow"), currentRecs); exportMenu($("expAllRow"), rooms);

  // ---------- no signal at all: the card travels inside a QR code, one phone at a time ----------
  var QR_SRC = window.FR_QR || "vendor/qrcode-1.0.0.min.js";
  function b64u(str) { var bytes = new TextEncoder().encode(str), bin = ""; bytes.forEach(function (b) { bin += String.fromCharCode(b); }); return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
  function unb64u(x) { x = x.replace(/-/g, "+").replace(/_/g, "/"); while (x.length % 4) x += "="; var bin = atob(x), b = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return new TextDecoder().decode(b); }
  function loadScript(src) { return new Promise(function (ok, no) { var e = document.createElement("script"); e.src = src; e.onload = ok; e.onerror = no; document.head.appendChild(e); }); }
  $("qrBtn").addEventListener("click", function () {
    var c = myCard(); if (!c) return;
    var url = (APP_URL || location.origin + location.pathname) + "#k" + b64u(JSON.stringify({ id: myId(), name: c.name, pro: c.pro || "", aff: c.aff || "", about: c.about || "", links: c.links })), q = $("qrCard");
    clear(q); $("qrNote").textContent = ""; show("viewQr");
    (window.QRCode ? Promise.resolve() : loadScript(QR_SRC)).then(function () {
      try { new QRCode(q, { text: url, width: 640, height: 640, correctLevel: QRCode.CorrectLevel.L }); q.removeAttribute("title"); $("qrNote").textContent = "Works offline. Their camera opens your card."; }
      catch (e) { $("qrNote").textContent = "Card too long for one code. Shorten it."; }
    }, function () { $("qrNote").textContent = "QR needs one online visit first."; });
  });
  function receiveQr(code) {
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
    var c; try { if (code.length > 4000) throw 0; c = cleanCard(JSON.parse(unb64u(code))); } catch (e) { c = null; }
    if (!c) { toast("Not a Follow Around card."); return false; }
    if (c.id === myId()) { toast("That's your own card."); return false; }
    c.lobby = false;
    var rec = rooms().filter(function (x) { return x.key === "qr"; })[0] || { key: "qr", code: "QR", at: Date.now(), group: { name: "QR swaps", at: 0, by: "" }, roster: [], members: [] };
    rec.members = rec.members.filter(function (m) { return m.id !== c.id; }); rec.members.unshift({ id: c.id, name: c.name, pro: c.pro, aff: c.aff, about: c.about, links: c.links });
    saveRec(rec); leaveRoom(); viewing = rec; deckIdx = 0; openDeck(); toast("Added " + c.name + ".");
    return true;
  }

  // ---------- Return: the one way out of anything ----------
  function doReturn() { viewing = null; leaveRoom(); try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {} enterLobby(null); }
  function backToRoom() { if (room && !room.closed) { if (room.started) openDeck(); else show("viewLobby"); return true; } if (viewing) { openDeck(); return true; } return false; }
  $("newCodeBtn").addEventListener("click", doReturn);
  $("retBtn").addEventListener("click", function () {
    if (!$("viewDeck").hidden) { commitGroup(); doReturn(); }
    else if (!$("viewLobby").hidden) doReturn();
    else if (!backToRoom()) doReturn(); // from My rooms or My card: back to where you were
  });
  $("brand").addEventListener("click", function (e) { e.preventDefault(); if (!backToRoom()) doReturn(); });
  $("navCard").addEventListener("click", function () { buildCardForm(); show("viewCard"); });
  $("navRooms").addEventListener("click", function () { renderRooms(); show("viewRooms"); });

  // ---------- pretend people, for trying it alone and for the video ----------
  var FAKE = [["demo-1", "Mina Okafor", "University of Toronto · Accessible maps for wheelchair routing, co-designed with riders", { linkedin: "mina-okafor-demo", instagram: "mina.maps", github: "minaokafor", bluesky: "mina.bsky.social", email: "mina@example.org", website: "https://example.org/mina" }, "she/her"], ["demo-2", "Leo Brandt", "", { linkedin: "leo-brandt-demo" }, ""], ["demo-3", "Sofia Reyes", "CMU · Civic tech", { linkedin: "sofia-reyes-demo", instagram: "sofia.makes", phone: "+1 412 555 0127" }, "they/them"]];
  $("demoBtn").addEventListener("click", function () {
    if (!hasCard()) return;
    leaveRoom(); viewing = null; demo = true;
    room = { code: "4242", started: false, links: {}, closed: false, roster: null, startedAt: 0, group: null };
    members = {}; members[myId()] = mine(); setCode("4242"); $("lobbyCap").textContent = "Demo table"; show("viewLobby");
    setStatus("Demo: pretend people are joining.", "on"); renderLobby();
    var r = room;
    FAKE.forEach(function (f, i) { setTimeout(function () { if (room !== r || r.started) return; members[f[0]] = { id: f[0], name: f[1], pro: f[4] || "", aff: f[2].split(" · ")[0], about: f[2].split(" · ")[1] || "", lobby: true, links: {} }; announce(f[1] + " joined" + (f[2] ? ", " + f[2] : "") + "."); renderLobby(); }, 700 * (i + 1)); });
  });
  function startDemo() {
    room.started = true; room.roster = Object.keys(members); room.startedAt = Date.now();
    FAKE.forEach(function (f) { if (members[f[0]]) { members[f[0]].links = f[3]; members[f[0]].lobby = false; } });
    members[myId()] = mine(); deckIdx = 0; openDeck(); keepNow();
  }

  // ---------- boot ----------
  if (window.FR_SRC) $("srcLink").href = window.FR_SRC;
  function qrFromHash() { var m = location.hash.match(/^#k([A-Za-z0-9_-]{10,})$/); return m ? m[1] : null; }
  function codeFromHash() { var m = location.hash.match(/^#r(\d{4})$/); return m ? m[1] : null; }
  window.addEventListener("hashchange", function () { var k = qrFromHash(); if (k) { receiveQr(k); return; } var c = codeFromHash(); if (c && hasCard() && (!room || room.closed || room.code !== c)) enterLobby(c); });
  function boot() {
    var k = qrFromHash(); if (k && receiveQr(k)) return;
    var c = codeFromHash(), act = store.get("fr:active", null);
    if (!hasCard()) { pendingCode = c; buildCardForm(); show("viewCard"); return; }
    // back in a room that had started (reload, the phone slept, the browser was killed): rejoin it quietly
    if (c && act && act.code === c && Array.isArray(act.roster) && Date.now() - act.t < 12 * 3600e3) {
      var rec = rooms().filter(function (x) { return x.key === act.code + "-" + act.at; })[0];
      joinRoom(c, false, { roster: act.roster, at: act.at, group: act.group, members: rec ? rec.members : [] });
      return;
    }
    enterLobby(c);
  }
  ensureIdentity().catch(function () { MYID = store.get("fr:myid", "") || rid() + rid(); store.set("fr:myid", MYID); }).then(boot);
})();

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () {});
