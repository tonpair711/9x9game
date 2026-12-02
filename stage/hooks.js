/* 接線：在不改 battle.html 呼叫端的前提下，把戰鬥函式換成走 Phaser 的版本。
   做法是函式包裝（先留原函式，素材缺或舞台沒就緒時退回原樣）。必須最後載入。 */
(function(){
  'use strict';
  const S = window.Stage3; if(!S || !S.skills) return;
  const live = () => !!(S.scene && S.scene.hero && S.scene.hero.visible && S.scene.mob.visible);
  let curSkill = null;

  const _use = useSkill;
  useSkill = function(key){
    curSkill = SKILLS.find(s => s.key === key) || null;
    try{ return _use.apply(this, arguments); } finally { curSkill = null; }
  };

  const _cast = heroCast;
  heroCast = function(onHit, castKey, dash){
    const def = curSkill && S.skills[curSkill.key];
    if(!def || !live()) return _cast.apply(this, arguments);
    skillBusyUntil = performance.now() + def.total;
    S.runSkill(curSkill);
    S.pose(def);
    S.setPose(def.pose === 'dash' ? 'swing' : S.castPoseFor(curSkill.color), def.total - 150);
    setTimeout(() => { onHit && onHit(); }, def.T);                 // 傷害在命中點結算，跟畫面同一瞬間
  };

  /* 技能的舊式特效（序列幀）改由上面的時間軸負責，這裡擋掉；法術連段等其他呼叫維持原樣 */
  const _fx = playFx;
  playFx = function(key, pt, opt){
    if(live() && key === 'fire' && opt && opt.n === 16) return null;
    if(live() && opt && (SKILLS.some(s => s.fx === opt) || Object.values(SPELL_FX).includes(opt))) return null;
    return _fx.apply(this, arguments);
  };

  const _swing = heroSwing;
  heroSwing = function(onHit, tier){
    if(live()){
      const h = $('hero2'); S.swingFx(tier);
      setTimeout(() => { try{ h._swing && h._swing.cancel(); }catch(e){} }, 0);   // 舊的 132px 位移取消，改由舞台衝到怪物面前
      S.dashAttack(SWING_MS, .40);
      S.poseSeq(S.poseMeta && S.poseMeta['hero_' + HERO.key + '_wind'] ? [['wind', 150], ['swing', 260], ['follow', 300]] : [['swing', 650]]);
    }
    return _swing.apply(this, arguments);
  };

  const _spell = castSpell;
  castSpell = function(sp){ if(live()) S.spellFx(sp); return _spell.apply(this, arguments); };

  const _fin = finisherSwing;
  finisherSwing = function(onHit){
    if(live()){
      S.finisherFx(); S.dashAttack(900, .42, 110);
      setTimeout(() => { try{ $('hero2').getAnimations().forEach(a => { if(!(window.CSSAnimation && a instanceof CSSAnimation)) a.cancel(); }); }catch(e){} }, 0);
    }
    return _fin.apply(this, arguments);
  };

  /* 手機效能：殘影、灰塵、暴擊火焰這些舊的 DOM 特效，舞台已經自己畫了，這裡直接不做（DOM 版會一直建立與刪除節點） */
  const _af = afterImage; afterImage = function(){ if(!live()) return _af.apply(this, arguments); };
  const _du = dust; dust = function(){ if(!live()) return _du.apply(this, arguments); };

  /* 震動：整個戰場 DOM 一起抖在手機上最吃力（量測 CPU 降速 8 倍時單這項就掉 15fps），
     改成只抖 Phaser 畫面（角色與特效），背景不動；省電模式也照樣有，但很便宜 */
  const _shake = shake;
  shake = function(power){
    if(!live()) return _shake.apply(this, arguments);
    const p = (power >= 3 || power === undefined) ? 3 : power >= 2 ? 2 : 1;
    S.scene.cameras.main.shake(140 + p * 60, .004 + p * .003);
  };

  const _hit = hitEffect;
  hitEffect = function(crit, weak, lethal){
    if(live()) S.mobHit(crit);
    return _hit.apply(this, arguments);
  };

  /* 血歸零：結算卡晚一點出（等主角倒下演完）。over(false) 才算輸；過關與全破不動 */
  const _over = over;
  over = function(win){
    if(!win && live() && S.heroDown){
      const ms = S.heroDown();
      const card = $('over');
      const r = _over.apply(this, arguments);
      if(ms){ clearTimeout(window.__overT); card.classList.remove('on'); window.__overT = setTimeout(() => card.classList.add('on'), ms + 350); }
      return r;
    }
    return _over.apply(this, arguments);
  };

  /* 重新開始：倒下的主角要站起來（位移／旋轉歸零、姿勢回待機、結算卡計時取消） */
  const _start = start;
  start = function(){
    if(S.scene){ S.scene.tweens.killTweensOf(S.off); Object.assign(S.off, { x:0, y:0, sx:1, sy:1, rot:0 }); S.pose2 = null; }
    clearTimeout(window.__overT);
    return _start.apply(this, arguments);
  };

  const _hurt = heroHurtAnim;
  heroHurtAnim = function(){
    if(live()){ S.heroHurt(); S.setPose('hurt', 700); }
    return _hurt.apply(this, arguments);
  };

  const _shards = shards;
  shards = function(pt, n, crit, dir){
    if(live()){ S.hitBurst(crit, dir); return; }
    return _shards.apply(this, arguments);
  };
  const _impact = impactAt;
  impactAt = function(pt){ if(!live()) return _impact.apply(this, arguments); };

  const _mAtk = mobAttack;
  mobAttack = function(){ if(live()) S.mobAttackFx(); return _mAtk.apply(this, arguments); };

  const _boss = bossIntro;
  bossIntro = function(){ if(live()) setTimeout(() => S.bossLand(), 500); return _boss.apply(this, arguments); };

  const _death = deathBurst;
  deathBurst = function(){ if(live()) S.deathFx(); return _death.apply(this, arguments); };

  /* 換怪時把上一隻死亡癱倒的擠壓／旋轉歸零（否則下一隻會歪著出場） */
  const _setMob = setMob;
  setMob = function(){
    if(S.scene){ S.scene.tweens.killTweensOf(S.mOff); Object.assign(S.mOff, { x:0, y:0, sx:1, sy:1, rot:0 }); }
    return _setMob.apply(this, arguments);
  };

  const _kill = killMob;
  killMob = function(){ if(live()) S.setPose('win', 1300); return _kill.apply(this, arguments); };

  /* 回血數字出現在主角身上（原本一律在怪物那側） */
  const _dmg = dmgText;
  dmgText = function(text, crit){
    _dmg.apply(this, arguments);
    if(String(text).charAt(0) === '+'){
      const els = W().querySelectorAll('.dmg'), d = els[els.length - 1];
      if(d){ d.style.right = ''; d.style.left = (14 + Math.random() * 12) + '%'; }
    }
  };
})();
