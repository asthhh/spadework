// Is the spade unlocked? This is worked out every time from the job and the signed answers. There is no "open" to store,
// so there is nothing to set, forge or forget. contract/permit.sql is the same rule for a database.
//
// need: ids of the owners who must answer. got: answers that readAnswer() accepted. shape: the job's fingerprint now.
export function decide({ job, shape, to }, need, got, today) {
  const rows = need.map(owner => {
    const answer = got.filter(a => a.owner === owner && a.job === job).reduce((last, a) => !last || a.n > last.n ? a : last, null);
    const why = !answer ? 'silent'
      : answer.answer === 'withdrawn' ? 'withdrawn'
      : answer.shape !== shape ? 'moved'
      : answer.answer !== 'clear' ? answer.answer
      : answer.until < today ? 'expired'
      : answer.until < to ? 'short'
      : '';
    return { owner, answer, why, open: !why };
  });
  const open = rows.length > 0 && rows.every(r => r.open);
  return { open, rows, until: open ? rows.map(r => r.answer.until).sort()[0] : null };
}
