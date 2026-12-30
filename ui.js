/* ===== Live 3D match ===== */
const PL = 105, PW = 68, VW = 360, VH = 250;
function syncPlayers() {
  const sim = live.sim;
  live.players = [0,1].flatMap(side => sim.onPitch(side).map(l => {
    const [pos,sx,sy] = FORMATIONS[sim.sides[side].form][l.slot];
    const hx = side ? 1-sx : sx, hy = side ? 1-sy : sy, p = l.p;
    const old = live.players.find(x => x.id === p.id) || live.players.find(x => x.side === side && x.slot === l.slot);
    return {id:p.id, side, slot:l.slot, gk:pos === "GK", no:p.shirt, name:p.name.split(" ").pop(), hx, hy, x:old ? old.x : hx*PL, y:old ? old.y : hy*PW, run:old ? old.run : Math.random()*6, face:side ? -1 : 1};
  }));
  if (live.holder) live.holder = live.players.find(p => p.id === live.holder.id) || nearest(live.players, live.ball);
}
function startLive(sim) {
  live = {sim, players:[], clock:0, speed:1, queue:[], paused:null, halfDone:false, step:null, hold:1, holder:null, ball:{x:PL/2,y:PW/2,z:0,flight:null}, cam:PL/2, score:[0,0], shown:[], banner:null, raf:0, last:0, seen:0};
  syncPlayers();
  kickoff(0);
  if (typeof document === "undefined" || !document.createElement) return;
  live.canvas = document.createElement("canvas");
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  live.canvas.width = VW*dpr; live.canvas.height = VH*dpr; live.canvas.className = "stage";
  live.ctx = live.canvas.getContext("2d"); live.ctx.scale(dpr,dpr);
  render();
  live.raf = requestAnimationFrame(frame);
  // some in-app viewers stall animation frames, so a timer takes over when that happens
  live.timer = setInterval(() => { if (live && Date.now()-live.seen > 250) advance(Date.now()); }, 40);
}
function stopLive() { if (live) { if (live.raf) cancelAnimationFrame(live.raf); if (live.timer) clearInterval(live.timer); } live = null; }
function setSpeed(x) { if (live) { live.speed = x; draw(); } }
function advance(now) {
  if (!live) return;
  const dt = clamp((now - (live.last || now))/1000, 0, .05);
  live.last = now;
  if (!live.paused) for (let i=0;i<live.speed;i++) { tick(dt); if (!live || live.paused) break; }
  if (live) render();
}
function frame() {
  if (!live) return;
  live.seen = Date.now();
  advance(live.seen);
  if (live) live.raf = requestAnimationFrame(frame);
}
function pauseMatch() { if (live && !live.paused && !live.step) { live.paused = "changes"; draw(); } else if (live && !live.paused) live.wantPause = true; }
function resumeMatch() { if (live) { live.paused = null; live.last = 0; draw(); } }
function makeSub() {
  const out = Number(document.getElementById("sub-out").value), inn = Number(document.getElementById("sub-in").value);
  const side = live.sim.sides.findIndex(s => s.mine);
  const e = live.sim.sub(side,out,inn);
  if (!e) return toast("That substitution is not possible.");
  syncPlayers(); live.shown.push(e); draw();
}
function liveFormation(name) { const side = live.sim.sides.findIndex(s => s.mine); live.sim.setFormation(side,name); S.plan.formation = name; syncPlayers(); draw(); }
const dist = (a,b) => Math.hypot(a.x-b.x, a.y-b.y);
const mates = side => live.players.filter(p => p.side === side);
const nearest = (list,pt) => list.reduce((a,b) => dist(b,pt) < dist(a,pt) ? b : a);
function kickoff(side) {
  live.players.forEach(p => { p.x = (side === p.side ? clamp(p.hx*PL, p.side ? 53 : 2, p.side ? 103 : 52) : clamp(p.hx*PL, p.side ? 58 : 2, p.side ? 103 : 47)); p.y = p.hy*PW; p.goal = null; });
  const team_ = mates(side).filter(p => !p.gk);
  live.holder = nearest(team_.length ? team_ : mates(side), {x:PL/2,y:PW/2});
  live.holder.x = PL/2; live.holder.y = PW/2;
  Object.assign(live.ball, {x:PL/2,y:PW/2,z:0,flight:null});
  live.hold = .9;
}
function fly(to, dur, height, then) { live.ball.flight = {from:{x:live.ball.x,y:live.ball.y}, to, t:0, dur, height, then}; live.holder = null; }
function passTo(p, dur, then) { fly(p, dur || clamp(dist(live.ball,p)/28, .25, 1.1), dist(live.ball,p) > 22 ? 5 : .6, () => { live.holder = p; live.hold = .4 + Math.random()*.9; if (then) then(); }); }
function openPlay() {
  const h = live.holder, dir = h.side ? -1 : 1;
  const options = mates(h.side).filter(p => p !== h && dist(p,h) > 6 && dist(p,h) < 42);
  if (!options.length) { live.hold = .5; return; }
  const target = weighted(options, p => Math.max(.2, 1 + (p.x-h.x)*dir/12) * (p.gk ? .1 : 1));
  if (Math.random() < .17) passTo(nearest(mates(1-h.side), {x:(h.x+target.x)/2, y:(h.y+target.y)/2}));
  else passTo(target);
}
function banner(text, color, secs) { live.banner = {text, color, t:secs}; }
function feedAdd(e) {
  live.shown.push(e);
  const feed = document.getElementById("feed"), score = document.getElementById("score");
  if (feed) feed.innerHTML = live.shown.slice().reverse().slice(0,10).map(x => eventLine(live.sim,x)).join("");
  if (score) score.innerHTML = `${live.score[0]} – ${live.score[1]}`;
}
function find(id) { return live.players.find(p => p.id === id); }
function runEvent(e) {
  if (e.type === "sub") { syncPlayers(); banner("🔁 Substitution", "#1f7aec", 1.2); return feedAdd(e); }
  if (e.type === "yellow") { banner("YELLOW CARD · " + get(e.pid).name, "#d8a400", 1.4); return feedAdd(e); }
  if (e.type === "red") { banner("RED CARD · " + get(e.pid).name, "#c0394b", 1.8); live.players = live.players.filter(p => p.id !== e.pid); if (live.holder && live.holder.id === e.pid) live.holder = nearest(mates(e.side), live.ball); return feedAdd(e); }
  const attSide = e.type === "save" ? 1-e.side : e.side, dir = attSide ? -1 : 1, goalX = attSide ? 0 : PL;
  const shooter = find(e.type === "save" ? e.aid : e.pid) || pick(mates(attSide));
  const keeper = mates(1-attSide).find(p => p.gk) || mates(1-attSide)[0];
  const helper = e.type === "goal" && e.aid !== null ? find(e.aid) : pick(mates(attSide).filter(p => p !== shooter && !p.gk));
  const spot = {x:goalX - dir*(9 + Math.random()*12), y:PW/2 + (Math.random()-.5)*26};
  live.step = {e};
  shooter.goal = spot;
  const shoot = () => {
    live.hold = 99;
    const inside = PW/2 + (Math.random()-.5)*6;
    if (e.type === "goal") {
      keeper.goal = {x:goalX - dir*1.5, y:inside + (inside > PW/2 ? -4 : 4)};
      fly({x:goalX + dir*1.6, y:inside}, .5, 1.6, () => {
        live.score[attSide]++; feedAdd(e); banner("GOAL!  " + get(shooter.id).name, "#1e9e5a", 2.4);
        mates(attSide).filter(p => !p.gk).forEach(p => p.goal = {x:shooter.x + (Math.random()-.5)*8, y:clamp(shooter.y + (Math.random()-.5)*8, 2, 66)});
        live.step.after = 2.2; live.step.kick = 1-attSide;
      });
    } else if (e.type === "save") {
      keeper.goal = {x:goalX - dir*1.5, y:inside};
      fly({x:goalX - dir*1.5, y:inside}, .55, 1.4, () => { feedAdd(e); banner("SAVE!", "#1f7aec", 1); live.holder = keeper; live.step.after = .8; });
    } else {
      const post = e.type === "post", y = post ? PW/2 + (Math.random() < .5 ? -3.7 : 3.7) : PW/2 + (Math.random() < .5 ? -1 : 1)*(6 + Math.random()*7);
      fly({x:goalX + (post ? 0 : dir*3), y}, .6, post ? 2 : 3.5, () => {
        feedAdd(e); banner(post ? "OFF THE POST!" : "Wide!", "#6d7b8d", 1);
        live.step.after = .8; live.step.restart = keeper;
      });
    }
  };
  const feed = () => passTo(shooter, .7, () => { live.hold = 99; live.step.shootIn = .45; live.step.shoot = shoot; });
  if (!helper || helper === shooter) { live.holder = shooter; live.hold = 99; live.step.shootIn = 1; live.step.shoot = shoot; }
  else { helper.goal = {x:spot.x - dir*14, y:helper.hy*PW}; passTo(helper, .6, () => { live.hold = 99; live.step.shootIn = .5; live.step.shoot = feed; }); }
}
function tick(dt) {
  const L = live;
  if (L.banner && (L.banner.t -= dt) <= 0) L.banner = null;
  const s = L.step;
  if (s) {
    if (s.shootIn !== undefined && (s.shootIn -= dt) <= 0) { delete s.shootIn; s.shoot(); }
    if (s.after !== undefined && (s.after -= dt) <= 0) {
      L.step = null; L.players.forEach(p => p.goal = null);
      if (s.kick !== undefined) kickoff(s.kick);
      else if (s.restart) { L.holder = s.restart; L.ball.flight = null; L.hold = .8; }
      else L.hold = .6;
    }
  } else {
    if (L.wantPause) { L.wantPause = false; L.paused = "changes"; return draw(); }
    if (L.queue.length) runEvent(L.queue.shift());
    else if (L.sim.minute >= 45 && !L.halfDone) { L.halfDone = true; L.paused = "half"; banner("HALF TIME", "#0b1728", 2); return draw(); }
    else if (L.sim.minute >= 93) return finishWeek();
    else {
      L.clock += dt*1.5;
      if (L.clock >= L.sim.minute+1) { L.queue.push(...L.sim.step()); if (L.halfDone && L.sim.minute === 46) kickoff(1); }
    }
  }
  const b = L.ball, f = b.flight;
  if (f) {
    f.t += dt;
    const k = Math.min(1, f.t/f.dur);
    b.x = f.from.x + (f.to.x-f.from.x)*k; b.y = f.from.y + (f.to.y-f.from.y)*k; b.z = Math.sin(k*Math.PI)*f.height;
    if (k >= 1) { b.flight = null; f.then(); }
  } else if (L.holder) {
    const h = L.holder;
    b.x += (h.x + (h.side ? -1.2 : 1.2) - b.x)*Math.min(1,dt*14); b.y += (h.y - b.y)*Math.min(1,dt*14); b.z = 0;
    if (!L.step && (L.hold -= dt) <= 0) openPlay();
  }
  const owner = L.holder ? L.holder.side : null;
  const press = owner === null ? [] : mates(1-owner).filter(p => !p.gk).sort((a,c) => dist(a,b)-dist(c,b)).slice(0,2);
  L.players.forEach(p => {
    const dir = p.side ? -1 : 1;
    let tx, ty;
    if (p.goal) { tx = p.goal.x; ty = p.goal.y; }
    else if (p.gk) { tx = p.side ? PL-3 : 3; ty = PW/2 + (b.y-PW/2)*.18; }
    else if (p === L.holder) { tx = p.x + dir*8; ty = p.y + Math.sin(p.run*.3)*4; }
    else if (press.includes(p)) { tx = b.x; ty = b.y; }
    else {
      tx = p.hx*PL + (b.x-PL/2)*.6 + (owner === p.side ? dir*9 : -dir*4) + Math.sin(p.run*.23 + p.no)*3;
      ty = p.hy*PW + (b.y-PW/2)*.3 + Math.cos(p.run*.19 + p.no)*3;
    }
    tx = clamp(tx,1,PL-1); ty = clamp(ty,1,PW-1);
    const dx = tx-p.x, dy = ty-p.y, d = Math.hypot(dx,dy);
    const speed = p.goal ? 14 : p === L.holder ? 5 : press.includes(p) ? 8 : 7;
    if (d > .3) { const step = Math.min(d, speed*dt); p.x += dx/d*step; p.y += dy/d*step; p.run += step*2.2; if (Math.abs(dx) > .5) p.face = Math.sign(dx); p.moving = true; }
    else { p.moving = false; p.run += dt; }
  });
  L.cam += (clamp(b.x, 27, PL-27) - L.cam)*Math.min(1,dt*2.5);
}
function project(x,y,z) {
  const depth = y + 50, k = 330/depth;
  return [VW/2 + (x - live.cam)*k*(live.sim.minute > 45 ? -1 : 1), -69 + (46 - (z || 0))*k, k];
}
function line3(points, close) {
  const c = live.ctx;
  c.beginPath();
  points.forEach(([x,y,z],i) => { const [sx,sy] = project(x,y,z); i ? c.lineTo(sx,sy) : c.moveTo(sx,sy); });
  if (close) c.closePath();
}
function render() {
  const c = live.ctx;
  c.fillStyle = "#0a1220"; c.fillRect(0,0,VW,VH);
  const top = project(0,PW+6,0)[1];
  // stand and crowd
  c.fillStyle = "#16263c"; c.fillRect(0,26,VW,top-26);
  for (let i=0;i<260;i++) { c.fillStyle = ["#3d5f8a","#8a3d4c","#b8c4d4","#4d6b55"][i%4]; c.fillRect((i*53 - live.cam*3 + 4000) % VW, 27 + (i*29) % Math.max(1,top-32), 2, 2); }
  for (let i=-1;i<10;i++) {
    c.fillStyle = i%2 ? "#1c7a41" : "#1f8748";
    line3([[i*PL/9-.1,-4],[(i+1)*PL/9+.1,-4],[(i+1)*PL/9+.1,PW+5],[i*PL/9-.1,PW+5]],true); c.fill();
  }
  c.strokeStyle = "rgba(255,255,255,.75)"; c.lineWidth = 1.2;
  line3([[0,0],[PL,0],[PL,PW],[0,PW]],true); c.stroke();
  line3([[PL/2,0],[PL/2,PW]]); c.stroke();
  line3(Array.from({length:33},(_,i) => [PL/2 + Math.cos(i/32*6.2832)*9.15, PW/2 + Math.sin(i/32*6.2832)*9.15]),true); c.stroke();
  [[0,1],[PL,-1]].forEach(([x,d]) => {
    line3([[x,13.8],[x+d*16.5,13.8],[x+d*16.5,54.2],[x,54.2]]); c.stroke();
    line3([[x,24.8],[x+d*5.5,24.8],[x+d*5.5,43.2],[x,43.2]]); c.stroke();
    // goal frame and net
    c.strokeStyle = "rgba(255,255,255,.25)";
    for (let y=30.34;y<=37.67;y+=1.22) { line3([[x,y,4],[x-d*3,y,2.5],[x-d*3,y,0]]); c.stroke(); }
    c.strokeStyle = "#fff"; c.lineWidth = 2.2;
    line3([[x,30.34,0],[x,30.34,4],[x,37.66,4],[x,37.66,0]]); c.stroke();
    c.strokeStyle = "rgba(255,255,255,.75)"; c.lineWidth = 1.2;
  });
  const sprites = live.players.map(p => ({y:p.y, p})).concat({y:live.ball.y-.01, ball:true}).sort((a,b) => b.y-a.y);
  sprites.forEach(s => s.ball ? drawBall() : drawPlayer(s.p));
  // scoreboard strip
  c.textAlign = "center"; c.fillStyle = "#000b"; c.fillRect(0,0,VW,22);
  c.fillStyle = "#fff"; c.font = "bold 11px system-ui";
  const short = n => n.length > 17 ? n.slice(0,16) + "…" : n;
  const min = live.sim.minute;
  c.fillStyle = "#7fb6ff"; c.textAlign = "right"; c.fillText(short(live.sim.home), VW/2-42, 15);
  c.fillStyle = "#ff98a5"; c.textAlign = "left"; c.fillText(short(live.sim.away), VW/2+42, 15);
  c.fillStyle = "#fff"; c.textAlign = "center"; c.fillText(`${live.score[0]} - ${live.score[1]}`, VW/2, 15);
  c.fillStyle = "#ffc85a"; c.fillText(min > 90 ? `90+${min-90}'` : `${min}'`, 18, 15);
  if (live.banner) {
    c.fillStyle = live.banner.color; c.fillRect(30,34,VW-60,26);
    c.fillStyle = "#fff"; c.font = "bold 13px system-ui"; c.fillText(live.banner.text, VW/2, 52, VW-70);
  }
}
function drawPlayer(p) {
  const c = live.ctx, [x,y,k] = project(p.x,p.y,0), u = k*.95;
  if (x < -30 || x > VW+30) return;
  const swing = p.moving ? Math.sin(p.run*2.4) : 0, color = p.side ? (p.gk ? "#e07b00" : "#d63a4f") : (p.gk ? "#e8c400" : "#1f7aec");
  c.fillStyle = "rgba(0,0,0,.3)"; c.beginPath(); c.ellipse(x,y,u*1.2,u*.45,0,0,7); c.fill();
  if (p === live.holder) { c.strokeStyle = "#ffe066"; c.lineWidth = 1.5; c.beginPath(); c.ellipse(x,y,u*1.7,u*.65,0,0,7); c.stroke(); }
  c.lineCap = "round"; c.lineWidth = u*.42; c.strokeStyle = "#f1f1f1";
  [-1,1].forEach(side => { c.beginPath(); c.moveTo(x + side*u*.3, y - u*1.6); c.lineTo(x + side*u*.35 + swing*side*u*.8, y - Math.max(0,swing*side)*u*.4); c.stroke(); });
  c.fillStyle = color; c.beginPath(); c.moveTo(x-u*.75,y-u*3.3); c.lineTo(x+u*.75,y-u*3.3); c.lineTo(x+u*.55,y-u*1.5); c.lineTo(x-u*.55,y-u*1.5); c.closePath(); c.fill();
  c.strokeStyle = "#d9a57a"; c.lineWidth = u*.3;
  [-1,1].forEach(side => { c.beginPath(); c.moveTo(x + side*u*.7, y-u*3.1); c.lineTo(x + side*u*1.05 - swing*side*u*.5, y-u*2.1); c.stroke(); });
  c.fillStyle = "#d9a57a"; c.beginPath(); c.arc(x,y-u*3.95,u*.55,0,7); c.fill();
  c.textAlign = "center"; c.fillStyle = "#fff"; c.font = `bold ${Math.max(6,u*1.05)}px system-ui`; c.fillText(p.no, x, y-u*2.15);
  if (p === live.holder) { c.font = "bold 10px system-ui"; c.lineWidth = 3; c.strokeStyle = "#000a"; c.strokeText(p.name,x,y-u*5); c.fillText(p.name,x,y-u*5); }
}
function drawBall() {
  const c = live.ctx, b = live.ball, [sx,sy,k] = project(b.x,b.y,0), [x,y] = project(b.x,b.y,b.z + .5);
  c.fillStyle = "rgba(0,0,0,.35)"; c.beginPath(); c.ellipse(sx,sy,k*.6,k*.25,0,0,7); c.fill();
  c.fillStyle = "#fff"; c.strokeStyle = "#222"; c.lineWidth = 1; c.beginPath(); c.arc(x,y,Math.max(2.5,k*.6),0,7); c.fill(); c.stroke();
}

/* ===== Shared UI ===== */
function go(tab) { ui.slot = null; ui.talks = false; S.tab = tab; S.profileId = null; ui.match = null; ui.fixture = null; draw(); if (typeof scrollTo === "function") scrollTo(0,0); }
function openPlayer(id) { S.profileId = id; ui.ptab = "overview"; draw(); }
function closePlayer() { S.profileId = null; draw(); }
function openMatch(id) { ui.match = id; ui.tab = "summary"; S.profileId = null; draw(); }
function openFixture(id) { ui.fixture = id; draw(); }
function closeSheet() { ui.match = null; ui.fixture = null; draw(); }
function setUI(k,v) { ui[k] = v; draw(); }
const findMatch = id => S.matches[id] || S.history.find(m => m.id === id);
const ratingColor = r => r >= 8 ? "#1f6fd1" : r >= 7 ? "#1e9e5a" : r >= 6.5 ? "#8a8f2a" : r >= 6 ? "#c9822b" : "#c0394b";
const badge = r => r === "–" ? "–" : `<span class="rating" style="background:${ratingColor(Number(r))}">${Number(r).toFixed(1)}</span>`;
const pname = id => esc(get(id).name);
const plink = id => `<button class="link" onclick="openPlayer(${id})">${pname(id)}</button>`;
const header = (title, sub) => `<div class="top"><div><h1>${title}</h1><div class="muted">${sub || ""}</div></div><button class="pill" onclick="go('finance')">${money(S.club.cash)}</button></div>`;
const tabs = (key, items) => `<div class="chips">${items.map(([v,label]) => `<button class="${ui[key]===v?"":"secondary"}" onclick="setUI('${key}',${typeof v === "string" ? `'${v}'` : v})">${label}</button>`).join("")}</div>`;
const info = (k,v) => `<div class="info-row"><span class="muted">${k}</span><b>${v}</b></div>`;
const card = (title, body) => `<div class="card">${title ? `<h2>${title}</h2>` : ""}${body}</div>`;
const bar = (v, color = "#4ea1ff") => `<div class="progress"><i style="width:${clamp(v,0,100)}%;background:${color}"></i></div>`;
const condColor = v => v >= 80 ? "#55d98a" : v >= 60 ? "#ffc85a" : "#ff7080";
const statusText = p => p.injury ? `<span class="bad">Injured ${p.injury}w</span>` : p.suspended ? `<span class="bad">Suspended</span>` : onDuty(p) ? "International duty" : overage(p) ? `<span class="warn">Over age</span>` : "Available";
const htmlTable = (heads, rows) => `<div class="scroll"><table><tr>${heads.map(h => `<th>${h}</th>`).join("")}</tr>${rows.join("") || `<tr><td colspan="${heads.length}" class="muted">Nothing here yet</td></tr>`}</table></div>`;

/* ===== Matches ===== */
const scorers = (m,side) => m.events.filter(e => e.type === "goal" && e.side === side).map(e => `${pname(e.pid)} ${e.min}'${e.aid !== null ? ` <span class="muted">(${pname(e.aid)})</span>` : ""}`).join("<br>");
function fixtureRow(f) {
  const m = findMatch(f.id), mine = involves(f);
  let mark = "";
  if (m && mine) { const res = m.hg === m.ag && !m.pens ? "D" : winnerOf(m) === S.club.name ? "W" : "L"; mark = `<span class="res res-${res}">${res}</span>`; }
  const goals = m && mine ? m.events.filter(e => e.type === "goal").map(e => `${pname(e.pid)} ${e.min}'${e.aid !== null ? ` (${pname(e.aid)})` : ""}`).join(", ") : "";
  return `<button class="fixture ${mine?"mine":""}" onclick="${m ? `openMatch('${f.id}')` : `openFixture('${f.id}')`}"><span class="muted meta">${dateOf(f.week, f.year)} · ${f.title || compName(f)}</span>
    <span class="teams"><span>${esc(f.home)}</span><b>${m ? m.hg : ""}</b><span>${esc(f.away)}</span><b>${m ? m.ag : ""}</b></span>
    ${m && m.pens ? `<span class="muted meta">Penalties ${m.pens[0]}–${m.pens[1]}</span>` : ""}${m && mine ? `<span class="muted meta">${goals ? "⚽ " + goals : "No goals"}</span>` : ""}${mark}</button>`;
}
function eventLine(m,e) {
  const icon = {goal:"⚽",yellow:"🟨",red:"🟥",sub:"🔁",save:"🧤",miss:"↗️",post:"🥅"}[e.type];
  const text = e.type === "goal" ? `<b>${pname(e.pid)}</b>${e.aid !== null ? ` <span class="muted">assist ${pname(e.aid)}</span>` : ""}`
    : e.type === "sub" ? `${pname(e.pid)} <span class="muted">for ${pname(e.aid)}</span>` : e.type === "save" ? `${pname(e.pid)} saves from ${pname(e.aid)}`
    : e.type === "miss" ? `${pname(e.pid)} shoots wide` : e.type === "post" ? `${pname(e.pid)} hits the post` : pname(e.pid);
  return `<div class="event ${e.side ? "away" : ""}"><b class="min">${e.min > 90 ? "90+" + (e.min-90) : e.min}'</b><span>${icon} ${text}</span></div>`;
}
function statBars(st,names) {
  return `<div class="line"><b>${esc(names[0])}</b><b>${esc(names[1])}</b></div>` + [["Possession %","poss"],["Expected goals","xg"],["Shots","shots"],["On target","sot"],["Corners","corners"],["Fouls","fouls"]].map(([label,k]) => {
    const [a,b] = st[k], total = a+b || 1;
    return `<div class="statline"><div class="line"><b>${a}</b><span class="muted">${label}</span><b>${b}</b></div><div class="split"><i style="width:${a/total*100}%"></i><u style="width:${b/total*100}%"></u></div></div>`;
  }).join("");
}
function lineupView(m) {
  if (!m.rows) return "<p class='muted'>Line-ups are only stored for your league and your own matches.</p>";
  const dots = m.rows.map((side,i) => {
    return side.filter(r => !r[2]).map(r => {
      const spot = FORMATIONS[(m.forms || [])[i] || "4-3-3"][r[14] || 0], s = [spot[1],spot[2]];
      let x = 4 + s[0]*58, y = 100 - s[1]*100;
      if (i) { x = 100-x; y = 100-y; }
      return `<button class="pdot" style="left:${x}%;top:${clamp(y,8,90)}%" onclick="openPlayer(${r[0]})"><i style="background:${i?"#b9384a":"#1f7aec"}">${r[4].toFixed(1)}</i><span>${esc(get(r[0]).name.split(" ").pop())}</span></button>`;
    }).join("");
  }).join("");
  const list = i => `<h3>${esc(i ? m.away : m.home)}</h3>` + htmlTable(["Player","Rating","Min","G","A","Tkl","Duel","Clr","Sv",""], m.rows[i].map(r => `<tr><td>${r[2] ? "🔁 " : ""}${plink(r[0])} <span class="muted">${r[1]}</span></td><td>${badge(r[4])}</td><td>${r[3]}'</td><td>${r[5]}</td><td>${r[6]}</td><td>${r[9]}</td><td>${r[10]}</td><td>${r[11]}</td><td>${r[12]}</td><td>${"🟨".repeat(r[7])}${r[8]?"🟥":""}${r[0]===m.mvp?"⭐":""}${r[13]?" CS":""}</td></tr>`));
  return `<div class="pitch2d"><div class="half"></div><div class="circle"></div>${dots}</div>${list(0)}${list(1)}`;
}
function matchSheet(m) {
  const best = m.rows && m.rows[0].concat(m.rows[1]).find(r => r[0] === m.mvp);
  const body = ui.tab === "lineups" ? lineupView(m) : ui.tab === "stats" ? statBars(m.stats,[m.home,m.away])
    : `${m.mvp !== null ? `<div class="card line"><span>⭐ Match MVP: ${plink(m.mvp)}</span>${best ? badge(best[4]) : ""}</div>` : ""}<p class="muted">Home on the left, away on the right.</p>${m.events.map(e => eventLine(m,e)).join("") || "<p class='muted'>No major events.</p>"}`;
  return `<div class="muted center">${m.title} · ${dateOf(m.week,m.year)}</div><div class="scoreboard"><span>${esc(m.home)}</span><b>${m.hg} – ${m.ag}</b><span>${esc(m.away)}</span></div>
    ${m.pens ? `<div class="center muted">Penalties ${m.pens[0]}–${m.pens[1]}</div>` : ""}<div class="scorers"><span>${scorers(m,0)}</span><span>${scorers(m,1)}</span></div>
    ${tabs("tab",[["summary","Summary"],["lineups","Line-ups"],["stats","Stats"]])}${body}`;
}
function fixtureSheet(f) {
  const rows = leagueTable();
  const side = name => {
    const pos = rows.findIndex(t => t.club === name), r = rows[pos];
    const stars = clubPlayers(name).filter(p => !overage(p)).sort((a,b) => b.ovr-a.ovr).slice(0,4);
    return card(esc(name), `<div class="muted">${esc(clubInfo[name].country)}${r ? ` · league position ${pos+1} · form ${r.form.slice(-5).join(" ").toUpperCase() || "–"}` : ""}</div>${stars.map(p => `<div class="info-row">${plink(p.id)}<span>${p.pos} · ${p.ovr}</span></div>`).join("") || "<p class='muted'>Squad not scouted.</p>"}`);
  };
  return `<div class="muted center">${compName(f)} · ${dateOf(f.week)}</div>${side(f.home)}${side(f.away)}`;
}

/* ===== Player profile ===== */
const SPOT = {}; Object.values(FORMATIONS).forEach(f => f.forEach(([pos,x,y]) => SPOT[pos] = SPOT[pos] || [x,y]));
function developmentCard(p) {
  const rows = growthFactors(p).map(([name,v]) => info(name, `<span class="${v > 1 ? "good" : v < 1 ? "warn" : "muted"}">×${v.toFixed(2)}</span>`)).join("");
  const done = p.baseOvr >= p.pot;
  return `<p>${done ? "Has reached full potential." : p.injury ? "Development is paused while injured." : `Progress to next OVR point: <b>${Math.min(99,Math.round(p.xp))}%</b>`}</p>${done ? "" : bar(p.xp,"#55d98a")}${rows}<p class="muted small-text">Players improve from weekly training and match minutes. Better ratings mean faster growth. Nobody passes his potential.</p>`;
}
const formDots = p => p.log.slice(-5).map(e => badge(e[7])).join(" ") || "<span class='muted'>No matches yet</span>";
function radar(p) {
  const groups = Object.entries(p.pos === "GK" ? {Reflexes:["Reflexes"],Handling:["Handling"],Diving:["Diving"],Kicking:["Kicking"],Positioning:["Positioning"],Physical:ATTR_GROUPS.Physical} : ATTR_GROUPS);
  const n = groups.length, at = (i,r) => [130 + Math.sin(i/n*6.2832)*r, 105 - Math.cos(i/n*6.2832)*r];
  const poly = r => groups.map((_,i) => at(i,r).join(",")).join(" ");
  const values = groups.map(([,keys]) => Math.round(mean(keys.map(k => p.attrs[k] || 30))));
  return `<svg viewBox="0 0 260 215" class="radar" role="img" aria-label="Attribute radar">${[20,45,70].map(r => `<polygon points="${poly(r)}" fill="none" stroke="#2a4362"/>`).join("")}
    <polygon points="${values.map((v,i) => at(i,v*.7).join(",")).join(" ")}" fill="#1f7aec66" stroke="#4ea1ff" stroke-width="2"/>
    ${groups.map(([name],i) => { const [x,y] = at(i,91); return `<text x="${x}" y="${y}" text-anchor="middle" fill="#8fa3ba" font-size="10">${name}</text><text x="${x}" y="${y+12}" text-anchor="middle" fill="#e8eef7" font-size="11" font-weight="800">${values[i]}</text>`; }).join("")}</svg>`;
}
function positionMap(p) {
  const known = knownPositions(p);
  return `<div class="pitch2d small"><div class="half"></div><div class="circle"></div>${POSITIONS.map(pos => {
    const s = SPOT[pos], color = pos === p.pos ? "#1f7aec" : known.includes(pos) ? "#1e9e5a" : p.secondary.includes(pos) ? "#c9822b" : "#ffffff22";
    return `<span class="pdot" style="left:${8+s[0]*112}%;top:${clamp(100-s[1]*100,10,90)}%"><i style="background:${color}">${pos}</i></span>`;
  }).join("")}</div><div class="muted" style="font-size:11px">Blue: playing · Green: mastered · Orange: natural aptitude</div>`;
}
const skillStars = p => Object.entries(p.skills).map(([name,level]) => `<div class="info-row"><span>${name}</span><b style="color:#f5b301">${"★".repeat(level)}<span style="color:#2a4362">${"★".repeat(5-level)}</span></b></div>`).join("");
function sparkline(values) {
  if (values.length < 2) return "<p class='muted'>The development curve appears after a few weeks.</p>";
  const lo = Math.min(...values)-1, hi = Math.max(...values)+1;
  return `<svg viewBox="0 0 300 80" class="radar" style="max-width:100%"><polyline fill="none" stroke="#55d98a" stroke-width="2" points="${values.map((v,i) => `${i/(values.length-1)*260+10},${72-(v-lo)/(hi-lo)*64}`).join(" ")}"/><text x="274" y="${72-(values[values.length-1]-lo)/(hi-lo)*64}" fill="#e8eef7" font-size="11">${values[values.length-1]}</text></svg>`;
}
function programStatus(p) {
  const t = p.program;
  if (!t) return "";
  const done = t.weeks/t.total, phase = done < .34 ? "Basics" : done < .67 ? "Drills" : "Match readiness";
  return `<div style="margin-top:8px">🏋️ <b>${t.hard ? "Hard" : "Normal"}: ${t.type === "position" ? "convert to " + t.target : t.target + " level " + ((p.skills[t.target]||0)+1)}</b><div class="muted">${phase} · week ${t.weeks}/${t.total}${p.injury ? " · paused (injured)" : ""}</div>${bar(done*100)}</div>`;
}
function developPanel(p) {
  const id = p.id, known = knownPositions(p);
  const focus = `<label class="muted">Weekly focus </label><select onchange="setFocus(${id},this.value)">${Object.keys(FOCUS).filter(f => p.pos === "GK" ? f !== "Attacking" : f !== "Goalkeeping").map(f => `<option ${p.focus===f?"selected":""}>${f}</option>`).join("")}</select>`;
  const switcher = known.length > 1 ? `<div class="chips">Play as ${known.map(x => `<button class="${p.pos===x?"":"secondary"}" onclick="usePosition(${id},'${x}')">${x}</button>`).join("")}</div>` : "";
  let program = programStatus(p) + (p.program ? `<div class="actions"><button class="secondary" onclick="cancelProgram(${id})">Cancel program</button></div>` : "");
  if (!p.program) {
    const run = (type,el) => { const call = hard => `startProgram(${id},'${type}',document.getElementById('${el}').value,${hard})`; return `<button class="secondary" onclick="${call(false)}">Start normal</button><button onclick="${call(true)}">Hard (faster, injury risk)</button>`; };
    const skills = ALL_SKILLS.filter(s => skillAllowed(p,s) && (p.skills[s] || 0) < 5 && (p.skills[s] || Object.keys(p.skills).length < 4)).sort((a,b) => (p.skills[b]||0)-(p.skills[a]||0));
    const positions = p.primaryPosition === "GK" ? [] : POSITIONS.filter(x => x !== "GK" && !known.includes(x));
    program = p.cooldown > S.careerWeek ? `<p class="muted">Settling in after the last program: ${p.cooldown-S.careerWeek} week(s) left.</p>`
      : `<h3>Special skill</h3><select id="skill-${id}">${skills.map(s => { const plan = programPlan(p,"skill",s); return `<option value="${s}">${s}: ${p.skills[s] ? "Lv" + p.skills[s] + "→" + (p.skills[s]+1) : "new"} · ${plan.weeks}w+${p.ovr < plan.need ? " · needs " + plan.need + " OVR" : ""}</option>`; }).join("")}</select><div class="actions">${run("skill",`skill-${id}`)}</div>
      ${positions.length ? `<h3>Position change</h3><select id="pos-${id}">${positions.map(x => `<option value="${x}">${x}: at least ${programPlan(p,"position",x).weeks} weeks</option>`).join("")}</select><div class="actions">${run("position",`pos-${id}`)}</div>` : ""}`;
  }
  return `<div class="muted">Coaching slots in use: ${activePrograms()} / ${coachSlots()}</div>${focus}${switcher}${program}`;
}
function contractPanel(p) {
  if (!isElite(p)) return "<p class='muted'>Only elite players (16+, 70+ OVR or 86+ potential) need a professional contract. Others receive a small stipend.</p>";
  const want = wageDemand(p);
  const now = p.contract ? `<p><b>${money(p.contract.wage)}</b> a week · ${p.contract.years} season(s) left</p>` : `<p class="warn">No contract. He can attract offers and may leave for free.</p>`;
  const offers = [1,2,3].map(y => `<button class="secondary" onclick="offerContract(${p.id},${y},1)">${y} yr</button>`).join("");
  return `${now}<p class="muted">Asking about ${money(want)} a week</p><div class="actions">Offer asking wage: ${offers}</div>
    <div class="actions"><button onclick="offerContract(${p.id},3,1.3)">3 yr at ${money(want*1.3)} (certain)</button><button class="secondary" onclick="offerContract(${p.id},2,.8)">2 yr at ${money(want*.8)} (risky)</button></div>`;
}
function playerProfile(id) {
  const p = get(id), own = S.squad.includes(id);
  const groups = Object.entries(p.attrs).sort((a,b) => b[1]-a[1]).filter(([k]) => p.pos === "GK" || !GK_ATTRS.includes(k));
  let body = "";
  if (ui.ptab === "overview") body = card("Recent form", formDots(p)) + card("Development", developmentCard(p) + sparkline(p.dev)) + card("Attributes", radar(p)) + card("Positions", positionMap(p)) + card("Special skills", skillStars(p))
    + card("Strengths and weaknesses", `<p class="good">▲ ${groups.slice(0,4).map(([k,v]) => `${k} ${v}`).join(" · ")}</p><p class="bad">▼ ${groups.slice(-3).map(([k,v]) => `${k} ${v}`).join(" · ")}</p>`)
    + card("Profile", info("Date of birth", p.dob || "born " + p.birth) + info("Nationality",esc(natOf(p))) + info("Foot",p.foot) + info("Height / weight",`${p.height} cm / ${p.weight} kg`) + info("Tier",tierOf(p.pot)) + info("Value",money(valueOf(p))) + info("Contract", p.contract ? money(p.contract.wage)+"/wk" : isElite(p) ? "None" : "Stipend") + info("Status",statusText(p)) + info("Fitness",p.cond+"%"))
    + card("All attributes", `<div class="skill-grid">${Object.entries(p.attrs).map(([n,v]) => `<div class="skill-item"><span>${n}</span><b>${v}</b></div>`).join("")}</div>`);
  if (ui.ptab === "stats") {
    const keys = [["Apps","apps"],["Minutes","minutes"],["Goals","goals"],["Assists","assists"],["MVP","mvp"],["Tackles","tackles"],["Duels won","duels"],["Clearances","clearances"],["Saves","saves"],["Clean sheets","cleanSheets"],["Yellow","yellow"],["Red","red"]];
    const cols = [["Season",p.season],["Career",p.career],...["L","C","E"].filter(c => p.comps[c]).map(c => [c === "L" ? "League" : c === "C" ? "Cup" : "Contl.", p.comps[c]])];
    const per90 = k => p.season.minutes ? (p.season[k]*90/p.season.minutes).toFixed(2) : "–";
    body = card("Totals", htmlTable([""].concat(cols.map(c => c[0])), keys.map(([n,k]) => `<tr><td class="muted">${n}</td>${cols.map(c => `<td><b>${c[1][k]||0}</b></td>`).join("")}</tr>`).concat(`<tr><td class="muted">Avg rating</td>${cols.map(c => `<td>${badge(avg(c[1]))}</td>`).join("")}</tr>`)))
      + card("Per 90 minutes (season)", info("Goals",per90("goals")) + info("Assists",per90("assists")) + info("Tackles",per90("tackles")) + info("Duels won",per90("duels")))
      + (p.prior ? card("Previous youth season (database)", info("Apps",p.prior.apps) + info("Goals",p.prior.goals) + info("Assists",p.prior.assists) + info("Minutes",p.prior.mins) + info("Average rating",badge(p.prior.rating)) + (p.pos === "GK" ? info("Clean sheets",p.prior.cs) : "")) : "");
  }
  if (ui.ptab === "history") {
    const recent = p.log.slice(-15);
    body = card("Rating history", recent.length ? `<div class="chart">${recent.map(e => `<div title="vs ${esc(e[3])}"><small>${e[7].toFixed(1)}</small><i style="height:${(e[7]-3.5)*13}px;background:${ratingColor(e[7])}"></i></div>`).join("")}</div>` : "<p class='muted'>No matches yet.</p>")
      + card("Overall rating development", sparkline(p.dev))
      + card("Match log", p.log.slice().reverse().slice(0,12).map(e => `<button class="logrow" ${findMatch(e[0]) ? `onclick="openMatch('${e[0]}')"` : ""}><span><span class="muted">S${e[1]} W${e[2]}</span> vs ${esc(e[3])} <b>${e[4]}–${e[5]}</b><br><span class="muted">${e[6]}' ${"⚽".repeat(e[8])}${"🅰️".repeat(e[9])}${"🟨".repeat(e[10])}${e[11]?"🟥":""}</span></span>${badge(e[7])}</button>`).join("") || "<p class='muted'>Empty</p>")
      + (p.history.length ? card("Seasons", htmlTable(["Season","Club","Apps","G","A","Rating","OVR"], p.history.map(h => `<tr>${h.map(v => `<td>${esc(v)}</td>`).join("")}</tr>`))) : "")
      + (p.honours.length ? card("Honours", p.honours.map(h => `<div class="news">🏆 ${esc(h)}</div>`).join("")) : "");
  }
  if (ui.ptab === "manage") body = own ? card("Training", developPanel(p)) + card("Contract", contractPanel(p)) + card("Squad actions", squadActions(p))
    : card("Transfer", p.status === "Youth" ? `<p>Value ${money(valueOf(p))}</p><div class="actions"><button onclick="openTalks(${id})">Start negotiation</button><button class="secondary" onclick="toggleWatch(${id})">${S.watch.includes(id)?"Remove shortlist":"Shortlist"}</button></div>` : `<p class="muted">Not available (${p.status}).</p>`);
  const number = own ? `<div class="actions">Shirt number <input class="num" type="number" min="1" max="99" value="${p.shirt}" aria-label="Shirt number" onchange="setNumber(${id},this.value)"></div>` : "";
  return `<div class="hero profile"><div class="line"><div class="shirt">${p.shirt || "–"}</div><div style="flex:1"><h1>${esc(p.name)}</h1><div class="muted">${esc(p.club)} · ${esc(natOf(p))}</div></div><div class="ovr">${p.ovr}<small>OVR</small></div></div>
      <div class="actions"><span class="chip">${p.pos}</span><span class="chip">${ageOf(p)} yrs</span><span class="chip">${p.foot} foot</span><span class="chip">${tierOf(p.pot)}</span>${p.ovr >= STAR_OVR ? '<span class="chip star">🌟 In demand</span>' : ""}</div>
      <div class="line muted small-text"><span>Value <b>${money(valueOf(p))}</b></span><span>${p.contract ? money(p.contract.wage)+"/wk" : ""}</span><span>Fitness ${p.cond}% · ${statusText(p)}</span></div>
      <div class="muted small-text">Potential ${p.pot} · ${Math.round(p.ovr/p.pot*100)}% reached</div>${bar(p.ovr/p.pot*100,"#55d98a")}${number}</div>
    <div class="profile-rating"><div>Season goals<strong>${p.season.goals}</strong></div><div>Season assists<strong>${p.season.assists}</strong></div><div>Season rating<strong>${avg(p.season)}</strong></div><div>Career goals<strong>${p.career.goals}</strong></div><div>Career assists<strong>${p.career.assists}</strong></div><div>Career rating<strong>${avg(p.career)}</strong></div></div>
    ${own ? requestsFor(p) : ""}${tabs("ptab",[["overview","Overview"],["stats","Stats"],["history","History"],["manage",own?"Manage":"Transfer"]])}${body}`;
}
function squadActions(p) {
  return `<div class="actions"><button class="secondary" onclick="setListed(${p.id},'loan')">${p.listed === "loan" ? "Remove from loan list" : "Add to loan list"}</button>
    <button class="secondary" onclick="setListed(${p.id},'sale')">${p.listed === "sale" ? "Remove from sale list" : "Add to sale list"}</button>
    <button class="secondary" onclick="promote(${p.id})" ${p.ovr < PROMOTE_OVR || !available(p) ? "disabled" : ""}>Promote (${PROMOTE_OVR}+)</button><button class="danger" onclick="sellNow(${p.id})">Sell now</button></div>`;
}
function offerCard(o) {
  const what = o.type === "loan" ? "wants an 8-week loan, fee" : o.type === "mother" ? "want him in the senior team, fee" : "offers to buy for";
  return `<div class="request">${o.star ? "🌟" : "📩"} <b>${esc(o.club)}</b> ${what} <b>${money(o.amount)}</b><div class="muted small-text">${plink(o.id)} · expires in ${Math.max(0,o.until-S.careerWeek)} week(s)</div><div class="actions"><button onclick="answerOffer(${o.key},true)">Accept</button><button class="secondary" onclick="answerOffer(${o.key},false)">Decline</button>${o.countered ? "" : `<button class="secondary" onclick="counterOffer(${o.key},1.15)">Ask +15%</button><button class="secondary" onclick="counterOffer(${o.key},1.35)">Ask +35%</button>`}</div></div>`;
}
function requestsFor(p) {
  return S.offers.filter(o => o.id === p.id).map(offerCard)
    .concat(tasksFor(p).map(({t,i}) => `<div class="request">📋 <b>${esc(t.text)}</b> · reward ${money(t.reward)}<div class="actions"><button onclick="${t.type === "loan" ? `fulfilLoan(${i},${p.id})` : `promote(${p.id})`}">${t.type === "loan" ? "Loan him" : "Promote him"}</button><button class="secondary" onclick="declineTask(${i})">Decline</button></div></div>`)).join("");
}

/* ===== Line-up, match controls and talks ===== */
function pitchView(entries, tap) {
  return `<div class="pitch2d tall"><div class="half h"></div><div class="circle"></div>${entries.map(([slot,p,pos,x,y],k) => `<button class="pdot" style="left:${clamp(100-y*100,9,91)}%;top:${clamp(94-x*118,7,91)}%" onclick="${tap ? tap(k) : p ? `openPlayer(${p.id})` : ""}"><i style="background:${pos === "GK" ? "#c9822b" : "#1f7aec"}">${p ? p.shirt : "+"}</i><span>${p ? esc(p.name.split(" ").pop()) : "Empty"}</span><span class="tiny">${pos}${p ? " · " + fit(p,pos) : ""}</span></button>`).join("")}</div>`;
}
function tacticsView() {
  if (live) return header("Tactics","A match is running") + card("", "<p>Use Pause or the half-time panel on the Home tab to change your team.</p><button onclick=\"go('dashboard')\">Back to the match</button>");
  const form = S.plan.formation, t = myTeamPick();
  const entries = FORMATIONS[form].map(([pos,x,y],i) => [i,t.xi[i],pos,x,y]);
  const strength = Math.round(mean(entries.filter(e => e[1]).map(e => fit(e[1],e[2]))));
  return header("Tactics",`Team strength ${strength} · tap a player to change him`) +
    card("Formation", `<div class="chips">${Object.keys(FORMATIONS).map(f => `<button class="${form===f?"":"secondary"}" onclick="setFormationPlan('${f}')">${f}</button>`).join("")}</div><div class="chips">Mentality <select onchange="setTactic(this.value)">${Object.keys(TACTICS).map(x => `<option ${S.tactics===x?"selected":""}>${x}</option>`).join("")}</select></div><p class="muted">${TACTICS[S.tactics].text}</p><button class="secondary" onclick="autoPick()">Pick best team</button>`) +
    card("Reserves", team().filter(p => matchReady(p) && !t.xi.concat(t.bench).some(x => x && x.id === p.id)).map(p => `<div class="info-row"><span>${plink(p.id)}<br><span class="muted">${p.pos} · ${p.ovr}</span></span><span>Tap a shirt or a substitute to bring him in</span></div>`).join("") || "<p class='muted'>No reserves.</p>") +
    card("Starting 11", pitchView(entries, i => `chooseSlot('xi',${i})`)) +
    card(`Substitutes (${t.bench.length}/${BENCH_SIZE})`, t.bench.map((p,i) => `<div class="info-row"><span><b class="no">${p.shirt}</b> ${plink(p.id)}<br><span class="muted">${p.pos} · ${p.ovr} · fitness ${p.cond}%</span></span><button class="secondary" onclick="chooseSlot('bench',${i})">Change</button></div>`).join("") + (t.bench.length < BENCH_SIZE && team().filter(matchReady).length > t.xi.filter(Boolean).length + t.bench.length ? `<button class="secondary" onclick="chooseSlot('bench',${t.bench.length})">Add substitute</button>` : ""));
}
function slotSheet() {
  const {type,i} = ui.slot, t = myTeamPick(), pos = type === "xi" ? FORMATIONS[S.plan.formation][i][0] : null;
  const where = p => t.xi.some(x => x && x.id === p.id) ? "Starting" : t.bench.some(x => x.id === p.id) ? "Bench" : "Reserve";
  const list = team().filter(matchReady).sort((a,b) => fit(b,pos || b.pos)-fit(a,pos || a.pos));
  return `<h2>${pos ? "Choose your " + pos : "Choose a substitute"}</h2>` + list.map(p => `<button class="logrow" onclick="putInSlot(${p.id})"><span><b class="no">${p.shirt}</b> <b>${esc(p.name)}</b><br><span class="muted">${p.pos} · ${p.ovr} · fitness ${p.cond}% · ${where(p)}</span></span><b>${fit(p,pos || p.pos)}</b></button>`).join("");
}
function matchControls() {
  const sim = live.sim, side = sim.sides.findIndex(s => s.mine), s = sim.sides[side];
  const on = sim.onPitch(side).slice().sort((a,b) => Number(a.pos === "GK")-Number(b.pos === "GK") || a.energy-b.energy);
  const half = live.paused === "half", st = sim.liveStats();
  return `<div class="card halftime"><h2>${half ? "⏸ Half time" : "⏸ Match paused"}</h2><div class="scoreboard"><span>${esc(sim.home)}</span><b>${sim.goals[0]} – ${sim.goals[1]}</b><span>${esc(sim.away)}</span></div>
    <button onclick="resumeMatch()">▶ ${half ? "Start second half" : "Resume"}</button>
    <h3>Substitution (${s.subs}/${MAX_SUBS} used)</h3>${s.subs < MAX_SUBS && s.bench.length ? `<div class="muted">Off</div><select id="sub-out">${on.map(l => `<option value="${l.p.id}">${l.p.shirt}. ${esc(l.p.name)} · ${l.pos} · ${Math.round(l.energy)}% · ${sim.rating(l,side).toFixed(1)}</option>`).join("")}</select><div class="muted">On</div><select id="sub-in">${s.bench.map(p => `<option value="${p.id}">${p.shirt}. ${esc(p.name)} · ${p.pos} · ${p.ovr}</option>`).join("")}</select><div class="actions"><button onclick="makeSub()">Make substitution</button></div>` : "<p class='muted'>No substitutions left.</p>"}
    <h3>Formation</h3><div class="chips">${Object.keys(FORMATIONS).map(f => `<button class="${s.form===f?"":"secondary"}" onclick="liveFormation('${f}')">${f}</button>`).join("")}</div>
    <h3>Mentality</h3><div class="chips">${Object.keys(TACTICS).map(x => `<button class="${S.tactics===x?"":"secondary"}" onclick="setTactic('${x}')">${x}</button>`).join("")}</div>
    ${half ? "<h3>First half</h3>" + statBars(st,[sim.home,sim.away]) : ""}</div>`;
}
function liveView() {
  return `<div id="stage"></div><div class="chips">${[1,2,4].map(x => `<button class="${live.speed===x?"":"secondary"}" onclick="setSpeed(${x})">${x}×</button>`).join("")}${live.paused ? "" : `<button class="secondary" onclick="pauseMatch()">⏸ Subs / tactics</button>`}<button class="danger" onclick="finishWeek()">Skip to result</button></div>
    ${live.paused ? matchControls() : ""}<div class="muted center">${compName(live.sim.f)} · <b id="score">${live.score[0]} – ${live.score[1]}</b></div><div id="feed">${live.shown.slice().reverse().slice(0,10).map(e => eventLine(live.sim,e)).join("")}</div>`;
}
function talksSheet() {
  const t = S.talks, p = get(t.id);
  const head = `<h2>${t.stage === "fee" ? "Transfer talks" : "Contract talks"}</h2><p>${plink(p.id)} · ${p.pos} · ${p.ovr}/${p.pot} · ${esc(p.club)}</p><div class="request">${esc(t.msg)}<div class="muted small-text">${t.left} offer(s) left · your budget ${money(S.club.cash)}</div></div>`;
  if (t.stage === "fee") return head + `<div class="actions">${[.8,.9,1].map(x => `<button class="${x === 1 ? "" : "secondary"}" onclick="offerFee(${Math.round(t.ask*x)})">Offer ${money(t.ask*x)}</button>`).join("")}</div><p class="muted small-text">A lower offer can save money, but very low bids end the talks.</p>`;
  const wage = wageDemand(p)*1.1;
  return head + [[3,.85,"Low offer"],[3,1,"Fair offer"],[3,1.25,"Generous (certain)"]].map(([y,f,label]) => `<div class="actions"><button class="secondary" onclick="offerTerms(${y},${f})">${label}: ${money(wage*f)}/wk · ${y} yr</button></div>`).join("");
}
/* ===== Screens ===== */
const fold = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
function searchMarket(el) {
  ui.q = el.value; const at = el.selectionStart; draw();
  const n = document.getElementById("msearch"); if (n) { n.focus(); n.setSelectionRange(at,at); }
}
function marketList() {
  const q = ui.q.trim().toLowerCase();
  return S.players.filter(p => !S.squadSet.has(p.id) && p.status === "Youth" && ageOf(p) <= 19 && (ui.pos === "All" || p.pos === ui.pos) && (ui.country === "All" || natOf(p) === ui.country) && (!ui.club || ui.club === "All" || p.club === ui.club) && (!ui.age || ui.age === "All" || ageOf(p) === +ui.age) && (!q || fold(`${p.name} ${p.club}`).includes(fold(q))));
}
const views = {
  dashboard: ["Home", () => {
    const f = myFixture(S.week), place = leagueTable().findIndex(t => t.club === S.club.name)+1;
    const next = S.fixtures.filter(x => x.week >= S.week && involves(x)).sort((a,b) => a.week-b.week);
    const last = S.history[S.history.length-1];
    const head = header(esc(S.club.name), `${seasonLabel()} · Week ${S.week}/${S.calendar.length} · ${dateOf(S.week)}`);
    if (live) return head + liveView();
    const unsigned = team().filter(p => isElite(p) && !p.contract).length;
    return `${head}<div class="hero center">${f ? `<div class="muted">${compName(f)}</div><div class="scoreboard"><span>${esc(f.home)}</span><b>vs</b><span>${esc(f.away)}</span></div>
        <div class="actions center-row"><button onclick="playWeek(true)">▶ Watch 3D match</button><button class="secondary" onclick="playWeek(false)">Instant result</button><button class="secondary" onclick="openFixture('${f.id}')">Preview</button></div>`
      : `<p>No match for your team this week.</p><button onclick="playWeek(false)">Simulate week</button>`}</div>
      ${S.offers.filter(o => o.star).slice(0,4).map(offerCard).join("")}
      <div class="actions">${requestCount() ? `<button onclick="setUI('team','manage');go('team')">📩 ${requestCount()} request(s)</button>` : ""}${unsigned ? `<button class="secondary" onclick="setUI('team','contracts');go('team')">✍️ ${unsigned} unsigned elite</button>` : ""}</div>
      ${S.callups.map(c => `<div class="request">🌍 <b>${esc(c.team)}</b> requests ${plink(c.id)} for 2 weeks<div class="actions"><button onclick="answerCallup(${c.id},true)">Release</button><button class="secondary" onclick="answerCallup(${c.id},false)">Decline</button></div></div>`).join("")}
      <div class="grid"><div class="card"><div class="muted">League</div><div class="stat">${place}/${S.league.length}</div></div><div class="card"><div class="muted">Points</div><div class="stat">${S.pts}</div></div><div class="card"><div class="muted">W-D-L</div><div class="stat">${S.record.w}-${S.record.d}-${S.record.l}</div></div><div class="card"><div class="muted">Squad fitness</div><div class="stat">${Math.round(mean(team().map(p => p.cond)))}%</div></div></div>
      ${last ? card("Last match", fixtureRow(last)) : ""}${card("Upcoming", next.slice(0,3).map(fixtureRow).join("") + `<button class="secondary" onclick="go('schedule')">Full schedule</button>`)}
      ${card("News", S.news.slice(0,5).map(n => `<div class="news">${esc(n)}</div>`).join(""))}`;
  }],
  schedule: ["Matches", () => {
    const mineOnly = f => !ui.mine || involves(f), who = tabs("mine",[[true,"My team"],[false,"All"]]);
    let body = "";
    if (ui.sched === "upcoming") body = who + (S.fixtures.filter(f => !S.matches[f.id] && mineOnly(f)).sort((a,b) => a.week-b.week).slice(0, ui.mine ? 60 : 30).map(fixtureRow).join("") || "<p class='muted'>Nothing drawn yet.</p>") + "<p class='muted'>Knockout ties appear once the previous round is played.</p>";
    if (ui.sched === "results") {
      const old = S.history.filter(m => m.season < S.club.season).reverse();
      body = who + (S.fixtures.filter(f => S.matches[f.id] && mineOnly(f)).sort((a,b) => b.week-a.week).slice(0,60).map(fixtureRow).join("") || "<p class='muted'>No results yet this season.</p>") + (old.length ? "<h2>Previous seasons</h2>" + old.map(fixtureRow).join("") : "");
    }
    const tableHtml = (rows, cut) => htmlTable(["#","Club","P","Pts","W","D","L","GD","Form"], rows.map((t,i) => `<tr class="${t.club===S.club.name?"mine":""} ${i === cut-1?"cut":""}"><td>${i+1}</td><td>${esc(t.club)}</td><td>${t.p}</td><td><b>${t.pts}</b></td><td>${t.w}</td><td>${t.d}</td><td>${t.l}</td><td>${t.gf-t.ga}</td><td>${t.form.slice(-5).map(r => `<span class="res res-${r.toUpperCase()}">${r.toUpperCase()}</span>`).join("")}</td></tr>`));
    const ties = comp => { const list = S.fixtures.filter(f => f.comp === comp && KO_NAMES[{"Round of 16":16,"Quarter-final":8,"Semi-final":4,"Final":2}[f.stage]]); const stages = [...new Set(list.map(f => f.stage))]; return stages.map(s => `<h3>${s}</h3>${list.filter(f => f.stage === s).map(fixtureRow).join("")}`).join("") || "<p class='muted'>Not drawn yet.</p>"; };
    if (ui.sched === "table") body = card(COMP_NAMES[S.club.country][0], tableHtml(leagueTable(), isEuro() ? EURO_PLACES[S.club.country] : 2) + `<p class="muted">Top ${isEuro() ? EURO_PLACES[S.club.country] : 2} qualify for next season's ${continentalName()}.</p>`);
    if (ui.sched === "cup") body = card(COMP_NAMES[S.club.country][1], ties("C"));
    if (ui.sched === "euro") body = (isEuro() ? card("League phase · top 16 advance", tableHtml(table(S.euro,"E",true),16)) : "") + card(continentalName() + " knockout", ties("E")) + (S.euro.includes(S.club.name) ? "" : "<p class='muted'>Your club has not qualified this season. Finish high enough in your league.</p>");
    return header("Matches","Tap a result for scorers, assists, line-ups and stats") + tabs("sched",[["upcoming","Upcoming"],["results","Results"],["table","League"],["cup","Cup"],["euro",isEuro()?"UEFA YL":"Contl."]]) + body;
  }],
  team: ["My Team", () => {
    const list = team();
    let body = "";
    if (ui.team === "stats") {
      const sorts = {rating:p => p.season.rated ? p.season.ratingSum/p.season.rated : 0, goals:p => p.season.goals, assists:p => p.season.assists, ovr:p => p.ovr, potential:p => p.pot, fitness:p => p.cond, improved:p => p.ovr-(p.startOvr||p.ovr)};
      body = `<div class="chips">Sort by <select onchange="setUI('sort',this.value)">${Object.keys(sorts).map(k => `<option ${ui.sort===k?"selected":""}>${k}</option>`).join("")}</select></div>` +
        list.slice().sort((a,b) => sorts[ui.sort](b)-sorts[ui.sort](a)).map(p => { const up = p.ovr-(p.startOvr||p.ovr); return `<div class="player-card"><div class="line"><span><b class="no">${p.shirt}</b> ${plink(p.id)}</span><b>${p.pos} · ${p.ovr} ${up ? `<span class="${up>0?"good":"bad"}">${up>0?"▲":"▼"}${Math.abs(up)}</span>` : ""}</b></div>
          <div class="mini"><span>Apps<b>${p.season.apps}</b></span><span>Goals<b>${p.season.goals}</b></span><span>Assists<b>${p.season.assists}</b></span><span>Rating<b>${avg(p.season)}</b></span></div>
          <div class="line muted small-text"><span>Fitness ${p.cond}% · ${statusText(p)}</span><span>Potential ${p.pot} (${Math.round(p.ovr/p.pot*100)}%)</span></div>
          <div class="two">${bar(p.cond,condColor(p.cond))}${bar(p.ovr/p.pot*100,"#4ea1ff")}</div></div>`; }).join("");
    }
    if (ui.team === "manage") body = list.slice().sort((a,b) => (requestsFor(b)?1:0)-(requestsFor(a)?1:0) || POSITIONS.indexOf(a.pos)-POSITIONS.indexOf(b.pos) || b.ovr-a.ovr).map(p => { const req = requestsFor(p); return `<div class="player-card ${req?"has-request":""}"><div class="line">${plink(p.id)}<b>${p.pos} · ${p.ovr}</b></div><div class="muted small-text">Age ${ageOf(p)} · value ${money(valueOf(p))} · ${statusText(p)}</div>${req}${squadActions(p)}</div>`; }).join("");
    if (ui.team === "contracts") {
      const elite = list.filter(isElite).sort((a,b) => Number(!!a.contract)-Number(!!b.contract) || b.ovr-a.ovr);
      body = card("Wage bill", info("Contracts",money(wageBill())+" / week") + info("Stipends",money(list.filter(p => !p.contract).length*150)+" / week")) + (elite.map(p => `<div class="player-card ${p.contract?"":"has-request"}"><div class="line">${plink(p.id)}<b>${p.pos} · ${p.ovr} / ${p.pot}</b></div>${contractPanel(p)}</div>`).join("") || "<p class='muted'>No elite players yet (16+, 70+ OVR or 86+ potential).</p>");
    }
    return header("My Team",`${list.length} players · ${list.filter(p => !overage(p)).length} eligible`) + tabs("team",[["stats","Player stats"],["manage","Loan / Sell / Promote"],["contracts","Contracts"]]) + body;
  }],
  training: ["Training", () => {
    const active = team().filter(p => p.program);
    return header("Training",`Coaching slots ${active.length}/${coachSlots()}`) +
      card("Squad intensity", `<div class="chips">${Object.keys(INTENSITY).map(v => `<button class="${S.intensity===v?"":"secondary"}" onclick="setIntensity('${v}')">${v}</button>`).join("")}</div><p class="muted">Harder training develops players faster but lowers recovery and raises injury risk.</p>`) +
      card("Recent improvements", S.devReport.slice(0,6).map(([s,w,id,ovr]) => info(`S${s} W${w} · ${plink(id)}`,`<span class="good">▲ ${ovr} OVR</span>`)).join("") || "<p class='muted'>Players grow from training and match minutes. Improvements show here.</p>") +
      card(`Active programs (${active.length})`, active.map(p => `<div class="info-block">${plink(p.id)}${programStatus(p)}</div>`).join("") || "<p class='muted'>Choose a player below to start skill or position training.</p>") +
      team().filter(p => !overage(p)).sort((a,b) => b.pot-a.pot).map(p => `<div class="player-card"><div class="line">${plink(p.id)}<b>${p.pos} · ${p.ovr}/${p.pot}</b></div>${p.baseOvr < p.pot ? `<div class="muted small-text">Next point ${Math.min(99,Math.round(p.xp))}%</div>${bar(p.xp,"#55d98a")}` : '<div class="muted small-text">At full potential</div>'}<div class="small-text muted">${Object.entries(p.skills).map(([s,l]) => `${s} ${"★".repeat(l)}`).join(" · ")}</div>
        <div class="line"><select aria-label="Focus" onchange="setFocus(${p.id},this.value)">${Object.keys(FOCUS).filter(f => p.pos === "GK" ? f !== "Attacking" : f !== "Goalkeeping").map(f => `<option ${p.focus===f?"selected":""}>${f}</option>`).join("")}</select><button class="secondary" onclick="openPlayer(${p.id});setUI('ptab','manage')">Programs</button></div></div>`).join("");
  }],
  tactics: ["Tactics", tacticsView],
  stats: ["Stats", () => {
    const rows = tournamentRows(), races = awardRaces(), most = Math.max(0,...rows.map(r => r.s.apps));
    const leader = (t,r,v) => `<div class="info-row"><span class="muted">${t}</span><span>${r ? `${plink(r.id)} · ${v(r)}` : "—"}</span></div>`;
    const top = (title,val) => card(title, rows.filter(r => val(r) > 0).sort((a,b) => val(b)-val(a)).slice(0,7).map((r,i) => `<div class="info-row"><span>${i+1}. ${plink(r.id)}<br><span class="muted">${esc(r.club)}</span></span><b>${val(r)}</b></div>`).join("") || "<p class='muted'>No data yet.</p>");
    const key = k => r => r.s[k];
    return header("Tournament Stats","All your competitions, this season") + card("Award race", [0,1,2].map(i => leader(AWARD_NAMES[i],races.ball[i],r => avg(r.s))).join("") + leader("Golden Boot",races.boot[0],r => r.s.goals+" goals") + leader("Golden Glove",races.glove[0],r => r.s.cleanSheets+" clean sheets"))
      + top("Top scorers",key("goals")) + top("Assists",key("assists")) + top("Average rating",r => r.s.apps >= Math.ceil(most/2) ? Number(avg(r.s)) : 0) + top("Match MVPs",key("mvp")) + top("Clean sheets",key("cleanSheets")) + top("Tackles",key("tackles")) + top("Duels won",key("duels")) + top("Clearances",key("clearances")) + top("Yellow cards",key("yellow")) + top("Red cards",key("red"))
      + S.awards.map(a => card(`Season ${a.label}`, `<p class="muted">Champion: ${esc(a.champion)} · Cup: ${esc(a.cup||"—")} · ${continentalName()}: ${esc(a.euro||"—")} · You: ${a.place}</p>${a.winners.map(([n,id,c]) => `<div class="info-row"><span class="muted">${n}</span><span>${plink(id)} · ${esc(c)}</span></div>`).join("")}`)).join("");
  }],
  market: ["Market", () => {
    const list = marketList().sort((a,b) => Number(S.watch.includes(b.id))-Number(S.watch.includes(a.id)) || b.pot-a.pot);
    const opt = (items,cur) => items.map(x => `<option ${x===cur?"selected":""}>${x}</option>`).join("");
    return header("Market & Scouting","Shortlisted first, then by potential") + `<div class="chips"><input id="msearch" aria-label="Search" placeholder="Player or club" value="${esc(ui.q)}" oninput="searchMarket(this)"><select aria-label="Age" onchange="setUI('age',this.value)">${opt(["All","13","14","15","16","17","18","19"],ui.age || "All")}</select><select aria-label="Club" onchange="setUI('club',this.value)">${opt(["All",...CLUBS.map(c => c[0]).sort()],ui.club || "All")}</select><select aria-label="Position" onchange="setUI('pos',this.value)">${opt(["All",...POSITIONS],ui.pos)}</select><select aria-label="Nationality" onchange="setUI('country',this.value)">${opt(["All",...[...new Set([...COUNTRIES,...Object.keys(NAT_NAMES)])].sort()],ui.country)}</select></div>`
      + list.slice(0,40).map(p => `<div class="player-card"><div class="line">${plink(p.id)}<b>${p.pos} · ${p.ovr} <span class="muted">/ ${p.pot}</span></b></div><div class="muted small-text">${esc(natOf(p))} · ${esc(p.club)} · ${esc(natOf(p))} · age ${ageOf(p)} · ${tierOf(p.pot)}</div><div class="actions"><button onclick="openTalks(${p.id})">Negotiate · ${money(valueOf(p))}</button><button class="secondary" onclick="toggleWatch(${p.id})">${S.watch.includes(p.id)?"★ Shortlisted":"☆ Shortlist"}</button></div></div>`).join("")
      + (list.length > 40 ? `<p class="muted">Showing 40 of ${list.length}. Filter to narrow down.</p>` : "");
  }],
  finance: ["Finance", () => {
    const season = S.ledger.filter(l => l[0] === S.club.season), by = {};
    season.forEach(l => by[l[2]] = (by[l[2]]||0) + l[3]);
    const inc = Object.values(by).filter(v => v > 0).reduce((a,b) => a+b,0), out = -Object.values(by).filter(v => v < 0).reduce((a,b) => a+b,0);
    return header("Finance",`Season ${seasonLabel()}`) + card("Currency", `<div class="chips">${Object.entries(CURRENCIES).map(([c,[sym]]) => `<button class="${S.currency===c?"":"secondary"}" onclick="setCurrency('${c}')">${sym} ${c}</button>`).join("")}</div><p class="muted">Fixed in-game exchange rates, not live market rates.</p>`)
      + card("Summary", info("Balance",money(S.club.cash)) + info("Income this season",`<span class="good">${money(inc)}</span>`) + info("Spending this season",`<span class="bad">${money(out)}</span>`) + info("Weekly wage bill",money(wageBill())))
      + card("By category", Object.entries(by).sort((a,b) => b[1]-a[1]).map(([k,v]) => info(k,`<span class="${v>0?"good":"bad"}">${money(v)}</span>`)).join("") || "<p class='muted'>No transactions yet.</p>")
      + card("Recent transactions", S.ledger.slice(-20).reverse().map(l => info(`S${l[0]} W${l[1]} · ${l[2]}`,`<span class="${l[3]>0?"good":"bad"}">${money(l[3])}</span>`)).join("") || "<p class='muted'>None.</p>");
  }],
  club: ["Club", () => {
    return header("Club",esc(S.club.country)) + card("Academy", info("Level",S.club.academy + " / 8") + info("Mother club",esc(S.club.mother)) + `<div class="actions"><button onclick="upgradeAcademy()" ${S.club.academy >= 8?"disabled":""}>Upgrade (${money(S.club.academy*4000000)})</button></div>`)
      + card("Mother club trust", `<div class="line"><b>${S.trust}/100</b><span class="muted">Season budget ≈ ${money(S.trust*40000)}</span></div>${bar(S.trust, S.trust >= 60 ? "#55d98a" : "#ffc85a")}<p class="muted small-text">Trust also raises the fee they pay for your stars.</p>`)
      + card("Season objectives", S.objectives.map(o => { const r = objectiveProgress(o); return `<div class="info-row"><span>${esc(o.text)}<br><span class="muted">Reward ${money(o.reward)}</span></span><b class="${r.done?"good":"warn"}">${r.done?"✓ ":""}${r.label}</b></div>`; }).join(""))
      + card("Mother club requests", S.tasks.map((t,i) => `<div class="news"><span style="flex:1">${esc(t.text)}<br><span class="muted">${money(t.reward)} · ${Math.max(0,t.due-S.careerWeek)} week(s) left${t.type === "play" ? ` · ${Math.max(0,t.goal-get(t.id).season.apps)} match(es) to go` : ""}</span></span><button class="secondary" onclick="declineTask(${i})">Decline</button></div>`).join("") || "<p class='muted'>No active requests.</p>")
      + card("Out on loan / promoted", S.players.filter(p => (p.status === "On Loan" && S.loans.some(l => l.id === p.id)) || (p.status === "Senior" && p.club === S.club.mother)).slice(-25).map(p => info(plink(p.id),p.status)).join("") || "<p class='muted'>Nobody yet.</p>")
      + card("Achievements", ACHIEVEMENTS.map(([id,name,desc]) => `<div class="info-row"><div><b>${name}</b><div class="muted">${desc}</div></div><span class="${S.achievements[id]?"good":"muted"}">${S.achievements[id]?"✓ Done":"Open"}</span></div>`).join(""))
      + card("News", S.news.slice(0,30).map(n => `<div class="news">${esc(n)}</div>`).join("")) + `<button class="danger" onclick="resetGame()">New career</button>`;
  }]
};

/* ===== Setup and rendering ===== */
function closeSlot() { ui.slot = null; draw(); }
function pickCountry(c) { setup.country = c; draw(); }
function searchSetup(q) { setup.q = q; draw(); }
function setupScreen() {
  const q = setup.q.trim().toLowerCase();
  const list = q ? CLUBS.filter(c => c[0].toLowerCase().includes(q)).map(c => c[0]).slice(0,30) : setup.country ? clubsOf(setup.country) : [];
  return `<div class="setup"><h1>Youth Football Manager</h1><p class="muted">${DB.length} players · ${CLUBS.length} academies · ${COUNTRIES.length} countries</p>
    <input aria-label="Search club" placeholder="Search any academy" value="${esc(setup.q)}" onchange="searchSetup(this.value)">
    ${!setup.country && !q ? card("Choose a country", `<div class="choice-grid">${COUNTRIES.map(c => `<button class="secondary" onclick="pickCountry('${c}')">${c}<br><span class="muted">${clubsOf(c).length} academies</span></button>`).join("")}</div>`)
      : `<div class="actions"><button class="secondary" onclick="setup={country:null,q:''};draw()">← All countries</button></div>` + (list.map(n => `<div class="player-card"><div class="line"><b>${esc(n)}</b><button onclick="startGame(CLUBS[${clubInfo[n].i}][0])">Take over</button></div><div class="muted small-text">${esc(clubInfo[n].country)} · ${clubInfo[n].count} database players${clubInfo[n].elite ? " · elite academy" : ""}</div></div>`).join("") || "<p class='muted'>No academy matches.</p>")}</div>`;
}
function draw() {
  const app = document.getElementById("app");
  if (!S) { app.innerHTML = setupScreen(); return; }
  if (ui.talks && !S.talks) ui.talks = false;
  if (!live) save();
  const view = views[S.tab] || views.dashboard;
  const sheet = (inner,close) => `<div class="modal" onclick="if(event.target===this)${close}()"><div class="modalbox"><div class="closebar"><button class="secondary" onclick="${close}()">Close ✕</button></div>${inner}</div></div>`;
  const m = ui.match && findMatch(ui.match), f = ui.fixture && S.fixtures.find(x => x.id === ui.fixture);
  const keep = document.querySelector ? [...document.querySelectorAll(".modalbox")].map(e => e.scrollTop) : [];
  app.innerHTML = `<header><div class="brand">YFM <span>Global</span></div><nav>${Object.entries(views).map(([k,[label]]) => `<button class="${S.tab===k?"active":""}" onclick="go('${k}')">${label}${k === "team" && requestCount() ? ` (${requestCount()})` : ""}</button>`).join("")}</nav></header>
    <main>${view[1]()}<div class="actions"><button class="secondary" onclick="exportSave()">Export save</button><label>Import save <input type="file" accept=".json" onchange="importSave(this.files[0])"></label></div></main>${m ? sheet(matchSheet(m),"closeSheet") : f ? sheet(fixtureSheet(f),"closeSheet") : ""}${ui.slot ? sheet(slotSheet(),"closeSlot") : ""}${ui.talks && S.talks ? sheet(talksSheet(),"endTalks") : ""}${S.profileId !== null ? sheet(playerProfile(S.profileId),"closePlayer") : ""}${ui.confirm ? `<div class="modal top-most"><div class="modalbox confirm"><p>${esc(ui.confirm.text)}</p><div class="actions center-row"><button onclick="answerConfirm(true)">Yes</button><button class="secondary" onclick="answerConfirm(false)">No</button></div></div></div>` : ""}${toastText ? `<div class="toast">${esc(toastText)}</div>` : ""}`;
  if (keep.length) document.querySelectorAll(".modalbox").forEach((e,i) => e.scrollTop = keep[i] || 0);
  if (live && live.canvas) { const stage = document.getElementById("stage"); if (stage) stage.appendChild(live.canvas); }
}
function exportSave() {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify({v:1, game:JSON.parse(serialise())})], {type:"application/json"}));
  a.download = "yfm-save.json"; a.click();
}
function importSave(file) {
  if (!file || live) return;
  file.text().then(text => {
    const d = JSON.parse(text);
    if (d.v !== 1 || !d.game || !Array.isArray(d.game.players) || !Array.isArray(d.game.squad) || !d.game.club) throw 0;
    const next = hydrate(d.game);
    ask("Replace your current career with this save?", () => { S = next; indexRoster(); });
  }).catch(() => toast("That is not a valid save file."));
}
function boot() {
  try { const raw = localStorage.getItem(KEY); if (raw) { S = hydrate(JSON.parse(raw)); indexRoster(); } } catch(e) { S = null; }
  draw();
}

