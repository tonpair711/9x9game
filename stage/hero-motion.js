/* 主角與怪物的動作：全部用補間改 S.off / S.mOff（疊加在 DOM 鏡像位置之上）。
   施法三種姿態：ranged 原地蓄力＋前刺、dash 衝到怪物面前、self 對自己（回血）。
   另有普通攻擊的刀光與殘影、命中閃白與擠壓、受擊震退。 */
(function(){
  'use strict';
  const S = window.Stage3; if(!S || !S.fx) return;
  const L = S.fx, ADD = Phaser.BlendModes.ADD;
  const reset = (o) => Object.assign(o, { x:0, y:0, sx:1, sy:1, rot:0 });

  /* 受擊閃光：同一張圖疊一層單色剪影，快速淡出（比直接改原圖色調柔和，不會整顆過曝） */
  function flashOver(sc, spr, color, a0, ms){
    const g = sc.add.image(spr.x, spr.y, spr.texture.key).setOrigin(.5, 1).setScale(spr.scaleX, spr.scaleY).setAngle(spr.angle)
      .setTintFill(color).setAlpha(a0).setDepth(spr.depth + 1);
    sc.tweens.add({ targets: g, alpha: 0, duration: ms, ease: 'Quad.easeOut', onComplete: () => g.destroy() });
  }

  S.pose = function(def){
    const sc = S.scene; if(!sc) return;
    const o = S.off, T = def.T, u = S.u, prev = o.x;
    sc.tweens.killTweensOf(o); reset(o);
    const back = { x:0, y:0, sx:1, sy:1, rot:0, duration:320, ease:'Back.easeOut' };
    if(def.pose === 'dash'){
      const dx = (S.mp.x - (S.hp.x - prev * u)) / u - 70;                         // 停在怪物面前一小段距離
      let lastGhost = 0;
      sc.tweens.chain({ targets:o, tweens:[
        { x:-14, sx:1.06, sy:.92, duration:T * .42, ease:'Sine.easeIn' },
        { x:dx, sx:1.1, sy:.94, rot:3, duration:T * .58, ease:'Cubic.easeIn',
          onUpdate: () => { const t = sc.time.now; if(t - lastGhost > 38){ lastGhost = t; L.ghost(sc, sc.hero, 0x9fd2ff, 300); } } },
        { x:dx + 10, sx:1.04, sy:.98, rot:0, duration:90, ease:'Quad.easeOut' },
        Object.assign({}, back, { duration:380, ease:'Cubic.easeInOut', delay:120 })
      ] });
    }else if(def.pose === 'self'){
      sc.tweens.chain({ targets:o, tweens:[
        { y:-9, sx:.98, sy:1.04, duration:T, ease:'Sine.easeInOut' },
        Object.assign({}, back, { duration:420 })
      ] });
    }else{                                                           // ranged
      sc.tweens.chain({ targets:o, tweens:[
        { x:-9, sx:1.05, sy:.92, rot:-3, duration:T - 170, ease:'Sine.easeIn' },
        { x:18, sx:1.07, sy:.96, rot:4, duration:100, ease:'Cubic.easeOut' },
        Object.assign({}, back, { delay:80, duration:340 })
      ] });
    }
  };

  /* 普通攻擊：DOM 時間軸仍負責位移，這裡補殘影與刀光（命中點 248ms） */
  S.swingFx = function(tier){
    const sc = S.scene; if(!sc || !sc.hero.visible) return;
    const col = tier >= 2 ? 0x9fd2ff : 0xffe9a8;
    L.after(sc, 130, () => L.ghost(sc, sc.hero, col, 280));
    L.after(sc, 190, () => L.ghost(sc, sc.hero, col, 280));
    L.after(sc, 248, () => {
      const g = sc.add.image(S.mp.x - 16 * S.u, S.mp.y, 'crescent').setTint(col).setBlendMode(ADD).setDepth(21).setScale(.25 * S.u).setRotation(-.5);
      sc.tweens.add({ targets:g, scale:1.15 * S.u * (tier >= 2 ? 1.25 : 1), alpha:0, duration:260, ease:'Cubic.easeOut', onComplete:() => g.destroy() });
    });
  };

  /* 怪物受擊：白色短閃（約 80ms）後回到原色，加一下擠壓，不再整顆過曝 */
  S.mobHit = function(crit){
    const sc = S.scene; if(!sc || !sc.mob.visible) return;
    const m = sc.mob, o = S.mOff;
    sc.tweens.killTweensOf(o); reset(o);
    flashOver(sc, m, crit ? 0xfff3b0 : 0xffffff, crit ? .8 : .65, crit ? 170 : 130);
    sc.tweens.chain({ targets:o, tweens:[
      { sx:crit ? 1.2 : 1.12, sy:crit ? .8 : .88, rot:crit ? 9 : 5, x:crit ? 10 : 5, duration:70, ease:'Quad.easeOut' },
      { sx:1, sy:1, rot:0, x:0, duration:340, ease:'Back.easeOut' }
    ] });
  };

  /* 主角受擊：紅色閃一下、往後仰再彈回 */
  /* 血歸零：先往後縮一下，再以腳底為軸往前趴倒、停住不回來（下一場開始時 reset）。
     主角站在戰場最左邊，往後倒會倒出畫面被切掉，所以往怪物的方向倒。總長約 900ms，over() 會等它演完才跳結算卡 */
  S.heroDown = function(){
    const sc = S.scene; if(!sc || !sc.hero.visible) return 0;
    const h = sc.hero, o = S.off;
    sc.tweens.killTweensOf(o); reset(o);
    flashOver(sc, h, 0xff6a6a, .8, 200);
    S.setPose('hurt', 2500);
    sc.tweens.chain({ targets:o, tweens:[
      { x:-12, y:-8, rot:-8, sx:.96, sy:1.05, duration:140, ease:'Quad.easeOut' },
      { x:8, y:0, rot:84, sx:1, sy:.96, duration:520, ease:'Cubic.easeIn' },
      { rot:76, duration:110, ease:'Quad.easeOut' },
      { rot:84, duration:110, ease:'Quad.easeIn' }
    ] });
    return 880;
  };
  S.heroHurt = function(){
    const sc = S.scene; if(!sc || !sc.hero.visible) return;
    const h = sc.hero, o = S.off;
    sc.tweens.killTweensOf(o); reset(o);
    flashOver(sc, h, 0xff6a6a, .7, 160);
    sc.tweens.chain({ targets:o, tweens:[
      { x:-12, rot:-8, sx:.96, sy:1.04, duration:90, ease:'Quad.easeOut' },
      { x:0, rot:0, sx:1, sy:1, duration:360, ease:'Back.easeOut' }
    ] });
    L.burst(sc, S.hp.x, S.hp.y, { tex:'dot', tint:[0xff6a6a, 0xffffff], n:8, min:30, max:110, life:380, size:.45 });
  };


  /* 連擊終結技：DOM 時間軸 900ms（蓄 18%→衝到怪物面前 42% 命中→收回）。
     原本只有舊的 DOM 刀光（已隱藏），畫面上變成突然在主角身上閃一下；
     這裡改成：蓄力姿勢→沿途殘影→命中點在怪物身上出大刀光與衝擊，整段貼著衝刺位置走。 */
  S.finisherFx = function(){
    const sc = S.scene; if(!sc || !sc.hero.visible || !sc.mob.visible) return;
    S.poseSeq && S.poseSeq([['wind', 170], ['swing', 330], ['follow', 400]]);
    const col = 0x9fd2ff;
    for(let t = 170; t <= 380; t += 35) L.after(sc, t, () => L.ghost(sc, sc.hero, col, 320));
    L.after(sc, 378, () => {
      const u = S.u, x = S.mp.x - 10 * u, y = S.mp.y;
      for(let i = 0; i < 3; i++){
        const g = sc.add.image(x, y, 'crescent').setTint(i === 1 ? 0xffffff : col).setBlendMode(ADD).setDepth(21 + i)
          .setScale(.3 * u).setRotation(-.9 + i * .9);
        sc.tweens.add({ targets:g, scale:(1.5 + i * .25) * u, alpha:0, duration:340 + i * 60, delay:i * 45, ease:'Cubic.easeOut', onComplete:() => g.destroy() });
      }
      L.ring(sc, x, y, 0xffffff, 8 * u, 80 * u, 380, .9);
      L.ring(sc, x, y, col, 6 * u, 110 * u, 480, .7);
      L.burst(sc, x, y, { tex:'spark', tint:[0xffffff, col, 0xffe066], n:22, min:90, max:300, life:520, size:.55, rot:true, angle:{ min:-70, max:70 } });
    });
  };


  /* 普通攻擊與終結技：主角真的衝到怪物面前出手，命中點貼在怪物身上，再退回。
     舊的 DOM 位移只有 132px，戰場放寬後離怪物還有幾百 px（Steve：根本沒打到怪物），這裡用 Phaser 偏移取代。 */
  S.dashAttack = function(T, hitK, gap){
    const sc = S.scene; if(!sc || !sc.hero.visible || !sc.mob.visible) return;
    const o = S.off, prev = o.x; sc.tweens.killTweensOf(o); reset(o);
    const dx = (S.mp.x - (S.hp.x - prev * S.u)) / S.u - (gap || 95);      // S.hp 含上一次的位移，要扣掉才是原位
    sc.tweens.chain({ targets:o, tweens:[
      { x:-18, sx:1.04, sy:.94, duration:T * (hitK - .19), ease:'Sine.easeIn' },
      { x:dx, sx:1.08, sy:.97, rot:3, duration:T * .19, ease:'Cubic.easeIn' },
      { x:dx + 8, sx:1.02, sy:1.02, rot:0, duration:T * .07, ease:'Quad.easeOut' },
      { x:0, sx:1, sy:1, rot:0, duration:T * (1 - hitK - .07), ease:'Cubic.easeInOut', delay:T * .06 }
    ] });
  };

  /* 連擊自動魔法：魔法陣在主角腳下 → 光球從法杖飛向怪物（或從怪物頭上落下）→ 命中爆開。
     時間跟 battle.html castSpell 一致：260ms 發射、700ms 命中。 */
  S.spellFx = function(sp){
    const sc = S.scene; if(!sc || !sc.hero.visible || !sc.mob.visible) return;
    const col = L.rgb(sp.color || '#ffd76a'), u = S.u;
    const hx = S.hp.x, hy = S.hp.y, mx = S.mp.x, my = S.mp.y;
    S.setPose && S.setPose(S.castPoseFor(sp && sp.color), 700);
    L.ring(sc, hx, hy + 40 * u, col, 10 * u, 70 * u, 420, .8);
    L.gather(sc, hx + 34 * u, hy - 20 * u, col, 260, 46);
    L.after(sc, 120, () => L.ring(sc, hx, hy + 40 * u, col, 14 * u, 52 * u, 360, .7));
    L.after(sc, 260, () => {
      const arrive = () => {
        L.glow(sc, mx, my, col, 130 * u, 380, .9);
        L.ring(sc, mx, my, col, 8 * u, 74 * u, 380, .85);
        L.burst(sc, mx, my, { tex:'spark', tint:[0xffffff, col], n:16, min:60, max:220, life:480, size:.5, rot:true });
      };
      if(sp.mode === 'drop'){
        const x = mx, y0 = Math.max(10, my - 230 * u);
        L.glow(sc, x, y0, col, 90 * u, 200, .8);
        L.bolt(sc, x, 0, mx, my, col, 16 * u, 300, 6);
        L.shot(sc, x, y0, mx, my, { color:col, tex:'glow', size:1.8, ms:220, ease:'Cubic.easeIn', trail:1.1 }, arrive);
      }else{
        L.glow(sc, hx + 36 * u, hy - 24 * u, col, 80 * u, 180, .9);
        L.shot(sc, hx + 36 * u, hy - 24 * u, mx, my, { color:col, tex:'glow', size:1.4, ms:420, ease:'Quad.easeIn', trail:.9 }, arrive);
      }
    });
  };

  /* 命中碎片與衝擊環（取代 DOM 的 shards／impactAt） */
  S.hitBurst = function(crit, dir){
    const sc = S.scene; if(!sc) return;
    const p = dir === -1 ? S.hp : S.mp, u = S.u;
    L.burst(sc, p.x, p.y, { tex:'spark', tint: crit ? [0xffffff, 0xffe066] : [0xffffff, 0xffd9a0], n: crit ? 12 : 6, min:50, max: crit ? 220 : 140, life:420, size:.5, rot:true,
      angle: dir === -1 ? { min:150, max:210 } : { min:-50, max:50 } });
    L.ring(sc, p.x, p.y, crit ? 0xffe066 : 0xffffff, 6 * u, (crit ? 60 : 42) * u, 300, .85);
  };
})();
