const test = require('node:test'), assert = require('node:assert');
const g = require('../src/adGate');
const base = { entitled: false, onboarding: false, paywallVisible: false, lastPaywallClosedAt: null, lastFullscreenAt: null, shownThisSession: 0, now: 1e9 };
const MIN = 60000;
test('subscribers never see ads', () => {
  assert.equal(g.canShowFullscreenAd({ ...base, entitled: true }), false);
  assert.equal(g.canOfferRewarded({ entitled: true, onboarding: false, paywallVisible: false }), false);
  assert.equal(g.shouldShowBanner({ entitled: true, tab: 'home' }), false);
});
test('free user may see a full-screen ad when nothing blocks it', () => assert.equal(g.canShowFullscreenAd(base), true));
test('max 1 per 3 minutes', () => {
  assert.equal(g.canShowFullscreenAd({ ...base, lastFullscreenAt: base.now - 2 * MIN }), false);
  assert.equal(g.canShowFullscreenAd({ ...base, lastFullscreenAt: base.now - 3 * MIN }), true);
});
test('max 3 per session', () => {
  assert.equal(g.canShowFullscreenAd({ ...base, shownThisSession: 2 }), true);
  assert.equal(g.canShowFullscreenAd({ ...base, shownThisSession: 3 }), false);
});
test('none during onboarding or while a paywall is open', () => {
  assert.equal(g.canShowFullscreenAd({ ...base, onboarding: true }), false);
  assert.equal(g.canShowFullscreenAd({ ...base, paywallVisible: true }), false);
});
test('none within 60s after a paywall closes', () => {
  assert.equal(g.canShowFullscreenAd({ ...base, lastPaywallClosedAt: base.now - 59000 }), false);
  assert.equal(g.canShowFullscreenAd({ ...base, lastPaywallClosedAt: base.now - 60000 }), true);
});
test('no app-open on first launch or over lock; interstitial not in first session', () => {
  assert.equal(g.canShowAppOpen({ ...base, isFirstLaunch: true }), false);
  assert.equal(g.canShowAppOpen({ ...base, isFirstLaunch: false }), true);
  assert.equal(g.canShowInterstitial({ ...base, isFirstSession: true }), false);
  assert.equal(g.canShowInterstitial({ ...base, isFirstSession: false }), true);
});
test('remote caps override defaults', () => {
  assert.equal(g.canShowFullscreenAd({ ...base, shownThisSession: 3, caps: { fullscreenMaxPerSession: 5 } }), true);
});
test('rewarded unlock lasts 24h', () => {
  const t = 5e9, until = t + g.DEFAULT_AD_CAPS.rewardUnlockMs;
  assert.equal(g.isRewardUnlockActive(until, t + 23 * 60 * MIN), true);
  assert.equal(g.isRewardUnlockActive(until, until), false);
  assert.equal(g.isRewardUnlockActive(null, t), false);
});
test('rewarded offer is opt-in and blocked in onboarding / paywall', () => {
  assert.equal(g.canOfferRewarded({ entitled: false, onboarding: false, paywallVisible: false }), true);
  assert.equal(g.canOfferRewarded({ entitled: false, onboarding: true, paywallVisible: false }), false);
});
