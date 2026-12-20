// ===== ブログのコメント用 Cloudflare Worker =====
// このファイルの中身を Cloudflare の Worker にそのまま貼り付けて使います(設定手順は README.md)。
//
// 必要な設定(Worker の「設定 → 変数とシークレット」「バインディング」):
//   COMMENTS          … KV 名前空間のバインディング(コメントの保存先)
//   TURNSTILE_SECRET  … Turnstile のシークレットキー(シークレット)
//   DELETE_SECRET     … 削除リンク用の長いランダム文字列(シークレット)
//   NTFY_TOPIC        … 通知アプリ ntfy のトピック名(シークレット)
//   ALLOWED_ORIGIN    … https://askinoue.github.io
//
// 機能:
//   GET  /comments?post=/blog/...     コメント一覧
//   POST /comments                    投稿(名前・本文・Turnstileトークン)
//   GET/POST /delete?post=..&n=..&sig=..   通知から開く削除画面

const MAX_NAME = 30;
const MAX_BODY = 1000;
const MAX_COMMENTS = 1000;           // 1記事あたりの上限
const RATE_SECONDS = 30;             // 同じ人が連続投稿できる間隔
const DEFAULT_NAME = '名無しさん';
const POST_RE = /^\/blog\/[A-Za-z0-9\-_.%\/]{1,200}\/$/;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const origin = env.ALLOWED_ORIGIN || '*';
    const cors = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Vary': 'Origin',
    };
    const json = (data, status = 200) => new Response(JSON.stringify(data), {
      status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });

    try {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

      if (url.pathname === '/comments' && req.method === 'GET') {
        const post = url.searchParams.get('post') || '';
        if (!POST_RE.test(post)) return json({ error: 'bad post' }, 400);
        return json({ comments: publicList(await load(env, post)) });
      }

      if (url.pathname === '/comments' && req.method === 'POST') {
        if (env.ALLOWED_ORIGIN && req.headers.get('Origin') !== env.ALLOWED_ORIGIN) return json({ error: 'forbidden' }, 403);
        let data;
        try { data = await req.json(); } catch { return json({ error: '送信内容を読めませんでした' }, 400); }
        const post = String(data.post || '');
        const name = clean(data.name, MAX_NAME).replace(/\n/g, ' ') || DEFAULT_NAME;
        const body = clean(data.body, MAX_BODY);
        if (!POST_RE.test(post)) return json({ error: 'bad post' }, 400);
        if (!body) return json({ error: '本文を入力してください' }, 400);

        const ip = req.headers.get('CF-Connecting-IP') || '';
        if (!(await turnstileOK(env, data.token, ip))) return json({ error: '人間確認に失敗しました。もう一度お試しください' }, 400);

        const rateKey = 'rate:' + (await sha256(ip + (env.DELETE_SECRET || ''))).slice(0, 32);
        if (await env.COMMENTS.get(rateKey)) return json({ error: `連続投稿はできません。${RATE_SECONDS}秒ほど待ってください` }, 429);
        await env.COMMENTS.put(rateKey, '1', { expirationTtl: Math.max(60, RATE_SECONDS) });

        const list = await load(env, post);
        if (list.length >= MAX_COMMENTS) return json({ error: 'この記事はコメントの上限に達しました' }, 400);
        const n = list.length ? list[list.length - 1].n + 1 : 1;
        const item = { n, name, body, time: new Date().toISOString() };
        list.push(item);
        await env.COMMENTS.put('c:' + post, JSON.stringify(list));

        // 通知(失敗しても投稿自体は成功扱い)
        try { await notify(env, url, post, item); } catch (e) { console.log('notify failed', e); }
        return json({ comments: publicList(list) });
      }

      if (url.pathname === '/delete') {
        const p = req.method === 'POST' ? new URLSearchParams(await req.text()) : url.searchParams;
        const post = p.get('post') || '', n = Number(p.get('n')), sig = p.get('sig') || '';
        if (!POST_RE.test(post) || !Number.isInteger(n) || !(await verify(env, post, n, sig))) return html('リンクが正しくありません。', 400);
        const list = await load(env, post);
        const item = list.find(c => c.n === n);
        if (!item) return html('コメントが見つかりません。', 404);
        if (req.method === 'POST') {
          item.deleted = true; delete item.name; delete item.body;
          await env.COMMENTS.put('c:' + post, JSON.stringify(list));
          return html(`<p>${n} 番のコメントを削除しました。</p>`);
        }
        if (item.deleted) return html(`<p>${n} 番のコメントは削除済みです。</p>`);
        return html(`<p>次のコメントを削除しますか?</p>
<blockquote><b>${n}: ${esc(item.name)}</b><br>${esc(item.body).replace(/\n/g, '<br>')}</blockquote>
<form method="post"><input type="hidden" name="post" value="${esc(post)}"><input type="hidden" name="n" value="${n}"><input type="hidden" name="sig" value="${esc(sig)}">
<button type="submit">削除する</button></form>`);
      }

      return json({ error: 'not found' }, 404);
    } catch (e) {
      console.log(e);
      return json({ error: 'サーバーでエラーが起きました' }, 500);
    }
  },
};

async function load(env, post) {
  const raw = await env.COMMENTS.get('c:' + post);
  try { return raw ? JSON.parse(raw) : []; } catch { return []; }
}
const publicList = list => list.map(c => c.deleted ? { n: c.n, deleted: true, time: c.time } : { n: c.n, name: c.name, body: c.body, time: c.time });

function clean(v, max) {
  return String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '').replace(/\n{4,}/g, '\n\n\n').trim().slice(0, max);
}
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function turnstileOK(env, token, ip) {
  if (!env.TURNSTILE_SECRET || !token) return false;
  const form = new FormData();
  form.append('secret', env.TURNSTILE_SECRET); form.append('response', String(token)); if (ip) form.append('remoteip', ip);
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
  const d = await r.json();
  return !!d.success;
}

async function hmac(env, msg) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.DELETE_SECRET || ''), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(msg));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function verify(env, post, n, sig) {
  if (!env.DELETE_SECRET || !sig) return false;
  const want = await hmac(env, post + '#' + n);
  if (want.length !== sig.length) return false;
  let d = 0; for (let i = 0; i < want.length; i++) d |= want.charCodeAt(i) ^ sig.charCodeAt(i);
  return d === 0;
}
async function sha256(s) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}

async function notify(env, url, post, item) {
  if (!env.NTFY_TOPIC) return;
  const site = env.ALLOWED_ORIGIN || '';
  const del = `${url.origin}/delete?post=${encodeURIComponent(post)}&n=${item.n}&sig=${await hmac(env, post + '#' + item.n)}`;
  await fetch('https://ntfy.sh/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      topic: env.NTFY_TOPIC,
      title: `ブログにコメント: ${item.name}`,
      message: `${item.body.slice(0, 300)}\n\n${post}`,
      tags: ['speech_balloon'],
      click: site + post + '#c' + item.n,
      actions: [
        { action: 'view', label: '記事を開く', url: site + post + '#c' + item.n },
        { action: 'view', label: '削除する', url: del },
      ],
    }),
  });
}

function html(body, status = 200) {
  return new Response(`<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>コメント管理</title>
<style>body{font:16px/1.7 system-ui,sans-serif;max-width:560px;margin:40px auto;padding:0 16px}blockquote{border-left:3px solid #2fd5c6;margin:16px 0;padding:8px 14px;background:#f4fbfa}button{font:inherit;padding:12px 22px;border:0;border-radius:999px;background:#d93025;color:#fff;cursor:pointer}</style></head><body>${body}</body></html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}
