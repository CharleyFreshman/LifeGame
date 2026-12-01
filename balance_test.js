'use strict';
const fs=require('fs'),vm=require('vm');const ctx={window:{},console};vm.createContext(ctx);
for(const f of ['config.js','meanings.js','engine.js'])vm.runInContext(fs.readFileSync(__dirname+'/'+f,'utf8'),ctx);
const E=ctx.window.LifeEngine;
const rows=[];
for(const a of E.A){let total=0,wins=0,life=0;
 for(let seed=0;seed<60;seed++){
  const t=E.blankTalent();t[a]=20;
  const g=E.createGame([t],seed+1000,9);E.nextEvent(g);let guard=0;
  while(!g.done&&guard++<2000){E.playNPCs(g);if(!g.done)E.select(g,E.autoChoice(g.players[g.turn],g.offers,g.event.type,g.players));}
  const me=g.players[0];total+=me.score;life+=me.age;
  if(me.score>=Math.max(...g.players.map(p=>p.score))-1e-9)wins++;
 }
 rows.push({attribute:a,meanScore:+(total/60).toFixed(3),meanAge:+(life/60).toFixed(2),wins});
}
fs.writeFileSync(__dirname+'/balance_results.json',JSON.stringify({seedsPerAttribute:60,npcCount:9,rows},null,2));
console.log(rows.map(x=>`${x.attribute}:${x.meanScore}`).join(' '));
