// Cliente de la API local (CF_USER / CF_PASS por variable de entorno; nunca en el código).
import fs from 'fs';
const base = process.env.CF_URL || 'http://localhost:3000';
export async function sesion() {
  const cookies = {};
  const store = r => { for (const c of r.headers.getSetCookie?.() || []) { const [kv] = c.split(';'); const i = kv.indexOf('='); cookies[kv.slice(0, i)] = kv.slice(i + 1); } };
  const cookie = () => Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; ');
  let r = await fetch(base + '/api/auth/csrf'); store(r);
  const { csrfToken } = await r.json();
  r = await fetch(base + '/api/auth/callback/credentials', { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: cookie() }, body: new URLSearchParams({ csrfToken, username: process.env.CF_USER, password: process.env.CF_PASS, json: 'true' }) });
  store(r);
  return async (ruta, metodo = 'GET', body) => {
    const res = await fetch(base + ruta, { method: metodo, headers: { cookie: cookie(), ...(body instanceof FormData || !body ? {} : { 'content-type': 'application/json' }) }, body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined });
    const t = await res.text();
    let j; try { j = JSON.parse(t); } catch { j = { texto: t.slice(0, 200) }; }
    return { status: res.status, ...(Array.isArray(j) ? { filas: j } : j) };
  };
}
