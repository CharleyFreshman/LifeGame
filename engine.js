'use strict';
/* LifeSim 0.9: deterministic, auditable, simultaneous strategic encounters. */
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
  const pairs=[];
  for(let i=0;i<18;i++)for(let j=i+1;j<18;j++){
    const a=A[i],b=A[j],k=key(a,b),r=rng(hash(k)),strong=special.has(k);
    pairs.push({a,b,key:k,mechanism:meanings[pairs.length],
      gain:+(strong?.82+r()*.15:.18+r()*.42).toFixed(3),
      score:+(strong?.80+r()*.18:.22+r()*.40).toFixed(3)});
  }
  const pairMap=new Map(pairs.map(p=>[p.key,p]));
  const blankTalent=()=>Object.fromEntries(A.map(a=>[a,0]));
  const normalizeTalent=t=>Object.fromEntries(A.map(a=>[a,Math.max(0,Math.floor(Number(t?.[a])||0))]));
  const order=t=>A.slice().sort((a,b)=>t[b]-t[a]||A.indexOf(a)-A.indexOf(b));
  function createPlayer(name,talent,r){
    const t=normalizeTalent(talent);
    // Birth state: common starting point; small individual variation, no adult knowledge at age 0.
    const startingLevels = {
      '长寿':20,'外表':20,'健康':20,'精力':20,'智力':20,'知识':2,
      '创造':12,'审美':12,'性格':16,'意志':12,'情绪':18,'适应':15,
      '技能':2,'表达':5,'社交':8,'财富':10,'人脉':5,'学历':0
    };
    const stats=Object.fromEntries(A.map(a=>[a,clamp(startingLevels[a]+normal(r)*1.2)]));
    const sigma=C.lifespan.logSigma,mu=Math.log(C.lifespan.mean)-sigma*sigma/2;
    return {name,talent:t,primary:order(t).slice(0,6),secondary:order(t).slice(6),stats,
      baseLife:Math.exp(mu+sigma*normal(r)),age:0,score:0,alive:true,history:[], reasons:[]};
  }
  function lifespan(p){let y=p.baseLife;for(const [a,v] of Object.entries(C.lifespan.effects))y+=v*(p.stats[a]-C.lifespan.reference);return clamp(y,C.lifespan.min,C.lifespan.max);}
  function addStat(p,a,d){const total=A.reduce((s,x)=>s+p.talent[x],0);p.stats[a]=clamp(p.stats[a]+(d>0?d*(1+(total?p.talent[a]/total:0)):d));}
  // Transparent: baseline is arithmetic mean; synergy rewards the weaker attribute.
  function strength(p,pair,kind='score'){
    const x=p.stats[pair.a],y=p.stats[pair.b],c=kind==='gain'?pair.gain:pair.score;
    return (x+y)/2+c*Math.min(x,y)/2;
  }
  function percentile(p,players,pair){const rivals=players.filter(x=>x!==p&&x.alive);if(!rivals.length)return .5;const s=strength(p,pair);return rivals.reduce((n,x)=>n+(strength(x,pair)<s?1:strength(x,pair)===s?.5:0),0)/rivals.length;}
  function choices(p,r){const out=[],seen=new Set();while(out.length<3){const a=p.primary[Math.floor(r()*6)],b=p.secondary[Math.floor(r()*12)],pair=pairMap.get(key(a,b));if(!seen.has(pair.key)){seen.add(pair.key);out.push(pair);}}return out;}
  function schedule(){const out=[];for(let y=0;y<=125;y++){if(y%10===0)out.push({year:y,type:'gain'});if(y>=5&&y%10===5)out.push({year:y,type:'boost'});if(y>=10&&y%10===0)out.push({year:y,type:'score'});}return out;}
  // Five broad opportunity arenas, intentionally explicit and editable.
  const domains=[0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4];
  function arena(pair){const a=domains[A.indexOf(pair.a)],b=domains[A.indexOf(pair.b)];return a===b?a:Math.min(a,b);}
  function relationship(a,b){const da=arena(a),db=arena(b);return da===db?'竞争':Math.abs(da-db)===1?'合作':'独立';}
  function evaluate(p,pair,kind,other,otherPair){
    const coefficient=kind==='gain'?pair.gain:pair.score;
    const own=strength(p,pair,kind);
    const relation=other&&otherPair?relationship(pair,otherPair):'独立';
    const rival=other&&otherPair?strength(other,otherPair,kind):0;
    // A shared limited opportunity: relative advantage determines who receives bonus.
    const contest=relation==='竞争'?(own>rival?3:own<rival?-3:0):0;
    const social=relation==='合作'?2:relation==='独立'?0:0;
    const baseline=kind==='boost'?10:kind==='score'?2:1;
    const synergy=kind==='boost'?0:kind==='score'?6*coefficient:3*coefficient;
    const ability=kind==='boost'?0:kind==='score'?own/25:own/50;
    const total=baseline+synergy+ability+contest+social;
    return {baseline,synergy,ability,contest,social,total,relation,own,rival,coefficient};
  }
  function apply(p,pair,type,out){
    if(type==='score')p.score+=out.total;
    else if(type==='boost'){addStat(p,pair.a,10);addStat(p,pair.b,10);}
    else {addStat(p,pair.a,out.total);addStat(p,pair.b,out.total);}
    p.history.push({year:p.age,type,pair,detail:out,delta:out.total});
  }
  function createGame(talents,seed=42,npcCount=0){const r=rng(seed),players=talents.map((t,i)=>createPlayer(`玩家${i+1}`,t,r));for(let i=0;i<npcCount;i++){const t=blankTalent();for(let j=0;j<C.initialTalent;j++)t[A[Math.floor(r()*18)]]++;players.push(createPlayer(`NPC ${i+1}`,t,r));}return {players,r,events:schedule(),index:0,event:null,turn:0,offers:[],offersByPlayer:{},pending:{},done:false,log:[],duel:talents.length===2};}
  function nextEvent(g){while(g.index<g.events.length){const e=g.events[g.index++];for(const p of g.players)if(p.alive){if(e.year>=lifespan(p)){p.age=lifespan(p);p.alive=false;g.log.push(`${p.name}于${p.age.toFixed(1)}岁结束人生`);}else p.age=e.year;}if(!g.players.some(p=>p.alive)){g.done=true;g.event=null;return;}g.event=e;g.pending={};g.offersByPlayer={};for(let i=0;i<g.players.length;i++)if(g.players[i].alive)g.offersByPlayer[i]=choices(g.players[i],g.r);g.turn=0;setupTurn(g);return;}g.done=true;g.event=null;}
  function setupTurn(g){while(g.turn<g.players.length&&(!g.players[g.turn].alive||g.pending[g.turn]!==undefined))g.turn++;if(g.turn>=g.players.length){settle(g);return;}g.offers=g.offersByPlayer[g.turn];}
  // Explain the social meaning of the chosen pair, not the player's private motive.
  // All 153 pair meanings are authored in meanings.js and are <=10 characters.
  function decisionReason(player, pair, type) {
    return pair.mechanism;
  }
  function select(g,index,reason=''){if(g.done||!g.event||!g.offers[index])return null;const i=g.turn;g.pending[i]=index;const pair=g.offersByPlayer[i][index];
    const generated=decisionReason(g.players[i],pair,g.event.type);
    g.players[i].reasons.push({year:g.event.year,reason:generated});g.turn++;setupTurn(g);return {submitted:true};}
  function settle(g){const type=g.event.type,year=g.event.year;const active=Object.keys(g.pending).map(Number);const outcomes=[];
    for(const i of active){const p=g.players[i],pair=g.offersByPlayer[i][g.pending[i]];
      // Duel: each player's submitted option affects the other. NPC: next active opponent.
      const rivals=active.filter(j=>j!==i),j=rivals.length?rivals[(i+year)%rivals.length]:null;
      const other=j===null?null:g.players[j],otherPair=j===null?null:g.offersByPlayer[j][g.pending[j]];
      outcomes.push({p,pair,out:evaluate(p,pair,type,other,otherPair)});
    }
    for(const {p,pair,out} of outcomes){apply(p,pair,type,out);g.log.push(`${year}岁 ${p.name} ${pair.a}×${pair.b} [${out.relation}]：基础${out.baseline.toFixed(1)} + 协同${out.synergy.toFixed(1)} + 能力${out.ability.toFixed(1)} + 博弈${(out.contest+out.social).toFixed(1)} = ${out.total.toFixed(2)}`);}
    g.event=null;nextEvent(g);
  }
  function autoChoice(p,options,type,players=[]){return options.map((pair,index)=>({index,value:evaluate(p,pair,type,null,null).total})).sort((a,b)=>b.value-a.value||a.index-b.index)[0].index;}
  function playNPCs(g){while(!g.done&&g.event&&g.players[g.turn]?.name.startsWith('NPC')){const p=g.players[g.turn];select(g,autoChoice(p,g.offers,g.event.type,g.players),'争取当前收益');}}
  return {A,pairs,blankTalent,normalizeTalent,createGame,choices,select,nextEvent,playNPCs,autoChoice,decisionReason,lifespan,strength,percentile,evaluate,relationship,rng};
})();
