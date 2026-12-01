const fs=require('fs'),vm=require('vm'),assert=require('assert');
const ctx={window:{},console};vm.createContext(ctx);
for(const f of ['config.js','engine.js'])vm.runInContext(fs.readFileSync(__dirname+'/'+f,'utf8'),ctx);
const E=ctx.window.LifeEngine;assert.equal(E.pairs.length,153);
for(const pair of E.pairs)assert(pair.gain>0&&pair.score>0);
for(const count of [0,1,9]){
 const g=E.createGame([E.blankTalent(),...(count===0?[E.blankTalent()]:[])],42,count);
 E.nextEvent(g);let guard=0;
 while(!g.done&&guard++<5000){E.playNPCs(g);if(g.done)break;const p=g.players[g.turn];E.select(g,E.autoChoice(p,g.offers,g.event.type,g.players));}
 assert(g.done&&guard<5000);assert(g.players.every(p=>Number.isFinite(p.score)));
 console.log('PASS',count,'NPC',g.players.map(p=>p.score.toFixed(2)).join(','));
}
const a=E.pairs[0],b=E.pairs[1];assert(['竞争','合作','独立'].includes(E.relationship(a,b)));
console.log('PASS 153 pairs, duel, NPC, settlement');
