'use strict';
(() => {
  const E = window.LifeEngine;
  const C = window.LifeConfig;
  const $ = id => document.getElementById(id);
  const STORE_KEY = 'lifesim18-2026-attributes'; // Separate saved talents from earlier attribute sets.

  let wallet = C.initialTalent;
  let lastSignIn = '';
  let talents = [E.evenTalent(C.initialTalent), E.evenTalent(C.initialTalent)];
  let game = null;
  let toastTimer = null;
  const selections = [{main:null,secondary:null},{main:null,secondary:null}];

  function announce(message) {
    const toast = $('eventToast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.remove('show');
    void toast.offsetWidth;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2500);
  }

  const spent = talent => E.A.reduce((sum, a) => sum + talent[a], 0);
  const isDuel = () => $('mode').value === 'duel';

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (!saved) return;
      wallet = Math.max(C.initialTalent, Number(saved.wallet) || C.initialTalent);
      lastSignIn = saved.lastSignIn || '';
      if (Array.isArray(saved.talents)) {
        talents = [0, 1].map(i => E.normalizeTalent(saved.talents[i]));
      }
    } catch (error) { console.warn('存档读取失败', error); }
  }

  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({wallet, lastSignIn, talents})); }
    catch (error) { console.warn('存档保存失败', error); }
  }

  function renderTalent(playerIndex) {
    const talent = talents[playerIndex];
    const total = spent(talent);
    const sorted = E.A.slice().sort((a, b) => talent[b] - talent[a] || E.A.indexOf(a) - E.A.indexOf(b));
    const primary = new Set(sorted.slice(0, 6));
    $(`talents${playerIndex}`).innerHTML = sorted.map((a, pos) => {
      const percent = total ? (100 * talent[a] / total).toFixed(0) : '0';
      return `${pos === 0 ? '<div class="talent-group-label">主属性 · 前6项</div>' : pos === 6 ? '<div class="talent-group-label">副属性 · 后12项</div>' : ''}<div class="attr talent-attr ${primary.has(a) ? 'main-talent' : ''}">
        <div class="talent-title"><b>${a}</b><span>${talent[a]}点</span></div>
        <div class="talent-controls">
          <button aria-label="减少${a}天赋" data-player="${playerIndex}" data-attr="${a}" data-step="-1" ${talent[a] === 0 ? 'disabled' : ''}>−</button>
          <span class="talent-growth">+${percent}%</span>
          <button aria-label="增加${a}天赋" data-player="${playerIndex}" data-attr="${a}" data-step="1" ${total >= wallet ? 'disabled' : ''}>+</button>
        </div>
      </div>`;
    }).join('');
  }

  function renderMode() {
    $('npcField').hidden = isDuel();
    $('difficultyField').hidden = isDuel();
    $('panel1').hidden = !isDuel();
    $('players').classList.toggle('single', !isDuel());
    $('wallet').textContent = `天赋点 ${wallet} · 玩家1剩余 ${wallet-spent(talents[0])}` +
      (isDuel() ? ` · 玩家2剩余 ${wallet-spent(talents[1])}` : '');
    renderTalent(0);
    renderTalent(1);
  }

  function renderStats(index, player) {
    const item=a=>`<div class="attr"><div class="attr-head"><b>${a}</b><b>${player.stats[a].toFixed(1)}</b></div><div class="bar"><div class="fill" style="width:${player.stats[a]}%"></div></div></div>`;
    const main=player.primary.map(item).join('');
    const visible=player.secondary.slice(0,6).map(item).join('');
    const extra=player.secondary.slice(6).map(item).join('');
    const holder=$(`stats${index}`);
    const expanded=holder.querySelector('.current-attributes')?.open ?? false;
    const extraExpanded=holder.querySelector('.extra-stats')?.open ?? false;
    holder.innerHTML = `<details class="current-attributes" ${expanded?'open':''}><summary>当前属性 <span class="fold-hint">点击展开</span></summary><div class="attribute-content"><div class="talent-group-label">主属性</div><div class="attribute-bars">${main}</div><div class="talent-group-label">副属性</div><div class="attribute-bars">${visible}</div><details class="extra-stats" ${extraExpanded?'open':''}><summary>展开其余</summary><div class="extra-stat-grid">${extra}</div></details></div></details>`;
  }

  function renderPlayer(index) {
    const panel = $(`panel${index}`);
    const p = game?.players[index];
    if (!p) return;
    const active = !game.done && game.event && game.turn === index && p.alive;
    const event = game.event;
    $(`status${index}`).textContent = p.alive ? `· ${p.age.toFixed(0)}岁` : '· 已落幕';
    $(`summary${index}`).innerHTML = [
      ['预期寿命', E.lifespan(p).toFixed(0)],
      ['平均得分', E.average(p).toFixed(2)],
      ['总分', p.score.toFixed(2)],
      ['当前排名', p.scored ? `${E.finalRank(p,game.players)}/${game.players.length}` : '尚未排名']

    ].map(([name,value]) => `<div class="tile">${name}<b>${value}</b></div>`).join('');

    panel.classList.toggle('inactive', !p.alive);
    panel.classList.toggle('is-turn', Boolean(active));
    if (game.done) {
      $(`offers${index}`).innerHTML = '<p class="muted">本局已结束。</p>';
      return;
    }
    if (!active) {
      const last = p.reasons[p.reasons.length - 1];
      // Reveal a meaning only after its round has settled; the pending pick stays hidden.
      const revealed = last && (!event || last.year < event.year);
      $(`offers${index}`).innerHTML = `<p class="muted">${p.alive ? '已提交选择，等待其他玩家。' : '已结束人生。'}</p>` +
        (revealed ? `<p class="decision-meaning">上一轮选择：${last.reason}</p>` : '');
      return;
    }
    const previous = p.reasons[p.reasons.length - 1];
    const previousMeaning = previous && previous.year < event.year ? `<p class="decision-meaning">上一轮决策含义：${previous.reason}</p>` : '';
    const labels = {gain:'改变属性',boost:'属性成长'};
    const offer=game.offersByPlayer[index],sel=selections[index];
    const section=(title,items,slot)=>`<div class="choice-label">${title}</div><div class="choice-grid choice-grid-${slot}">${items.map(a=>`<button class="choice-attr ${sel[slot]===a?'selected':''}" data-slot="${slot}" data-attr-choice="${a}" data-player="${index}">${a}<small>${p.stats[a].toFixed(1)}</small></button>`).join('')}</div>`;
    const chosen=sel.main&&sel.secondary?E.compose(offer,sel.main,sel.secondary):null;
    const preview=chosen?E.evaluate(p,chosen,event.type,[],game.players):null;
    $(`offers${index}`).innerHTML=`<p><b>${event.year}岁 · ${labels[event.type]}</b></p>`+previousMeaning+
      section('主属性 · 选择1项',offer.mains,'main')+section('副属性 · 选择1项',offer.seconds,'secondary')+
      `<div class="choice-submit"><span class="submit-b">${preview?`基数 ${preview.base.toFixed(1)}`:'基数 —'}</span><button class="primary" data-submit="${index}" ${chosen?'':'disabled'}>确认选择</button><span class="submit-c">${preview?`协同 ${(1+preview.coefficient).toFixed(2)}`:'协同 —'}</span></div>`;

  }

  function renderGame() {
    if (!game) return;
    E.playNPCs(game);
    for(const i of [0,1])if(game.event && game.turn===i && !game.pending[i]){
      const offer=game.offersByPlayer[i];
      if(offer && (!offer.mains.includes(selections[i].main)||!offer.seconds.includes(selections[i].secondary))){selections[i]={main:null,secondary:null};}
    }
    renderPlayer(0);
    renderStats(0,game.players[0]);
    if (isDuel()) {renderPlayer(1);renderStats(1,game.players[1]);}
    renderDecisionPool();
    $('board').innerHTML = [...game.players].sort((a,b) => E.lifeScore(b)-E.lifeScore(a)).map(p =>
      `<tr><td>${p.scored ? E.finalRank(p,game.players) : '—'}</td><td>${p.name}</td><td>${p.age.toFixed(0)}</td><td>${E.average(p).toFixed(2)}</td><td>${p.score.toFixed(2)}</td><td>${p.alive ? '存活' : '结束'}</td></tr>`).join('');
    const visibleLog = game.log.filter(s => !s.includes(' NPC ') && !s.includes(' NPC') && !s.startsWith('新人生开始'));
    $('log').innerHTML = visibleLog.slice(-30).reverse().map(s => { const parts=s.split(' · 实力'); return `<div class="result-entry"><strong>${parts[0]}</strong>${parts.length>1?`<div class="result-detail">${'实力'+parts[1]}</div>`:''}</div>`; }).join('');
    $('devLog').textContent = game.log.slice(-120).reverse().join('\n');
    if (game.done) {
      $('finalReview').hidden = false;
      const people = game.players.filter(p => p.name.startsWith('玩家'));
      // Rank timeline by running average score — same basis as the leaderboard.
      const avg = (map, name) => { const v = map.get(name); return v && v.n ? v.s / v.n : 0; };
      const order = map => [...game.players].sort((a,b) => avg(map,b.name)-avg(map,a.name));
      const rankAt = (map, name) => order(map).findIndex(p => p.name === name) + 1;
      const years = [...new Set(game.players.flatMap(p => p.history.map(h => h.year)))].sort((a,b) => a-b);
      const running = new Map(game.players.map(p => [p.name, {s:0,n:0}]));
      const snapshots = years.map(year => {
        const before = new Map([...running].map(([k,v]) => [k,{...v}]));
        for (const p of game.players) for (const h of p.history) if (h.year === year) { const r = running.get(p.name); r.s += h.delta; r.n++; }
        return {year, before, after: new Map([...running].map(([k,v]) => [k,{...v}]))};
      });
      $('finalReview').innerHTML = `<h2>回望这一生</h2>` +
        people.map(p => {
          const strengths = [...E.A].sort((a,b) => p.stats[b]-p.stats[a]);
          const top3 = strengths.slice(0,3), low3 = strengths.slice(-3).reverse();
          const scores = p.history;
          const best = scores.filter(h => h.year > 0).reduce((m,h) => !m || h.delta > m.delta ? h : m, null);
          let rise = null, drop = null;
          for (const h of scores) {
            if (!h.year) continue;
            const snap = snapshots.find(s => s.year === h.year);
            if (!snap) continue;
            const from = rankAt(snap.before, p.name), to = rankAt(snap.after, p.name);
            if (from-to >= 2 && (!rise || from-to > rise.from-rise.to)) rise = {h, from, to};
            if (to-from >= 2 && (!drop || to-from > drop.to-drop.from)) drop = {h, from, to};
          }
          const tally = new Map();
          for (const h of p.history) { const k = `${h.pair.a}×${h.pair.b}`; tally.set(k, (tally.get(k)||0)+1); }
          const common = [...tally].sort((a,b) => b[1]-a[1])[0];
          const notes = [];
          const shift = s => `名次从第${s.from}${s.to<s.from?'升到':'落到'}第${s.to}`;
          const why = (d, up) => up
            ? (d.modifier >= 0.1 ? '合作强' : d.rankMultiplier >= 1.1 ? '排名高' : '基数高')
            : (d.modifier <= -0.1 ? '竞争大' : d.rankMultiplier <= 0.9 ? '排名低' : '基数低');
          if (best) notes.push(`${best.year}岁选择 ${best.pair.a}×${best.pair.b}，拿到个人最高 ${best.delta.toFixed(1)} 分`);
          if (rise) notes.push(`${rise.h.year}岁${shift(rise)}，因为 ${rise.h.pair.a}×${rise.h.pair.b} 的${why(rise.h.detail, true)}`);
          if (drop) notes.push(`${drop.h.year}岁${shift(drop)}，因为 ${drop.h.pair.a}×${drop.h.pair.b} 的${why(drop.h.detail, false)}`);
          if (common && common[1] >= 2) notes.push(`最多选了${common[1]}次 ${common[0]}`);
          return `<article class="life-ending"><div class="ending-head"><h3>${p.name} · 最终排名${E.finalRank(p,game.players)}/${game.players.length}</h3><strong>${E.average(p).toFixed(2)} <small>平均分</small></strong></div>
          <p>享年 ${p.age.toFixed(0)}岁 · 总决策 ${p.scored}次 · 决策平均得分 ${E.average(p).toFixed(2)} · 总分 ${p.score.toFixed(2)} </p>
          ${notes.length ? `<p>${notes.join('；')}。</p>` : ''}
          <p class="ending-tags">优势属性：${top3.map(a=>a+' '+p.stats[a].toFixed(1)).join(' · ')} ｜ 劣势属性：${low3.map(a=>a+' '+p.stats[a].toFixed(1)).join(' · ')}</p></article>`;
        }).join('');
      const top = Math.max(...game.players.map(p => E.average(p)));
      const winners = game.players.filter(p => Math.abs(E.average(p)-top)<1e-9).map(p => p.name);
      $('log').insertAdjacentHTML('afterbegin', `<div><b>结算：${winners.join('、')}获胜。</b></div>`);
    }
  }

  function renderDecisionPool(){
    const node=$('decisionPool');if(!node||!game)return;
    const opened=[...node.querySelectorAll('details')].map(d=>d.open);
    const counts=E.historyCounts(game);
    const ranking=(obj)=>E.A.map(a=>({a,n:obj[a]||0})).sort((x,y)=>y.n-x.n||E.A.indexOf(x.a)-E.A.indexOf(y.a));
    const total=game.players.reduce((sum,p)=>sum+p.history.length,0);
    const recent=game.players.flatMap(p=>p.history.map(h=>({name:p.name,...h}))).sort((a,b)=>b.year-a.year);
    const bars=(arr)=>{const top=Math.max(1,...arr.map(x=>x.n));const rows=items=>items.map(x=>`<div class="pool-bar-row"><span>${arr.indexOf(x)+1}. ${x.a}</span><div class="pool-track"><div class="pool-fill" style="width:${100*x.n/top}%"></div></div><b>${x.n}</b></div>`).join('');return `<div class="pool-bars">${rows(arr.slice(0,6))}</div><details class="pool-more"><summary>展开其余</summary><div class="pool-bars">${rows(arr.slice(6))}</div></details>`;};
    const settled=game.players.flatMap(p=>p.history.map(h=>({name:p.name,...h})));
    const latestYear=settled.length?Math.max(...settled.map(h=>h.year)):null;
    const latest=settled.filter(h=>h.year===latestYear).sort((a,b)=>b.delta-a.delta);
    const leader=latest[0];
    const yearText=latestYear===0?'出生':latestYear+'岁';
    const leaderText=leader?`最高分：${leader.name}｜${leader.pair.a}×${leader.pair.b} +${leader.delta.toFixed(1)}分`:'尚无结果';
    const head=node.closest('details')?.querySelector('summary b');
    if(head)head.textContent=`决策池 · 历史统计 · 已结算 ${total} 次`;
    node.innerHTML=`<details class="pool-history"><summary>上一轮结果</summary><div class="pool-recent"><div><b>${leaderText}</b></div>${recent.filter(h=>h.year===latestYear).map(h=>`<div>${h.year===0?'出生':h.year+'岁'} · ${h.name}｜${h.pair.a}×${h.pair.b} +${h.delta.toFixed(1)}分</div>`).join('')||'尚无结果'}</div></details><div class="pool-columns"><div><h3>主属性 Top</h3>${bars(ranking(counts.main))}</div><div><h3>副属性 Top</h3>${bars(ranking(counts.secondary))}</div></div>`;
    [...node.querySelectorAll('details')].forEach((d,i)=>{if(opened[i]!==undefined)d.open=opened[i];});
  }

  function startGame() {
    $('finalReview').hidden = true;
    const enteredSeed = $('seed').value.trim();
    const seed = enteredSeed === ''
      ? (globalThis.crypto?.getRandomValues ? globalThis.crypto.getRandomValues(new Uint32Array(1))[0] : Math.floor(Math.random() * 4294967296))
      : (Number(enteredSeed) >>> 0);
    $('actualSeed').textContent = `编号 ${seed}`;
    selections[0]={main:null,secondary:null};selections[1]={main:null,secondary:null};
    game = E.createGame(isDuel() ? talents : [talents[0]], seed,
      isDuel() ? 0 : Number($('npcCount').value));
    game.npcDifficulty=$('npcDifficulty').value;
    game.log.push('新人生开始');
    E.nextEvent(game);
    $('talentFold0').open = false;
    $('talentFold1').open = false;
    announce('人生开始');
    renderGame();
  }

  document.addEventListener('click', event => {
    const talentButton = event.target.closest('button[data-attr]');
    if (talentButton) {
      const i = Number(talentButton.dataset.player);
      const a = talentButton.dataset.attr;
      const delta = Number(talentButton.dataset.step);
      if (talents[i][a] + delta < 0 || spent(talents[i]) + delta > wallet) return;
      talents[i][a] += delta;
      save(); renderMode();
      return;
    }
    const actionButton = event.target.closest('button[data-action]');
    if (actionButton) {
      const i = Number(actionButton.dataset.player);
      const t = E.blankTalent();
      if (actionButton.dataset.action === 'even') Object.assign(t, E.evenTalent(wallet));
      if (actionButton.dataset.action === 'random') Object.assign(t, E.randomTalent(wallet));
      talents[i] = t;
      save(); renderMode();
      return;
    }
    const choice=event.target.closest('button[data-attr-choice]');
    if(choice && game && !game.done && Number(choice.dataset.player)===game.turn){
      const i=game.turn;selections[i][choice.dataset.slot]=choice.dataset.attrChoice;
      renderPlayer(i);return;
    }
    const submit=event.target.closest('button[data-submit]');
    if(submit && game && !game.done && Number(submit.dataset.submit)===game.turn){
      const i=game.turn,sel=selections[i];
      if(!sel.main||!sel.secondary)return;
      E.select(game,sel.main,sel.secondary);
      announce(`${game.players[i].name}选择${sel.main}×${sel.secondary}`);
      selections[i]={main:null,secondary:null};renderGame();
    }
  });

  $('mode').addEventListener('change', () => { game=null; renderMode(); });
  $('start').addEventListener('click', startGame);
  $('signin').addEventListener('click', () => {
    const today = new Date().toLocaleDateString('en-CA');
    if (today === lastSignIn) { alert('今天已经签到'); return; }
    lastSignIn = today;
    wallet++;
    save(); renderMode();
  });
  $('auto').addEventListener('click', () => {
    if (!game) startGame();
    let guard=0;
    while (!game.done && game.event && guard++<2000) {
      E.playNPCs(game);
      if (game.done || !game.event) break;
      const p=game.players[game.turn];
      const pick=E.autoChoice(p,game.offers,game.event.type,E.historyCounts(game),game.npcDifficulty||'low');
      E.select(game,pick.a,pick.b);
    }
    renderGame();
  });
  $('rules').innerHTML = E.pairs.map(p => `<tr><td>${p.a} × ${p.b}</td><td>${p.mechanism}</td>
    <td>${p.gain}</td><td>${p.score}</td></tr>`).join('');

  load(); renderMode();
})();
