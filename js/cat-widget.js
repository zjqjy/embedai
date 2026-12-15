/* ============================================================
 * cat-widget.js — 全站摸猫组件（S2 猫 IP 交互层；S5-B 播报+睡姿升级；
 *                 S8 拟真日常：吃饭/喝水/舔毛/踱步/犯困/睡觉 + 点击求摸）
 * 自包含零依赖，所有页面可用（独立页 <script> + Butterfly inject bottom）。
 * 功能：
 *   1. 右下角常驻小猫：拟真日常状态机（S8）——醒→吃→喝→舔毛→踱步→
 *      犯困→睡→醒自然流转；动作类行为用关键帧轮播，细节用 CSS 补间
 *   2. 点击摸猫 → 打断当前行为进入求摸蹭（咕噜帧+爱心）→ 摸完回原行为
 *      + 全站摸猫计数（localStorage: embedai-cat-pets）
 *   3. 猫播报（S5-A 数据链 /api/stats.json）：醒着时报今日访客数
 *   4. 读完猫睡觉（文章页）：滚到文末强制入睡，滚走解除（S8-C 合并）
 *   5. 逗猫玩具（S5-C）、任意 [data-pet] 摸猫、文末「完」印章
 * 无障碍：prefers-reduced-motion 降级（无状态机/无爱心/无自动切图，
 *         保留计数+播报+印章），组件样式全部内嵌不依赖页面皮肤。
 * ============================================================ */
(function () {
  'use strict';
  var REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var COUNT_KEY = 'embedai-cat-pets';
  var CAT_SRC = '/img/site/emoji-proud.png';
  var CAT_SLEEP_SRC = '/img/site/emoji-sleepy.png';
  var STATS_URL = '/api/stats.json';
  var NIGHT_START = 22;
  var NIGHT_END = 6;

  function petCount() {
    return parseInt(localStorage.getItem(COUNT_KEY) || '0', 10) || 0;
  }
  function addPet(n) {
    var v = petCount() + (n || 1);
    try { localStorage.setItem(COUNT_KEY, String(v)); } catch (e) { /* 隐私模式忽略 */ }
    return v;
  }

  // 爱心：从 (x, y) 视口坐标飘出 n 颗
  function spawnHearts(x, y, n) {
    var layer = document.createElement('div');
    layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9999;overflow:hidden;';
    document.body.appendChild(layer);
    var glyphs = ['❤', '🧡', '💛'];
    for (var i = 0; i < n; i++) {
      var h = document.createElement('span');
      var drift = (Math.random() * 56 - 28);
      h.textContent = glyphs[Math.floor(Math.random() * glyphs.length)];
      h.style.cssText =
        'position:absolute;left:' + (x + (Math.random() * 36 - 18)) + 'px;top:' + (y - 8) + 'px;' +
        'font-size:' + (12 + Math.random() * 10) + 'px;opacity:1;' +
        'transition:transform 1.1s cubic-bezier(0.2,0.8,0.2,1),opacity 1.1s ease;will-change:transform,opacity;';
      layer.appendChild(h);
      void h.offsetWidth;
      (function (el, d) {
        requestAnimationFrame(function () {
          el.style.transform = 'translate(' + d + 'px,-72px) scale(' + (0.8 + Math.random() * 0.6) + ')';
          el.style.opacity = '0';
        });
      })(h, drift);
    }
    setTimeout(function () { layer.remove(); }, 1300);
  }

  // ---- 样式内嵌：组件走到哪样式跟到哪，不依赖页面加载哪套 css ----
  function injectStyles() {
    if (document.getElementById('cat-widget-style')) return;
    var st = document.createElement('style');
    st.id = 'cat-widget-style';
    st.textContent =
      '.cat-pet{position:fixed;left:18px;bottom:18px;z-index:9998;' +
      'background:rgba(255,253,249,.96);border:1px solid rgba(94,78,40,.1);' +
      'border-radius:18px;padding:.4rem .4rem .1rem;cursor:pointer;' +
      'box-shadow:0 1px 2px rgba(74,60,24,.04),0 10px 30px rgba(74,60,24,.08);' +
      'animation:cat-bob 3.2s ease-in-out infinite;transition:box-shadow .25s;}' +
      '.cat-pet:hover{box-shadow:0 2px 4px rgba(74,60,24,.05),0 18px 44px rgba(74,60,24,.12);}' +
      '.cat-pet-img{width:46px;height:auto;display:block;transform-origin:50% 90%;' +
      'user-select:none;-webkit-user-drag:none;}' +
      '.cat-pet-img.is-squash{animation:cat-squash .3s cubic-bezier(.2,.8,.3,1.4);}' +
      '.cat-pet.is-sleep{animation:none;}' +
      '@keyframes cat-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}' +
      '@keyframes cat-squash{0%{transform:scale(1,1)}40%{transform:scale(1.15,.85)}100%{transform:scale(1,1)}}' +
      '.cat-pet-bubble{display:block;font-family:JetBrains Mono,ui-monospace,Menlo,Consolas,monospace;' +
      'font-size:.58rem;color:rgba(38,34,26,.42);text-align:center;padding:.15rem 0 .2rem;white-space:nowrap;}' +
      '.cat-end-stamp{margin:3rem auto 0;width:2.6rem;height:2.6rem;display:flex;align-items:center;justify-content:center;' +
      'border:2px solid rgba(193,75,75,.72);border-radius:4px;color:rgba(193,75,75,.85);' +
      'font-size:1.3rem;font-weight:700;letter-spacing:0;' +
      'transform:rotate(-4deg) scale(.6);opacity:0;' +
      'transition:transform .45s cubic-bezier(.2,.8,.3,1.2),opacity .45s ease;}' +
      '.cat-end-stamp.is-in{transform:rotate(-4deg) scale(1);opacity:1;}' +
      '.cat-toy{position:fixed;z-index:9997;pointer-events:none;width:10px;height:10px;border-radius:50%;' +
      'transform:translate(-50%,-50%);will-change:transform,opacity;}' +
      '.cat-toy.is-dot{background:radial-gradient(circle,#ff5a5a 0%,#d92b2b 70%);box-shadow:0 0 10px rgba(255,90,90,.55);}' +
      '.cat-toy.is-ball{width:14px;height:14px;background:radial-gradient(circle at 35% 35%,#f2b64c,#c98a2d 72%);' +
      'box-shadow:0 1px 3px rgba(74,60,24,.3);}' +
      '@media (max-width:640px){.cat-pet{left:12px;bottom:12px}.cat-pet-img{width:38px}}';
    document.head.appendChild(st);
  }

  // ---- 播报文案（S5-B）：醒着时报访客数，深夜打盹文案保留，无数据回退 ----
  function broadcastText(stats) {
    var h = new Date().getHours();
    if (h >= NIGHT_START || h < NIGHT_END) return '深夜了，猫先睡了 Zzz';
    if (stats && stats.today && stats.today.uv > 0) {
      return '今日已接待 ' + stats.today.uv + ' 位人类';
    }
    return '今天还没人类来串门';
  }

  // ---- 文末「完」印章（文章页，编辑风收尾）----
  function initEndStamp() {
    var post = document.getElementById('post');
    if (!post || document.getElementById('cat-end-stamp')) return;
    var stamp = document.createElement('div');
    stamp.id = 'cat-end-stamp';
    stamp.className = 'cat-end-stamp';
    stamp.textContent = '完';
    stamp.setAttribute('aria-hidden', 'true');
    post.appendChild(stamp);
    if (!REDUCED && 'IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) {
            stamp.classList.add('is-in');
            io.disconnect();
          }
        });
      }, { threshold: 0.6 });
      io.observe(stamp);
    } else {
      stamp.classList.add('is-in');
    }
  }

  // ============================================================
  // S8 拟真日常状态机
  // 日常循环：idle(醒) → eat/drink/groom/wander(活动) → idle → …
  //           → drowsy(犯困) → sleep(睡) → idle(醒)
  // pet(求摸蹭) 是暂态：打断任何状态 2.4s 后回到打断前的状态。
  // forcedSleep（文章页滚底）优先级最高：锁死在 sleep，滚走解除。
  // ============================================================
  var IMG_BASE = '/img/site/';
  var STATES = {
    idle:   { img: CAT_SRC,         bubble: null,            dwell: [5000, 9000] },
    eat:    { frames: ['cat-eat-1.png', 'cat-eat-2.png', 'cat-eat-3.png'], frameMs: 380,
              bubble: '干饭中…',           dwell: [7000, 11000] },
    drink:  { frames: ['cat-drink-1.png', 'cat-drink-2.png'], frameMs: 320,
              bubble: '吨吨吨…',           dwell: [5000, 8000] },
    groom:  { frames: ['cat-groom-1.png', 'cat-groom-2.png'], frameMs: 460,
              bubble: '理毛，保持优雅',    dwell: [6000, 9000] },
    wander: { img: CAT_SRC,         bubble: '巡逻领地',      dwell: [4500, 7500] },
    drowsy: { img: CAT_SLEEP_SRC,   bubble: '眼皮在打架…',   dwell: [3000, 5000] },
    sleep:  { img: IMG_BASE + 'cat-sleep-loaf.png', bubble: 'Zzz', dwell: [20000, 32000], isSleep: true },
    pet:    { frames: ['cat-rub-1.png', 'cat-rub-2.png'], frameMs: 280,
              bubble: '咕噜咕噜 ♥',        transient: 2400 }
  };

  var machine = {
    state: 'idle',
    prev: null,          // pet 暂态要回去的原状态
    forcedSleep: false,  // 文章页滚底强制入睡
    paused: 0,           // 逗猫扑跳期间暂停流转（时间戳，>now 即暂停）
    hadMeal: false,      // 真猫睡醒第一件事是开饭：每次醒来的首个活动必为吃
    dwellTimer: null,
    frameTimer: null,
    img: null,
    btn: null,
    bubble: null,
    broadcast: '摸摸我',
    broadcastUntil: 0    // 播报气泡只保留到这个时间戳（进页+5s）
  };

  function catSleeping() { return machine.state === 'sleep'; }

  // 帧预载：页面加载 2s 后静默拉全帧，轮播切换不闪空
  function preloadFrames() {
    setTimeout(function () {
      Object.keys(STATES).forEach(function (k) {
        (STATES[k].frames || []).forEach(function (f) {
          var im = new Image();
          im.src = IMG_BASE + f;
        });
      });
    }, 2000);
  }

  function clearTimers() {
    if (machine.dwellTimer) { clearTimeout(machine.dwellTimer); machine.dwellTimer = null; }
    if (machine.frameTimer) { clearInterval(machine.frameTimer); machine.frameTimer = null; }
  }

  // 活动类行为的细节层：WAAPI 小动画叠在关键帧之上
  function playDetail(name) {
    if (REDUCED) return;
    var img = machine.img;
    if (!img || typeof img.animate !== 'function') return;
    if (name === 'eat') {
      // 咀嚼：小幅上下点动
      img.animate([
        { transform: 'translateY(0)' },
        { transform: 'translateY(-1.5px)', offset: 0.4 },
        { transform: 'translateY(0)' }
      ], { duration: 380, iterations: 8, easing: 'ease-in-out' });
    } else if (name === 'wander') {
      // 踱步：真位移左右巡游
      img.animate([
        { transform: 'translateX(0)' },
        { transform: 'translateX(5px) rotate(3deg)', offset: 0.33 },
        { transform: 'translateX(-4px) rotate(-3deg)', offset: 0.66 },
        { transform: 'translateX(0)' }
      ], { duration: 1400, iterations: 3, easing: 'ease-in-out' });
    } else if (name === 'idle') {
      // 醒着偶尔卖弄：歪头/转身/伸懒腰（原 S5 卖弄身姿收编进状态机）
      var roll = Math.random();
      if (roll < 0.3) {
        img.animate([
          { transform: 'rotate(0deg)' },
          { transform: 'rotate(-9deg) translateY(-2px)', offset: 0.4 },
          { transform: 'rotate(0deg)' }
        ], { duration: 900, easing: 'ease-in-out' });
      } else if (roll < 0.55) {
        img.animate([
          { transform: 'scaleX(1)', offset: 0 },
          { transform: 'scaleX(-1)', offset: 0.3 },
          { transform: 'scaleX(-1)', offset: 0.75 },
          { transform: 'scaleX(1)' }
        ], { duration: 2200, easing: 'ease-in-out' });
      } else if (roll < 0.75) {
        img.animate([
          { transform: 'scale(1,1)' },
          { transform: 'scale(0.92,1.14) translateY(-2px)', offset: 0.35 },
          { transform: 'scale(1.06,0.92)', offset: 0.65 },
          { transform: 'scale(1,1)' }
        ], { duration: 1100, easing: 'ease-in-out' });
      }
    }
  }

  function refreshBubble() {
    var s = STATES[machine.state];
    // 播报只在进页后 5s 窗口内上气泡，之后醒着态回退「摸摸我」，不让播报盖过日常行为
    var idleText = Date.now() < machine.broadcastUntil ? machine.broadcast : '摸摸我';
    var text = s.bubble != null ? s.bubble : idleText;
    machine.bubble.textContent = machine.state === 'sleep' ? 'Zzz' : text;
  }

  function setState(name) {
    var s = STATES[name];
    if (!s || !machine.img) return;
    clearTimers();
    machine.state = name;
    machine.img.classList.remove('is-squash');
    if (s.frames) {
      // 关键帧轮播：帧组定义即行为
      var idx = 0;
      machine.img.src = IMG_BASE + s.frames[0];
      machine.frameTimer = setInterval(function () {
        idx = (idx + 1) % s.frames.length;
        machine.img.src = IMG_BASE + s.frames[idx];
      }, s.frameMs);
    } else {
      machine.img.src = s.img || CAT_SRC;
    }
    machine.btn.classList.toggle('is-sleep', !!s.isSleep);
    refreshBubble();
    playDetail(name);
    if (s.transient) {
      // 暂态（求摸蹭）：结束回打断前的状态
      machine.dwellTimer = setTimeout(function () {
        setState(machine.prev && STATES[machine.prev] ? machine.prev : 'idle');
        machine.prev = null;
      }, s.transient);
    } else {
      machine.dwellTimer = setTimeout(scheduleNext, dwellMs(s));
    }
  }

  function dwellMs(s) {
    var d = s.dwell || [6000, 9000];
    return d[0] + Math.random() * (d[1] - d[0]);
  }

  function scheduleNext() {
    if (machine.forcedSleep) { setState('sleep'); return; }
    if (Date.now() < machine.paused) {           // 扑跳期间挂起，1.2s 后重试
      machine.dwellTimer = setTimeout(scheduleNext, 1200);
      return;
    }
    setState(nextState(machine.state));
  }

  // 日常循环的加权流转：贴近真猫节律——醒后先开饭，活动占大头，犯困周期性出现
  function nextState(cur) {
    if (cur === 'idle') {
      if (!machine.hadMeal) { machine.hadMeal = true; return 'eat'; }
      var roll = Math.random();
      if (roll < 0.26) return 'eat';
      if (roll < 0.46) return 'drink';
      if (roll < 0.68) return 'groom';
      if (roll < 0.86) return 'wander';
      return 'drowsy';
    }
    if (cur === 'drowsy') return 'sleep';
    if (cur === 'sleep') return 'idle';
    return 'idle'; // eat/drink/groom/wander → 回到醒着
  }

  // 点击摸猫（S8-C）：打断当前行为 → 求摸蹭 → 回原状态
  function petInterrupt() {
    if (REDUCED) return;
    if (machine.state === 'pet') return;
    machine.prev = machine.state;
    setState('pet');
  }

  // 文章页滚底强制入睡（S8-C 合并 S5-B 睡姿）：滚底锁死 sleep，滚走解除
  function forceSleep(on) {
    if (machine.forcedSleep === on) return;
    machine.forcedSleep = on;
    setState(on ? 'sleep' : 'idle');
  }

  // ---- 右下角摸猫组件 ----
  function initWidget() {
    if (document.querySelector('.cat-pet')) return;
    var btn = document.createElement('button');
    btn.className = 'cat-pet';
    btn.type = 'button';
    btn.setAttribute('aria-label', '摸摸猫');
    btn.innerHTML =
      '<img class="cat-pet-img" src="' + CAT_SRC + '" alt="" draggable="false">' +
      '<span class="cat-pet-bubble">摸摸我</span>';

    var img = btn.querySelector('.cat-pet-img');
    var bubble = btn.querySelector('.cat-pet-bubble');
    var petFlashTimer = null;

    machine.img = img;
    machine.btn = btn;
    machine.bubble = bubble;
    machine.broadcastUntil = Date.now() + 5000; // 进页 5s 内醒着气泡显示播报，之后回退摸摸我

  function refreshBroadcast() {
    refreshBubble();
  }

    btn.addEventListener('click', function (e) {
      var n = addPet(1);
      img.classList.remove('is-squash');
      void img.offsetWidth;
      img.classList.add('is-squash');
      petInterrupt();
      // 计数气泡最后写：求摸蹭暂态会先 refreshBubble，别让它盖掉「已摸 N 次」
      if (petFlashTimer) clearTimeout(petFlashTimer);
      bubble.textContent = '已摸 ' + n + ' 次 ♥';
      petFlashTimer = setTimeout(refreshBubble, 2000);
      if (!REDUCED) spawnHearts(e.clientX || 40, e.clientY || window.innerHeight - 80, 4);
      btn.title = '已被摸 ' + n + ' 次';
    });

    // 猫播报：读 S5-A 数据链快照；拉不到就保持默认文案
    if ('fetch' in window) {
      fetch(STATS_URL).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (stats) {
          if (stats && stats.today) {
            machine.broadcast = broadcastText(stats);
            machine.broadcastUntil = Date.now() + 5000; // 播报只闪 5s，慢到的播报也从到手起算
          }
          refreshBroadcast();
        })
        .catch(function () { refreshBroadcast(); });
    }

    // 文章页滚底强制入睡（REDUCED 不进状态机，仅印章）
    if (!REDUCED && document.getElementById('post')) {
      var check = function () {
        var doc = document.documentElement;
        var nearBottom = window.innerHeight + window.scrollY >= doc.scrollHeight - 140;
        forceSleep(nearBottom);
      };
      var ticking = false;
      window.addEventListener('scroll', function () {
        if (!ticking) {
          ticking = true;
          requestAnimationFrame(function () {
            ticking = false;
            check();
          });
        }
      }, { passive: true });
    }

    document.body.appendChild(btn);

    if (!REDUCED) {
      setState('idle');
      preloadFrames();
      // e2e 调试钩子：观察状态机当前状态（不影响任何行为）
      window.__catState = function () { return machine.state; };
    }
  }

  // ---- 逗猫玩具（S5-C）：桌面=光标处亮激光点猫真扑过去，移动=点屏扔球；45s 冷却 ----
  // 触发设计：进入页面满 45s 后，下一次移动鼠标就在光标处亮点——
  // 旧版「页面静止 45~75s 定时器」在真实浏览里几乎永远轮不到，已废弃
  var TOY_COOLDOWN = 45000;
  var toyArmedAt = 0;        // 页面加载 +45s 后武装
  var lastToyAt = 0;

  function spawnToy(x, y, kind) {
    machine.paused = Date.now() + 1100; // 扑跳期间暂停状态机流转，避免动画打架
    var t = document.createElement('div');
    t.className = 'cat-toy ' + (kind === 'ball' ? 'is-ball' : 'is-dot');
    t.style.left = x + 'px';
    t.style.top = y + 'px';
    document.body.appendChild(t);
    var img = document.querySelector('.cat-pet-img');
    if (!img || typeof t.animate !== 'function' || typeof img.animate !== 'function') {
      setTimeout(function () { t.remove(); }, 300);
      return;
    }
    // 激光点/球：落在原地抖两下，被猫抓住后消失
    t.animate([
      { transform: 'translate(-50%,-50%) scale(0)', opacity: 0, offset: 0 },
      { transform: 'translate(-50%,-50%) scale(1)', offset: 0.12 },
      { transform: 'translate(calc(-50% - 4px), calc(-50% - 7px))', offset: 0.3 },
      { transform: 'translate(-50%,-50%)', offset: 0.45 },
      { transform: 'translate(calc(-50% + 6px), calc(-50% - 5px))', offset: 0.6 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.72 },
      { transform: 'translate(-50%,-50%) scale(.2)', opacity: 0, offset: 1 }
    ], { duration: 1500, easing: 'ease-in-out' });
    // 猫真的跳出挂件扑到点上，再跳回来
    var r = img.getBoundingClientRect();
    var dx = x - (r.left + r.width / 2);
    var dy = y - (r.top + r.height / 2);
    img.animate([
      { transform: 'translate(0,0) rotate(0deg)' },
      { transform: 'translate(' + dx * 0.5 + 'px,' + dy * 0.5 + 'px) rotate(-5deg)', offset: 0.3 },
      { transform: 'translate(' + dx + 'px,' + dy + 'px) rotate(0deg) scale(1.1)', offset: 0.55 },
      { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(1)', offset: 0.68 },
      { transform: 'translate(0,0) rotate(0deg)' }
    ], { duration: 1050, easing: 'ease-in-out' });
    setTimeout(function () { spawnHearts(x, y - 8, 2); }, 600);
    setTimeout(function () { t.remove(); }, 1600);
  }

  function tryDesktopToy(x, y) {
    if (catSleeping() || document.hidden) return;
    var now = Date.now();
    if (now < toyArmedAt || now - lastToyAt < TOY_COOLDOWN) return;
    lastToyAt = now;
    spawnToy(x, y, 'dot');
  }

  function initToys() {
    if (REDUCED) return;
    toyArmedAt = Date.now() + TOY_COOLDOWN;
    document.addEventListener('mousemove', function (e) {
      tryDesktopToy(e.clientX, e.clientY);
    }, { passive: true });
    // 移动端：点屏扔球（摸挂件/摸 [data-pet] 不算，那是摸猫）
    document.addEventListener('touchstart', function (e) {
      var t = e.touches && e.touches[0];
      if (!t || catSleeping() || document.hidden) return;
      if (e.target && e.target.closest && e.target.closest('.cat-pet, [data-pet]')) return;
      var now = Date.now();
      if (now < toyArmedAt || now - lastToyAt < TOY_COOLDOWN) return;
      lastToyAt = now;
      spawnToy(t.clientX, t.clientY, 'ball');
    }, { passive: true });
  }

  // ---- [data-pet] 元素：点击摸到点在谁身上都算数 ----
  function initDataPets() {
    document.querySelectorAll('[data-pet]').forEach(function (el) {
      el.style.cursor = 'pointer';
      el.addEventListener('click', function (e) {
        addPet(1);
        if (!REDUCED) spawnHearts(e.clientX, e.clientY, 6);
      });
    });
  }

  function init() {
    injectStyles();
    initWidget();
    initEndStamp();
    initDataPets();
    initToys();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
