// One owner, one password. The session cookie is an expiry date signed with a key made from that password.
const enc = new TextEncoder(), DAYS = 60;
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
async function sign(text, secret) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}
const same = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1)); return d === 0; };

export async function isOwner(req, secret) {
  const [until, mac] = (/(?:^|; )owner=([^;]+)/.exec(req.headers.get('cookie') ?? '')?.[1] ?? '').split('.');
  return !!secret && !!mac && +until > Date.now() && same(mac, await sign('owner' + until, secret));
}
export const matches = async (given, secret) => !!secret && same(await sign(given, 'compare'), await sign(secret, 'compare'));
export async function cookie(secret, secure) {
  const until = Date.now() + DAYS * 864e5;
  return `owner=${until}.${await sign('owner' + until, secret)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${DAYS * 86400}${secure ? '; Secure' : ''}`;
}
export const expired = 'owner=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0';
