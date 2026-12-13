// Pure planner for the local reminders: 3 a day (morning puzzle, afternoon bot challenge, evening streak).
const SLOTS = [
  { kind: 'puzzle', hour: 9, min: 0, items: [['Your daily puzzle is ready', 'Find the best move and keep your streak alive.'], ['New puzzle, fresh mate', 'Can you spot it in under a minute?'], ['Warm up your tactics', 'Today\'s puzzle is waiting for you.']] },
  { kind: 'bot', hour: 14, min: 0, items: [['Ready for the next bot?', 'A quick game against Stockfish sharpens your play.'], ['Beat your best level', 'One more bot, one more rating point.'], ['Time for a quick game', '7 minutes is all it takes.']] },
  { kind: 'streak', hour: 19, min: 30, items: [['Keep your streak going', 'Play one game today so your streak does not reset.'], ['Climb your city leaderboard', 'Every ranked win adds points for your city.'], ['Evening chess?', 'Finish the day with a game.']] },
];
/** @returns {{id,kind,title,body,date}[]} reminders in the future for the next `days` days. */
function planReminders(now, days) {
  const out = [];
  for (let d = 0; d < days; d++) for (const s of SLOTS) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, s.hour, s.min, 0, 0);
    if (date.getTime() <= now.getTime()) continue;
    const [title, body] = s.items[(date.getDay() + d) % s.items.length];
    out.push({ id: 'chezz-' + s.kind + '-' + date.getFullYear() + (date.getMonth() + 1) + date.getDate(), kind: s.kind, title, body, date });
  }
  return out;
}
module.exports = { planReminders, SLOTS };
