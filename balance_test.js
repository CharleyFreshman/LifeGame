'use strict';
const fs=require('fs'),vm=require('vm');
const ctx={window:{},console};vm.createContext(ctx);
for(const f of ['config.js','meanings.js','engine.js'])vm.runInContext(fs.readFileSync(__dirname+'/'+f,'utf8'),ctx);
const E=ctx.window.LifeEngine, results=[];
for(const attr of E.A){
  let scores=[],wins=0,ages=[];
  for(let seed=1;seed<=120;seed++){
    const t=E.blankTalent();t[attr]=20;
    const g=E.createGame([t],seed,9);E.nextEvent(g);
    let guard=0;
    while(!g.done&&guard++<1000){E.playNPCs(g);if(g.done)break;const p=g.players[g.turn];E.select(g,E.autoChoice(p,g.offers,g.event.type,g.players),'追求即时收益');}
    if(!g.done)throw Error('Simulation did not finish');
    const p=g.players[0];scores.push(p.score);ages.push(p.age);
    if(g.players.every(x=>x===p||p.score>=x.score))wins++;
  }
  const mean=x=>x.reduce((a,b)=>a+b,0)/x.length;
  results.push({attribute:attr,meanScore:+mean(scores).toFixed(3),meanAge:+mean(ages).toFixed(2),winRate:+(wins/120).toFixed(3)});
}
results.sort((a,b)=>b.meanScore-a.meanScore);
const report={runs:2160,playersPerRun:10,policy:'one-step independent expected return',results,spreadPct:+((results[0].meanScore/results.at(-1).meanScore-1)*100).toFixed(1)};
fs.writeFileSync(__dirname+'/balance_results.json',JSON.stringify(report,null,2));
console.log(JSON.stringify(report));
