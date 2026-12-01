'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const context={window:{},console};vm.createContext(context);
for(const f of ['config.js','engine.js'])vm.runInContext(fs.readFileSync(__dirname+'/'+f,'utf8'),context);
const E=context.window.LifeEngine;
assert.equal(E.pairs.length,153);
const all=E.A;
assert(all.every(a=>E.pairs.some(p=>(p.a===a||p.b===a)&&p.gain>=.8&&p.score>=.8)));
const runs=120, results=[];
for(const a of all){
 let sum=0,wins=0,years=0;
 for(let seed=1;seed<=runs;seed++){
  const t=E.blankTalent();t[a]=20;
  const g=E.createGame([t],seed,9);E.nextEvent(g);
  let steps=0;
  while(!g.done&&steps++<2000){E.playNPCs(g);if(g.done)break;
    const p=g.players[g.turn];E.select(g,E.autoChoice(p,g.offers,g.event.type,g.players));}
  assert(g.done,'game did not finish');
  const me=g.players[0];sum+=me.score;years+=me.age;
  if(me.score>=Math.max(...g.players.map(p=>p.score)))wins++;
 }
 results.push({attribute:a,meanScore:+(sum/runs).toFixed(3),winRate:+(wins/runs).toFixed(3),meanAge:+(years/runs).toFixed(2)});
}
const t=E.blankTalent();t['学识']=20;
const duel=E.createGame([t,t],42,0);E.nextEvent(duel);
let steps=0;
while(!duel.done&&steps++<2000){const p=duel.players[duel.turn];E.select(duel,E.autoChoice(p,duel.offers,duel.event.type,duel.players));}
assert(duel.done);assert(duel.players.length===2);
fs.writeFileSync(__dirname+'/balance_results.json',JSON.stringify({runsPerAttribute:runs,results,duelComplete:true},null,2));
console.log(JSON.stringify({runsPerAttribute:runs,results,duelComplete:true},null,2));
