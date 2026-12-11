// サイト全体の動き:目玉ヒーロー / 仮サムネイル生成 / ホバー表示 / タグ絞り込み / ギャラリー / お問い合わせ送信
{
const $ = s => document.querySelector(s);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---- 目玉ヒーロー(トップページのみ) ---- */
const cv = $('#eyes');
if (cv) {
  const cx = cv.getContext('2d');
  let eyes = [], W = 0, H = 0, px = -1, py = -1, vis = false, running = false;
  const layout = () => {
    const r = cv.getBoundingClientRect(); if (!r.width) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const s = W < 600 ? 64 : 92; eyes = []; let row = 0;
    for (let y = s * .6; y < H + s; y += s * .82, row++)
      for (let x = (row % 2 ? s / 2 : 0) + s * .3; x < W + s; x += s) {
        const k = .55 + ((x * 7 + y * 13) % 37) / 37 * .5;
        eyes.push({ x, y, r: s * .32 * k, b: 0, n: Math.random() * 400 });
      }
    if (px < 0) { px = W * .7; py = H * .3 }
    draw();
  };
  const draw = () => {
    cx.clearRect(0, 0, W, H);
    for (const e of eyes) {
      if (!reduce) { if (--e.n < 0) { e.b = 1; e.n = 200 + Math.random() * 500 } if (e.b > 0) e.b = Math.max(0, e.b - .08) }
      const o = Math.max(1 - Math.sin(e.b * Math.PI), .08);
      cx.save(); cx.translate(e.x, e.y);
      cx.fillStyle = 'rgba(17,17,17,.18)'; cx.beginPath(); cx.ellipse(3, 4, e.r, e.r * o, 0, 0, 7); cx.fill();
      cx.fillStyle = '#fff'; cx.strokeStyle = '#111'; cx.lineWidth = 2.5; cx.beginPath(); cx.ellipse(0, 0, e.r, e.r * o, 0, 0, 7); cx.fill(); cx.stroke();
      if (o > .25) {
        const a = Math.atan2(py - e.y, px - e.x), d = Math.min(Math.hypot(px - e.x, py - e.y) / 8, e.r * .42);
        cx.beginPath(); cx.ellipse(0, 0, e.r, e.r * o, 0, 0, 7); cx.clip();
        cx.fillStyle = '#111'; cx.beginPath(); cx.arc(Math.cos(a) * d, Math.sin(a) * d, e.r * .46, 0, 7); cx.fill();
        cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(Math.cos(a) * d - e.r * .14, Math.sin(a) * d - e.r * .16, e.r * .12, 0, 7); cx.fill();
      }
      cx.restore();
    }
  };
  const loop = () => { draw(); if (vis && !document.hidden) requestAnimationFrame(loop); else running = false };
  const kick = () => { if (reduce) { draw(); return } if (vis && !running) { running = true; requestAnimationFrame(loop) } };
  const eyeRO = new ResizeObserver(layout); eyeRO.observe(cv);
  const eyeIO = new IntersectionObserver(es => { vis = es[0].isIntersecting; kick() }); eyeIO.observe(cv);
  addEventListener('pointermove', e => { const r = cv.getBoundingClientRect(); px = e.clientX - r.left; py = e.clientY - r.top; if (reduce) draw() }, { passive: true });
  document.addEventListener('visibilitychange', kick);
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

/* ---- WORKS のタグ絞り込み(?tag=〇〇) ---- */
const list = $('#worklist');
if (list) {
  const apply = tag => {
    for (const li of list.children) if (li.dataset.tags !== undefined) li.hidden = !!tag && !li.dataset.tags.split('|').includes(tag);
    for (const b of document.querySelectorAll('[data-filter]')) b.setAttribute('aria-pressed', b.dataset.filter === tag);
  };
  const init = new URLSearchParams(location.search).get('tag') || '';
  apply(init);
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-filter]');
    const t = e.target.closest('#worklist a.tag');
    const tag = b ? b.dataset.filter : t ? (new URL(t.href).searchParams.get('tag') || '') : null;
    if (tag === null) return;
    e.preventDefault(); apply(tag);
    history.replaceState(null, '', tag ? '?tag=' + encodeURIComponent(tag) : location.pathname);
  });
}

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
}
