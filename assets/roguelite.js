/* 肉鴿機制（2026-12-02 Steve：「答對 10 題會變強，可以選擇增加技能；升級可以加力量或防禦；任務要明確；怪物更強」）
   只在戰鬥頁（練習模式）使用。三塊：
   ① 每答對 10 題，三選一強化（本輪冒險有效，存在 Save.d.run，離開再回來還在，全破 50 隻後歸零）
   ② 升級給能力點（每級 2 點）：力量／防禦／體力，永久有效、可免費重洗（點數與效果在 common.js 的 Save.power()）
   ③ 戰場上固定顯示「本關任務」與「強化進度」
   這支檔案只放「新機制自己的資料與畫面」；對戰鬥頁的接入點是少數幾個 Run.xxx() 呼叫（見 battle.html）。
   ⚠ 載入順序：在 common.js 之後、battle.html 主腳本之前；載入當下不碰主腳本的變數（SKILLS、P、heroHp…都在呼叫時才用）。 */
(function(){
  'use strict';
  const $ = id => document.getElementById(id);
  const PERK_EVERY = 10;
  const TIERS = [
    {k:'普通', m:1,   w:70, c:'#475569'},
    {k:'稀有', m:1.6, w:24, c:'#6d28d9'},
    {k:'傳說', m:2.5, w:6,  c:'#b45309'}
  ];
  const CATS = {攻:'#b91c1c', 守:'#1d4ed8', 技:'#0f766e', 運:'#a16207', 特:'#7e22ce'};

  /* 強化清單。base 是「普通」的數值，稀有 ×1.6、傳說 ×2.5。add(m, v) 把效果加進 mods。
     once＝整輪只能拿一次；instant＝選了立刻生效、不留在清單裡 */
  const PERKS = [
    {id:'atk',     cat:'攻', name:'力量爆發', base:10, text:v => '攻擊力 +' + v + '%',            add:(m, v) => { m.atk += v / 100; }},
    {id:'crit',    cat:'攻', name:'致命一擊', base:5,  text:v => '爆擊率 +' + v + '%',            add:(m, v) => { m.crit += v; }},
    {id:'critdmg', cat:'攻', name:'強力爆擊', base:20, text:v => '爆擊傷害 +' + v + '%',          add:(m, v) => { m.critDmg += v / 100; }},
    {id:'combo',   cat:'攻', name:'連擊大師', base:30, text:v => '連擊傷害加成 +' + v + '%',      add:(m, v) => { m.combo += v / 100; }},
    {id:'def',     cat:'守', name:'堅固護甲', base:8,  text:v => '受到的傷害 -' + v + '%',        add:(m, v) => { m.def = 1 - (1 - m.def) * (1 - v / 100); }},
    {id:'hp',      cat:'守', name:'強健體魄', base:12, text:v => '最大血量 +' + v + '%（立刻補上）', add:(m, v) => { m.hp += v / 100; }},
    {id:'regen',   cat:'守', name:'答對回血', base:1.5, text:v => '每答對一題回復 ' + v + '% 血量', add:(m, v) => { m.regen += v / 100; }},
    {id:'heal',    cat:'守', name:'急救包',   base:35, text:v => '立刻回復 ' + v + '% 血量',      instant:true},
    {id:'revive',  cat:'特', name:'復活之光', base:0,  text:() => '血量歸零時不會倒下，以一半血量站起來（只能用一次）', once:true, tierless:true},
    {id:'skdmg',   cat:'技', name:'技能強化', base:18, text:v => '技能傷害 +' + v + '%',          add:(m, v) => { m.skdmg += v / 100; }},
    {id:'skcd',    cat:'技', name:'快速詠唱', base:10, text:v => '技能冷卻縮短 ' + v + '%',       add:(m, v) => { m.skcd += v; }},
    {id:'mp',      cat:'技', name:'魔力泉源', base:2,  text:v => '每答對一題多回 ' + v + ' 點魔力', add:(m, v) => { m.mp += v; }},
    {id:'gold',    cat:'運', name:'財運亨通', base:20, text:v => '打倒敵人的金幣 +' + v + '%',    add:(m, v) => { m.gold += v / 100; }},
    {id:'exp',     cat:'運', name:'聰明才智', base:20, text:v => '打倒敵人的經驗 +' + v + '%',    add:(m, v) => { m.exp += v / 100; }},
    {id:'luck',    cat:'運', name:'尋寶直覺', base:40, text:v => '裝備掉落機率 +' + v + '%',      add:(m, v) => { m.luck += v / 100; }},
    {id:'unlock',  cat:'技', name:'學會新技能', base:0, text:() => '', unlock:true, tierless:true}
  ];
  const PERK = Object.fromEntries(PERKS.map(p => [p.id, p]));

  const S = { pend:0, allocPrompt:false, busy:false, cache:null, cacheKey:'' };

  /* ---------- 這一輪的資料（存在 Save.d.run） ---------- */
  function st(){
    let r = Save.d.run;
    if(!r || typeof r !== 'object' || !Array.isArray(r.picks)) r = Save.d.run = {right:0, pend:0, picks:[]};
    r.right = Math.max(0, Math.floor(+r.right || 0));
    r.pend  = Math.max(0, Math.min(5, Math.floor(+r.pend || 0)));
    r.picks = r.picks.filter(p => p && PERK[p.id] && isFinite(+p.v)).slice(0, 200);   // 亂改存檔的擋掉
    return r;
  }
  function emptyMods(){
    return {atk:0, hp:0, crit:0, critDmg:0, combo:0, def:0, regen:0, skdmg:0, skcd:0, mp:0, gold:0, exp:0, luck:0};
  }
  function mods(){
    const r = st(), key = r.picks.length + ':' + r.picks.map(p => p.id + p.v).join(',');
    if(S.cache && S.cacheKey === key) return S.cache;
    const m = emptyMods();
    for(const p of r.picks){ const d = PERK[p.id]; if(d && d.add) d.add(m, +p.v); }
    m.crit = Math.min(60, m.crit); m.skcd = Math.min(30, m.skcd); m.def = Math.min(.5, m.def);
    S.cache = m; S.cacheKey = key;
    return m;
  }
  const has = id => st().picks.some(p => p.id === id);
  const unlockedKeys = () => st().picks.filter(p => p.id === 'unlock' && p.sk).map(p => p.sk);

  /* ---------- 能力點（永久） ---------- */
  const STATS = [
    {k:'str', n:'力量', desc:'攻擊力 +2',      note: n => '已加 ' + n + ' 點（攻擊 +' + n * 2 + '）'},
    {k:'def', n:'防禦', desc:'受到的傷害 -2%', note: n => '已加 ' + n + ' 點（減傷 ' + Math.round(Math.min(.6, 1 - Math.pow(.98, n)) * 100) + '%）'},
    {k:'vit', n:'體力', desc:'最大血量 +8',    note: n => '已加 ' + n + ' 點（血量 +' + n * 8 + '）'}
  ];
  function statsHtml(){
    const a = Save.d.alloc, left = Save.allocLeft();
    return '<div class="stLeft">能力點 剩 <b>' + left + '</b> 點<span>每升一級得 2 點</span></div>' +
      STATS.map(s => '<div class="stRow"><div class="stName"><b>' + s.n + '</b><small>' + s.desc + '</small><small>' + s.note(a[s.k]) + '</small></div>' +
        '<button class="stAdd" data-stat="' + s.k + '"' + (left > 0 ? '' : ' disabled') + '>＋1</button></div>').join('') +
      '<button class="stReset" data-stat-reset="1"' + (a.str + a.def + a.vit ? '' : ' disabled') + '>全部重洗（免費）</button>';
  }
  function allocPoint(k){
    if(!STATS.some(s => s.k === k) || Save.allocLeft() < 1) return false;
    Save.d.alloc[k]++; Save.put(); refreshPower(); return true;
  }
  /* 自動平均分配：把剩下的點數輪流加給力量、防禦、體力（給不想挑的小朋友一鍵處理） */
  function autoAlloc(){
    const ks = STATS.map(s => s.k);
    let left = Save.allocLeft(), i = 0;
    while(left-- > 0){ Save.d.alloc[ks[i++ % ks.length]]++; }
    Save.put(); refreshPower();
  }
  function allocReset(){
    Save.d.alloc = {str:0, def:0, vit:0}; Save.put(); refreshPower();
  }

  /* 能力變了（升級、加點、拿強化）：重算 P，血量上限變高就把增加的部分補上 */
  function refreshPower(){
    const old = maxHp;
    P = Save.power();
    maxHp = P.hp;
    heroHp = Math.min(maxHp, heroHp + Math.max(0, maxHp - old));
    paintHeroBar();
    paintStats(); hud();
    if(typeof paintTop === 'function') paintTop();
  }
  function paintStats(){
    const box = $('statBox'); if(!box) return;
    box.innerHTML = '<h3>能力加點</h3>' + statsHtml() + '<h3>本輪強化</h3><div class="perkSum">' + summaryHtml() + '</div>';
    const m = $('allocBody'); if(m && $('allocwin').classList.contains('on')) m.innerHTML = statsHtml();
  }

  /* ---------- 強化三選一 ---------- */
  function rollTier(){
    let x = Math.random() * TIERS.reduce((a, t) => a + t.w, 0);
    for(const t of TIERS){ x -= t.w; if(x <= 0) return t; }
    return TIERS[0];
  }
  function lockedCandidates(){
    const taken = new Set(unlockedKeys());
    return SKILLS.filter(s => s.lv > Save.d.lv && s.lv <= Save.d.lv + 20 && !taken.has(s.key));
  }
  function makeOffer(){
    const pool = PERKS.filter(p => !(p.once && has(p.id)) && !(p.unlock && !lockedCandidates().length));
    const out = [];
    while(out.length < 3 && pool.length){
      const w = pool.map(p => p.unlock ? 1.4 : p.id === 'revive' ? .45 : p.id === 'heal' ? .8 : 1);
      let x = Math.random() * w.reduce((a, b) => a + b, 0), i = 0;
      for(; i < pool.length - 1; i++){ x -= w[i]; if(x <= 0) break; }
      const d = pool.splice(i, 1)[0];
      if(d.unlock){
        const c = lockedCandidates(), sk = c[(Math.random() * c.length) | 0];
        out.push({id:'unlock', sk:sk.key, v:0, tier:{k:'特殊', c:'#7e22ce'}, name:'學會「' + sk.name + '」', text:sk.desc + '（本輪有效，要有 ' + sk.mp + ' 點魔力才放得出來）', cat:'技'});
      }else if(d.tierless){
        out.push({id:d.id, v:0, tier:{k:'特殊', c:'#7e22ce'}, name:d.name, text:d.text(0), cat:d.cat});
      }else{
        const t = rollTier(), v = Math.round(d.base * t.m * 10) / 10;
        out.push({id:d.id, v, tier:t, name:d.name, text:d.text(v), cat:d.cat});
      }
    }
    return out;
  }
  let offer = [];
  function ensureWins(){
    if($('perkwin')) return;
    document.body.insertAdjacentHTML('beforeend',
      '<div class="modalwrap" id="perkwin"><div class="modalbox perkbox">' +
        '<h2 id="perkTitle">選一個強化</h2><p class="tip" id="perkSub"></p>' +
        '<div id="perkCards"></div><div class="perkSum" id="perkSum"></div>' +
      '</div></div>' +
      '<div class="modalwrap" id="allocwin"><div class="modalbox perkbox">' +
        '<h2>升級了！分配能力點</h2><p class="tip">力量讓你打得更痛，防禦讓你少受傷，體力讓你更耐打</p>' +
        '<div id="allocBody"></div>' +
        '<div class="allocBtns"><button class="btn ghost" id="allocAuto">自動平均分配</button><button class="btn" id="allocOk">稍後再分</button></div>' +
      '</div></div>');
    $('perkCards').addEventListener('click', e => { const b = e.target.closest('[data-pk]'); if(b) choose(+b.dataset.pk); });
    $('allocBody').addEventListener('click', e => statClick(e));
    $('allocOk').onclick = () => closeAlloc();
    $('allocAuto').onclick = () => { autoAlloc(); Sfx.ok(3); setTimeout(closeAlloc, 250); };
    document.addEventListener('keydown', e => {
      if($('perkwin').classList.contains('on') && /^[1-3]$/.test(e.key)){ e.preventDefault(); choose(+e.key - 1); }
    });
  }
  function statClick(e){
    const a = e.target.closest('[data-stat]'), r = e.target.closest('[data-stat-reset]');
    if(a){ if(allocPoint(a.dataset.stat)){ Sfx.ok(3); if($('allocwin').classList.contains('on') && Save.allocLeft() < 1) setTimeout(closeAlloc, 350); } }
    else if(r){ allocReset(); Sfx.tick(); }
  }
  let afterPerk = null;
  function openPerk(next){
    ensureWins(); afterPerk = next; offer = makeOffer();
    if(!offer.length){ S.pend = 0; st().pend = 0; next && next(); return; }
    $('perkTitle').textContent = '答對 ' + st().right + ' 題！選一個強化';
    $('perkSub').textContent = '這個強化到這一輪冒險結束都有效';
    $('perkCards').innerHTML = offer.map((o, i) =>
      '<button class="perkCard" data-pk="' + i + '" style="--cc:' + CATS[o.cat] + ';--tc:' + o.tier.c + '">' +
        '<span class="pcTop"><em class="pcCat">' + o.cat + '</em><b>' + o.name + '</b><em class="pcTier">' + o.tier.k + '</em></span>' +
        '<span class="pcText">' + o.text + '</span><i class="pcKey">' + (i + 1) + '</i></button>').join('');
    $('perkSum').innerHTML = summaryHtml();
    panelOpen('perkwin'); Sfx.win();
  }
  function choose(i){
    const o = offer[i]; if(!o) return;
    offer = [];
    const r = st();
    if(PERK[o.id].instant){
      const n = Math.round(maxHp * o.v / 100); heroHp = Math.min(maxHp, heroHp + n); paintHeroBar(); dmgText('+' + n, true);
    }else{
      r.picks.push(o.sk ? {id:o.id, v:0, sk:o.sk} : {id:o.id, v:o.v});
    }
    r.pend = Math.max(0, r.pend - 1); S.pend = r.pend;
    Save.put(); S.cache = null;
    panelClose('perkwin');
    refreshPower();
    if(o.id === 'unlock' && typeof paintSkills === 'function') paintSkills();
    comboShout('獲得強化：' + o.name, CATS[o.cat]);
    logMsg('獲得強化 <b>' + o.name + '</b>　' + o.text, 'item');
    const f = afterPerk; afterPerk = null; f && f();
  }
  function openAlloc(next){
    ensureWins(); afterPerk = next;
    $('allocBody').innerHTML = statsHtml(); panelOpen('allocwin'); Sfx.win();
  }
  function closeAlloc(){
    if(!$('allocwin').classList.contains('on')) return;
    panelClose('allocwin');
    const f = afterPerk; afterPerk = null; f && f();
  }

  function summaryHtml(){
    const m = mods(), r = st(), bits = [];
    const add = (n, v, f) => { if(v) bits.push('<span>' + n + ' ' + f(v) + '</span>'); };
    add('攻擊', m.atk, v => '+' + Math.round(v * 100) + '%'); add('爆擊率', m.crit, v => '+' + v + '%'); add('爆擊傷害', m.critDmg, v => '+' + Math.round(v * 100) + '%');
    add('連擊加成', m.combo, v => '+' + Math.round(v * 100) + '%'); add('減傷', m.def, v => Math.round(v * 100) + '%'); add('血量', m.hp, v => '+' + Math.round(v * 100) + '%');
    add('答對回血', m.regen, v => (v * 100).toFixed(1).replace('.0', '') + '%'); add('技能傷害', m.skdmg, v => '+' + Math.round(v * 100) + '%'); add('技能冷卻', m.skcd, v => '-' + v + '%');
    add('答對回魔', m.mp, v => '+' + v); add('金幣', m.gold, v => '+' + Math.round(v * 100) + '%'); add('經驗', m.exp, v => '+' + Math.round(v * 100) + '%'); add('掉寶', m.luck, v => '+' + Math.round(v * 100) + '%');
    if(has('revive')) bits.push('<span>復活之光 ' + (r.picks.some(p => p.id === 'revive' && p.used) ? '已用掉' : '待命') + '</span>');
    unlockedKeys().forEach(k => { const s = SKILLS.find(x => x.key === k); if(s) bits.push('<span>技能 ' + s.name + '</span>'); });
    return bits.length ? bits.join('') : '<span class="none">還沒有強化，再答對 ' + (PERK_EVERY - (r.right % PERK_EVERY)) + ' 題就能選第一個</span>';
  }

  /* ---------- 戰場上的任務與強化進度 ---------- */
  function hud(){
    let el = $('runHud');
    if(!el){
      const f = $('field'); if(!f) return;
      el = document.createElement('div'); el.id = 'runHud'; f.appendChild(el);
    }
    if(typeof arcade !== 'undefined' && arcade){ el.hidden = true; return; }
    el.hidden = false;
    const r = st(), n = r.right % PERK_EVERY;
    const goal = mob && mob.boss ? '擊敗 Boss' : '打倒 ' + stageQ + ' / ' + STAGE_Q;
    el.innerHTML = '<span class="rhGoal">任務　' + goal + (mob && mob.elite ? '　精英' : '') + '</span>' +
      '<span class="rhPerk">強化 ' + n + ' / ' + PERK_EVERY + '<i><u style="width:' + (n / PERK_EVERY * 100) + '%"></u></i></span>';
  }

  /* ---------- 接入點（battle.html 呼叫） ---------- */
  window.Run = {
    PERK_EVERY,
    mods,
    st,
    hud,
    paintStats,
    refreshPower,
    unlocked: key => unlockedKeys().includes(key),
    lvOK: sk => Save.d.lv >= sk.lv || unlockedKeys().includes(sk.key),
    critMul: () => 1.8 + mods().critDmg,
    comboMul: () => 1 + mods().combo,
    skMul: () => 1 + mods().skdmg,
    goldMul: () => 1 + mods().gold,
    expMul: () => 1 + mods().exp,
    luckMul: () => 1 + mods().luck,
    /* 受到的傷害倍率：能力點的防禦、強化的減傷相乘，最多減到只剩 35% */
    defMul(){ return Math.max(.35, (1 - Save.allocDef()) * (1 - mods().def)); },
    /* 答對一題：累計、回血回魔、滿 10 題記一次「待選強化」 */
    onCorrect(){
      const r = st(), m = mods();
      r.right++;
      if(r.right % PERK_EVERY === 0){ r.pend = Math.min(5, r.pend + 1); S.pend = r.pend; }
      if(m.regen > 0){
        const n = Math.max(1, Math.round(maxHp * m.regen));
        if(heroHp < maxHp){ heroHp = Math.min(maxHp, heroHp + n); paintHeroBar(); }
      }
      if(m.mp > 0){ heroMp = Math.min(maxMp, heroMp + m.mp); paintHeroBar(); }
      hud();
    },
    onLevelUp(){ if(Save.allocLeft() > 0) S.allocPrompt = true; },
    /* 下一題出現前的關口：有待選強化／待分配點數就先處理，回傳 true 代表已接手（呼叫端要 return） */
    gate(next){
      const r = st();
      if(r.pend > 0){ openPerk(next); return true; }
      if(S.allocPrompt && Save.allocLeft() > 0){ S.allocPrompt = false; openAlloc(next); return true; }
      return false;
    },
    /* 血量歸零前：有「復活之光」就站起來（只能用一次） */
    tryRevive(){
      const p = st().picks.find(x => x.id === 'revive' && !x.used);
      if(!p) return false;
      p.used = 1; Save.put(); S.cache = null;
      heroHp = Math.max(1, Math.round(maxHp * .5)); paintHeroBar();
      comboShout('復活之光！', '#7e22ce'); dmgText('+' + heroHp, true); paintStats();
      return true;
    },
    /* 怪物倍率：整體比以前更痛；越後面越強；Boss 更強；每批第 3 隻是精英 */
    monAtkMul(n, m){ return 1.25 * (1 + .035 * (n - 1)) * (m.boss ? 1.35 : 1) * (m.elite ? 1.35 : 1); },
    monHpMul(n, m){ return (1 + .03 * (n - 1)) * (m.elite ? 1.6 : 1); },
    isElite: (n, q, m) => !m.boss && n >= 3 && q === 2,
    /* 一輪結束（全破 50 隻）：強化歸零，能力點與裝備保留 */
    newRun(){ Save.d.run = {right:0, pend:0, picks:[]}; S.cache = null; S.pend = 0; Save.put(); refreshPower(); },
    /* 載入時初始化：把存檔裡的待選數同步進來、準備畫面 */
    init(){
      S.pend = st().pend; ensureWins();
      const g = $('power'); if(g && !$('statBox')){ g.insertAdjacentHTML('afterend', '<div id="statBox" class="statBox"></div>'); }
      const gb = $('gearwin'); if(gb) gb.addEventListener('click', e => { if(e.target.closest('#statBox')) statClick(e); });
      paintStats(); hud();
    }
  };
})();
