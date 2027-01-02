(function () {
  'use strict';

  // ============================================================
  // 1. 数据准备
  // ============================================================
  const RAW = window.PHRASE_DATA;
  if (!RAW || !Array.isArray(RAW.phrases)) {
    document.getElementById('view').innerHTML = '<div class="card"><h2>数据加载失败</h2><p class="muted">未找到 data.js，请检查构建步骤。</p></div>';
    return;
  }

  const PREP_DISTRACTORS = {
    in: ['on', 'at', 'with'], on: ['in', 'at', 'to'], at: ['in', 'on', 'to'], to: ['for', 'with', 'at'],
    for: ['to', 'with', 'of'], of: ['for', 'from', 'with'], from: ['of', 'with', 'to'], with: ['to', 'for', 'by'],
    by: ['with', 'in', 'from'], about: ['of', 'on', 'for'], into: ['in', 'to', 'on'], out: ['off', 'up', 'in'],
    up: ['out', 'off', 'on'], off: ['out', 'up', 'of'], over: ['above', 'on', 'than'], against: ['for', 'with', 'from'],
    as: ['than', 'like', 'for'], than: ['as', 'then', 'to'], without: ['with', 'from', 'in'], through: ['across', 'by', 'over'],
    after: ['before', 'in', 'at'], before: ['after', 'in', 'at'], under: ['over', 'in', 'below'], between: ['among', 'in', 'with'],
    among: ['between', 'in', 'with'], around: ['round', 'about', 'in'], toward: ['to', 'for', 'in'], towards: ['to', 'for', 'in'],
    upon: ['on', 'in', 'at'], like: ['as', 'than', 'for'], since: ['from', 'for', 'after'], during: ['in', 'for', 'at'],
    within: ['in', 'at', 'by'], beyond: ['over', 'past', 'above'], across: ['through', 'over', 'along'], along: ['across', 'through', 'around'],
    behind: ['after', 'from', 'in'], despite: ['with', 'for', 'of'], except: ['besides', 'from', 'but'], besides: ['except', 'with', 'of'],
    but: ['than', 'besides', 'beyond'], per: ['by', 'in', 'for'], via: ['by', 'through', 'with'], beneath: ['under', 'below', 'from'],
    unless: ['if', 'until', 'since'], if: ['unless', 'whether', 'though'], while: ['when', 'as', 'although'],
    how: ['what', 'when', 'where'], when: ['how', 'what', 'whether'], whether: ['if', 'that', 'when'],
    what: ['how', 'which', 'that'], where: ['when', 'what', 'how'], that: ['what', 'which', 'if'],
    until: ['unless', 'since', 'till'], throughout: ['through', 'during', 'across'],
    or: ['and', 'but', 'nor'], and: ['or', 'but', 'with'], back: ['away', 'off', 'out'],
    aside: ['apart', 'back', 'away'], forward: ['back', 'ahead', 'on'],
    given: ['considering', 'despite', 'with'], according: ['due', 'owing', 'related'],
    near: ['by', 'beside', 'around'], all: ['whole', 'every', 'both']
  };
  const FALLBACK_PREPS = ['in', 'on', 'at', 'to', 'for', 'with', 'of', 'from', 'by', 'about', 'into', 'over'];
  const EXTRA_PREPS = ['up', 'out', 'off', 'back', 'under', 'against', 'as', 'than', 'through', 'during',
    'within', 'without', 'toward', 'since', 'per', 'via', 'beyond', 'behind', 'across', 'along', 'around', 'near'];
  // 这些挖空词是连词/wh-词，不叫“介词”，提示语要换措辞
  const CONJ_BLANKS = { when: 1, whether: 1, that: 1, how: 1, what: 1, why: 1, where: 1, if: 1, while: 1, unless: 1, until: 1, or: 1, and: 1, than: 1 };

  function shuffle(arr, rnd) {
    rnd = rnd || Math.random;
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }
  function seededRng(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return function () {
      h ^= h << 13; h ^= h >>> 17; h ^= h << 5;
      return ((h >>> 0) % 100000) / 100000;
    };
  }

  function buildParts(tpl, blankKind) {
    const out = [];
    const re = /\{c:([^}]+)\}|\{p:([^}]+)\}|\{a:([^}]+)\}/g;
    let last = 0, m;
    while ((m = re.exec(tpl))) {
      if (m.index > last) out.push({ text: tpl.slice(last, m.index) });
      const kind = m[1] !== undefined ? 'c' : (m[2] !== undefined ? 'p' : 'a');
      const val = m[1] !== undefined ? m[1] : (m[2] !== undefined ? m[2] : m[3]);
      if (kind === blankKind) out.push({ blank: true, ans: val });
      else out.push({ text: val });
      last = re.lastIndex;
    }
    if (last < tpl.length) out.push({ text: tpl.slice(last) });
    return out;
  }
  const ART_OPTS = ['the', 'a', 'an', '（不填）'];

  const phrases = RAW.phrases.map(function (raw) {
    const coreM = raw.t.match(/\{c:([^}]+)\}/);
    const prepM = raw.t.match(/\{p:([^}]+)\}/);
    const artM = raw.t.match(/\{a:([^}]+)\}/);
    const coreFull = coreM ? coreM[1] : '';
    const core = coreFull.split('/')[0];
    const prep = prepM ? prepM[1] : '';
    const art = artM ? artM[1] : '';
    const chunks = raw.z.map(function (c) {
      const t = c.trim();
      return { text: t.replace(/\*/g, ''), target: /\*[^*]+\*/.test(t) };
    });
    const targetIdx = chunks.findIndex(function (c) { return c.target; });
    const rnd = seededRng(raw.p.toLowerCase());
    // 并列正确答案（斜杠条目）：raw.alts 含主答案与变体，如 ["on","about"]
    const prepAlts = [];
    if (prep) {
      prepAlts.push(prep.toLowerCase());
      (Array.isArray(raw.alts) ? raw.alts : []).forEach(function (w) {
        const t = String(w).toLowerCase();
        if (prepAlts.indexOf(t) < 0) prepAlts.push(t);
      });
    }
    const multi = prepAlts.length > 1;
    let opts;
    if (art) {
      // 冠词题：固定四个选项（顺序按词组名确定）
      opts = shuffle(ART_OPTS.slice(), seededRng(raw.p.toLowerCase() + '|art'));
    } else {
      // 词组名里出现过的词（含 `when/whether` 这类斜杠并列变体）一律不进干扰项，
      // 否则会出现“正确答案就是词组里另一种写法，却被当错误项”的冤判。
      const nameTokens = raw.p.toLowerCase().match(/[a-z]+/g) || [];
      const banned = function (w) { return nameTokens.indexOf(w) >= 0 || prepAlts.indexOf(w) >= 0; };
      const pool = (PREP_DISTRACTORS[prep.toLowerCase()] || FALLBACK_PREPS).filter(function (p) {
        return !banned(p);
      });
      const backup = FALLBACK_PREPS.concat(EXTRA_PREPS).filter(function (p) { return !banned(p); });
      opts = prepAlts.slice();
      for (let i = 0; i < pool.length && opts.length < 4; i++) {
        if (opts.indexOf(pool[i]) < 0) opts.push(pool[i]);
      }
      for (let i = 0; i < backup.length && opts.length < 4; i++) {
        if (opts.indexOf(backup[i]) < 0) opts.push(backup[i]);
      }
      shuffle(opts, rnd);
    }
    return {
      id: raw.id,
      key: raw.p.toLowerCase(),
      phrase: raw.p,
      meaning: raw.m,
      letter: raw.l,
      template: raw.t,
      core: core,
      coreAlts: coreFull.toLowerCase().split('/').map(function (s) { return s.trim(); }),
      prep: prep,
      prepAlts: prepAlts,
      multi: multi,
      art: art,
      noF1: !!raw.noF1,
      tf: !!raw.tf,
      tfForms: raw.tfForms || null,
      prepOpts: opts,
      parts2: buildParts(raw.t, 'c'),
      parts1: art ? buildParts(raw.t, 'a') : buildParts(raw.t, 'p'),
      chunks: chunks,
      targetIdx: targetIdx,
      zhFull: chunks.map(function (c) { return c.text; }).join(''),
      fullSentence: raw.t.replace(/\{c:([^}]+)\}/g, function (_, v) { return v.split('/')[0]; }).replace(/\{p:([^}]+)\}/g, '$1').replace(/\{a:([^}]+)\}/g, '$1')
    };
  });

  const byKey = new Map();
  const letters = [];
  phrases.forEach(function (p) {
    byKey.set(p.key, p);
    if (letters.indexOf(p.letter) < 0) letters.push(p.letter);
  });
  letters.sort();

  // ============================================================
  // 2. 状态与调度
  // ============================================================
  const LS_KEY = 'phraseTestState_v1';
  const FORM_NAMES = { 3: '语义判断', 2: '核心词填空', 1: '选词填空' };
  const FORM_BADGE = { 3: '形式 ③ · 语义判断', 2: '形式 ② · 核心词填空', 1: '形式 ① · 选词填空' };

  function todayStr() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function loadState() {
    try {
      const s = JSON.parse(localStorage.getItem(LS_KEY));
      if (s && s.ver === 1 && typeof s.n === 'number') {
        s.items = s.items || {};
        s.deck = s.deck || null;
        return s;
      }
    } catch (e) { /* ignore */ }
    return { ver: 1, n: 0, items: {}, deck: null, today: { date: todayStr(), count: 0, ok: 0 } };
  }
  let state = loadState();
  function saveState() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }
  function mOf(key) { const it = state.items[key]; return it ? it.m : 0; }
  // 需要过的关卡数：普通词组 3 关（③→②→①）；挖空的词不属于词组本身的，省去形式①，只考 2 关
  function needOf(key) { const ph = byKey.get(key); return ph && ph.noF1 ? 2 : 3; }
  // 兼容旧进度：两关词若停在 m=2（三关时代已过 ③②），直接升级为已掌握
  (function migrateNoF1() {
    let changed = false;
    Object.keys(state.items).forEach(function (k) {
      if (needOf(k) === 2 && state.items[k].m === 2) { state.items[k].m = 3; changed = true; }
    });
    if (changed) { try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ } }
  })();
  function itemOf(key) {
    let it = state.items[key];
    if (!it) { it = { m: 0, due: 0, ok: 0, bad: 0 }; state.items[key] = it; }
    return it;
  }
  function keysOf(scope) {
    const out = [];
    for (let i = 0; i < phrases.length; i++) {
      if (scope === 'all' || phrases[i].letter === scope) out.push(phrases[i].key);
    }
    return out;
  }
  function ensureDeck(scope) {
    if (state.deck && state.deck.scope === scope && Array.isArray(state.deck.ids)) {
      state.deck.ids = state.deck.ids.filter(function (k) { return byKey.has(k) && mOf(k) < 3; });
      if (state.deck.ids.length) return state.deck.ids;
    }
    const pool = keysOf(scope).filter(function (k) { return mOf(k) < 3; });
    shuffle(pool);
    state.deck = { scope: scope, ids: pool };
    saveState();
    return pool;
  }
  function pickNext(scope) {
    const deck = ensureDeck(scope);
    if (!deck.length) return null;
    for (let i = deck.length - 1; i >= 0; i--) {
      const k = deck[i];
      if (!byKey.has(k) || mOf(k) >= 3) deck.splice(i, 1);
    }
    if (!deck.length) return null;
    // 取队列中第一个已到期的词（新词 due=0，始终优先从队首进入）
    let pick = -1;
    for (let i = 0; i < deck.length; i++) {
      const it = state.items[deck[i]];
      if (!it || (it.due || 0) <= state.n) { pick = i; break; }
    }
    if (pick < 0) {
      // 都在冷却中（如该字母只剩 1 个词）：取最早到期的
      let best = 0, bd = Infinity;
      for (let i = 0; i < deck.length; i++) {
        const it = state.items[deck[i]];
        const d = it ? (it.due || 0) : 0;
        if (d < bd) { bd = d; best = i; }
      }
      pick = best;
    }
    return deck[pick];
  }
  function recordAnswer(scope, key, correct) {
    state.n += 1;
    const it = itemOf(key);
    if (correct) {
      it.m = Math.min(3, it.m + 1);
      if (needOf(key) === 2 && it.m === 2) it.m = 3; // 两关词：通过 ② 后直接算掌握
      it.ok += 1;
    }
    else { it.m = 0; it.bad += 1; }
    it.due = it.m >= 3 ? 1e9 : state.n + 4;
    if (state.deck && Array.isArray(state.deck.ids)) {
      const deck = state.deck.ids;
      const idx = deck.indexOf(key);
      if (idx >= 0) deck.splice(idx, 1);
      if (it.m < 3) {
        // 穿插考察：答对后不立即贴近队首，而是放回队列中部靠后的随机位置，
        // 让新词持续从队首进入，已练过的词随机穿插其中；掌握度越高间隔越远。
        const base = 4 + Math.floor(Math.random() * (6 + it.m * 6));
        const pos = Math.min(deck.length, base);
        deck.splice(pos, 0, key);
      }
    }
    if (!state.today || state.today.date !== todayStr()) state.today = { date: todayStr(), count: 0, ok: 0 };
    state.today.count += 1;
    if (correct) state.today.ok += 1;
    saveState();
    return it.m;
  }
  function resetScope(scope) {
    keysOf(scope).forEach(function (k) { delete state.items[k]; });
    state.deck = null;
    saveState();
  }
  function resetAll() {
    state = { ver: 1, n: 0, items: {}, deck: null, today: { date: todayStr(), count: 0, ok: 0 } };
    saveState();
  }

  // ============================================================
  // 3. 通用工具
  // ============================================================
  const $view = document.getElementById('view');
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  // 原书用 a/b 并列两种写法（如 when/whether），提示一下免得当成题目里的错字
  function slashNote(s) {
    return /\//.test(String(s || '')) ? ' <span class="muted" style="font-weight:400">（斜杠表示两种写法均可）</span>' : '';
  }
  function badgeOf(ph, form) {
    if (form === 3) return FORM_BADGE[3];
    if (form === 2) return FORM_BADGE[2];
    if (ph.art) return '形式 ① · 冠词选择';
    if (ph.multi) return '形式 ① · 多选写法';
    if (CONJ_BLANKS[String(ph.prep).toLowerCase()]) return '形式 ① · 选词填空';
    return FORM_BADGE[1];
  }
  let toastTimer = null;
  function toast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2200);
  }
  function setNav(name) {
    document.querySelectorAll('.nav a').forEach(function (a) {
      a.classList.toggle('active', a.getAttribute('data-nav') === name);
    });
  }
  function scopeLabel(scope) { return scope === 'all' ? '整体混合练习' : '字母 ' + scope + ' 练习'; }

  // ============================================================
  // 4. 路由
  // ============================================================
  let cur = null;          // 当前显示的题目（回看历史时指向历史快照）
  let liveQ = null;        // 最新的那道题（可能是尚未作答的当前题）
  let hist = [];           // 已作答题目的历史快照（同一练习范围内），用于「上一题」回看
  let histScope = null;    // 历史所属的练习范围
  let viewIdx = -1;        // >= 0 表示正在回看 hist[viewIdx]，-1 表示当前最新题
  let listUI = { tab: 'undone', q: '', letter: '', open: new Set() };
  let homeUI = { q: '', open: new Set() };
  const HOME_SEARCH_LIMIT = 30;

  function parseRoute() {
    const h = location.hash || '#/';
    const parts = h.replace(/^#\/?/, '').split('/').filter(Boolean);
    if (parts[0] === 'practice' && parts[1]) return { name: 'practice', scope: parts[1] === 'all' ? 'all' : decodeURIComponent(parts[1]).toUpperCase() };
    if (parts[0] === 'list') return { name: 'list' };
    return { name: 'home' };
  }
  function navigate(hash) { if (location.hash === hash) render(); else location.hash = hash; }

  window.addEventListener('hashchange', function () {
    cur = null; liveQ = null; hist = []; histScope = null; viewIdx = -1;
    render();
  });

  function render() {
    const r = parseRoute();
    // 页面级布局类由各渲染函数自行添加，这里先复位
    $view.className = 'view';
    if (r.name === 'practice') { renderPractice(r.scope); }
    else if (r.name === 'list') { renderList(); }
    else { renderHome(); }
    window.scrollTo(0, 0);
  }

  // ============================================================
  // 5. 首页
  // ============================================================
  function renderHomeSearch() {
    const box = document.getElementById('home-search-results');
    if (!box) return;
    const raw = homeUI.q || '';
    const q = raw.trim();
    const clearBtn = document.getElementById('home-q-clear');
    if (clearBtn) clearBtn.hidden = !raw;

    if (!q) {
      box.className = 'home-search-results is-empty';
      box.innerHTML = '<div class="search-hint">输入关键词查找全部 <b>' + phrases.length + '</b> 个词组，例如 <code>look forward to</code>、<code>期盼</code>、<code>in time</code>。</div>';
      return;
    }

    const ql = q.toLowerCase();
    const terms = ql.split(/\s+/).filter(Boolean);
    const found = [];
    phrases.forEach(function (p) {
      const hay = (p.phrase + ' ' + p.meaning + ' ' + p.zhFull + ' ' + p.fullSentence).toLowerCase();
      if (!terms.every(function (t) { return hay.indexOf(t) >= 0; })) return;
      const ph = p.phrase.toLowerCase();
      let score = 4;
      if (ph === ql) score = 0;
      else if (ph.indexOf(ql) === 0) score = 1;
      else if (ph.indexOf(ql) >= 0) score = 2;
      else if (p.meaning.toLowerCase().indexOf(ql) >= 0) score = 3;
      found.push({ p: p, score: score, i: found.length });
    });
    found.sort(function (a, b) { return a.score - b.score || a.i - b.i; });

    if (!found.length) {
      box.className = 'home-search-results is-empty';
      box.innerHTML = '<div class="empty">没有找到匹配「' + esc(q) + '」的词组，换个关键词试试。</div>';
      return;
    }

    const shown = found.slice(0, HOME_SEARCH_LIMIT);
    const rows = shown.map(function (f) {
      const p = f.p;
      const m = mOf(p.key);
      let tag, tagCls;
      if (m >= 3) { tag = '已掌握'; tagCls = 'ok'; }
      else if (m === 2) { tag = '已过 ③②'; tagCls = 's2'; }
      else if (m === 1) { tag = '已过 ③'; tagCls = 's1'; }
      else { tag = '未开始'; tagCls = ''; }
      const open = homeUI.open.has(p.key) ? ' open' : '';
      return '<div class="phrase-item' + open + '" data-key="' + esc(p.key) + '">' +
        '<div class="head">' +
          '<div><div class="p">' + esc(p.phrase) + '</div><div class="m">' + esc(p.meaning) + '</div></div>' +
          '<span class="tag ' + tagCls + '">' + tag + '</span>' +
        '</div>' +
        '<div class="detail">' +
          '<div class="line"><span class="muted">例句：</span><span class="en">' + esc(p.fullSentence) + '</span></div>' +
          '<div class="line"><span class="muted">译文：</span>' + esc(p.zhFull) + '</div>' +
        '</div>' +
      '</div>';
    }).join('');

    box.className = 'home-search-results';
    box.innerHTML = '<div class="search-meta">找到 <b>' + found.length + '</b> 个词组' +
      (found.length > shown.length ? ' · 只显示前 ' + shown.length + ' 个，输入更多关键词可缩小范围' : '') + '</div>' +
      '<div class="search-grid' + (shown.length === 1 ? ' single' : '') + '">' + rows + '</div>';
  }

  function renderHome() {
    setNav('home');
    const total = phrases.length;
    let mastered = 0, doing = 0;
    phrases.forEach(function (p) { const m = mOf(p.key); if (m >= 3) mastered++; else if (m > 0) doing++; });
    const pct = total ? Math.round(mastered / total * 100) : 0;
    const R = 54, C = 2 * Math.PI * R;

    const letterCells = letters.map(function (L) {
      const ks = keysOf(L);
      let done = 0;
      ks.forEach(function (k) { if (mOf(k) >= 3) done++; });
      const p = ks.length ? Math.round(done / ks.length * 100) : 0;
      const cls = done === ks.length && ks.length > 0 ? ' done' : '';
      return '<button class="letter-chip' + cls + '" data-letter="' + esc(L) + '" title="练习字母 ' + esc(L) + ' 的词组">' +
        '<div class="L">' + esc(L) + '<em>' + done + '/' + ks.length + '</em></div>' +
        '<div class="bar"><i style="width:' + p + '%"></i></div></button>';
    }).join('');

    const deckResume = state.deck && state.deck.scope === 'all' && state.deck.ids.some(function (k) { return mOf(k) < 3; });
    const remaining = total - mastered;
    const today = state.today && state.today.date === todayStr() ? state.today : { count: 0, ok: 0 };

    $view.innerHTML =
      '<section class="card">' +
        '<div class="hero">' +
          '<div>' +
            '<h1>词组测试</h1>' +
            '<p>三种题型循序过关 · 掌握度达到 3 才算掌握</p>' +
            '<p class="small" style="margin-top:8px">共收录 <b>' + total + '</b> 个词组 · 今日已练 <b>' + today.count + '</b> 题</p>' +
          '</div>' +
          '<div class="ring" aria-label="总掌握进度">' +
            '<svg viewBox="0 0 128 128"><circle class="track" cx="64" cy="64" r="' + R + '" fill="none" stroke-width="11"/>' +
            '<circle class="bar" cx="64" cy="64" r="' + R + '" fill="none" stroke-width="11" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + (C * (1 - pct / 100)).toFixed(1) + '"/></svg>' +
            '<div class="ring-label"><b>' + pct + '%</b><span>已掌握</span></div>' +
          '</div>' +
        '</div>' +
        '<div class="stat-row">' +
          '<div class="stat ok"><b>' + mastered + '</b><span>已掌握</span></div>' +
          '<div class="stat mid"><b>' + doing + '</b><span>进行中</span></div>' +
          '<div class="stat"><b>' + (total - mastered - doing) + '</b><span>未开始</span></div>' +
        '</div>' +
        '<div class="start-row">' +
          '<button class="btn primary lg block" id="btn-mixed">' + (deckResume ? '继续 · 整体混合练习' : '开始 · 整体混合练习') + '</button>' +
          (remaining === 0 ? '<div class="small muted" style="text-align:center">全部词组已掌握，可以重新练习任意字母复习，或在词表中导出 Word。</div>' : '') +
        '</div>' +
      '</section>' +

      '<section class="card home-search">' +
        '<div class="section-title"><h2>查词组</h2><span>输入关键词，实时查找</span></div>' +
        '<div class="home-search-box">' +
          '<svg class="search-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M20 20l-4.2-4.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
          '<input id="home-q" type="search" placeholder="搜索词组、中文含义或例句…" value="' + esc(homeUI.q) + '" autocomplete="off" autocapitalize="off" spellcheck="false">' +
          '<button type="button" class="search-clear" id="home-q-clear" aria-label="清空搜索" hidden>×</button>' +
        '</div>' +
        '<div id="home-search-results" class="home-search-results is-empty"></div>' +
      '</section>' +

      '<div class="section-title"><h2>按字母练习</h2><span>点击字母，只练该字母开头的词组</span></div>' +
      '<section class="card" style="padding:14px"><div class="letter-grid">' + letterCells + '</div></section>' +

      '<div class="home-two">' +
        '<section class="card">' +
          '<div class="section-title"><h2>词表与导出</h2><span>已掌握 / 未掌握</span></div>' +
          '<div class="home-actions">' +
            '<button class="btn soft" id="btn-list">查看词表</button>' +
            '<button class="btn" id="btn-export-off">导出未掌握 Word</button>' +
            '<button class="btn" id="btn-export-on">导出已掌握 Word</button>' +
          '</div>' +
        '</section>' +

        '<section class="card details-rules">' +
          '<div class="section-title"><h2>练习规则说明</h2><span>题型顺序与掌握度</span></div>' +
          '<details><summary>展开查看规则</summary>' +
          '<ul>' +
            '<li>每个词组独立计数：依次通过 <b>③ 语义判断 → ② 核心词填空 → ① 选词填空</b>（普通过考介词，带定冠词的词组考冠词 the/a/an/不填，有多个并列写法的词组考「选出全部正确写法」的多选题），连续答对满 3 次（掌握度 3）才算掌握。</li>' +
            '<li>少数词组本身既没有介词也没有冠词可考（如 lose heart、make progress），这类词组<b>省去形式 ①</b>，只考 <b>③ → ②</b> 两关，通过即掌握。</li>' +
            '<li>形式 ② 的例句若<b>没有任何时态提示</b>（无 yesterday / every day / will 等时间词、频率词或助动词，句中其他谓语也没暗示时态，如 She ... and felt 已表明是过去），核心词按该动词的<b>另一时态、且与主语一致的合法形式</b>填写也算对（如 lived 填 lives 算对；但 Pop music meets 填 meet 不算对，因为主语是第三人称单数）。</li>' +
            '<li>词组名里核心词本身有斜杠并列写法（如 bear / keep in mind that、reach/achieve the target）时，形式 ② 填<b>另一种写法也算对</b>（如 Keep in mind that… 判对）。</li>' +
            '<li>新词组不断从队列进入，练过的词组会<b>随机穿插</b>其中再次出现；同一个词组两次出现之间至少间隔 <b>4 道题</b>。</li>' +
            '<li>任何一步答错，该词组掌握度<b>清零</b>，重新排队并从形式 ③ 开始。</li>' +
            '<li>不设错题本：词表只分「已掌握」和「未掌握」，可随时导出 Word。</li>' +
            '<li>进度保存在本机浏览器中，换设备或清除浏览数据会丢失。</li>' +
          '</ul></details>' +
        '</section>' +
      '</div>' +

      '<div style="margin-top:18px;text-align:right"><button class="btn danger sm" id="btn-reset">重置全部进度</button></div>';

    document.getElementById('btn-mixed').addEventListener('click', function () { navigate('#/practice/all'); });
    document.getElementById('btn-list').addEventListener('click', function () { navigate('#/list'); });
    document.getElementById('btn-export-off').addEventListener('click', function () { exportDocx('undone'); });
    document.getElementById('btn-export-on').addEventListener('click', function () { exportDocx('done'); });
    document.querySelectorAll('.letter-chip').forEach(function (b) {
      b.addEventListener('click', function () { navigate('#/practice/' + encodeURIComponent(b.getAttribute('data-letter'))); });
    });
    document.getElementById('btn-reset').addEventListener('click', function () {
      if (confirm('确定要重置全部学习进度吗？该操作不可恢复。')) {
        resetAll(); render(); toast('已重置全部进度');
      }
    });
    const homeQ = document.getElementById('home-q');
    homeQ.addEventListener('input', function () { homeUI.q = homeQ.value; renderHomeSearch(); });
    document.getElementById('home-q-clear').addEventListener('click', function () {
      homeQ.value = ''; homeUI.q = ''; homeUI.open.clear();
      renderHomeSearch(); homeQ.focus();
    });
    document.getElementById('home-search-results').addEventListener('click', function (e) {
      const head = e.target.closest ? e.target.closest('.phrase-item .head') : null;
      if (!head) return;
      const item = head.parentElement;
      const key = item.getAttribute('data-key');
      if (homeUI.open.has(key)) homeUI.open.delete(key); else homeUI.open.add(key);
      item.classList.toggle('open');
    });
    renderHomeSearch();
    document.getElementById('foot').textContent = '词组测试 · 共 ' + total + ' 个词组 · 数据与进度仅保存在本地';
  }

  // ============================================================
  // 6. 练习
  // ============================================================
  function startQuestion(scope) {
    if (histScope !== scope) { hist = []; histScope = scope; }
    viewIdx = -1;
    const key = pickNext(scope);
    if (!key) { cur = null; liveQ = null; viewIdx = -1; return false; }
    const m = mOf(key);
    cur = { scope: scope, key: key, form: 3 - m, answered: false, correct: null, picked: -1, typed: '', picks: [], masteryAfter: m };
    liveQ = cur;
    return true;
  }

  function sentenceHtml(parts, answered, blankCls, blankText) {
    return parts.map(function (p) {
      if (!p.blank) return esc(p.text);
      if (!answered) return '<span class="blank" aria-label="空格"></span>';
      return '<span class="blank filled ' + blankCls + '">' + esc(blankText) + '</span>';
    }).join('');
  }

  // 宽屏练习页右栏（未作答时）：本组进度 + 本题操作提示
  function sidePanel(total, mastered, ph, form) {
    let how;
    if (form === 3) how = '读中文译文，点出这个词组在句中所表达的语义块。可用数字键 1–9 选择。';
    else if (form === 2) how = '根据中文提示写出被挖空的核心词，拼写正确才算对。输入后按 Enter 提交。';
    else if (ph.multi) how = '该词组有多个并列写法（斜杠条目），选出全部属于该词组的写法，全部选对才算对。数字键 1–4 勾选，Enter 提交。';
    else if (ph.art) how = '选出正确的冠词（或表示不填）。数字键 1–4 直接选择。';
    else how = '选出能填入句中空格的词，补全例句里的词组。数字键 1–4 直接选择。';
    const need = needOf(ph.key);
    const m = Math.min(mOf(ph.key), need);
    return '<aside class="side card">' +
      '<div class="side-title">本组进度</div>' +
      '<div class="side-stats">' +
        '<div><b>' + (total - mastered) + '</b><span>待掌握</span></div>' +
        '<div><b>' + mastered + '</b><span>已掌握</span></div>' +
        '<div><b>' + total + '</b><span>本组总数</span></div>' +
      '</div>' +
      '<div class="side-block"><span class="k">当前题型</span><p><b>' + badgeOf(ph, form) + '</b></p></div>' +
      '<div class="side-block"><span class="k">本题怎么做</span><p>' + how + '</p></div>' +
      '<div class="side-block"><span class="k">掌握度</span><p>' +
        (need === 2
          ? '该词组省去形式 ①，通过 ③ → ② 两关即掌握（当前 ' + m + '/' + need + '）。'
          : '依次通过 ③ → ② → ①，连续答对 3 次即掌握（当前 ' + m + '/3）。') +
      '</p></div>' +
      '<div class="side-block"><span class="k">键盘</span><p>数字键选择 · Enter 下一题 · ← 回看上一题</p></div>' +
    '</aside>';
  }

  function renderPractice(scope) {
    setNav('');
    if (!keysOf(scope).length) { navigate('#/'); return; }
    if (!cur || cur.scope !== scope) startQuestion(scope);
    // 正在回看历史题：把 cur 指向对应的历史快照（只读，不影响进度）
    if (viewIdx >= hist.length) viewIdx = -1;
    cur = viewIdx >= 0 ? hist[viewIdx] : liveQ;

    const ks = keysOf(scope);
    const total = ks.length;
    const mastered = ks.filter(function (k) { return mOf(k) >= 3; }).length;
    const pct = total ? Math.round(mastered / total * 100) : 0;
    const qNo = !cur ? '' : (cur.answered && cur.no ? cur.no : state.n + 1);

    const head =
      '<div class="p-head">' +
        '<button class="btn sm back" id="btn-back">← 返回</button>' +
        '<div class="titles"><h2>' + esc(scopeLabel(scope)) + '</h2>' +
          '<div class="sub">' + (cur ? '第 ' + qNo + ' 题' + (viewIdx >= 0 ? ' · 回看' : '') + ' · 本组待掌握 ' + (total - mastered) + ' 个' : '本组练习完成') + '</div></div>' +
        '<div class="count">' + mastered + ' / ' + total + ' 掌握</div>' +
      '</div>' +
      '<div class="progress"><i style="width:' + pct + '%"></i></div>';

    if (!cur) {
      $view.classList.add('practice');
      $view.innerHTML = head +
        '<section class="card complete">' +
          '<div class="tick">✓</div>' +
          '<h2>' + (total === mastered ? '本组词组已全部掌握' : '当前没有待练习的词组') + '</h2>' +
          '<p>本组共 ' + total + ' 个词组，已掌握 ' + mastered + ' 个。</p>' +
          '<div class="row">' +
            '<button class="btn primary" id="btn-home">返回首页</button>' +
            '<button class="btn" id="btn-list2">查看词表</button>' +
            '<button class="btn ghost" id="btn-again">重新练习本组</button>' +
          '</div>' +
        '</section>';
      bindPracticeHead(scope);
      document.getElementById('btn-home').addEventListener('click', function () { navigate('#/'); });
      document.getElementById('btn-list2').addEventListener('click', function () { navigate('#/list'); });
      document.getElementById('btn-again').addEventListener('click', function () {
        if (confirm('将清空本组 ' + total + ' 个词组的掌握度，重新开始练习，确定吗？')) {
          resetScope(scope); cur = null; startQuestion(scope); render();
        }
      });
      return;
    }

    const ph = byKey.get(cur.key);
    const form = cur.form;
    const need = needOf(cur.key);
    const mNow = cur.answered ? cur.masteryAfter : mOf(cur.key);
    const badgeCls = form === 3 ? '' : (form === 2 ? ' f2' : ' f1');
    const dots = [];
    for (let di = 1; di <= need; di++) dots.push('<i class="' + (di <= Math.min(mNow, need) ? 'on' : '') + '"></i>');
    const dotsHtml = dots.join('');

    let body = '';
    if (form === 3) {
      const chunksHtml = ph.chunks.map(function (c, i) {
        let cls = 'chunk';
        if (cur.answered) {
          if (i === ph.targetIdx) cls += ' ok';
          else if (i === cur.picked) cls += ' bad';
          else cls += ' dim';
        }
        return '<button class="' + cls + '" data-i="' + i + '"' + (cur.answered ? ' disabled' : '') + '><kbd>' + (i + 1) + '</kbd>' + esc(c.text) + '</button>';
      }).join('');
      body =
        '<div class="qcard card">' +
          '<div class="qtop"><span class="badge' + badgeCls + '">' + FORM_BADGE[3] + '</span>' +
            '<span class="dots' + (cur.answered && cur.masteryAfter >= need ? ' done' : '') + '">掌握度 ' + dotsHtml + '</span></div>' +
          '<p class="qhint">读下面例句的中文，点击这个英文词组所表达的语义块：</p>' +
          '<div class="phrase-big">' + esc(ph.phrase) + '</div>' +
          '<div class="chunks" id="chunks">' + chunksHtml + '</div>' +
        '</div>';
    } else if (form === 2) {
      const okCls = cur.answered ? (cur.correct ? ' ok' : ' bad') : '';
      body =
        '<div class="qcard card">' +
          '<div class="qtop"><span class="badge' + badgeCls + '">' + FORM_BADGE[2] + '</span>' +
            '<span class="dots' + (cur.answered && cur.masteryAfter >= need ? ' done' : '') + '">掌握度 ' + dotsHtml + '</span></div>' +
          '<p class="qhint">根据中文提示，补全例句中词组的核心词：</p>' +
          '<div class="sentence">' + sentenceHtml(ph.parts2, cur.answered, cur.correct ? 'ok' : 'bad', cur.correct ? ph.core : (cur.typed || '—')) + '</div>' +
          '<p class="zh-line">' + esc(ph.zhFull) + '</p>' +
          '<div class="input-row">' +
            '<input id="answer-input" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="输入核心词…" value="' + esc(cur.typed) + '"' + (cur.answered ? ' disabled' : '') + ' class="' + okCls.trim() + '">' +
            (cur.answered ? '' : '<button class="btn primary" id="btn-submit">提交</button>') +
          '</div>' +
        '</div>';
    } else {
      const f1Badge = badgeOf(ph, 1);
      let f1Hint;
      if (ph.art) {
        f1Hint = '选择正确的冠词（或表示不填），补全例句中的词组：';
      } else if (ph.multi) {
        f1Hint = '该词组有多个并列写法，选出全部正确的写法 <span style="white-space:nowrap">（多选，全对才算对）</span>：';
      } else if (CONJ_BLANKS[String(ph.prep).toLowerCase()]) {
        f1Hint = '选择正确的词，补全例句中的词组：';
      } else {
        f1Hint = '选择正确的介词，补全例句中的词组：';
      }
      const optsHtml = ph.prepOpts.map(function (o, i) {
        let cls = 'option';
        if (cur.answered) {
          if (optionRight(ph, o)) cls += ' ok';
          else if (cur.picked === i || cur.picks.indexOf(i) >= 0) cls += ' bad';
          else cls += ' dim';
        } else if (ph.multi && cur.picks.indexOf(i) >= 0) {
          cls += ' sel';
        }
        return '<button class="' + cls + '" data-i="' + i + '"' + (cur.answered ? ' disabled' : '') + '><kbd>' + (i + 1) + '</kbd>' + esc(o) + '</button>';
      }).join('');
      const blankTxt = cur.correct
        ? (ph.art ? (ph.art || '（不填）') : ph.prep)
        : (ph.multi ? ph.prep : (ph.prepOpts[cur.picked] || '—'));
      body =
        '<div class="qcard card">' +
          '<div class="qtop"><span class="badge' + badgeCls + '">' + f1Badge + '</span>' +
            '<span class="dots' + (cur.answered && cur.masteryAfter >= need ? ' done' : '') + '">掌握度 ' + dotsHtml + '</span></div>' +
          '<p class="qhint">' + f1Hint + '</p>' +
          '<div class="sentence">' + sentenceHtml(ph.parts1, cur.answered, (cur.correct || ph.multi) ? 'ok' : 'bad', blankTxt) + '</div>' +
          '<p class="zh-line">' + esc(ph.zhFull) + '</p>' +
          '<div class="options" id="options">' + optsHtml + '</div>' +
          (ph.multi && !cur.answered
            ? '<div class="multi-row"><button class="btn primary block" id="btn-multi-submit">提交答案（已选 ' + cur.picks.length + ' 项）</button></div>'
            : '') +
        '</div>';
    }

    let fb = '';
    if (cur.answered) {
      const good = cur.correct;
      let sub;
      if (good) {
        if (cur.masteryAfter >= need) {
          sub = (need === 2 ? '两关全部通过（该词组没有可考的介词，已省去形式①），该词组已掌握！' : '三个形式全部通过，该词组已掌握！');
        } else {
          sub = '掌握度 +1（当前 ' + cur.masteryAfter + '/' + need + '），间隔 4 题后会再次出现。';
        }
      } else {
        sub = '掌握度已清零，间隔 4 题后会重新出现（从形式 ③ 开始）。';
      }
      let answerLine = '';
      if (good && form === 2 && cur.typed && cur.typed.trim().toLowerCase() !== String(ph.core).toLowerCase()) {
        const typedL = cur.typed.trim().toLowerCase();
        if (ph.coreAlts.indexOf(typedL) >= 0) {
          answerLine = '<div class="fb-ans">该词组核心词有并列写法：你填的 <b>' + esc(cur.typed.trim()) + '</b> 也算对（例句用的是：<b>' + esc(ph.core) + '</b>）</div>';
        } else if (ph.tfForms) {
          answerLine = '<div class="fb-ans">该句没有时态提示：你填的 <b>' + esc(cur.typed.trim()) + '</b> 是同一动词的另一合法形式，也算对（例句参考形式：<b>' + esc(ph.core) + '</b>）</div>';
        }
      }
      if (!good) {
        if (form === 2) answerLine = '<div class="fb-ans">正确答案：<b>' + esc(ph.core) + '</b>' + (cur.typed ? '（你填的是：' + esc(cur.typed) + '）' : '') + '</div>';
        if (form === 1) {
          const at = ph.art ? (ph.art || '（不填）') : ph.prepAlts.join(' / ');
          answerLine = '<div class="fb-ans">' + (ph.multi ? '该词组的全部正确写法：<b>' : '正确答案：<b>') + esc(at) + '</b>' + (ph.multi ? '（多选，需全部选中）' : '') + '</div>';
        }
        if (form === 3) answerLine = '<div class="fb-ans">正确语义块：<b>「' + esc(ph.chunks[ph.targetIdx].text) + '」</b></div>';
      }
      if (!good && form === 2 && ph.tfForms) {
        answerLine += '<div class="fb-ans">该句没有时态提示，核心词填 ' + esc(ph.tfForms.join(' / ')) + ' 也算对（须与主语一致）。</div>';
      }
      const zhHighlight = ph.chunks.map(function (c, i) {
        return i === ph.targetIdx ? '<b style="color:var(--primary)">' + esc(c.text) + '</b>' : esc(c.text);
      }).join('');
      // 能否回看「上一题」：回看历史时看前面还有没有；在当前题时看历史里是否有上一条已答题
      const canPrev = viewIdx >= 0 ? viewIdx > 0 : (cur.answered ? hist.length > 1 : hist.length > 0);
      fb =
        '<div class="feedback ' + (good ? 'ok' : 'bad') + '">' +
          '<div class="fb-title">' + (good ? '✓ 回答正确' : '✗ 回答错误') + '<span class="small" style="font-weight:600;color:var(--muted)">' + sub + '</span></div>' +
          answerLine +
          '<div class="fb-grid">' +
            '<div><span class="k">词组 / 含义</span><b>' + esc(ph.phrase) + '</b>' + slashNote(ph.phrase) + ' <span class="muted">· ' + esc(ph.meaning) + '</span></div>' +
            '<div><span class="k">完整例句</span><span class="en">' + esc(ph.fullSentence) + '</span></div>' +
            '<div><span class="k">例句译文</span>' + zhHighlight + '</div>' +
          '</div>' +
          '<div class="fb-actions">' +
            (canPrev ? '<button class="btn" id="btn-prev">← 上一题</button>' : '') +
            '<button class="btn primary" id="btn-next">下一题 →</button>' +
          '</div>' +
        '</div>';
    }

    // 宽屏（≥1024px）右侧另有一栏：未作答时显示本组进度与操作提示，答完后换成反馈卡
    $view.classList.add('practice', 'split');
    $view.innerHTML = head + '<div class="qrow">' + body + (cur.answered ? fb : sidePanel(total, mastered, ph, form)) + '</div>';
    bindPracticeHead(scope);

    if (form === 3 && !cur.answered) {
      document.querySelectorAll('#chunks .chunk').forEach(function (b) {
        b.addEventListener('click', function () { answer(form === 3 ? parseInt(b.getAttribute('data-i'), 10) === ph.targetIdx : false, parseInt(b.getAttribute('data-i'), 10)); });
      });
    }
    if (form === 1 && !cur.answered) {
      document.querySelectorAll('#options .option').forEach(function (b) {
        b.addEventListener('click', function () {
          const i = parseInt(b.getAttribute('data-i'), 10);
          if (ph.multi) togglePick(i);
          else answer(optionRight(ph, ph.prepOpts[i]), i);
        });
      });
      const ms = document.getElementById('btn-multi-submit');
      if (ms) ms.addEventListener('click', submitMulti);
    }
    if (form === 2 && !cur.answered) {
      const inp = document.getElementById('answer-input');
      const sub = document.getElementById('btn-submit');
      inp.focus();
      sub.addEventListener('click', function () { submitTyped(inp.value); });
      inp.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); submitTyped(inp.value); }
      });
    }
    if (cur.answered) {
      const nb = document.getElementById('btn-next');
      nb.addEventListener('click', nextQuestion);
      const pb = document.getElementById('btn-prev');
      if (pb) pb.addEventListener('click', prevQuestion);
      // 回看历史题时不抢焦点，避免错过「下一题」按钮位置
      if (viewIdx < 0) nb.focus({ preventScroll: true });
    }
  }

  function bindPracticeHead(scope) {
    const b = document.getElementById('btn-back');
    if (b) b.addEventListener('click', function () { navigate('#/'); });
  }

  // 某选项是否属于正确答案（冠词题比 the/a/an，其余比并列正确答案集合）
  function optionRight(ph, o) {
    if (ph.art) return String(o) === ph.art;
    return ph.prepAlts.indexOf(String(o).toLowerCase()) >= 0;
  }
  // 多选：切换某个选项的勾选状态（局部更新，不整页重绘）
  function togglePick(i) {
    if (!cur || cur.answered) return;
    const ph = byKey.get(cur.key);
    if (!ph.multi) return;
    const pos = cur.picks.indexOf(i);
    if (pos >= 0) cur.picks.splice(pos, 1); else cur.picks.push(i);
    document.querySelectorAll('#options .option').forEach(function (b) {
      const bi = parseInt(b.getAttribute('data-i'), 10);
      b.classList.toggle('sel', cur.picks.indexOf(bi) >= 0);
    });
    const ms = document.getElementById('btn-multi-submit');
    if (ms) ms.textContent = '提交答案（已选 ' + cur.picks.length + ' 项）';
  }
  function submitMulti() {
    if (!cur || cur.answered) return;
    const ph = byKey.get(cur.key);
    if (!ph.multi) return;
    if (!cur.picks.length) { toast('请先选择答案（可多选）'); return; }
    const sel = cur.picks.map(function (i) { return String(ph.prepOpts[i]).toLowerCase(); }).sort().join('|');
    const need = ph.prepAlts.slice().sort().join('|');
    answer(sel === need, -1);
  }

  function submitTyped(val) {
    if (!cur || cur.answered) return;
    const ph = byKey.get(cur.key);
    const norm = String(val || '').trim().toLowerCase().replace(/\s+/g, ' ').replace(/[’`]/g, "'");
    cur.typed = String(val || '').trim();
    if (!norm) { toast('请先输入答案'); return; }
    // 句子没有明显时态提示的（tf）条目：核心词填该动词的其它时态/人称形式也算对
    const ok = ph.coreAlts.indexOf(norm) >= 0 || (!!ph.tfForms && ph.tfForms.indexOf(norm) >= 0);
    answer(ok, -1);
  }

  function answer(correct, picked) {
    if (!cur || cur.answered) return;
    cur.answered = true;
    cur.correct = !!correct;
    cur.picked = picked;
    cur.masteryAfter = recordAnswer(cur.scope, cur.key, cur.correct);
    cur.no = state.n;           // 记下题号，供回看时显示
    hist.push(cur);             // 存入历史，供「上一题」回看
    viewIdx = -1;
    render();
  }

  function nextQuestion() {
    // 回看历史题途中：「下一题」先沿历史往后走；走到尽头后回到当前题或开始新题
    if (viewIdx >= 0) {
      if (viewIdx + 1 < hist.length) { viewIdx += 1; render(); return; }
      if (liveQ && !liveQ.answered) { viewIdx = -1; render(); return; }
    }
    const scope = cur ? cur.scope : (liveQ ? liveQ.scope : null);
    if (!scope) return;
    startQuestion(scope);
    render();
  }

  function prevQuestion() {
    let idx;
    if (viewIdx >= 0) idx = viewIdx - 1;
    else idx = hist.length - ((cur && cur.answered) ? 2 : 1);
    if (idx < 0 || !hist.length) { toast('已经是本组第一题'); return; }
    viewIdx = idx;
    render();
  }

  // 键盘快捷键：1-4 选选项（多选为切换勾选，回车提交）/ 1-9 选语义块；回车进入下一题
  document.addEventListener('keydown', function (e) {
    if (!cur || parseRoute().name !== 'practice') return;
    const tag = (e.target && e.target.tagName) || '';
    // 输入框内的按键一律交给输入框自己的处理器（回车提交），
    // 否则同一事件冒泡到这里时题目已判完，会被当成「回车下一题」直接跳走。
    if (tag === 'INPUT') return;
    if (cur.answered) {
      if (e.key === 'Enter' && tag !== 'BUTTON') { e.preventDefault(); nextQuestion(); return; }
      if (e.key === 'ArrowLeft') { e.preventDefault(); prevQuestion(); }
      return;
    }
    if (e.key === 'ArrowLeft') { e.preventDefault(); prevQuestion(); return; }
    const ph = byKey.get(cur.key);
    if (cur.form === 1 && ph.multi && e.key === 'Enter') { e.preventDefault(); submitMulti(); return; }
    if (/^[1-9]$/.test(e.key)) {
      const idx = parseInt(e.key, 10) - 1;
      if (cur.form === 1) {
        if (idx < ph.prepOpts.length) {
          if (ph.multi) togglePick(idx);
          else answer(optionRight(ph, ph.prepOpts[idx]), idx);
        }
      } else if (cur.form === 3) {
        if (idx < ph.chunks.length) answer(idx === ph.targetIdx, idx);
      }
    }
  });

  // ============================================================
  // 7. 词表
  // ============================================================
  function renderList() {
    setNav('list');
    let mastered = 0;
    phrases.forEach(function (p) { if (mOf(p.key) >= 3) mastered++; });
    const undone = phrases.length - mastered;

    let items = phrases.filter(function (p) {
      const m = mOf(p.key);
      if (listUI.tab === 'done' && m < 3) return false;
      if (listUI.tab === 'undone' && m >= 3) return false;
      if (listUI.letter && p.letter !== listUI.letter) return false;
      if (listUI.q) {
        const q = listUI.q.toLowerCase();
        if (p.phrase.toLowerCase().indexOf(q) < 0 && p.meaning.indexOf(listUI.q) < 0 && p.zhFull.indexOf(listUI.q) < 0) return false;
      }
      return true;
    });

    const rows = items.map(function (p) {
      const m = mOf(p.key);
      let tag, tagCls;
      if (m >= 3) { tag = '已掌握'; tagCls = 'ok'; }
      else if (m === 2) { tag = '已过 ③②'; tagCls = 's2'; }
      else if (m === 1) { tag = '已过 ③'; tagCls = 's1'; }
      else { tag = '未开始'; tagCls = ''; }
      const open = listUI.open.has(p.key) ? ' open' : '';
      const nextStep = m >= 3 ? '已完成' : ('下一步：' + badgeOf(p, 3 - m));
      return '<div class="phrase-item' + open + '" data-key="' + esc(p.key) + '">' +
        '<div class="head">' +
          '<div><div class="p">' + esc(p.phrase) + '</div><div class="m">' + esc(p.meaning) + '</div></div>' +
          '<span class="tag ' + tagCls + '">' + tag + '</span>' +
        '</div>' +
        '<div class="detail">' +
          '<div class="line"><span class="muted">例句：</span><span class="en">' + esc(p.fullSentence) + '</span></div>' +
          '<div class="line"><span class="muted">译文：</span>' + esc(p.zhFull) + '</div>' +
          '<div class="line"><span class="muted">' + esc(nextStep) + '</span></div>' +
        '</div>' +
      '</div>';
    }).join('');

    const letterOpts = ['<option value="">全部字母</option>'].concat(letters.map(function (L) {
      return '<option value="' + esc(L) + '"' + (listUI.letter === L ? ' selected' : '') + '>' + esc(L) + '</option>';
    })).join('');

    $view.innerHTML =
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px">' +
        '<h1 style="margin:0;font-size:1.3rem">词表</h1>' +
        '<span class="small muted">共 ' + phrases.length + ' 个 · 已掌握 ' + mastered + ' · 未掌握 ' + undone + '</span>' +
      '</div>' +
      '<div class="tabs" id="tabs">' +
        '<button data-tab="undone" class="' + (listUI.tab === 'undone' ? 'active' : '') + '">未掌握 ' + undone + '</button>' +
        '<button data-tab="done" class="' + (listUI.tab === 'done' ? 'active' : '') + '">已掌握 ' + mastered + '</button>' +
        '<button data-tab="all" class="' + (listUI.tab === 'all' ? 'active' : '') + '">全部 ' + phrases.length + '</button>' +
      '</div>' +
      '<div class="list-tools">' +
        '<input id="q" type="search" placeholder="搜索词组 / 含义…" value="' + esc(listUI.q) + '">' +
        '<select id="letter-sel">' + letterOpts + '</select>' +
      '</div>' +
      '<div class="export-row">' +
        '<span class="label">导出 Word：</span>' +
        '<button class="btn sm" data-export="undone">未掌握（' + undone + '）</button>' +
        '<button class="btn sm" data-export="done">已掌握（' + mastered + '）</button>' +
        '<button class="btn sm" data-export="all">全部（' + phrases.length + '）</button>' +
      '</div>' +
      '<div class="phrase-list" id="phrase-list">' + (rows || '<div class="empty">没有符合条件的词组</div>') + '</div>';

    document.querySelectorAll('#tabs button').forEach(function (b) {
      b.addEventListener('click', function () { listUI.tab = b.getAttribute('data-tab'); renderList(); });
    });
    const qEl = document.getElementById('q');
    qEl.addEventListener('input', function () { listUI.q = qEl.value.trim(); renderList(); const n = document.getElementById('q'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } });
    document.getElementById('letter-sel').addEventListener('change', function (e) { listUI.letter = e.target.value; renderList(); });
    document.querySelectorAll('[data-export]').forEach(function (b) {
      b.addEventListener('click', function () { exportDocx(b.getAttribute('data-export')); });
    });
    document.querySelectorAll('.phrase-item .head').forEach(function (h) {
      h.addEventListener('click', function () {
        const item = h.parentElement;
        const key = item.getAttribute('data-key');
        if (listUI.open.has(key)) listUI.open.delete(key); else listUI.open.add(key);
        item.classList.toggle('open');
      });
    });
  }

  // ============================================================
  // 8. 导出 Word（最小化 DOCX 生成器，无第三方依赖）
  // ============================================================
  const CRC_TABLE = (function () {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(u8) {
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < u8.length; i++) crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ u8[i]) & 0xFF];
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  const U8 = new TextEncoder();
  function zipStore(files) {
    const parts = [], central = [];
    let offset = 0;
    const d = new Date();
    const dosTime = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF;
    const dosDate = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;
    files.forEach(function (f) {
      const name = U8.encode(f.name);
      const data = typeof f.data === 'string' ? U8.encode(f.data) : f.data;
      const crc = crc32(data);
      const lh = new Uint8Array(30 + name.length);
      const dv = new DataView(lh.buffer);
      dv.setUint32(0, 0x04034b50, true); dv.setUint16(4, 20, true); dv.setUint16(6, 0x0800, true);
      dv.setUint16(8, 0, true); dv.setUint16(10, dosTime, true); dv.setUint16(12, dosDate, true);
      dv.setUint32(14, crc, true); dv.setUint32(18, data.length, true); dv.setUint32(22, data.length, true);
      dv.setUint16(26, name.length, true); dv.setUint16(28, 0, true);
      lh.set(name, 30);
      parts.push(lh, data);
      const ch = new Uint8Array(46 + name.length);
      const cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true); cv.setUint16(10, 0, true); cv.setUint16(12, dosTime, true); cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true); cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true);
      cv.setUint16(28, name.length, true); cv.setUint16(30, 0, true); cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true); cv.setUint16(36, 0, true); cv.setUint32(38, 0, true); cv.setUint32(42, offset, true);
      ch.set(name, 46);
      central.push(ch);
      offset += lh.length + data.length;
    });
    const cdSize = central.reduce(function (a, x) { return a + x.length; }, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true); ev.setUint16(4, 0, true); ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true);
    ev.setUint32(12, cdSize, true); ev.setUint32(16, offset, true); ev.setUint16(20, 0, true);
    return new Blob(parts.concat(central, [eocd]), { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }

  function xesc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function docP(text, o) {
    o = o || {};
    const rpr = '<w:rPr>' + (o.bold ? '<w:b/>' : '') + (o.color ? '<w:color w:val="' + o.color + '"/>' : '') +
      '<w:sz w:val="' + (o.size || 21) + '"/><w:szCs w:val="' + (o.size || 21) + '"/></w:rPr>';
    return '<w:p><w:pPr>' + (o.align ? '<w:jc w:val="' + o.align + '"/>' : '') +
      '<w:spacing w:before="' + (o.before || 0) + '" w:after="' + (o.after == null ? 80 : o.after) + '" w:line="300" w:lineRule="auto"/></w:pPr>' +
      '<w:r>' + rpr + '<w:t xml:space="preserve">' + xesc(text) + '</w:t></w:r></w:p>';
  }
  function docCell(text, width, o) {
    o = o || {};
    return '<w:tc><w:tcPr><w:tcW w:w="' + width + '" w:type="dxa"/>' + (o.fill ? '<w:shd w:val="clear" w:color="auto" w:fill="' + o.fill + '"/>' : '') +
      '<w:tcMar><w:top w:w="50" w:type="dxa"/><w:left w:w="70" w:type="dxa"/><w:bottom w:w="50" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tcMar></w:tcPr>' +
      '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="260" w:lineRule="auto"/></w:pPr>' +
      '<w:r><w:rPr>' + (o.bold ? '<w:b/>' : '') + '<w:sz w:val="' + (o.size || 18) + '"/><w:szCs w:val="' + (o.size || 18) + '"/></w:rPr>' +
      '<w:t xml:space="preserve">' + xesc(text) + '</w:t></w:r></w:p></w:tc>';
  }
  function docTable(cols, rows) {
    const borders = '<w:tblBorders>' + ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(function (b) {
      return '<w:' + b + ' w:val="single" w:sz="4" w:space="0" w:color="BFC6D6"/>';
    }).join('') + '</w:tblBorders>';
    let xml = '<w:tbl><w:tblPr><w:tblW w:w="' + cols.reduce(function (a, c) { return a + c.w; }, 0) + '" w:type="dxa"/>' +
      '<w:tblLayout w:type="fixed"/>' + borders + '</w:tblPr><w:tblGrid>' +
      cols.map(function (c) { return '<w:gridCol w:w="' + c.w + '"/>'; }).join('') + '</w:tblGrid>';
    xml += '<w:tr><w:trPr><w:tblHeader/></w:trPr>' + cols.map(function (c) {
      return docCell(c.t, c.w, { bold: true, fill: 'E8ECF8', size: 18 });
    }).join('') + '</w:tr>';
    rows.forEach(function (r) {
      xml += '<w:tr><w:trPr><w:cantSplit/></w:trPr>' + r.map(function (cell, i) {
        const val = Array.isArray(cell) ? cell[0] : cell;
        const opts = Array.isArray(cell) ? cell[1] : {};
        return docCell(val, cols[i].w, opts);
      }).join('') + '</w:tr>';
    });
    xml += '</w:tbl>';
    return xml;
  }

  const DOC_CT = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
    '</Types>';
  const DOC_RELS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
    '</Relationships>';
  const DOC_DOC_RELS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    '</Relationships>';
  const DOC_STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="宋体" w:cs="Times New Roman"/>' +
    '<w:sz w:val="21"/><w:szCs w:val="21"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="80" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>' +
    '</w:styles>';

  function stamp() {
    const d = new Date();
    const p = function (n) { return String(n).padStart(2, '0'); };
    return { date: d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()), time: p(d.getHours()) + ':' + p(d.getMinutes()), file: d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) };
  }

  function exportDocx(mode) {
    const st = stamp();
    const done = [], undone = [];
    phrases.forEach(function (p) {
      const m = mOf(p.key);
      (m >= 3 ? done : undone).push({ p: p, m: m });
    });
    let list;
    let title;
    if (mode === 'done') { list = done; title = '已掌握词组'; }
    else if (mode === 'undone') { list = undone; title = '未掌握词组'; }
    else { list = done.concat(undone); title = '全部词组'; }
    if (!list.length) { toast('没有可导出的内容'); return; }

    let body = '';
    body += docP('词组掌握情况 · ' + title, { bold: true, size: 36, align: 'center', after: 120 });
    body += docP('导出时间：' + st.date + ' ' + st.time + '　|　共 ' + phrases.length + ' 个词组，已掌握 ' + done.length + ' 个，未掌握 ' + undone.length + ' 个，本次导出 ' + list.length + ' 个。', { size: 19, color: '6B7280', align: 'center', after: 220 });

    if (mode === 'done' || mode === 'undone' || mode === 'all') {
      const secA = (mode === 'undone') ? [] : done;
      const secB = (mode === 'done') ? [] : undone;
      let idx = 0;
      if (secA.length) {
        body += docP('一、已掌握（' + secA.length + ' 个）', { bold: true, size: 26, before: 120, after: 100 });
        body += docTable(
          [{ t: '序号', w: 520 }, { t: '词组', w: 1700 }, { t: '含义', w: 1500 }, { t: '例句', w: 3300 }, { t: '例句译文', w: 2600 }],
          secA.map(function (x) {
            idx += 1;
            return [String(idx), [x.p.phrase, { bold: true }], x.p.meaning, x.p.fullSentence, x.p.zhFull];
          })
        );
      }
      idx = 0;
      if (secB.length) {
        body += docP((secA.length ? '二' : '一') + '、未掌握（' + secB.length + ' 个，掌握度 0–2）', { bold: true, size: 26, before: 200, after: 100 });
        body += docTable(
          [{ t: '序号', w: 520 }, { t: '词组', w: 1650 }, { t: '含义', w: 1450 }, { t: '掌握度', w: 850 }, { t: '下一步', w: 1200 }, { t: '例句', w: 3600 }],
          secB.map(function (x) {
            idx += 1;
            const need = needOf(x.p.key);
            const stage = Math.min(x.m, need) + '/' + need;
            const next = x.m >= 3 ? '已完成' : badgeOf(x.p, 3 - x.m).replace('形式 ', '形式 ').replace(' · ', ' ');
            return [String(idx), [x.p.phrase, { bold: true }], x.p.meaning, stage, next, x.p.fullSentence];
          })
        );
      }
    }

    const documentXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + body +
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1080" w:right="1000" w:bottom="1080" w:left="1000" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr>' +
      '</w:body></w:document>';

    const blob = zipStore([
      { name: '[Content_Types].xml', data: DOC_CT },
      { name: '_rels/.rels', data: DOC_RELS },
      { name: 'word/document.xml', data: documentXml },
      { name: 'word/_rels/document.xml.rels', data: DOC_DOC_RELS },
      { name: 'word/styles.xml', data: DOC_STYLES }
    ]);
    const nameMap = { done: '已掌握', undone: '未掌握', all: '全部' };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '词组掌握情况_' + nameMap[mode] + '_' + st.file + '.docx';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    toast('已导出 Word：' + nameMap[mode] + '（' + list.length + ' 个词组）');
  }

  // ============================================================
  // 9. 启动
  // ============================================================
  render();
})();
