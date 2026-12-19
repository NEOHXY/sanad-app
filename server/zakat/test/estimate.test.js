const test = require('node:test');
const assert = require('node:assert');
const { estimateSavings } = require('../estimate');

test('2.5% of savings at or above the nisab after a full year', () => {
  const r = estimateSavings({ savings: 40000, nisab: 20000 });
  assert.equal(r.status, 'due');
  assert.equal(r.amount_rm, 1000);
  assert.equal(r.rate_percent, 2.5);
});

test('exactly at the nisab is due', () => {
  assert.equal(estimateSavings({ savings: 20000, nisab: 20000 }).amount_rm, 500);
});

test('below the nisab: nothing due', () => {
  const r = estimateSavings({ savings: 19999.99, nisab: 20000 });
  assert.equal(r.status, 'below_nisab');
  assert.equal(r.amount_rm, 0);
});

test('not held a full year: nothing due now', () => {
  const r = estimateSavings({ savings: 50000, nisab: 20000, heldFullYear: false });
  assert.equal(r.status, 'no_haul');
  assert.equal(r.amount_rm, 0);
});

test('no nisab: never guesses one', () => {
  assert.equal(estimateSavings({ savings: 50000 }).status, 'need_nisab');
  assert.equal(estimateSavings({ savings: 50000, nisab: '' }).status, 'need_nisab');
  assert.equal(estimateSavings({ savings: 50000, nisab: 0 }).status, 'need_nisab');
});

test('sen-exact rounding and RM text input', () => {
  assert.equal(estimateSavings({ savings: 'RM 21,234.57', nisab: '20,000' }).amount_rm, 530.86);
});

test('bad input is rejected', () => {
  assert.equal(estimateSavings({ savings: 'abc', nisab: 20000 }).status, 'invalid');
  assert.equal(estimateSavings({ savings: -5, nisab: 20000 }).status, 'invalid');
  assert.equal(estimateSavings({ savings: 100, nisab: 'x' }).status, 'invalid');
  assert.equal(estimateSavings({}).status, 'invalid');
});
