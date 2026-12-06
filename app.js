(() => {
  'use strict';
  const KEY = 'cs-commute-v1';
  // 간격 반복: 맞힐 때마다 상자가 올라가고, 상자별로 다음 복습까지의 일수가 늘어난다.
  const IV = [0, 1, 3, 7, 14, 30];
  const MASTER = 3; // 이 상자 이상이면 "익힘"으로 본다
  const app = document.getElementById('app');
  const tabs = document.getElementById('tabs');
  const CS = window.CS;

  const blank = () => ({ p: {}, days: {}, size: 10, subj: [] });
  let S = load();
  let view = 'home';
  let ses = null;

  function load() {
    try { return Object.assign(blank(), JSON.parse(localStorage.getItem(KEY) || '{}')); }
    catch (e) { return blank(); }
  }
  const save = () => localStorage.setItem(KEY, JSON.stringify(S));
  const today = () => { const d = new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 6e4) / 864e5); };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // ``` 로 감싼 부분은 여러 줄 코드 블록, ` 로 감싼 부분은 한 줄 코드로 표시한다.
  const fmt = s => esc(s).split('```').map((p, i) => i % 2
    ? `<pre>${p.replace(/^\n|\n$/g, '')}</pre>`
    : p.replace(/^\n|\n$/g, '').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\n/g, '<br>')).join('');
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const subjName = id => (CS.subjects.find(s => s.id === id) || {}).name || id;
  const pool = () => CS.items.filter(x => !S.subj.length || S.subj.includes(x.s));
  const dueOf = list => { const t = today(); return list.filter(x => S.p[x.id] && S.p[x.id].d <= t); };
  const freshOf = list => list.filter(x => !S.p[x.id]);
  const wrongList = () => CS.items.filter(x => { const p = S.p[x.id]; return p && p.w > 0 && p.b < MASTER; })
    .sort((a, b) => S.p[b.id].w - S.p[a.id].w);
  function streak() { let t = today(), n = 0; if (!S.days[t]) t--; while (S.days[t]) { n++; t--; } return n; }

  // 복습할 문제를 먼저 넣되, 새 문제가 남아 있으면 세트의 30%는 새 문제로 채운다.
  function build() {
    const list = pool(), n = S.size;
    const f = shuffle(freshOf(list));
    const d = shuffle(dueOf(list)).sort((a, b) => S.p[a.id].d - S.p[b.id].d);
    const keep = Math.min(f.length, Math.ceil(n * 0.3));
    let pick = d.slice(0, n - keep);
    pick = pick.concat(f.slice(0, n - pick.length));
    if (pick.length < n) pick = pick.concat(d.slice(n - keep, n - keep + n - pick.length));
    if (!pick.length) pick = shuffle(list).slice(0, n); // 오늘 할 게 없으면 추가 연습
    return shuffle(pick);
  }
  function start(items) {
    if (!items.length) return;
    ses = { q: items.map(it => ({ it })), i: 0, right: 0, n: 0 };
    view = 'quiz'; render();
  }
  function grade(cur, res) { // res: 1 맞음, 0 틀림, 0.5 애매
    if (cur.retry) return;
    const t = today(), id = cur.it.id;
    const p = S.p[id] || (S.p[id] = { b: 0, r: 0, w: 0, d: t });
    if (res === 1) { p.b = Math.min(p.b + 1, IV.length - 1); p.r++; p.d = t + IV[p.b]; ses.right++; }
    else if (res === 0) { p.b = 0; p.w++; p.d = t + 1; ses.q.push({ it: cur.it, retry: true }); }
    else { p.d = t + 1; }
    ses.n++;
    S.days[t] = (S.days[t] || 0) + 1;
    save();
  }

  // ---------- 화면 ----------
  function homeView() {
    const list = pool(), d = dueOf(list).length, f = freshOf(list).length;
    const seen = list.length - f, pct = list.length ? Math.round(seen / list.length * 100) : 0;
    const st = streak(), td = S.days[today()] || 0;
    const idle = d + f === 0;
    const n = Math.min(S.size, idle ? list.length : d + f);
    return `
      <h1>출퇴근 CS</h1>
      <p class="sub">${st ? `${st}일 연속 학습 중` : '오늘 첫 세트를 시작해 보세요'} · 오늘 ${td}문제</p>
      <section class="card">
        <div class="nums">
          <div><b>${d}</b><span>복습할 문제</span></div>
          <div><b>${f}</b><span>새 문제</span></div>
          <div><b>${pct}%</b><span>진도</span></div>
        </div>
        <button class="primary" data-act="start">${idle ? `추가 연습 ${n}문제` : `${n}문제 시작`}</button>
        ${idle ? '<p class="note">오늘 복습은 끝났어요. 더 풀어도 기록은 반영됩니다.</p>' : ''}
      </section>
      <h2>과목</h2>
      <div class="chips">
        <button class="chip ${S.subj.length ? '' : 'on'}" data-act="subj" data-s="">전체<small>${CS.items.length}</small></button>
        ${CS.subjects.map(s => `<button class="chip ${S.subj.includes(s.id) ? 'on' : ''}" data-act="subj" data-s="${s.id}">${esc(s.name)}<small>${CS.items.filter(x => x.s === s.id).length}</small></button>`).join('')}
      </div>
      <h2>한 세트 문제 수</h2>
      <div class="chips">
        ${[5, 10, 20].map(k => `<button class="chip ${S.size === k ? 'on' : ''}" data-act="size" data-n="${k}">${k}문제</button>`).join('')}
      </div>`;
  }

  function quizView() {
    const cur = ses.q[ses.i], it = cur.it, mcq = !!it.o;
    let body, foot = '';
    if (mcq) {
      if (!cur.opts) cur.opts = shuffle(it.o.map((text, k) => ({ text, ok: k === 0 })));
      const ans = cur.pick != null, ok = ans && cur.opts[cur.pick].ok;
      body = `<div class="opts">${cur.opts.map((o, k) =>
        `<button class="opt ${ans ? (o.ok ? 'ok' : k === cur.pick ? 'no' : 'dim') : ''}" data-act="pick" data-k="${k}" ${ans ? 'disabled' : ''}>${fmt(o.text)}</button>`).join('')}</div>`
        + (ans ? `<div class="exp"><b class="${ok ? 'ok' : 'no'}">${ok ? '정답입니다' : '오답입니다'}</b>${fmt(it.e)}</div>` : '');
      if (ans) foot = '<button class="primary" data-act="next">다음</button>';
    } else {
      body = cur.shown ? `<div class="exp">${fmt(it.a)}</div>` : '<p class="hint">머릿속으로 답을 말해본 뒤 확인하세요.</p>';
      foot = cur.shown
        ? `<div class="row3"><button class="g no" data-act="card" data-r="0">몰랐어요</button><button class="g mid" data-act="card" data-r="0.5">애매해요</button><button class="g ok" data-act="card" data-r="1">알았어요</button></div>`
        : '<button class="primary" data-act="show">답 보기</button>';
    }
    return `
      <div class="top">
        <button class="x" data-act="quit" aria-label="그만하기">✕</button>
        <div class="bar"><i style="width:${ses.i / ses.q.length * 100}%"></i></div>
        <span class="cnt">${ses.i + 1}/${ses.q.length}</span>
      </div>
      <span class="tag">${esc(subjName(it.s))}</span><span class="tag">${esc(it.c)}</span>${cur.retry ? '<span class="tag re">다시 풀기</span>' : ''}
      <div class="q">${fmt(it.q)}</div>
      ${body}
      ${foot ? `<div class="foot"><div>${foot}</div></div>` : ''}`;
  }

  function resultView() {
    const r = ses.n ? ses.right / ses.n : 0;
    const msg = r === 1 ? '완벽해요. 다음 복습 때 또 만나요.' : r >= 0.7 ? '좋아요. 틀린 문제는 내일 다시 나옵니다.' : '틀린 문제는 오답노트에 모아뒀어요. 내일 다시 나옵니다.';
    return `
      <div class="result">
        <div class="big">${ses.right}<small> / ${ses.n}</small></div>
        <p>${msg}</p>
      </div>
      <button class="primary" data-act="start">한 세트 더</button>
      <button class="ghost" data-act="tab" data-v="home">홈으로</button>`;
  }

  function notesView() {
    const list = wrongList();
    if (!list.length) return '<h1>오답노트</h1><p class="empty">틀린 문제가 여기에 모입니다.<br>아직은 비어 있어요.</p>';
    return `
      <h1>오답노트</h1>
      <p class="sub">아직 익히지 못한 ${list.length}문제 · 3번 연속 맞히면 빠집니다</p>
      <button class="primary" data-act="wrong">오답 ${Math.min(list.length, 20)}문제 다시 풀기</button>
      <h2>눌러서 답 확인</h2>
      ${list.map(x => `<details><summary><span class="meta">${esc(subjName(x.s))} · ${esc(x.c)} · ${S.p[x.id].w}번 틀림</span>${fmt(x.q)}</summary>
        <div class="in">${x.o ? `<b>${fmt(x.o[0])}</b><br>${fmt(x.e)}` : fmt(x.a)}</div></details>`).join('')}`;
  }

  function statsView() {
    const row = (name, list) => {
      const ps = list.map(x => S.p[x.id]).filter(Boolean);
      const mast = ps.filter(p => p.b >= MASTER).length;
      const r = ps.reduce((a, p) => a + p.r, 0), w = ps.reduce((a, p) => a + p.w, 0);
      return `<div class="srow"><div class="hd"><b>${esc(name)}</b><span>${ps.length}/${list.length}${r + w ? ` · 정답률 ${Math.round(r / (r + w) * 100)}%` : ''}</span></div>
        <div class="pbar"><i class="seen" style="width:${ps.length / list.length * 100}%"></i><i class="mast" style="width:${mast / list.length * 100}%"></i></div></div>`;
    };
    const total = Object.values(S.days).reduce((a, b) => a + b, 0);
    return `
      <h1>통계</h1>
      <p class="sub">${streak()}일 연속 · 누적 ${total}문제 · 학습한 날 ${Object.keys(S.days).length}일</p>
      <section class="card">
        ${row('전체', CS.items)}
        ${CS.subjects.map(s => row(s.name, CS.items.filter(x => x.s === s.id))).join('')}
        <p class="legend">연한 색: 한 번 이상 푼 문제 · 진한 색: 익힌 문제(3번 연속 정답)</p>
      </section>
      <h2>기록 백업</h2>
      <section class="card">
        기록은 이 기기에만 저장됩니다. 폰을 바꿀 때는 내보낸 글자를 새 폰에서 붙여넣고 가져오기를 누르세요.
        <textarea id="bk" placeholder="백업 글자가 여기에 표시됩니다"></textarea>
        <div class="row2"><button class="ghost" data-act="export">내보내기</button><button class="ghost" data-act="import">가져오기</button></div>
        <button class="ghost danger" data-act="reset">기록 초기화</button>
      </section>`;
  }

  function render() {
    const quiz = view === 'quiz' || view === 'result';
    app.innerHTML = ({ home: homeView, quiz: quizView, result: resultView, notes: notesView, stats: statsView })[view]();
    tabs.classList.toggle('hide', quiz);
    tabs.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === view));
  }

  // ---------- 동작 ----------
  const next = () => { ses.i++; if (ses.i >= ses.q.length) view = 'result'; render(); window.scrollTo(0, 0); };
  const A = {
    tab: d => { view = d.v; render(); window.scrollTo(0, 0); },
    start: () => start(build()),
    wrong: () => start(shuffle(wrongList()).slice(0, 20)),
    quit: () => { view = 'home'; render(); },
    subj: d => {
      if (!d.s) S.subj = [];
      else S.subj = S.subj.includes(d.s) ? S.subj.filter(x => x !== d.s) : S.subj.concat(d.s);
      if (S.subj.length === CS.subjects.length) S.subj = [];
      save(); render();
    },
    size: d => { S.size = +d.n; save(); render(); },
    pick: d => { const cur = ses.q[ses.i]; if (cur.pick != null) return; cur.pick = +d.k; grade(cur, cur.opts[cur.pick].ok ? 1 : 0); render(); },
    show: () => { ses.q[ses.i].shown = true; render(); },
    card: d => { grade(ses.q[ses.i], +d.r); next(); },
    next,
    export: () => {
      const el = document.getElementById('bk'); el.value = JSON.stringify(S); el.select();
      if (navigator.clipboard) navigator.clipboard.writeText(el.value).then(() => alert('복사했습니다. 메모장 등에 붙여넣어 보관하세요.'), () => {});
    },
    import: () => {
      try {
        const o = JSON.parse(document.getElementById('bk').value);
        if (!o || typeof o.p !== 'object') throw 0;
        S = Object.assign(blank(), o); save(); render(); alert('가져왔습니다.');
      } catch (e) { alert('백업 글자가 올바르지 않습니다.'); }
    },
    reset: () => { if (confirm('모든 학습 기록을 지울까요? 되돌릴 수 없습니다.')) { S = blank(); save(); render(); } }
  };
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (b && A[b.dataset.act]) A[b.dataset.act](b.dataset);
  });

  render();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
