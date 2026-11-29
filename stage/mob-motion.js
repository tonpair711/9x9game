/* 怪物的演出：出招殘影與灰塵、Boss 落地震波、擊殺爆裂。
   怪物本身的位移仍由舊 DOM 時間軸負責（Phaser 精靈鏡像它），這裡只補特效。 */
(function(){
  'use strict';
  const S = window.Stage3; if(!S || !S.fx) return;
  const L = S.fx, ADD = Phaser.BlendModes.ADD;

  S.mobAttackFx = function(){
    const sc = S.scene; if(!sc || !sc.mob.visible) return;
    const u = S.u, o = S.mOff;
    sc.tweens.killTweensOf(o); Object.assign(o, { x:0, y:0, sx:1, sy:1, rot:0 });
    sc.tweens.chain({ targets:o, tweens:[                                    // 蓄力下蹲 → 彈出拉長 → 收回
      { sx:1.12, sy:.82, y:3, rot:4, duration:240, ease:'Sine.easeIn' },
      { sx:.9, sy:1.18, y:-4, rot:-6, duration:120, ease:'Cubic.easeOut' },
      { sx:1, sy:1, y:0, rot:0, duration:360, ease:'Back.easeOut', delay:60 }
    ] });
    L.burst(sc, S.mp.x, S.mp.y + 40 * u, { tex:'smoke', tint:[0xb8a98c, 0xd9cdb4], n:5, min:20, max:70, life:420, size:.5 });
    L.after(sc, 90,  () => L.ghost(sc, sc.mob, 0xff7a7a, 260));
    L.after(sc, 170, () => L.ghost(sc, sc.mob, 0xff7a7a, 260));
  };

  S.bossLand = function(){
    const sc = S.scene; if(!sc || !sc.mob.visible) return;
    const u = S.u, x = S.mp.x, y = S.mp.y + 56 * u;
    L.ring(sc, x, y, 0xffd9a0, 10 * u, 130 * u, 520, .9);
    L.after(sc, 90, () => L.ring(sc, x, y, 0xffffff, 6 * u, 90 * u, 420, .8));
    L.burst(sc, x, y, { tex:'smoke', tint:[0x9a8a70, 0xc9b99a], n:16, min:60, max:220, life:700, size:.9, angle:{ min:-200, max:20 } });
    L.burst(sc, x, y, { tex:'spark', tint:[0xffe08a, 0xffffff], n:12, min:80, max:260, life:500, size:.5, rot:true, angle:{ min:-170, max:-10 } });
  };

  /* 擊殺：白光閃一下、彩色碎光往四周散、環形衝擊波 */
  S.deathFx = function(){
    const sc = S.scene; if(!sc || !sc.mob.visible) return;
    const u = S.u, x = S.mp.x, y = S.mp.y, o = S.mOff;
    sc.tweens.killTweensOf(o); Object.assign(o, { x:0, y:0, sx:1, sy:1, rot:0 });
    sc.tweens.add({ targets:o, sx:1.25, sy:.5, rot:14, y:8, duration:420, ease:'Cubic.easeIn' });      // 癱倒壓扁
    L.flash && L.flash(sc, 0xffffff, .25, 120);
    L.ring(sc, x, y, 0xffffff, 8 * u, 120 * u, 460, .9);
    L.after(sc, 110, () => L.ring(sc, x, y, 0xffe08a, 8 * u, 170 * u, 520, .7));
    L.burst(sc, x, y, { tex:'spark', tint:[0xffffff, 0xffe066, 0xff9a3d], n:26, min:90, max:340, life:700, size:.6, rot:true });
    L.burst(sc, x, y, { tex:'dot', tint:[0xffffff, 0xffd9a0], n:18, min:40, max:200, life:800, size:.5 });
  };
})();
