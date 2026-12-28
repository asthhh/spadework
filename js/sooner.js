// The small model this site lends is free, and now and then one request sits in a queue for half a minute while the next
// one is answered in a second. So when nothing has come for a while, the same question goes out once more. The first line
// that speaks is heard, and the others are hung up.
const SPEAKS = /"content": ?"[^"]|"tool_calls": ?\[ ?\{/;       // a word or a tool call, not a model that is still thinking

// ask(signal) sends the request and gives its Response. waits: after how many milliseconds of silence to ask again.
// Gives one Response that streams like the first one that spoke. A refusal is an answer too, and is passed on at once.
export function sooner(ask, { signal, waits = [6000, 9000] } = {}) {
  return new Promise((resolve, reject) => {
    const lines = [], left = [...waits]; let over = false, timer;
    const end = (keep, act) => { if (over) return; over = true; clearTimeout(timer); lines.forEach(l => l !== keep && l.stop.abort()); act(); };
    const dial = async () => {
      const line = { stop: new AbortController() }, held = []; let text = ''; lines.push(line);
      if (lines.length > 1) sooner.again++;
      if (left.length) timer = setTimeout(dial, left.shift());
      try {
        const reply = await ask(line.stop.signal);
        if (!reply.ok || !reply.body) return end(line, () => resolve(reply));
        const reader = reply.body.getReader(), read = new TextDecoder();
        for (;;) {
          const { value, done } = await reader.read();
          if (value) { held.push(value); text += read.decode(value, { stream: true }); }
          if (!done && !SPEAKS.test(text)) continue;
          return end(line, () => resolve(new Response(new ReadableStream({
            start(out) { held.forEach(part => out.enqueue(part)); if (done) out.close(); },
            async pull(out) { const next = await reader.read(); if (next.done) out.close(); else out.enqueue(next.value); },
            cancel(why) { return reader.cancel(why); },
          }), { status: reply.status, headers: reply.headers })));
        }
      } catch (e) { line.dead = true; if (!over && lines.every(l => l.dead)) end(null, () => reject(e)); }
    };
    if (signal?.aborted) return reject(signal.reason);
    signal?.addEventListener('abort', () => end(null, () => reject(signal.reason)), { once: true });
    dial();
  });
}
sooner.again = 0;
