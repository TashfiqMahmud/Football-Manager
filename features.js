/* Advanced skills, profiles, news and season review. Loaded after ui.js; wraps earlier functions. */
const TIERS = ["C","B","B+","A","A+","S","S+","SS","SSS"];
const ADV = {att:["Clinical Touch","Ghost Step","Ice Finish","Blind-side Run"], wide:["Ghost Step","Blur Dribble","Curled Cannon","Whip Cross"],
  mid:["Maestro Vision","Metronome","Killer Pass","Engine Room"], def:["Iron Wall","Read the Game","Perfect Tackle","Sky Commander"], gk:["Cat Reflex","Wall of Hands","Sweeper Sense","Penalty Reader"]};
const advGroup = p => p.primaryPosition === "GK" ? "gk" : ["CB","LB","RB"].includes(p.primaryPosition) ? "def" : ["CDM","CM","CAM"].includes(p.primaryPosition) ? "mid" : p.primaryPosition === "ST" ? "att" : "wide";
/* Tier rules (0=C 1=B 2=B+ 3=A 4=A+ 5=S 6=S+ 7=SS 8=SSS). Skill 0 is the signature skill. */
const CLASS_RULES = {"GOAT":{slots:4, start:[4,6]}, "World-Class":{slots:3, start:[3,5]}, "National":{slots:2, start:[1,3]}, other:{slots:2, start:[0,2]}};
const SIGNATURE = {att:{Finisher:0, Dribbler:1, Athlete:3}, wide:{Dribbler:1, Finisher:2, Playmaker:3}, mid:{Playmaker:0, Dribbler:1, Athlete:3, "Ball Winner":3},
  def:{"Ball Winner":2, Playmaker:1, Athlete:3}, gk:{}};
const rulesOf = p => CLASS_RULES[tierOf(p.pot)] || CLASS_RULES.other;
const advSlots = p => rulesOf(p).slots;
const roll = (p, salt) => Math.floor(seeded(p.id*31 + salt)()*100);
function capOf(p, i) {
  const t = tierOf(p.pot);
  if (t === "GOAT") return i === 0 ? 8 : i === 1 ? (roll(p,1) < 35 ? 8 : 7) : 6;
  if (t === "World-Class") return i === 0 ? (roll(p,2) < 15 ? 8 : 7) : 6;
  return t === "National" ? 6 : 5;
}
function advOf(p) {
  if (!p.adv || p.advV !== 2 || p.adv.length < advSlots(p)) {
    const group = advGroup(p), pool = ADV[group], first = SIGNATURE[group][styleOf(p)] || 0;
    const names = [pool[first], ...pool.filter((_,k) => k !== first)], old = Object.fromEntries(p.adv || []);
    const [lo,hi] = rulesOf(p).start;
    p.adv = names.slice(0, advSlots(p)).map((n,i) => [n, Math.min(capOf(p,i), Math.max(old[n] ?? 0, lo + roll(p,10+i) % (hi-lo+1)))]);
    p.advV = 2; p.sp = p.sp || 0;
  }
  return p.adv;
}
const advCost = level => level === 7 ? 40 : (level+1)*3;
/* SSS also needs a proven player: 82+ rating */
const sssLocked = (p, level) => level === 7 && p.ovr < 82;
function upgradeAdv(id, i) {
  const p = get(id), a = advOf(p)[i];
  if (!S.squad.includes(id) || live || !a || a[1] >= capOf(p,i) || p.sp < advCost(a[1]) || sssLocked(p,a[1])) return;
  p.sp -= advCost(a[1]); a[1]++;
  log(`✨ ${p.name}: ${a[0]} upgraded to ${TIERS[a[1]]}.`); draw();
}
function dailyTraining(id) {
  const p = get(id);
  if (!S.squad.includes(id) || live || p.injury || p.drill === S.careerWeek) return;
  if (team().filter(x => x.drill === S.careerWeek).length >= coachSlots()) return toast("All coaching slots are used this week.");
  p.drill = S.careerWeek; advOf(p); p.sp++; gainXp(p, 4); p.cond = Math.max(40, p.cond-4); draw();
}

const baseFit = fit;
fit = (p, slot) => baseFit(p, slot) + Math.round(advOf(p).reduce((t,[,l]) => t + l, 0)*.15);
const baseTrain = trainWeek;
trainWeek = () => { baseTrain(); team().forEach(p => { if (advOf(p).length && !p.injury) p.sp++; }); };

/* News */
function news(cat, text) { S.feed = [{cat, text, when:`S${S.club.season} W${S.week}`}].concat(S.feed || []).slice(0,80); }
const baseApply = applyMatch;
applyMatch = r => {
  const rows = r.rows.flat();
  baseApply(r);
  const mine = r.home === S.club.name || r.away === S.club.name;
  rows.forEach(row => {
    const [id,,,minutes,rating,goals,assists] = row, p = get(id), own = S.squad.includes(id);
    if (own && advOf(p).length && minutes >= 30) p.sp += rating >= 7.5 ? 2 : 1;
    if (goals >= 3) news("Performance", `${p.name} (${p.club}) scored ${goals} in ${r.home} ${r.hg}–${r.ag} ${r.away}.`);
    else if (own && rating >= 8) news("Praise", `Pundits praise ${p.name}: ${rating} rating, ${goals} goal(s), ${assists} assist(s).`);
    else if (own && minutes >= 45 && rating < 5.8) news("Criticism", `Critics question ${p.name} after a ${rating} display.`);
    else if (!mine && rating >= 9 && p.pot >= 87) news("Pundits", `"${p.name} of ${p.club} is one to watch", says a youth analyst.`);
  });
};
function rivalTransfer() {
  const pool = S.players.filter(p => p.status === "Youth" && !S.squad.includes(p.id) && p.pot >= 85 && !S.loans.some(l => l.id === p.id));
  if (!pool.length) return;
  const p = pick(pool), from = p.club, to = pick(CLUBS.map(c => c[0]).filter(c => c !== from && c !== S.club.name && clubInfo[c].elite));
  p.club = to; indexRoster(); news("Transfers", `${p.name} moves from ${from} to ${to}.`);
}
const baseLeave = leave;
leave = (p, status, club) => { news(status === "Senior" ? "Promotions" : "Transfers", `${p.name}: ${S.club.name} to ${club} (${status}).`); baseLeave(p, status, club); };
const baseSign = completeSigning;
completeSigning = (wage, years) => { const p = get(S.talks.id), from = p.club; baseSign(wage, years); if (p.club !== from) news("Transfers", `${S.club.name} sign ${p.name} from ${from}.`); };

/* Season review */
const baseFinish = finishWeek;
finishWeek = () => {
  if (!S.base || S.base.season !== S.club.season) S.base = {season:S.club.season, ovr:Object.fromEntries(team().map(p => [p.id, p.ovr]))};
  if (Math.random() < .15) rivalTransfer();
  baseFinish(); draw();
};
const baseEnd = endSeason;
endSeason = () => {
  const base = S.base || {ovr:{}}, squad = team().slice(), season = S.club.season;
  const improvers = squad.map(p => [p.name, p.ovr - (base.ovr[p.id] ?? p.ovr)]).sort((a,b) => b[1]-a[1]).slice(0,3).filter(x => x[1] > 0);
  const signing = squad.filter(p => p.startOvr && p.season.rated).sort((a,b) => b.season.ratingSum/b.season.rated - a.season.ratingSum/a.season.rated)[0];
  const best = signing && `${signing.name} (${avg(signing.season)})`;
  baseEnd();
  const a = S.awards[0];
  S.review = {season, place:a.place, champion:a.champion, qualified:a.qualified, improvers, best,
    verdict:a.place <= 3 ? "The board is delighted." : a.place <= 8 ? "The board is satisfied." : "The board expects much better.",
    awards:a.winners.map(([n,id]) => `${n}: ${get(id).name}`)};
  news("Season", `Season ${season} review is ready. ${S.club.name} finished ${a.place}.`);
};
const reviewCard = r => card(`Season ${r.season} review`, `<p><b>Finished ${r.place}.</b> ${r.verdict} Champion: ${esc(r.champion)}. ${r.qualified ? "Qualified for continental football." : "No continental place."}</p>
  <p>Biggest improvers: ${r.improvers.map(([n,d]) => `${esc(n)} +${d}`).join(", ") || "none"}</p><p>Best signing: ${esc(r.best || "none")}</p><p>${r.awards.map(esc).join("<br>")}</p>`);
const baseHome = views.dashboard[1];
views.dashboard[1] = () => baseHome() + (S.review && !live ? reviewCard(S.review) : "");
views.news = ["News", () => {
  const cats = ["All","Transfers","Promotions","Performance","Praise","Criticism","Pundits","Season"], cat = ui.news || "All";
  return header("News","From your save") + `<div class="chips">${cats.map(c => `<button class="${c === cat ? "" : "secondary"}" onclick="setUI('news','${c}')">${c}</button>`).join("")}</div>` +
    card("", (S.feed || []).filter(n => cat === "All" || n.cat === cat).map(n => `<div class="news"><b>${n.cat}</b> <span class="muted">${n.when}</span><br>${esc(n.text)}</div>`).join("") || "<p class='muted'>No stories yet. Play a week.</p>");
}];

/* Profile summary and club history */
const baseProfile = playerProfile;
playerProfile = id => {
  const p = get(id), own = S.squad.includes(id), clubs = {};
  p.history.map(h => [h[1],h[2],h[3],h[4]]).concat([[p.club,p.season.apps,p.season.goals,p.season.assists]]).forEach(([c,a,g,s]) => { const t = clubs[c] = clubs[c] || [0,0,0]; t[0] += a; t[1] += g; t[2] += s; });
  clubs[p.originClub] = clubs[p.originClub] || [0,0,0];
  const skills = advOf(p).map(([n,l],i) => `<div class="info-row"><span>${n}: <b>${TIERS[l]}</b> <span class="muted">max ${TIERS[capOf(p,i)]}${sssLocked(p,l) && capOf(p,i) === 8 ? ", SSS needs 82 rating" : ""}</span></span>${own && l < capOf(p,i) ? `<button ${p.sp >= advCost(l) && !sssLocked(p,l) ? "" : "disabled"} onclick="upgradeAdv(${id},${i})">Upgrade (${advCost(l)} pts)</button>` : ""}</div>`).join("");
  return baseProfile(id) + card("Ratings and special skills", `<p>Current <b>${p.ovr}</b> · Potential <b>${p.pot}</b> · ${tierOf(p.pot)}</p>${skills || "<p class='muted'>Special skills need National tier or higher.</p>"}
    ${own ? `<p>Development points: <b>${p.sp || 0}</b></p><button ${p.drill === S.careerWeek || p.injury ? "disabled" : ""} onclick="dailyTraining(${id})">Daily training (+1 pt)</button>` : ""}`)
    + card("Club history", htmlTable(["Club","Apps","Goals","Assists"], Object.entries(clubs).map(([c,v]) => `<tr><td>${esc(c)}</td>${v.map(x => `<td>${x}</td>`).join("")}</tr>`)));
};

/* Stat upgrades: 2 development points for +1, at most 8 per player per season */
const STAT_COST = 2, STAT_LIMIT = 8;
const statUsed = p => p.statSeason === S.club.season ? p.statCount : 0;
const statMax = p => Math.min(99, p.pot + 3);
function upgradeStat(id, key) {
  const p = get(id);
  advOf(p);
  if (!S.squad.includes(id) || live || (p.sp || 0) < STAT_COST || statUsed(p) >= STAT_LIMIT || !(key in p.attrs) || p.attrs[key] >= statMax(p)) return;
  p.sp -= STAT_COST; p.statCount = statUsed(p)+1; p.statSeason = S.club.season;
  p.attrs[key]++; gainXp(p, 6); draw();
}
/* Everyone earns points, so stat upgrades work for players without special skills too */
const trainForSkills = trainWeek;
trainWeek = () => { trainForSkills(); team().forEach(p => { if (!advOf(p).length && !p.injury) p.sp = (p.sp || 0) + 1; }); };

/* Aged 14 or under: never above 69 */
const baseXp = gainXp;
gainXp = (p, xp) => {
  if (ageOf(p) <= 14 && p.baseOvr >= 69) return;
  baseXp(p, xp);
  if (ageOf(p) <= 14 && p.baseOvr > 69) { p.baseOvr = 69; refresh(p); }
};

const baseTraining = views.training[1];
views.training[1] = () => {
  const list = team();
  if (S.profileId !== null || !list.length) return baseTraining();
  const p = list.find(x => x.id === +ui.tp) || list[0], a = advOf(p);
  const skills = a.map(([n,l],i) => `<div class="info-row"><span>${n}: <b>${TIERS[l]}</b> <span class="muted">max ${TIERS[capOf(p,i)]}${sssLocked(p,l) && capOf(p,i) === 8 ? ", SSS needs 82 rating" : ""}</span></span>${l < capOf(p,i) ? `<button ${p.sp >= advCost(l) && !sssLocked(p,l) ? "" : "disabled"} onclick="upgradeAdv(${p.id},${i})">Upgrade (${advCost(l)} pts)</button>` : "<b>Max</b>"}</div>`).join("") || "<p class='muted'>Needs National tier or higher.</p>";
  const stats = Object.entries(p.attrs).filter(([k]) => p.pos === "GK" || !GK_ATTRS.includes(k)).map(([k,v]) => `<div class="info-row"><span>${k}: <b>${v}</b></span><button ${p.sp >= STAT_COST && statUsed(p) < STAT_LIMIT && v < statMax(p) ? "" : "disabled"} onclick="upgradeStat(${p.id},'${k}')">+1</button></div>`).join("");
  return header("Training", "Position shift, daily training, special skills and stats") +
    card("Player", `<select aria-label="Player" onchange="setUI('tp',this.value)">${list.map(x => `<option value="${x.id}" ${x === p ? "selected" : ""}>${esc(x.name)} (${x.pos} ${x.ovr}/${x.pot})</option>`).join("")}</select><p>Development points: <b>${p.sp || 0}</b></p><button ${p.drill === S.careerWeek || p.injury ? "disabled" : ""} onclick="dailyTraining(${p.id})">Daily training</button>`) +
    card("Position shift and skill programs", developPanel(p)) + card("Advanced skills", skills) +
    card(`Stats update (${STAT_LIMIT - statUsed(p)} left this season, ${STAT_COST} pts each)`, stats) + baseTraining();
};

/* Playing style and market filters */
const STYLE_NAMES = {shoot:"Finisher", create:"Playmaker", carry:"Dribbler", defend:"Ball Winner", body:"Athlete", keep:"Shot Stopper"};
function styleOf(p) {
  if (p.pos === "GK") return STYLE_NAMES.keep;
  const first = Object.keys(p.skills)[0], cat = Object.keys(SKILL_CATS).find(c => SKILL_CATS[c].includes(first));
  return STYLE_NAMES[cat] || "All-rounder";
}
const baseList = marketList;
marketList = () => baseList().filter(p => (!ui.style || ui.style === "All" || styleOf(p) === ui.style) && (!ui.afford || valueOf(p) <= S.club.cash));
const baseMarket = views.market[1];
views.market[1] = () => `<div class="chips"><select aria-label="Playing style" onchange="setUI('style',this.value)">${["All",...Object.values(STYLE_NAMES),"All-rounder"].map(x => `<option ${ui.style === x ? "selected" : ""} value="${x}">${x === "All" ? "All playing styles" : x}</option>`).join("")}</select><label><input type="checkbox" ${ui.afford ? "checked" : ""} onchange="setUI('afford',this.checked)"> Affordable only</label></div>` + baseMarket();
const styledProfile = playerProfile;
playerProfile = id => styledProfile(id) + card("Playing style", `<p><b>${styleOf(get(id))}</b></p>`);

/* Other clubs: promotions at season end */
const reviewedEnd = endSeason;
endSeason = () => {
  const watch = S.players.filter(p => p.status === "Youth" && p.pot >= 88 && !S.squad.includes(p.id));
  reviewedEnd();
  watch.filter(p => p.status === "Senior").slice(0,5).forEach(p => news("Promotions", `${p.club} promote ${p.name} to senior football.`));
};
