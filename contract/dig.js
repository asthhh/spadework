// The contract between someone who wants to dig and an owner of buried lines. One file, no dependencies:
// the page, the owner's bridge, the owner's server and the tests all import it. contract/README.md says it in words.
export const ASK = 'dig-ask/1', ANSWER = 'dig-answer/1', OWNERS = 'dig-owners/1';
export const ANSWERS = ['clear', 'move', 'visit', 'withdrawn'];
export const TOOLS = ['hand', 'machine'];
export const LIMITS = { holes: 40, corners: 24, spares: 64, spare_m: 6, wide_m: 150, depth_cm: [5, 600], days: 31 };

// ---- text and bytes -------------------------------------------------------------------------------------------------
const utf8 = text => new TextEncoder().encode(text);
export const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64 = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
export const sha = async text => b64(await crypto.subtle.digest('SHA-256', utf8(text)));

// ---- the ground -----------------------------------------------------------------------------------------------------
// Longitude and latitude to metres around a point. Good to a millimetre over one garden.
export function around([lon0, lat0]) {
  const f = lat0 * Math.PI / 180;
  const kx = 111412.84 * Math.cos(f) - 93.5 * Math.cos(3 * f) + 0.118 * Math.cos(5 * f);
  const ky = 111132.954 - 559.822 * Math.cos(2 * f) + 1.175 * Math.cos(4 * f);
  return { flat: ([lon, lat]) => [(lon - lon0) * kx, (lat - lat0) * ky], back: ([x, y]) => [tidy(lon0 + x / kx), tidy(lat0 + y / ky)] };
}
const tidy = v => Math.round(v * 1e7) / 1e7 + 0;                                       // 1e-7 degrees is about a centimetre
export const holesOf = ask => ask.shape.coordinates.map(polygon => polygon[0].slice(0, -1)); // open rings, one per hole
export function middle(ask) {
  const all = holesOf(ask).flat();
  return [0, 1].map(i => (Math.min(...all.map(p => p[i])) + Math.max(...all.map(p => p[i]))) / 2);
}

// ---- the question ---------------------------------------------------------------------------------------------------
// A yes belongs to one exact hole: these corners, this depth, this tool. Move it by a palm and the fingerprint changes.
export function shapeText(ask) {
  const n = v => String(Math.round(v * 1e7) + 0);
  return `dig-shape/1\n${ask.depth_cm} ${ask.tool}\n${holesOf(ask).map(ring => ring.map(p => `${n(p[0])} ${n(p[1])}`).join(',')).join(';')}`;
}
export const fingerprint = ask => sha(shapeText(ask));
export const sparesText = ask => `dig-spares/1\n${(ask.spares || []).map(([x, y]) => `${Math.round(x * 100)} ${Math.round(y * 100)}`).join(',')}`;

const day = text => typeof text === 'string' && /^\d{4}-\d\d-\d\d$/.test(text) && !Number.isNaN(Date.parse(text)) ? Date.parse(text) / 864e5 : null;
const num = v => typeof v === 'number' && Number.isFinite(v);
// The reason a question cannot be answered, or '' when it is fine. Owners check every question with this first.
export function askProblem(ask) {
  if (!ask || typeof ask !== 'object' || ask.v !== ASK) return `Send a ${ASK} question.`;
  if (typeof ask.job !== 'string' || !/^J-[0-9A-Z]{4,16}$/.test(ask.job)) return 'The job needs an id such as J-7F3A2C.';
  const s = ask.shape;
  if (s?.type !== 'MultiPolygon' || !Array.isArray(s.coordinates) || !s.coordinates.length || s.coordinates.length > LIMITS.holes) return `Draw 1 to ${LIMITS.holes} holes as a GeoJSON MultiPolygon.`;
  for (const polygon of s.coordinates) {
    const ring = Array.isArray(polygon) && polygon.length === 1 ? polygon[0] : null;
    if (!Array.isArray(ring) || ring.length < 4 || ring.length > LIMITS.corners + 1) return 'Each hole is one ring of 3 to 24 corners.';
    if (!ring.every(p => Array.isArray(p) && p.length === 2 && num(p[0]) && num(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 85)) return 'Corners are [longitude, latitude].';
    if (ring[0][0] !== ring.at(-1)[0] || ring[0][1] !== ring.at(-1)[1]) return 'Each ring ends where it starts.';
  }
  const { flat } = around(middle(ask));
  if (holesOf(ask).flat().some(p => flat(p).some(v => Math.abs(v) > LIMITS.wide_m / 2))) return `The whole job must fit in ${LIMITS.wide_m} metres.`;
  if (!Number.isInteger(ask.depth_cm) || ask.depth_cm < LIMITS.depth_cm[0] || ask.depth_cm > LIMITS.depth_cm[1]) return 'Depth is a whole number of centimetres, 5 to 600.';
  if (!TOOLS.includes(ask.tool)) return 'The tool is hand or machine.';
  const from = day(ask.from), to = day(ask.to);
  if (from === null || to === null || to < from || to - from > LIMITS.days) return `Dates are YYYY-MM-DD, at most ${LIMITS.days} days apart.`;
  if (ask.spares !== undefined && !(Array.isArray(ask.spares) && ask.spares.length <= LIMITS.spares && ask.spares.every(m => Array.isArray(m) && m.length === 2 && m.every(v => num(v) && Math.abs(v) <= LIMITS.spare_m)))) return `Spares are up to ${LIMITS.spares} moves of at most ${LIMITS.spare_m} metres.`;
  return '';
}

// ---- the answer -----------------------------------------------------------------------------------------------------
// An answer travels as a signed token (JWS, ES256, the format of RFC 7515), so any library in any language can check it.
const EC = { name: 'ECDSA', namedCurve: 'P-256' }, ES = { name: 'ECDSA', hash: 'SHA-256' };
export const newKeys = async kid => {
  const pair = await crypto.subtle.generateKey(EC, true, ['sign', 'verify']);
  const { x, y, d } = await crypto.subtle.exportKey('jwk', pair.privateKey);
  return { public: { kid, kty: 'EC', crv: 'P-256', x, y }, private: { kid, kty: 'EC', crv: 'P-256', x, y, d } };
};
export async function sign(claims, key) {
  const body = [{ alg: 'ES256', typ: 'dig-answer+jwt', kid: key.kid }, claims].map(part => b64(utf8(JSON.stringify(part)))).join('.');
  const { kty, crv, x, y, d } = key;
  const secret = await crypto.subtle.importKey('jwk', { kty, crv, x, y, d }, EC, false, ['sign']);
  return `${body}.${b64(await crypto.subtle.sign(ES, secret, utf8(body)))}`;
}
const shaped = a => a && a.v === ANSWER && typeof a.owner === 'string' && typeof a.job === 'string' && typeof a.shape === 'string'
  && Number.isInteger(a.n) && a.n > 0 && ANSWERS.includes(a.answer) && day(a.until) !== null && !Number.isNaN(Date.parse(a.at));

// Reads a token against the town's list. Returns {answer} only when a listed key of that very owner signed it.
export async function readAnswer(token, list) {
  let head, answer, parts;
  try {
    parts = String(token).split('.');
    if (parts.length !== 3) throw 0;
    [head, answer] = parts.slice(0, 2).map(p => JSON.parse(new TextDecoder().decode(unb64(p))));
  } catch { return { why: 'unreadable' }; }
  const owner = list.owners.find(o => o.keys.some(k => k.kid === head.kid));
  if (head.alg !== 'ES256' || !owner) return { why: 'unlisted', kid: head.kid, claims: answer };
  if (!shaped(answer) || answer.owner !== owner.id) return { why: 'mismatch', owner: owner.id };
  try {
    const { kty, crv, x, y } = owner.keys.find(k => k.kid === head.kid);
    const key = await crypto.subtle.importKey('jwk', { kty, crv, x, y }, EC, false, ['verify']);
    if (await crypto.subtle.verify(ES, key, unb64(parts[2]), utf8(`${parts[0]}.${parts[1]}`))) return { answer, owner: owner.id, token };
  } catch { /* a broken signature is a wrong signature */ }
  return { why: 'forged', owner: owner.id };
}
