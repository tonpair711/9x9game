/* 17 種連擊魔法：每招各有專屬造型（取代 hero-motion.js 裡共用的光球／光柱版本）。
   時間軸：0 施法蓄力 → 約 700ms 命中（傷害數字與回血另由舊流程負責，不在這裡）。
   S.spellFx(sp) 依 sp.key 找 K[key]，找不到就用 K.default（光球飛行）。 */
(function(){
  'use strict';
  const S = window.Stage3; if(!S || !S.fx) return;
  const L = S.fx, ADD = Phaser.BlendModes.ADD, HIT = 700;

  const img = (c, x, y, tex, tint, o) => {
    o = o || {};
    const g = c.sc.add.image(x, y, tex).setTint(tint).setBlendMode(ADD).setDepth(21).setAlpha(o.a == null ? 1 : o.a);
    if(o.origin) g.setOrigin(o.origin[0], o.origin[1]);
    if(o.rot != null) g.setRotation(o.rot);
    g.setScale(o.sx == null ? 1 : o.sx, o.sy == null ? (o.sx == null ? 1 : o.sx) : o.sy);
    return g;
  };
  const tw = (c, cfg) => c.sc.tweens.add(cfg);
  const fade = (c, g, ms) => tw(c, { targets: g, alpha: 0, duration: ms, onComplete: () => g.destroy() });
  const at = (c, ms, fn) => L.after(c.sc, ms, fn);
  const hand = c => ({ x: c.hx + 36 * c.u, y: c.hy - 24 * c.u });

  /* 命中的共同收尾：光暈＋環＋火花，powerful 時加閃光與震動 */
  function hit(c, big, tint){
    const col = tint == null ? c.col : tint;
    L.glow(c.sc, c.mx, c.my, col, (big ? 190 : 130) * c.u, 420, .95);
    L.ring(c.sc, c.mx, c.my, col, 8 * c.u, (big ? 110 : 74) * c.u, 420, .9);
    L.burst(c.sc, c.mx, c.my, { tex: 'spark', tint: [0xffffff, col], n: big ? 26 : 16, min: 60, max: big ? 280 : 220, life: 520, size: .55, rot: true });
    if(big){ L.flash(c.sc, col, .28, 240); L.shake(c.sc, 260, .007); }
  }
  /* 飛行體（沿路帶尾焰），ms 後呼叫 arrive */
  const shot = (c, from, to, o, ms, arrive) => L.shot(c.sc, from.x, from.y, to.x, to.y, Object.assign({ color: c.col, tex: 'glow', size: 1.4, ms, ease: 'Quad.easeIn', trail: .9 }, o), arrive);
  const charge = (c, ms) => {
    const h = hand(c);
    L.ring(c.sc, c.hx, c.hy + 40 * c.u, c.col, 10 * c.u, 70 * c.u, 420, .8);
    L.gather(c.sc, h.x, h.y, c.col, ms || 260, 46);
  };
  const M = c => ({ x: c.mx, y: c.my });
  /* 直柱光束：從畫面上緣落到 (x, y)，粗細 w（螢幕像素），持續 ms */
  function pillar(c, x, y, tint, w, ms, a){
    const p = img(c, x, y, 'streak', tint, { origin: [0, .5], a: a == null ? .95 : a });
    p.setRotation(-Math.PI / 2).setScale(Math.max(y, 40) / 64, w / 16);
    tw(c, { targets: p, alpha: 0, scaleY: p.scaleY * .2, duration: ms, ease: 'Quad.easeIn', onComplete: () => p.destroy() });
    return p;
  }

  const K = {};
  /* ================= 飛行型 ================= */
  K.default = c => { const h = hand(c); charge(c); at(c, 260, () => shot(c, h, M(c), {}, 440, () => hit(c))); };

  K.s3 = c => {                                                       // 火球術：火球拖著火舌飛出
    const h = hand(c); charge(c);
    at(c, 260, () => {
      const em = L.stream(c.sc, h.x, h.y, { tex: 'flame', tint: [0xffb347, 0xff5a1f], freq: 18, life: 380, min: 0, max: 24, angle: { min: 150, max: 210 }, size: .5, zone: 8 }, 460);
      const o = { t: 0 };
      tw(c, { targets: o, t: 1, duration: 440, ease: 'Quad.easeIn', onUpdate: () => em.setPosition(h.x + (c.mx - h.x) * o.t, h.y + (c.my - h.y) * o.t) });
      shot(c, h, M(c), { size: 1.7, trail: 1.1 }, 440, () => { hit(c, false); L.burst(c.sc, c.mx, c.my, { tex: 'flame', tint: [0xffb347, 0xff5a1f], n: 14, min: 30, max: 130, life: 620, size: .55, gravity: -50 }); });
    });
  };
  K.s5 = c => {                                                       // 冰霜術：三根冰錐呈扇形射出
    const h = hand(c); charge(c);
    at(c, 260, () => [-26, 0, 26].forEach((dy, i) => at(c, i * 70, () =>
      shot(c, h, { x: c.mx, y: c.my + dy * c.u }, { tex: 'shard', color: 0xdff6ff, color2: c.col, size: 1.5, trail: .5, ease: 'Cubic.easeIn' }, 330,
        () => { L.burst(c.sc, c.mx, c.my + dy * c.u, { tex: 'shard', tint: [0xffffff, c.col], n: 8, min: 40, max: 170, life: 560, size: .5, rot: true, gravity: 120 }); if(i === 1) hit(c); }))));
  };
  K.s12 = c => {                                                      // 破魂旋斬：兩道旋轉月牙從主角飛出
    const h = hand(c); charge(c);
    at(c, 260, () => [0, 110].forEach((d, k) => at(c, d, () => {
      const g = img(c, h.x, h.y, 'crescent', k ? 0xffffff : c.col, { sx: 1.1 * c.u * .9, a: 1 });
      tw(c, { targets: g, x: c.mx, y: c.my + (k ? 14 : -14) * c.u, angle: 540, duration: 380, ease: 'Cubic.easeIn', onComplete: () => { g.destroy(); L.ring(c.sc, c.mx, c.my, c.col, 6 * c.u, 60 * c.u, 300); if(k) hit(c); } });
    })));
  };
  K.s25 = c => {                                                      // 疾風狂斬：三道風刃交叉掠過怪物
    charge(c, 200);
    [[-.7, -60, 250], [.55, 60, 360], [0, 0, 470]].forEach((s, i) => at(c, s[2], () => {
      const x0 = c.mx + s[1] * c.u, g = img(c, x0 - 110 * c.u, c.my - 40 * c.u * (i === 2 ? 0 : 1), 'streak', i === 2 ? 0xffffff : c.col, { sx: 1.8 * c.u, sy: 1.4, rot: s[0], a: 1 });
      tw(c, { targets: g, x: x0 + 130 * c.u, duration: 140, ease: 'Cubic.easeIn' }); fade(c, g, 260);
      L.burst(c.sc, c.mx, c.my, { tex: 'streak', tint: [0xffffff, c.col], n: 5, min: 60, max: 180, life: 260, size: .5, rot: true });
      if(i === 2) at(c, 140, () => hit(c));
    }));
  };
  K.s65 = c => {                                                      // 龍王破空：龍息沿路噴火
    const h = hand(c); charge(c, 300);
    at(c, 300, () => {
      const em = L.stream(c.sc, h.x, h.y, { tex: 'flame', tint: [0xff9a3d, 0xff5a1f, 0xd62a10], freq: 12, q: 1, life: 420, min: 0, max: 36, size: .55, zone: 8 }, 420);
      const o = { t: 0 };
      tw(c, { targets: o, t: 1, duration: 360, onUpdate: () => em.setPosition(h.x + (c.mx - h.x) * o.t, h.y + (c.my - h.y) * o.t) });
      const b = img(c, h.x, h.y, 'streak', 0xffb347, { origin: [0, .5], rot: Math.atan2(c.my - h.y, c.mx - h.x), sx: Math.hypot(c.mx - h.x, c.my - h.y) / 128, sy: 2.2 * c.u / 4, a: .8 });
      fade(c, b, 420);
      at(c, 380, () => hit(c, true, 0xff7a30));
    });
  };
  K.s85 = c => {                                                      // 宇宙極光：三條彩帶從主角掃向怪物
    const h = hand(c); charge(c, 300);
    at(c, 300, () => [[0xc893ff, -18], [0x7fe6ff, 0], [0xff9ad5, 18]].forEach((s, i) => at(c, i * 60, () => {
      const len = Math.hypot(c.mx - h.x, c.my - h.y), rot = Math.atan2(c.my - h.y + s[1] * c.u, c.mx - h.x);
      const g = img(c, h.x, h.y + s[1] * c.u, 'streak', s[0], { origin: [0, .5], rot, sx: .05, sy: 2.6 * c.u / 4, a: .95 });
      tw(c, { targets: g, scaleX: len / 128, duration: 300, ease: 'Cubic.easeOut' }); fade(c, g, 520);
      if(i === 2) at(c, 300, () => { hit(c, true); L.stream(c.sc, c.mx, c.my + 20 * c.u, { tex: 'spark', tint: [0xc893ff, 0x7fe6ff], freq: 40, life: 700, min: 10, max: 40, angle: { min: 250, max: 290 }, size: .35, zone: 30 }, 400); });
    })));
  };
  K.s125 = c => {                                                     // 熾焰滅殺：粉紅烈焰火柱接連竄起，最後一根在怪物腳下
    charge(c, 300);
    [-70, 70, 0].forEach((dx, i) => at(c, 300 + i * 150, () => {
      const x = c.mx + dx * c.u, y = c.my + 38 * c.u;
      L.groundGlow(c.sc, x, y, c.col, 90 * c.u, 560);
      L.stream(c.sc, x, y, { tex: 'flame', tint: [0xff6ad5, 0xffd0f0], freq: 16, q: 1, life: 560, min: 40, max: 120, angle: { min: 262, max: 278 }, size: .55, zone: 12 }, 360);
      L.ring(c.sc, x, y, c.col, 6 * c.u, 46 * c.u, 380, .8);
      if(i === 2) hit(c, true);
    }));
  };

  /* ================= 落下型 ================= */
  K.s9 = c => {                                                       // 落雷術：鋸齒閃電＋地面電光
    charge(c, 260);
    at(c, 380, () => { L.glow(c.sc, c.mx, 0, c.col, 100 * c.u, 280, .8); });
    at(c, 560, () => { L.bolt(c.sc, c.mx + 10 * c.u, -10, c.mx, c.my + 10 * c.u, c.col, 4, 300, 18); L.flash(c.sc, 0xffffff, .22, 100); });
    at(c, 600, () => { L.groundGlow(c.sc, c.mx, c.my + 34 * c.u, c.col, 110 * c.u, 480); L.burst(c.sc, c.mx, c.my + 20 * c.u, { tex: 'streak', tint: [0xffffff, c.col], n: 10, min: 80, max: 220, life: 340, size: .6, rot: true }); hit(c, true); });
  };
  K.s16 = c => {                                                      // 聖光審判：寬光柱＋羽毛
    charge(c, 260);
    at(c, 380, () => { pillar(c, c.mx, c.my + 34 * c.u, 0xfff3c0, 90 * c.u, 520, .9); L.stream(c.sc, c.mx, -10, { tex: 'shard', tint: [0xfff3c0, 0xffffff], freq: 50, life: 800, min: 8, max: 24, angle: { min: 80, max: 100 }, size: .3, gravity: 30, zone: 40 }, 500); });
    at(c, 640, () => hit(c, true, 0xffe9a8));
    at(c, 400, () => L.ring(c.sc, c.hx, c.hy + 30 * c.u, 0xfff3c0, 8 * c.u, 80 * c.u, 520));
  };
  K.s35 = c => {                                                      // 幻影無雙：三個紫色分身依序在怪物周圍斬擊
    charge(c, 200);
    [[-60, -20], [60, -10], [0, 26]].forEach((p, i) => at(c, 260 + i * 140, () => {
      const x = c.mx + p[0] * c.u, y = c.my + p[1] * c.u;
      L.ghost(c.sc, c.sc.hero, 0xb98bff, 360);
      const g = c.sc.add.image(x, c.sc.hero.y, c.sc.hero.texture.key).setOrigin(.5, 1).setScale(c.sc.hero.scaleX, c.sc.hero.scaleY).setTint(0xb98bff).setAlpha(.7).setBlendMode(ADD).setDepth(20);
      g.x = x - Math.sign(p[0] || 1) * 60 * c.u; g.y = c.sc.hero.y + p[1] * c.u;
      tw(c, { targets: g, x, duration: 120, ease: 'Cubic.easeIn' }); fade(c, g, 380);
      const s = img(c, c.mx, c.my, 'streak', 0xffffff, { sx: 1.9 * c.u, sy: 1.3, rot: i * 1.1 - .6, a: 1 }); fade(c, s, 220);
      L.burst(c.sc, c.mx, c.my, { tex: 'spark', tint: [0xffffff, c.col], n: 6, min: 50, max: 160, life: 320, size: .45, rot: true });
      if(i === 2) at(c, 120, () => hit(c, true));
    }));
  };
  K.s45 = c => {                                                      // 隕石衝擊：燃燒的隕石斜著砸下
    charge(c, 260);
    at(c, 330, () => {
      const sx = c.mx - 260 * c.u, sy = -40, pos = { x: sx, y: sy };
      const head = img(c, sx, sy, 'glow', 0xffb347, { sx: 2.2 * c.u * .9, a: 1 }), core = img(c, sx, sy, 'dot', 0xffffff, { sx: 1.8 * c.u, a: 1 });
      const em = L.stream(c.sc, sx, sy, { tex: 'flame', tint: [0xff9a3d, 0xff4d1a], freq: 14, life: 420, min: 0, max: 30, angle: { min: 200, max: 250 }, size: .7, zone: 10 }, 380);
      tw(c, { targets: pos, x: c.mx, y: c.my, duration: 380, ease: 'Quad.easeIn', onUpdate: () => { head.setPosition(pos.x, pos.y); core.setPosition(pos.x, pos.y); em.setPosition(pos.x, pos.y); },
        onComplete: () => { head.destroy(); core.destroy(); hit(c, true, 0xff8a3d); L.burst(c.sc, c.mx, c.my + 20 * c.u, { tex: 'dot', tint: [0xffb347, 0x6a4a3a], n: 18, min: 80, max: 260, life: 700, size: .6, gravity: 220, angle: { min: 200, max: 340 } }); L.groundGlow(c.sc, c.mx, c.my + 34 * c.u, 0xff8a3d, 130 * c.u, 560); } });
    });
  };
  K.s55 = c => {                                                      // 王者降臨：五道金柱圍住怪物，頭頂金環
    charge(c, 260);
    [-84, 84, -42, 42, 0].forEach((dx, i) => at(c, 330 + i * 70, () => { pillar(c, c.mx + dx * c.u, c.my + 36 * c.u, 0xffd76a, (i === 4 ? 70 : 34) * c.u, 460, .9); L.groundGlow(c.sc, c.mx + dx * c.u, c.my + 38 * c.u, 0xffd76a, 60 * c.u, 460); }));
    at(c, 560, () => L.ring(c.sc, c.mx, c.my - 80 * c.u, 0xffe9a8, 14 * c.u, 90 * c.u, 600, .9));
    at(c, 660, () => hit(c, true));
  };
  K.s75 = c => {                                                      // 時空崩裂：三圈向內收縮的環，裂縫張開後爆開
    charge(c, 200);
    [0, 140, 280].forEach(d => at(c, 240 + d, () => { const g = L.ring(c.sc, c.mx, c.my, c.col, 150 * c.u, 10 * c.u, 340, .9); g.setAlpha(.9); }));
    at(c, 560, () => {
      const r = img(c, c.mx, c.my, 'streak', 0xffffff, { sx: .1, sy: 2.4 * c.u / 4, rot: Math.PI / 2 + .25, a: 1 });
      tw(c, { targets: r, scaleX: 3.2 * c.u, duration: 160, ease: 'Cubic.easeOut' }); fade(c, r, 360);
      const r2 = img(c, c.mx, c.my, 'streak', c.col, { sx: 2 * c.u, sy: 1.2 * c.u / 4, rot: -.4, a: 1 }); fade(c, r2, 360);
    });
    at(c, 620, () => hit(c, true));
  };
  K.s95 = c => {                                                      // 超越限界：主角全身發光、放射線爆開後白光衝擊
    L.glow(c.sc, c.hx, c.hy, 0xffffff, 150 * c.u, 560, .9);
    L.gather(c.sc, c.hx, c.hy, 0xffffff, 380, 70);
    at(c, 380, () => {
      for(let i = 0; i < 12; i++){
        const g = img(c, c.hx, c.hy, 'streak', 0xffffff, { origin: [0, .5], rot: i * Math.PI / 6, sx: .1, sy: .6 * c.u / 4, a: .9 });
        tw(c, { targets: g, scaleX: 1.3 * c.u, alpha: 0, duration: 420, ease: 'Cubic.easeOut', onComplete: () => g.destroy() });
      }
    });
    at(c, 460, () => { const h = hand(c); shot(c, h, M(c), { color: 0xffffff, size: 2.4, trail: 1.3, ease: 'Cubic.easeIn' }, 220, () => hit(c, true, 0xffffff)); });
  };
  K.s105 = c => {                                                     // 九數禁咒：怪物頭上一圈九顆光點，依序墜落
    charge(c, 240);
    const cy = c.my - 110 * c.u;
    at(c, 260, () => { L.ring(c.sc, c.mx, cy, 0xfff2c2, 10 * c.u, 90 * c.u, 700, .9); L.glow(c.sc, c.mx, cy, 0xfff2c2, 120 * c.u, 600, .6); });
    for(let i = 0; i < 9; i++){
      const a = i / 9 * Math.PI * 2, x = c.mx + Math.cos(a) * 70 * c.u, y = cy + Math.sin(a) * 18 * c.u;
      at(c, 300 + i * 48, () => { L.glow(c.sc, x, y, 0xfff2c2, 28 * c.u, 160, 1); shot(c, { x, y }, { x: c.mx + (Math.random() - .5) * 30 * c.u, y: c.my }, { size: .9, trail: .5, ease: 'Quad.easeIn' }, 220, () => L.burst(c.sc, c.mx, c.my, { tex: 'spark', tint: [0xffffff, 0xfff2c2], n: 5, min: 40, max: 150, life: 340, size: .4, rot: true })); });
    }
    at(c, 760, () => hit(c, true, 0xfff2c2));
  };
  K.s145 = c => {                                                     // 虛空終焉：能量被吸進怪物身上，一瞬間反向炸開
    charge(c, 200);
    at(c, 240, () => { L.gather(c.sc, c.mx, c.my, c.col, 420, 150); L.gather(c.sc, c.mx, c.my, 0xffffff, 420, 90); L.ring(c.sc, c.mx, c.my, c.col, 170 * c.u, 6 * c.u, 460, .8); });
    at(c, 560, () => L.glow(c.sc, c.mx, c.my, 0xffffff, 60 * c.u, 160, 1));
    at(c, 660, () => { hit(c, true); L.ring(c.sc, c.mx, c.my, 0xffffff, 10 * c.u, 190 * c.u, 600, .9); });
  };
  K.s165 = c => {                                                     // 乘法神話：金色「×」光束交叉，往外炸出光點
    charge(c, 260);
    [Math.PI / 4, -Math.PI / 4].forEach((r, i) => at(c, 340 + i * 90, () => {
      const g = img(c, c.mx, c.my, 'streak', i ? 0xffffff : 0xffe066, { rot: r, sx: .1, sy: 2.4 * c.u / 4, a: 1 });
      tw(c, { targets: g, scaleX: 3.4 * c.u, duration: 200, ease: 'Cubic.easeOut' }); fade(c, g, 520);
    }));
    at(c, 560, () => pillar(c, c.mx, c.my + 30 * c.u, 0xffe066, 50 * c.u, 420, .85));
    at(c, 620, () => { hit(c, true); L.burst(c.sc, c.mx, c.my, { tex: 'plus', tint: [0xffffff, 0xffe066], n: 14, min: 60, max: 240, life: 700, size: .5, rot: true }); });
  };

  S.spellFx = function(sp){
    const sc = S.scene; if(!sc || !sc.hero.visible || !sc.mob.visible) return;
    const c = { sc, u: S.u, col: L.rgb(sp.color || '#ffd76a'), hx: S.hp.x, hy: S.hp.y, mx: S.mp.x, my: S.mp.y };
    S.setPose && S.setPose(S.castPoseFor(sp.color), 700);
    (K[sp.key] || K.default)(c);
  };
})();
