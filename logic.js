/* ===== State and helpers ===== */
const KEY = "yfm-global-v2";
let S = null, live = null, toastText = "", toastTimer = null, setup = {country:null, q:""};
let ui = {sched:"upcoming", mine:true, match:null, tab:"summary", fixture:null, team:"stats", sort:"rating", q:"", pos:"All", country:"All", train:"programs", ptab:"overview"};
const esc = t => String(t).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
const rnd = n => Math.floor(Math.random()*(n+1));
const pick = a => a[Math.floor(Math.random()*a.length)];
const clamp = (v,a,b) => Math.max(a, Math.min(b, v));
const mean = a => a.length ? a.reduce((x,y) => x+y, 0)/a.length : 0;
function money(eur) {
  const [sym,rate] = CURRENCIES[S ? S.currency : "EUR"], v = eur*rate, a = Math.abs(v), s = v < 0 ? "-" : "";
  return s + sym + (a >= 1e9 ? (a/1e9).toFixed(2)+"B" : a >= 1e6 ? (a/1e6).toFixed(a < 1e7 ? 2 : 1)+"M" : a >= 1e3 ? (a/1e3).toFixed(a < 1e4 ? 1 : 0)+"K" : Math.round(a));
}
function txn(amount, what) {
  S.club.cash += amount;
  const last = S.ledger[S.ledger.length-1];
  if (last && last[0] === S.club.season && last[1] === S.week && last[2] === what) last[3] += amount;
  else S.ledger.push([S.club.season, S.week, what, amount]);
  if (S.ledger.length > 160) S.ledger.shift();
}
const log = t => { S.news.unshift(t); if (S.news.length > 60) S.news.pop(); };
const toast = t => { toastText = t; clearTimeout(toastTimer); toastTimer = setTimeout(() => { toastText = ""; draw(); }, 3200); draw(); };

/* ===== Clubs ===== */
const clubInfo = {};
CLUBS.forEach(([name,country], i) => {
  const rows = DB.filter(d => d[0] === i);
  const elite = ELITE_ACADEMIES.test(name);
  clubInfo[name] = {name, country, i, elite, power: (elite ? 8 : 0) + (rows.length ? mean(rows.map(d => d[14] || 7 + (d[16]-60)/25))*6 : 40) + Math.min(rows.length,8)*.2, count:rows.length};
});
const clubsOf = country => CLUBS.filter(c => c[1] === country).map(c => c[0]).sort((a,b) => clubInfo[b].power - clubInfo[a].power);
const COUNTRIES = [...new Set(CLUBS.map(c => c[1]))].sort();
const motherOf = n => /Youth$/.test(n) ? n.replace(/ Youth$/,"") + " first team" : n === "La Masia" ? "FC Barcelona" : n === "INF Clairefontaine" ? "France national setup" : n.replace(/ (Youth Academy|Academy)$/,"") + (/(Academy)$/.test(n) ? "" : " first team");

/* ===== Players ===== */
function seeded(seed) { let x = (seed*9301 + 49297) % 233280; return () => (x = (x*9301 + 49297) % 233280) / 233280; }
function makeAttrs(id, ovr, pos) {
  const r = seeded(id+7), w = WEIGHTS[pos], a = {};
  OUTFIELD_ATTRS.concat(pos === "GK" ? GK_ATTRS : []).forEach(k => a[k] = Math.round(clamp(ovr + (w[k] ? 4 : -6) + r()*14 - 7, 15, 99)));
  return a;
}
const tierOf = pot => pot >= 92 ? "GOAT" : pot >= 87 ? "World-Class" : pot >= 82 ? "National" : pot >= 76 ? "Professional" : pot >= 68 ? "Advanced" : "Basic";
const valueOf = p => Math.round(Math.pow(Math.max(30,p.ovr)/50, 6)*600 + Math.max(0,p.pot-p.ovr)*40) * 1000;
const wageDemand = p => Math.max(500, Math.round((Math.pow(Math.max(0,p.ovr-55),2)*25 + Math.max(0,p.pot-75)*200)/100)*100);
const isElite = p => S.seasonYear - p.birth >= 16 && (p.ovr >= 70 || p.pot >= 86);
function basePlayer(o) {
  return Object.assign({ovr:o.baseOvr, injury:0, suspended:0, cond:100, xp:0, status:"Youth", season:blankStats(), career:blankStats(), comps:{}, ratings:[], log:[], history:[], dev:[], honours:[], learned:[], focus:"Balanced", program:null, contract:null, listed:null, secondary:[], skills:{}}, o);
}
const GOAT_IDS = new Set(DB.map((d,i) => [d[17]||0,i]).sort((a,b) => b[0]-a[0]).slice(0,3).map(x => x[1]));
const NAT_NAMES = {Japan:"Yuto Kenji Haruto Sota Takumi Kaito Ren",Senegal:"Mamadou Cheikh Moussa Ibrahima Malick",Ghana:"Kofi"};
/* Game nationality: from a distinctive first name, otherwise the country of the player's first club */
function natOf(p) {
  const first = p.name.split(" ")[0];
  return Object.keys(NAT_NAMES).find(n => NAT_NAMES[n].split(" ").includes(first)) || (clubInfo[p.originClub] || {}).country || p.country;
}
function dbPlayer(i) {
  const [c,name,dob,pos,sec,foot,skills,height,weight,shirt,apps,goals,assists,mins,rating,cs,ca,pa] = DB[i];
  const [club,country] = CLUBS[c], r = seeded(i+1), age = 2026 - Number(dob.slice(0,4));
  let ovr = ca || Math.round(clamp(31 + Math.min(age,20)*1.7 + (rating-7)*8 + Math.min(goals+assists,18)*.2 + (clubInfo[club].elite ? 4 : 0) + r()*8 - 4, 38, 79));
  if (age <= 14) ovr = Math.min(ovr, 69);
  let pot = pa || Math.round(clamp(ovr + Math.max(1,21-age)*2.1 + (rating-7)*5 + r()*13 - 3, ovr+2, 96));
  if (!GOAT_IDS.has(i)) pot = Math.max(ovr, Math.min(pot, 91));
  const p = basePlayer({id:i, db:i, name, birth:Number(dob.slice(0,4)), dob, country, club, originClub:club, pos, primaryPosition:pos, secondary:sec ? [sec] : [], foot, height, weight, shirt, baseOvr:ovr, pot});
  skills.forEach((s,k) => p.skills[s] = k === 0 && (rating >= 7.6 || ca >= 72) ? 2 : 1);
  p.attrs = makeAttrs(i, ovr, pos);
  if (apps) p.prior = {apps,goals,assists,mins,rating,cs};
  return p;
}
function blankStats() { return {apps:0,goals:0,assists:0,yellow:0,red:0,tackles:0,duels:0,clearances:0,saves:0,cleanSheets:0,mvp:0,ratingSum:0,rated:0,minutes:0}; }
const addStats = (t,l) => Object.keys(blankStats()).forEach(k => t[k] = (t[k]||0) + (l[k]||0));
const avg = s => s && s.rated ? (s.ratingSum/s.rated).toFixed(2) : "–";
const get = id => S.players[id];
const team = () => S.squad.map(get);
const ageOf = p => S.seasonYear - p.birth;
const overage = p => ageOf(p) > 19;          // born two or more years before the U19 cut-off
const onDuty = p => S.duty.some(d => d.id === p.id && S.careerWeek <= d.to);
const available = p => !!p && !p.injury && p.status === "Youth" && !onDuty(p);
const knownPositions = p => [...new Set([p.primaryPosition, ...p.learned])];
function positionScore(p,pos) { return Object.entries(WEIGHTS[pos]).reduce((t,[k,w]) => t + (p.attrs[k] ?? p.baseOvr)*w, 0); }
function ratingAt(p,pos) {
  const delta = positionScore(p,pos) - positionScore(p,p.primaryPosition);
  return Math.round(clamp(p.baseOvr + delta*.35 + (p.learned.includes(pos) ? 3 : 0), 1, Math.min(99,p.pot)));
}
const refresh = p => p.ovr = ratingAt(p,p.pos);
const BD_NAMES = {f:["Rakib","Sohel","Tanvir","Mehedi","Shakil","Arif","Fahim","Imran","Nayeem","Sabbir","Rafiq","Jamal","Shuvo","Asif","Mahin","Tarek"],l:["Hossain","Rahman","Islam","Ahmed","Uddin","Karim","Miah","Chowdhury","Sarker","Khan","Alam","Hasan"]};
const NAME_POOL = {};
DB.forEach(d => { const c = CLUBS[d[0]][1], [first, ...last] = d[1].split(" "); const pool = NAME_POOL[c] || (NAME_POOL[c] = {f:[],l:[]}); pool.f.push(first); pool.l.push(last.join(" ")); });
function academyPlayer(club, pos) {
  const id = S.players.length, info = clubInfo[club], pool = NAME_POOL[info.country] || (info.country === "Bangladesh" ? BD_NAMES : NAME_POOL.England);
  const age = 15 + rnd(3), ovr = Math.round(clamp(40 + (age-15)*3 + rnd(12) + (info.elite ? 5 : 0), 38, 70));
  const p = basePlayer({id, gen:true, name:`${pick(pool.f)} ${pick(pool.l)}`, birth:S.seasonYear-age, country:info.country, club, originClub:club, pos, primaryPosition:pos,
    foot:Math.random() < .75 ? "Right" : "Left", height:165+rnd(25), weight:55+rnd(28), shirt:2+rnd(40), baseOvr:ovr, pot:Math.min(88, ovr + 8 + rnd(18))});
  const cat = pos === "GK" ? SKILL_CATS.keep : ["ST","LW","RW"].includes(pos) ? SKILL_CATS.shoot.concat(SKILL_CATS.carry) : ["CM","CAM"].includes(pos) ? SKILL_CATS.create : SKILL_CATS.defend;
  p.skills[pick(cat)] = 1;
  p.attrs = makeAttrs(id, ovr, pos);
  S.players.push(p);
  return p;
}
const clubPlayers = name => name === S.club.name ? team() : (S.roster.get(name) || []).map(get).filter(p => p.club === name && p.status === "Youth" && !S.squadSet.has(p.id));
function indexRoster() {
  S.squadSet = new Set(S.squad);
  S.roster = new Map();
  S.players.forEach(p => { if (!S.roster.has(p.club)) S.roster.set(p.club,[]); S.roster.get(p.club).push(p.id); });
}
const TARGETS = {GK:2,CB:3,LB:2,RB:2,CDM:1,CM:2,CAM:1,LW:1,RW:1,ST:2};
function ensureSquad(club) {
  indexRoster();
  const added = [], have = () => clubPlayers(club).filter(p => !overage(p));
  const add = pos => { const p = academyPlayer(club,pos); added.push(p); if (club === S.club.name) S.squad.push(p.id); indexRoster(); };
  const now = have();
  Object.entries(TARGETS).forEach(([pos,n]) => { for (let i = now.filter(p => p.primaryPosition === pos).length; i < n; i++) add(pos); });
  for (let i = have().length; i < 18; i++) add(pick(["CB","CM","ST","RW","LB"]));
  return added;
}

/* ===== Saving: database facts are rebuilt on load, only changes are stored ===== */
const STATIC = ["name","birth","dob","country","originClub","foot","height","weight","shirt","prior","attrs"];
function serialise() {
  const own = new Set(S.squad);
  const players = S.players.map(p => {
    const mine = own.has(p.id);
    if (p.db !== undefined && !mine && !p.career.apps && p.club === CLUBS[DB[p.db][0]][0] && p.status === "Youth" && !p.history.length) return 0;
    // departed academy players only need enough to show their name in old reports
    if (p.gen && !mine && p.status !== "Youth" && !p.honours.length) return {slim:1,id:p.id,gen:true,name:p.name,birth:p.birth,club:p.club,originClub:p.originClub,status:p.status,country:p.country,pos:p.pos,primaryPosition:p.primaryPosition,baseOvr:p.baseOvr,pot:p.pot,foot:p.foot,height:p.height,weight:p.weight,shirt:p.shirt};
    const o = Object.assign({}, p);
    if (p.db !== undefined) STATIC.forEach(k => { if (k !== "attrs" || !mine) delete o[k]; });
    else if (!mine) delete o.attrs;
    if (!mine) { o.log = p.log.slice(-6); o.dev = []; }
    return o;
  });
  return JSON.stringify(Object.assign({}, S, {players, roster:undefined, squadSet:undefined}));
}
function hydrate(data) {
  data.players = data.players.map((o,i) => {
    if (!o) return dbPlayer(i);
    const p = o.db !== undefined ? Object.assign(dbPlayer(o.db), o) : o.slim ? basePlayer(o) : o;
    if (!p.attrs) p.attrs = makeAttrs(p.id, p.baseOvr, p.primaryPosition);
    return p;
  });
  return data;
}
function save() {
  try { localStorage.setItem(KEY, serialise()); }
  catch(e) {
    S.history = S.history.slice(-25);
    try { localStorage.setItem(KEY, serialise()); } catch(err) { toastText = "Browser storage is full: progress is not being saved."; }
  }
}

/* ===== Season setup ===== */
const isEuro = () => EUROPE.includes(S.club.country);
const continentalName = () => isEuro() ? "UEFA Youth League" : "Intercontinental Youth Cup";
const KO_NAMES = {16:"Round of 16",8:"Quarter-final",4:"Semi-final",2:"Final"};
const winnerOf = m => m.hg > m.ag || (m.pens && m.pens[0] > m.pens[1]) ? m.home : m.away;
function roundRobin(clubs) {
  const list = clubs.slice().sort(() => Math.random()-.5);
  if (list.length % 2) list.push(null);
  const n = list.length, first = [];
  for (let r=0;r<n-1;r++) {
    const rot = [list[0], ...list.slice(1).map((_,i) => list[1 + (i+r) % (n-1)])];
    const games = [];
    for (let i=0;i<n/2;i++) { let h = rot[i], a = rot[n-1-i]; if ((r+i)%2) [h,a] = [a,h]; if (h && a) games.push([h,a]); }
    first.push(games);
  }
  return first.concat(first.map(g => g.map(([h,a]) => [a,h])));
}
function addFixture(comp, round, week, home, away, stage) {
  S.fixtures.push({id:`${S.club.season}-${comp}${S.fixtures.length}`, comp, round, week, home, away, stage});
}
const slotWeek = (comp, round) => S.calendar.findIndex(c => c[0] === comp && c[1] === round) + 1;
function drawKnockout(comp, round, clubs, seeded) {
  const list = seeded ? clubs : clubs.slice().sort(() => Math.random()-.5);
  for (let i=0;i<list.length/2;i++) addFixture(comp, round, slotWeek(comp,round), list[i], list[list.length-1-i], KO_NAMES[list.length]);
}
function quickRank(clubs) { return clubs.map(c => [c, clubInfo[c].power + Math.random()*7]).sort((a,b) => b[1]-a[1]).map(x => x[0]); }
function setupSeason() {
  const me = S.club.name, country = S.club.country;
  S.league = [me, ...clubsOf(country).filter(c => c !== me)].slice(0,14);
  const cupSize = Math.pow(2, Math.floor(Math.log2(Math.min(16, clubsOf(country).length))));
  S.cup = [me, ...clubsOf(country).filter(c => c !== me)].slice(0,cupSize);
  if (isEuro()) {
    if (!S.qualified) S.qualified = EUROPE.flatMap(c => clubsOf(c).slice(0,EURO_PLACES[c]));
    S.euro = S.qualified.slice();
  } else {
    if (!S.qualified) S.qualified = COUNTRIES.filter(c => !EUROPE.includes(c)).flatMap(c => clubsOf(c).slice(0,2));
    S.euro = S.qualified.slice().sort((a,b) => clubInfo[b].power - clubInfo[a].power).slice(0,16);
    if (S.qualified.includes(me) && !S.euro.includes(me)) S.euro[15] = me;
  }
  [...new Set([...S.league, ...S.cup, ...S.euro])].forEach(ensureSquad);
  const rounds = roundRobin(S.league);
  const extras = [];
  const euroSlots = isEuro() ? [["E",1],["E",2],["E",3],["E",4],["E",5],["E",6],["E",7],["E",8],["E",9],["E",10]] : [["E",1],["E",2],["E",3],["E",4]];
  const cupSlots = Array.from({length:Math.log2(cupSize)}, (_,i) => ["C",i+1]);
  for (let i=0;i<Math.max(euroSlots.length,cupSlots.length);i++) { if (euroSlots[i]) extras.push(euroSlots[i]); if (cupSlots[i]) extras.push(cupSlots[i]); }
  S.calendar = [];
  let x = 0;
  rounds.forEach((_,i) => { S.calendar.push(["L",i+1]); while (x < Math.round((i+1)*extras.length/rounds.length)) S.calendar.push(extras[x++]); });
  S.fixtures = []; S.matches = {}; S.week = 1; S.pts = 0; S.record = {w:0,d:0,l:0}; S.champions = {};
  rounds.forEach((games,i) => games.forEach(([h,a]) => addFixture("L", i+1, slotWeek("L",i+1), h, a)));
  drawKnockout("C", 1, S.cup);
  if (isEuro()) {
    const played = new Set();
    for (let r=1;r<=6;r++) {
      let pairs;
      for (let tries=0;tries<60;tries++) {
        const list = S.euro.slice().sort(() => Math.random()-.5);
        pairs = [];
        for (let i=0;i<list.length;i+=2) pairs.push([list[i],list[i+1]]);
        if (pairs.every(([a,b]) => clubInfo[a].country !== clubInfo[b].country && !played.has([a,b].sort().join()))) break;
      }
      pairs.forEach(([a,b]) => { played.add([a,b].sort().join()); addFixture("E", r, slotWeek("E",r), a, b, `League phase ${r}`); });
    }
  } else drawKnockout("E", 1, S.euro);
  team().forEach(p => p.startOvr = p.ovr);
  indexRoster();
  assignNumbers();
  setObjectives();
}
const weekFixtures = w => S.fixtures.filter(f => f.week === w);
const involves = (f, c = S.club.name) => f.home === c || f.away === c;
const myFixture = w => weekFixtures(w).find(f => involves(f));
const compTitle = f => f.comp === "L" ? COMP_NAMES[S.club.country][0] : f.comp === "C" ? COMP_NAMES[S.club.country][1] : continentalName();
const compName = f => `${compTitle(f)} · ${f.stage || "MD " + f.round}`;
const dateOf = (week, year = S.seasonYear) => new Date(Date.UTC(year, 7, 8 + (week-1)*7)).toLocaleDateString("en-GB", {day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});
function table(clubs, comp, leaguePhaseOnly) {
  const rows = Object.fromEntries(clubs.map(c => [c, {club:c,p:0,w:0,d:0,l:0,gf:0,ga:0,pts:0,form:[]}]));
  S.fixtures.filter(f => f.comp === comp && S.matches[f.id] && (!leaguePhaseOnly || f.round <= 6)).sort((a,b) => a.week-b.week).forEach(f => {
    const m = S.matches[f.id];
    [[rows[f.home],m.hg,m.ag],[rows[f.away],m.ag,m.hg]].forEach(([t,gf,ga]) => {
      const res = gf > ga ? "w" : gf < ga ? "l" : "d";
      t.p++; t[res]++; t.gf += gf; t.ga += ga; t.pts += res === "w" ? 3 : res === "d" ? 1 : 0; t.form.push(res);
    });
  });
  return Object.values(rows).sort((a,b) => b.pts-a.pts || (b.gf-b.ga)-(a.gf-a.ga) || b.gf-a.gf || a.club.localeCompare(b.club));
}
const leagueTable = () => table(S.league,"L");

/* ===== Match engine ===== */
const GOAL_W = {ST:9,LW:5,RW:5,CAM:4,CM:2,CDM:1,CB:1,LB:.7,RB:.7,GK:.01};
const ASSIST_W = {ST:2,LW:5,RW:5,CAM:6,CM:4,CDM:2,CB:.6,LB:3,RB:3,GK:.2};
const DEF_W = {GK:.3,CB:5,LB:4,RB:4,CDM:5,CM:3,CAM:1.5,LW:1.5,RW:1.5,ST:1};
function weighted(list, fn) {
  const w = list.map(fn); let x = Math.random()*w.reduce((a,b) => a+b, 0);
  for (let i=0;i<list.length;i++) { x -= w[i]; if (x <= 0) return list[i]; }
  return list[list.length-1];
}
const skill = (p, cat) => SKILL_CATS[cat].reduce((t,s) => t + (p.skills[s] || 0), 0);
const rowStats = (r,mvp) => ({apps:1,minutes:r[3],ratingSum:r[4],rated:1,goals:r[5],assists:r[6],yellow:r[7],red:r[8],tackles:r[9],duels:r[10],clearances:r[11],saves:r[12],cleanSheets:r[13],mvp:r[0] === mvp ? 1 : 0});

function applyMatch(m) {
  const mine = m.home === S.club.name || m.away === S.club.name;
  [m.home,m.away].forEach((club,i) => {
    clubPlayers(club).forEach(p => { if (p.suspended) p.suspended--; });
    m.rows[i].forEach(r => {
      const p = get(r[0]), line = rowStats(r,m.mvp);
      addStats(p.season,line); addStats(p.career,line);
      addStats(p.comps[m.comp] || (p.comps[m.comp] = blankStats()), line);
      p.ratings = p.ratings.concat(r[4]).slice(-5);
      // match id, season, week, opponent, goals for, goals against, minutes, rating, goals, assists, yellow, red
      p.log = p.log.concat([[m.id,m.season,m.week,i ? m.home : m.away,i ? m.ag : m.hg,i ? m.hg : m.ag,r[3],r[4],r[5],r[6],r[7],r[8]]]).slice(-30);
      if (r[8]) p.suspended = 1;
      p.cond = Math.round(clamp(p.cond - r[3]/90*(34 - (p.attrs.Stamina || 60)*.2), 35, 100));
      const own = club === S.club.name;
      gainXp(p, own ? r[3]/90*18 : 11);
      if (Math.random() < .02*(own ? INTENSITY[S.intensity].risk : 1)*(p.cond < 60 ? 2.5 : 1)) { p.injury = 2 + rnd(2); if (own) log(`🩹 ${p.name} was injured (${p.injury-1} weeks).`); }
    });
  });
  if (!mine) { m.events = m.events.filter(e => e.type === "goal" || e.type === "red"); m.forms = m.forms; if (!(S.league.includes(m.home) && m.comp === "L")) m.rows = null; }
  S.matches[m.id] = m;
  if (!mine) return;
  const home = m.home === S.club.name, gf = home ? m.hg : m.ag, ga = home ? m.ag : m.hg;
  const res = gf > ga ? "w" : gf < ga ? "l" : "d";
  S.record[res]++;
  if (m.comp === "L") S.pts += res === "w" ? 3 : res === "d" ? 1 : 0;
  if (home) txn(m.comp === "E" ? 250000 : 90000, "Matchday income");
  if (res === "w") txn(m.comp === "E" ? 600000 : 150000, "Win bonus");
  S.history = S.history.concat(m).slice(-90);
  log(`${m.title}: ${m.home} ${m.hg}–${m.ag} ${m.away}.`);
}

/* ===== Formations and team selection ===== */
const FORMATIONS = {
  "4-3-3":[["GK",.04,.5],["LB",.22,.86],["CB",.17,.63],["CB",.17,.37],["RB",.22,.14],["CDM",.33,.5],["CM",.46,.7],["CAM",.55,.3],["LW",.68,.84],["ST",.73,.5],["RW",.68,.16]],
  "4-4-2":[["GK",.04,.5],["LB",.22,.86],["CB",.17,.63],["CB",.17,.37],["RB",.22,.14],["LW",.48,.86],["CM",.42,.62],["CM",.42,.38],["RW",.48,.14],["ST",.71,.62],["ST",.71,.38]],
  "4-2-3-1":[["GK",.04,.5],["LB",.22,.86],["CB",.17,.63],["CB",.17,.37],["RB",.22,.14],["CDM",.34,.64],["CDM",.34,.36],["LW",.58,.83],["CAM",.55,.5],["RW",.58,.17],["ST",.74,.5]],
  "3-5-2":[["GK",.04,.5],["CB",.17,.72],["CB",.15,.5],["CB",.17,.28],["LB",.4,.9],["CDM",.32,.5],["CM",.46,.68],["CAM",.55,.34],["RB",.4,.1],["ST",.71,.62],["ST",.71,.38]],
  "5-3-2":[["GK",.04,.5],["LB",.25,.9],["CB",.17,.7],["CB",.15,.5],["CB",.17,.3],["RB",.25,.1],["CM",.45,.7],["CM",.42,.5],["CAM",.52,.3],["ST",.71,.62],["ST",.71,.38]]
};
const MAX_SUBS = 5, BENCH_SIZE = 7;
const matchReady = p => !p.injury && !p.suspended && p.status === "Youth" && ageOf(p) <= 19 && (p.club !== S.club.name || !onDuty(p));
function fit(p, slot) {
  let base;
  if ((slot === "GK") !== (p.pos === "GK")) base = p.ovr - 40;
  else if (p.pos === slot) base = p.ovr;
  else if (knownPositions(p).includes(slot)) base = ratingAt(p,slot);
  else if (p.secondary.includes(slot)) base = p.ovr - 3;
  else { const pair = [`${p.pos}-${slot}`,`${slot}-${p.pos}`]; base = p.ovr - (pair.some(x => SIMILAR.includes(x)) ? 4 : pair.some(x => NEARBY.includes(x)) ? 8 : 15); }
  return Math.round(base - Math.max(0, 80 - p.cond)*.2);
}
/* Keeps the manager's choices where they are valid and fills every gap with the best player available. */
function pickTeam(club, formation, wantedXi = [], wantedBench = []) {
  const pool = new Map(clubPlayers(club).filter(matchReady).map(p => [p.id,p]));
  let olds = 0;
  const xi = FORMATIONS[formation].map(() => null);
  const take = (i,p) => { xi[i] = p; pool.delete(p.id); if (ageOf(p) === 19) olds++; };
  wantedXi.forEach((id,i) => { const p = pool.get(id); if (p && i < 11 && !(ageOf(p) === 19 && olds >= 3)) take(i,p); });
  FORMATIONS[formation].forEach(([slot],i) => {
    if (xi[i]) return;
    const usable = [...pool.values()].filter(p => ageOf(p) < 19 || olds < 3);
    if (usable.length) take(i, usable.reduce((a,b) => fit(b,slot) > fit(a,slot) ? b : a));
  });
  const bench = wantedBench.map(id => pool.get(id)).filter(Boolean).slice(0,BENCH_SIZE);
  bench.forEach(p => pool.delete(p.id));
  const rest = [...pool.values()].sort((a,b) => fit(b,b.pos)-fit(a,a.pos));
  const keeper = rest.find(p => p.pos === "GK");
  if (keeper && bench.length < BENCH_SIZE && !bench.some(p => p.pos === "GK")) { bench.push(keeper); rest.splice(rest.indexOf(keeper),1); }
  while (bench.length < BENCH_SIZE && rest.length) bench.push(rest.shift());
  return {xi,bench};
}
const myTeamPick = () => pickTeam(S.club.name, S.plan.formation, S.plan.xi, S.plan.bench);

/* ===== Match engine: one minute at a time, so the manager can change things mid-match ===== */
const advLevel = (p, ...groups) => groups.includes(advGroup(p)) ? advOf(p).reduce((t,[,l]) => t+l, 0)/2 : 0;
function makeSim(f, manual) {
  const sides = [f.home,f.away].map(club => {
    const mine = club === S.club.name;
    const form = mine ? S.plan.formation : ["4-3-3","4-4-2","4-2-3-1"][clubInfo[club].i % 3];
    const team_ = mine ? myTeamPick() : pickTeam(club, form);
    return {club, form, mine, mentality:mine ? S.tactics : "Balanced", bench:team_.bench, lines:[], subs:0, manual:mine && manual, xi:team_.xi, subAt:[60,68,75,80,84].map(m => m + rnd(4))};
  });
  const newLine = (i,p,slot,on) => {
    const pos = FORMATIONS[sides[i].form][slot][0];
    const l = Object.assign(blankStats(), {p, slot, pos, str:Math.max(25,fit(p,pos)), on, off:null, energy:p.cond, noise:Math.random()-.5});
    sides[i].lines.push(l); return l;
  };
  sides.forEach((s,i) => s.xi.forEach((p,slot) => p && newLine(i,p,slot,0)));
  const onPitch = i => sides[i].lines.filter(l => l.off === null);
  const eff = l => l.str - Math.max(0, 75 - l.energy)*.18;
  const power = (i,list) => mean(onPitch(i).filter(l => list.includes(l.pos)).map(eff)) || 38;
  const events = [], goals = [0,0], ticks = [0,0];
  const stats = {shots:[0,0],sot:[0,0],xg:[0,0],corners:[0,0],fouls:[0,0]};
  let minute = 0;

  function sub(i, outId, inId) {
    const s = sides[i], out = onPitch(i).find(l => l.p.id === outId), j = s.bench.findIndex(p => p.id === inId);
    if (!out || j < 0 || s.subs >= MAX_SUBS || minute >= 93) return null;
    const inn = s.bench.splice(j,1)[0];
    out.off = minute; s.subs++;
    newLine(i,inn,out.slot,minute);
    const e = {min:Math.max(1,minute), type:"sub", side:i, pid:inn.id, aid:out.p.id};
    events.push(e); return e;
  }
  function setFormation(i, name) {
    const s = sides[i];
    if (s.form === name) return;
    s.form = name;
    const free = onPitch(i);
    FORMATIONS[name].forEach(([pos],slot) => {
      if (!free.length) return;
      const best = free.reduce((a,b) => fit(b.p,pos) > fit(a.p,pos) ? b : a);
      free.splice(free.indexOf(best),1);
      best.slot = slot; best.pos = pos; best.str = Math.max(25,fit(best.p,pos));
    });
  }
  function rating(l, i) {
    const minutes = Math.max(1, Math.min(90, l.off === null ? Math.max(minute,1) : l.off) - l.on);
    const res = Math.sign(goals[i]-goals[1-i]), back = ["GK","LB","CB","RB","CDM"].includes(l.pos);
    let r = 6.4 + (l.str-60)*.012 + res*.25 + l.goals*1.1 + l.assists*.7 + l.tackles*.09 + l.duels*.04 + l.clearances*.06 + l.saves*.25 - l.yellow*.3 - l.red*1.8 + l.noise*.8;
    if (back && minutes >= 30) r += goals[1-i] ? -goals[1-i]*.18 : .6;
    return Math.round(clamp(r,4,10)*10)/10;
  }
  function step() {
    if (minute >= 93) return [];
    minute++;
    const from = events.length, min = minute;
    [0,1].forEach(i => {
      const s = sides[i];
      onPitch(i).forEach(l => l.energy -= (l.pos === "GK" ? .08 : .36 - (l.p.attrs.Stamina || 60)*.0022)*(s.mentality === "High Press" ? 1.35 : 1));
      if (s.manual || !s.subAt.includes(min)) return;
      const tired = onPitch(i).filter(l => l.pos !== "GK" && !l.on);
      if (!tired.length) return;
      const out = tired.reduce((a,b) => b.energy < a.energy ? b : a);
      const options = s.bench.filter(p => p.pos !== "GK");
      if (options.length) sub(i, out.p.id, options.reduce((a,b) => fit(b,out.pos) > fit(a,out.pos) ? b : a).id);
    });
    const tactic = i => TACTICS[sides[i].mentality];
    const mid = [0,1].map(i => power(i,["CDM","CM","CAM"]) + (i ? 0 : 3) + tactic(i).poss + onPitch(i).reduce((t,l) => t + advLevel(l.p,"mid"), 0)*.4 + (onPitch(i).length-11)*8 + onPitch(i).filter(l => ["CDM","CM","CAM"].includes(l.pos)).length*1.5);
    const a = Math.random() < clamp(.5 + (mid[0]-mid[1])*.012, .25, .75) ? 0 : 1, d = 1-a;
    ticks[a]++;
    const att = onPitch(a), def = onPitch(d);
    if (!att.length || !def.length) return events.slice(from);
    const stopper = weighted(def, l => DEF_W[l.pos]*(1 + skill(l.p,"defend")*.25 + advLevel(l.p,"def")*.15));
    const roll = Math.random();
    if (roll < .35) stopper.tackles++; else if (roll < .65) stopper.duels++; else if (roll < .85) stopper.clearances++;
    if (Math.random() < .35) weighted(att, l => DEF_W[l.pos]*(1 + skill(l.p,"body")*.2)).duels++;
    const edge = power(a,["CM","CAM","LW","ST","RW"]) - power(d,["GK","LB","CB","RB","CDM"]) + (a ? 0 : 2) + (att.length-def.length)*7 + (att.filter(l => ["ST","LW","RW"].includes(l.pos)).length-3)*2 - (def.filter(l => ["CB","LB","RB"].includes(l.pos)).length-4)*2.5;
    const chance = .25*clamp(1 + edge*.022, .4, 2)*(1 + tactic(a).attack*4)*(1 + tactic(d).concede*4);
    if (Math.random() < chance) {
      const shooter = weighted(att, l => GOAL_W[l.pos]*Math.pow(eff(l)/60,3)*(1 + skill(l.p,"shoot")*.15 + advLevel(l.p,"att","wide")*.15));
      const keeper = def.find(l => l.pos === "GK");
      const xg = Math.random() < .15 ? .25 + Math.random()*.3 : .02 + Math.random()*.11;
      const quality = (1 + advLevel(shooter.p,"att","wide")*.03) * Math.pow((shooter.p.attrs.Finishing || shooter.str) / (keeper ? eff(keeper)*(1 + skill(keeper.p,"keep")*.03 + advLevel(keeper.p,"gk")*.04) : 30), 1.1);
      stats.shots[a]++; stats.xg[a] += xg;
      if (Math.random() < xg*clamp(quality,.6,1.6)) {
        goals[a]++; stats.sot[a]++; shooter.goals++;
        let helper = null;
        const others = att.filter(l => l !== shooter);
        if (others.length && Math.random() < .75) { helper = weighted(others, l => ASSIST_W[l.pos]*Math.pow(eff(l)/60,3)*(1 + skill(l.p,"create")*.2 + skill(l.p,"carry")*.05 + advLevel(l.p,"mid","wide")*.15)); helper.assists++; }
        events.push({min,type:"goal",side:a,pid:shooter.p.id,aid:helper ? helper.p.id : null});
      } else if (keeper && Math.random() < .35) {
        stats.sot[a]++; keeper.saves++;
        events.push({min,type:"save",side:d,pid:keeper.p.id,aid:shooter.p.id});
        if (Math.random() < .35) stats.corners[a]++;
      } else {
        events.push({min,type:Math.random() < .07 ? "post" : "miss",side:a,pid:shooter.p.id});
        if (Math.random() < .2) stats.corners[a]++;
      }
    }
    if (Math.random() < .24) {
      const fouler = weighted(onPitch(d), l => DEF_W[l.pos]*(l.yellow ? .25 : 1));
      stats.fouls[d]++;
      const straight = Math.random() < .003;
      if (straight || Math.random() < .14) {
        if (!straight) fouler.yellow++;
        if (straight || fouler.yellow === 2) { fouler.red = 1; fouler.off = min; events.push({min,type:"red",side:d,pid:fouler.p.id}); }
        else events.push({min,type:"yellow",side:d,pid:fouler.p.id});
      }
    }
    return events.slice(from);
  }
  const possession = () => { const p = Math.round(ticks[0]/(ticks[0]+ticks[1] || 1)*100); return [p,100-p]; };
  const liveStats = () => Object.assign({}, stats, {poss:possession(), xg:stats.xg.map(v => Math.round(v*100)/100)});
  function result() {
    while (minute < 93) step();
    let pens = null;
    if (f.comp !== "L" && !(f.comp === "E" && /League phase/.test(f.stage)) && goals[0] === goals[1]) {
      pens = [0,0];
      for (let k=0;k<5 || pens[0] === pens[1];k++) { if (Math.random() < .75) pens[0]++; if (Math.random() < .75) pens[1]++; }
    }
    const rows = sides.map((s,i) => s.lines.map(l => {
      const minutes = Math.max(1, Math.min(90, l.off === null ? 90 : l.off) - l.on);
      if (l.pos === "GK" && !goals[1-i] && minutes >= 60) l.cleanSheets = 1;
      // id, position, came on, minutes, rating, goals, assists, yellow, red, tackles, duels, clearances, saves, clean sheet, formation slot
      return [l.p.id,l.pos,l.on,minutes,rating(l,i),l.goals,l.assists,l.yellow,l.red,l.tackles,l.duels,l.clearances,l.saves,l.cleanSheets,l.slot];
    }));
    const all = rows[0].concat(rows[1]);
    return {id:f.id, comp:f.comp, title:compName(f), season:S.club.season, year:S.seasonYear, week:f.week, home:f.home, away:f.away, hg:goals[0], ag:goals[1], pens,
      events:events.slice(), stats:liveStats(), rows, forms:sides.map(s => s.form), mvp:all.length ? all.reduce((x,y) => y[4] > x[4] ? y : x)[0] : null};
  }
  return {f, sides, goals, events, onPitch, sub, setFormation, step, result, rating, liveStats, get minute() { return minute; }, home:f.home, away:f.away};
}
const simulate = f => makeSim(f,false).result();


/* ===== Week flow ===== */
function playWeek(watch) {
  if (live) return;
  const mine = myFixture(S.week);
  indexRoster();
  if (mine) {
    if (myTeamPick().xi.filter(Boolean).length < 7) return toast("You need at least 7 fit U19 players. Sign players or wait for recoveries.");
    if (watch) { S.tab = "dashboard"; startLive(makeSim(mine,true)); return draw(); }
  }
  finishWeek();
}
function finishWeek() {
  const mine = myFixture(S.week);
  let own = null;
  if (live) { live.sim.sides.forEach(s => s.manual = false); own = live.sim.result(); }
  stopLive();
  indexRoster();
  const results = weekFixtures(S.week).map(f => own && f.id === own.id ? own : simulate(f));
  S.players.forEach(p => {
    if (p.injury) p.injury--;
    p.cond = Math.min(100, p.cond + (S.squadSet.has(p.id) ? INTENSITY[S.intensity].recover : 20));
  });
  results.forEach(applyMatch);
  advanceKnockouts();
  trainWeek();
  payWages();
  S.week++; S.careerWeek++;
  S.loans = S.loans.filter(l => {
    if (S.careerWeek < l.back) return true;
    const p = get(l.id);
    if (ageOf(p) > 19) { p.status = "Senior"; p.club = S.club.mother; log(`🎓 ${p.name} finished his loan and graduated to ${S.club.mother}.`); return false; }
    p.status = "Youth"; p.club = S.club.name; p.numbered = false; S.squad.push(p.id); log(`${p.name} returned from loan.`); return false;
  });
  S.duty = S.duty.filter(d => d.to >= S.careerWeek);
  indexRoster(); assignNumbers();
  requestWeek(); randomRequests();
  if (S.week > S.calendar.length) endSeason();
  checkAchievements();
  starCheck();
  if (mine) { ui.match = mine.id; ui.tab = "summary"; }
  draw();
}
function advanceKnockouts() {
  const [comp,round] = S.calendar[S.week-1], played = weekFixtures(S.week);
  if (comp === "L" || !played.length) return;
  if (comp === "E" && isEuro() && round <= 6) {
    if (round === 6) {
      const top = table(S.euro,"E",true).slice(0,16).map(t => t.club);
      drawKnockout("E",7,top,true);
      if (top.includes(S.club.name)) { txn(1500000,"Youth League knockout bonus"); log("You reached the UEFA Youth League knockout stage."); }
      else if (S.euro.includes(S.club.name)) log("Your Youth League run ended in the league phase.");
    }
    return;
  }
  const winners = played.map(f => winnerOf(S.matches[f.id]));
  if (winners.length > 1) drawKnockout(comp, round+1, winners, comp === "E");
  else {
    const title = compTitle(played[0]);
    S.champions[comp] = winners[0]; log(`🏆 ${winners[0]} won the ${title}.`);
    if (winners[0] === S.club.name) { txn(comp === "E" ? 6000000 : 2000000, "Trophy prize"); team().forEach(p => p.honours.push(`${title} ${seasonLabel()}`)); }
  }
}
const seasonLabel = () => `${S.seasonYear}/${String(S.seasonYear+1).slice(2)}`;

function usePosition(id,pos) { const p = get(id); if (knownPositions(p).includes(pos) && !live) { p.pos = pos; refresh(p); starCheck(); draw(); } }
function setFocus(id,focus) { get(id).focus = focus; draw(); }
function setIntensity(v) { S.intensity = v; draw(); }

/* ===== Contracts and wages ===== */
const wageBill = () => team().reduce((t,p) => t + (p.contract ? p.contract.wage : 0), 0);
function payWages() {
  const bill = wageBill() + team().filter(p => !p.contract).length*150;
  txn(-bill, "Wages and stipends");
}
function offerContract(id, years, factor) {
  const p = get(id);
  if (!p || !S.squad.includes(id) || !isElite(p)) return;
  if (p.refused === S.careerWeek) return toast("He will not discuss terms again this week.");
  const wage = Math.round(wageDemand(p)*factor/100)*100;
  if (Math.random() > (factor >= 1.25 ? 1 : factor >= 1 ? .88 : .4)) { p.refused = S.careerWeek; return toast(`${p.name} rejected ${money(wage)} a week.`); }
  p.contract = {wage, years};
  log(`✍️ ${p.name} signed a ${years}-year contract at ${money(wage)} a week.`);
  toast(`${p.name} signed.`);
}

function answerCallup(id, ok) {
  if (ok && S.squad.includes(id)) { S.duty.push({id, to:S.careerWeek+1}); get(id).cond = Math.max(50,get(id).cond-10); gainXp(get(id),40); log(`${get(id).name} joins the national team for 2 weeks.`); }
  S.callups = S.callups.filter(c => c.id !== id);
  draw();
}
function toggleWatch(id) { S.watch = S.watch.includes(id) ? S.watch.filter(x => x !== id) : S.watch.concat(id); draw(); }
function upgradeAcademy() {
  const cost = S.club.academy*4000000;
  if (S.club.academy >= 8 || S.club.cash < cost) return toast("Cannot upgrade the academy yet.");
 
  txn(-cost,"Academy upgrade"); S.club.academy++; checkAchievements(); draw();
}
function setTactic(t) { S.tactics = t; if (live) { live.sim.sides.forEach(s => { if (s.mine) s.mentality = t; }); } draw(); }
function setCurrency(c) { S.currency = c; draw(); }

/* ===== Achievements, awards, new season ===== */
const ACHIEVEMENTS = [
  ["win","First Victory","Win a match",() => S.record.w > 0], ["euro","European Nights","Play a continental match",() => S.history.some(m => m.comp === "E")],
  ["elite","Pro Signing","Give an elite player a contract",() => team().some(p => p.contract)], ["star","Generational Talent","Have an 80+ OVR player",() => team().some(p => p.ovr >= 80)],
  ["promote","Pathway","Promote a player to the mother club",() => false], ["academy","Elite Academy","Reach academy level 8",() => S.club.academy >= 8],
  ["champ","Champions","Win your domestic league",() => S.awards.some(a => a.place === 1)]
];
function checkAchievements() { ACHIEVEMENTS.forEach(([id,,,test]) => { if (test()) S.achievements[id] = true; }); }
function tournamentRows() { return S.players.filter(p => p.season.apps).map(p => ({id:p.id, name:p.name, club:p.club, pos:p.pos, s:p.season})); }
const AWARD_NAMES = ["Golden Ball","Silver Ball","Bronze Ball"];
function awardRaces() {
  const rows = tournamentRows(), most = Math.max(0,...rows.map(r => r.s.apps));
  const score = r => r.s.ratingSum/r.s.rated + r.s.goals*.035 + r.s.assists*.025 + r.s.mvp*.04;
  return {
    ball:rows.filter(r => r.s.apps >= Math.ceil(most/2)).sort((a,b) => score(b)-score(a)).slice(0,3),
    boot:rows.filter(r => r.s.goals).sort((a,b) => b.s.goals-a.s.goals || b.s.assists-a.s.assists || a.s.minutes-b.s.minutes).slice(0,1),
    glove:rows.filter(r => r.pos === "GK").sort((a,b) => b.s.cleanSheets-a.s.cleanSheets || b.s.saves-a.s.saves).slice(0,1)
  };
}
function endSeason() {
  settleObjectives();
  const races = awardRaces(), list = races.ball.map((r,i) => [AWARD_NAMES[i],r]);
  if (races.boot[0]) list.push(["Golden Boot",races.boot[0]]);
  if (races.glove[0]) list.push(["Golden Glove",races.glove[0]]);
  const label = seasonLabel(), standing = leagueTable(), place = standing.findIndex(t => t.club === S.club.name)+1;
  const qualified = isEuro()
    ? EUROPE.flatMap(c => (c === S.club.country ? standing.map(t => t.club) : quickRank(clubsOf(c))).slice(0,EURO_PLACES[c]))
    : COUNTRIES.filter(c => !EUROPE.includes(c)).flatMap(c => (c === S.club.country ? standing.map(t => t.club) : quickRank(clubsOf(c))).slice(0,2));
  S.awards.unshift({label, place, champion:standing[0].club, cup:S.champions.C, euro:S.champions.E, qualified:qualified.includes(S.club.name), winners:list.map(([a,r]) => [a,r.id,r.club])});
  list.forEach(([a,r]) => { get(r.id).honours.push(`${a} ${label}`); log(`${a}: ${r.name} (${r.club}).`); });
  if (place === 1) team().forEach(p => p.honours.push(`${COMP_NAMES[S.club.country][0]} champion ${label}`));
  txn(Math.round(Math.max(1,15-place)*350000), "League prize money");
  S.qualified = qualified;
  log(`Season ${label}: you finished ${place}/${standing.length}. ${qualified.includes(S.club.name) ? "Qualified for the " + continentalName() + "!" : "No continental place this time."}`);
  S.players.forEach(p => {
    if (p.season.apps) p.history.push([label,p.club,p.season.apps,p.season.goals,p.season.assists,avg(p.season),p.ovr]);
    p.history = p.history.slice(-8);
    p.season = blankStats(); p.comps = {}; p.suspended = 0; p.injury = 0; p.cond = 100;
  });
  S.club.season++; S.seasonYear++;
  team().forEach(p => {
    if (p.contract) p.contract.years--;
    if (p.contract && p.contract.years <= 0) { p.contract = null; log(`📄 ${p.name}'s contract has expired. Renew it this season or he leaves.`); p.expiring = true; }
    else if (!p.contract && (p.expiring || p.refused)) { if (isElite(p)) { log(`${p.name} left on a free: no contract.`); leave(p,"Sold",pick(BUYERS)); } p.expiring = false; p.refused = 0; }
  });
  S.players.forEach(p => {
    if (p.status === "Youth" && ageOf(p) > 19) {
      if (S.squad.includes(p.id)) { log(`🎓 ${p.name} graduated to ${S.club.mother}.`); leave(p,"Senior",S.club.mother); }
      else p.status = "Senior";
    }
  });
  indexRoster();
  const joined = ensureSquad(S.club.name);
  if (joined.length) log(`Youth intake: ${joined.length} academy players joined.`);
  S.goatYears = (S.goatYears || []).filter(y => S.seasonYear - y < 4);
  if (S.goatYears.length < 2 || (S.goatYears.length < 3 && Math.random() < .3)) {
    const p = academyPlayer(pick(CLUBS.map(c => c[0]).filter(n => clubInfo[n].elite && n !== S.club.name)), pick(["ST","CAM","LW","RW"]));
    p.pot = 92 + rnd(4); p.baseOvr = p.ovr = 58 + rnd(8); p.attrs = makeAttrs(p.id, p.baseOvr, p.pos);
    S.goatYears.push(S.seasonYear); indexRoster(); log(`🌟 A once-in-a-generation talent has emerged: ${p.name} at ${p.club}.`);
  }
  setupSeason();
}

/* ===== New career ===== */
function startGame(name) {
  const info = clubInfo[name];
  S = {tab:"dashboard", currency:"EUR", seasonYear:2026, careerWeek:1, week:1, tactics:"Balanced", intensity:"Normal",
    club:{name, country:info.country, mother:motherOf(name), cash:Math.round(12 + info.power*.35 + (info.elite ? 25 : 0))*1e6, academy:2, season:1},
    plan:{formation:"4-3-3", xi:[], bench:[]}, trust:60, objectives:[], seasonPromotions:0, talks:null, cooldowns:{}, devReport:[],
    players:DB.map((_,i) => dbPlayer(i)), squad:[], ledger:[], news:[], offers:[], tasks:[], callups:[], duty:[], loans:[], watch:[], history:[], awards:[], achievements:{}, qualified:null, profileId:null};
  S.squad = S.players.filter(p => p.club === name && p.status === "Youth").map(p => p.id);
  indexRoster();
  ensureSquad(name);
  setupSeason();
  log(`Welcome to ${name}. ${info.count} database players and ${S.squad.length - info.count} academy players are in your squad.`);
  if (team().some(isElite)) log("✍️ You have elite players without contracts. See My Team → Contracts.");
  starCheck();
  draw();
}
function resetGame() { ask("Start a new career? Current progress is deleted.", () => { stopLive(); try { localStorage.removeItem(KEY); } catch(e) {} S = null; setup = {country:null,q:""}; }); }

/* ===== In-game confirm box (some phone previews block the browser's own) ===== */
function ask(text, yes) { ui.confirm = {text,yes}; draw(); }
function answerConfirm(ok) { const c = ui.confirm; ui.confirm = null; if (ok && c) c.yes(); draw(); }

/* ===== Shirt numbers ===== */
function assignNumbers() {
  const used = new Set();
  team().slice().sort((a,b) => Number(!!b.numbered)-Number(!!a.numbered) || b.ovr-a.ovr).forEach(p => {
    let n = p.shirt;
    if (!n || used.has(n)) { n = p.pos === "GK" && !used.has(1) ? 1 : 2; while (used.has(n)) n++; }
    p.shirt = n; p.numbered = true; used.add(n);
  });
}
function setNumber(id, value) {
  const n = Math.round(Number(value)), p = get(id);
  if (!(n >= 1 && n <= 99)) return toast("Choose a number from 1 to 99.");
  const holder = team().find(x => x !== p && x.shirt === n);
  if (holder) holder.shirt = p.shirt;
  p.shirt = n; toast(holder ? `Swapped numbers with ${holder.name}.` : `${p.name} now wears ${n}.`);
}

/* ===== Line-up choices ===== */
function setFormationPlan(name) { const now = myTeamPick(); S.plan.formation = name; const next = pickTeam(S.club.name, name, [], []); S.plan.xi = next.xi.map(p => p && p.id); S.plan.bench = next.bench.map(p => p.id); draw(); }
function autoPick() { const t = pickTeam(S.club.name, S.plan.formation); S.plan.xi = t.xi.map(p => p && p.id); S.plan.bench = t.bench.map(p => p.id); toast("Best available team selected."); }
function chooseSlot(type, i) { ui.slot = {type,i}; draw(); }
function putInSlot(id) {
  const {type,i} = ui.slot, now = myTeamPick();
  const xi = now.xi.map(p => p && p.id), bench = now.bench.map(p => p.id);
  const list = type === "xi" ? xi : bench, old = list[i];
  const inXi = xi.indexOf(id), onBench = bench.indexOf(id);
  if (inXi >= 0) xi[inXi] = old; else if (onBench >= 0) bench[onBench] = old;
  list[i] = id;
  if (xi.map(x => x !== undefined && x !== null ? get(x) : null).filter(p => p && ageOf(p) === 19).length > 3) { toast("Only 3 players born in the older year can start."); return; }
  S.plan.xi = xi; S.plan.bench = bench.filter(x => x !== undefined && x !== null); ui.slot = null; draw();
}

/* ===== Development: no points to spend. Players grow from training, minutes, form and age. ===== */
function growthFactors(p) {
  const age = ageOf(p), form = p.ratings.length ? mean(p.ratings) : 6.7;
  const talent = {"GOAT":1.5,"World-Class":1.25,"National":1.1}[tierOf(p.pot)] || 1;
  return [["Talent", talent], ["Age", age <= 16 ? 1.2 : age === 17 ? 1.1 : age === 18 ? 1 : age === 19 ? .85 : .65], ["Academy facilities", 1 + (S.club.academy-1)*.07],
    ["Recent form", form >= 7.2 ? 1.2 : form >= 6.5 ? 1 : .85], ["Room to potential", p.pot-p.baseOvr > 15 ? 1.25 : p.pot-p.baseOvr > 6 ? 1 : .65]];
}
function gainXp(p, xp) {
  if (p.injury || p.baseOvr >= p.pot) return;
  p.xp += Math.round(xp*.62*growthFactors(p).reduce((t,[,v]) => t*v, 1));
  while (p.xp >= 100 && p.baseOvr < p.pot) {
    p.xp -= 100; p.baseOvr++;
    const focus = FOCUS[p.focus].filter(k => k in p.attrs), all = Object.keys(p.attrs);
    for (let i=0;i<6;i++) { const k = focus.length && i < 4 ? pick(focus) : pick(all); p.attrs[k] = Math.min(99,p.attrs[k]+1); }
    const before = p.ovr; refresh(p);
    if (p.club === S.club.name && p.ovr > before) S.devReport.unshift([S.club.season,S.week,p.id,p.ovr]);
  }
  S.devReport.length = Math.min(S.devReport.length, 25);
}
const coachSlots = () => Math.min(10, 2 + S.club.academy);
const activePrograms = () => team().filter(p => p.program).length;
function programPlan(p, type, target) {
  if (type === "position") {
    const near = list => knownPositions(p).some(f => list.includes(`${f}-${target}`) || list.includes(`${target}-${f}`));
    let weeks = near(SIMILAR) ? 6 : near(NEARBY) ? 12 : 20;
    if (p.secondary.includes(target)) weeks = Math.ceil(weeks*.7);
    return {weeks, need:0};
  }
  const level = p.skills[target] || 0;
  return {weeks:level ? [6,9,12,16][level-1] : 14, need:level >= 2 ? 48 + level*7 : 0};
}
function skillAllowed(p, name) { return (p.pos === "GK") === SKILL_CATS.keep.includes(name) || ["Leadership","Distribution","Passing","Composure","Positioning"].includes(name); }
function startProgram(id, type, target, hard) {
  const p = get(id);
  if (!p || !S.squad.includes(id) || live) return;
  if (p.program) return toast("Finish or cancel the current program first.");
  if (p.injury) return toast("Injured players cannot start a program.");
  if (activePrograms() >= coachSlots()) return toast(`All ${coachSlots()} coaching slots are busy. Upgrade the academy for more.`);
  if (p.cooldown > S.careerWeek) return toast(`He needs ${p.cooldown-S.careerWeek} more week(s) to settle before a new program.`);
  if (!(type === "position" ? POSITIONS : ALL_SKILLS).includes(target)) return toast("Choose what to train first.");
  if (type === "position" && (p.primaryPosition === "GK" || target === "GK" || knownPositions(p).includes(target))) return toast("That position change is not possible.");
  if (type === "skill" && ((p.skills[target] || 0) >= 5 || !skillAllowed(p,target) || (!p.skills[target] && Object.keys(p.skills).length >= 4))) return toast("A player can hold 4 special skills, each up to level 5.");
  const plan = programPlan(p,type,target);
  if (p.ovr < plan.need) return toast(`He needs ${plan.need} OVR for that skill level.`);
  const total = hard ? plan.weeks : Math.ceil(plan.weeks*1.35);
  p.program = {type,target,hard:!!hard,weeks:0,total};
  log(`${p.name} started ${type === "position" ? "position training: " + target : "skill training: " + target} (${total} weeks).`);
  draw();
}
function cancelProgram(id) { ask("Cancel this program? All progress is lost.", () => { const p = get(id); p.program = null; p.cooldown = S.careerWeek+2; }); }
function trainWeek() {
  team().forEach(p => {
    if (p.status !== "Youth") return;
    gainXp(p, 9*INTENSITY[S.intensity].xp);
    const t = p.program;
    if (t && !p.injury && !onDuty(p)) {
      t.weeks++;
      if (t.weeks >= t.total) {
        if (t.type === "position") { p.learned.push(t.target); p.pos = t.target; }
        else p.skills[t.target] = (p.skills[t.target] || 0) + 1;
        p.program = null; p.cooldown = S.careerWeek+4; refresh(p);
        log(`✅ ${p.name} completed training: ${t.type === "position" ? "can now play " + t.target : t.target + " level " + p.skills[t.target]}.`);
      } else if (t.hard && Math.random() < .025) { p.injury = 3; log(`${p.name} picked up a knock in hard training.`); }
    }
    p.dev = p.dev.concat(p.ovr).slice(-60);
  });
}

/* ===== Buying: fee talks with the club, then personal terms for elite players ===== */
function openTalks(id) {
  const p = get(id);
  if (!p || S.squad.includes(id) || p.status !== "Youth" || live) return;
  if ((S.cooldowns[id] || 0) > S.careerWeek) return toast(`Talks broke down. Try again in ${S.cooldowns[id]-S.careerWeek} week(s).`);
  if (!S.talks || S.talks.id !== id) {
    const ask_ = Math.round(valueOf(p)*(1.15 + Math.random()*.35 + (p.pot >= 88 ? .25 : 0))/1000)*1000;
    S.talks = {id, stage:"fee", left:3, ask:ask_, min:Math.round(ask_*(.82 + Math.random()*.12)), fee:0, msg:`${p.club} value him at ${money(ask_)}.`};
  }
  S.profileId = null; ui.talks = true; draw();
}
function offerFee(amount) {
  const t = S.talks, p = get(t.id);
  amount = Math.round(amount);
  if (!(amount > 0)) return toast("Enter an offer.");
  if (amount > S.club.cash) return toast("You cannot afford that offer.");
  if (amount >= t.min) {
    t.fee = amount;
    if (isElite(p)) { t.stage = "terms"; t.left = 2; t.msg = `Fee agreed at ${money(amount)}. Now agree wages with ${p.name}.`; return draw(); }
    return completeSigning(0,0);
  }
  t.left--;
  if (t.left <= 0 || amount < t.ask*.5) { S.cooldowns[t.id] = S.careerWeek+4; S.talks = null; ui.talks = false; return toast(`${p.club} ended the talks.`); }
  if (amount >= t.ask*.72) { t.ask = Math.max(t.min, Math.round((t.ask+amount)/2000)*1000); t.msg = `Counter offer: they will talk at ${money(t.ask)}.`; }
  else t.msg = `Too low. They still want ${money(t.ask)}.`;
  draw();
}
function offerTerms(years, factor) {
  const t = S.talks, p = get(t.id), wage = Math.round(wageDemand(p)*1.1*factor/100)*100;
  if (Math.random() < (factor >= 1.25 ? 1 : factor >= 1 ? .8 : .35)) return completeSigning(wage,years);
  if (--t.left <= 0) { S.cooldowns[t.id] = S.careerWeek+4; S.talks = null; ui.talks = false; return toast(`${p.name} turned the move down.`); }
  t.msg = `${p.name} wants better than ${money(wage)} a week.`; draw();
}
function completeSigning(wage, years) {
  const t = S.talks, p = get(t.id);
  if (S.squad.length >= 34) return toast("The squad is full (34).");
  if (t.fee > S.club.cash) return toast("You cannot afford the fee.");
  const from = p.club, now = myTeamPick();
  S.plan.xi = now.xi.map(x => x && x.id); S.plan.bench = [p.id, ...now.bench.map(x => x.id)].slice(0, BENCH_SIZE);
  txn(-t.fee,"Signings"); S.squad.push(p.id); p.club = S.club.name; p.startOvr = p.ovr; p.numbered = false;
  if (wage) p.contract = {wage,years};
  S.talks = null; ui.talks = false; indexRoster(); assignNumbers();
  log(`Signed ${p.name} from ${from} for ${money(t.fee)}.`); checkAchievements(); toast(`${p.name} signed. Shirt ${p.shirt}.`);
}
function endTalks() { ui.talks = false; draw(); }

/* ===== Selling, loans, promotion ===== */
function canLeave(p) {
  if (live) { toast("Wait until the match ends."); return false; }
  if (!p || !S.squad.includes(p.id)) return false;
  if (!overage(p) && team().filter(x => !overage(x)).length <= 13) { toast("You cannot go below 13 eligible players."); return false; }
  if (p.pos === "GK" && !overage(p) && !team().some(x => x !== p && x.pos === "GK" && !overage(x))) { toast("Sign another goalkeeper first."); return false; }
  return true;
}
function leave(p, status, club) {
  S.squad = S.squad.filter(x => x !== p.id);
  p.status = status; p.club = club; p.listed = null; p.program = null; p.contract = null;
  S.offers = S.offers.filter(o => o.id !== p.id);
  indexRoster();
}
function sellNow(id) {
  const p = get(id), amount = Math.round(valueOf(p)*.85);
  if (!canLeave(p)) return;
  ask(`Sell ${p.name} now for ${money(amount)}?`, () => { txn(amount,"Player sales"); leave(p,"Sold",pick(BUYERS)); log(`Sold ${p.name} for ${money(amount)}.`); });
}
function setListed(id,type) { const p = get(id); p.listed = p.listed === type ? null : type; S.offers = S.offers.filter(o => o.id !== id || o.star); if (p.listed) toast("Listed. Offers can arrive after each week."); else draw(); }
function doPromote(p, fee) {
  txn(fee,"Development fees"); leave(p,"Senior",S.club.mother);
  S.achievements.promote = true; S.seasonPromotions++; trust(6);
  log(`⬆️ ${p.name} was promoted to ${S.club.mother} (${money(fee)}).`);
}
function promote(id) {
  const p = get(id);
  if (p.ovr < PROMOTE_OVR || !available(p)) return toast(`Promotion needs a fit player rated ${PROMOTE_OVR}+.`);
  if (!canLeave(p)) return;
  ask(`Promote ${p.name} to ${S.club.mother}? This is permanent.`, () => {
    const i = S.tasks.findIndex(t => t.type === "promote" && p.ovr >= t.min);
    const bonus = i >= 0 ? S.tasks[i].reward : 0;
    if (i >= 0) { S.tasks.splice(i,1); trust(6); }
    doPromote(p, Math.round(valueOf(p)*.4) + bonus);
  });
}
function answerOffer(key, ok) {
  const o = S.offers.find(x => x.key === key);
  if (!o) return;
  const p = get(o.id);
  if (ok) {
    if (!canLeave(p)) return;
    if (o.type === "loan") { txn(o.amount,"Loan fees"); S.loans.push({id:p.id, back:S.careerWeek+8}); leave(p,"On Loan",o.club); log(`${p.name} joined ${o.club} on an 8-week loan.`); }
    else if (o.type === "mother") doPromote(p,o.amount);
    else { txn(o.amount,"Player sales"); leave(p,"Sold",o.club); log(`Sold ${p.name} to ${o.club} for ${money(o.amount)}.`); if (o.star) trust(-4); }
  } else if (o.type === "mother") { trust(-8); log(`${S.club.mother} are unhappy that you kept ${p.name}.`); }
  S.offers = S.offers.filter(x => x.key !== key);
  draw();
}
function counterOffer(key, factor) {
  const o = S.offers.find(x => x.key === key);
  if (!o || o.countered) return;
  const want = Math.round(o.amount*factor/1000)*1000;
  o.countered = true;
  if (want <= o.max) { o.amount = want; toast(`${o.club} accept ${money(want)}. Press Accept to complete.`); }
  else if (want <= o.max*1.2) { o.amount = o.max; toast(`${o.club} raise their final offer to ${money(o.max)}.`); }
  else { S.offers = S.offers.filter(x => x !== o); toast(`${o.club} walk away.`); }
}

/* ===== Stars: 82+ players are chased by the mother club and several others ===== */
const STAR_OVR = 82;
const SENIOR_CLUBS = ["Real Madrid","Manchester City","Bayern München","Paris Saint-Germain","FC Barcelona","Liverpool","Inter","Arsenal","Borussia Dortmund","Benfica"];
let offerSeq = 0;
const newOffer = o => S.offers.push(Object.assign({key:S.careerWeek*100000 + o.id*10 + (offerSeq++ % 10), max:Math.round(o.amount*(1.08 + Math.random()*.3))}, o));
function starCheck() {
  team().forEach(p => {
    if (p.ovr < STAR_OVR || p.status !== "Youth" || p.starSeason === S.club.season) return;
    p.starSeason = S.club.season;
    S.offers = S.offers.filter(o => o.id !== p.id);
    const until = S.careerWeek+4;
    newOffer({id:p.id, type:"mother", star:true, club:S.club.mother, amount:Math.round(valueOf(p)*(.7 + S.trust/400)), until});
    SENIOR_CLUBS.filter(c => !S.club.mother.includes(c)).sort(() => Math.random()-.5).slice(0,3+rnd(1))
      .forEach(c => newOffer({id:p.id, type:"sale", star:true, club:c, amount:Math.round(valueOf(p)*(1.15 + Math.random()*.5)), until}));
    log(`🌟 ${p.name} has reached ${p.ovr} OVR. ${S.club.mother} and several clubs want him.`);
    toast(`🌟 Clubs are bidding for ${p.name}. See Home → requests.`);
  });
}
function randomRequests() {
  S.offers = S.offers.filter(o => o.until >= S.careerWeek && S.squad.includes(o.id));
  team().forEach(p => {
    if (!available(p) || S.offers.some(o => o.id === p.id)) return;
    const type = p.listed === "loan" ? "loan" : "sale";
    const chance = p.listed ? .55 : isElite(p) && !p.contract ? .025 : p.ovr >= 72 ? .008 : 0;
    if (Math.random() >= chance) return;
    const amount = Math.round(valueOf(p)*(type === "loan" ? .08 : p.listed ? .8 + Math.random()*.3 : 1.1 + Math.random()*.35));
    newOffer({id:p.id, type, club:pick(BUYERS), amount, until:S.careerWeek+2});
    log(`📩 A ${type === "loan" ? "loan" : "buy"} offer arrived for ${p.name}.`);
  });
  if (Math.random() < .12 && !S.callups.length) {
    const list = team().filter(p => available(p) && !overage(p) && p.ovr >= 60);
    if (list.length) { const p = pick(list); S.callups.push({id:p.id, team:`${natOf(p)} U${ageOf(p) <= 17 ? 17 : 19}`}); log(`🌍 ${natOf(p)} requests ${p.name} for international duty.`); }
  }
}

/* ===== Mother club: trust, season objectives and dated requests ===== */
const trust = n => S.trust = clamp(S.trust+n, 0, 100);
function setObjectives() {
  const rank = S.league.slice().sort((a,b) => clubInfo[b].power-clubInfo[a].power).indexOf(S.club.name)+1;
  const target = clamp(rank, 2, Math.ceil(S.league.length*.7));
  S.seasonPromotions = 0;
  S.objectives = [
    {type:"league", need:target, text:`Finish in the top ${target} of the league`, reward:1500000},
    {type:"develop", need:3, text:"Improve 3 players by 4 OVR or more", reward:1200000},
    {type:"youth", need:3, text:"Give 3 players aged 17 or under 8 appearances", reward:900000},
    {type:"promote", need:1, text:"Send 1 player up to the senior team", reward:1000000}
  ];
}
function objectiveProgress(o) {
  if (o.type === "league") { const place = leagueTable().findIndex(t => t.club === S.club.name)+1; return {now:place, done:place <= o.need && leagueTable()[place-1].p > 0, label:`Now ${place}`}; }
  const n = o.type === "develop" ? team().filter(p => p.ovr-(p.startOvr || p.ovr) >= 4).length : o.type === "youth" ? team().filter(p => ageOf(p) <= 17 && p.season.apps >= 8).length : S.seasonPromotions;
  return {now:n, done:n >= o.need, label:`${Math.min(n,o.need)}/${o.need}`};
}
function settleObjectives() {
  S.objectives.forEach(o => { const r = objectiveProgress(o); if (r.done) { txn(o.reward,"Mother club objectives"); trust(8); } else trust(-6); log(`${r.done ? "✅ Met" : "❌ Missed"} objective: ${o.text}.`); });
  const grant = Math.round(S.trust*40000);
  txn(grant,"Mother club season budget"); log(`${S.club.mother} granted ${money(grant)} for next season (trust ${S.trust}).`);
}
function requestWeek() {
  S.tasks = S.tasks.filter(t => {
    if (t.type === "play" && get(t.id).season.apps >= t.goal && S.squad.includes(t.id)) { txn(t.reward,"Mother club rewards"); trust(6); log(`✅ Request met: ${t.text}.`); return false; }
    if (S.careerWeek <= t.due) return true;
    trust(-6); log(`❌ Request expired: ${t.text}.`); return false;
  });
  if (S.tasks.length >= 2 || Math.random() >= .18) return;
  const type = pick(["loan","promote","play"]);
  if (S.tasks.some(t => t.type === type)) return;
  if (type === "loan") { const pos = pick(["ST","CM","CB","RW"]); S.tasks.push({type, pos, weeks:6, due:S.careerWeek+6, reward:600000, text:`Loan us a ${pos} for 6 weeks`}); }
  else if (type === "promote") { const min = clamp(Math.round(Math.max(...team().map(p => p.ovr))-2),70,80); S.tasks.push({type, min, due:S.careerWeek+10, reward:1500000, text:`Promote a ${min}+ OVR player`}); }
  else { const list = team().filter(p => !overage(p) && p.pot >= 78 && p.season.apps < 20); if (!list.length) return; const p = pick(list); S.tasks.push({type, id:p.id, goal:p.season.apps+5, due:S.careerWeek+9, reward:500000, text:`Play ${p.name} in 5 matches`}); }
  log("📩 New mother club request: " + S.tasks[S.tasks.length-1].text + ".");
}
function fulfilLoan(index,id) {
  const t = S.tasks[index], p = get(id);
  if (!t || !canLeave(p) || !available(p)) return;
  S.loans.push({id, back:S.careerWeek + t.weeks});
  leave(p,"On Loan",S.club.mother); txn(t.reward,"Mother club rewards"); trust(6); S.tasks.splice(index,1);
  log(`${p.name} joined ${S.club.mother} on loan.`); draw();
}
function declineTask(i) { S.tasks.splice(i,1); trust(-4); draw(); }
const tasksFor = p => S.tasks.map((t,i) => ({t,i})).filter(({t}) => available(p) && (t.type === "loan" ? p.pos === t.pos || p.secondary.includes(t.pos) : t.type === "promote" && p.ovr >= t.min));
const requestCount = () => S.offers.length + S.tasks.filter(t => team().some(p => tasksFor(p).some(x => x.t === t))).length;


