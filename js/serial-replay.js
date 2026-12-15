/* ============================================================
 * serial-replay.js — 串口日志回放器（S7：真机感展示组件）
 * 自包含零依赖；按需加载：仅嵌了容器的文章页会引入本文件。
 * 用法：
 *   <div data-serial-replay="/logs/lcd-boot-demo.log" data-serial-title="LCD 点亮全流程"></div>
 *   <script defer src="/js/serial-replay.js"></script>
 * 行为：进入视口才取日志文件；▶ 播放/⏸ 暂停、重放、速度 0.5→1→2→4 循环；
 *      逐行揭示（按 ESP-IDF 级别着色 I/W/E，# 开头视为说明行）；
 *      prefers-reduced-motion 下不自动播放且一键全量渲染。
 * ============================================================ */
(function () {
  'use strict';
  var REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function injectStyles() {
    if (document.getElementById('serial-replay-style')) return;
    var st = document.createElement('style');
    st.id = 'serial-replay-style';
    st.textContent =
      '.serial-replay{margin:2.2rem 0;border:1px solid rgba(94,78,40,.2);border-radius:12px;overflow:hidden;' +
      'background:#191611;box-shadow:0 12px 40px rgba(20,16,8,.14);}' +
      '.serial-replay-head{display:flex;justify-content:space-between;align-items:center;gap:.8rem;' +
      'padding:.55rem .9rem;background:rgba(242,182,76,.08);border-bottom:1px solid rgba(242,182,76,.14);}' +
      '.serial-replay-title{font-family:JetBrains Mono,ui-monospace,Menlo,Consolas,monospace;font-size:.72rem;' +
      'color:#f2b64c;letter-spacing:.04em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
      '.serial-replay-ctrl{display:flex;gap:.4rem;flex-shrink:0;}' +
      '.serial-replay-btn{font-family:JetBrains Mono,ui-monospace,Menlo,Consolas,monospace;font-size:.66rem;' +
      'color:#f2b64c;background:transparent;border:1px solid rgba(242,182,76,.35);border-radius:6px;' +
      'padding:.18rem .55rem;cursor:pointer;transition:background .15s;}' +
      '.serial-replay-btn:hover{background:rgba(242,182,76,.12);}' +
      '.serial-replay-out{height:300px;overflow-y:auto;padding:.8rem .9rem;' +
      'font-family:JetBrains Mono,ui-monospace,Menlo,Consolas,monospace;font-size:.72rem;line-height:1.6;' +
      'color:#c9bfa8;}' +
      '.serial-replay-line{white-space:pre-wrap;word-break:break-all;}' +
      '.serial-replay-line.is-meta{color:rgba(201,191,168,.4);}' +
      '.serial-replay-line.is-w{color:#f2b64c;}' +
      '.serial-replay-line.is-e{color:#e06c5a;}' +
      '.serial-replay-line.is-ok{color:#8fbf6a;}' +
      '.serial-replay-loading{padding:1.5rem;font-size:.72rem;color:rgba(201,191,168,.5);}' +
      '@media (max-width:640px){.serial-replay-out{height:240px;font-size:.64rem;}}';
    document.head.appendChild(st);
  }

  function classify(line) {
    if (line.charAt(0) === '#') return 'is-meta';
    if (line.indexOf('E (') === 0) return 'is-e';
    if (line.indexOf('W (') === 0) return 'is-w';
    if (line.indexOf('ok') >= 0 || line.indexOf('完成') >= 0 || line.indexOf('O (') === 0) return 'is-ok';
    return '';
  }

  function init(box) {
    if (box.getAttribute('data-serial-ready')) return;
    box.setAttribute('data-serial-ready', '1');
    var url = box.getAttribute('data-serial-replay');
    var title = box.getAttribute('data-serial-title') || 'serial replay';
    var caption = box.getAttribute('data-serial-caption') || '';

    box.className = box.className + ' serial-replay';
    box.innerHTML =
      '<div class="serial-replay-head">' +
      '<span class="serial-replay-title">▸ ' + title + '</span>' +
      '<span class="serial-replay-ctrl">' +
      '<span class="serial-replay-count" style="font-family:JetBrains Mono,monospace;font-size:.62rem;color:rgba(242,182,76,.5);align-self:center;"></span>' +
      '<button type="button" class="serial-replay-btn" data-act="play">▶ 播放</button>' +
      '<button type="button" class="serial-replay-btn" data-act="speed">1x</button>' +
      '<button type="button" class="serial-replay-btn" data-act="reset">重放</button>' +
      '</span></div>' +
      '<div class="serial-replay-out"><div class="serial-replay-loading">进入视口后开始取日志……</div></div>' +
      (caption ? '<div style="padding:.45rem .9rem .6rem;font-size:.66rem;color:rgba(201,191,168,.45);border-top:1px solid rgba(242,182,76,.08);">' + caption + '</div>' : '');

    var out = box.querySelector('.serial-replay-out');
    var btnPlay = box.querySelector('[data-act="play"]');
    var btnSpeed = box.querySelector('[data-act="speed"]');
    var btnReset = box.querySelector('[data-act="reset"]');
    var elCount = box.querySelector('.serial-replay-count');
    var lines = null;
    var idx = 0;
    var playing = false;
    var speeds = [1, 2, 4, 0.5];
    var speedIdx = 0;
    var timer = null;

    function renderLine(line) {
      var div = document.createElement('div');
      var cls = classify(line);
      div.className = 'serial-replay-line' + (cls ? ' ' + cls : '');
      div.textContent = line === '' ? ' ' : line;
      out.appendChild(div);
      while (out.children.length > 400) out.removeChild(out.firstChild);
      out.scrollTop = out.scrollHeight;
    }

    function updateCount() {
      if (lines) elCount.textContent = Math.min(idx, lines.length) + '/' + lines.length;
    }

    function step() {
      if (!playing || idx >= lines.length) {
        playing = false;
        btnPlay.textContent = idx >= lines.length && lines ? '▶ 已完毕·重放' : '▶ 播放';
        return;
      }
      renderLine(lines[idx]);
      idx++;
      updateCount();
      var line = lines[idx - 1];
      var base = line.charAt(0) === '#' ? 120 : 240;
      timer = setTimeout(step, base / speeds[speedIdx]);
    }

    function start() {
      if (!lines || playing) return;
      if (idx >= lines.length) { out.innerHTML = ''; idx = 0; }
      if (idx === 0) out.innerHTML = '';
      playing = true;
      btnPlay.textContent = '⏸ 暂停';
      step();
    }
    function pause() {
      playing = false;
      clearTimeout(timer);
      btnPlay.textContent = '▶ 播放';
    }
    function reset() {
      pause();
      out.innerHTML = '';
      idx = 0;
      updateCount();
      if (!REDUCED) start();
      else renderAll();
    }
    function renderAll() {
      out.innerHTML = '';
      idx = lines.length;
      lines.forEach(renderLine);
      updateCount();
      btnPlay.textContent = '▶ 已完毕·重放';
    }

    btnPlay.addEventListener('click', function () {
      if (playing) pause();
      else start();
    });
    btnSpeed.addEventListener('click', function () {
      speedIdx = (speedIdx + 1) % speeds.length;
      btnSpeed.textContent = speeds[speedIdx] + 'x';
    });
    btnReset.addEventListener('click', reset);

    function load() {
      fetch(url)
        .then(function (r) { return r.ok ? r.text() : Promise.reject(new Error('bad status')); })
        .then(function (text) {
          lines = text.replace(/\r/g, '').split('\n').filter(function (l, i, arr) {
            return !(i === arr.length - 1 && l === '');
          });
          if (REDUCED) {
            renderAll();
          } else {
            out.innerHTML = '<div class="serial-replay-line is-meta">就绪 ' + lines.length +
              ' 行 —— 点 ▶ 播放，速度可切 0.5~4x</div>';
          }
          updateCount();
        })
        .catch(function () {
          out.innerHTML = '<div class="serial-replay-loading">日志取不到——文件可能没部署上。</div>';
        });
    }

    // 进入视口才取数（懒加载）
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) {
            io.disconnect();
            load();
          }
        });
      }, { threshold: 0.3 });
      io.observe(box);
    } else {
      load();
    }
  }

  function initAll() {
    injectStyles();
    document.querySelectorAll('[data-serial-replay]').forEach(init);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAll);
  } else {
    initAll();
  }
})();
