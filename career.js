/* Transfer windows, scouts and trials, club upgrades, manager ranks, commentary */
const monthNow = () => new Date(Date.UTC(S.seasonYear, 7, 8 + (S.week-1)*7)).getUTCMonth();
const windowOpen = () => [0,1,5,6].includes(monthNow());
const windowText = () => windowOpen() ? "Transfer window open" : "Window closed (January–February, June–July)";
const gate = fn => (...a) => windowOpen() ? fn(...a) : toast(windowText());
sellNow = gate(sellNow);
const openAnswer = answerOffer;
answerOffer = (key, ok) => ok && !windowOpen() && S.offers.find(o => o.key === key)?.type !== "mother" ? toast(windowText()) : openAnswer(key, ok);
/* Seasons run to the end of July so the summer window exists */
const baseSetup = setupSeason;
setupSeason = () => { baseSetup(); while (S.calendar.length < 51) S.calendar.push(["O",0]); };
const gatedMarket = views.market[1];
views.market[1] = () => card("", `<b>${windowText()}</b> · ${dateOf(S.week)}`) + gatedMarket();
const listed = marketList;
marketList = () => listed().filter(p => p.club !== "On Trial");

/* Scouts: more stars, narrower and more accurate reports */
const SCOUTS = {"3":[1e6,8], "3.5":[2e6,6], "4":[3.5e6,4], "4.5":[6e6,2], "5":[1e7,0]};
const MAX_SCOUTS = 5;
function hireScout(stars) {
  const list = S.scouts = S.scouts || [], cost = SCOUTS[stars][0];
  if (list.length >= MAX_SCOUTS) return toast("You can have up to 5 scouts.");
  if (S.club.cash < cost) return toast("Not enough money.");
  txn(-cost,"Scout hired"); list.push({stars, ready:0}); draw();
}
const estimate = (v, spread, id) => spread ? `${v - (id % (spread+1))}–${v + spread - (id % (spread+1))}` : `${v}`;
function sendScout(i) {
  const s = S.scouts[i], pos = ui.sPos || "ST", style = ui.sStyle || "Any", country = ui.sCountry || S.club.country;
  if (live || s.ready > S.careerWeek) return;
  const stars = +s.stars;
  const found = S.players.filter(p => p.status === "Youth" && !S.squad.includes(p.id) && p.club !== "On Trial" && p.pos === pos && ageOf(p) <= 18 && natOf(p) === country && (style === "Any" || styleOf(p) === style))
    .sort((a,b) => b.pot-a.pot).slice(0, Math.ceil(stars)).map(p => p.id);
  const home = pick(clubsOf(country).length ? clubsOf(country) : clubsOf(S.club.country));
  const t = academyPlayer(home, pos);
  const cat = Object.keys(STYLE_NAMES).find(c => STYLE_NAMES[c] === style);
  if (cat) t.skills = {[pick(SKILL_CATS[cat])]:1};
  t.pot = Math.min(91, Math.round(66 + stars*3 + rnd(9))); t.club = "On Trial"; t.trialUntil = S.careerWeek+4;
  indexRoster();
  s.ready = S.careerWeek+4; s.report = {found, trial:t.id, when:dateOf(S.week)}; draw();
}
function signTrial(id) {
  const p = get(id);
  if (live || p.club !== "On Trial" || p.trialUntil < S.careerWeek) return toast("This trial has ended.");
  if (S.squad.length >= 34) return toast("The squad is full (34).");
  p.club = S.club.name; S.squad.push(p.id); p.startOvr = p.ovr; p.numbered = false; S.trialSigned = true;
  indexRoster(); assignNumbers(); news("Transfers", `${p.name} signs for free after a trial.`); draw();
}
const options = (list, now) => list.map(x => `<option ${x === now ? "selected" : ""}>${x}</option>`).join("");
const report = (p, s) => { const spread = SCOUTS[s.stars][1];
  return `<div class="player-card"><div class="line"><b>${esc(p.name)}</b><span>${p.pos} · ${ageOf(p)} yrs</span></div><div class="muted small-text">${esc(natOf(p))} · ${p.foot} foot · ${p.height} cm · ${styleOf(p)} · ${esc(p.club)}<br>Rating ${estimate(p.ovr,spread,p.id)} · Potential ${estimate(p.pot,spread,p.id)}<br>${Object.entries(p.attrs).filter(([k]) => p.pos === "GK" || !GK_ATTRS.includes(k)).sort((a,b) => b[1]-a[1]).slice(0,4).map(([k,v]) => `${k} ${estimate(v,spread,p.id)}`).join(" · ")}</div>`; };
views.scouting = ["Scouting", () => {
  const scouts = S.scouts || [];
  return header("Scouting", `${scouts.length}/${MAX_SCOUTS} scouts · one trip per scout every 4 weeks`) +
    card("Brief", `<div class="chips"><select aria-label="Position" onchange="setUI('sPos',this.value)">${options(POSITIONS, ui.sPos || "ST")}</select><select aria-label="Playing style" onchange="setUI('sStyle',this.value)">${options(["Any",...Object.values(STYLE_NAMES)], ui.sStyle || "Any")}</select><select aria-label="Country" onchange="setUI('sCountry',this.value)">${options(COUNTRIES, ui.sCountry || S.club.country)}</select></div>`) +
    scouts.map((s,i) => { const r = s.report, t = r && get(r.trial);
      return card(`${s.stars}★ scout`, `<button ${s.ready > S.careerWeek ? "disabled" : ""} onclick="sendScout(${i})">${s.ready > S.careerWeek ? `Back in ${s.ready-S.careerWeek} week(s)` : "Send"}</button>` +
        (r ? `<h3>Trialist</h3>${report(t,s)}${t.club === "On Trial" && t.trialUntil >= S.careerWeek ? `<button onclick="signTrial(${t.id})">Sign for free</button>` : "<span class='muted'>Trial closed</span>"}</div><h3>Potential players at other clubs</h3>${r.found.map(get).map(p => report(p,s) + (S.squad.includes(p.id) ? "" : `<button class="secondary" onclick="openPlayer(${p.id})">Profile</button>`) + "</div>").join("") || "<p class='muted'>Nobody matched this brief.</p>"}` : "")); }).join("") +
    card("Scout market", Object.entries(SCOUTS).sort((a,b) => a[0]-b[0]).map(([n,[cost,spread]]) => `<div class="info-row"><span><b>${n}★</b> <span class="muted">${spread ? `ratings within ${spread} points` : "exact judgment"}</span></span><button ${scouts.length >= MAX_SCOUTS || S.club.cash < cost ? "disabled" : ""} onclick="hireScout('${n}')">${money(cost)}</button></div>`).join(""));
}];

/* Club upgrades */
const FACILITIES = {ground:["Training ground","5% faster development per level"], medical:["Medical centre","Better weekly fitness recovery"], stadium:["Stadium","More weekly income"]};
const levelOf = k => (S.facilities || {})[k] || 0;
function upgradeClub(k) {
  const level = levelOf(k), cost = (level+1)*3e6;
  if (level >= 5 || S.club.cash < cost) return toast("Cannot upgrade yet.");
  txn(-cost, FACILITIES[k][0]); (S.facilities = S.facilities || {})[k] = level+1;
  news("Season", `${FACILITIES[k][0]} upgraded to level ${level+1}.`); draw();
}
const facXp = gainXp;
gainXp = (p, xp) => facXp(p, S.squad.includes(p.id) ? xp*(1 + levelOf("ground")*.05) : xp);
const facWages = payWages;
payWages = () => { facWages(); if (levelOf("stadium")) txn(levelOf("stadium")*150000,"Stadium income"); team().forEach(p => p.cond = Math.min(100, p.cond + levelOf("medical")*2)); };

/* Season and career achievements, manager ranks */
const RANKS = [[0,"Youth Manager"],[5,"Youth Advanced Manager"],[12,"Youth Manager Sensation"],[22,"Youth Manager World-Class"],[35,"Blessing for Youth"]];
const points = () => (S.trophies || []).reduce((t,s) => t + s.list.length, 0);
const seasonGoals = () => {
  const r = S.record, base = (S.base || {}).ovr || {};
  return [["10 wins", r.w >= 10], ["20 wins", r.w >= 20], ["Fewer than 5 defeats", r.w+r.d >= 15 && r.l < 5], ["Cup winners", S.champions.C === S.club.name], ["Continental champions", S.champions.E === S.club.name],
    ["Player developer (+6 rating)", team().some(p => base[p.id] && p.ovr - base[p.id] >= 6)], ["Trial gem signed", S.trialSigned]];
};
const trophyEnd = endSeason;
endSeason = () => {
  const list = seasonGoals().filter(g => g[1]).map(g => g[0]), season = S.club.season;
  trophyEnd();
  if (S.awards[0].place === 1) list.push("League champions");
  if (S.awards[0].place <= 3) list.push("Top three finish");
  (S.trophies = S.trophies || []).push({season, list}); S.trialSigned = false;
};
views.honours = ["Honours", () => {
  const pts = points(), rank = RANKS.filter(r => pts >= r[0]).pop(), next = RANKS.find(r => r[0] > pts), all = {};
  (S.trophies || []).forEach(s => s.list.forEach(n => all[n] = (all[n] || 0) + 1));
  return header("Honours", `${rank[1]} · ${pts} achievement points${next ? ` · ${next[0]-pts} to ${next[1]}` : ""}`) +
    card("This season", seasonGoals().map(([n,done]) => `<div class="news">${done ? "🏆" : "○"} ${n}</div>`).join("")) +
    card("Career totals", Object.entries(all).map(([n,c]) => `<div class="info-row"><span>${n}</span><b>×${c}</b></div>`).join("") || "<p class='muted'>Finish a season to earn your first.</p>") +
    card("Season by season", (S.trophies || []).slice().reverse().map(s => `<div class="news"><b>Season ${s.season}</b><br>${s.list.join(", ") || "None"}</div>`).join("")) +
    card("Club upgrades", Object.entries(FACILITIES).map(([k,[n,d]]) => `<div class="info-row"><span>${n} (level ${levelOf(k)}/5)<br><span class="muted">${d}</span></span><button ${levelOf(k) >= 5 || S.club.cash < (levelOf(k)+1)*3e6 ? "disabled" : ""} onclick="upgradeClub('${k}')">${levelOf(k) >= 5 ? "Max" : money((levelOf(k)+1)*3e6)}</button></div>`).join(""));
}];

/* Commentary */
const LINES = {goal:["What a finish from {p}!","{p} buries it. Pure class!","The keeper had no chance against {p}!","{p} stays ice cold. Brilliant!"],
  save:["Unbelievable stop by {p}!","{p} is a wall today!","Superb reflexes from {p}!"], miss:["{p} will want that one back.","Just wide from {p}!"],
  post:["Off the woodwork! {p} is inches away!"], yellow:["{p} goes into the book."], red:["{p} is off! That changes everything."], sub:["Fresh legs: {p} comes on."]};
const baseLine = eventLine;
eventLine = (m,e) => {
  const p = get(e.pid), set = LINES[e.type];
  if (!set) return baseLine(m,e);
  let text = set[(e.min + e.pid) % set.length].replace("{p}", esc(p.name));
  if (e.type === "goal") {
    const before = m.events.slice(0, m.events.indexOf(e)).filter(x => x.type === "goal");
    const own = before.filter(x => x.side === e.side).length+1, other = before.length+1-own;
    const hat = before.filter(x => x.pid === e.pid).length+1;
    text += hat >= 3 ? " A HAT-TRICK!" : own === other ? " The equaliser!" : e.min >= 80 && own === other+1 ? " A late winner in the making!" : "";
    const skill = advOf(p)[0]; if (skill && skill[1] >= 3) text += ` That is his ${skill[0]} at work!`;
    if (e.aid !== null) text += ` Lovely pass from ${esc(get(e.aid).name)}.`;
  }
  return baseLine(m,e) + `<div class="muted small-text">${e.min}' ${text}</div>`;
};

/* Keep the tab strip where the player left it after each redraw */
const plainDraw = draw;
draw = () => {
  const x = document.querySelector("nav")?.scrollLeft || 0;
  plainDraw();
  const nav = document.querySelector("nav");
  if (nav) nav.scrollLeft = x;
};

/* Deals agreed outside a window: fee paid now, player arrives when the next window opens */
const signNow = completeSigning;
const pendingOf = id => (S.pending || []).find(x => x.id === id);
completeSigning = (wage, years) => {
  if (windowOpen()) return signNow(wage, years);
  const t = S.talks, p = get(t.id);
  if (S.squad.length + (S.pending || []).length >= 34) return toast("The squad is full (34).");
  if (t.fee > S.club.cash) return toast("You cannot afford the fee.");
  txn(-t.fee,"Signings"); (S.pending = S.pending || []).push({id:p.id, wage, years, fee:t.fee});
  S.talks = null; ui.talks = false;
  news("Transfers", `${p.name} agrees to join ${S.club.name} when the window opens.`);
  toast(`Deal agreed. ${p.name} joins when the window opens.`); draw();
};
const talk = openTalks;
openTalks = id => pendingOf(id) ? toast("Already signed. He joins when the window opens.") : talk(id);
function arrivals() {
  if (!windowOpen() || !(S.pending || []).length) return;
  const due = S.pending, talks = S.talks; S.pending = [];
  due.forEach(d => {
    const p = get(d.id);
    if (p.status === "Youth" && ageOf(p) <= 19 && S.squad.length < 34) { S.talks = {id:d.id, fee:0}; signNow(d.wage, d.years); }
    else { txn(d.fee,"Refunds"); log(`The move for ${p.name} fell through. Fee refunded.`); }
  });
  S.talks = talks;
}
const weekEnd = finishWeek;
finishWeek = () => { arrivals(); weekEnd(); arrivals(); draw(); };
const free = marketList;
marketList = () => free().filter(p => !pendingOf(p.id));
const rivals = rivalTransfer;
rivalTransfer = () => { const held = (S.pending || []).map(x => [get(x.id), get(x.id).club]); rivals(); held.forEach(([p,club]) => p.club = club); indexRoster(); };
const windowMarket = views.market[1];
views.market[1] = () => ((S.pending || []).length ? card("Arriving next window", S.pending.map(x => `<div class="info-row"><span>${plink(x.id)}</span><span class="muted">${money(x.fee)} paid</span></div>`).join("")) : "") + windowMarket();

/* Month calendar */
const weekDate = w => new Date(Date.UTC(S.seasonYear, 7, 8 + (w-1)*7));
function calendarView() {
  const now = weekDate(S.week), current = (now.getUTCMonth()+5) % 12;
  const m = ui.calM ?? current, first = new Date(Date.UTC(S.seasonYear, 7+m, 1)), month = first.getUTCMonth(), year = first.getUTCFullYear();
  const days = new Date(Date.UTC(year, month+1, 0)).getUTCDate(), lead = (first.getUTCDay()+6) % 7;
  const events = {};
  S.calendar.forEach((_,i) => {
    const d = weekDate(i+1);
    if (d.getUTCMonth() !== month || d.getUTCFullYear() !== year) return;
    const f = myFixture(i+1);
    events[d.getUTCDate()] = {week:i+1, f, label:f ? esc(f.home === S.club.name ? f.away : f.home) : "Training"};
  });
  const cells = Array.from({length:lead}, () => "<div></div>").concat(Array.from({length:days}, (_,i) => {
    const e = events[i+1];
    return `<div class="day${[0,1,5,6].includes(month) ? " open" : ""}${e && e.week === S.week ? " today" : ""}"${e && e.f ? ` onclick="openFixture('${e.f.id}')"` : ""}><b>${i+1}</b>${e ? `<small>${e.f ? "⚽ " : ""}${e.label}</small>` : ""}</div>`;
  }));
  return card(first.toLocaleDateString("en-GB",{month:"long",year:"numeric",timeZone:"UTC"}),
    `<div class="actions"><button class="secondary" ${m <= 0 ? "disabled" : ""} onclick="setUI('calM',${m-1})">‹ Previous</button><button class="secondary" onclick="setUI('calM',${current})">Today</button><button class="secondary" ${m >= 11 ? "disabled" : ""} onclick="setUI('calM',${m+1})">Next ›</button></div>
    <div class="cal">${["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(d => `<span class="muted">${d}</span>`).join("")}${cells.join("")}</div><p class="muted">Green days: transfer window. Yellow border: this week. Tap a match for its preview.</p>`);
}
const fixtureList = views.schedule[1];
views.schedule[1] = () => calendarView() + fixtureList();
