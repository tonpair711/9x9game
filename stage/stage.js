/* 戰鬥舞台（Phaser 3）：骨架版，鏡像模式。
   舊的 DOM 元素（#hero2、#mob）仍負責時間軸與位置（揮擊、擊退、死亡都照舊），
   但圖片隱藏，Phaser 的精靈每一幀貼著它們的位置畫新素材（assets2/）。
   之後角色動作、特效、命中回饋會一項項改成由這裡直接演，不再靠 DOM 動畫。
   啟用：網址加 ?stage=1（過渡期的開關，穩定後改預設開、?stage=old 才退回舊版）。
   素材缺檔時自動退回舊圖，不會出現空舞台。 */
(function(){
  'use strict';
  if(!window.Phaser) return;
  const V = (typeof GAME_VERSION !== 'undefined') ? GAME_VERSION : '0';
  const $ = id => document.getElementById(id);
  const world = $('world');
  if(!world) return;
  document.body.classList.add('stage3');

  const S = { ready:false, tex:{}, bad:{},
    off:{x:0, y:0, sx:1, sy:1, rot:0},          // 主角在 DOM 鏡像位置之上疊加的 Phaser 動作（施法蓄力、衝刺）
    mOff:{x:0, y:0, sx:1, sy:1, rot:0},         // 怪物同理（受擊閃白、擠壓）
    hp:{x:0, y:0, h:0}, mp:{x:0, y:0, h:0},     // 兩人目前的身體中心與高度（畫布座標），特效定位用
    u:1 };
  window.Stage3 = S;
  /* 切換主角姿勢，ms 毫秒後自動回待機（時間用 Phaser 的時鐘） */
  S.setPose = function(name, ms){ const sc = S.scene; if(sc) S.pose2 = { seq: [[name, ms]], t0: sc.time.now, until: sc.time.now + ms }; };
  /* 施法姿勢圖自帶紅色魔法陣：只有暖色（紅橙黃粉）技能用它，冷色（冰、雷、毒、星辰、治療）改用揮擊姿勢，不然冰技能會冒出紅圈 */
  S.castPoseFor = function(color){
    const m = /^#?([0-9a-f]{6})$/i.exec(color || ''); if(!m) return 'cast';
    const n = parseInt(m[1], 16), r = n >> 16, b = n & 255;
    return (r >= 200 && b < 170) ? 'cast' : 'swing';
  };
  /* 姿勢序列：[['wind',150],['swing',250],['follow',250]]，依序切換，結束回待機 */
  S.poseSeq = function(list){ const sc = S.scene; if(!sc) return; const tot = list.reduce((a, b) => a + b[1], 0); S.pose2 = { seq: list, t0: sc.time.now, until: sc.time.now + tot }; };
  S.curPose = function(t){ const p = S.pose2; if(!p || t >= p.until) return null; let e = t - p.t0; for(const [n, ms] of p.seq){ if(e < ms) return n; e -= ms; } return null; };

  class Battle extends Phaser.Scene {
    constructor(){ super('battle'); }
    create(){
      S.scene = this;
      this.heroKey = null; this.mobKey = null;
      this.hero = this.add.image(0, 0, '__DEFAULT').setOrigin(.5, 1).setVisible(false);
      this.mob  = this.add.image(0, 0, '__DEFAULT').setOrigin(.5, 1).setVisible(false);
      this.fx = this.add.container(0, 0);       // 技能與命中特效之後都畫在這一層
      this.load.on('filecomplete', (key) => { S.tex[key] = true; });
      this.load.on('loaderror', (file) => { S.bad[file.key] = true; });
      S.poseMeta = window.__POSES || {};
      S.ready = true;
    }
    want(key, url){
      if(S.tex[key] || S.bad[key] || this.textures.exists(key)) { S.tex[key] = true; return S.tex[key] && !S.bad[key]; }
      if(!this.load.isLoading()){ this.load.image(key, url + '?v=' + V); this.load.start(); }
      return false;
    }
    /* 每一幀：看目前是誰，載對應新素材，把精靈貼到 DOM 元素的位置 */
    update(time){
      if(S.fx && !this.texDone){ S.fx.makeTextures(this); this.texDone = true; }
      // 手機效能：每一幀都量版面會強迫瀏覽器重算排版，世代尺寸與透明度改成隔幾幀才量一次
      this.fr = (this.fr || 0) + 1;
      if(!this.wr || this.fr % 15 === 0){ this.wr = world.getBoundingClientRect(); this.ww = world.offsetWidth; }
      const wr = this.wr;
      const sc = (this.ww && wr.width / this.ww) || 1;
      this.watchFps(time);
      // 主角
      const hk = (typeof HERO !== 'undefined' && HERO.key) ? 'hero_' + HERO.key : null;
      const hEl = $('hero2');
      const hOk = hk && this.want(hk, 'assets2/' + hk + '.webp') && hEl;
      // 姿勢圖（揮擊、施法、受傷、勝利）：有圖就換，過了時間或缺圖就回到待機立繪
      let hKey = hk, hr = 1;
      const pn = hOk && S.poseMeta ? S.curPose(time) : null;
      if(pn){
        const pk = hk + '_' + pn, m = S.poseMeta[pk];
        if(m && this.want(pk, 'assets2/' + pk + '.webp')){ hKey = pk; hr = m.hr; }
      }
      if(hOk) this.place(this.hero, hKey, hEl, wr, sc, time, 0, 1, S.off, S.hp, hr);
      this.hero.setVisible(!!hOk);
      document.body.classList.toggle('stH', !!hOk);
      // 怪物（新素材一律面向左，舊的 flip 旗標是為舊圖設計的，不套用）
      const mk = (typeof mob !== 'undefined' && mob && mob.img) ? (mob.img.match(/(mob_[a-z0-9]+)\./) || [])[1] : null;
      const mEl = $('mob');
      const mOk = mk && this.want(mk, 'assets2/' + mk + '.webp') && mEl;
      if(mOk) this.place(this.mob, mk, mEl, wr, sc, time, 1.7, 0.92, S.mOff, S.mp);
      this.mob.setVisible(!!mOk);
      document.body.classList.toggle('stM', !!mOk);
      /* 姿勢圖預載（2026-12-02）：原本第一次用到才開始載，慢網路時第一次普攻、被打、勝利都只顯示待機圖。
         一次只載一張（want 的規則），而且等怪物圖到位後才補，不跟怪物搶頻寬 */
      if(hOk && mOk && S.poseMeta && !this.load.isLoading()){
        for(const n of ['swing', 'wind', 'follow', 'hurt', 'win', 'cast']){
          const pk = hk + '_' + n;
          if(S.poseMeta[pk] && !this.textures.exists(pk) && !S.bad[pk]){ this.want(pk, 'assets2/' + pk + '.webp'); break; }
        }
      }
    }
    /* 自動降級：連續約 1 秒低於 40fps 就開省電模式（特效粒子減半、殘影減半），回到 55fps 以上才關 */
    watchFps(time){
      this.fa = (this.fa || 0) + 1;
      if(!this.ft0){ this.ft0 = time; return; }
      if(time - this.ft0 < 1000) return;
      if(time - this.ft0 > 2500){ this.fa = 0; this.ft0 = time; return; }      // 分頁在背景再切回來的空窗不算低幀率
      const fps = this.fa * 1000 / (time - this.ft0); this.fa = 0; this.ft0 = time;
      if(fps < 40) S.lite = true; else if(fps > 55 && S.lite && (this.okSec = (this.okSec || 0) + 1) > 4){ S.lite = false; this.okSec = 0; }
      if(fps < 55) this.okSec = 0;
    }
    place(spr, key, el, wr, sc, time, phase, fill, off, pos, hr){
      hr = hr || 1;
      if(spr.texture.key !== key) spr.setTexture(key);
      const r = el.getBoundingClientRect();
      const c = el.__c || (el.__c = {});
      if(this.fr % 15 === 0 || !c.bw){ c.bw = el.offsetWidth; c.bh = el.offsetHeight; }
      const bw = c.bw, bh = c.bh;
      if(!bw || !bh){ return; }
      const tx = spr.texture.getSourceImage();
      // 畫布座標＝螢幕像素（Phaser 的 RESIZE 以螢幕尺寸量），舊元素的排版尺寸要乘 sc 換成螢幕像素
      const k = this.scale.width / wr.width;
      const baseH = bh * sc * k * fill * hr, baseW = baseH * tx.width / tx.height;
      const clamp = v => Math.max(.8, Math.min(1.3, v));
      const kx = clamp(r.width / (bw * sc)), ky = clamp(r.height / (bh * sc));
      const breath = 1 + Math.sin(time / 1000 * 2.4 + phase) * (phase ? .03 : .016);
      const sway = phase ? Math.sin(time / 1000 * 1.7 + phase) * 1.6 : 0;             // 怪物左右輕晃
      S.u = this.scale.height / 300;
      const bob = (phase ? Math.sin(time / 1000 * 2.1 + phase) * 3 : Math.sin(time / 1000 * 2.4) * 1.5) * S.u;   // 上下浮動
      const px = (r.left - wr.left + r.width / 2) * k + off.x * S.u; let py = (r.bottom - wr.top) * k + off.y * S.u - Math.abs(bob) * .5;
      /* 手機窄畫面：怪物（尤其橫向的幽靈、蛇）會佔掉半個戰場，擠到主角身上。
         怪物寬度限制在畫面 36%，並貼右緣（留 6px）；主角不受影響 */
      let fit = 1, pxx = px;
      if(phase){
        const cw = this.scale.width, boss = (typeof mob !== 'undefined' && mob && mob.boss), big = boss ? 1.38 : 1.08;   // Boss 比一般怪大一截才有氣勢
        const dw = baseW * kx * off.sx * big, lim = cw * (boss ? (cw < 500 ? .40 : .46) : .36);
        fit = big; if(dw > lim) fit = big * lim / dw;
        const half = dw * fit / 2;
        const lo = off.x * S.u, base = Math.max(px - lo, cw * .72);   // 待機站位不准太靠左；衝刺位移 off.x 另外疊上去才不會被吃掉
        pxx = Math.min(base + lo, cw - half - 6);
      }
      if(phase) py = Math.min(py, this.scale.height - 2);      // 最高的怪腳不要被戰場下緣切掉
      spr.setPosition(pxx, py);
      spr.setScale(baseW / tx.width * kx * off.sx * fit, baseH / tx.height * ky * breath * off.sy * fit);
      spr.setAngle(off.rot + sway);
      pos.x = pxx; pos.y = py - baseH * ky * off.sy * fit * .5; pos.h = baseH * fit;
      if(this.fr % 4 === 0 || c.o == null){ const o = parseFloat(getComputedStyle(el).opacity); c.o = isNaN(o) ? 1 : o; }
      spr.setAlpha(c.o);
    }
  }

  S.game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: world,
    transparent: true,
    scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
    render: { antialias: true, roundPixels: false, powerPreference: 'high-performance' },
    fps: { target: 60 },
    audio: { noAudio: true },
    banner: false,
    scene: [Battle]
  });
  const cv = S.game.canvas;
  cv.id = 'stageCanvas';
  cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:3;pointer-events:none';
})();
