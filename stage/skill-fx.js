/* 20 招技能：每招一條自己的時間軸（蓄力 → 釋放 → 飛行 → 命中 → 餘波）。
   T＝命中（傷害結算）的毫秒數，遊戲邏輯在 T 才扣血；pose＝主角動作類型（hero-motion.js）。
   run(c)：c.at(ms, fn) 排程、c.hx/hy 主角中心、c.mx/my 怪物中心、c.col 主色、c.u 尺寸單位。
   元素家族：風、火、冰、雷、毒、聖光。每招的編排刻意不同，不是同一組換色。 */
(function(){
  'use strict';
  const S = window.Stage3; if(!S || !S.fx) return;
  const L = S.fx, ADD = Phaser.BlendModes.ADD, R = L.rand;
  const K = S.skills = {};

  /* 小零件 */
  const img = (c, x, y, tex, tint, o) => {
    const g = c.sc.add.image(x, y, tex).setTint(tint).setBlendMode(o && o.normal ? 'NORMAL' : ADD).setDepth((o && o.depth) || 21);
    if(o && o.s != null) g.setScale(o.s * c.u); if(o && o.sx != null) g.setScale(o.sx * c.u, o.sy * c.u);
    if(o && o.rot != null) g.setRotation(o.rot); if(o && o.a != null) g.setAlpha(o.a); if(o && o.origin) g.setOrigin(o.origin[0], o.origin[1]);
    return g;
  };
  const tw = (c, cfg) => c.sc.tweens.add(cfg);
  const fade = (c, g, ms, extra) => tw(c, Object.assign({ targets: g, alpha: 0, duration: ms, onComplete: () => g.destroy() }, extra || {}));
  const beam = (c, x1, y1, x2, y2, tint, thick, ms) => {          // 光束：從 A 拉到 B
    const d = Math.hypot(x2 - x1, y2 - y1), g = img(c, x1, y1, 'streak', tint, { origin: [0, .5], a: 1 });
    g.setRotation(Math.atan2(y2 - y1, x2 - x1)).setScale(d / 128, thick * c.u / 16);
    tw(c, { targets: g, scaleY: 0, alpha: 0, duration: ms, ease: 'Quad.easeIn', onComplete: () => g.destroy() });
  };
  const slash = (c, x, y, tint, rot, size, ms) => {               // 月牙刀光：由小變大再淡出
    const g = img(c, x, y, 'crescent', tint, { s: size * .3 / 128, rot: rot, a: 1 });
    tw(c, { targets: g, scale: size * c.u / 128 * 2.2, alpha: 0, duration: ms || 280, ease: 'Cubic.easeOut', onComplete: () => g.destroy() });
  };
  const cross = (c, x, y, tint, size, ms) => { slash(c, x, y, tint, -.6, size, ms); slash(c, x, y, tint, .6 + Math.PI, size, ms); };
  const hitCore = (c, tint, big) => {                              // 命中通用：光暈 + 環 + 火花
    L.glow(c.sc, c.mx, c.my, tint, (big ? 70 : 46) * c.u, big ? 340 : 240, .4);
    L.ring(c.sc, c.mx, c.my, tint, 10 * c.u, (big ? 110 : 70) * c.u, big ? 460 : 340);
    L.burst(c.sc, c.mx, c.my, { tex: 'spark', tint, n: big ? 16 : 9, min: 60, max: big ? 220 : 150, life: 520, size: .5, rot: true });
  };
  const charge = (c, tint, ms, big) => {                           // 蓄力：粒子吸向主角手上的法杖位置
    const x = c.hx + 18 * c.u, y = c.hy - 8 * c.u;
    L.gather(c.sc, x, y, tint, ms, (big ? 70 : 42));
    const g = img(c, x, y, 'glow', tint, { s: .2, a: .9 });
    tw(c, { targets: g, scale: (big ? 2.0 : 1.3) * c.u, duration: ms, ease: 'Sine.easeIn', onComplete: () => { tw(c, { targets: g, alpha: 0, scale: g.scale * 1.8, duration: 160, onComplete: () => g.destroy() }); } });
  };
  const handX = c => c.hx + 20 * c.u, handY = c => c.hy - 10 * c.u;
  const dim = (c, a, ms) => {                                      // 場景壓暗（雷、星、終極技氣氛用）
    const w = c.sc.scale.width, h = c.sc.scale.height;
    const r = c.sc.add.rectangle(w / 2, h / 2, w, h, 0x0a0620, a).setDepth(10);
    tw(c, { targets: r, alpha: 0, duration: ms, ease: 'Quad.easeIn', onComplete: () => r.destroy() });
  };

  /* ============ 風 ============ */
  K.gale2 = { T: 520, total: 900, pose: 'dash', run(c){
    charge(c, c.col, 240);
    [0, 70, 140].forEach((d, i) => c.at(c.T - 140 + d, () => { slash(c, c.mx - 10 * c.u, c.my + (i - 1) * 16 * c.u, c.col, -.5 + i * .5, 70 + i * 10, 240); L.burst(c.sc, c.mx, c.my, { tex: 'streak', tint: c.col, n: 4, min: 80, max: 200, life: 260, size: .5, rot: true }); }));
    c.at(c.T, () => hitCore(c, c.col));
  } };
  K.whirl = { T: 820, total: 1300, pose: 'ranged', run(c){
    charge(c, c.col, 520);
    c.at(c.T - 300, () => {
      for(let i = 0; i < 6; i++) c.at(i * 40, () => {                 // 龍捲：疊起來越來越大的橢圓環，一路往上
        const g = img(c, c.mx, c.my + 40 * c.u - i * 4 * c.u, 'ring', c.col, { sx: (22 + i * 9) / 64, sy: (8 + i * 3) / 64, a: .9 });
        tw(c, { targets: g, y: c.my - (20 + i * 14) * c.u, alpha: 0, angle: 360, duration: 560, ease: 'Sine.easeOut', onComplete: () => g.destroy() });
      });
      L.stream(c.sc, c.mx, c.my + 36 * c.u, { tex: 'dot', tint: [c.col, 0xffffff], freq: 18, life: 600, min: 20, max: 70, angle: { min: 250, max: 290 }, size: .5, zone: 26 }, 520);
    });
    c.at(c.T, () => { hitCore(c, c.col, true); L.shake(c.sc, 160, .004); });
  } };
  K.gust35 = { T: 800, total: 1300, pose: 'ranged', run(c){
    charge(c, c.col, 480, true);
    const w = c.sc.scale.width;
    [-30, 0, 30].forEach((dy, i) => c.at(c.T - 420 + i * 90, () => {  // 三道橫掃全場的風刃，由左掃到右
      const g = img(c, -40 * c.u, c.my + dy * c.u, 'crescent', c.col, { s: .9 + i * .2, rot: 0 });
      tw(c, { targets: g, x: w + 60, duration: 480, ease: 'Cubic.easeIn', onComplete: () => g.destroy() });
      L.stream(c.sc, -20, c.my + dy * c.u, { tex: 'streak', tint: c.col, freq: 16, life: 300, min: 0, max: 20, size: .4 }, 1);
    }));
    c.at(c.T - 100, () => L.burst(c.sc, c.mx, c.my, { tex: 'dot', tint: [0xcfffe0, c.col], n: 22, min: 80, max: 240, life: 700, size: .5, gravity: 40 }));
    c.at(c.T, () => { hitCore(c, c.col, true); L.shake(c.sc, 200, .005); });
  } };

  /* ============ 火 ============ */
  K.flame10 = { T: 620, total: 1000, pose: 'dash', run(c){
    charge(c, c.col, 360);
    c.at(c.T - 100, () => { slash(c, c.mx, c.my - 6 * c.u, 0xffd27a, -.8, 110, 300); slash(c, c.mx, c.my, c.col, -.6, 90, 300); });
    c.at(c.T, () => {
      hitCore(c, c.col);
      L.burst(c.sc, c.mx, c.my, { tex: 'flame', tint: [0xffb347, 0xff5a1f], n: 14, min: 30, max: 130, life: 620, size: .55, gravity: -50 });
    });
  } };
  K.inferno15 = { T: 800, total: 1400, pose: 'ranged', run(c){
    charge(c, c.col, 500);
    c.at(c.T - 360, () => {
      [0, 120, 240].forEach(d => c.at(d, () => L.ring(c.sc, c.mx, c.my + 30 * c.u, c.col, 8 * c.u, 90 * c.u, 520, .8)));
      L.stream(c.sc, c.mx, c.my + 34 * c.u, { tex: 'flame', tint: [0xff9a3d, 0xff4d1a], freq: 20, life: 700, min: 20, max: 60, angle: { min: 255, max: 285 }, size: .6, zone: 50 }, 640);
    });
    c.at(c.T, () => { hitCore(c, c.col, true); L.shake(c.sc, 200, .005); });
  } };
  K.dragon60 = { T: 820, total: 1400, pose: 'ranged', run(c){
    charge(c, c.col, 420, true);
    c.at(c.T - 420, () => {                                          // 龍息：沿著主角到怪物的路徑連續噴火
      const em = L.stream(c.sc, handX(c), handY(c), { tex: 'flame', tint: [0xff9a3d, 0xff5a1f, 0xd62a10], freq: 14, q: 1, life: 420, min: 0, max: 30, size: .45, zone: 6 }, 460);
      const ang = Math.atan2(c.my - handY(c), c.mx - handX(c));
      tw(c, { targets: { t: 0 }, t: 1, duration: 420, onUpdate: (t, tg) => { em.setPosition(handX(c) + (c.mx - handX(c)) * tg.t, handY(c) + (c.my - handY(c)) * tg.t); } });
      beam(c, handX(c), handY(c), c.mx, c.my, 0xffb347, 22, 420);
    });
    c.at(c.T, () => { hitCore(c, c.col, true); L.burst(c.sc, c.mx, c.my, { tex: 'flame', tint: [0xff8a30, 0xff3b1a], n: 22, min: 60, max: 200, life: 700, size: .8, gravity: -30 }); L.flash(c.sc, 0xff8040, .25, 220); L.shake(c.sc, 260, .007); });
  } };
  K.hellfire65 = { T: 900, total: 1500, pose: 'ranged', run(c){
    charge(c, c.col, 520, true);
    dim(c, .3, 1000);
    [-62, 62, 0].forEach((dx, i) => c.at(c.T - 420 + i * 190, () => {   // 三根火柱依序從地面竄起，最後一根正中怪物
      const x = c.mx + dx * c.u, y = c.my + 36 * c.u;
      L.groundGlow(c.sc, x, y, c.col, 90 * c.u, 600);
      L.stream(c.sc, x, y, { tex: 'flame', tint: [0xff9a3d, 0xff4d1a], freq: 18, q: 1, life: 540, min: 40, max: 110, angle: { min: 262, max: 278 }, size: .5, zone: 12 }, 360);
      L.ring(c.sc, x, y, c.col, 6 * c.u, 46 * c.u, 380, .8);
      L.shake(c.sc, 120, .003);
    }));
    c.at(c.T, () => { hitCore(c, c.col, true); L.flash(c.sc, 0xff6a3d, .3, 300); L.shake(c.sc, 320, .009); });
  } };

  /* ============ 冰 ============ */
  K.iceshot8 = { T: 800, total: 1200, pose: 'ranged', run(c){
    charge(c, c.col, 520);
    c.at(c.T - 240, () => L.shot(c.sc, handX(c), handY(c), c.mx, c.my, { tex: 'shard', color: 0xcff2ff, color2: c.col, size: 1.6, ms: 240, ease: 'Quad.easeIn', trail: .6 }));
    c.at(c.T, () => {
      hitCore(c, c.col);
      L.burst(c.sc, c.mx, c.my, { tex: 'shard', tint: [0xffffff, c.col], n: 14, min: 50, max: 200, life: 620, size: .5, rot: true, gravity: 120 });
    });
  } };
  K.ice20 = { T: 820, total: 1400, pose: 'ranged', run(c){
    charge(c, c.col, 480);
    c.at(c.T - 360, () => {
      [-46, -22, 0, 22, 46].forEach((dx, i) => c.at(Math.abs(i - 2) * 70, () => {   // 從怪物腳下往兩側長出的冰刺
        const x = c.mx + dx * c.u, y = c.my + 34 * c.u;
        const g = img(c, x, y, 'shard', i % 2 ? 0xdff6ff : c.col, { sx: 0.5 + (2 - Math.abs(i - 2)) * .12, sy: 0.1, origin: [.5, 1], rot: (dx / 140), a: .95 });
        tw(c, { targets: g, scaleY: (1.0 + (2 - Math.abs(i - 2)) * .45) * c.u * 1.1, duration: 200, ease: 'Back.easeOut' });
        L.groundGlow(c.sc, x, y, c.col, 40 * c.u, 500);
        tw(c, { targets: g, alpha: 0, delay: 420, duration: 260, onComplete: () => g.destroy() });
      }));
    });
    c.at(c.T, () => {
      hitCore(c, c.col, true);
      L.burst(c.sc, c.mx, c.my, { tex: 'shard', tint: [0xffffff, c.col], n: 24, min: 70, max: 240, life: 700, size: .6, rot: true, gravity: 140 });
      L.flash(c.sc, 0xbfe9ff, .2, 200); L.shake(c.sc, 200, .005);
    });
  } };

  /* ============ 雷 ============ */
  K.thunder30 = { T: 760, total: 1200, pose: 'ranged', run(c){
    charge(c, c.col, 420);
    dim(c, .4, 900);
    c.at(c.T - 260, () => { L.glow(c.sc, c.mx, 0, c.col, 90 * c.u, 300, .8); });
    c.at(c.T - 40, () => { L.bolt(c.sc, c.mx + 8 * c.u, -10, c.mx, c.my + 20 * c.u, c.col, 4, 300, 16); L.flash(c.sc, 0xffffff, .22, 110); });
    c.at(c.T, () => {
      hitCore(c, c.col, true); L.groundGlow(c.sc, c.mx, c.my + 34 * c.u, c.col, 110 * c.u, 500); L.shake(c.sc, 280, .008);
      L.burst(c.sc, c.mx, c.my + 20 * c.u, { tex: 'streak', tint: [0xffffff, c.col], n: 12, min: 80, max: 220, life: 380, size: .6, rot: true });
    });
  } };
  K.chainlightning45 = { T: 700, total: 1300, pose: 'ranged', run(c){
    charge(c, c.col, 440);
    c.at(c.T - 60, () => { L.bolt(c.sc, handX(c), handY(c), c.mx, c.my, c.col, 3.4, 240, 12); L.flash(c.sc, 0xffffff, .22, 110); });
    c.at(c.T, () => { hitCore(c, c.col); });
    const pts = [[-70, -40], [60, -60], [-20, 60], [80, 30]];             // 命中後電弧繼續連跳到周圍
    let px = 0, py = 0;
    pts.forEach((p, i) => c.at(c.T + 110 + i * 110, () => {
      const nx = c.mx + p[0] * c.u, ny = c.my + p[1] * c.u;
      L.bolt(c.sc, c.mx + px * c.u, c.my + py * c.u, nx, ny, c.col, 2.6, 200, 10);
      L.burst(c.sc, nx, ny, { tex: 'spark', tint: c.col, n: 6, min: 30, max: 110, life: 360, size: .45, rot: true });
      L.glow(c.sc, nx, ny, c.col, 40 * c.u, 240);
      px = p[0]; py = p[1];
    }));
  } };
  K.star70 = { T: 950, total: 1500, pose: 'ranged', run(c){
    charge(c, c.col, 520, true);
    dim(c, .4, 1300);
    for(let i = 0; i < 5; i++){                                           // 五顆流星依序墜落，最後一顆正好在 T 命中
      const tm = c.T - 320 - (4 - i) * 125, dx = (i - 2) * 38 * c.u, dy = (i % 2 ? 10 : -10) * c.u;
      c.at(tm, () => {
        const sx = c.mx + dx - 160 * c.u, sy = -30, tx = c.mx + dx, ty = c.my + dy + 10 * c.u;
        L.shot(c.sc, sx, sy, tx, ty, { tex: 'spark', color: 0xffffff, color2: c.col, size: 2.4, ms: 320, ease: 'Quad.easeIn', trail: 1 },
          () => { L.burst(c.sc, tx, ty, { tex: 'spark', tint: [0xffffff, c.col], n: 8, min: 40, max: 160, life: 480, size: .5, rot: true }); L.glow(c.sc, tx, ty, c.col, 50 * c.u, 260); L.ring(c.sc, tx, ty, c.col, 6 * c.u, 40 * c.u, 300); L.shake(c.sc, 90, .003); });
      });
    }
    c.at(c.T, () => { hitCore(c, c.col, true); L.flash(c.sc, 0xd6f7ff, .35, 260); L.shake(c.sc, 300, .008); });
  } };
  K.obliterate75 = { T: 1150, total: 1700, pose: 'ranged', run(c){
    dim(c, .45, 1500);
    const x = handX(c), y = handY(c);
    const orb = img(c, x, y, 'glow', c.col, { s: .1, a: 1 });             // 掌心光球越吸越大，旁邊環繞火花
    tw(c, { targets: orb, scale: 1.7 * c.u, duration: c.T - 260, ease: 'Sine.easeIn' });
    L.gather(c.sc, x, y, c.col, c.T - 260, 80);
    L.stream(c.sc, x, y, { tex: 'spark', tint: [0xffffff, c.col], freq: 60, life: 500, min: 20, max: 70, size: .35, zone: 30 }, c.T - 260);
    c.at(c.T - 240, () => {                                               // 光束：粗芯 + 光暈外層 + 沿途火花
      beam(c, x, y, c.mx, c.my, c.col, 52, 420); beam(c, x, y, c.mx, c.my, 0xffffff, 22, 420);
      L.stream(c.sc, x, y, { tex: 'dot', tint: [0xffffff, c.col], freq: 8, q: 2, life: 380, min: 0, max: 90, size: .5, angle: { min: 0, max: 360 } }, 300);
      L.flash(c.sc, c.col, .25, 220);
      tw(c, { targets: orb, alpha: 0, duration: 240, onComplete: () => orb.destroy() });
    });
    c.at(c.T, () => { hitCore(c, c.col, true); L.flash(c.sc, 0xffffff, .55, 320); L.shake(c.sc, 380, .011);
      L.ring(c.sc, c.mx, c.my, 0xffffff, 10 * c.u, 150 * c.u, 560); });
  } };

  /* ============ 毒 ============ */
  K.mark = { T: 560, total: 1500, pose: 'dash', run(c){                  // 破魂突刺：快速直刺，命中後留下紅色破綻印記
    charge(c, c.col, 260);
    c.at(c.T - 160, () => { beam(c, handX(c), handY(c), c.mx, c.my, c.col, 12, 200); L.shot(c.sc, handX(c), handY(c), c.mx, c.my, { tex: 'streak', color: 0xffffff, color2: c.col, size: 1.6, ms: 150, ease: 'Cubic.easeIn', trail: .5 }); });
    c.at(c.T, () => {
      hitCore(c, c.col);
      const a = img(c, c.mx, c.my, 'streak', c.col, { sx: .9, sy: 1.1, rot: Math.PI / 4, a: 1 });   // X 形印記：停留並緩慢脈動
      const b = img(c, c.mx, c.my, 'streak', c.col, { sx: .9, sy: 1.1, rot: -Math.PI / 4, a: 1 });
      [a, b].forEach(g => tw(c, { targets: g, alpha: { from: 1, to: .25 }, duration: 380, yoyo: true, repeat: 2, onComplete: () => g.destroy() }));
    });
  } };
  K.shadowpoison25 = { T: 720, total: 1300, pose: 'ranged', run(c){      // 暗影毒襲：兩枚毒牙從上下咬合，滴出毒液
    charge(c, c.col, 420);
    c.at(c.T - 260, () => {
      const up = img(c, c.mx, c.my - 90 * c.u, 'shard', 0xd6b8ff, { sx: 1.1, sy: 1.6, rot: Math.PI, a: 1, origin: [.5, .5] });
      const dn = img(c, c.mx, c.my + 90 * c.u, 'shard', 0xd6b8ff, { sx: 1.1, sy: 1.6, rot: 0, a: 1, origin: [.5, .5] });
      tw(c, { targets: up, y: c.my - 14 * c.u, duration: 240, ease: 'Cubic.easeIn' });
      tw(c, { targets: dn, y: c.my + 14 * c.u, duration: 240, ease: 'Cubic.easeIn', onComplete: () => { fade(c, up, 220); fade(c, dn, 220); } });
    });
    c.at(c.T, () => {
      hitCore(c, c.col);
      L.burst(c.sc, c.mx, c.my, { tex: 'dot', tint: [0x8a4dff, 0x6aff9a], n: 18, min: 20, max: 110, life: 700, size: .6, gravity: 150, add: false });
      L.stream(c.sc, c.mx, c.my, { tex: 'dot', tint: [0x6aff9a, 0x8a4dff], freq: 50, life: 620, min: 0, max: 18, gravity: 120, size: .4, add: false, zone: 14 }, 500);
    });
  } };
  K.poison50 = { T: 800, total: 1500, pose: 'ranged', run(c){            // 幻毒突襲：毒霧從腳下湧起，泡泡上升
    charge(c, c.col, 460);
    c.at(c.T - 400, () => {
      L.stream(c.sc, c.mx, c.my + 28 * c.u, { tex: 'smoke', tint: [0x7a3fd0, 0x3fbf6a, 0x5a2aa0], freq: 24, q: 2, life: 900, min: 8, max: 38, angle: { min: 230, max: 310 }, size: 1.8, a0: .7, add: false, zone: 40 }, 900);
      L.stream(c.sc, c.mx, c.my + 20 * c.u, { tex: 'ring', tint: 0x9affb0, freq: 90, life: 800, min: 10, max: 40, angle: { min: 250, max: 290 }, size: .16, zone: 34 }, 800);
    });
    c.at(c.T, () => { hitCore(c, 0x9a5cff); L.burst(c.sc, c.mx, c.my, { tex: 'smoke', tint: [0x7a3fd0, 0x3fbf6a], n: 12, min: 30, max: 120, life: 800, size: 1.4, add: false }); L.shake(c.sc, 180, .004); });
  } };

  /* ============ 聖光（回血，目標是主角自己）============ */
  K.heal = { T: 900, total: 1500, pose: 'self', run(c){
    L.stream(c.sc, c.hx, c.hy + 30 * c.u, { tex: 'plus', tint: [0x8affc4, 0xffffff], freq: 60, life: 800, min: 6, max: 26, angle: { min: 255, max: 285 }, size: .35, zone: 30 }, c.T);
    const g = img(c, c.hx, c.hy, 'glow', c.col, { s: .2, a: .6 });
    tw(c, { targets: g, scale: 1.1 * c.u, alpha: .85, duration: c.T, ease: 'Sine.easeIn', onComplete: () => fade(c, g, 360) });
    c.at(c.T, () => { L.ring(c.sc, c.hx, c.hy + 20 * c.u, c.col, 8 * c.u, 80 * c.u, 520); L.burst(c.sc, c.hx, c.hy, { tex: 'plus', tint: [0xffffff, c.col], n: 12, min: 30, max: 110, life: 700, size: .45, gravity: -30 }); });
  } };
  K.holy40 = { T: 1000, total: 1700, pose: 'self', run(c){                // 聖光治癒：一道光柱降在主角身上，羽毛飄落
    c.at(250, () => {
      const pil = img(c, c.hx, c.hy + 34 * c.u, 'streak', c.col, { origin: [0, .5], a: 0 });
      pil.setRotation(-Math.PI / 2).setScale(c.sc.scale.height / 64, 3.2 * c.u / 4);
      tw(c, { targets: pil, alpha: .9, duration: 420, yoyo: true, hold: 220, onComplete: () => pil.destroy() });
      L.stream(c.sc, c.hx, -10, { tex: 'shard', tint: [0xfff3c0, 0xffffff], freq: 50, life: 900, min: 8, max: 24, angle: { min: 80, max: 100 }, size: .3, gravity: 30, zone: 34 }, 700);
    });
    L.stream(c.sc, c.hx, c.hy, { tex: 'spark', tint: [0xffe9a8, 0xffffff], freq: 70, life: 800, min: 6, max: 30, angle: { min: 255, max: 285 }, size: .3, zone: 28 }, c.T);
    c.at(c.T, () => { L.ring(c.sc, c.hx, c.hy + 20 * c.u, c.col, 8 * c.u, 100 * c.u, 560); L.glow(c.sc, c.hx, c.hy, c.col, 100 * c.u, 480); L.flash(c.sc, 0xfff3c0, .18, 260); });
  } };
  K.radiance55 = { T: 1000, total: 1700, pose: 'self', run(c){           // 光輝回復：放射光芒由主角中心展開，星芒向上飄
    const rays = [];
    c.at(c.T - 500, () => {
      for(let i = 0; i < 8; i++){
        const g = img(c, c.hx, c.hy, 'streak', c.col, { origin: [0, .5], a: .0 });
        g.setRotation(i * Math.PI / 4).setScale(.05, .9 * c.u / 4);
        tw(c, { targets: g, scaleX: 1.1 * c.u * 1.1, alpha: { from: .9, to: 0 }, duration: 620, ease: 'Cubic.easeOut', delay: i * 18, onComplete: () => g.destroy() });
        rays.push(g);
      }
      tw(c, { targets: { a: 0 }, a: 1, duration: 620, onUpdate: (t, tg) => rays.forEach(r => r.scene && r.setAngle(r.angle + 1.5)) });
    });
    L.gather(c.sc, c.hx, c.hy, c.col, c.T - 200, 56);
    L.stream(c.sc, c.hx, c.hy + 20 * c.u, { tex: 'spark', tint: [0xffe9a8, 0xffffff], freq: 50, life: 900, min: 10, max: 34, angle: { min: 250, max: 290 }, size: .35, zone: 34 }, c.T + 300);
    c.at(c.T, () => { L.ring(c.sc, c.hx, c.hy + 20 * c.u, 0xffffff, 6 * c.u, 120 * c.u, 600); L.glow(c.sc, c.hx, c.hy, c.col, 130 * c.u, 520); L.flash(c.sc, 0xffe9a8, .25, 300); });
  } };

  /* ============ 終極斬（風系，但是整套裡最重的一招）============ */
  K.ultra80 = { T: 1050, total: 1800, pose: 'dash', run(c){
    dim(c, .35, 1400);
    charge(c, c.col, 560, true);
    c.at(c.T - 200, () => { slash(c, c.mx, c.my, 0xffffff, -.6, 190, 340); });
    c.at(c.T - 100, () => { slash(c, c.mx, c.my, c.col, .6 + Math.PI, 190, 340); });
    c.at(c.T, () => {
      cross(c, c.mx, c.my, 0xffffff, 230, 420);
      hitCore(c, c.col, true);
      for(let i = 0; i < 10; i++){                                         // 放射狀速度線
        const g = img(c, c.mx, c.my, 'streak', c.col, { origin: [0, .5], a: 1 });
        g.setRotation(i * Math.PI / 5 + .1).setScale(.1, .7 * c.u / 4);
        tw(c, { targets: g, scaleX: 1.4 * c.u, alpha: 0, duration: 460, ease: 'Cubic.easeOut', onComplete: () => g.destroy() });
      }
      L.flash(c.sc, 0xffe9a0, .5, 340); L.shake(c.sc, 420, .012);
      L.ring(c.sc, c.mx, c.my, 0xffffff, 10 * c.u, 170 * c.u, 600);
    });
  } };

  /* ---------- 對外入口 ---------- */
  S.runSkill = function(sk){
    const sc = S.scene, def = K[sk.key];
    if(!sc || !def) return null;
    const c = { sc, u: S.u * 1.5, T: def.T, col: L.rgb(sk.color), hx: S.hp.x, hy: S.hp.y, mx: S.mp.x, my: S.mp.y,
      at: (ms, fn) => L.after(sc, ms, fn) };
    def.run(c);
    return def;
  };
})();
