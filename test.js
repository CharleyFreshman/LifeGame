'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const ctx={window:{},console};vm.createContext(ctx);
for(const file of ['config.js','meanings.js','engine.js']) vm.runInContext(fs.readFileSync(__dirname+'/'+file,'utf8'),ctx,{filename:file});
const E=ctx.window.LifeEngine;
const near=(a,b,tol=1e-10)=>assert(Math.abs(a-b)<tol,`${a} vs ${b}`);
assert.equal(E.pairs.length,153);
assert.equal(new Set(E.pairs.map(p=>p.key)).size,153);
assert.equal(new Set(E.pairs.map(p=>p.mechanism)).size,153);
for(const pair of E.pairs){assert(pair.gain>0&&pair.score>0);assert([...pair.mechanism].length<=10);}
const a=E.pairs.find(p=>p.a==='智力'&&p.b==='知识');
const same={...a},sameMain={...a,b:'表达'},sameSecondary={...a,a:'创造'},cross={a:'表达',b:'社交'},independent={a:'健康',b:'意志'};
assert.equal(E.relationship(a,same),'强竞争');assert.equal(E.relationship(a,sameMain),'弱竞争');
assert.equal(E.relationship(a,sameSecondary),'协作');
assert.equal(E.relationship({a:'智力',b:'表达'},cross),'互补');
assert.equal(E.relationship(a,independent),'独立');
const make=(name,value)=>({name,stats:Object.fromEntries(E.A.map(x=>[x,value]))});
const p=make('P',60),q=make('Q',50),z=make('Z',40);
for(const relationPair of [same,sameMain,sameSecondary,cross,independent]){
  const r=E.pairModifier(p,a,q,relationPair,'score');
  assert(Number.isFinite(r.modifier));
}
const opponents=[{player:q,choice:sameMain}];
const one=E.groupModifier(p,a,'score',opponents);
const diluted=E.groupModifier(p,a,'score',[...opponents,...Array.from({length:25},(_,i)=>({player:make('ind'+i,30),choice:independent}))]);
near(one.modifier,diluted.modifier);
for(const n of [1,4,9,16,25]){
  const many=E.groupModifier(p,a,'score',Array.from({length:n},(_,i)=>({player:make('q'+i,50),choice:sameMain})));
  assert(Math.abs(many.modifier)<=.15000000001);
}
// Simultaneous settlement: swapping player order must not change pairwise results.
const p1=make('A',70),p2=make('B',40);
const forward1=E.evaluate(p1,a,'score',[{player:p2,choice:same}]);
const forward2=E.evaluate(p2,same,'score',[{player:p1,choice:a}]);
const reverse1=E.evaluate(p1,a,'score',[{player:p2,choice:same}]);
near(forward1.total,reverse1.total);
near(forward1.modifier,-forward2.modifier);
for(const type of ['gain','boost','score']){
  const x=E.evaluate(p,a,type,[{player:q,choice:same}]);
  if(type==='boost')near(x.modifier,0);
}
const gainMod=E.evaluate(p1,a,'gain',[{player:p2,choice:same}]).modifier;
const scoreMod=E.evaluate(p1,a,'score',[{player:p2,choice:same}]).modifier;
// Gain carries contest weight at half of score.
assert(Math.abs(scoreMod)>0&&Math.abs(gainMod)<Math.abs(scoreMod));
for(const n of [1,4,9,16,25]){
  for(const seed of [1,17,42,93,2026]){
    const g=E.createGame([E.blankTalent()],seed,n);E.nextEvent(g);
    let guard=0;
    while(!g.done&&guard++<2000){E.playNPCs(g);if(!g.done)E.select(g,E.autoChoice(g.players[g.turn],g.offers,g.event.type,g.players));}
    assert(g.done&&guard<2000,`stuck npc=${n} seed=${seed}`);
    assert(g.players.every(x=>Number.isFinite(x.score)&&Number.isFinite(x.age)));
    assert(g.players[0].reasons.length>0);
    assert(g.log.some(x=>x.includes('基础')||x.includes('选择提升 ')));
  }
}
for(const seed of [1,17,42,93,2026]){
 const g=E.createGame([E.blankTalent(),E.blankTalent()],seed,0);E.nextEvent(g);
 let guard=0;
 while(!g.done&&guard++<2000){E.select(g,E.autoChoice(g.players[g.turn],g.offers,g.event.type,g.players));}
 assert(g.done&&guard<2000);
 assert(g.players.every(x=>x.reasons.length>0));
}
console.log('PASS: 153 pair meanings, 5 relation classes, group cap, no dilution, simultaneous evaluation, growth exclusion, NPC 1/4/9/16/25 x 5 seeds, duel x 5 seeds');
