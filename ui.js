'use strict';
(() => {
  const E = window.LifeEngine;
  const C = window.LifeConfig;
  const $ = id => document.getElementById(id);
  const STORE_KEY = 'lifesim09'; // Keep existing v0.9 talent and sign-in saves.

  let wallet = C.initialTalent;
  let lastSignIn = '';
  let talents = [E.blankTalent(), E.blankTalent()];
  let game = null;
  let toastTimer = null;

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
    $(`talents${playerIndex}`).innerHTML = E.A.map(a => {
      const percent = total ? (100 * talent[a] / total).toFixed(1) : '0.0';
      return `<div class="attr talent-attr">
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
    $('panel1').hidden = !isDuel();
    $('players').classList.toggle('single', !isDuel());
    $('wallet').textContent = `每位玩家可分配 ${wallet} 点天赋；玩家1已用 ${spent(talents[0])} 点` +
      (isDuel() ? `，玩家2已用 ${spent(talents[1])} 点。` : '。');
    renderTalent(0);
    renderTalent(1);
  }

  function renderStats(index, player) {
    $(`stats${index}`).innerHTML = E.A.map(a => `
      <div class="attr"><div class="attr-head"><b>${a}</b><b>${player.stats[a].toFixed(1)}</b></div>
      <div class="bar"><div class="fill" style="width:${player.stats[a]}%"></div></div>
      <span class="muted">${player.primary.includes(a) ? '主' : '副'}</span></div>`).join('');
  }

  function renderPlayer(index) {
    const panel = $(`panel${index}`);
    const p = game?.players[index];
    if (!p) return;
    const active = !game.done && game.event && game.turn === index && p.alive;
    const event = game.event;
    $(`status${index}`).textContent = p.alive ? `· ${p.age.toFixed(0)}岁` : '· 人生结束';
    $(`summary${index}`).innerHTML = [
      ['年龄', p.age.toFixed(1)],
      ['预计寿命', E.lifespan(p).toFixed(1)],
      ['累计得分', p.score.toFixed(2)]
    ].map(([name,value]) => `<div class="tile">${name}<b>${value}</b></div>`).join('');
    renderStats(index,p);
    panel.classList.toggle('inactive', !p.alive);
    panel.classList.toggle('is-turn', Boolean(active));
    if (game.done) {
      $(`offers${index}`).innerHTML = '<p class="muted">人生已结束。</p>';
      return;
    }
    if (!active) {
      const last = p.reasons[p.reasons.length - 1];
      const submitted = game.pending[index] !== undefined && last?.year === event?.year;
      $(`offers${index}`).innerHTML = `<p class="muted">${p.alive ? '已提交选择，等待其他玩家。' : '已结束人生。'}</p>` +
        (submitted ? `<p class="decision-meaning">本次选择：${last.reason}</p>` : '');
      return;
    }
    const previous = p.reasons[p.reasons.length - 1];
    const previousMeaning = previous ? `<p class="decision-meaning">上一决策：${previous.reason}</p>` : '';
    const labels = {gain:'改变属性',boost:'属性成长',score:'改变得分'};
    $(`offers${index}`).innerHTML = `<p><b>${event.year}岁 · ${labels[event.type]}</b></p>` +
      game.offersByPlayer[index].map((pair,i) => `<button class="offer" data-choice="${i}" data-player="${index}">
        <b>${i+1}. ${pair.a} × ${pair.b}</b>
        <span class="muted">组合实力 ${E.strength(p,pair).toFixed(1)} ·
        ${event.type === 'score' ? '得分' : '属性'}协同 ${
          (event.type === 'score' ? pair.score : pair.gain).toFixed(3)} · ${event.type === 'score' ? '预估独立得分' : event.type === 'boost' ? '基础属性各+10' : '预估属性增量'} ${event.type === 'boost' ? '' : E.evaluate(p,pair,event.type).total.toFixed(1)}</span>
      </button>`).join('') + previousMeaning;
  }

  function renderGame() {
    if (!game) return;
    E.playNPCs(game);
    renderPlayer(0);
    if (isDuel()) renderPlayer(1);
    $('board').innerHTML = [...game.players].sort((a,b) => b.score-a.score).map(p =>
      `<tr><td>${p.name}</td><td>${p.age.toFixed(1)}</td><td>${p.score.toFixed(2)}</td>
      <td>${p.alive ? '存活' : '结束'}</td></tr>`).join('');
    $('log').innerHTML = game.log.slice(-100).reverse().map(s => `<div>${s}</div>`).join('');
    if (game.done) {
      $('finalReview').hidden = false;
      $('finalReview').innerHTML = game.players.filter(p=>p.name.startsWith('玩家')).map(p=>{
        const rank=[...game.players].sort((a,b)=>b.score-a.score).indexOf(p)+1;
        const best=[...E.A].sort((a,b)=>p.stats[b]-p.stats[a]).slice(0,3);
        const notable=[...p.history].sort((a,b)=>b.delta-a.delta).slice(0,2);
        const choices=p.reasons.filter(x=>x.reason).slice(-4).map(x=>`${x.year}岁「${x.reason}」`).join('、');
        return `<div class="review-player"><h3>${p.name} · 人生回顾</h3><p>你活到了${p.age.toFixed(1)}岁，累积获得${p.score.toFixed(2)}分，排名第${rank}。你的突出属性：${best.map(a=>`${a}${p.stats[a].toFixed(1)}`).join('、')}。</p><p>重大事件：${notable.map(h=>`${h.year}岁${h.pair.a}×${h.pair.b}（${h.delta.toFixed(1)}）`).join('；')||'无'}。</p><p>近期决策：${choices||'无'}。</p></div>`;
      }).join('');
      const top = Math.max(...game.players.map(p => p.score));
      const winners = game.players.filter(p => Math.abs(p.score-top)<1e-9).map(p => p.name);
      $('log').insertAdjacentHTML('afterbegin', `<div><b>结算：${winners.join('、')}获胜。</b></div>`);
    }
  }

  function startGame() {
    $('finalReview').hidden = true;
    const enteredSeed = $('seed').value.trim();
    const seed = enteredSeed === ''
      ? (globalThis.crypto?.getRandomValues ? globalThis.crypto.getRandomValues(new Uint32Array(1))[0] : Math.floor(Math.random() * 4294967296))
      : (Number(enteredSeed) >>> 0);
    game = E.createGame(isDuel() ? talents : [talents[0]], seed,
      isDuel() ? 0 : Number($('npcCount').value));
    game.log.push('新人生开始：不同属性带来不同结果；双方选择共同决定竞争、合作或独立收益。');
    E.nextEvent(game);
    $('talentFold0').open = false;
    $('talentFold1').open = false;
    announce('人生开始 · 天赋已收起，选择你的第一条路径');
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
      if (actionButton.dataset.action === 'even') {
        for (let n=0;n<wallet;n++) t[E.A[n%E.A.length]]++;
      }
      talents[i] = t;
      save(); renderMode();
      return;
    }
    const choice = event.target.closest('button[data-choice]');
    if (choice && game && !game.done && Number(choice.dataset.player) === game.turn) {
      const selected = game.offersByPlayer[game.turn]?.[Number(choice.dataset.choice)];
      const reason = E.decisionReason(game.players[game.turn], selected, game.event.type);
      E.select(game, Number(choice.dataset.choice));
      announce(selected ? `已选择 ${selected.a} × ${selected.b}` : '选择已提交');
      renderGame();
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
      E.select(game,E.autoChoice(p,game.offers,game.event.type,game.players));
    }
    renderGame();
  });
  $('rules').innerHTML = E.pairs.map(p => `<tr><td>${p.a} × ${p.b}</td><td>${p.mechanism}</td>
    <td>${p.gain}</td><td>${p.score}</td></tr>`).join('');
  $('export').addEventListener('click', () => {
    const csv = '属性A,属性B,机制,属性系数,得分系数\n' +
      E.pairs.map(p => [p.a,p.b,p.mechanism,p.gain,p.score].join(',')).join('\n');
    const url = URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a'); link.href=url; link.download='lifesim_153_coefficients.csv';link.click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
  });
  load(); renderMode();
})();
