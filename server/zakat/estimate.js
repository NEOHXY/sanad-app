// T15: quick Zakat estimate on savings. A guide only: the state zakat body's
// own calculator and officers decide what is due.
//
// Rule used: savings held at or above the nisab for one full lunar year (haul)
// owe 2.5% of the balance. The nisab comes from the state body (or the person
// types the figure the body shows). Sanad never guesses it.
//
// Money is worked in sen (integers) so rounding stays exact.

const RATE_BASIS_POINTS = 250; // 2.5%

function toSen(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[,\s]/g, '').replace(/^RM/i, ''));
  if (!Number.isFinite(n) || n < 0) return NaN;
  return Math.round(n * 100);
}

function fromSen(sen) { return Math.round(sen) / 100; }

// input: { savings, nisab, heldFullYear }
// returns { status, ... }:
//   'invalid'    : an amount is not a number or is negative
//   'need_nisab' : no nisab given; open the body's page to find it
//   'below_nisab': nothing due
//   'no_haul'    : not held for a full year yet; nothing due now
//   'due'        : amount_rm is the estimate
function estimateSavings({ savings, nisab, heldFullYear = true } = {}) {
  const s = toSen(savings);
  const n = toSen(nisab);
  if (s === null || Number.isNaN(s) || Number.isNaN(n)) return { status: 'invalid' };
  if (n === null || n === 0) return { status: 'need_nisab', savings_rm: fromSen(s) };
  const base = { savings_rm: fromSen(s), nisab_rm: fromSen(n), rate_percent: RATE_BASIS_POINTS / 100 };
  if (s < n) return { ...base, status: 'below_nisab', amount_rm: 0 };
  if (!heldFullYear) return { ...base, status: 'no_haul', amount_rm: 0 };
  const amountSen = Math.round((s * RATE_BASIS_POINTS) / 10000);
  return { ...base, status: 'due', amount_rm: fromSen(amountSen) };
}

module.exports = { estimateSavings, RATE_BASIS_POINTS };
