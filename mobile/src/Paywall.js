import React, { useEffect, useState } from 'react';
import { Image, Modal, View, Text, Pressable, ScrollView, ActivityIndicator, Linking, Platform } from 'react-native';
import { C, S } from './theme';
import { PRIVACY_URL, TERMS_URL, PRODUCTS, TRIAL_DAYS } from './config';
import { storeReady } from './purchases';
import { trackPaywallView, trackPaywallDismissed } from './analytics';

const PERKS = ['All 50 bot levels (Club, Advanced and Master tiers)', 'Unlimited hints', 'Unlimited live online games', 'Ranked games against those bots, up to 500 points for a win', 'No ads'];

export default function Paywall({ visible, onClose, billing, reason, placement = 'unknown' }) {
  const { plans, loading, buy, restore } = billing;
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState(''), [sel, setSel] = useState(PRODUCTS.yearly);
  useEffect(() => { if (visible) { setMsg(''); trackPaywallView(placement); } }, [visible]);
  const close = ok => { if (!ok) trackPaywallDismissed(placement); onClose(!!ok); };
  const run = async fn => { setBusy(true); setMsg(''); const r = await fn(); setBusy(false); if (r.ok) close(true); else if (r.error) setMsg(r.error); };
  const store = Platform.OS === 'ios' ? 'Apple ID' : 'Google Play';
  const plan = plans.find(p => p.id === sel) || plans[0];
  const per = p => (p.once ? 'one-time' : '/' + p.period);
  const cta = !plan ? 'Continue' : plan.once ? 'Buy lifetime · ' + plan.price : plan.trial ? 'Start ' + TRIAL_DAYS + '-day free trial' : 'Subscribe · ' + plan.price + per(plan);
  const fine = !plan ? '' : plan.once ? 'Chesz Pro Lifetime is a one-time payment of ' + plan.price + ', no renewal.'
    : (plan.trial ? 'Free for ' + TRIAL_DAYS + ' days, then ' : '') + plan.price + ' per ' + plan.period + '. Auto-renews until cancelled.';
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={() => close(false)}>
      <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: Platform.OS === 'ios' ? 54 : 30 }}>
        {/* close control is rendered in the very first frame, outside the scroll view and the plan loading state */}
        <Pressable onPress={() => close(false)} hitSlop={12} style={{ position: 'absolute', top: Platform.OS === 'ios' ? 50 : 26, right: 12, zIndex: 10, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="button" accessibilityLabel="Close"><Text style={{ color: C.mut, fontSize: 26 }}>✕</Text></Pressable>
        <ScrollView contentContainerStyle={{ padding: 18, paddingTop: 30, paddingBottom: 40 }}>
          <Image source={require('../assets/art/pro-sparkle.gif')} style={{ width: 130, height: 130, borderRadius: 24, alignSelf: 'center', marginBottom: 6 }} accessibilityLabel="Chesz Pro crown" />
          <Text style={[S.h2, { textAlign: 'center', fontSize: 28 }]}>Chesz Pro</Text>
          <Text style={[S.mut, { textAlign: 'center', marginTop: 6, marginBottom: 14 }]}>{reason || 'Take on all 50 bots, from Beginner to Grandmaster Zero.'}</Text>
          <View style={S.card}>{PERKS.map(p => <Text key={p} style={{ color: C.tx, fontSize: 15, marginVertical: 4 }}>✓  {p}</Text>)}</View>
          {loading && !plans.length ? <ActivityIndicator color={C.ac} style={{ margin: 20 }} /> : plans.map(p => (
            <Pressable key={p.id} disabled={busy} onPress={() => setSel(p.id)} accessibilityRole="radio" accessibilityState={{ selected: sel === p.id }}
              style={[S.card, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 2, borderColor: sel === p.id ? C.ac : 'transparent', marginBottom: 8 }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.tx, fontWeight: '800', fontSize: 16 }}>{p.title}</Text>
                <Text style={[S.mut, { fontSize: 12, marginTop: 2 }]}>{p.once ? 'Pay once, yours forever' : p.trial ? TRIAL_DAYS + ' days free, then billed yearly' : 'Billed every ' + p.period}</Text>
                {!!p.badge && <Text style={{ color: C.gold, fontSize: 10, fontWeight: '800', marginTop: 3 }}>{p.badge}</Text>}
              </View>
              <Text style={{ color: C.tx, fontWeight: '800', fontSize: 16 }}>{p.price}<Text style={{ color: C.mut, fontSize: 12, fontWeight: '600' }}> {per(p)}</Text></Text>
            </Pressable>))}
          {!loading && !storeReady() && <Text style={[S.mut, { textAlign: 'center', marginVertical: 8 }]}>Purchases are not available in this build.</Text>}
          {!!plan && storeReady() && (
            <Pressable disabled={busy} onPress={() => run(() => buy(plan.id))} style={[S.big, { opacity: busy ? .6 : 1, marginTop: 4 }]} accessibilityRole="button">
              {busy ? <ActivityIndicator color="#06261c" /> : <Text style={S.bigT}>{cta}</Text>}
            </Pressable>)}
          {!!msg && <Text style={{ color: C.bad, textAlign: 'center', marginTop: 8 }}>{msg}</Text>}
          <Pressable disabled={busy || !storeReady()} onPress={() => run(restore)} style={{ padding: 14 }} accessibilityRole="button"><Text style={{ color: C.ac, textAlign: 'center', fontWeight: '700' }}>Restore Purchases</Text></Pressable>
          <Text style={[S.mut, { fontSize: 11, lineHeight: 16, textAlign: 'center' }]}>
            {fine ? fine + ' ' : ''}Payment is charged to your {store} at confirmation of purchase. Subscriptions renew automatically unless cancelled at least 24 hours before the end of the current period. Your account is charged for renewal within 24 hours before the period ends. Manage or cancel any time in your {store} account settings.
          </Text>
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 18, marginTop: 10 }}>
            <Pressable onPress={() => Linking.openURL(TERMS_URL)} accessibilityRole="link"><Text style={{ color: C.mut, textDecorationLine: 'underline', fontSize: 12 }}>Terms of Use (EULA)</Text></Pressable>
            <Pressable onPress={() => Linking.openURL(PRIVACY_URL)} accessibilityRole="link"><Text style={{ color: C.mut, textDecorationLine: 'underline', fontSize: 12 }}>Privacy Policy</Text></Pressable>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}
