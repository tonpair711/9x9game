/* 本關規則：每 10 關換一種玩法，疊在原本的戰鬥機制上，不新增獨立的戰鬥系統。
   只管三件事：這一關是哪種規則、顯示給玩家看的名稱與說明、對答題時間／護盾／金幣的調整。
   battle.html 在 setMob、timeForCombo 的呼叫處、killMob 各呼叫一次這裡的函式。
   只在練習模式（非 arcade）的主線關卡使用。 */
const StageRules = (() => {
  const RULES = [
    { from: 1,  key: 'std',   name: '標準',   tip: '',                                   time: 1,    gold: 1,    guard: 0 },
    { from: 11, key: 'rush',  name: '速戰',   tip: '答題時間少一點，金幣多 25%',         time: 0.85, gold: 1.25, guard: 0 },
    { from: 21, key: 'guard', name: '堅盾',   tip: '敵人帶著護盾，先打破才傷得到本體',   time: 1,    gold: 1.1,  guard: 1 },
    { from: 31, key: 'combo', name: '連擊',   tip: '連續答對加成加倍，金幣多 20%',       time: 1,    gold: 1.2,  guard: 0, comboX: 2 },
    { from: 41, key: 'chaos', name: '混戰',   tip: '答題時間短、敵人有護盾，金幣多 50%', time: 0.85, gold: 1.5,  guard: 1 }
  ];
  const forStage = n => { let r = RULES[0]; for (const x of RULES) if (n >= x.from) r = x; return r; };
  return {
    forStage,
    /* 這一關開始（換怪時）：回傳要顯示的標籤文字，標準關回空字串 */
    label: n => { const r = forStage(n); return r.key === 'std' ? '' : '本關規則：' + r.name + '　' + r.tip; },
    timeMult: n => forStage(n).time,
    goldMult: n => forStage(n).gold,
    wantGuard: (n, isBoss) => !isBoss && forStage(n).guard === 1,
    comboX: n => forStage(n).comboX || 1
  };
})();
