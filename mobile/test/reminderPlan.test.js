const test = require('node:test'), assert = require('node:assert');
const { planReminders } = require('../src/reminderPlan');
test('3 reminders per day, all in the future, unique ids', () => {
  const now = new Date(2026, 11, 13, 6, 0), r = planReminders(now, 7);
  assert.equal(r.length, 21);
  assert.ok(r.every(x => x.date > now));
  assert.equal(new Set(r.map(x => x.id)).size, 21);
});
test('late in the day skips elapsed slots, never more than 3 per day', () => {
  const now = new Date(2026, 11, 13, 20, 0), r = planReminders(now, 2);
  assert.equal(r.filter(x => x.date.getDate() === 13).length, 0);
  assert.equal(r.filter(x => x.date.getDate() === 14).length, 3);
});
