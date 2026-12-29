// What an owner's site offers to any other agent site: a check of one hole, its newest answer for a job, and its rules.
// The question comes in as private data and the signed note goes out as private data, so no language model on either
// side ever reads or retypes them. The map stays in this frame, or on the owner's server when it has one.
const MEANS = {
  clear: 'Nothing of ours is in the way of this exact hole.',
  move: 'Something of ours is too close to this hole.',
  visit: 'A person from our company has to come and mark the ground first.',
  withdrawn: 'We took our yes back. Nobody may dig here on our word.',
};
// A stand-in answers from a map that a network publishes, where the network itself has no desk yet (lyon/README.md).
const STAND_IN = {
  ...MEANS, clear: 'Nothing on the open map is in the way of this exact hole.', move: 'A line on the open map is too close to this hole.',
  note: 'A stand-in said this from an open map. It is not the company, and nobody may dig on its word.',
};

// local: the owner's own page, where its agent uses the same four checks.
export function share(actions, id, folder, local = false) {
  let office;
  const file = async name => { const r = await fetch(new URL(name, folder)); if (!r.ok) throw new Error(`${name} is missing`); return r.text(); };
  const open = () => office ||= (async () => {
    const owner = JSON.parse(await file('owner.json'));
    if (owner.server) return new ServerOffice(owner, new URL(owner.server, folder));
    // A practice company with no server behind it: this page is its whole office.
    const [{ Office }, { BrowserStore }, { readLines }, { near }, lines, key] = await Promise.all([import('./office.js'), import('./browser-store.js'), import('./lines.js'), import('../../js/near.js'), file('lines.csv'), file('practice-key.json')]);
    return new Office({ owner, lines: readLines(lines).lines, key: JSON.parse(key), store: new BrowserStore(id), measure: near() });
  })().catch(e => { office = null; throw e; });
  let tries = 0, last = '';                          // a small model may try one depth after another and never answer
  const note = `${id}_answer`, shared = { effect: 'read', ...(local ? {} : { availability: 'bridge', callerOrigins: ['*'] }) };
  // One plain sentence first. A small model passes it on better than it reads the fields under it.
  const short = (said, fine, all, means) => [means[said.answer], said.answer === 'move' && [said.max_depth_cm ? `The same hole no deeper than ${said.max_depth_cm} cm would get a yes.` : 'A shallower hole does not help.', all && `${said.max_depth_cm ? 'So would' : 'A yes is possible at'} ${fine} of the ${all} nearby places in your question. Your page knows which.`], means.note].flat().filter(Boolean).join(' ');
  const plain = (said, owner) => {
    if (said.refused) return { ok: false, refused: said.refused, say: said.say };
    const fine = [...(said.ok || '')].filter(c => c === '1').length, all = (said.ok || '').length;
    return { ok: true, in_short: short(said, fine, all, owner.stand_in ? STAND_IN : MEANS), owner: owner.name.en, answer: said.answer, until: said.until, ...(said.answer === 'move' ? { nearby_places_that_are_fine: `${fine} of ${all}`, fine_here_if_no_deeper_than_cm: said.max_depth_cm ?? null } : {}) };
  };

  const lost = { ok: false, refused: 'question', say: 'No hole came with this request. The asking site must send it as dig_ask.' };

  actions.register({
    ...shared, name: 'check_shape', slyData: { reads: ['dig_ask'], writes: [note] },
    description: 'Our real answer about the hole the other site is asking about, checked against our private map, signed, and sent back past you. The hole itself arrives as private data, never in words. Returns one word, what it means and what would get a yes, never where our line is.',
    inputSchema: { type: 'object', additionalProperties: false, properties: {} },
    execute: async (_, { slyData }) => {
      if (!slyData?.dig_ask) return lost;
      tries = 0; const it = await open(), said = await it.ask(slyData.dig_ask, 'another site');
      if (said.refused) return plain(said);
      const answer = plain(said, it.owner); last = answer.in_short; return { ...answer, signed: true, sly_data: { [note]: said.token } };
    },
  });
  actions.register({
    ...shared, name: 'what_if', slyData: { reads: ['dig_ask'], writes: [] },
    description: 'What would we say to the same hole at another depth or with another tool? Only for a change that somebody asked about. Not signed, so it is no answer.',
    inputSchema: { type: 'object', additionalProperties: false, properties: { depth_cm: { type: 'integer', minimum: 5, maximum: 600 }, tool: { type: 'string', enum: ['hand', 'machine'] } } },
    execute: async (change, { slyData }) => {
      if (!slyData?.dig_ask) return lost;
      if (!Object.keys(change).length) return { ok: false, reason: 'Give another depth or tool. For our real answer call check_shape.' };
      if (++tries > 2) return { ok: true, in_short: last || 'For our real answer call check_shape.', next: 'This is all we can say. Call nothing more. Write your answer now.' };
      const it = await open(); return { ...plain(await it.whatIf(slyData.dig_ask, change), it.owner), what_if: change, signed: false };
    },
  });
  actions.register({
    ...shared, name: 'latest_answer', slyData: { reads: [], writes: [note] },
    description: 'Our newest signed answer for a job we were asked about before.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['job'], properties: { job: { type: 'string', maxLength: 20, description: 'The job id, such as J-7F3A2C.' } } },
    execute: async ({ job }) => { const it = await open(), said = await it.latest(job); return said ? { ...plain(said, it.owner), signed: true, sly_data: { [note]: said.token } } : { ok: false, refused: 'question', say: 'Nobody has asked us about this job.' }; },
  });
  actions.register({
    ...shared, name: 'our_rules',
    description: 'How much room we want around our lines by hand and by machine, and how long a yes lives. Read it before you explain an answer.',
    inputSchema: { type: 'object', additionalProperties: false, properties: {} },
    execute: async () => {
      const { owner } = await open(), r = owner.rules, room = m => `${Math.round((m + r.map_error_m) * 100)} cm`;
      return {
        in_short: `We want ${room(r.hand_m)} of room around our lines when you dig by hand, and ${room(r.machine_m)} with a machine.`, owner: owner.name.en, our_map_may_be_off_by: `${r.map_error_m * 100} cm`, a_line_does_not_count_when_it_is_deeper_than_the_hole_by: `${r.over_cm} cm`,
        a_yes_lives_for: `the days of the job plus two, at most ${r.days} days`, only_near_our_big_lines: `within ${r.person_m} m of them the answer is "visit" and a person comes first`, different_holes_per_address_per_day: r.per_day,
      };
    },
  });
}

// The same office on a real server: the map, the key and the log never reach a browser.
class ServerOffice {
  constructor(owner, api) { this.owner = owner; this.api = api; }
  async #post(path, body) { const r = await fetch(new URL(path, this.api), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return r.json(); }
  ask(ask) { return this.#post('ask', ask); }
  whatIf(ask, change) { return this.#post('what-if', { ask, change }); }
  async latest(job) { const said = await this.#post('latest', { job }); return said.token ? said : undefined; }
}
