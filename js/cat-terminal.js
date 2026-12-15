/* ============================================================
 * cat-terminal.js — buddy 伪终端（S5-D：彩蛋 + 实用导航）
 * 自包含零依赖；唤出：键盘 ` 或 ~（输入框聚焦时不抢），或 1.2 秒内连点猫挂件三下。
 * 命令：help / ls / cat <n|slug> / open <n|slug> / search <关键词> /
 *       sudo pet / flash --theme <amber|green|dark> / whoami / whois cheng / clear / exit
 * 数据源：构建期生成的 /site-index.json（scripts/site-index-generator.js）
 * ============================================================ */
(function () {
  'use strict';
  var THEME_KEY = 'cat-term-theme';
  var THEMES = ['amber', 'green', 'dark'];
  var el = null, out = null, input = null;
  var index = null;

  function petCount() {
    return parseInt(localStorage.getItem('embedai-cat-pets') || '0', 10) || 0;
  }

  // ---- 样式内嵌 ----
  function injectStyles() {
    if (document.getElementById('cat-term-style')) return;
    var st = document.createElement('style');
    st.id = 'cat-term-style';
    st.textContent =
      '.cat-term-overlay{position:fixed;inset:0;z-index:9996;background:rgba(20,18,13,.45);' +
      'display:flex;align-items:center;justify-content:center;padding:1.5rem;opacity:0;' +
      'pointer-events:none;transition:opacity .18s ease;}' +
      '.cat-term-overlay.is-open{opacity:1;pointer-events:auto;}' +
      '.cat-term{width:min(720px,100%);height:min(62vh,480px);background:#191611;border-radius:12px;' +
      'border:1px solid rgba(242,182,76,.16);box-shadow:0 24px 80px rgba(0,0,0,.45);' +
      'display:flex;flex-direction:column;overflow:hidden;' +
      'font-family:JetBrains Mono,ui-monospace,Menlo,Consolas,monospace;' +
      'transform:translateY(14px);transition:transform .18s ease;}' +
      '.cat-term-overlay.is-open .cat-term{transform:translateY(0);}' +
      '.cat-term-head{display:flex;justify-content:space-between;align-items:center;padding:.55rem .9rem;' +
      'background:rgba(242,182,76,.08);border-bottom:1px solid rgba(242,182,76,.12);}' +
      '.cat-term-title{font-size:.72rem;color:#f2b64c;letter-spacing:.04em;}' +
      '.cat-term-hint{font-size:.62rem;color:rgba(242,182,76,.45);}' +
      '.cat-term-out{flex:1;overflow-y:auto;padding:.9rem;font-size:.78rem;line-height:1.55;color:#e8ddc8;}' +
      '.cat-term-line{white-space:pre-wrap;word-break:break-word;}' +
      '.cat-term-line.echo{color:rgba(242,182,76,.75);}' +
      '.cat-term-line.muted{color:rgba(232,221,200,.45);}' +
      '.cat-term-line.ok{color:#8fbf6a;}' +
      '.cat-term-line.err{color:#e06c5a;}' +
      '.cat-term-row{display:flex;align-items:center;gap:.5rem;padding:.6rem .9rem;' +
      'border-top:1px solid rgba(242,182,76,.12);}' +
      '.cat-term-prompt{font-size:.78rem;color:#f2b64c;flex-shrink:0;}' +
      '.cat-term-in{flex:1;background:transparent;border:none;outline:none;color:#e8ddc8;' +
      'font:inherit;font-size:.78rem;}' +
      '.cat-term-overlay.is-green .cat-term{background:#0d1710;border-color:rgba(122,200,110,.18);}' +
      '.cat-term-overlay.is-green .cat-term-out,.cat-term-overlay.is-green .cat-term-in{color:#c8e6b8;}' +
      '.cat-term-overlay.is-green .cat-term-title,.cat-term-overlay.is-green .cat-term-prompt{color:#7ac86e;}' +
      '.cat-term-overlay.is-green .cat-term-head{background:rgba(122,200,110,.07);border-color:rgba(122,200,110,.12);}' +
      '.cat-term-overlay.is-green .cat-term-row{border-color:rgba(122,200,110,.12);}' +
      '.cat-term-overlay.is-green .cat-term-line.echo{color:rgba(122,200,110,.8);}' +
      '.cat-term-overlay.is-green .cat-term-line.muted{color:rgba(200,230,190,.4);}' +
      '.cat-term-overlay.is-dark .cat-term{background:#0f0f10;border-color:rgba(205,205,215,.14);}' +
      '.cat-term-overlay.is-dark .cat-term-out,.cat-term-overlay.is-dark .cat-term-in{color:#d6d6dc;}' +
      '.cat-term-overlay.is-dark .cat-term-title,.cat-term-overlay.is-dark .cat-term-prompt{color:#b9b9c6;}' +
      '.cat-term-overlay.is-dark .cat-term-head{background:rgba(205,205,215,.06);border-color:rgba(205,205,215,.1);}' +
      '.cat-term-overlay.is-dark .cat-term-row{border-color:rgba(205,205,215,.1);}' +
      '.cat-term-overlay.is-dark .cat-term-line.echo{color:rgba(205,205,215,.75);}' +
      '.cat-term-overlay.is-dark .cat-term-line.muted{color:rgba(214,214,220,.4);}' +
      '@media (prefers-reduced-motion: reduce){.cat-term,.cat-term-overlay{transition:none;}}';
    document.head.appendChild(st);
  }

  // ---- 终端 DOM ----
  function ensureEl() {
    if (el) return;
    injectStyles();
    el = document.createElement('div');
    el.className = 'cat-term-overlay';
    el.innerHTML =
      '<div class="cat-term" role="dialog" aria-label="buddy 伪终端">' +
      '<div class="cat-term-head"><span class="cat-term-title">buddy@embedai: ~</span>' +
      '<span class="cat-term-hint">ESC 退出 · ` 呼出</span></div>' +
      '<div class="cat-term-out" aria-live="polite"></div>' +
      '<div class="cat-term-row"><span class="cat-term-prompt">buddy:~$</span>' +
      '<input class="cat-term-in" type="text" autocomplete="off" spellcheck="false" aria-label="终端命令输入"></div>' +
      '</div>';
    document.body.appendChild(el);
    out = el.querySelector('.cat-term-out');
    input = el.querySelector('.cat-term-in');
    setTheme(safeGet(THEME_KEY) || 'amber');
    el.addEventListener('click', function (e) { if (e.target === el) close(); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        run(input.value);
        input.value = '';
      }
    });
    el.querySelector('.cat-term').addEventListener('click', function (e) {
      if (e.target.tagName !== 'INPUT') input.focus();
    });
    print('buddy shell v5.0 —— 喵，输入 help 看我能干啥', 'muted');
  }

  function safeGet(k) {
    try { return localStorage.getItem(k); } catch (e) { return null; }
  }
  function safeSet(k, v) {
    try { localStorage.setItem(k, v); } catch (e) { /* 隐私模式忽略 */ }
  }

  function setTheme(t) {
    if (THEMES.indexOf(t) < 0) t = 'amber';
    if (el) {
      el.classList.remove('is-green', 'is-dark');
      if (t !== 'amber') el.classList.add('is-' + t);
    }
    safeSet(THEME_KEY, t);
  }

  function print(text, cls) {
    var line = document.createElement('div');
    line.className = 'cat-term-line' + (cls ? ' ' + cls : '');
    line.textContent = text;
    out.appendChild(line);
    out.scrollTop = out.scrollHeight;
  }

  function ensureIndex() {
    if (index) return Promise.resolve(index);
    return fetch('/site-index.json')
      .then(function (r) { return r.ok ? r.json() : { posts: [] }; })
      .then(function (j) {
        index = j && j.posts ? j : { posts: [] };
        return index;
      })
      .catch(function () {
        index = { posts: [] };
        return index;
      });
  }

  function pad3(n) {
    var s = String(n);
    while (s.length < 3) s = '0' + s;
    return s;
  }

  function findPost(arg) {
    if (!index) return null;
    var n = parseInt(arg, 10);
    if (!isNaN(n) && /^[0-9]+$/.test(arg)) return index.posts[n - 1] || null; // 001/08/1 都认
    var slug = String(arg || '').toLowerCase();
    return index.posts.filter(function (p) {
      return p.url.toLowerCase().indexOf(slug) >= 0 || p.title.toLowerCase().indexOf(slug) >= 0;
    })[0] || null;
  }

  // ---- 命令 ----
  function run(raw) {
    var line = String(raw || '').trim();
    print('buddy:~$ ' + line, 'echo');
    if (!line) return;
    var parts = line.split(/\s+/);
    var cmd = parts[0].toLowerCase();
    var arg = parts.slice(1).join(' ');

    if (cmd === 'help') {
      print('ls                 列出全部文章');
      print('cat <n|slug>       看第 n 篇 / 按路径找文章的摘要');
      print('open <n|slug>      跳转到文章');
      print('search <关键词>    搜标题 / 标签 / 摘要');
      print('sudo pet           摸猫计数翻倍（需要权限？猫说不需要）');
      print('flash --theme <名> 给终端烧录新磷光配色：amber|green|dark');
      print('whoami             我是谁');
      print('whois cheng        站长档案');
      print('clear / exit       清屏 / 退出');
      return;
    }
    if (cmd === 'ls') {
      ensureIndex().then(function (idx) {
        if (!idx.posts.length) {
          print('（没有文章数据——site-index.json 没生成？）', 'muted');
          return;
        }
        idx.posts.forEach(function (p, i) {
          print(pad3(i + 1) + '  ' + p.date + '  ' + p.title);
        });
        print('共 ' + idx.posts.length + ' 篇。cat <n> 看摘要，open <n> 跳转', 'muted');
      });
      return;
    }
    if (cmd === 'cat') {
      if (!arg) { print('usage: cat <n|slug>', 'muted'); return; }
      ensureIndex().then(function () {
        var p = findPost(arg);
        if (!p) { print('cat: 找不到「' + arg + '」', 'err'); return; }
        print(p.title, 'ok');
        print(p.date + ' · ' + (p.categories || []).join('/') + ' · ' + (p.tags || []).join(' '));
        print(p.excerpt || '（无摘要）', 'muted');
        print('输入 open ' + (isNaN(parseInt(arg, 10)) ? arg : index.posts.indexOf(p) + 1) + ' 跳转');
      });
      return;
    }
    if (cmd === 'open') {
      if (!arg) { print('usage: open <n|slug>', 'muted'); return; }
      ensureIndex().then(function () {
        var p = findPost(arg);
        if (!p) { print('open: 找不到「' + arg + '」', 'err'); return; }
        print('跳转 → ' + p.url);
        setTimeout(function () { window.location.href = p.url; }, 400);
      });
      return;
    }
    if (cmd === 'search') {
      if (!arg) { print('usage: search <关键词>', 'muted'); return; }
      ensureIndex().then(function (idx) {
        var kw = arg.toLowerCase();
        var hits = idx.posts.filter(function (p) {
          return (p.title + ' ' + (p.tags || []).join(' ') + ' ' + (p.categories || []).join(' ') + ' ' + p.excerpt)
            .toLowerCase().indexOf(kw) >= 0;
        });
        if (!hits.length) { print('没搜到「' + arg + '」——猫翻了三层沙发垫', 'muted'); return; }
        hits.forEach(function (p) {
          print(pad3(index.posts.indexOf(p) + 1) + '  ' + p.title);
        });
        print('命中 ' + hits.length + ' 篇', 'muted');
      });
      return;
    }
    if (cmd === 'sudo') {
      if (parts[1] === 'pet') {
        var c = petCount();
        if (!c) {
          print('sudo: 猫还没被摸过，先去右下角摸摸它', 'muted');
          return;
        }
        safeSet('embedai-cat-pets', String(c * 2));
        print('幸福翻倍：' + c + ' → ' + (c * 2) + '，猫发出了呼噜声', 'ok');
      } else {
        print('sudo: 这台终端只装了 pet 一个权限', 'muted');
      }
      return;
    }
    if (cmd === 'flash') {
      if (arg.indexOf('--theme') !== 0) {
        print('usage: flash --theme amber|green|dark', 'muted');
        return;
      }
      var t = arg.replace(/^--theme\s*/, '').trim();
      if (!t) {
        t = THEMES[(THEMES.indexOf(safeGet(THEME_KEY) || 'amber') + 1) % THEMES.length];
      }
      setTheme(t);
      print('flash: 磷光配置写入… 完成（当前配色 ' + t + '）', 'ok');
      return;
    }
    if (cmd === 'whoami') {
      print('buddy（猫）——本会话值班：看家 + 陪写代码');
      return;
    }
    if (cmd === 'whois') {
      if (arg.toLowerCase() === 'cheng') {
        print('阿程，嵌入式工程师，本站站长。');
        print('把 AI 塞进单片机和日常工作流，都写在 /about/ 里');
      } else {
        print('whois: 只存了 cheng 的档案', 'muted');
      }
      return;
    }
    if (cmd === 'clear') {
      out.innerHTML = '';
      return;
    }
    if (cmd === 'exit') {
      close();
      return;
    }
    print('command not found: ' + cmd + '（试试 help）', 'err');
  }

  // ---- 开关 ----
  function isOpen() {
    return el && el.classList.contains('is-open');
  }
  function openTerm() {
    ensureEl();
    el.classList.add('is-open');
    setTimeout(function () { input.focus(); }, 60);
  }
  function close() {
    if (!el) return;
    el.classList.remove('is-open');
    input.blur();
  }

  document.addEventListener('keydown', function (e) {
    var t = e.target;
    var typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' ||
      t.tagName === 'SELECT' || t.isContentEditable);
    if (e.key === 'Escape' && isOpen()) {
      close();
      return;
    }
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '`' || e.key === '~') {
      e.preventDefault();
      if (isOpen()) close();
      else openTerm();
    }
  });

  // 连点猫挂件三下唤出（1.2s 窗口）
  var clicks = 0;
  var clickTimer = null;
  document.addEventListener('click', function (e) {
    if (!e.target || !e.target.closest || !e.target.closest('.cat-pet')) return;
    clicks++;
    clearTimeout(clickTimer);
    clickTimer = setTimeout(function () { clicks = 0; }, 1200);
    if (clicks >= 3) {
      clicks = 0;
      openTerm();
    }
  });
})();
