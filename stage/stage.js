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
      const wr = world.getBoundingClientRect();
      const sc = (wr.width / world.offsetWidth) || 1;
      // 主角
      const hk = (typeof HERO !== 'undefined' && HERO.key) ? 'hero_' + HERO.key : null;
      const hEl = $('hero2');
      const hOk = hk && this.want(hk, 'assets2/' + hk + '.webp') && hEl;
      if(hOk) this.place(this.hero, hk, hEl, wr, sc, time, 0, 1, S.off, S.hp);
      this.hero.setVisible(!!hOk);
      document.body.classList.toggle('stH', !!hOk);
      // 怪物（新素材一律面向左，舊的 flip 旗標是為舊圖設計的，不套用）
      const mk = (typeof mob !== 'undefined' && mob && mob.img) ? (mob.img.match(/(mob_[a-z0-9]+)\./) || [])[1] : null;
      const mEl = $('mob');
      const mOk = mk && this.want(mk, 'assets2/' + mk + '.webp') && mEl;
      if(mOk) this.place(this.mob, mk, mEl, wr, sc, time, 1.7, 0.92, S.mOff, S.mp);
      this.mob.setVisible(!!mOk);
      document.body.classList.toggle('stM', !!mOk);
    }
    place(spr, key, el, wr, sc, time, phase, fill, off, pos){
      if(spr.texture.key !== key) spr.setTexture(key);
      const r = el.getBoundingClientRect();
      const bw = el.offsetWidth, bh = el.offsetHeight;
      if(!bw || !bh){ return; }
      const tx = spr.texture.getSourceImage();
      // 畫布座標＝螢幕像素（Phaser 的 RESIZE 以螢幕尺寸量），舊元素的排版尺寸要乘 sc 換成螢幕像素
      const k = this.scale.width / wr.width;
      const baseH = bh * sc * k * fill, baseW = baseH * tx.width / tx.height;
      const clamp = v => Math.max(.8, Math.min(1.3, v));
      const kx = clamp(r.width / (bw * sc)), ky = clamp(r.height / (bh * sc));
      const breath = 1 + Math.sin(time / 1000 * 2.4 + phase) * .012;
      S.u = this.scale.height / 300;
      const px = (r.left - wr.left + r.width / 2) * k + off.x * S.u, py = (r.bottom - wr.top) * k + off.y * S.u;
      spr.setPosition(px, py);
      spr.setScale(baseW / tx.width * kx * off.sx, baseH / tx.height * ky * breath * off.sy);
      spr.setAngle(off.rot);
      pos.x = px; pos.y = py - baseH * ky * off.sy * .5; pos.h = baseH;
      const o = parseFloat(getComputedStyle(el).opacity);
      spr.setAlpha(isNaN(o) ? 1 : o);
    }
  }

  S.game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: world,
    transparent: true,
    scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
    render: { antialias: true, roundPixels: false },
    audio: { noAudio: true },
    banner: false,
    scene: [Battle]
  });
  const cv = S.game.canvas;
  cv.id = 'stageCanvas';
  cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:3;pointer-events:none';
})();
