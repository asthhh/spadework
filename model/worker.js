// The small model this site lends to visitors who have no AI key. The chat sends OpenAI's format without any key, and
// gets the same format back from an open model on Cloudflare Workers AI. It costs the site nothing: the free daily
// allowance is the limit. When it is used up, the visitor reads one plain sentence and can go on with a key of their own.
// Prompts are not kept. To stop one visitor from using the whole day up, requests are counted under a hash of the
// address and the date, and yesterday's counts are deleted.
const say = (text, status) => new Response(text, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
const USED = "Today's free questions on this site are used up. To go on, add your own AI key in AI model settings. The page above needs no AI.";
const LIMIT = { chars: 120000, messages: 120, tools: 40, answer: 4000 };
// With eleven tools at hand a small model needs to think first. A helper with two or three has one plain step to take, and
// is three times as fast without. A request may set "think" itself.
const MANY = 4;
const thinking = (model, on) => model.includes('gpt-oss') ? { reasoning_effort: on ? 'medium' : 'low' } : { chat_template_kwargs: { enable_thinking: on } };
// OpenAI allows null or a list of parts as content. Some models here want text.
const plain = m => ({ ...m, content: typeof m.content === 'string' ? m.content : Array.isArray(m.content) ? m.content.map(p => p.text || '').join('') : '' });

export default {
  async fetch(request, env) {
    const from = request.headers.get('Origin') || '', known = env.SITES.split(' ').includes(from);
    const reply = known || request.method === 'GET' ? await answer(request, env) : say('This model is lent to visitors of a few sites only.', 403), out = new Response(reply.body, reply);
    out.headers.set('Access-Control-Allow-Origin', known ? from : env.SITES.split(' ')[0]); out.headers.set('Vary', 'Origin'); out.headers.set('Cache-Control', 'no-store');
    if (request.method === 'OPTIONS') { out.headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS'); out.headers.set('Access-Control-Allow-Headers', 'Content-Type'); out.headers.set('Access-Control-Max-Age', '86400'); }
    return out;
  },
};

async function answer(request, env) {
  const path = new URL(request.url).pathname;
  if (request.method === 'OPTIONS') return new Response(null, { status: 204 });
  const models = env.MODELS.split(' '); // the first one answers unless the request names another on the list
  if (request.method === 'GET' && path === '/v1/models') return Response.json({ object: 'list', data: models.map(id => ({ id, object: 'model', owned_by: 'cloudflare-workers-ai' })) });
  if (request.method !== 'POST' || path !== '/v1/chat/completions') return say('POST /v1/chat/completions', 404);
  const text = await request.text(); let body;
  try { body = JSON.parse(text); } catch { return say('Send JSON.', 400); }
  const { messages, tools } = body || {};
  if (!Array.isArray(messages) || !messages.length) return say('Send messages.', 400);
  if (text.length > LIMIT.chars || messages.length > LIMIT.messages || (tools?.length || 0) > LIMIT.tools) return say('This chat is too long for the lent model. Start a new chat, or add your own AI key in AI model settings.', 413);
  if (await tooMany(request, env)) return say(USED, 429);
  const first = models.includes(body.model) ? body.model : models[0]; let why = '';
  for (const model of [first, ...models.filter(m => m !== first)]) {   // models get retired: then the next one on the list answers
    const run = (think, stream) => env.AI.run(model, {
      ...thinking(model, think), messages: messages.map(plain), ...(tools?.length ? { tools, tool_choice: 'auto' } : {}), stream,
      max_tokens: Math.min(Number(body.max_tokens) || LIMIT.answer, LIMIT.answer), temperature: Math.min(Math.max(Number(body.temperature ?? .2), 0), 1),
    });
    try {
      const said = await run(body.think ?? (tools?.length || 0) > MANY, body.stream === true);
      return body.stream === true ? new Response(spoken(said, () => run(false, false)), { headers: { 'Content-Type': 'text/event-stream' } }) : Response.json(said);
    } catch (e) {
      why = String(e.message).slice(0, 160); console.log(model, why);
      if (/4006|allocation|neurons/i.test(why)) return say(USED, 429);
    }
  }
  return say(`The lent model did not answer. Try again, or add your own AI key in AI model settings. (${why})`, 502);
}

// Passes the answer on as it comes. A small model sometimes thinks and then stops without a word. Then it is asked once
// more, without thinking, and that answer closes the stream.
function spoken(stream, again) {
  const read = new TextDecoder(), write = new TextEncoder(), DONE = 'data: [DONE]'; let rest = '', heard = false;
  const pass = (text, out) => { heard ||= /"content": ?"[^"]|"tool_calls": ?\[ ?\{/.test(text); if (text) out.enqueue(write.encode(text.replace(DONE, ''))); };
  return stream.pipeThrough(new TransformStream({
    transform(part, out) { rest += read.decode(part, { stream: true }); const whole = rest.lastIndexOf('\n') + 1; pass(rest.slice(0, whole), out); rest = rest.slice(whole); },
    async flush(out) {
      pass(rest, out);
      if (!heard) {
        const said = await again().catch(e => { console.log('again', e.message); }), m = said?.choices?.[0]?.message;
        if (m) out.enqueue(write.encode(`\ndata: ${JSON.stringify({ ...said, choices: [{ index: 0, delta: { content: m.content || '', ...(m.tool_calls?.length ? { tool_calls: m.tool_calls.map((t, index) => ({ index, ...t })) } : {}) } }] })}\n\n`));
      }
      out.enqueue(write.encode(`\n${DONE}\n\n`));
    },
  }));
}

async function tooMany(request, env) {
  const day = new Date().toISOString().slice(0, 10), q = (sql, ...values) => env.DB.prepare(sql).bind(...values);
  const print = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${day} ${request.headers.get('CF-Connecting-IP')}`)), who = Array.from(new Uint8Array(print).slice(0, 12), b => b.toString(16).padStart(2, '0')).join('');
  const count = () => q('INSERT INTO used VALUES (?, ?, 1) ON CONFLICT (day, who) DO UPDATE SET n = n + 1 RETURNING n', day, who).first();
  let row = await count().catch(() => null);
  if (!row) { await env.DB.prepare('CREATE TABLE IF NOT EXISTS used (day TEXT NOT NULL, who TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, who))').run(); row = await count(); }
  if (row.n === 1) await q('DELETE FROM used WHERE day < ?', day).run();
  return row.n > Number(env.PER_DAY);
}
