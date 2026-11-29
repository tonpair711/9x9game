/* 特效函式庫：材質全部用程式畫（Canvas 漸層），不依賴任何圖檔；
   元件（光暈、環、爆發、閃電、飛行體…）給 skill-fx.js 與命中回饋組合使用。
   座標一律是 Phaser 畫布座標；S.u 是尺寸單位（畫布高度 / 300），所有大小乘它才會跟著視窗縮放。 */
(function(){
  'use strict';
  const S = window.Stage3; if(!S) return;
  const ADD = Phaser.BlendModes.ADD;
  const L = S.fx = {};

  /* ---------- 材質 ---------- */
  function canvasTex(sc, key, w, h, draw){
    if(sc.textures.exists(key)) return;
    const t = sc.textures.createCanvas(key, w, h); draw(t.getContext(), w, h); t.refresh();
  }
  L.makeTextures = function(sc){
    canvasTex(sc, 'glow', 64, 64, (g, w) => {                 // 柔光圓
      const r = g.createRadialGradient(w/2, w/2, 0, w/2, w/2, w/2);
      r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.35, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r; g.fillRect(0, 0, w, w);
    });
    canvasTex(sc, 'dot', 16, 16, (g, w) => {                  // 小圓點（粒子主力）
      const r = g.createRadialGradient(8, 8, 0, 8, 8, 8);
      r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.6, 'rgba(255,255,255,.9)'); r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r; g.fillRect(0, 0, w, w);
    });
    canvasTex(sc, 'ring', 128, 128, (g, w) => {                // 空心環（衝擊波）
      const r = g.createRadialGradient(64, 64, 44, 64, 64, 62);
      r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(.7, 'rgba(255,255,255,.95)'); r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r; g.fillRect(0, 0, w, w);
    });
    canvasTex(sc, 'spark', 64, 64, (g, w) => {                 // 四芒星
      const c = w/2; g.fillStyle = '#fff'; g.beginPath();
      g.moveTo(c, 0); g.quadraticCurveTo(c, c, w, c); g.quadraticCurveTo(c, c, c, w); g.quadraticCurveTo(c, c, 0, c); g.quadraticCurveTo(c, c, c, 0); g.fill();
    });
    canvasTex(sc, 'shard', 32, 64, (g, w, h) => {              // 冰晶／碎片（細長菱形）
      const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,.55)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(w/2, 0); g.lineTo(w, h*.55); g.lineTo(w/2, h); g.lineTo(0, h*.55); g.closePath(); g.fill();
    });
    canvasTex(sc, 'flame', 48, 80, (g, w, h) => {              // 火舌
      const gr = g.createRadialGradient(w/2, h*.7, 2, w/2, h*.65, h*.55);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.5, 'rgba(255,255,255,.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(w/2, 0); g.bezierCurveTo(w*.95, h*.4, w, h*.8, w/2, h); g.bezierCurveTo(0, h*.8, w*.05, h*.4, w/2, 0); g.fill();
    });
    canvasTex(sc, 'crescent', 128, 128, (g, w) => {            // 月牙刀光
      const gr = g.createLinearGradient(0, w, w, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,.2)');
      g.fillStyle = gr; g.beginPath(); g.arc(w*.5, w*.5, w*.48, Math.PI*1.08, Math.PI*1.92); g.arc(w*.5, w*.82, w*.5, Math.PI*1.9, Math.PI*1.1, true); g.fill();
    });
    canvasTex(sc, 'plus', 32, 32, (g, w) => {                  // 治療十字
      g.fillStyle = '#fff'; g.fillRect(w*.38, 2, w*.24, w-4); g.fillRect(2, w*.38, w-4, w*.24);
    });
    canvasTex(sc, 'streak', 128, 16, (g, w, h) => {            // 速度線／光束
      const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.8, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(w/2, h/2, w/2, h/2.4, 0, 0, Math.PI*2); g.fill();
    });
    canvasTex(sc, 'smoke', 64, 64, (g, w) => {
      const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, 'rgba(255,255,255,.75)'); r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r; g.fillRect(0, 0, w, w);
    });
  };

  /* ---------- 小工具 ---------- */
  L.rgb = hex => parseInt(String(hex).replace('#', '').slice(0, 6), 16);
  L.after = (sc, ms, fn) => sc.time.delayedCall(Math.max(0, ms), fn);
  L.rand = (a, b) => a + Math.random() * (b - a);
  function kill(sc, obj, ms){ sc.time.delayedCall(ms, () => { if(obj && obj.scene) obj.destroy(); }); }
  const D = 20;                                                 // 特效圖層深度（高於主角與怪物）

  /* 光暈：瞬間閃一下並擴散淡出 */
  L.glow = function(sc, x, y, color, size, ms, a0){
    const g = sc.add.image(x, y, 'glow').setTint(color).setBlendMode(ADD).setDepth(D).setAlpha(a0 == null ? .8 : a0).setScale(size * .25 / 64);
    sc.tweens.add({ targets: g, scale: size * 1.1 / 64, alpha: 0, duration: ms, ease: 'Cubic.easeOut', onComplete: () => g.destroy() });
    return g;
  };
  /* 衝擊波環 */
  L.ring = function(sc, x, y, color, r0, r1, ms, a0){
    const g = sc.add.image(x, y, 'ring').setTint(color).setBlendMode(ADD).setDepth(D).setAlpha(a0 == null ? .95 : a0).setScale(r0 / 64);
    sc.tweens.add({ targets: g, scale: r1 / 64, alpha: 0, duration: ms, ease: 'Cubic.easeOut', onComplete: () => g.destroy() });
    return g;
  };
  /* 一次性爆發粒子：tex 材質、n 顆、speed 範圍、life 壽命 */
  L.burst = function(sc, x, y, o){
    const u = S.u * 1.5;
    const em = sc.add.particles(x, y, o.tex || 'dot', {
      emitting: false, lifespan: { min: (o.life || 500) * .7, max: o.life || 500 },
      speed: { min: (o.min || 40) * u, max: (o.max || 160) * u },
      angle: o.angle || { min: 0, max: 360 }, gravityY: (o.gravity || 0) * u,
      scale: { start: (o.size || .6) * u * 1.7, end: 0 }, alpha: { start: 1, end: 0 },
      rotate: o.rot ? { min: 0, max: 360 } : 0, tint: o.tint, blendMode: o.add === false ? 'NORMAL' : 'ADD'
    }).setDepth(D);
    em.explode(Math.max(3, Math.round((o.n || 16) * (S.lite ? .5 : 1))));
    kill(sc, em, (o.life || 500) + 80);
    return em;
  };
  /* 持續噴射的發射器，ms 後自動關閉並清除（用在蓄力、尾焰、火柱） */
  L.stream = function(sc, x, y, o, ms){
    const u = S.u * 1.5;
    const em = sc.add.particles(x, y, o.tex || 'dot', {
      frequency: (o.freq || 30) * (S.lite ? 2 : 1), quantity: o.q || 1, lifespan: { min: (o.life || 500) * .7, max: o.life || 500 },
      speed: { min: (o.min || 10) * u, max: (o.max || 60) * u }, angle: o.angle || { min: 0, max: 360 },
      gravityY: (o.gravity || 0) * u, scale: { start: (o.size || .5) * u * 1.5, end: 0 }, alpha: { start: o.a0 || .9, end: 0 },
      tint: o.tint, blendMode: o.add === false ? 'NORMAL' : 'ADD',
      emitZone: o.zone ? { type: 'random', source: new Phaser.Geom.Circle(0, 0, o.zone * u) } : undefined
    }).setDepth(D);
    sc.time.delayedCall(ms, () => { if(em.scene){ em.stop(); } });
    kill(sc, em, ms + (o.life || 500) + 100);
    return em;
  };
  /* 吸入式蓄力：粒子從四周飛向中心 */
  L.gather = function(sc, x, y, color, ms, radius){
    const u = S.u * 1.5, r = (radius || 50) * u;
    const em = sc.add.particles(x, y, 'dot', {
      frequency: 24, lifespan: 380, scale: { start: .5 * u, end: .05 * u }, alpha: { start: .1, end: 1 }, tint: color, blendMode: 'ADD',
      emitZone: { type: 'edge', source: new Phaser.Geom.Circle(0, 0, r), quantity: 24 },
      moveToX: x, moveToY: y
    }).setDepth(D);
    sc.time.delayedCall(ms, () => { if(em.scene) em.stop(); });
    kill(sc, em, ms + 450);
    return em;
  };
  /* 全畫面閃光 */
  L.flash = function(sc, color, a, ms){
    const w = sc.scale.width, h = sc.scale.height;
    const r = sc.add.rectangle(w/2, h/2, w, h, color, a).setBlendMode(ADD).setDepth(D + 5);
    sc.tweens.add({ targets: r, alpha: 0, duration: ms, onComplete: () => r.destroy() });
  };
  /* 鋸齒閃電：從 (x1,y1) 到 (x2,y2)，閃爍數次後消失 */
  L.bolt = function(sc, x1, y1, x2, y2, color, width, ms, jag){
    const u = S.u * 1.5, g = sc.add.graphics().setDepth(D + 1).setBlendMode(ADD);
    const pts = (() => {
      const n = Math.max(5, Math.round(Math.hypot(x2 - x1, y2 - y1) / (14 * u))), a = [];
      const nx = -(y2 - y1), ny = (x2 - x1), len = Math.hypot(nx, ny) || 1;
      for(let i = 0; i <= n; i++){
        const t = i / n, j = (i === 0 || i === n) ? 0 : L.rand(-1, 1) * (jag || 14) * u;
        a.push({ x: x1 + (x2 - x1) * t + nx / len * j, y: y1 + (y2 - y1) * t + ny / len * j });
      }
      return a;
    })();
    const draw = (w, c, al) => { g.lineStyle(w, c, al); g.beginPath(); g.moveTo(pts[0].x, pts[0].y); pts.forEach(p => g.lineTo(p.x, p.y)); g.strokePath(); };
    g.clear(); draw(width * 3.2 * u, color, .35); draw(width * u, 0xffffff, 1);
    sc.tweens.add({ targets: g, alpha: { from: 1, to: 0 }, duration: ms, ease: 'Quad.easeIn', onComplete: () => g.destroy() });
    return g;
  };
  /* 飛行體：一顆光球從 A 飛到 B，帶尾焰，抵達時呼叫 arrive */
  L.shot = function(sc, x1, y1, x2, y2, o, arrive){
    const u = S.u * 1.5;
    const head = sc.add.image(x1, y1, o.tex || 'glow').setTint(o.color).setBlendMode(ADD).setDepth(D + 1).setScale((o.size || 1) * u * .06 * 4);
    if(o.tex === 'streak' || o.tex === 'shard' || o.tex === 'crescent') head.setRotation(Math.atan2(y2 - y1, x2 - x1) + (o.tex === 'shard' ? Math.PI/2 : 0));
    const trail = sc.add.particles(0, 0, 'dot', {
      follow: head, frequency: 16, lifespan: 260, scale: { start: (o.trail || .7) * u, end: 0 }, alpha: { start: .9, end: 0 },
      tint: o.color2 || o.color, blendMode: 'ADD', speed: { min: 0, max: 20 * u }
    }).setDepth(D);
    sc.tweens.add({ targets: head, x: x2, y: y2, duration: o.ms || 260, ease: o.ease || 'Cubic.easeIn',
      onComplete: () => { trail.stop(); head.destroy(); kill(sc, trail, 320); arrive && arrive(); } });
    return head;
  };
  /* 主角殘影：把主角精靈複製成半透明剪影淡出 */
  L.ghost = function(sc, spr, color, ms){
    if(!spr || !spr.visible) return;
    if(S.lite && (L._gk = !L._gk)) return;
    const g = sc.add.image(spr.x, spr.y, spr.texture.key).setOrigin(.5, 1).setScale(spr.scaleX, spr.scaleY).setAngle(spr.angle)
      .setTint(color).setAlpha(.55).setBlendMode(ADD).setDepth(spr.depth - 1);
    sc.tweens.add({ targets: g, alpha: 0, duration: ms || 260, onComplete: () => g.destroy() });
  };
  /* 地面裂光（落雷、火柱、冰刺的根部標記） */
  L.groundGlow = function(sc, x, y, color, w, ms){
    const g = sc.add.image(x, y, 'glow').setTint(color).setBlendMode(ADD).setDepth(D - 1).setScale(w * 1.1 / 64, w * .35 / 64).setAlpha(.85);
    sc.tweens.add({ targets: g, alpha: 0, scaleX: g.scaleX * 1.4, duration: ms, onComplete: () => g.destroy() });
  };
  /* 浮動文字（技能名放在更合適的位置時用）*/
  L.shake = (sc, ms, power) => sc.cameras.main.shake(ms, power);
})();
