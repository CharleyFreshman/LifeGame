'use strict';
/* Deterministic simulation. The only sources of randomness are seeded RNGs.
   All 153 coefficients are generated once from the config, and can be exported. */
window.LifeEngine = (() => {
  const C = window.LifeConfig;
  const A = C.attributes;
  const clamp = (v, lo=0, hi=100) => Math.max(lo, Math.min(hi, v));
  const sigmoid = x => 1 / (1 + Math.exp(-x));
  const key = (a,b) => [a,b].sort().join('|');
  function hash(s) {
    let h=2166136261;
    for(const ch of s){ h^=ch.charCodeAt(0); h=Math.imul(h,16777619); }
    return h>>>0;
  }
  function rng(seed) {
    let s=seed>>>0;
    return () => {
      s=(s+0x6D2B79F5)>>>0;
      let x=s; x=Math.imul(x^(x>>>15),x|1);
      x^=x+Math.imul(x^(x>>>7),x|61);
      return ((x^(x>>>14))>>>0)/4294967296;
    };
  }
  function normal(r) {
    return Math.sqrt(-2*Math.log(Math.max(r(),1e-12)))*Math.cos(2*Math.PI*r());
  }
  const special = new Map(C.strongPairs.map(([a,b,label]) => [key(a,b),label]));
  const pairs = [];
  for(let i=0;i<A.length;i++) for(let j=i+1;j<A.length;j++) {
    const a=A[i], b=A[j], k=key(a,b), r=rng(hash(k));
    const strong=special.has(k);
    pairs.push({a,b,key:k,mechanism:special.get(k)||'情境互补',
      gain: +(strong ? 0.82+r()*0.15 : 0.18+r()*0.42).toFixed(3),
      score:+(strong ? 0.80+r()*0.18 : 0.22+r()*0.40).toFixed(3)});
  }
  const pairMap = new Map(pairs.map(p=>[p.key,p]));
  const blankTalent = () => Object.fromEntries(A.map(a=>[a,0]));
  function normalizeTalent(raw) {
    const t=blankTalent();
    for(const a of A) t[a]=Math.max(0,Math.floor(Number(raw?.[a])||0));
    return t;
  }
  function order(t) {
    return A.slice().sort((a,b)=>t[b]-t[a]||A.indexOf(a)-A.indexOf(b));
  }
  function createPlayer(name,talent,r) {
    const t=normalizeTalent(talent);
    const stats=Object.fromEntries(A.map(a=>[a,clamp(30+normal(r)*6)]));
    stats['财富']=clamp(20+normal(r)*6);
    stats['学历']=clamp(10+normal(r)*5);
    const sigma=C.lifespan.logSigma;
    const mu=Math.log(C.lifespan.mean)-sigma*sigma/2;
    const baseLife=Math.exp(mu+sigma*normal(r));
    return {name,talent:t,primary:order(t).slice(0,6),secondary:order(t).slice(6),
      stats,baseLife,age:0,score:0,alive:true,history:[]};
  }
  function lifespan(p) {
    const L=C.lifespan;
    let years=p.baseLife;
    for(const [a,coef] of Object.entries(L.effects))
      years+=coef*(p.stats[a]-L.reference);
    return clamp(years,L.min,L.max);
  }
  function addStat(p,a,baseChange) {
    const total=A.reduce((s,x)=>s+p.talent[x],0);
    const weight=total>0?p.talent[a]/total:0;
    p.stats[a]=clamp(p.stats[a]+baseChange*(baseChange>0?1+weight:1));
  }
  function strength(p,pair) {
    const x=p.stats[pair.a],y=p.stats[pair.b];
    // Absolute 0..100 attribute strength. Percentile is computed separately.
    return 0.4*(x+y)+0.2*Math.sqrt(x*y);
  }
  function percentile(p,players,pair) {
    const others=players.filter(x=>x!==p&&x.alive);
    if(!others.length)return 0.5;
    const s=strength(p,pair);
    return others.reduce((n,x)=>n+(strength(x,pair)<s?1:strength(x,pair)===s?0.5:0),0)/others.length;
  }
  function choices(p,r) {
    const out=[], seen=new Set();
    while(out.length<3) {
      const a=p.primary[Math.floor(r()*p.primary.length)];
      const b=p.secondary[Math.floor(r()*p.secondary.length)];
      const pair=pairMap.get(key(a,b));
      if(!seen.has(pair.key)){seen.add(pair.key);out.push(pair);}
    }
    return out;
  }
  function schedule(maxYear=125) {
    const out=[];
    for(let year=0;year<=maxYear;year++) {
      if(year%10===0)out.push({year,type:'gain'});
      if(year>=5&&(year-5)%10===0)out.push({year,type:'boost'});
      if(year>=10&&year%10===0)out.push({year,type:'score'});
    }
    return out;
  }
  function resolve(p,pair,type,players,r) {
    if(type==='boost') {
      addStat(p,pair.a,10);addStat(p,pair.b,10);
      return {type,pair,delta:20,success:true,mode:'growth'};
    }
    const opponents=players.filter(x=>x!==p&&x.alive);
    const other=opponents.length?opponents[Math.floor(r()*opponents.length)]:null;
    const mode=other&&r()<0.5?'1v1':'1vN';
    const pct=percentile(p,players,pair);
    const difference=other?(strength(p,pair)-strength(other,pair))/C.interaction.strengthScale:0;
    const relative=2*(pct-0.5);
    // Percentile is deliberately only a minor component. High synergy coefficients
    // influence payoff, while strength and opponent affect chance of success.
    const rankWeight=type==='score'?C.interaction.scoreRankWeight:C.interaction.gainRankWeight;
    const advantage=(mode==='1v1'?difference:relative)+rankWeight*relative;
    const chance=clamp(sigmoid(advantage),C.interaction.probabilityFloor,C.interaction.probabilityCeiling);
    const success=r()<chance;
    const coefficient=type==='score'?pair.score:pair.gain;
    const magnitude=(type==='score'?C.interaction.scoreScale:C.interaction.gainScale)
      *coefficient*(0.75+0.5*r());
    const delta=magnitude*(success?1:C.interaction.failureMultiplier);
    if(type==='score')p.score+=delta;
    else {addStat(p,pair.a,delta);addStat(p,pair.b,delta*0.75);}
    return {type,pair,mode,success,chance,delta,coefficient,pct,
      opponent:mode==='1v1'?other?.name:null};
  }
  function autoChoice(p, options, type, players=[]) {
    // Estimate expected event payoff, including failure loss.
    // This is a deterministic NPC / fast-forward heuristic, not an optimal policy.
    const I = C.interaction;
    const scored = options.map((pair, index) => {
      const own = strength(p, pair);
      const rivals = players.filter(x => x !== p && x.alive);
      const rivalMean = rivals.length
        ? rivals.reduce((sum, x) => sum + strength(x, pair), 0) / rivals.length
        : 50;
      const rank = rivals.length ? percentile(p, players, pair) : 0.5;
      const relative = 2 * (rank - 0.5);
      const weight = type === 'score' ? I.scoreRankWeight : I.gainRankWeight;
      const oneVsOne = (own - rivalMean) / I.strengthScale + weight * relative;
      const oneVsMany = relative * (1 + weight);
      const probability = 0.5 * (
        clamp(sigmoid(oneVsOne), I.probabilityFloor, I.probabilityCeiling) +
        clamp(sigmoid(oneVsMany), I.probabilityFloor, I.probabilityCeiling)
      );
      const coefficient = type === 'score' ? pair.score : pair.gain;
      const expected = type === 'boost'
        ? 20 + 10 * (p.talent[pair.a] + p.talent[pair.b]) /
          Math.max(1, A.reduce((sum, a) => sum + p.talent[a], 0))
        : coefficient * (probability + (1-probability)*I.failureMultiplier);
      return {index, expected};
    });
    scored.sort((a,b) => b.expected-a.expected || a.index-b.index);
    return scored[0].index;
  }
  function createGame(talents,seed=42,npcCount=0) {
    const r=rng(seed);
    const players=talents.map((t,i)=>createPlayer(i===0?'玩家1':`玩家${i+1}`,t,r));
    for(let i=0;i<npcCount;i++) {
      const t=blankTalent();
      for(let j=0;j<C.initialTalent;j++)t[A[Math.floor(r()*A.length)]]++;
      players.push(createPlayer(`NPC ${i+1}`,t,r));
    }
    return {players,r,events:schedule(),index:0,event:null,turn:0,offers:[],done:false,log:[]};
  }
  function nextEvent(g) {
    while(g.index<g.events.length) {
      const event=g.events[g.index++];
      for(const p of g.players) if(p.alive) {
        if(event.year>=lifespan(p)) {
          p.age=lifespan(p);p.alive=false;
          g.log.push(`${p.name} 于 ${p.age.toFixed(1)} 岁结束人生`);
        } else p.age=event.year;
      }
      if(!g.players.some(p=>p.alive)){g.done=true;g.event=null;return;}
      g.event=event;
      g.turn=0;
      return setupTurn(g);
    }
    g.done=true;g.event=null;
  }
  function setupTurn(g) {
    while(g.turn<g.players.length&&!g.players[g.turn].alive)g.turn++;
    if(g.turn>=g.players.length){g.event=null;return nextEvent(g);}
    // Stable offers: generated exactly once per turn, never during rendering.
    g.offers=choices(g.players[g.turn],g.r);
  }
  function select(g,index) {
    if(g.done||!g.event||!g.offers[index])return null;
    const p=g.players[g.turn];
    const outcome=resolve(p,g.offers[index],g.event.type,g.players,g.r);
    p.history.push({year:g.event.year,...outcome});
    const sign=outcome.delta>=0?'+':'';
    g.log.push(`${g.event.year}岁 ${p.name}：${outcome.pair.a}×${outcome.pair.b} `+
      `${g.event.type==='boost'?'成长':g.event.type==='gain'?'属性':'得分'} ${sign}${outcome.delta.toFixed(2)}`);
    g.turn++;
    setupTurn(g);
    return outcome;
  }
  function playNPCs(g) {
    while(!g.done&&g.event&&g.players[g.turn].name.startsWith('NPC')) {
      const p=g.players[g.turn];
      select(g,autoChoice(p,g.offers,g.event.type,g.players));
    }
  }
  return {A,pairs,blankTalent,normalizeTalent,createGame,choices,select,nextEvent,
    playNPCs,autoChoice,lifespan,strength,percentile,rng};
})();
