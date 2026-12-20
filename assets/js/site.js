// サイト全体の動き:目のカーソル / 仮サムネイル生成 / ホバー表示 / ギャラリー / お問い合わせ送信
{
const $ = s => document.querySelector(s);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---- 目のカーソル(マウス操作の端末だけ) ---- */
if (matchMedia('(hover:hover) and (pointer:fine)').matches) {
  document.documentElement.classList.add('eyecur');
  const el = document.createElement('div'); el.className = 'eyecursor off'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<svg viewBox="-20 -20 40 40"><g id="eyeLid"><ellipse rx="17" ry="17" fill="#fff" stroke="#111" stroke-width="2.5"/>' +
    '<clipPath id="eyeClip"><ellipse rx="16" ry="16"/></clipPath><g clip-path="url(#eyeClip)"><g id="eyePupil"><circle r="8.5" fill="#111"/><circle cx="-3" cy="-3.2" r="2.4" fill="#fff"/></g></g></g></svg>';
  document.body.append(el);
  const lid = el.querySelector('ellipse'), clip = el.querySelector('#eyeClip ellipse'), pupil = el.querySelector('#eyePupil');
  let x = -100, y = -100, vx = 0, vy = 0, lx = 0, ly = 0, open = 1, blinkT = 0, next = performance.now() + 2500, down = false, raf = 0;
  const tick = t => {
    raf = 0;
    // 動いた方向に黒目を寄せ、止まると中央へ戻る
    lx += (Math.max(-1, Math.min(1, vx / 14)) * 7 - lx) * .25; ly += (Math.max(-1, Math.min(1, vy / 14)) * 7 - ly) * .25;
    vx *= .8; vy *= .8;
    if (!reduce && t > next) { blinkT = t; next = t + 2500 + Math.random() * 4000 }
    const b = t - blinkT < 180 ? Math.sin((t - blinkT) / 180 * Math.PI) : 0;
    open = down ? .35 : 1 - b * .92;
    lid.setAttribute('ry', 17 * open); clip.setAttribute('ry', 16 * open);
    pupil.setAttribute('transform', `translate(${lx.toFixed(2)} ${ly.toFixed(2)})`);
    el.style.transform = `translate(${x}px,${y}px)`;
    if (Math.abs(lx) > .05 || Math.abs(ly) > .05 || b > 0 || !reduce) raf = requestAnimationFrame(tick);
  };
  const run = () => { if (!raf) raf = requestAnimationFrame(tick) };
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    vx += e.clientX - x; vy += e.clientY - y; x = e.clientX; y = e.clientY;
    const field = e.target.closest('input,textarea,select');
    el.classList.toggle('off', !!field);
    el.classList.toggle('big', !field && !!e.target.closest('a,button,[data-filter],[data-gal]'));
    run();
  }, { passive: true });
  addEventListener('pointerdown', () => { down = true; run() });
  addEventListener('pointerup', () => { down = false; run() });
  document.addEventListener('mouseleave', () => el.classList.add('off'));
  document.addEventListener('mouseenter', () => el.classList.remove('off'));
  document.addEventListener('visibilitychange', () => { if (document.hidden && raf) { cancelAnimationFrame(raf); raf = 0 } else run() });
}

/* ---- 画像がない作品の仮サムネイル ---- */
const gen = (seed, hueIn, n = 0) => {
  let h = n * 977; for (const c of seed || 'x') h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const r = () => { h = (h * 1103515245 + 12345) >>> 0; return h / 4294967296 };
  const hue = hueIn !== '' && Number.isFinite(+hueIn) ? (+hueIn + n * 40) % 360 : Math.floor(r() * 360);
  const bg = `hsl(${hue} 80% 56%)`; let s = ''; const k = Math.floor(r() * 3);
  if (k === 0) for (let i = 0; i < 5; i++) s += `<circle cx="${40 + r() * 320}" cy="${30 + r() * 240}" r="${20 + r() * 70}" fill="${i % 2 ? '#fff' : '#111'}"/>`;
  else if (k === 1) for (let i = 0; i < 9; i++) s += `<rect x="${i * 44 + r() * 10}" y="${r() * 150}" width="${20 + r() * 20}" height="${100 + r() * 150}" fill="${i % 3 ? '#111' : '#fff'}"/>`;
  else { for (let i = 6; i > 0; i--) s += `<ellipse cx="200" cy="150" rx="${i * 30}" ry="${i * 18}" fill="${i % 2 ? '#111' : '#fff'}"/>`; s += `<circle cx="${190 + r() * 20}" cy="150" r="14" fill="${bg}"/>` }
  return `<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="400" height="300" fill="${bg}"/>${s}</svg>`;
};
for (const el of document.querySelectorAll('[data-gen]')) el.innerHTML = gen(el.dataset.gen, el.dataset.hue, +el.dataset.n || 0);

/* ---- 一覧でカーソルを乗せるとサムネイル ---- */
const peek = $('#peek'); let peekKey = '';
if (peek && matchMedia('(hover:hover)').matches) addEventListener('pointermove', e => {
  const a = e.target.closest('[data-peek-img],[data-peek-gen]');
  if (!a) { peek.classList.remove('on'); peekKey = ''; return }
  const key = a.dataset.peekImg || a.dataset.peekGen;
  if (key !== peekKey) {
    peekKey = key; peek.textContent = '';
    if (a.dataset.peekImg) { const im = new Image(); im.src = a.dataset.peekImg; im.alt = ''; peek.append(im) }
    else peek.innerHTML = gen(a.dataset.peekGen, a.dataset.hue || '');
  }
  peek.style.left = Math.min(e.clientX + 24, innerWidth - 260) + 'px';
  peek.style.top = Math.min(e.clientY + 16, innerHeight - 200) + 'px';
  peek.classList.add('on');
}, { passive: true });

/* ---- 作品ページのギャラリー ---- */
const gal = $('#gal');
if (gal) {
  const go = d => gal.scrollBy({ left: d * gal.clientWidth * .9, behavior: reduce ? 'auto' : 'smooth' });
  document.addEventListener('click', e => { const b = e.target.closest('[data-gal]'); if (b) go(+b.dataset.gal) });
  gal.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); go(e.key === 'ArrowRight' ? 1 : -1) } });
}

/* ---- お問い合わせ(Formspree へ送信) ---- */
const cf = $('#cf');
if (cf) cf.addEventListener('submit', async e => {
  e.preventDefault();
  if (!cf.getAttribute('action')) return;
  const n = $('#c-name').value.trim(), m = $('#c-mail').value.trim(), t = $('#c-msg').value.trim(), err = $('#c-err');
  err.textContent = !n ? '氏名を入力してください' : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m) ? 'メールアドレスを確認してください' : !t ? '用件を入力してください' : '';
  if (err.textContent) return;
  const btn = cf.querySelector('[type=submit]'); btn.disabled = true; btn.textContent = '送信中…';
  try {
    const res = await fetch(cf.action, { method: 'POST', body: new FormData(cf), headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(res.status);
    cf.hidden = true; $('#cdone').hidden = false; $('#cdone').focus?.();
  } catch (x) {
    err.textContent = '送信できませんでした。時間をおいてもう一度お試しください。';
  } finally { btn.disabled = false; btn.textContent = '送信する' }
});

/* ---- ブログのコメント欄 ---- */
const cm = $('#comments');
if (cm) {
  const api = cm.dataset.api.replace(/\/$/, ''), post = cm.dataset.post;
  const list = $('#cmList'), form = $('#cmForm'), err = $('#cmErr'), count = $('#cmCount');
  const nameIn = $('#cm-name'), bodyIn = $('#cm-body');
  const W = ['日', '月', '火', '水', '木', '金', '土'];
  const fmt = iso => { const d = new Date(iso); if (isNaN(d)) return ''; const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())}(${W[d.getDay()]}) ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}` };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // 本文:エスケープしてから「>>数字」と https:// のURLだけリンクにする
  const rich = t => esc(t).replace(/&gt;&gt;(\d{1,4})/g, '<a href="#c$1">&gt;&gt;$1</a>')
    .replace(/(https:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener nofollow ugc">$1</a>');
  const render = cs => {
    const live = cs.filter(c => !c.deleted).length;
    count.textContent = live ? `(${live})` : '';
    list.innerHTML = cs.length ? cs.map(c => c.deleted
      ? `<li id="c${c.n}" class="gone"><div class="hd"><span class="no">${c.n}</span></div><p class="bd">このコメントは削除されました</p></li>`
      : `<li id="c${c.n}"><div class="hd"><span class="no">${c.n}</span><span class="nm">${esc(c.name)}</span><time datetime="${esc(c.time)}">${fmt(c.time)}</time></div><p class="bd">${rich(c.body)}</p></li>`).join('')
      : '<li class="empty">まだコメントはありません。最初の書き込みをどうぞ。</li>';
  };
  fetch(`${api}/comments?post=${encodeURIComponent(post)}`).then(r => r.json()).then(d => {
    render(d.comments || []);
    if (/^#c\d+$/.test(location.hash)) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }).catch(() => { list.innerHTML = '<li class="empty">コメントを読み込めませんでした。</li>' });

  try { nameIn.value = localStorage.getItem('cmName') || '' } catch (e) {}
  form.addEventListener('submit', async e => {
    e.preventDefault(); err.textContent = '';
    const body = bodyIn.value.trim();
    const token = form.querySelector('[name="cf-turnstile-response"]')?.value || '';
    if (!body) { err.textContent = '本文を入力してください'; return }
    if (!token) { err.textContent = '「人間であることを確認」のチェックが終わるまでお待ちください'; return }
    const btn = form.querySelector('[type=submit]'); btn.disabled = true; btn.textContent = '送信中…';
    try {
      const r = await fetch(`${api}/comments`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ post, name: nameIn.value.trim(), body, token }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || '送信できませんでした');
      render(d.comments || []); bodyIn.value = '';
      try { localStorage.setItem('cmName', nameIn.value.trim()) } catch (e) {}
      list.lastElementChild?.scrollIntoView({ block: 'center' });
    } catch (x) { err.textContent = x.message || '送信できませんでした' }
    finally { btn.disabled = false; btn.textContent = '書き込む'; try { window.turnstile?.reset() } catch (e) {} }
  });
}
}
