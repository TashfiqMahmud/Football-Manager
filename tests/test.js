// Run from the project folder: node tests/test.js
const fs=require("fs"),vm=require("vm"),assert=require("assert");
const el={innerHTML:"",appendChild(){},style:{}};
Object.assign(global,{window:global,addEventListener(){},localStorage:{getItem:()=>null,setItem(){},removeItem(){}},
  document:{getElementById:()=>el,querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},createElement:()=>el,body:el},assert});
const src=["data","logic","ui","features","career"].map(n=>fs.readFileSync(n+".js","utf8")).join("\n");
vm.runInThisContext(src+`
startGame(CLUBS[0][0]); S.club.cash=1e10;
assert(!windowOpen()); while(!windowOpen()) playWeek(false);
const t=marketList()[0]; openTalks(t.id); offerFee(S.talks.ask); if(S.talks) offerTerms(3,1.3);
assert(S.squad.includes(t.id) && myTeamPick().bench.some(p=>p.id===t.id), "transfer");

const lo=team().find(p=>p.pos!=="GK"); leave(lo,"On Loan","X"); lo.birth=S.seasonYear-20; S.loans.push({id:lo.id,back:S.careerWeek+1}); playWeek(false);
assert(lo.status==="Senior" && !S.squad.includes(lo.id), "loan graduation");

const legacy=team()[0], legacySkill=ADV[advGroup(legacy)][0];
legacy.adv=[[legacySkill,5]]; delete legacy.advV;
assert.strictEqual(advOf(legacy).find(([n])=>n===legacySkill)[1],5,"legacy skill preserved");
const RULE={"GOAT":[4,4,6,8],"World-Class":[3,3,5,8],"National":[2,1,3,6]};
S.players.forEach(p=>{const tier=tierOf(p.pot),[n,lo,hi,max]=RULE[tier]||[2,0,2,5]; delete p.adv; const a=advOf(p);
  assert(a.length===n,"slots "+tier); a.forEach(([,l],i)=>assert(l>=lo && l<=Math.min(hi,capOf(p,i)) && capOf(p,i)<=max,"range "+tier));
  if(tier==="GOAT") assert(capOf(p,0)===8 && capOf(p,1)>=7,"GOAT caps"); });
assert.strictEqual(advLevel(legacy,advGroup(legacy)),advOf(legacy).reduce((t,[,l])=>t+l,0)/2,"match skill balance");
const goat=S.players.find(p=>tierOf(p.pot)==="GOAT"), wasInSquad=S.squad.includes(goat.id), oldOvr=goat.ovr, oldSp=goat.sp, oldLevel=goat.adv[0][1];
if(!wasInSquad) S.squad.push(goat.id);
goat.ovr=81; goat.sp=100; goat.adv[0][1]=7; upgradeAdv(goat.id,0);
assert(goat.adv[0][1]===7 && goat.sp===100,"SSS rating lock");
goat.ovr=82; upgradeAdv(goat.id,0);
assert(goat.adv[0][1]===8 && goat.sp===60,"SSS upgrade");
goat.ovr=oldOvr; goat.sp=oldSp; goat.adv[0][1]=oldLevel;
if(!wasInSquad) S.squad.pop();

for(let i=0;i<120;i++) playWeek(false);
assert(S.club.season>1 && S.review, "season review");
assert(S.feed.length>0, "news");

const copy=hydrate(JSON.parse(serialise()));
assert.strictEqual(copy.squad.length,S.squad.length); assert.strictEqual(copy.players.length,S.players.length);
Object.keys(views).forEach(go); openPlayer(S.squad[0]);
const q=team()[0]; q.sp=50; const k=Object.keys(q.attrs)[0]; q.attrs[k]=40; upgradeStat(q.id,k); assert(q.attrs[k]>40 && q.sp===48, "stat upgrade");
const m=team().find(p=>p.pos!=="GK" && !p.program && !p.injury), to=POSITIONS.find(x=>x!=="GK" && !knownPositions(m).includes(x)); m.cooldown=0; S.profileId=null;
team().forEach(p=>p.program=null); startProgram(m.id,"position",to,false); for(let i=0;i<60 && m.program;i++){m.injury=0;S.duty=[];trainWeek();} assert(m.learned.includes(to), "position shift");
ui.tp=S.squad[0]; go("training"); ui.style="Playmaker"; assert(marketList().every(p=>styleOf(p)==="Playmaker"), "style filter"); go("market");
const months=new Set(); for(let i=0;i<51;i++){if(windowOpen())months.add(monthNow()); playWeek(false);} assert.deepStrictEqual([...months].sort(),[0,1,5,6],"windows");
for(let i=0;i<6;i++) hireScout("5"); assert.strictEqual(S.scouts.length,5,"scout limit");
sendScout(0); const tr=S.scouts[0].report.trial, cash=S.club.cash; S.squad.length=Math.min(S.squad.length,30); indexRoster(); signTrial(tr); assert(S.squad.includes(tr) && S.club.cash===cash,"free trial signing");
upgradeClub("stadium"); assert.strictEqual(levelOf("stadium"),1); assert(S.trophies.length>0,"achievements");
const sim=makeSim(S.fixtures[0],false); sim.result(); sim.events.forEach(e=>eventLine(sim,e)); go("scouting"); go("honours"); go("market");
while(windowOpen()) playWeek(false);
S.squad.length=Math.min(S.squad.length,28); indexRoster(); S.club.cash=1e10; S.cooldowns={}; ui.style="All";
const buy=marketList().find(p=>ageOf(p)<=17 && p.pos!=="GK"); openTalks(buy.id); offerFee(S.talks.ask); if(S.talks) offerTerms(3,1.3);
assert(!S.squad.includes(buy.id) && pendingOf(buy.id), "deferred"); while(!windowOpen()) playWeek(false);
assert(S.squad.includes(buy.id) && !pendingOf(buy.id), "arrives when window opens");
buy.injury=0; S.duty=[]; assert(myTeamPick().xi.concat(myTeamPick().bench).some(p=>p&&p.id===buy.id), "in tactics");
ui.slot={type:"xi",i:10}; if(ageOf(buy)<19){putInSlot(buy.id); assert(myTeamPick().xi[10].id===buy.id,"playable");}
buy.drill=null; const sp=buy.sp||0; dailyTraining(buy.id); assert(buy.sp>sp,"trainable");
go("schedule"); go("market");
const summer=marketList().find(p=>!S.squad.includes(p.id)&&p.status==="Youth"&&ageOf(p)<=19);
assert(summer,"summer-window arrival candidate"); summer.birth=S.seasonYear-19;
S.pending=[{id:summer.id,wage:0,years:0,fee:0}]; S.week=S.calendar.length; playWeek(false);
assert(summer.status==="Senior"&&!S.squad.includes(summer.id)&&!pendingOf(summer.id),"summer arrival before season rollover");
console.log("All tests passed");`);
