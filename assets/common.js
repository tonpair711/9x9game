/* 邊玩邊變強 共用程式：角色演出、音效、背景金幣、答題紀錄、飄分粒子
   三個玩法版本共用同一份，改這裡三版一起改 */

/* ---------- 正式版本編號（2026-09-01 起，Steve 要求） ----------
   語意化版號 MAJOR.MINOR.PATCH，唯一權威值只在這裡，八頁全部吃這個常數。
   這是第一次掛正式版號，起始訂 1.0.0（不是從 0 開始，這款已經穩定上線一段時間，
   掛 1.0.0 代表「這是第一個有版號可追蹤的正式版」，不是重新從頭算）。
   往後怎麼加號碼：
     PATCH（+0.0.1）：修 bug、調數值、小畫面調整，玩法沒變
     MINOR（+0.1.0）：加新內容（新技能／新怪物動畫／新玩法），舊存檔玩法不變
     MAJOR（+1.0.0）：大改版（例如整個戰鬥系統重做），玩起來明顯不一樣
   每次要發布（`publish.ps1 -Go`）前先確認這個數字有沒有跟著這次的改動更新，
   跟共用檔的 `?v=` 快取版號是兩件事——`?v=` 只是防瀏覽器快取，這個號碼是給
   Steve／玩家回報問題時對版本用的，八頁角落都看得到（見 common.js 的 pagectrl）。 */
const GAME_VERSION = '1.8.0';

const $ = id => document.getElementById(id);

/* 數字變大之後要好讀：一萬以上用「萬」，其餘加千分位。
   後期怪物血量會到幾萬，一長串數字在小螢幕上完全看不出差別 */
function fmtN(n){
  n = Math.round(n || 0);
  if(n >= 100000000) return (n/100000000).toFixed(2).replace(/\.?0+$/,'') + '億';
  if(n >= 10000)     return (n/10000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/,'') + '萬';
  return n.toLocaleString('en-US');
}

/* ---------- 存檔位（2026-08-23 Steve：要像放置天堂那樣有「登入」） ----------
   那個遊戲的登入其實就是本地多存檔位＋選角畫面（`lineage_idle_save_1/2/3`），
   不是伺服器帳號，所以純前端就做得到。這裡把每一格的資料都加上 `_sN` 後綴：
   進度、答題統計、各遊戲最佳成績，每個角色各記各的。 */
const SLOT_KEY = 'mul99_slot';
const SLOT_MAX = 4;
function curSlot(){
  try{ const n = +localStorage.getItem(SLOT_KEY); return (n >= 1 && n <= SLOT_MAX) ? n : 1; }
  catch(e){ return 1; }
}
function setSlot(n){ try{ localStorage.setItem(SLOT_KEY, String(n)); }catch(e){} }
const sk = base => base + '_s' + curSlot();          // 這一格專用的 key
/* 舊玩家的資料（沒有 _sN 的那份）搬進第 1 格，只搬一次，不覆蓋已存在的 */
(function migrateOldSave(){
  try{
    for(const base of ['mul99_save', 'mul99_stats']){
      const old = localStorage.getItem(base);
      if(old && !localStorage.getItem(base + '_s1')) localStorage.setItem(base + '_s1', old);
      if(old && localStorage.getItem(base + '_s1')) localStorage.removeItem(base);   // 搬完就刪舊鍵，否則刪掉第 1 格角色後重整會從舊鍵復活
    }
    for(let i = localStorage.length - 1; i >= 0; i--){
      const k = localStorage.key(i);
      if(k && k.startsWith('mul99_best_') && !/_s\d$/.test(k) && !localStorage.getItem(k + '_s1')){
        localStorage.setItem(k + '_s1', localStorage.getItem(k));
        localStorage.removeItem(k);
      }
    }
  }catch(e){}
})();

/* ---------- 答題紀錄（存這台電腦） ---------- */
const STORE_KEY = 'mul99_stats';
const Stats = {
  data: (() => { try{ return JSON.parse(localStorage.getItem(sk(STORE_KEY))) || {}; }catch(e){ return {}; } })(),
  mark(key, ok){
    const s = this.data[key] || (this.data[key] = {ok:0, bad:0});
    ok ? s.ok++ : s.bad++;
    try{ localStorage.setItem(sk(STORE_KEY), JSON.stringify(this.data)); }catch(e){}
  },
  weak(n){
    return Object.entries(this.data).filter(([,v]) => v.bad > 0)
      .sort((a,b) => b[1].bad - a[1].bad).slice(0, n || 6);
  },
  weakHTML(n){
    const w = this.weak(n);
    return w.length ? w.map(([k,v]) => '<li>' + k + ' <i>錯 ' + v.bad + '</i></li>').join('')
                    : '<li>目前沒有答錯紀錄，很厲害</li>';
  }
};
/* 最佳成績（每個版本各自一筆） */
const Best = {
  /* 兩種模式的紀錄要分開存：娛樂模式不用算數學，分數本來就衝得比較高，
     混在一起的話練習模式的紀錄永遠被蓋掉（Mode 定義在這支檔案後面，用的時候才會取到） */
  k(k){ return sk('mul99_best_' + ((typeof Mode !== 'undefined' && Mode.isArcade()) ? 'a_' : '') + k); },
  get(k){ try{ return +localStorage.getItem(this.k(k)) || 0; }catch(e){ return 0; } },
  set(k, v){ try{ if(v > this.get(k)) localStorage.setItem(this.k(k), v); }catch(e){} }
};

/* ---------- 存檔：關掉瀏覽器再打開也接得回來 ---------- */
/* ---------- 升級曲線（2026-09-01 第二次改，Steve：等級不要那麼好升，要更像天堂的算法） ----------
   上一版（2026-08-23）Lv30 之後刻意改成線性成長，避免數字爆炸，但代價是後期升級變得太快、
   練起來沒有天堂那種「越到後面越難升」的感覺。天堂 1 代真實經驗表大致是每級累計約 1.25～1.30
   倍在滾（查證：Lv1→2 需 125、Lv25→26 需 66,351，24 級之間翻了約 531 倍），如果整條路都照這個
   倍率compounding 到 Lv200 會衝上兆等級的天文數字（實測跑過 rate=1.17 全程不轉折，Lv199 單級
   需求就到 3,284 億），那真的是「練不完」不是「難」，所以不能整條線都硬套天堂倍率。
   改成四段，讓後段**持續複利成長、不再拉平成直線**，但複利倍率隨等級遞減，把 Lv199 累計經驗
   壓在約 4 億（是上一版 4,000 萬的 10 倍，等於後期要多打 10 倍才能升，同時仍是有限、爬得到的數字）：
   1. Lv1～4：維持秒升，新玩家頭幾分鐘要看到等級一直跳
   2. Lv5～34：1.19 倍複利（比上一版 1.20 略陡，範圍不變）
   3. Lv35～99：1.06 倍複利（上一版這段是拉平的線性 +8%，現在改回真複利，會持續變重）
   4. Lv100～199：1.03 倍複利（更溫和，但仍持續變重，不會停在原地）
   ⚠ 後期變慢一律靠「需求變高」，**不要調低打怪拿到的經驗**：
      拿到的變少玩家會覺得被扣，需求變高則是自然的難度曲線。 */
const MAX_LV = 200;                      // Steve 2026-08-23：開放到 200 級
/* 2026-09-01 第九輪：仿《天堂》式經驗曲線，整體拉長（Lv99累積約現行5.8倍，Steve已確認接受）。
   Lv1-10 甜頭期延伸（原本只到Lv4）、Lv11-30 複利加陡、Lv31-99 複利不變但加撞牆里程碑、
   Lv100+ 整段再乘1.5。撞牆只讓「該級」需求×2，不污染後續複利基準，撞完隔一級立刻回到正常軌跡。 */
const EXP_EARLY = [6, 14, 26, 42, 62, 86, 114, 146, 182, 222];  // Lv1→2...Lv10→11
const EXP_S1_RATE = 1.23, EXP_S1_END = 31;    // Lv11～30 複利
const EXP_S2_RATE = 1.09, EXP_S2_END = 100;   // Lv31～99 複利
const EXP_S3_RATE = 1.03;                     // Lv100～199 複利，整段再乘1.5
const EXP_MILESTONE_LV = new Set([30, 50, 70, 90]);   // 天堂式撞牆等級：當級需求直接翻倍
const EXP_MILESTONE_MUL = 2;
function expReq(lv){                     // 從 lv 升到 lv+1 需要多少經驗
  if(lv >= MAX_LV) return Infinity;
  let v;
  if(lv <= EXP_EARLY.length) v = EXP_EARLY[lv - 1];
  else{
    const base = EXP_EARLY[EXP_EARLY.length - 1];
    if(lv < EXP_S1_END) v = base * Math.pow(EXP_S1_RATE, lv - EXP_EARLY.length);
    else{
      const atS1 = base * Math.pow(EXP_S1_RATE, EXP_S1_END - EXP_EARLY.length - 1);
      if(lv < EXP_S2_END) v = atS1 * Math.pow(EXP_S2_RATE, lv - EXP_S1_END + 1);
      else{
        const atS2 = atS1 * Math.pow(EXP_S2_RATE, EXP_S2_END - EXP_S1_END);
        v = atS2 * Math.pow(EXP_S3_RATE, lv - EXP_S2_END + 1) * 1.5;
      }
    }
  }
  if(EXP_MILESTONE_LV.has(lv)) v *= EXP_MILESTONE_MUL;
  return Math.round(v);
}

/* 裝備欄位（2026-08-24 Steve 指定：從四格擴成**剛好六格**，不要再多）。
   順序就是畫面上的排法，所有地方一律讀這一份，不要各自寫死字串。 */
const GEAR_SLOTS = ['weapon','armor','helmet','boots','ring','charm'];
const SLOT_NAME  = {weapon:'武器', armor:'防具', helmet:'頭盔', boots:'鞋子', ring:'戒指', charm:'飾品'};

function emptyGear(){ const g={}; for(const k of GEAR_SLOTS) g[k]=null; return g; }
/* 舊存檔只有四格（沒有頭盔與戒指），載入時要補齊，
   不然 Save.d.gear.helmet 是 undefined，畫面會少畫兩格 */
function fixGear(d){
  if(!Array.isArray(d.bag)) d.bag = [];   // 存檔壞掉（bag 為空值）時補回，否則掉寶就會當機
  for(const k of ['gold','exp','lv','totalKill']) if(k in d && !Number.isFinite(+d[k])) d[k] = 0; else if(k in d) d[k] = +d[k];
  /* 能力點：舊存檔沒有這欄；數字壞掉或加的點數超過「每級 2 點」的上限就整個歸零（防亂改存檔），不是偷偷截斷 */
  const al = Object.assign({str:0, def:0, vit:0}, (d.alloc && typeof d.alloc === 'object') ? d.alloc : {});
  for(const k of ['str','def','vit']) al[k] = Math.max(0, Math.floor(+al[k] || 0));
  d.alloc = (al.str + al.def + al.vit) > Math.max(0, ((+d.lv || 1) - 1) * 2) ? {str:0, def:0, vit:0} : al;
  d.gear = Object.assign(emptyGear(), d.gear || {});
  for(const k of Object.keys(d.gear)) if(!GEAR_SLOTS.includes(k)) delete d.gear[k];
  return d;
}

const SAVE_KEY = 'mul99_save';
const DEFAULT_SAVE = {
  lv:1, exp:0, gold:0, hero:'royal', pname:'',   // pname＝玩家自己取的名字，空的就用角色本名
  scroll:0,                                      // 強化卷軸：打怪會掉，也能用金幣買
  potions:0,                                     // 2026-09-03：紅藥水，商店用金幣買，戰鬥中喝來回血
  speedpotions:0,                                // 2026-09-03第二十四輪：戰鬥加速藥水，喝了CD縮短一段時間
  hotkeys:['gale2','potion','speedpot',null],    // 2026-09-04第二十七輪：天堂式技能熱鍵列，4格，
                                                   //   各元素＝技能key／'potion'／'speedpot'／null。
                                                   //   保底邏輯 fixHotkeys() 在 battle.html（跟舊 fixLoadout 同一個理由）
  gear:{weapon:null, armor:null, helmet:null, boots:null, ring:null, charm:null},
  bag:[],
  loadout:{active:[], ult:null},                 // 2026-09-01第十輪：出戰技能配裝，只存key字串
                                                   // （SKILLS表格定義在battle.html，真正的補齊邏輯
                                                   //   fixLoadout()也放那邊，這裡只保底不讓欄位是undefined）
  round:1, wave:0,
  pStreak:0, pBossIdx:0,                         // 2026-09-05：練習模式過關模式的Boss輪替游標
  stageNo:1, stageQ:0,                           // 2026-09-06：過關進度（第幾小關、這一批擊殺幾隻）
                                                  // 原本沒存檔，中途離開回大廳/重整就歸零，導致玩家
                                                  // 湊不滿一批就一直看不到「是否繼續」彈窗
  totalKill:0, playCount:0, lastPlay:'',
  daily:null,                                    // 2026-12-02 每日任務進度（見 Daily），null＝今天還沒開始
  alloc:{str:0, def:0, vit:0},                   // 2026-12-02 能力點：力量／防禦／體力（永久，每升一級得 2 點，可重洗）
  run:null                                       // 2026-12-02 本輪冒險的強化（答對 10 題三選一，見 assets/roguelite.js），全破 50 隻後歸零
};
const Save = {
  d: (() => {
    try{ return fixGear(Object.assign({}, DEFAULT_SAVE, JSON.parse(localStorage.getItem(sk(SAVE_KEY))) || {})); }
    catch(e){
      /* 存檔讀不起來（壞檔）：先把原文備份到 *_corrupted_bak 再用預設值開局，
         不然下一次 put() 一覆蓋，玩家的進度就永遠救不回來（2026-11-03） */
      try{
        const raw = localStorage.getItem(sk(SAVE_KEY));
        if(raw) localStorage.setItem(sk(SAVE_KEY) + '_corrupted_bak', raw);
      }catch(_){}
      return fixGear(Object.assign({}, DEFAULT_SAVE));
    }
  })(),
  put(){
    this.d.lastPlay = new Date().toISOString().slice(0,10);
    this.d._ut = Date.now();   // 這份存檔最後更新時間，雲端同步用來判斷哪邊比較新
    try{ localStorage.setItem(sk(SAVE_KEY), JSON.stringify(this.d)); }catch(e){}
    if(typeof Cloud !== 'undefined') Cloud.sync();     // 有登入就順便同步到雲端（節流）
  },
  /* 某一格的摘要，選角畫面用（不動目前這格的資料） */
  peek(n){
    try{
      const raw = localStorage.getItem(SAVE_KEY + '_s' + n);
      if(!raw) return null;
      return fixGear(Object.assign({}, DEFAULT_SAVE, JSON.parse(raw)));
    }catch(e){ return null; }
  },
  wipe(n){
    try{
      for(let i = localStorage.length - 1; i >= 0; i--){
        const k = localStorage.key(i);
        if(k && k.endsWith('_s' + n) && k.startsWith('mul99_')) localStorage.removeItem(k);
      }
    }catch(e){}
  },
  reset(){
    this.d = Object.assign({}, DEFAULT_SAVE, {gear:emptyGear(), bag:[]});
    this.put();
  },
  needExp(){ return expReq(this.d.lv); },
  /* 還沒分配的能力點＝（等級-1）×2 － 已加的；不另外存，所以舊存檔升過的級也算 */
  allocLeft(){ const a = this.d.alloc || {str:0, def:0, vit:0}; return Math.max(0, (this.d.lv - 1) * 2 - (a.str + a.def + a.vit)); },
  /* 防禦點數換成減傷比例：每點約 2%，越疊越慢，上限 60% */
  allocDef(){ const a = this.d.alloc || {def:0}; return Math.min(.6, 1 - Math.pow(.98, a.def)); },
  /* 基礎能力＋裝備加成 */
  power(){
    const g = this.d.gear, h = heroOf(this.d.hero);
    let atk = 8 + (this.d.lv-1)*2 + h.atk;
    let hp  = 100 + (this.d.lv-1)*12 + h.hp;
    let crit = 5 + h.crit, ult = 11 + h.ult;
    let cdr = 0;
    /* 2026-09-08 Steve：角色沒有MP——原本連段自動魔法（SPELLS，combo到門檻就免費放）
       完全不吃資源，跟裝備/等級都無關。加一個簡單的MP格：等級帶一點基礎成長，
       之後要讓裝備也能加MP的話再加gearStat(it,'mp')，這輪先不做（沒有現成裝備欄位）。 */
    let mp = 20 + (this.d.lv-1)*2;
    for(const k of GEAR_SLOTS){
      const it = g[k]; if(!it) continue;
      atk += gearStat(it,'atk'); hp += gearStat(it,'hp');
      crit += gearStat(it,'crit'); ult += gearStat(it,'ult'); cdr += gearStat(it,'cdr');
    }
    /* 2026-12-02 能力點（永久）：力量 +2 攻擊、體力 +8 血量 */
    const al = this.d.alloc || {str:0, def:0, vit:0};
    atk += al.str * 2; hp += al.vit * 8;
    /* 本輪強化（roguelite.js 的 Run；只有戰鬥頁載入它，大廳沒有就略過） */
    let capCdr = 30;
    const R = (typeof window !== 'undefined' && window.Run && window.Run.mods) ? window.Run.mods() : null;
    if(R){
      atk = Math.round(atk * (1 + R.atk)); hp = Math.round(hp * (1 + R.hp));
      crit += R.crit; cdr += R.skcd; capCdr = 45;
    }
    return {atk, hp: Math.max(40, hp), mp: Math.max(10, mp), crit: Math.min(75, crit), ult, cdr: Math.min(capCdr, cdr), spell: h.spell, hero: h};
  },
  addExp(n){
    if(this.d.lv >= MAX_LV){ this.d.exp = 0; this.put(); return 0; }
    this.d.exp += n;
    let ups = 0;
    while(this.d.lv < MAX_LV && this.d.exp >= this.needExp()){
      this.d.exp -= this.needExp(); this.d.lv++; ups++;
    }
    if(this.d.lv >= MAX_LV) this.d.exp = 0;
    this.put();
    return ups;
  }
};

/* ---------- 商店：紅藥水（2026-09-03，照天堂的精神）----------
   跟強化卷軸（scrollPrice，battle.html）同一套「固定價、不跟等級漲」邏輯，但這個要買得
   起才有意義——卷軸是「存很久才買一次」的大額道具，藥水要是消耗品，價格落在打幾隻怪
   金幣收入的量級（不是打一隻就買得起，也不是要存一整輪）。common.js 放這裡是因為
   商店畫面在 index.html、消耗在 battle.html，兩邊都要用同一份定義。 */
const POTION_PRICE = 80;           // 一瓶的價錢
const POTION_HEAL_PCT = 0.35;      // 喝一瓶回滿血量的 35%
function buyPotions(qty){
  const cost = POTION_PRICE * qty;
  if(Save.d.gold < cost) return false;
  Save.d.gold -= cost;
  Save.d.potions = (Save.d.potions || 0) + qty;
  Save.put();
  return true;
}

/* ---------- 商店：戰鬥加速藥水（2026-09-03第二十四輪，天堂的「勇敢藥水」精神）----------
   跟Gemini討論耐玩度後Steve要求商店多樣化，第一個補的第二種道具：喝一瓶接下來90秒內
   一般攻擊/技能CD都縮短20%，價格比紅藥水貴一截（是「戰鬥前先買一瓶」的策略性消耗品，
   不是保命用，所以定價拉開跟紅藥水的差距）。生效判定放在battle.html（要即時算performance.now()）。 */
const SPEED_POTION_PRICE = 150;    // 一瓶的價錢，比紅藥水(80)貴，反映「整場戰鬥受益」的價值
const SPEED_POTION_CD_MUL = 0.8;   // CD打8折＝縮短20%
const SPEED_POTION_MS = 90000;     // 效果維持90秒
function buySpeedPotions(qty){
  const cost = SPEED_POTION_PRICE * qty;
  if(Save.d.gold < cost) return false;
  Save.d.gold -= cost;
  Save.d.speedpotions = (Save.d.speedpotions || 0) + qty;
  Save.put();
  return true;
}

/* ---------- 可選角色 ----------
   王者有分解動作圖；其他是單張圖，攻擊動作用變形做 */
/* ---------- 職業（2026-08-23）----------
   分類**架構**參考線上遊戲的職業設計（前排耐打／遠程爆擊／法系爆發／技能流），
   但**名字全部自己取，不跟任何現有遊戲一樣**（Steve 2026-08-23 指定）。
   數值差異只是底，真正的特色在 trait：每個職業有一條**別人沒有的機制**。
   欄位說明：
     atk/hp/crit/ult 基礎數值差；spell＝魔法倍率
     gold＝金幣加成｜reduce＝受到傷害減免｜critBack＝爆擊回多少必殺
     spellEarly＝連擊魔法提早幾連觸發｜cdMul＝技能冷卻倍率｜scrollLuck＝卷軸多掉的機率 */
const HEROES = [
  {key:'royal',  name:'魔法公主',  icon:'👑', img:'assets/fx_hero_ready.webp', frames:true,
   sprPrefix:'hero', atkFrom:12, atkTo:32, atkFps:50, ultFrom:30, ultTo:51,
   desc:'帶頭的那一個', buff:'金幣 +35%、卷軸更常掉',
   play:'抓節奏連點：命中的瞬間再點一下，接出二連斬',
   atk:2, hp:10, crit:2, ult:2, spell:1.1, gold:0.35, scrollLuck:1},   // scrollLuck 1＝掉落率翻倍
  /* 2026-09-07：星辰術士補上跟王者同等級的真逐幀動畫（待機呼吸/甩杖出手/施法大招），
     取代原本「只有CSS濾鏡+法術光暈」的省額度版（見heroFrame()舊註解）。
     atkFrom/atkTo跟王者不同——這組雪碧圖本身只有20幀（0~19），不是從52幀裡挑一段，
     全部播完剛好是「蓄力後甩→出手」，fps62讓20幀壓進620ms普攻節奏裡的.21~.72那段。 */
  {key:'mage',   name:'星辰術士',  icon:'🔮', img:'assets/char_mage.webp', frames:true,
   sprPrefix:'mage', atkFrom:0, atkTo:19, atkFps:62, ultFrom:30, ultTo:52,
   desc:'魔法就是暴力', buff:'魔法 ×1.7，連擊魔法提早兩連',
   play:'長按蓄力再滑出：光圈縮到綠區時放手，打出雙倍威力',
   atk:-2, hp:-12, crit:0, ult:4, spell:1.7, spellEarly:2}
];
/* 敬請期待的四個（2026-08-24 職業六砍二）。
   只有剪影與一句預告，**不寫解鎖條件**——寫了卻做不出來，小孩打到那一關會更失望。
   要開放時把資料搬回 HEROES、拿掉這裡那一筆，並把 HERO_ALIAS 對應的那一行刪掉就好。 */
const LOCKED_HEROES = [
  {key:'knight', icon:'🛡️', shape:'盾',   hint:'牆一樣站在最前面，誰都過不去⋯⋯'},
  {key:'elf',    icon:'🏹', shape:'弓',   hint:'箭離弦的時候，你還沒看到牠出手⋯⋯'},
  {key:'dragon', icon:'🐉', shape:'大劍', hint:'一劍下去，地都會裂開⋯⋯'},
  {key:'sage',   icon:'✨', shape:'法杖', hint:'技能好像永遠不用等⋯⋯'}
];
/* 舊存檔的角色代號要對到新職業，不然換版之後角色會被打回預設。
   2026-08-24 六砍二：被收起來的四個職業一律轉成留下來的兩個之一
   （前排與大劍走近戰的王者，遠程與法系走星辰術士），等級／裝備／金幣一格都不會動。
   偵測與「免費換一次職業」的說明視窗在 index.html 的 reclassNotice()。 */
const HERO_ALIAS = {
  tiger:'royal', berserk:'royal', knight:'royal', dragon:'royal',
  archer:'mage', elf:'mage', sage:'mage'
};
/* 這個存檔的職業是不是被收起來的那四個之一（用來決定要不要跳轉職說明） */
const isRetiredHero = k => !!HERO_ALIAS[k] && !HEROES.some(h => h.key === k);
const heroOf = k => HEROES.find(h => h.key === (HERO_ALIAS[k] || k)) || HEROES[0];
/* 畫面上要顯示的名字：玩家取過名字就用他的，沒取就用角色本名 */
function playerName(){
  const n = (Save.d.pname || '').trim();
  return n || heroOf(Save.d.hero).name;
}

/* ---------- 裝備 ---------- */
/* 稀有度（2026-08-23 Steve 指定：**依稀有度降低機率**）。
   原本是 52/28/14/6，傳說六分之一太甜，四種稀有度感覺差不多。
   拉開成明顯的遞減曲線，「傳說」才配得上這兩個字。
   ⚠ 這是「已經掉了」之後才擲的，實際機率還要乘上掉落率（見 battle.html 的 dropChance）。
   Boss 會帶 bonus 加權精良以上，所以「打 Boss 拚傳說」是有意義的目標。 */
const RARITY = [
  {k:'普通', c:'#cbd5e1', mul:1.0,  w:60},
  {k:'精良', c:'#6ea8ff', mul:1.45, w:27},
  {k:'稀有', c:'#c084fc', mul:2.0,  w:10},
  {k:'傳說', c:'#f6c453', mul:2.9,  w:3}
];
const GEAR_KINDS = [
  {slot:'weapon', icon:'🗡️', names:['虎牙法杖','烈焰長杖','碎星錘','風之短刃','雷紋權杖'], main:'atk'},
  {slot:'armor',  icon:'🛡️', names:['虎紋護甲','石心胸鎧','花繡披風','鱗光戰袍','守心軟甲'], main:'hp'},
  {slot:'boots',  icon:'👢', names:['疾風戰靴','貓步軟鞋','追風長靴','輕羽踏靴','迅雷戰靴'], main:'cdr'},
  {slot:'charm',  icon:'📿', names:['幸運鈴鐺','貓瞳墜飾','金幣護符','疾風羽飾','虎魂符'],  main:'crit'},
  /* 2026-08-24 新增的兩格。頭盔跟防具同樣加血，但只有六成五，
     不然兩格都是大血量、玩家會覺得防具白拿；戒指專吃必殺充能，是唯一的必殺主屬性來源 */
  {slot:'helmet', icon:'⛑️', names:['虎耳頭盔','星鐵盔','羽冠戰盔','石紋頭巾','守心圓盔'], main:'hp',  k:0.65},
  {slot:'ring',   icon:'💍', names:['虎眼戒','星火指環','雷紋戒','風痕戒指','月光戒'],     main:'ult'}
];
function rollRarity(bonus){
  const list = RARITY.map(r => ({...r, w: r.w * (r.mul > 1.3 ? (1 + (bonus||0)) : 1)}));
  const tw = list.reduce((a,r)=>a+r.w,0);
  let x = Math.random()*tw;
  for(const r of list){ x -= r.w; if(x<=0) return r; }
  return RARITY[0];
}
function rollGear(level, bonus){
  const kind = GEAR_KINDS[(Math.random()*GEAR_KINDS.length)|0];
  const r = rollRarity(bonus);
  const base = 1 + level*0.6;
  const it = {
    id: Date.now() + '_' + ((Math.random()*1e6)|0),
    slot: kind.slot, icon: kind.icon,
    name: kind.names[(Math.random()*kind.names.length)|0],
    rarity: r.k, color: r.c,
    atk:0, hp:0, crit:0, ult:0, cdr:0
  };
  const kk = kind.k || 1;                      // 同屬性不同部位的強弱差（頭盔的血量比防具少）
  if(kind.main === 'atk') it.atk = Math.max(1, Math.round(base*2.2*r.mul*kk));
  if(kind.main === 'hp')  it.hp  = Math.max(3, Math.round(base*9*r.mul*kk));
  if(kind.main === 'crit'){ it.crit = Math.max(1, Math.round(base*1.6*r.mul*kk)); }
  if(kind.main === 'ult') it.ult = Math.max(1, Math.round(base*1.3*r.mul*kk));
  /* 鞋子：技能冷卻縮短，上限 30%（避免疊到冷卻歸零）。跟等級關係壓得比較平，
     不然後期隨便一雙鞋就把冷卻砍光，技能連段的節奏感會被削光 */
  if(kind.main === 'cdr') it.cdr = Math.min(30, Math.max(2, Math.round((3 + level*0.05) * r.mul * kk)));
  // 稀有度高的多帶一條副屬性
  if(r.mul >= 1.45){
    const sub = ['atk','hp','ult'][(Math.random()*3)|0];
    if(sub === 'atk') it.atk += Math.max(1, Math.round(base*0.9*r.mul));
    if(sub === 'hp')  it.hp  += Math.max(2, Math.round(base*4*r.mul));
    if(sub === 'ult') it.ult += Math.max(1, Math.round(base*1.2*r.mul));
  }
  it.score = it.atk*3 + it.hp*0.6 + it.crit*2 + it.ult*1.5 + it.cdr*4;   // cdr 沒強化加成也珍貴，權重給高一點
  return it;
}
/* ---------- 裝備強化（2026-08-23，天堂式的高風險高報酬） ----------
   每強化一級主屬性 +12%。前面幾級穩，後面越來越難，失敗只會掉級**不會消失**——
   小學生也在玩，裝備直接爆掉太傷。金幣終於有用途了。 */
/* 強化規則照《天堂》那套（Steve 2026-08-23 指定）：
   **+6 以前用強化卷軸一定成功，+7 開始失敗會爆炸，裝備直接消失。**
   所以 +6 是安全線，要不要往上賭是玩家自己的決定——這正是天堂最上癮的地方。 */
const ENH_MAX = 10;
const ENH_SAFE = 6;                     // 這一級（含）以前用卷軸必定成功
function enhLv(it){ return Math.max(0, Math.min(ENH_MAX, (it && it.enh) || 0)); }
/* 成功率：升到 +7 起才有失敗，而且失敗就是爆炸 */
function enhRate(lv){
  if(lv < ENH_SAFE) return 100;         // lv 是目前等級，要升到 lv+1
  return [60, 50, 40, 30][lv - ENH_SAFE] || 30;
}
/* 會不會爆：+7 開始，失敗就整件消失 */
function enhBoom(lv){ return lv >= ENH_SAFE; }
/* 卷軸之外還要一點金幣，越後面越貴 */
function enhCost(it){ return Math.round((20 + it.score * 0.25) * Math.pow(1.4, enhLv(it))); }
/* 強化倍率分兩段（Steve 2026-08-23）：
   安定值 +6 以內每級只加 12%（穩穩來）；**超過之後每一級都大跳，而且越往上跳越多**
   （+7 加 35%、+8 加 45%、+9 加 60%、+10 加 80%）。
   要冒爆炸的風險，回報就得一級比一級明顯，不然沒有人要賭。
     +6 ＝1.72 倍｜+7 ＝2.07｜+8 ＝2.52｜+9 ＝3.12｜+10＝3.92（是 +6 的 2.3 倍） */
const ENH_STEP_SAFE = 0.12;
const ENH_STEP_RISK = [0.35, 0.45, 0.60, 0.80];      // +7、+8、+9、+10 各自的增幅
function enhMult(lv){
  let m = 1 + Math.min(lv, ENH_SAFE) * ENH_STEP_SAFE;
  for(let i = 0; i < lv - ENH_SAFE; i++) m += ENH_STEP_RISK[i] || ENH_STEP_RISK[ENH_STEP_RISK.length-1];
  return m;
}
/* 算進強化倍率之後的數值 */
function gearStat(it, key){
  const base = it[key] || 0;
  if(!base) return 0;
  return Math.round(base * enhMult(enhLv(it)));
}
function gearScore(it){
  return gearStat(it,'atk')*3 + gearStat(it,'hp')*0.6 + gearStat(it,'crit')*2 + gearStat(it,'ult')*1.5
       + gearStat(it,'cdr')*4;
}
/* ---------- 一鍵裝備（2026-08-24 Steve 指定）----------
   每一格各自從背包挑分數最高的那件，比身上這件好才換；換下來的收回背包。
   分數就是 gearScore（含強化加成），跟背包列表上那個 ⬆ 標記同一套標準，
   小孩不用自己一件一件比。回傳換上去的清單，好讓畫面說「換了幾件」。 */
function autoEquip(){
  const changed = [];
  for(const slot of GEAR_SLOTS){
    let bi = -1, best = -1;
    for(let i = 0; i < Save.d.bag.length; i++){
      const it = Save.d.bag[i];
      if(it.slot !== slot) continue;
      const sc = gearScore(it);
      if(sc > best){ best = sc; bi = i; }
    }
    if(bi < 0) continue;
    const cur = Save.d.gear[slot];
    if(cur && gearScore(cur) >= best) continue;
    const it = Save.d.bag.splice(bi,1)[0];
    if(cur) Save.d.bag.push(cur);
    Save.d.gear[slot] = it;
    changed.push(it);
  }
  if(changed.length) Save.put();
  return changed;
}
function enhTag(it){ return enhLv(it) ? ' <span class="enh">+' + enhLv(it) + '</span>' : ''; }
function gearLine(it){
  const bits = [];
  if(it.atk) bits.push('攻擊 +' + gearStat(it,'atk'));
  if(it.hp)  bits.push('血量 +' + gearStat(it,'hp'));
  if(it.crit)bits.push('爆擊 +' + gearStat(it,'crit') + '%');
  if(it.ult) bits.push('必殺充能 +' + gearStat(it,'ult'));
  if(it.cdr) bits.push('技能冷卻 -' + Math.min(30, gearStat(it,'cdr')) + '%');
  return bits.join('　');
}

/* ---------- 每日任務（2026-12-02）----------
   參考 Prodigy 的每日／每週任務（Treasure Track）：每天三個小目標，達成就能領獎，三個都領完還有全勤獎，
   給孩子「今天再玩一下」的理由。進度存在 Save.d.daily，跨日（本機日期）自動歸零。
   獎勵刻意不送強化卷軸：卷軸價格與掉率是 Steve 定的稀有度（見 scrollPrice），不讓每日任務打破它。 */
const DAILY_QUESTS = [
  {k:'right', n:'答對題目', goal:20, unit:'題'},
  {k:'kills', n:'打倒敵人', goal:5,  unit:'隻'},
  {k:'combo', n:'連擊達到', goal:10, unit:'連擊'}
];
const Daily = {
  today(){ const t = new Date(); return t.getFullYear() + '-' + String(t.getMonth()+1).padStart(2,'0') + '-' + String(t.getDate()).padStart(2,'0'); },
  get(){
    const d = Save.d, t = this.today();
    if(!d.daily || d.daily.date !== t) d.daily = {date:t, right:0, kills:0, combo:0, claimed:[false,false,false], bonus:false};
    return d.daily;
  },
  add(k, n){ const q = this.get(); q[k] = (q[k] || 0) + (n || 1); },
  max(k, v){ const q = this.get(); if(v > (q[k] || 0)) q[k] = v; },
  goldFor(){ return 100 + Save.d.lv * 30; },
  rewardText(i){ return i === 2 ? '紅藥水 ×3' : this.goldFor() + ' 金幣'; },
  bonusText(){ return this.goldFor() * 3 + ' 金幣 ＋ 加速藥水 ×2'; },
  prog(i){ const q = this.get(); return Math.min(DAILY_QUESTS[i].goal, q[DAILY_QUESTS[i].k] || 0); },
  ready(i){ const q = this.get(); return !q.claimed[i] && this.prog(i) >= DAILY_QUESTS[i].goal; },
  bonusReady(){ const q = this.get(); return !q.bonus && q.claimed.every(Boolean); },
  anyReady(){ return DAILY_QUESTS.some((_, i) => this.ready(i)) || this.bonusReady(); },
  claim(i){
    if(!this.ready(i)) return '';
    const q = this.get();
    if(i === 2) Save.d.potions = (Save.d.potions || 0) + 3; else Save.d.gold += this.goldFor();
    q.claimed[i] = true; Save.put();
    return '領到 ' + this.rewardText(i);
  },
  claimBonus(){
    if(!this.bonusReady()) return '';
    const q = this.get();
    Save.d.gold += this.goldFor() * 3; Save.d.speedpotions = (Save.d.speedpotions || 0) + 2;
    q.bonus = true; Save.put();
    return '全勤獎！領到 ' + this.bonusText();
  }
};

/* ---------- 音效（WebAudio 現場合成，不用外部檔案） ---------- */
let _ac = null;
/* iOS Safari 的音效引擎預設是暫停的，要在使用者碰螢幕時喚醒一次，之後的音效才出得來 */
document.addEventListener('pointerdown', () => { try{ if(_ac && _ac.state === 'suspended') _ac.resume(); }catch(e){} }, {passive:true});
/* 所有合成音效共用的出口（2026-11-03）：先過一顆壓縮器再出聲，連擊、技能、打擊音疊在一起時
   不會爆音破音。第一次用到才建，建失敗就退回直接出聲，不影響遊戲。 */
let _comp = null;
function acDest(){
  if(_comp && _comp.context === _ac) return _comp;
  try{
    _comp = _ac.createDynamicsCompressor();
    _comp.threshold.value = -14; _comp.knee.value = 12; _comp.ratio.value = 6;
    _comp.attack.value = .003;   _comp.release.value = .18;
    _comp.connect(_ac.destination);
    return _comp;
  }catch(e){ return _ac.destination; }
}
/* 音量設定由 assets/audio.js 提供（沒載入時就當作全開） */
function sfxGain(){ const a = window.__audio; return a ? a.sfx : 1; }
function beep(freq, dur, type, gain){
  try{
    _ac = _ac || new (window.AudioContext || window.webkitAudioContext)();
    const o = _ac.createOscillator(), g = _ac.createGain();
    o.type = type || 'triangle'; o.frequency.value = freq;
    const gv = (gain || .12) * sfxGain();
    if(gv <= 0) return;
    g.gain.setValueAtTime(gv, _ac.currentTime);
    g.gain.exponentialRampToValueAtTime(.0001, _ac.currentTime + dur);
    o.connect(g); g.connect(acDest());
    o.start(); o.stop(_ac.currentTime + dur);
  }catch(e){}
}
const Sfx = {
  /* 2026-08-30：加隨機微幅音高變化（±14Hz），連續點按鈕（上一步/下一步那種）
     不會每次都是同一個死板的音高，質感更像真的手感回饋而不是機器嗶聲 */
  ok:   n => beep(520 + Math.min(n||0,8)*70 + (Math.random()*28 - 14), .18, 'triangle', .10),
  bad:  () => { beep(330,.16,'sine',.08); setTimeout(()=>beep(247,.24,'sine',.07), 110); },   // 2026-11-27 鋸齒波蜂鳴聽起來像警報、帶挫折感，改柔和下行雙音（小朋友答錯不被嚇到）
  next: () => { beep(660,.12,'sine',.09); setTimeout(()=>beep(880,.16,'sine',.09), 110); },
  win:  () => { [523,659,784,1046].forEach((f,i)=>setTimeout(()=>beep(f,.22,'sine',.09), i*110)); },
  lose: () => { beep(392,.2,'sine',.09); setTimeout(()=>beep(294,.32,'sine',.09), 190); },
  tick: () => beep(300,.05,'square',.05),
  /* 連續答對里程碑音效（2026-08-30，跟 Gemini A 討論的方向）：n 是強度 1~10（對應 10~100 連擊）。
     音高隨 n 指數上升、音色隨 n 變厚（sine→triangle→sawtooth）、音符數也隨 n 變多，
     疊起來就是「越級越華麗」的琶音，不用外部音檔，純 WebAudio 合成。 */
  milestone: (n) => {
    n = Math.max(1, Math.min(10, n || 1));
    const base = 220 * Math.pow(2, (n - 1) / 9 * 3);       // 220Hz(10連擊) ~ 1760Hz(100連擊)
    const type = n <= 3 ? 'sine' : n <= 6 ? 'triangle' : 'sawtooth';
    const notes = n <= 3 ? 3 : n <= 6 ? 4 : 5;
    for(let i = 0; i < notes; i++){
      setTimeout(() => beep(base * Math.pow(1.2, i), .16 + n * .01, type, .09 + Math.min(n,10) * .006),
        i * 70);
    }
  },
  /* 2026-09-07：技能施法「起手」音——按下技能鈕的當下先給一點回饋（快速上滑的短促音＋
     一點高頻閃光），跟真正的爆發音（SkillSfx，見下方，改成對到heroCast()命中瞬間才播）
     分開兩層，中間那2秒多的蓄力動畫才不會整段死寂。刻意做得輕、短，不會搶走稍後大爆發
     音效的風頭。 */
  chargeUp: () => {
    try{
      _ac = _ac || new (window.AudioContext || window.webkitAudioContext)();
      const t = _ac.currentTime;
      const o = _ac.createOscillator(), g = _ac.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(340, t);
      o.frequency.exponentialRampToValueAtTime(900, t + .16);
      const gv = .09 * sfxGain();
      if(gv <= 0) return;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gv, t + .04);
      g.gain.exponentialRampToValueAtTime(.0001, t + .2);
      o.connect(g); g.connect(acDest()); o.start(t); o.stop(t + .22);
    }catch(e){}
  },
  /* 打擊音：低頻悶響＋高頻碎裂＋極短「喀」一聲咬字，三層疊起來才有份量。
     2026-09-07 Steve回報「角色對戰太爛」，這裡跟SampleSfx（真人取樣揮劍/重拳聲）本來就有
     疊在一起播，這輪把合成層份量調重一點（原本偏薄，取樣聲量一大就幾乎聽不到這層），
     crit額外加一顆更尖的高頻咬字，敲擊感更清楚。 */
  hit: (crit) => {
    try{
      _ac = _ac || new (window.AudioContext || window.webkitAudioContext)();
      const t = _ac.currentTime;
      // 低頻：頻率快速下滑，像重擊
      const o = _ac.createOscillator(), g = _ac.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(crit ? 240 : 175, t);
      o.frequency.exponentialRampToValueAtTime(38, t + .19);
      const gv = (crit ? .4 : .3) * sfxGain();
      if(gv <= 0) return;
      g.gain.setValueAtTime(gv, t);
      g.gain.exponentialRampToValueAtTime(.0001, t + .2);
      o.connect(g); g.connect(acDest()); o.start(t); o.stop(t + .22);
      // 極短咬字：命中那一瞬間先給一記清脆的「喀」，crit更尖更亮
      const c = _ac.createOscillator(), cg = _ac.createGain();
      c.type = 'triangle'; c.frequency.setValueAtTime(crit ? 3200 : 2200, t);
      cg.gain.setValueAtTime((crit ? .16 : .1) * sfxGain(), t);
      cg.gain.exponentialRampToValueAtTime(.0001, t + .03);
      c.connect(cg); cg.connect(acDest()); c.start(t); c.stop(t + .04);
      // 高頻：白噪音短爆，做碎裂感
      const len = Math.floor(_ac.sampleRate * .1);
      const buf = _ac.createBuffer(1, len, _ac.sampleRate);
      const data = buf.getChannelData(0);
      for(let i=0;i<len;i++) data[i] = (Math.random()*2-1) * Math.pow(1 - i/len, 2.5);
      const n = _ac.createBufferSource(); n.buffer = buf;
      const ng = _ac.createGain(); ng.gain.value = (crit ? .3 : .19) * sfxGain();
      const hp = _ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1400;
      n.connect(hp); hp.connect(ng); ng.connect(acDest()); n.start(t);
    }catch(e){}
  },
  hurt: () => {
    try{
      _ac = _ac || new (window.AudioContext || window.webkitAudioContext)();
      const t = _ac.currentTime;
      const o = _ac.createOscillator(), g = _ac.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(300, t);
      o.frequency.exponentialRampToValueAtTime(70, t + .25);
      const gv = .22 * sfxGain();
      if(gv <= 0) return;
      g.gain.setValueAtTime(gv, t);
      g.gain.exponentialRampToValueAtTime(.0001, t + .28);
      o.connect(g); g.connect(acDest()); o.start(t); o.stop(t + .3);
      // 補一層低通悶噪音，原本只有單一方波音太乾淨，加點「挨了一下」的粗糙質感
      const len = Math.floor(_ac.sampleRate * .16);
      const buf = _ac.createBuffer(1, len, _ac.sampleRate);
      const data = buf.getChannelData(0);
      for(let i=0;i<len;i++) data[i] = (Math.random()*2-1) * Math.pow(1 - i/len, 1.8);
      const n = _ac.createBufferSource(); n.buffer = buf;
      const ng = _ac.createGain(); ng.gain.value = .1 * sfxGain();
      const lp = _ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
      n.connect(lp); lp.connect(ng); ng.connect(acDest()); n.start(t);
    }catch(e){}
  }
};

/* 真人取樣打擊音（Kenney CC0 音效包），疊在上面 Sfx 的合成音效之上補真實感：
   人物攻擊出手＝揮劍聲、怪物攻擊出手＝重拳聲。clone 節點是因為連續出手時
   上一段可能還沒播完，共用同一個 Audio 物件會互相打斷 */
const SampleSfx = (() => {
  const cache = {};
  function get(src){
    if(!cache[src]){ const a = new Audio(src); a.preload = 'auto'; cache[src] = a; }
    return cache[src];
  }
  function play(src, vol){
    try{
      const a = get(src).cloneNode();
      a.volume = Math.max(0, Math.min(1, (vol == null ? 1 : vol) * sfxGain()));
      // 2026-09-08：連續答對時同一顆揮劍聲會一模一樣地重播，聽久了很機械。
      // 真人音效±6%的隨機音高，肉耳聽不出「變調」但不再是節拍器式的死板重複
      a.playbackRate = 0.94 + Math.random() * 0.12;
      a.play().catch(()=>{});
    }catch(e){}
  }
  return {
    heroAttack: () => play('assets/sfx/hero_attack.mp3', 1),
    mobAttack:  () => play('assets/sfx/mob_attack.mp3', 1)
  };
})();

/* 2026-09-07：技能施法音，8種元素各自的音色（wind/pierce/heal/ice/fire/poison/thunder/holy）。
   Steve回報battle.html「各種技能音效都一樣」——20顆技能（見SKILLS）原本全部共用Sfx.next()
   那組固定兩音beep，聽起來根本分不出打的是哪一招。跟Sfx.hit()同一套手法（現場疊振盪器/
   雜訊，不拉外部檔案），只是這次故意讓每種元素的音色差很大：風系是掃過去的噪音+下滑音、
   治療是三音上行和弦、冰系是高頻清亮雙音、火系是低頻鋸齒轟+噪音爆、毒系是兩個相近頻率
   疊出的濁濁悶悶波動音、雷系是尖銳方波+高通雜訊喀啦、聖光是四音上行鐘聲。
   intensity(k，約0.8~1.3)依技能等級微調音量/音長，越後期的大招聽起來越有份量。 */
const SkillSfx = (() => {
  function tone(freq0, freq1, dur, type, gain, delay){
    try{
      _ac = _ac || new (window.AudioContext || window.webkitAudioContext)();
      const t = _ac.currentTime + (delay || 0);
      const o = _ac.createOscillator(), g = _ac.createGain();
      o.type = type; o.frequency.setValueAtTime(freq0, t);
      if(freq1 !== freq0) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq1), t + dur);
      const gv = gain * sfxGain();
      if(gv <= 0) return;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gv, t + Math.min(.02, dur * .2));
      g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      o.connect(g); g.connect(acDest());
      o.start(t); o.stop(t + dur + .02);
    }catch(e){}
  }
  function noise(dur, hpFreq, gain, delay){
    try{
      _ac = _ac || new (window.AudioContext || window.webkitAudioContext)();
      const t = _ac.currentTime + (delay || 0);
      const len = Math.max(1, Math.floor(_ac.sampleRate * dur));
      const buf = _ac.createBuffer(1, len, _ac.sampleRate);
      const data = buf.getChannelData(0);
      for(let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.6);
      const n = _ac.createBufferSource(); n.buffer = buf;
      const g = _ac.createGain();
      const gv = gain * sfxGain();
      if(gv <= 0) return;
      g.gain.setValueAtTime(gv, t);
      const f = _ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hpFreq;
      n.connect(f); f.connect(g); g.connect(acDest());
      n.start(t);
    }catch(e){}
  }
  /* 2026-09-07：Steve回報「法術音效也沒有」——查出真正原因是這組音效原本在按鈕按下的
     當下就播完了，但施法逐幀動畫（heroCast，2.6~3.25秒）的爆發畫面要等到快尾聲才出現，
     等玩家真的看到大招炸開，聲音早就結束一兩秒了，等於視覺跟聽覺對不上，感覺像沒配音效。
     這裡順便把每個元素都疊一層跟Sfx.hit()同手法的低頻悶響（boom），單靠原本那組偏薄的
     單振盪器+短噪音，份量感撐不起現在螢幕級的爆發特效。播放時機的修正在useSkill()，
     這裡只管音色本身要夠重。 */
  function boom(k){
    tone(150, 42, .3, 'sine', .16 * k);
    noise(.1, 900, .08 * k, .01);
  }
  const VOICES = {
    wind:    k => { boom(k*.7); tone(520, 280, .24, 'sine', .15 * k); noise(.2, 1200, .13 * k); },
    pierce:  k => { boom(k*.8); tone(880, 140, .18, 'sawtooth', .17 * k); noise(.1, 2600, .12 * k); },
    heal:    k => { [660, 880, 1100].forEach((f, i) => tone(f, f, .55, 'sine', .12 * k, i * .07)); },
    ice:     k => { boom(k*.6); tone(1500, 2200, .3, 'sine', .12 * k); tone(900, 1300, .3, 'triangle', .09 * k, .03); noise(.14, 3000, .08 * k); },
    fire:    k => { boom(k); tone(140, 55, .34, 'sawtooth', .18 * k); noise(.3, 700, .17 * k); },
    poison:  k => { boom(k*.6); tone(260, 175, .42, 'sine', .13 * k); tone(300, 205, .42, 'sine', .09 * k, .06); },
    thunder: k => { boom(k*.9); tone(1800, 90, .16, 'square', .18 * k); noise(.2, 2200, .18 * k); },
    holy:    k => { [784, 988, 1175, 1568].forEach((f, i) => tone(f, f, .62, 'sine', .1 * k, i * .05)); }
  };
  return { play: (key, k) => { (VOICES[key] || VOICES.wind)(k == null ? 1 : k); } };
})();

/* ---------- 角色演出 ---------- */
const CHEER = ['答對了！','好快！','就是這個！','再來一題！','厲害～','保持下去！'];
const OOPS  = ['再看清楚一點','沒關係，再試一次','慢慢來就好'];
const HERO_IMG = {idle:'assets/princess.webp', cheer:'assets/hero_cheer.webp', oops:'assets/hero_oops.webp'};
const CAT_IMG  = {jump:'assets/cat_jump.webp', wink:'assets/cat_wink.webp'};
const _have = {};
for(const src of [...Object.values(HERO_IMG), ...Object.values(CAT_IMG)]){
  const im = new Image();
  im.onload = () => { _have[src] = true; };
  im.src = src;
}
let _heroTimer = null, _catTimer = null;
const Char = {
  setHero(kind){
    const el = $('hero'); if(!el) return;
    const src = HERO_IMG[kind];
    if(_have[src]) el.src = src;
    clearTimeout(_heroTimer);
    if(kind !== 'idle') _heroTimer = setTimeout(()=>this.setHero('idle'), 1400);
  },
  say(text){
    const el = $('say'); if(!el) return;
    el.textContent = text;
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    clearTimeout(el._t);
    el._t = setTimeout(()=>el.classList.remove('on'), 1600);
  },
  react(ok, big, text){
    const h = $('hero');
    if(h){
      h.classList.remove('react','shake','glow'); void h.offsetWidth;
      h.classList.add(ok ? 'react' : 'shake');
      if(ok && big) h.classList.add('glow');
      setTimeout(()=>h.classList.remove('glow'), 1400);
    }
    if(ok && big){ this.setHero('cheer'); this.say(text || CHEER[(Math.random()*CHEER.length)|0]); }
    if(!ok){ this.setHero('oops'); this.say(text || OOPS[(Math.random()*OOPS.length)|0]); }
  },
  cat(big){
    const c = $('cat'); if(!c) return;
    const src = big ? CAT_IMG.wink : CAT_IMG.jump;
    if(_have[src]) c.src = src; else if(!_have[CAT_IMG.jump]) return;
    c.classList.add('on');
    if(big){ c.classList.remove('big'); void c.offsetWidth; c.classList.add('big'); }
    clearTimeout(_catTimer);
    _catTimer = setTimeout(()=>c.classList.remove('on','big'), big ? 1500 : 900);
  }
};

/* ---------- 特效 ---------- */
function floatText(host, rect, text, color){
  const f = document.createElement('div');
  f.className = 'float'; f.textContent = text;
  if(color) f.style.color = color;
  const hr = host.getBoundingClientRect();
  f.style.left = (rect.left - hr.left + rect.width/2 - 16) + 'px';
  f.style.top  = (rect.top - hr.top) + 'px';
  host.appendChild(f);
  setTimeout(()=>f.remove(), 900);
}
function sparks(host, rect, n, color){
  const hr = host.getBoundingClientRect();
  for(let i=0;i<(n||12);i++){
    const s = document.createElement('div');
    s.className = 'spark';
    const ang = Math.random()*Math.PI*2, dist = 26 + Math.random()*46;
    s.style.setProperty('--dx', Math.cos(ang)*dist + 'px');
    s.style.setProperty('--dy', Math.sin(ang)*dist + 'px');
    s.style.background = color || '#ffe9a8';
    s.style.left = (rect.left - hr.left + rect.width/2) + 'px';
    s.style.top  = (rect.top - hr.top + rect.height/2) + 'px';
    host.appendChild(s);
    setTimeout(()=>s.remove(), 700);
  }
}
function rollTo(el, from, to, ms){
  const t0 = performance.now();
  (function step(now){
    const k = Math.min(1, (now - t0) / (ms || 400));
    el.textContent = Math.round(from + (to - from) * (1 - Math.pow(1-k, 3)));
    if(k < 1) requestAnimationFrame(step);
  })(t0);
}
/* 背景金幣 */
/* 背景金幣的數量與間隔（2026-08-23 效能量測後下修）：
   原本上限 14 顆、每 0.65 秒補一顆，八頁都在跑。改成 8 顆、0.95 秒，
   分頁切到背景時直接停掉——看不到的東西沒有理由繼續畫。 */
function startCoins(){
  let hidden = false;
  document.addEventListener('visibilitychange', () => { hidden = document.hidden; });
  setInterval(()=>{
    if(hidden) return;
    if(document.querySelectorAll('.coin').length > 8) return;
    const c = document.createElement('div');
    c.className = 'coin';
    c.style.left = (Math.random()*100) + 'vw';
    const dur = 5 + Math.random()*5;
    c.style.animationDuration = dur + 's';
    c.style.width = c.style.height = (12 + Math.random()*16) + 'px';
    document.body.appendChild(c);
    setTimeout(()=>c.remove(), dur*1000 + 200);
  }, 950);
}
/* 版本切換列 */
const VERSIONS = [
  {f:'index.html',  n:'🏠 大廳'},
  {f:'battle.html', n:'⚔️ 出擊'}
];
/* 娛樂模式在標題後面掛一顆徽章，換頁也看得出現在在哪個模式 */
function modeBadge(){
  const h1 = document.querySelector('h1');
  if(!h1) return;
  let b = document.getElementById('modeBadge');
  if(!Mode.isArcade()){ b && b.remove(); return; }
  if(!b){
    b = document.createElement('span');
    b.id = 'modeBadge'; b.className = 'modebadge'; b.textContent = '娛樂模式';
    h1.after(b);
  }
}
function versionBar(current){
  const el = document.querySelector('.vers');
  if(!el) return;
  el.innerHTML = VERSIONS.map(v =>
    '<a href="' + v.f + '"' + (v.f === current ? ' class="on"' : '') + '>' + v.n + '</a>').join('');
}

/* ---------- 兩種模式（2026-08-22 Steve：大人玩不想在那邊答題） ----------
   practice＝練習模式（原本的，會出乘法題、答題紀錄進統計）
   arcade  ＝娛樂模式（不出題，改成純操作，不寫入答題統計）
   選擇存在 localStorage，八頁共用，換頁也記得。 */
const MODE_KEY = 'mul99_mode';
const MODE_PASSWORD = '5407';        // 娛樂模式的密碼（Steve 2026-08-23 指定）
const Mode = {
  get(){ try{ return localStorage.getItem(MODE_KEY) === 'arcade' ? 'arcade' : 'practice'; }catch(e){ return 'practice'; } },
  set(m){ try{ localStorage.setItem(MODE_KEY, m); }catch(e){} },
  isArcade(){ return this.get() === 'arcade'; },
  /* 在指定容器畫出「練習模式／娛樂模式」切換；onChange 回傳新模式。
     只放在大廳：Steve 2026-08-23 指定「一開始就要選好，不能在遊戲中隨意切換」 */
  bar(el, onChange){
    if(!el) return;
    el.className = 'modebar';
    el.innerHTML =
      '<button data-m="practice"><i>📖</i><b>練習模式</b><small>會出算術題</small></button>' +
      '<button data-m="arcade"><i>🎮</i><b>娛樂模式</b><small>不出題，需要密碼</small></button>';
    const paint = () => [...el.children].forEach(b =>
      b.classList.toggle('on', b.dataset.m === Mode.get()));
    el.onclick = (e) => {
      const b = e.target.closest('button'); if(!b) return;
      const go = () => { Mode.set(b.dataset.m); paint(); onChange && onChange(Mode.get()); };
      if(b.dataset.m === 'arcade' && Mode.get() !== 'arcade') this.ask(go);   // 娛樂模式要密碼
      else go();
    };
    paint();
  },
  /* 遊戲頁只顯示現在是哪個模式，不給改（要改回大廳） */
  readonly(el){
    if(!el) return;
    el.className = 'modeshow';
    el.innerHTML = '<b>' + (Mode.isArcade() ? '娛樂模式' : '練習模式') + '</b>' +
                   '<span>要換模式請回大廳</span>';
  },
  /* 娛樂模式的密碼閘：小朋友該練習的時候不要自己切過去 */
  ask(onOk){
    const box = document.createElement('div');
    box.className = 'pwwrap';
    box.innerHTML =
      '<div class="pwbox">' +
        '<h3>娛樂模式需要密碼</h3>' +
        '<p>請家長或老師輸入密碼</p>' +
        '<input id="pwInput" type="password" inputmode="numeric" maxlength="8" autocomplete="off">' +
        '<div class="pwmsg" id="pwMsg"></div>' +
        '<div class="pwbtns"><button class="btn ghost" id="pwCancel">取 消</button>' +
        '<button class="btn" id="pwOk">確 定</button></div>' +
      '</div>';
    document.body.appendChild(box);
    const inp = box.querySelector('#pwInput');
    setTimeout(() => inp.focus(), 60);
    const close = () => box.remove();
    const check = () => {
      if(inp.value.trim() === MODE_PASSWORD){ close(); onOk(); }
      else{
        box.querySelector('#pwMsg').textContent = '密碼不對';
        inp.value = ''; inp.focus();
        box.querySelector('.pwbox').classList.remove('shake');
        void box.offsetWidth;
        box.querySelector('.pwbox').classList.add('shake');
      }
    };
    box.querySelector('#pwOk').onclick = check;
    box.querySelector('#pwCancel').onclick = close;
    inp.onkeydown = (e) => { if(e.key === 'Enter') check(); };
    box.onclick = (e) => { if(e.target === box) close(); };
  }
};

/* ---------- 題型（2026-08-22 Steve：不要只有九九乘法，低年級要 20 以內加減） ----------
   八頁共用同一份出題器，換頁也記得選過的題型。
   Stats 的 key 直接用算式（「7＋8」「12－5」「5×3」），三種題型的統計自然分開。 */
const TOPIC_KEY = 'mul99_topic';
const TOPICS = {
  mul:    {n:'九九乘法', d:'1～9 乘法',           g:'math'},
  add:    {n:'加法',     d:'{r} 以內',            g:'math'},
  sub:    {n:'減法',     d:'{r} 以內，不會出負數', g:'math'},
  addsub: {n:'加減混合', d:'{r} 以內',            g:'math'},
  all:    {n:'全部混合', d:'加減乘一起來',        g:'math'},
  /* 2026-11-03 擴充題型，出題在 assets/topics-extra.js */
  div:      {n:'除法',       d:'九九乘法反過來',       g:'math'},
  numsense: {n:'比大小與數列', d:'比大小、數列、幾個十', g:'math'},
  clock:    {n:'認時鐘',     d:'看圖認幾點幾分',       g:'math'},
  money:    {n:'錢幣與找錢', d:'數錢、100 元找錢',     g:'math'},
  factor:   {n:'倍數與因數', d:'高年級',               g:'math'},
  fraction: {n:'分數比大小', d:'高年級',               g:'math'},
  word:     {n:'英文單字',   d:'看圖選單字',           g:'lang'},
  engbasic: {n:'英文數字顏色星期', d:'one、red、Monday', g:'lang'},
  zi:       {n:'國字認注音', d:'看字選注音',           g:'lang'},
  /* 2026-08-27 Steve：低年級還不會算數學，先練聽發音認符號 */
  zhuyin: {n:'注音符號', d:'聽發音選 ㄅㄆㄇ',     g:'lang'},
  abc:    {n:'英文字母', d:'聽發音選 A～Z',       g:'lang'}
};
const TOPIC_GROUPS = [{k:'math', n:'數學'}, {k:'lang', n:'語文'}];
/* 加減法數字範圍（2026-08-24 Steve：家長要能自己選，不是固定 20 以內） */
const RANGE_KEY = 'mul99_range';
const RANGES = [10, 20, 50, 100];
const Range = {
  get(){ try{ const v = parseInt(localStorage.getItem(RANGE_KEY), 10); return RANGES.includes(v) ? v : 20; }catch(e){ return 20; } },
  set(v){ try{ localStorage.setItem(RANGE_KEY, String(v)); }catch(e){} },
  /* 畫出範圍選單；onChange 回傳新範圍。只有加／減／加減混合／全部混合用得到 */
  bar(el, onChange){
    if(!el) return;
    el.className = 'topicbar';
    el.innerHTML = RANGES.map(v =>
      '<button data-v="' + v + '">' + v + ' 以內</button>').join('');
    const paint = () => [...el.children].forEach(b => b.classList.toggle('on', +b.dataset.v === Range.get()));
    el.onclick = (e) => {
      const b = e.target.closest('button'); if(!b) return;
      Range.set(+b.dataset.v); paint(); onChange && onChange(Range.get());
    };
    paint();
  }
};
const Topic = {
  /* 語文題（注音／字母）只有勇者出擊做得起來，別的小遊戲玩法綁死數字。
     支援的頁面自己把這個打開（battle.html 開頭那一行），沒開的頁面會退回九九乘法，
     題型選單也不會畫出語文那一組——選了卻沒用才是最糟的。 */
  lang: false,
  get(){ try{ const t = localStorage.getItem(TOPIC_KEY); return TOPICS[t] ? t : 'mul'; }catch(e){ return 'mul'; } },
  set(t){ try{ localStorage.setItem(TOPIC_KEY, t); }catch(e){} },
  /* 2026-08-30 Steve：不要偷偷預設九九乘法，要玩家自己點過才算數。
     `get()` 還是保留 fallback（別的地方直接拿去出題，不能回傳空的），這裡另外開一個
     「玩家真的點過嗎」的判斷——單純看 localStorage 裡有沒有東西，跟 get() 的邏輯分開，
     不會互相影響。 */
  chosen(){ try{ return !!TOPICS[localStorage.getItem(TOPIC_KEY)]; }catch(e){ return false; } },
  name(){ return TOPICS[this.get()].n; },
  isMul(){ return this.get() === 'mul'; },
  /* 語文題（注音／字母）：答案是符號不是數字，數字範圍與怪物弱點都用不到 */
  isLang(t){ return TOPICS[t || this.get()].g === 'lang'; },
  needsRange(){ const t = this.get(); return ['add','sub','addsub','all','numsense'].includes(t); },
  /* 畫出題型選單（2026-08-31 改成下拉選單）：Steve 回報「數學」「語文」分頁籤＋一整排
     題型按鈕那頁太空泛、佔位置太多，改成一顆下拉選單，數學／語文用 optgroup 分組
     （只有一組時不分組）。沒點過（chosen()===false）時放一個停用的「請選擇」當預設項，
     逼玩家自己選一個，不再偷偷預設九九乘法——跟舊版按鈕那套規則一樣，只是換了個殼。 */
  bar(el, onChange){
    if(!el) return;
    el.className = 'topicsel';
    const groups = TOPIC_GROUPS.filter(g => Topic.lang || g.k !== 'lang');
    const optsFor = g => Object.keys(TOPICS).filter(k => TOPICS[k].g === g.k).map(k =>
      '<option value="' + k + '">' + TOPICS[k].n + '（' + TOPICS[k].d.replace('{r}', Range.get()) + '）</option>'
    ).join('');
    const paint = () => {
      const has = Topic.chosen();
      const body = groups.length > 1
        ? groups.map(g => '<optgroup label="' + g.n + '">' + optsFor(g) + '</optgroup>').join('')
        : optsFor(groups[0]);
      el.innerHTML =
        '<select>' +
        (has ? '' : '<option value="" disabled selected>請選擇要練的題目</option>') +
        body +
        '</select>';
      if(has) el.querySelector('select').value = Topic.get();
    };
    el.onchange = (e) => {
      const v = e.target.value; if(!v) return;
      Topic.set(v); paint(); onChange && onChange(Topic.get());
    };
    paint();
  }
};
/* ---------- 語文題的符號池（2026-08-27） ----------
   注音 37 個照教育部順序排，索引 +1 就是音檔編號（zy_01～zy_37），
   順序必須跟 tools/make_voice.py 的 ZHUYIN 一模一樣，改一邊要改兩邊。 */
const ZHUYIN_LIST = [
  'ㄅ','ㄆ','ㄇ','ㄈ','ㄉ','ㄊ','ㄋ','ㄌ','ㄍ','ㄎ','ㄏ','ㄐ','ㄑ','ㄒ',
  'ㄓ','ㄔ','ㄕ','ㄖ','ㄗ','ㄘ','ㄙ','ㄚ','ㄛ','ㄜ','ㄝ','ㄞ','ㄟ','ㄠ',
  'ㄡ','ㄢ','ㄣ','ㄤ','ㄥ','ㄦ','ㄧ','ㄨ','ㄩ'
];
const ABC_LIST = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

/* 出一題。weak＝這隻怪害怕的乘法表（只有乘法題用得到，別的題型忽略）
   prev＝上一題（有的話），只用來避免連續兩題長得一樣。
   回傳 {a, b, op, ans, text, key, weak}；text 已經是可以直接放進畫面的字串 */
/* 2026-09-09：乘法題目改用洗牌袋——保證a×b（2~9共64組）全部出完一輪才會重複，取代原本
   makeQOnce()裡「70%機率挑weak數字當被乘數」那段人工加權。那段加權正是2026-09-04查出的
   「常常重複」根因：weak只有1個數字的怪，七成題目都是「同一個數字×?」。均勻覆蓋的洗牌袋
   本來就會常常抽到弱點數字（每個弱點數字佔a或b各1/8的機率），不需要再另外加權。
   不因換怪重置，整個練習過程持續彈，64組出完才重新洗牌下一輪。 */
/* 2026-11-03 Steve：題目要隨機、盡量每一題都考得到，不只九九乘法；也要有「按順序」的選項。
   所有題型共用同一個出題袋 bagPick()：
   ・隨機：整份題庫洗牌，一題一題抽，全部出完一輪才重洗（每題都會考到、不會一直重複）
   ・依序：照題庫順序一題接一題（2×2、2×3…；ㄅㄆㄇ…；Aa Bb…），進度存在這台裝置，換頁也接著練 */
const ORDER_KEY = 'mul99_order', SEQPOS_KEY = 'mul99_seqpos';
const Order = {
  get(){ try{ return localStorage.getItem(ORDER_KEY) === 'seq' ? 'seq' : 'random'; }catch(e){ return 'random'; } },
  set(v){ try{ localStorage.setItem(ORDER_KEY, v); }catch(e){} },
  bar(el, onChange){
    if(!el) return;
    el.className = 'topicbar';
    const opts = [{k:'random', n:'隨機出題'}, {k:'seq', n:'按照順序'}];
    el.innerHTML = opts.map(o => '<button data-v="' + o.k + '">' + o.n + '</button>').join('');
    const paint = () => [...el.children].forEach(b => b.classList.toggle('on', b.dataset.v === Order.get()));
    el.onclick = (e) => {
      const b = e.target.closest('button'); if(!b) return;
      Order.set(b.dataset.v); paint(); onChange && onChange(Order.get());
    };
    paint();
  }
};
const _bags = {};
function bagPick(id, items){
  if(Order.get() === 'seq'){
    let pos = 0, all = {};
    try{ all = JSON.parse(localStorage.getItem(SEQPOS_KEY)) || {}; }catch(e){}
    pos = (all[id] | 0) % items.length;
    all[id] = pos + 1;
    try{ localStorage.setItem(SEQPOS_KEY, JSON.stringify(all)); }catch(e){}
    return items[pos];
  }
  let b = _bags[id];
  if(!b || !b.length){
    b = items.slice();
    for(let i = b.length - 1; i > 0; i--){            // Fisher-Yates 洗牌
      const j = (Math.random() * (i + 1)) | 0;
      [b[i], b[j]] = [b[j], b[i]];
    }
    _bags[id] = b;
  }
  return b.pop();
}
const _pairCache = {};
function pairsOf(id, build){ return _pairCache[id] || (_pairCache[id] = build()); }
function nextMulPair(){
  return bagPick('mul', pairsOf('mul', () => {
    const l = []; for(let a = 2; a <= 9; a++) for(let b = 2; b <= 9; b++) l.push([a, b]); return l; }));
}
function makeQ(weak, prev){
  /* 2026-09-04查出的乘法重複根因已經在上面 nextMulPair() 用洗牌袋治好了。這裡「跟上一題
     長得一樣就重骰」是給加減法／符號題（zhuyin/abc）用的保險，最多重試 8 次（symbol 池
     26～37 個、正常一兩次就會換到不同的，不會卡住；重試完還是一樣也不硬等，直接放行）。 */
  for(let tries = 0; tries < 8; tries++){
    const q = makeQOnce(weak, prev);
    if(!prev || q.key !== prev.key) return q;
  }
  return makeQOnce(weak, prev);
}
let _allRot = 0;
function makeQOnce(weak, prev){
  let t = Topic.get();
  if(!Topic.lang && Topic.isLang(t)) t = 'mul';   // 這一頁不支援語文題就照舊出乘法
  if(t === 'addsub') t = Math.random() < .5 ? 'add' : 'sub';
  if(typeof ExtraQ !== 'undefined' && ExtraQ[t]) return ExtraQ[t]();
  if(t === 'all'){
    t = Order.get() === 'seq' ? ['add','sub','mul'][(_allRot++) % 3] : ['add','sub','mul'][(Math.random()*3)|0];
  }
  /* 語文題：答案是符號不是數字，也沒有弱點加倍那回事 */
  if(t === 'zhuyin'){
    const i = bagPick('zy', ZHUYIN_LIST.map((_, k) => k)), s = ZHUYIN_LIST[i];
    return {a:null, b:null, op:'', ans:s, text:s, key:s, kind:t,
            weak:false, sym:true, clip:'zy_' + String(i+1).padStart(2,'0')};
  }
  if(t === 'abc'){
    const pick = bagPick('abc', ABC_LIST.flatMap((_, k) => [[k, true], [k, false]])), c = ABC_LIST[pick[0]];
    /* 大小寫都要練，但同一題四個選項一定同一種寫法，才不會出現兩個都對 */
    const up = pick[1];
    const s = up ? c : c.toLowerCase();
    return {a:null, b:null, op:'', ans:s, text:s, key:c, kind:t, upper:up,
            weak:false, sym:true, clip:'ab_' + c.toLowerCase()};
  }
  let a, b, op, ans;
  if(t === 'add'){
    const r = Range.get();
    [a, b] = bagPick('add' + r, pairsOf('add' + r, () => {
      const l = []; for(let x = 1; x <= r - 5; x++) for(let y = 1; y <= r - x; y++) l.push([x, y]); return l; }));
    op = '＋'; ans = a + b;
  }else if(t === 'sub'){
    const r = Range.get();
    [a, b] = bagPick('sub' + r, pairsOf('sub' + r, () => {     // 被減數 3～r，減數比它小，答案不會是負的
      const l = []; for(let x = 3; x <= r; x++) for(let y = 1; y < x; y++) l.push([x, y]); return l; }));
    op = '－'; ans = a - b;
  }else{
    [a, b] = nextMulPair();
    op = '×'; ans = a * b;
  }
  const isWeak = !!(op === '×' && weak && (weak.includes(a) || weak.includes(b)));
  return {a, b, op, ans, text: a + ' ' + op + ' ' + b, key: a + op + b, weak:isWeak, kind:t};
}
/* 幫一題湊出 n 個選項（含正解），數字都不重複也不會是負的 */
function makeOptions(q, n){
  n = n || 4;
  if(q.opts) return q.fixed ? q.opts.slice() : q.opts.slice().sort(()=>Math.random()-.5);   // 題型自己給的選項
  if(q.op === '÷'){                                  // 除法：答案是商，混淆項取附近的數
    const c = new Set([q.ans]);
    for(const v of [q.ans+1, q.ans-1, q.ans+2, q.ans-2, q.b, q.ans+3]) if(v >= 1 && c.size < n) c.add(v);
    let e = 4; while(c.size < n) c.add(q.ans + e++);
    return [...c].sort(()=>Math.random()-.5);
  }
  /* 符號題：從同一個池子裡抽幾個不一樣的來當混淆項 */
  if(q.sym){
    const pool = q.kind === 'zhuyin'
      ? ZHUYIN_LIST
      : (q.upper ? ABC_LIST : ABC_LIST.map(c => c.toLowerCase()));
    const cand = new Set([q.ans]);
    let guard = 0;
    while(cand.size < n && guard++ < 400) cand.add(pool[(Math.random()*pool.length)|0]);
    return [...cand].slice(0, n).sort(()=>Math.random()-.5);
  }
  const cand = new Set([q.ans]);
  const near = q.op === '×'
    ? [q.a*(q.b+1), q.a*(q.b-1), (q.a+1)*q.b, (q.a-1)*q.b, q.ans+q.a, q.ans-q.b, q.ans+2, q.ans-3]
    : [q.ans+1, q.ans-1, q.ans+2, q.ans-2, q.ans+3, q.ans-3, q.ans+10, q.ans-10];
  for(const v of near.sort(()=>Math.random()-.5)){
    if(v >= 0 && !cand.has(v)) cand.add(v);
    if(cand.size >= n) break;
  }
  let extra = 1;
  while(cand.size < n){ if(!cand.has(q.ans + extra)) cand.add(q.ans + extra); extra++; }
  return [...cand].slice(0, n).sort(()=>Math.random()-.5);
}

/* ---------- 唸題目（2026-08-27 Steve：低年級還不認得字，題目要唸出來） ----------
   音檔在 assets/voice/，由 tools/make_voice.py 用 edge-tts 產好放著，玩的時候不連網。
   數學題沒辦法每一題都預錄（組合太多），改成數字與運算詞現場接起來唸。
   三段開關：全部唸／只唸注音字母（預設）／全關——數學題每題都唸會拖慢戰鬥節奏。 */
const VOICE_KEY = 'mul99_voice';
const VOICE_MODES = [
  {k:'all',  n:'全部唸',       d:'數學題也唸'},
  {k:'lang', n:'只唸注音字母', d:'數學題安靜'},
  {k:'off',  n:'關閉',         d:'完全不出聲'}
];
const Voice = {
  _cache: {},
  _cur: null,        // 目前正在播的那一串，換題時要能中斷
  _seq: 0,
  /* 2026-08-31 Steve：預設要全部唸出來，不是只唸注音字母 */
  get(){ try{ const v = localStorage.getItem(VOICE_KEY); return VOICE_MODES.some(m=>m.k===v) ? v : 'all'; }catch(e){ return 'all'; } },
  set(v){ try{ localStorage.setItem(VOICE_KEY, v); }catch(e){} },
  /* 這一題該不該唸。符號題只要沒關就唸，數學題只有「全部唸」才唸 */
  on(q){ const m = this.get(); return m !== 'off' && (m === 'all' || !!(q && (q.sym || q.langq))); },
  /* 擴充題型用瀏覽器內建語音唸（不用預錄音檔）；沒有語音就安靜略過 */
  tts(text, lang){
    try{
      if(!text || !window.speechSynthesis) return;
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text); u.lang = lang || 'zh-TW'; u.rate = .9;
      speechSynthesis.speak(u);
    }catch(e){}
  },
  el(clip){
    let a = this._cache[clip];
    /* 2026-09-04：檔名不變、內容換了（重錄語速）就一定要帶版號，不然玩家瀏覽器/Cloudflare
       快取住舊音檔，聽到的還是沒修好的那版——跟 common.js/common.css 要 bump ?v= 同一個教訓。 */
    if(!a){ a = this._cache[clip] = new Audio('assets/voice/' + clip + '.mp3?v=' + GAME_VERSION); a.preload = 'auto'; }
    return a;
  },
  stop(){
    this._seq++;
    try{ window.speechSynthesis && speechSynthesis.cancel(); }catch(e){}
    if(this._cur){ try{ this._cur.pause(); this._cur.currentTime = 0; }catch(e){} this._cur = null; }
  },
  /* 一串音檔接著播。中途換題就整串放棄 */
  async play(clips){
    this.stop();
    const my = this._seq;
    for(const c of clips){
      if(my !== this._seq) return;
      const a = this.el(c);
      this._cur = a;
      try{
        a.currentTime = 0;
        await a.play();
        await new Promise(res => {
          const done = () => { a.removeEventListener('ended', done); res(); };
          a.addEventListener('ended', done);
          setTimeout(done, 2500);           // 音檔壞掉或被擋住也不能卡住整局
        });
        if(my !== this._seq) return;
        /* 2026-09-05：原本150ms是「數字/運算詞/數字/等於」四段時代的間隔，四段每段都隔
           150ms、加起來快半秒死靜音，是Steve回報「太慢、不順」的一部分原因。現在math題
           只剩2段（見Voice.clips()），縮到70ms——段落間還留得出一點呼吸感，但不會拖。 */
        await new Promise(res => setTimeout(res, 70));
      }catch(e){ return; }                  // 還沒互動過會被瀏覽器擋，安靜跳過
    }
    if(my === this._seq) this._cur = null;
  },
  /* 把一題拆成要播的音檔清單。
     2026-09-05：原本「數字／運算詞／數字／等於」四段分開合成再接起來，Steve回報
     「不順、很AI聲音」——四段有三個接點，每個接點的語調都是斷開重來，接越多段越像
     機器人朗讀。改成「數字+運算詞」合成同一段（nop_add_N／nop_sub_N／nop_mul_N，
     跟後面的「數字+等於」neq_N），接點從3個砍到1個，只留最自然的「運算詞→數字」
     那一個斷點。
     2026-09-06：乘法題 a,b 固定 2~9（見 makeQOnce()），只有 64 種組合，改成整句
     「A 乘以 B 等於」一次送給 edge-tts 合成（`mulsent_A_B.mp3`）——完全沒有接點，
     比兩段式更順。加減法範圍 10~100 可調沒辦法全部預錄整句，維持兩段式。 */
  clips(q){
    if(!q) return [];
    if(q.sym) return [q.clip];
    if(q.op === '×' && q.a >= 2 && q.a <= 9 && q.b >= 2 && q.b <= 9) return ['mulsent_' + q.a + '_' + q.b];
    const OPKEY = {'＋':'add', '－':'sub', '×':'mul'};
    const k = OPKEY[q.op];
    if(!k) return [];
    const ok = v => v >= 0 && v <= 100 && Number.isInteger(v);
    if(!ok(q.a) || !ok(q.b)) return [];
    return ['nop_' + k + '_' + q.a, 'neq_' + q.b];
  },
  /* 唸題目。forced＝按喇叭手動重聽，這時不管開關是哪一段都要唸 */
  say(q, forced){
    /* 不唸的時候也要把上一題還在唸的停掉，不然換題了聲音還接著跑 */
    if(!forced && !this.on(q)) return this.stop();
    if(this.get() === 'off' && !forced) return this.stop();
    if(q && q.speak){ this.stop(); return this.tts(q.speak, q.lang); }
    const c = this.clips(q);
    if(c.length) this.play(c);
  },
  /* 答錯時再唸一次正解 */
  sayAns(q){
    if(!this.on(q)) return;
    if(q.speakAns) return this.tts(q.speakAns, q.lang);
    if(q.sym) return this.play([q.clip]);
    if(q.ans >= 0 && q.ans <= 100) this.play(['n_' + q.ans]);
  },
  /* 畫出三段開關；onChange 回傳新設定 */
  bar(el, onChange){
    if(!el) return;
    el.className = 'topicbar';
    el.innerHTML = VOICE_MODES.map(m =>
      '<button data-v="' + m.k + '">' + m.n + '<b>' + m.d + '</b></button>').join('');
    const paint = () => [...el.children].forEach(b => b.classList.toggle('on', b.dataset.v === Voice.get()));
    el.onclick = (e) => {
      const b = e.target.closest('button'); if(!b) return;
      Voice.set(b.dataset.v); paint(); onChange && onChange(Voice.get());
    };
    paint();
  }
};

/* ---------- 每打死 1 隻怪要不要跳出來問繼續（2026-08-31 Steve：要有節奏感，且要能關掉）----------
   預設「ask」：每打死 1 隻（=1關）就跳出完整彈窗問要不要繼續。關掉（auto）就回到舊行為
   ——只顯示「過關」橫幅，自動接下一隻，只有 10 關全破才問。
   2026-09-05：從「每10題」改成「每10隻」（打死一隻怪才算過關，不再是答完幾題）。
   2026-09-06 Steve：「是每打死1隻怪物答對10題就問是否繼續，不是你現在這樣」——原本
   可以登入調整成每10~100隻才問一次（StageQ模組），跟「每擊敗1隻就問」的新設計直接
   衝突，索性拿掉那個可調整的批次大小，固定死每 1 隻就問，STAGE_QCOUNT 相關UI／模組
   一併移除（見 battle.html 拿掉 #stageqrow 那段）。標籤文字拿掉「10隻」的數字，
   因為現在永遠是1隻，講「每10隻」會誤導。 */
const STAGE_ASK_NAME = 'mul99_stageAsk';
const STAGE_ASK_MODES = [
  {k:'ask',  n:'每次都問',   d:'每答對10題、打倒一隻就問要不要繼續'},
  {k:'auto', n:'只提示',    d:'每答對10題顯示過關，自動接著打'}
];
const Stage = {
  get(){ try{ const v = localStorage.getItem(STAGE_ASK_NAME); return STAGE_ASK_MODES.some(m=>m.k===v) ? v : 'ask'; }catch(e){ return 'ask'; } },
  set(v){ try{ localStorage.setItem(STAGE_ASK_NAME, v); }catch(e){} },
  bar(el, onChange){
    if(!el) return;
    el.className = 'topicbar';
    el.innerHTML = STAGE_ASK_MODES.map(m =>
      '<button data-v="' + m.k + '">' + m.n + '<b>' + m.d + '</b></button>').join('');
    const paint = () => [...el.children].forEach(b => b.classList.toggle('on', b.dataset.v === Stage.get()));
    el.onclick = (e) => {
      const b = e.target.closest('button'); if(!b) return;
      Stage.set(b.dataset.v); paint(); onChange && onChange(Stage.get());
    };
    paint();
  }
};

/* ---------- 每 10 題一輪的成績記錄（2026-08-31 Steve：看能不能記錄成績）----------
   只存最近 20 筆，每個角色各記各的（跟 Stats 一樣用 sk() 分格）。純粹給玩家／家長回顧
   節奏用，不影響任何遊戲數值。 */
const HISTORY_KEY = 'mul99_history';
const History = {
  data: (() => { try{ return JSON.parse(localStorage.getItem(sk(HISTORY_KEY))) || []; }catch(e){ return []; } })(),
  add(right, wrong){
    this.data.unshift({t: Date.now(), right, wrong});
    if(this.data.length > 20) this.data.length = 20;
    try{ localStorage.setItem(sk(HISTORY_KEY), JSON.stringify(this.data)); }catch(e){}
  },
  html(n){
    if(!this.data.length) return '<li>還沒有練習紀錄</li>';
    return this.data.slice(0, n || 10).map(r => {
      const d = new Date(r.t);
      const time = String(d.getMonth()+1) + '/' + d.getDate() + ' ' +
        String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0');
      return '<li>' + time + '　✅ ' + r.right + '　❌ ' + r.wrong + '</li>';
    }).join('');
  }
};

/* ---------- 效能自動降級（2026-08-23 Steve：手機跟電腦玩起來都很卡） ----------
   每台機器的體質差很多，與其猜，不如量：連續掉幀就自己把吃效能的東西關掉。
   模式存 localStorage：auto（預設，會自己判斷）／high（全開）／low（一律精簡）。 */
const FX_KEY = 'mul99_fx';
const Fx = {
  get(){ try{ const v = localStorage.getItem(FX_KEY); return ['auto','high','low'].includes(v) ? v : 'auto'; }catch(e){ return 'auto'; } },
  set(v){ try{ localStorage.setItem(FX_KEY, v); }catch(e){} this.apply(); },
  low(){ return document.body.classList.contains('lowfx'); },
  apply(){
    const m = this.get();
    if(m === 'low')  document.body.classList.add('lowfx');
    if(m === 'high') document.body.classList.remove('lowfx');
    if(m === 'auto') this.watch();
  },
  /* 量測：連續 24 幀裡有一半以上超過 32ms（＝低於 30fps）就降級，只降不升，
     免得在邊界上一直來回切、畫面忽好忽壞更難看。
     ⚠ 2026-08-23 抓到的坑：這支原本**永遠不會停**——只要沒降級就一直掛著
     requestAnimationFrame，等於逼瀏覽器每一頁、每一秒都跑滿 60 次完整的渲染流程，
     頁面明明沒事也閒不下來（八頁都中）。改成最多量 6 個視窗（約 2.4 秒）就收工，
     真的要重新判斷再由 recheck() 手動叫（例如開打的時候）。 */
  watch(rounds){
    if(this._watching) return;
    this._watching = true;
    let last = performance.now(), bad = 0, n = 0, win = 0;
    const maxWin = rounds || 6;
    const step = (t) => {
      const dt = t - last; last = t;
      if(dt > 32) bad++;
      if(++n >= 24){
        if(bad >= 12 && !this.low()){
          document.body.classList.add('lowfx');
          this._watching = false;                 // 降過就不用再量了
          return;
        }
        n = 0; bad = 0;
        if(++win >= maxWin){ this._watching = false; return; }   // 量夠了就停，不要一直掛著
      }
      if(this._watching) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  },
  /* 情況變了（例如開打）想再判斷一次就叫這個 */
  recheck(){ if(this.get() === 'auto' && !this.low()) this.watch(6); }
};
addEventListener('DOMContentLoaded', () => Fx.apply());

/* ---------- 頁面控制小按鈕：返回上一層／重新整理，固定左上角，八頁共用 ----------
   2026-08-24 Steve 糾正：「返回上一層」是遊戲裡的上一層，不是瀏覽器的上一頁
   （history.back() 會跳出遊戲去瀏覽器歷史，行為不受控）。
   預設＝回大廳（index.html 就是最上層，這裡沒有更上一層可回）；
   大廳自己（有一步一頁流程）要回上一步時，蓋掉 window.appBack 就好。 */
addEventListener('DOMContentLoaded', () => {
  const box = document.createElement('div');
  box.className = 'pagectrl';
  const isLobby = /(^|\/)index\.html$/.test(location.pathname) || /\/$/.test(location.pathname);
  box.innerHTML =
    /* 2026-09-03 Steve：返回鍵要做明顯一點——加「返回」字、金色實心，跟旁邊兩顆小工具鈕區隔 */
    '<button type="button" class="pcbtn pcback" data-act="back" aria-label="返回上一頁" title="返回上一頁"><span>←</span>返回</button>' +
    '<button type="button" class="pcbtn" data-act="reload" aria-label="重新整理" title="重新整理">⟳</button>' +
    '<button type="button" class="pcbtn" data-act="clearcache" aria-label="清除暫存，抓最新版本" title="畫面怪怪的？點這裡清除暫存，重新載入">🧹</button>' +
    '<span class="pcver" title="目前版本，回報問題時可以附上這個號碼">v' + GAME_VERSION + '</span>';
  box.addEventListener('click', async e => {
    const b = e.target.closest('.pcbtn'); if(!b) return;
    if(b.dataset.act === 'back'){
      if(typeof window.appBack === 'function') window.appBack();
      else if(!isLobby) location.href = 'index.html';   // 子頁面沒定義就回大廳
    }else if(b.dataset.act === 'clearcache'){
      /* 2026-08-30 Steve：畫面出現「HTML 新版、CSS/JS 還是舊快取」對不上的情況
         （常見症狀：版面跑掉、按鈕不見、樣式跟截圖對不上），一般玩家不會用 Ctrl+Shift+R，
         給一顆按鈕自己清。存檔資料（localStorage）不動，只清瀏覽器的網路快取層。 */
      b.textContent = '⏳';
      try{
        if('caches' in window){
          const keys = await caches.keys();
          await Promise.all(keys.map(k => caches.delete(k)));
        }
      }catch(err){}
      try{
        if(navigator.serviceWorker){
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map(r => r.unregister()));
        }
      }catch(err){}
      location.href = location.pathname + '?cb=' + Date.now();
    }else location.reload();
  });
  document.body.appendChild(box);

  /* 品牌角標（只在大廳）：這份 index.html 同時發布到兩個網站
     （tonpair711 帳號 → game.tonpair.com；hunglun2026 帳號 → 9x9game-71q.pages.dev），
     兩邊要各自掛自己的 logo＋連結，靠現場判斷 hostname 決定，不用為此讓 publish.ps1
     分兩份內容。CSS（.brandBadge）只寫在 index.html 自己的 <style> 裡，別頁不需要 */
  if(isLobby){
    const isTonpair = /tonpair/.test(location.hostname);
    const a = document.createElement('a');
    a.className = 'brandBadge';
    a.target = '_blank'; a.rel = 'noopener';
    a.href = isTonpair ? 'https://tonpair.com' : 'https://www.hunglun.com';
    a.title = isTonpair ? '對頻設計 tonpair' : '鴻綸科技';
    a.innerHTML = '<img src="' + (isTonpair ? 'assets/brand-tonpair-light.svg' : 'assets/brand-hunglun-light.webp')
      + '" alt="' + (isTonpair ? '對頻設計' : '鴻綸科技') + '">';
    const row = document.createElement('div');
    row.className = 'brandRow';
    row.appendChild(a);
    const bar = document.getElementById('stepbar');
    if(bar) bar.parentNode.insertBefore(row, bar); else document.body.insertBefore(row, document.body.firstChild);
  }
});

/* ---------- 雲端帳號（2026-08-23 Steve：帳號密碼不能放前端，一定要後端） ----------
   2026-08-31 Steve：改成 9x9game 自己的一套，不再跟「小綸出題小幫手」共用。
   後端在 ClaudeOnly 的 `games/9x9game/worker`（Cloudflare 帳號 tonpair711，儲存用 KV），
   端點與回應格式跟舊的一樣（/api/auth/*、/api/game/save…），驗證走 `X-Session-Token` header。
   這支檔案裡**只會有 token**，密碼打完就送出去、不留在本機。 */
const Cloud = {
  API: 'https://api.tonpair.com',
  GAME: 'mul99',
  TK: 'mul99_token', NM: 'mul99_user',
  token(){ try{ return localStorage.getItem(this.TK) || ''; }catch(e){ return ''; } },
  user(){ try{ return localStorage.getItem(this.NM) || ''; }catch(e){ return ''; } },
  logged(){ return !!this.token(); },
  _set(token, name){
    try{
      if(token){ localStorage.setItem(this.TK, token); localStorage.setItem(this.NM, name || ''); }
      else { localStorage.removeItem(this.TK); localStorage.removeItem(this.NM); }
    }catch(e){}
  },
  async req(path, opt){
    opt = opt || {};
    const headers = Object.assign({'Content-Type':'application/json'}, opt.headers || {});
    if(this.logged()) headers['X-Session-Token'] = this.token();
    const ac = new AbortController(), to = setTimeout(() => ac.abort(), 15000);   // 網路掛住時 15 秒放棄，畫面才不會一直沒反應
    let r;
    try{
      r = await fetch(this.API + path, {
        method: opt.method || 'GET', headers, signal: ac.signal,
        body: opt.body ? JSON.stringify(opt.body) : undefined
      });
    }catch(e){ if(e && e.name === 'AbortError') throw new Error('網路太慢，請稍後再試'); throw e; }
    finally{ clearTimeout(to); }
    let j = null;
    try{ j = await r.json(); }catch(e){}
    if(r.status === 401 && !(j && j.error && j.error.message === '密碼不對')) this._set('');   // token 過期就當作登出；刪除帳號時輸錯密碼不算過期
    if(!j) throw new Error('連不到伺服器');
    if(j.error) throw new Error(j.error.message || '出錯了');   // lunquiz 的錯誤格式是 {error:{message}}
    return j;
  },
  async register(name, password){
    const j = await this.req('/api/auth/register', {method:'POST',
      body:{username:name, password, displayName:name, role:'student'}});
    this._set(j.token, (j.user && j.user.displayName) || name); return j;
  },
  async login(name, password){
    const j = await this.req('/api/auth/login', {method:'POST', body:{username:name, password}});
    this._set(j.token, (j.user && j.user.displayName) || name); return j;
  },
  async logout(){
    // 先請伺服器把這個 token 從 KV 刪掉，再清本機（送不出去也無所謂，本機清掉就等於登出）
    try{ await this.req('/api/auth/logout', {method:'POST'}); }catch(e){}
    this._set('');
  },
  /* 刪除帳號（雲端的帳號、登入憑證、存檔全清）；本機的角色與進度另外由呼叫端決定要不要留 */
  async deleteAccount(password){
    await this.req('/api/auth/delete', {method:'POST', body:{password}});
    this._set('');
  },
  slots(){ return this.req('/api/game/slots?game=' + this.GAME); },
  /* 把整包（進度＋答題統計＋各遊戲最佳成績）打成一份 */
  pack(){
    const best = {};
    try{
      for(let i = localStorage.length - 1; i >= 0; i--){
        const k = localStorage.key(i);
        if(k && k.startsWith('mul99_best_') && k.endsWith('_s' + curSlot())) best[k] = localStorage.getItem(k);
      }
    }catch(e){}
    return {save: Save.d, stats: Stats.data, best: best};
  },
  /* 從雲端拉下來覆蓋本機這一格 */
  /* 只看雲端這一格有什麼，不動本機 */
  async peek(slot){
    const j = await this.req('/api/game/save?game=' + this.GAME + '&slot=' + slot);
    return j.data || null;
  },
  /* 已登入的人開頁時，雲端這一格如果比本機新（例如在別的裝置玩過），就換成雲端的；回傳有沒有換 */
  async refreshIfNewer(){
    if(!this.logged()) return false;
    const slot = curSlot(), d = await this.peek(slot);
    const cut = (d && d.save && d.save._ut) || 0, lut = (Save.peek(slot) || {})._ut || 0;
    if(!d || !cut || cut <= lut) return false;
    return this.apply(slot, d);
  },
  async pull(slot){
    const d = await this.peek(slot);
    if(!d) return false;
    return this.apply(slot, d);
  },
  apply(slot, d){
    try{
      if(d.save)  localStorage.setItem(SAVE_KEY + '_s' + slot, JSON.stringify(d.save));
      if(d.stats) localStorage.setItem(STORE_KEY + '_s' + slot, JSON.stringify(d.stats));
      if(d.best)  for(const k in d.best) if(k.startsWith('mul99_best_')) localStorage.setItem(k, String(d.best[k]));   // 只收最佳成績的鍵，避免存檔內容覆寫登入憑證等其他資料
    }catch(e){}
    return true;
  },
  /* force：使用者明確選了「用這台的」才蓋掉雲端；平常伺服器發現雲端比較新會拒收（回 stale），不讓舊裝置蓋掉新進度 */
  async push(slot, force){
    if(!this.logged()) return false;
    const j = await this.req('/api/game/save', {method:'POST',
      body:{game:this.GAME, slot: slot || curSlot(), data: this.pack(), force: !!force}});
    return !j.stale;
  },
  /* 存檔會很頻繁（每打一隻怪都存），節流：最多每 4 秒傳一次，離開頁面前補傳 */
  _t:null, _dirty:false,
  sync(){
    if(!this.logged()) return;
    this._dirty = true;
    if(this._t) return;
    this._t = setTimeout(() => {
      this._t = null;
      if(!this._dirty) return;
      this._dirty = false;
      this.push().catch(() => { this._dirty = true; });   // 傳失敗要記得還沒傳上去，下次存檔或關頁時再補
    }, 4000);
  },
  /* 關頁面前補傳一次。sendBeacon 沒辦法帶自訂 header（token 就送不出去），
     所以這裡用 keepalive fetch，關頁面之後請求仍會送完 */
  flush(){
    if(!this.logged() || !this._dirty) return;
    this._dirty = false;
    try{
      fetch(this.API + '/api/game/save', {
        method:'POST', keepalive:true,
        headers:{'Content-Type':'application/json', 'X-Session-Token': this.token()},
        body: JSON.stringify({game:this.GAME, slot:curSlot(), data:this.pack()})
      }).catch(()=>{});
    }catch(e){}
  }
};
addEventListener('pagehide', () => Cloud.flush());

/* ---------- 登入視窗（大廳用） ---------- */
function loginBox(onDone, startMode){
  const box = document.createElement('div');
  box.className = 'pwwrap';
  box.innerHTML =
    '<div class="pwbox loginbox">' +
      '<h3 id="lgTitle">登入</h3>' +
      '<p id="lgSub">登入後進度會存在雲端，換手機、換電腦都接得回來</p>' +
      '<input id="lgName" maxlength="16" placeholder="帳號（英文或數字）" autocomplete="username">' +
      '<input id="lgPw" type="password" maxlength="32" placeholder="密碼" autocomplete="current-password">' +
      // 註冊才出現：密碼要打兩次。打錯字自己看不出來（欄位是圓點），
      // 一旦設錯就再也登不進去，這是最該防的一種呆
      '<input id="lgPw2" type="password" maxlength="32" placeholder="再輸入一次密碼" ' +
        'autocomplete="new-password" style="display:none">' +
      /* 2026-09-08 Steve：加個資法保護詳細宣告。只在註冊畫面出現（登入不是新蒐集資料的
         時間點），預設收合成一行摘要，點了才展開完整條文——不強迫每個小朋友/家長在
         能玩之前先讀一大段字，但要看的人找得到、看得懂。 */
      '<details class="pwPrivacy" id="lgPrivacy" style="display:none">' +
        '<summary>只需要帳號和密碼，不問真實姓名或電話，隱私說明如下</summary>' +
        '<p>註冊只會請你填「自訂帳號名稱」與「密碼」，不會問真實姓名、手機、地址或' +
        'email。密碼會先加密雜湊過才存起來，連我們自己都看不到你的原始密碼。</p>' +
        '<p>蒐集這些資料唯一的用途是「登入驗證」與「把你的等級／裝備／答題紀錄接到' +
        '雲端，換手機換電腦也接得回來」。不會用在廣告、不會賣給或分享給第三方、' +
        '不會拿去做這個功能以外的事。資料存在 Cloudflare 的雲端服務上，帳號存在' +
        '期間會一直保留，登出不會刪除。</p>' +
        '<p>國小學生使用建議請家長協助設定帳號。想查詢、更正或刪除已註冊的帳號與' +
        '資料，寄信到 shen@hunglun.com 即可，會盡快處理刪除。</p>' +
      '</details>' +
      '<div class="pwmsg" id="lgMsg"></div>' +
      '<div class="pwbtns">' +
        '<button class="btn ghost" id="lgCancel">取 消</button>' +
        '<button class="btn" id="lgGo">登 入</button>' +
      '</div>' +
      '<button class="swap" id="lgSwap">還沒有帳號？註冊一個</button>' +
    '</div>';
  document.body.appendChild(box);
  let mode = 'login';
  const $$ = id => box.querySelector('#' + id);
  const msg = (t, ok) => { const m = $$('lgMsg'); m.textContent = t; m.style.color = ok ? 'var(--ok)' : 'var(--bad)'; };
  const close = () => box.remove();
  $$('lgSwap').onclick = () => {
    mode = mode === 'login' ? 'reg' : 'login';
    $$('lgTitle').textContent = mode === 'login' ? '登入' : '註冊新帳號';
    $$('lgSub').textContent = mode === 'login'
      ? '登入後進度會存在雲端，換手機、換電腦都接得回來'
      : '帳號請用英文或數字（3～16 字）。密碼請不要跟你其他重要網站一樣';
    $$('lgGo').textContent = mode === 'login' ? '登 入' : '註 冊';
    $$('lgSwap').textContent = mode === 'login' ? '還沒有帳號？註冊一個' : '已經有帳號了，改成登入';
    $$('lgPw').autocomplete = mode === 'login' ? 'current-password' : 'new-password';
    $$('lgPw2').style.display = mode === 'login' ? 'none' : '';
    $$('lgPw2').value = '';
    $$('lgPrivacy').style.display = mode === 'login' ? 'none' : '';
    msg('');
  };
  $$('lgGo').onclick = async () => {
    const n = $$('lgName').value.trim(), p = $$('lgPw').value;
    if(!n || !p) return msg('帳號密碼都要填');
    if(mode === 'reg'){
      const p2 = $$('lgPw2').value;
      if(!p2) return msg('請再輸入一次密碼');
      if(p !== p2){
        msg('兩次密碼不一樣，再試一次');
        $$('lgPw2').value = '';
        $$('lgPw2').focus();
        const bx = box.querySelector('.pwbox');
        bx.classList.remove('shake'); void bx.offsetWidth; bx.classList.add('shake');
        return;
      }
    }
    $$('lgGo').disabled = true;
    msg('連線中…', true);
    try{
      if(mode === 'login') await Cloud.login(n, p);
      else await Cloud.register(n, p);
      msg('成功', true);
      setTimeout(() => { close(); onDone && onDone(); }, 350);
    }catch(e){
      msg(e.message || '出錯了');
      $$('lgGo').disabled = false;
    }
  };
  $$('lgCancel').onclick = close;
  /* 「創建帳號」按鈕直接開在註冊畫面，不用先開登入再手動點「還沒有帳號？」 */
  if(startMode === 'reg') $$('lgSwap').click();
  box.onclick = (e) => { if(e.target === box) close(); };
  [$$('lgName'), $$('lgPw'), $$('lgPw2')].forEach(el =>
    el.onkeydown = (e) => { if(e.key === 'Enter') $$('lgGo').click(); });
  setTimeout(() => $$('lgName').focus(), 60);
}

/* ---------- 連段自動魔法（2026-09-06 Steve：所有練習小遊戲都要套用）----------
   原本只有 battle.html（勇者出擊）有這套「連續答對 combo 到門檻自動放越來越強的具名魔法」。
   Steve 要求 findnum／racing／memory／cloudjump／bubble／gems 的練習模式也一起有。
   門檻表從 battle.html 搬到這裡當唯一正本，battle.html 改成引用同一份（免得兩邊各改各的，
   程式註解裡早就抱怨過這個坑）。
   - battle.html：`spellFor(combo, HERO.spellEarly)` 拿到招式後走自己的 castSpell()（有傷害、
     能秒殺怪、吃 fx_*.webp 特效圖）。
   - 小遊戲：只呼叫 `ComboMagic.show(combo, '連擊詞')`——命中門檻才放，純視覺（整螢幕元素色閃
     ＋置中大字招式名，CSS 自帶不吃素材圖），不影響各遊戲的計分與輸贏。 */
/* 2026-09-08 Steve回報「連擊次數和答對次數對不上」——根因是answer()裡combo會被
   快答加成灌水（見battle.html的說明），跟Gemini A討論9輪後：combo改成嚴格連續
   答對才+1，快答加成搬去別的管道（MP），不再混進這個數字。combo變乾淨之後，
   原本1.3.62那輪「10~550」的門檻表就完全不合理了——550連擊等於要求玩家連續
   答對550題不能錯一題（一題抓3秒，等於零失誤打30分鐘），高階魔法永遠碰不到。
   跟Gemini重新設計成「前密後疏」的17階曲線（3/5/7/9/12/15/18/21/25/29/33/37/
   41/45/48/51/55）：前面幾階密集出現，一般10題關卡/15題Boss關都摸得到基礎
   魔法，答錯歸零也能很快爬回來；後面拉開留給連續打贏好幾隻怪不失誤的高手，
   最高55連擊是認真練過的國小生可以搆到但不是隨手就有的門檻。
   key/vk/name/color/mult/mode/heal全部不動，只改at這個門檻數字。 */
const SPELLS = [
  {at:3,  key:'s3',   vk:'fire',    name:'火球術',   color:'#ff8a3d', mult:1.6,  mode:'fly'},
  {at:5,  key:'s5',   vk:'ice',     name:'冰霜術',   color:'#6ea8ff', mult:2.0,  mode:'fly'},
  {at:7,  key:'s9',   vk:'thunder', name:'落雷術',   color:'#c4b5fd', mult:2.6,  mode:'drop'},
  {at:9,  key:'s12',  vk:'whirl',   name:'破魂旋斬', color:'#7fe6ff', mult:3.2,  mode:'fly'},
  {at:12, key:'s16',  vk:'holy',    name:'聖光審判', color:'#ffe9a8', mult:3.8,  mode:'drop', heal:15},
  {at:15, key:'s25',  vk:'ice',     name:'疾風狂斬', color:'#5cc8ff', mult:4.6,  mode:'fly'},
  {at:18, key:'s35',  vk:'poison',  name:'幻影無雙', color:'#b98bff', mult:5.4,  mode:'drop'},
  {at:21, key:'s45',  vk:'thunder', name:'隕石衝擊', color:'#ff8a3d', mult:6.2,  mode:'drop'},
  {at:25, key:'s55',  vk:'holy',    name:'王者降臨', color:'#ffd76a', mult:7.0,  mode:'drop', heal:30},
  {at:29, key:'s65',  vk:'fire',    name:'龍王破空', color:'#ff9d5c', mult:7.8,  mode:'fly'},
  {at:33, key:'s75',  vk:'whirl',   name:'時空崩裂', color:'#5cf0ff', mult:8.6,  mode:'drop'},
  {at:37, key:'s85',  vk:'poison',  name:'宇宙極光', color:'#c893ff', mult:9.4,  mode:'fly'},
  {at:41, key:'s95',  vk:'ice',     name:'超越限界', color:'#ffffff', mult:10.2, mode:'drop'},
  {at:45, key:'s105', vk:'holy',    name:'九數禁咒', color:'#fff2c2', mult:11.0, mode:'drop', heal:20},
  {at:48, key:'s125', vk:'poison',  name:'熾焰滅殺', color:'#ff6ad5', mult:11.8, mode:'fly'},
  {at:51, key:'s145', vk:'whirl',   name:'虛空終焉', color:'#8fd8ff', mult:12.6, mode:'drop'},
  {at:55, key:'s165', vk:'fire',    name:'乘法神話', color:'#ffe066', mult:13.4, mode:'drop', heal:40}
];
/* combo＝目前連續答對數；early＝提早幾連就放（battle.html 法師 HERO.spellEarly，小遊戲傳 0）。
   超過最後一個門檻之後，每 +10 連擊重播最強那招。命中門檻回招式物件，否則 null。 */
/* 2026-09-08 Steve回報「沒答對10題就跑出連擊技能」——查出來是星辰術士(mage)的
   spellEarly:2職業特性（HEROES表「連擊魔法提早兩連」），combo才8就先觸發了。這輪
   剛把門檻表改成「第一次真的要連續答對10題」（Pass 16）、UI也剛寫死承諾「答對10題」
   （Pass 18），第一個門檻不該再被職業加成繞過，不然文字說的跟實際不一樣。
   做法：第一個門檻（SPELLS[0]）完全不吃early加成，只認原始combo精準等於門檻值才觸發
   ——星辰術士「提早連擊」的職業特色沒有整個拿掉，只是不能拿來繞過「至少答對10題」這個
   新的硬性下限；第二個門檻以後（17/30/40…）early加成照常生效，職業特色還在。 */
function spellFor(c, early){
  early = early || 0;
  if(c < SPELLS[0].at) return null;
  if(c === SPELLS[0].at) return {...SPELLS[0], word: c + ' 連擊！' + SPELLS[0].name};
  const ce = c + early;
  const last = SPELLS[SPELLS.length - 1];
  const sp = (ce > last.at)
    ? ((ce - last.at) % 10 === 0 ? last : null)
    : SPELLS.find(s => s.at === ce);
  return sp ? {...sp, word: ce + ' 連擊！' + sp.name} : null;
}

const ComboMagic = {
  _ready: false,
  _init(){
    if(this._ready) return;
    this._ready = true;
    const st = document.createElement('style');
    st.textContent =
      '.cmagic-flash{position:fixed;inset:0;z-index:80;pointer-events:none;opacity:0;' +
      'background:radial-gradient(circle at 50% 42%,var(--cmc,#fff) 0%,transparent 62%);' +
      'mix-blend-mode:screen}' +
      '.cmagic-flash.on{animation:cmagicFlash .55s ease-out}' +
      '@keyframes cmagicFlash{0%{opacity:0}22%{opacity:.8}100%{opacity:0}}' +
      '.cmagic-word{position:fixed;left:50%;top:36%;z-index:81;pointer-events:none;opacity:0;' +
      'font-weight:900;font-size:clamp(22px,6.4vw,42px);color:#fff;white-space:nowrap;' +
      'letter-spacing:1px;text-shadow:0 2px 0 rgba(0,0,0,.35),0 0 20px var(--cmc,#fff);' +
      'transform:translate(-50%,-50%) scale(.7)}' +
      '.cmagic-word.on{animation:cmagicWord 1s cubic-bezier(.2,1.5,.4,1)}' +
      '@keyframes cmagicWord{0%{opacity:0;transform:translate(-50%,-50%) scale(.7)}' +
      '18%{opacity:1;transform:translate(-50%,-50%) scale(1.06)}' +
      '72%{opacity:1}100%{opacity:0;transform:translate(-50%,-64%) scale(1)}}';
    document.head.appendChild(st);
    this._flash = document.createElement('div'); this._flash.className = 'cmagic-flash';
    this._word  = document.createElement('div'); this._word.className  = 'cmagic-word';
    document.body.append(this._flash, this._word);
  },
  /* 命中門檻就放具名魔法（純視覺）。回傳有沒有放，讓呼叫端決定要不要略過自己的陽春連擊字。 */
  show(combo, word){
    const sp = spellFor(combo);
    if(!sp) return false;
    this._init();
    const col = sp.color;
    this._flash.style.setProperty('--cmc', col);
    this._word.style.setProperty('--cmc', col);
    this._word.textContent = combo + ' ' + (word || '連擊') + '！' + sp.name;
    [this._flash, this._word].forEach(el => {
      el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    });
    try{ if(typeof Sfx !== 'undefined' && Sfx.ok) Sfx.ok(combo); }catch(e){}
    return true;
  }
};


/* ---------- 全域錯誤提示（2026-11-03） ----------
   程式出錯時不要讓小朋友看到一片死寂：頂端掉一條不擋操作的小提示，可以重新載入或關掉。
   每次開頁只提示一次；瀏覽器擋自動播放（NotAllowedError）、播放被中斷（AbortError）這類
   無害的錯誤不算。真正的錯誤內容仍然完整印在 console。 */
(function(){
  let shown = false;
  function bar(code){
    if(shown) return; shown = true;
    const d = document.createElement('div');
    d.setAttribute('role', 'alert');
    d.style.cssText = 'position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:9999;' +
      'max-width:min(92vw,420px);display:flex;gap:10px;align-items:center;padding:10px 14px;' +
      'border-radius:6px;background:#fff;border:1px solid #1e3a5f;color:#1a1a1a;' +
      'font:700 14px/1.4 inherit;box-shadow:0 8px 24px #000a';
    const t = document.createElement('span');
    t.textContent = '小勇士，遊戲打了個瞌睡！（錯號 ' + code + '）';
    const r = document.createElement('button');
    r.textContent = '重新載入'; r.style.cssText = 'padding:6px 10px;border-radius:10px;border:0;' +
      'background:#1e3a5f;color:#fff;font:800 13px inherit;cursor:pointer;white-space:nowrap';
    r.onclick = () => location.reload();
    const x = document.createElement('button');
    x.textContent = '×'; x.setAttribute('aria-label', '關閉');
    x.style.cssText = 'border:0;background:none;color:#5c5c5c;font:800 18px inherit;cursor:pointer';
    x.onclick = () => d.remove();
    d.append(t, r, x); document.body.appendChild(d);
  }
  window.addEventListener('error', e => {
    if(!e.error && !e.message) return;             // 圖片載入失敗之類不算
    if(/ResizeObserver loop/.test(e.message || '')) return;
    bar('E102');
  });
  window.addEventListener('unhandledrejection', e => {
    const n = e.reason && e.reason.name;
    if(n === 'NotAllowedError' || n === 'AbortError') return;
    bar('E103');
  });
})();
