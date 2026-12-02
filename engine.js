'use strict';
/* LifeSim 1.9: deterministic, auditable, simultaneous strategic encounters. */
window.LifeEngine = (() => {
  const C=window.LifeConfig, A=C.attributes;
  const clamp=(v,l=0,h=100)=>Math.max(l,Math.min(h,v));
  const key=(a,b)=>[a,b].sort().join('|');
  const hash=s=>{let h=2166136261;for(const ch of s){h^=ch.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;};
  const rng=seed=>{let s=seed>>>0;return ()=>{s=(s+0x6D2B79F5)>>>0;let x=s;x=Math.imul(x^(x>>>15),x|1);x^=x+Math.imul(x^(x>>>7),x|61);return ((x^(x>>>14))>>>0)/4294967296;};};
  const normal=r=>Math.sqrt(-2*Math.log(Math.max(1e-12,r())))*Math.cos(2*Math.PI*r());
  const special=new Map(C.strongPairs.map(([a,b,m])=>[key(a,b),m]));
  const meanings=window.LifePairMeanings;
  if (!meanings || meanings.length !== 153) throw new Error("153条交互意义缺失");
  // Fixed, auditable social complementarity: strong named mechanisms receive 0.50.
  // Remaining pairs are classified by shared social functions, never by random draws.
  // Coefficients are multiples of 0.05 and identical across games.
  const domains = {
  '健康': [
    '生理'
  ],
  '体能': [
    '生理',
    '执行'
  ],
  '外表': [
    '形象',
    '社会'
  ],
  '智力': [
    '认知'
  ],
  '适应': [
    '执行',
    '认知'
  ],
  '创意': [
    '认知',
    '创新'
  ],
  '知识': [
    '认知',
    '教育'
  ],
  '技能': [
    '执行',
    '教育'
  ],
  '阅历': [
    '经验',
    '社会'
  ],
  '自律': [
    '执行',
    '情绪'
  ],
  '韧性': [
    '生理',
    '情绪'
  ],
  '情绪': [
    '情绪',
    '社会'
  ],
  '表达': [
    '社会',
    '教育'
  ],
  '社交': [
    '社会'
  ],
  '人脉': [
    '社会',
    '资源'
  ],
  '财富': [
    '资源'
  ],
  '地位': [
    '资源',
    '社会'
  ],
  '信誉': [
    '社会',
    '资源'
  ]
};
  const pairs=[];
  for(let i=0;i<A.length;i++)for(let j=i+1;j<A.length;j++){
    const a=A[i],b=A[j],k=key(a,b);
    const overlap=domains[a].filter(d=>domains[b].includes(d)).length;
    
    const synergy=special.has(k)?0.50:overlap>=1?0.35:0.20;
    pairs.push({a,b,key:k,mechanism:meanings[pairs.length],gain:synergy,score:synergy});
  }
  const pairMap=new Map(pairs.map(p=>[p.key,p]));
  const blankTalent=()=>Object.fromEntries(A.map(a=>[a,0]));
  const evenTalent=(points)=>{const t=blankTalent();for(let n=0;n<points;n++)t[A[n%A.length]]++;return t;};
  const randomTalent=(points)=>{const t=blankTalent();for(let n=0;n<points;n++)t[A[Math.floor(Math.random()*A.length)]]++;return t;};
  const normalizeTalent=t=>Object.fromEntries(A.map(a=>[a,Math.max(0,Math.floor(Number(t?.[a])||0))]));
  const order=t=>A.slice().sort((a,b)=>t[b]-t[a]||A.indexOf(a)-A.indexOf(b));
  function createPlayer(name,talent,r){
    const t=normalizeTalent(talent);
    // Every attribute starts at 10, modified only by its share of allocated talent.
    // Talent shares sum to 1; unallocated points do not inflate the multiplier.
    const allocated = A.reduce((sum, a) => sum + t[a], 0);
    const stats = Object.fromEntries(A.map(a => [
      a, clamp(10 * (1 + (allocated ? t[a] / allocated : 0)))
    ]));
    const sigma=C.lifespan.logSigma,mu=Math.log(C.lifespan.mean)-sigma*sigma/2;
    // Single deterministic order shared with the talent UI: talent desc, then attribute index.
    const ranked = A.slice().sort((a,b) => t[b]-t[a] || A.indexOf(a)-A.indexOf(b));
    return {name,talent:t,primary:ranked.slice(0,6),secondary:ranked.slice(6),stats,
      baseLife:Math.exp(mu+sigma*normal(r)),age:0,score:0,scored:0,alive:true,history:[], reasons:[]};
  }
  function lifespan(p){let y=p.baseLife;for(const [a,v] of Object.entries(C.lifespan.effects))y+=v*(p.stats[a]-C.lifespan.reference);return clamp(y,C.lifespan.min,C.lifespan.max);}
  function addStat(p,a,d){const total=A.reduce((s,x)=>s+p.talent[x],0);p.stats[a]=clamp(p.stats[a]+(d>0?d*(1+(total?p.talent[a]/total:0)):d));}
  // S is absolute ability. C is separate: it affects yields, not S.
  function strength(p,pair){
    const a=p.stats[pair.a],b=p.stats[pair.b],m=C.model;
    return m.main*a+m.secondary*b+m.complement*Math.sqrt(a*b);
  }
  function rank(p,players,pair){
    const own=strength(p,pair);
    return 1+players.filter(q=>q!==p&&q.alive&&strength(q,pair)>own+1e-9).length;
  }
  function sample(pool,count,r){const items=pool.slice();for(let i=items.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[items[i],items[j]]=[items[j],items[i]];}return items.slice(0,count);}
  function refreshGroups(p){
    const ordered=A.slice().sort((a,b)=>p.stats[b]-p.stats[a] || p.talent[b]-p.talent[a] || A.indexOf(a)-A.indexOf(b));
    p.primary=ordered.slice(0,6);p.secondary=ordered.slice(6);
  }
  function choices(p,r){return {mains:sample(p.primary,2,r),seconds:sample(p.secondary,4,r)};}
  function compose(offer,main,secondary){if(!offer||!offer.mains.includes(main)||!offer.seconds.includes(secondary))return null;const pair=pairMap.get(key(main,secondary));return {...pair,a:main,b:secondary};}
  function schedule(){
    const out=[];
    for(let year=0;year<=120;year+=5){
      out.push({year,type:year%10===0?'gain':'boost'});
    }
    return out;
  }
  // Six mutually exclusive social relationships, with exact matching first.
  function relationship(a,b){
    if(a.a===b.a && a.b===b.b)return '强竞争';
    if(a.a===b.a)return '竞争';
    if(a.b===b.b)return '协作';
    if(a.a===b.b && a.b===b.a)return '强互补';
    if(a.a===b.b || a.b===b.a)return '互补';
    return '独立';
  }
  // 竞争类零和转移：组合 S 高者 +x，低者 −x；强竞争更稀有，幅度翻倍。
  const CONTEST_WEIGHTS=Object.freeze({'强竞争':.60,'竞争':.30});
  const RELATION_WEIGHTS=Object.freeze({'协作':.20,'互补':.10,'强互补':.30,'独立':0});
  function contestModifier(p,pair,q,qpair,weight){
    const diff=strength(p,pair)-strength(q,qpair);
    const sign=diff>1e-9?1:diff<-1e-9?-1:(average(p)-average(q)>1e-9?1:average(p)-average(q)<-1e-9?-1:0);
    return sign*weight;
  }
  function pairModifier(p,pair,q,qpair){
    const relation=relationship(pair,qpair);
    return {relation,modifier:CONTEST_WEIGHTS[relation]!==undefined?contestModifier(p,pair,q,qpair,CONTEST_WEIGHTS[relation]):RELATION_WEIGHTS[relation]};
  }
  function groupModifier(p,pair,opponents){
    const contacts=[];
    for(const {player,choice} of opponents){
      const edge=pairModifier(p,pair,player,choice);
      if(edge.relation!=='独立')contacts.push({...edge,player:player.name});
    }
    // Average per opponent: no population-size inflation, zero when all independent.
    const modifier=opponents.length?contacts.reduce((v,e)=>v+e.modifier,0)/opponents.length:0;
    return {modifier,contacts};
  }
  function evaluate(p,pair,kind,opponents=[],players=[p]){
    const own=strength(p,pair);
    const position=opponents.length ? 1+opponents.filter(x=>strength(x.player,x.choice)>own+1e-9).length : rank(p,players,pair);
    const coefficient=pair.score;
    const group=groupModifier(p,pair,opponents);
    const population=opponents.length ? opponents.length+1 : players.filter(x=>x.alive).length;
    const rankMultiplier=population<=1?1:1.25-0.5*(position-1)/(population-1);
    const allocated=A.reduce((v,x)=>v+p.talent[x],0)||1;
    const selectedTalent=(p.talent[pair.a]+p.talent[pair.b])/allocated;
    const base=6*(1+selectedTalent/2);
    const baseTotal=base*(1+coefficient)*rankMultiplier;
    const total=baseTotal*(1+group.modifier);
    return {own,base,selectedTalent,rank:position,rankMultiplier,coefficient,baseline:baseTotal,
      baseTotal,social:total-baseTotal,total,modifier:group.modifier,contacts:group.contacts,
      relation:group.contacts.length?'群体交互':'独立'};
  }
  function apply(p,pair,type,out){
    p.score+=out.total;
    p.scored=(p.scored||0)+1;
    // Gain = Q, already includes the selected talent share; never apply talent twice.
    // Boost retains its independent base and per-attribute talent bonus.
    const amount=type==='boost'?8.2:out.total;
    const beforeA=p.stats[pair.a],beforeB=p.stats[pair.b];
    if(type==='gain'){p.stats[pair.a]=clamp(p.stats[pair.a]+amount);p.stats[pair.b]=clamp(p.stats[pair.b]+amount);}else{addStat(p,pair.a,amount);addStat(p,pair.b,amount);}
    const dA=p.stats[pair.a]-beforeA,dB=p.stats[pair.b]-beforeB;
    p.history.push({year:p.age,type,pair,detail:out,delta:out.total});
    return {dA,dB};
  }
  function average(p){return p.scored?p.score/p.scored:0;}
  function lifeScore(p){return average(p)*100;}
  function finalRank(p,players){return 1+players.filter(q=>lifeScore(q)>lifeScore(p)+1e-9).length;}
  function createGame(talents,seed=42,npcCount=0){const r=rng(seed),players=talents.map((t,i)=>createPlayer(`玩家${i+1}`,t,r));for(let i=0;i<npcCount;i++){const t=blankTalent();for(let j=0;j<C.initialTalent;j++)t[A[Math.floor(r()*18)]]++;players.push(createPlayer(`NPC ${i+1}`,t,r));}return {players,r,events:schedule(),index:0,event:null,turn:0,offers:[],offersByPlayer:{},pending:{},done:false,log:[],duel:talents.length===2};}
  function nextEvent(g){while(g.index<g.events.length){const e=g.events[g.index++];for(const p of g.players)if(p.alive){if(e.year>=lifespan(p)){p.age=lifespan(p);p.alive=false;g.log.push(`${p.name} · ${p.age.toFixed(0)}岁，人生落幕`);}else p.age=e.year;}if(!g.players.some(p=>p.alive)){g.done=true;g.event=null;return;}g.event=e;g.pending={};g.offersByPlayer={};for(const p of g.players)if(p.alive)refreshGroups(p);for(let i=0;i<g.players.length;i++)if(g.players[i].alive)g.offersByPlayer[i]=choices(g.players[i],g.r);g.turn=0;setupTurn(g);return;}g.done=true;g.event=null;}
  function setupTurn(g){while(g.turn<g.players.length&&(!g.players[g.turn].alive||g.pending[g.turn]!==undefined))g.turn++;if(g.turn>=g.players.length){settle(g);return;}g.offers=g.offersByPlayer[g.turn];}
  // Explain the social meaning of the chosen pair, not the player's private motive.
  // All 153 pair meanings are authored in meanings.js and are <=15 characters.
  function decisionReason(player, pair, type) {
    return pair.mechanism;
  }
  function select(g,main,secondary){if(g.done||!g.event)return null;const i=g.turn;const pair=compose(g.offersByPlayer[i],main,secondary);if(!pair)return null;g.pending[i]=pair;
    const generated=decisionReason(g.players[i],pair,g.event.type);
    g.players[i].reasons.push({year:g.event.year,reason:generated});g.turn++;setupTurn(g);return {submitted:true,meaning:generated};}
  function settle(g){
    const type=g.event.type,year=g.event.year;
    const active=Object.keys(g.pending).map(Number);
    // Freeze all choices and pre-event statistics before calculating results.
    const submitted=active.map(i=>({index:i,player:g.players[i],choice:g.pending[i]}));
    const outcomes=submitted.map(({index,player,choice})=>{
      const opponents=submitted.filter(x=>x.index!==index);
      return {p:player,pair:choice,out:evaluate(player,choice,type,opponents,submitted.map(x=>x.player))};
    });
    for(const {p,pair,out} of outcomes){
      const grown=apply(p,pair,type,out);
      const relation=out.contacts.length ? out.contacts.map(x=>x.relation).filter((x,i,a)=>a.indexOf(x)===i).join('&') : '独立';
      const sign=out.total>=0?'+':'';
      g.log.push(`${year===0?'出生':year+'岁'} · ${p.name}｜${pair.a}×${pair.b} ${sign}${out.total.toFixed(1)}分 · 第(${out.rank}/${submitted.length})名 · 基数${out.base.toFixed(1)} × 协同${(1+out.coefficient).toFixed(2)} × 排名${out.rankMultiplier.toFixed(2)} × ${relation}${(1+out.modifier).toFixed(2)} = ${out.total.toFixed(2)}分｜成长 ${pair.a}+${grown.dA.toFixed(1)} ${pair.b}+${grown.dB.toFixed(1)}`);
    }
    g.event=null;nextEvent(g);
  }
  // Decision policy has access only to own stats, own offer, own history and
  // publicly settled historical counts. No opponents' stats or pending moves.
  function autoChoice(p,offer,type,publicCounts=null,difficulty='low'){
    const options=offer.mains.flatMap(a=>offer.seconds.map(b=>compose(offer,a,b)));
    const history=publicCounts||{main:{},secondary:{}};
    const scored=options.map(pair=>{
      const ability=strength(p,pair);
      const room=(200-p.stats[pair.a]-p.stats[pair.b])/200;
      const novelty=1/(1+(history.main[pair.a]||0)+(history.secondary[pair.b]||0));
      // Score-oriented NPC with a modest growth/novelty preference.
      // Only own stats, own offer and settled public counts are available.
      const totalTalent=A.reduce((v,a)=>v+p.talent[a],0)||1;
      const talentShare=(p.talent[pair.a]+p.talent[pair.b])/totalTalent;
      const scoreProxy=(1+talentShare/2)*(1+pair.score);
      // NPC难度
      const expectedRank=0.3+1.4*Math.min(1,ability/40);
      const abilityTerm=ability/40;
      const value=difficulty==='high' ? scoreProxy*expectedRank :
        difficulty==='medium' ? 0.85*scoreProxy+0.10*abilityTerm+0.05*room :
        0.40*scoreProxy+0.25*ability/100+0.25*room+0.10*novelty;
      return {pair,value};
    });
    scored.sort((a,b)=>b.value-a.value||a.pair.a.localeCompare(b.pair.a,'zh')||a.pair.b.localeCompare(b.pair.b,'zh'));
    return scored[0].pair;
  }
  function historyCounts(g){const main={},secondary={};for(const p of g.players)for(const h of p.history){main[h.pair.a]=(main[h.pair.a]||0)+1;secondary[h.pair.b]=(secondary[h.pair.b]||0)+1;}return {main,secondary};}
  function playNPCs(g){while(!g.done&&g.event&&g.players[g.turn]?.name.startsWith('NPC')){const p=g.players[g.turn];const pick=autoChoice(p,g.offers,g.event.type,historyCounts(g),g.npcDifficulty||'low');select(g,pick.a,pick.b);}}
  return {lifeScore,finalRank,RELATION_WEIGHTS,CONTEST_WEIGHTS,pairModifier,groupModifier,A,pairs,blankTalent,evenTalent,randomTalent,normalizeTalent,createGame,refreshGroups,choices,compose,historyCounts,select,nextEvent,playNPCs,autoChoice,decisionReason,lifespan,strength,rank,average,evaluate,relationship,rng};
})();
