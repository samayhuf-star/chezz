// First-launch flow, 10 screens: intro, city, skill, goal, game length, daily puzzle, game reminders (push
// consent, off by default), "what you get" with Chesz Pro, then ready. The paywall opens right
// after onboarding ends (screen 9 "See plans" or screen 10 "Start playing").
import React, { useEffect, useState } from 'react';
import { trackOnboardingStep, logEvent } from './analytics';
import { Modal, View, Text, Image, Pressable, ScrollView, SafeAreaView, Platform, Switch, TextInput } from 'react-native';
import { Piece } from './Board';
import { C, S } from './theme';
import { FREE_LEVELS, FREE_ONLINE_PER_DAY } from './config';

// Read by the autopilot panel. Keep in sync with SCREENS below.
export const ONBOARDING_SCREENS = 10;

const SKILL = [
  { k: 'new', t: 'Brand new to chess', level: 1 },
  { k: 'rules', t: 'I know how the pieces move', level: 4 },
  { k: 'casual', t: 'I play now and then', level: 7 },
  { k: 'club', t: 'I play a lot', level: FREE_LEVELS },
];
const GOALS = [
  { k: 'improve', t: 'Get better at chess' },
  { k: 'fun', t: 'Quick, fun games' },
  { k: 'rank', t: 'Top my city leaderboard' },
  { k: 'beat', t: 'Beat all 50 bots' },
];
const CLOCKS = [
  { k: '3', t: 'Fast: 3 minutes each' },
  { k: '7', t: 'Standard: 7 minutes each' },
  { k: '15', t: 'Relaxed: 15 minutes each' },
];
const YESNO = [{ k: 'yes', t: 'Yes, give me a daily puzzle' }, { k: 'no', t: 'No thanks, just games' }];
const PERKS = [
  [5, 'All 50 bot levels', 'Free covers levels 1 to ' + FREE_LEVELS + '. Pro opens Club, Advanced and Master.'],
  [2, 'Unlimited online games', 'Free players get ' + FREE_ONLINE_PER_DAY + ' live games a day.'],
  [4, 'Hints while you play', 'Ask Stockfish for the best move in casual games.'],
  [6, '4 extra board themes', 'Walnut, Slate, Rosewood and Midnight.'],
  [1, 'Unlimited puzzles', 'Free players get the daily puzzle plus 5 more a day.'],
];

const Art = ({ src }) => <Image source={src} style={{ width: '100%', height: 300, borderRadius: 24, marginBottom: 14 }} resizeMode="cover" />;
const Big = ({ p }) => <View style={{ alignItems: 'center', marginVertical: 24 }}><Piece p={p} size={110} /></View>;
function Choice({ items, value, onPick }) {
  return items.map(it => (
    <Pressable key={it.k} onPress={() => onPick(it.k)} accessibilityRole="radio" accessibilityState={{ selected: value === it.k }}
      style={[S.card, { borderWidth: 2, borderColor: value === it.k ? C.ac : 'transparent', marginBottom: 8 }]}>
      <Text style={{ color: C.tx, fontSize: 16, fontWeight: '700' }}>{it.t}</Text>
    </Pressable>));
}

/** onDone({ level, skill, goal, city, clock, puzzle, push, wantPro }) */
export default function Onboarding({ visible, onDone }) {
  const [at, setAt] = useState(0), [skill, setSkill] = useState('rules'), [goal, setGoal] = useState('improve'), [push, setPush] = useState(false);
  const [city, setCity] = useState(''), [clock, setClock] = useState('7'), [puzzle, setPuzzle] = useState('yes');
  useEffect(() => { if (visible) { if (at === 0) logEvent('onboarding_start'); trackOnboardingStep(at + 1); } }, [at, visible]);
  const finish = wantPro => { setAt(0); onDone({ level: SKILL.find(s => s.k === skill).level, skill, goal, city: city.trim(), clock, puzzle: puzzle === 'yes', push, wantPro }); };
  const SCREENS = [
    { title: '50 bots,\none real engine.', body: 'Every level runs on Stockfish, tuned from first-timer to grandmaster. Each bot has its own face and name.', art: <Art src={require('../assets/art/hero.jpg')} /> },
    { title: 'Play real people,\nlive.', body: 'Tap Play online and get matched with a player near your rating. 7 minutes each, and the winner takes the rating points.', art: <Art src={require('../assets/art/paywall.jpg')} /> },
    { title: 'Which city do\nyou play for?', body: 'Every ranked point you win is added to your city. A new City vs City season starts every month.',
      node: <TextInput value={city} onChangeText={setCity} placeholder="Your city, for example Mumbai" placeholderTextColor={C.mut} autoCapitalize="words" returnKeyType="done" maxLength={40}
        accessibilityLabel="Your city" style={[S.card, { color: C.tx, fontSize: 16, borderWidth: 2, borderColor: C.line }]} /> },
    { title: 'How well do you play?', body: 'We will pick a good first bot for you.', node: <Choice items={SKILL} value={skill} onPick={setSkill} /> },
    { title: 'What brings you here?', body: 'Pick the one that fits best.', node: <Choice items={GOALS} value={goal} onPick={setGoal} /> },
    { title: 'How long should\ngames be?', body: 'Games run on a real clock, so nobody waits on a slow opponent. Pick what suits you.', node: <Choice items={CLOCKS} value={clock} onPick={setClock} /> },
    { title: 'Want a puzzle\nevery day?', body: 'Solve the daily puzzle and keep your streak going. Every finished game counts toward your play streak too.', node: <Choice items={YESNO} value={puzzle} onPick={setPuzzle} /> },
    { title: 'Game reminders', body: 'Up to three helpful reminders a day (puzzle, bot challenge, streak), plus season results for your city. Off by default, and you can change it any time in Settings.',
      node: (
        <View style={[S.card, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}>
          <Text style={{ color: C.tx, fontSize: 16, fontWeight: '700', flex: 1 }}>Game reminders</Text>
          <Switch value={push} onValueChange={setPush} trackColor={{ true: C.ac }} accessibilityLabel="Game reminders" />
        </View>) },
    { pro: true },
    { title: 'You are ready', body: 'Your first bot is waiting. Good luck!', art: <Big p={6} />, last: true },
  ];
  const s = SCREENS[at];
  return (
    <Modal visible={visible} animationType="fade" onRequestClose={() => {}}>
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
        <View style={{ flexDirection: 'row', gap: 4, paddingHorizontal: 22, paddingTop: Platform.OS === 'android' ? 44 : 14 }} accessibilityLabel={'Step ' + (at + 1) + ' of ' + SCREENS.length}>
          {SCREENS.map((_, i) => <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= at ? C.ac : C.line }} />)}
        </View>
        {s.pro ? (
          <ScrollView contentContainerStyle={{ padding: 20 }}>
            <Text style={{ color: C.gold, fontWeight: '800', letterSpacing: 1 }}>CHESZ PRO</Text>
            <Text style={{ color: C.tx, fontWeight: '800', fontSize: 28, marginTop: 4, marginBottom: 14 }}>{"Here's what you get"}</Text>
            {PERKS.map(([p, t, d]) => (
              <View key={t} style={[S.card, { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 }]}><View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: C.card2, alignItems: 'center', justifyContent: 'center' }}><Piece p={p} size={32} /></View>
                <View style={{ marginLeft: 12, flex: 1 }}><Text style={{ color: C.tx, fontWeight: '800', fontSize: 15 }}>{t}</Text><Text style={[S.mut, { marginTop: 2 }]}>{d}</Text></View></View>))}
            <Pressable style={[S.big, { marginTop: 6 }]} onPress={() => finish(true)}><Text style={S.bigT}>See plans</Text></Pressable>
            <Pressable onPress={() => setAt(at + 1)} style={{ paddingVertical: 14 }}><Text style={[S.mut, { textAlign: 'center' }]}>Continue with the free version</Text></Pressable>
          </ScrollView>
        ) : (
          <View style={{ flex: 1, padding: 22 }}>
            <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
              {s.art}
              <Text style={{ color: C.tx, fontWeight: '800', fontSize: 30, lineHeight: 36 }}>{s.title}</Text>
              <Text style={{ color: C.mut, fontSize: 16, lineHeight: 24, marginTop: 10, marginBottom: 16 }}>{s.body}</Text>
              {s.node}
            </ScrollView>
            <Pressable style={S.big} onPress={() => (s.last ? finish(false) : setAt(at + 1))}><Text style={S.bigT}>{s.last ? 'Start playing' : 'Continue'}</Text></Pressable>
            {at > 0 && !s.last
              ? <Pressable onPress={() => setAt(at - 1)} style={{ paddingVertical: 14 }}><Text style={[S.mut, { textAlign: 'center' }]}>Back</Text></Pressable>
              : <View style={{ height: 48 }} />}
          </View>)}
      </SafeAreaView>
    </Modal>);
}
