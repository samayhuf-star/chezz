// AdMob (react-native-google-mobile-ads): banner, interstitial, rewarded, native, app-open.
// Order: UMP consent -> App Tracking Transparency -> Mobile Ads init -> ad requests.
// Ads only for non-subscribers; caps live in adGate.js; unit ids + caps overridable from Firebase Remote Config.
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { load, save } from './storage';
import { trackAd } from './analytics';
import { DEFAULT_AD_CAPS, canShowInterstitial, canShowAppOpen, canOfferRewarded, isRewardUnlockActive } from './adGate';
const ADMOB = require('../admob.config.js');
const FORMATS = ['banner', 'interstitial', 'rewarded', 'native', 'app_open'];
const web = Platform.OS === 'web';
let ads = null;
const lib = () => { if (!ads) { try { ads = require('react-native-google-mobile-ads'); } catch (e) { ads = {}; } } return ads; };

/* ---------- unit ids + caps (code defaults, Remote Config overrides) ---------- */
const plat = () => (Platform.OS === 'android' ? 'android' : 'ios');
const camel = f => (f === 'app_open' ? 'AppOpen' : f[0].toUpperCase() + f.slice(1));
const defaultUnit = (p, f) => ADMOB[p + camel(f) + 'UnitId'] || '';
export const unitKey = (p, f) => 'admob_' + p + '_' + f + '_unit_id';
const CAP_KEYS = { fullscreenMinIntervalMs: 'admob_fullscreen_min_interval_ms', fullscreenMaxPerSession: 'admob_fullscreen_max_per_session', postPaywallQuietMs: 'admob_post_paywall_quiet_ms', rewardUnlockHours: 'admob_reward_unlock_hours' };
let overrides = {};
const UNIT_RE = /^ca-app-pub-\d{16}\/\d{10}$/;
export const adUnitId = f => { const r = (overrides[unitKey(plat(), f)] || '').trim(); return r && UNIT_RE.test(r) ? r : defaultUnit(plat(), f); };
const num = (k, d, min) => { const raw = overrides[k]; if (raw == null || String(raw).trim() === '') return d; const n = Number(raw); return Number.isFinite(n) && n >= min ? n : d; };
export const adCaps = () => ({
  fullscreenMinIntervalMs: num(CAP_KEYS.fullscreenMinIntervalMs, DEFAULT_AD_CAPS.fullscreenMinIntervalMs, 0),
  fullscreenMaxPerSession: Math.floor(num(CAP_KEYS.fullscreenMaxPerSession, DEFAULT_AD_CAPS.fullscreenMaxPerSession, 0)),
  postPaywallQuietMs: num(CAP_KEYS.postPaywallQuietMs, DEFAULT_AD_CAPS.postPaywallQuietMs, 0),
  rewardUnlockMs: num(CAP_KEYS.rewardUnlockHours, DEFAULT_AD_CAPS.rewardUnlockMs / 3600000, 0) * 3600000,
});
function loadRemoteConfig() {
  if (web) return;
  (async () => {
    try {
      const rc = require('@react-native-firebase/remote-config');
      const inst = rc.getRemoteConfig();
      const d = {};
      for (const p of ['ios', 'android']) for (const f of FORMATS) d[unitKey(p, f)] = defaultUnit(p, f);
      d[CAP_KEYS.fullscreenMinIntervalMs] = DEFAULT_AD_CAPS.fullscreenMinIntervalMs; d[CAP_KEYS.fullscreenMaxPerSession] = DEFAULT_AD_CAPS.fullscreenMaxPerSession;
      d[CAP_KEYS.postPaywallQuietMs] = DEFAULT_AD_CAPS.postPaywallQuietMs; d[CAP_KEYS.rewardUnlockHours] = DEFAULT_AD_CAPS.rewardUnlockMs / 3600000;
      inst.defaultConfig = d;
      inst.settings = { ...inst.settings, minimumFetchIntervalMillis: 3600000 };
      await rc.fetchAndActivate(inst);
      const all = rc.getAll(inst), next = {};
      Object.keys(all).forEach(k => { if (k.startsWith('admob_')) next[k] = all[k].asString(); });
      overrides = next;
    } catch (e) { /* keep code defaults */ }
  })();
}
export const __setAdOverridesForTests = v => { overrides = { ...v }; };

/* ---------- consent + init ---------- */
let started = false, ready = false, nonPersonalized = true;
const waiters = [];
const settle = ok => { ready = ok; while (waiters.length) waiters.shift()(ok); };
export const areAdsReady = () => ready;
export const waitForAdsReady = () => (ready ? Promise.resolve(true) : web ? Promise.resolve(false) : new Promise(r => waiters.push(r)));
export const reqOpts = () => ({ requestNonPersonalizedAdsOnly: nonPersonalized });
export function initAds() {
  loadRemoteConfig();
  if (!initAds.__adsGate) { initAds.__adsGate = true; areAdsEnabled().then((on) => { if (on) initAds(); }); return; }
  if (started || web) return;
  started = true;
  (async () => {
    try {
      const m = lib(); if (!m.AdsConsent) return settle(false);
      try { await m.AdsConsent.gatherConsent(); } catch (e) {}                       // UMP
      let att = Platform.OS !== 'ios';
      if (Platform.OS === 'ios') { try { att = (await require('expo-tracking-transparency').requestTrackingPermissionsAsync()).status === 'granted'; } catch (e) { att = false; } } // ATT
      let personalized = att;
      try { const c = await m.AdsConsent.getUserChoices(); if (c.selectPersonalisedAds === false) personalized = false; } catch (e) {}
      nonPersonalized = !personalized;
      await m.default().initialize();
      settle(true);
    } catch (e) { settle(false); }
  })();
}

/* ---------- runtime context + shared full-screen cap ---------- */
const ctx = { entitled: false, onboarding: true, paywallVisible: false, locked: false, lastPaywallClosedAt: null };
let lastFullscreenAt = null, shownThisSession = 0, fullShowing = false, firstSession = true, firstKnown = false;
export function setAdContext(patch) {
  if (patch.paywallVisible === false && ctx.paywallVisible) ctx.lastPaywallClosedAt = Date.now();
  Object.assign(ctx, patch);
}
export const getAdContext = () => ctx;
// First launch after install = first session (no app-open, no interstitial).
export async function loadAdSession() { firstSession = (await load('adsSessionDone', false)) !== true; firstKnown = true; return firstSession; }
export const markAdSessionDone = async () => { if (firstSession) { firstSession = false; await save('adsSessionDone', true); } };
const recordShown = () => { lastFullscreenAt = Date.now(); shownThisSession += 1; };
const gateInput = () => ({ entitled: ctx.entitled, onboarding: ctx.onboarding, paywallVisible: ctx.paywallVisible, locked: ctx.locked, lastPaywallClosedAt: ctx.lastPaywallClosedAt, lastFullscreenAt, shownThisSession, now: Date.now(), caps: adCaps() });
const interstitialOk = () => firstKnown && canShowInterstitial({ ...gateInput(), isFirstSession: firstSession });
const appOpenOk = () => firstKnown && !fullShowing && canShowAppOpen({ ...gateInput(), isFirstLaunch: firstSession });

/* ---------- preloaded full-screen formats (interstitial, app-open) ---------- */
function makeLoader(cls, format) {
  let ad = null, loading = false, at = 0;
  const preload = async () => {
    if (web || loading || ad || ctx.entitled) return;
    if (!(ready || (await waitForAdsReady()))) return;
    loading = true;
    try {
      const m = lib(), a = m[cls].createForAdRequest(adUnitId(format), reqOpts());
      await new Promise(res => {
        const l = a.addAdEventListener(m.AdEventType.LOADED, () => { l(); e(); ad = a; at = Date.now(); res(); });
        const e = a.addAdEventListener(m.AdEventType.ERROR, () => { l(); e(); ad = null; res(); });
        a.load();
      });
    } catch (e) { ad = null; } finally { loading = false; }
  };
  return { preload, take: () => { if (ad && Date.now() - at > 4 * 3600000) ad = null; const a = ad; ad = null; return a; }, has: () => !!ad };
}
const inter = makeLoader('InterstitialAd', 'interstitial'), open = makeLoader('AppOpenAd', 'app_open');
export function preloadAds() { if (!web && !ctx.entitled) { inter.preload(); open.preload(); } }
async function showFull(loader, allowed, event) {
  if (web || !allowed()) return false;
  if (!loader.has()) await loader.preload();
  if (!allowed()) return false;
  const a = loader.take(); if (!a) return false;
  try { fullShowing = true; await a.show(); fullShowing = false; recordShown(); trackAd(event); loader.preload(); return true; }
  catch (e) { fullShowing = false; loader.preload(); return false; }
}
/** Natural break (a finished game). No-ops for subscribers, first session, caps, onboarding, paywalls. */
export const maybeShowInterstitial = () => showFull(inter, interstitialOk, 'ad_shown_interstitial');
/** Cold start (after first launch) or return from background. */
export const maybeShowAppOpen = () => showFull(open, appOpenOk, 'ad_shown_app_open');

/* ---------- rewarded: opt-in, unlocks a named Pro feature for 24h ---------- */
export const REWARD_FEATURES = { hints: 'Hints' };
const unlocks = {}, unlockListeners = new Set();
const bump = () => unlockListeners.forEach(f => f());
export async function loadRewardUnlocks() { for (const k of Object.keys(REWARD_FEATURES)) unlocks[k] = await load('reward.' + k, null); bump(); }
export const isRewardUnlocked = (f, now = Date.now()) => isRewardUnlockActive(unlocks[f] || null, now);
async function grantReward(f) { unlocks[f] = Date.now() + adCaps().rewardUnlockMs; await save('reward.' + f, unlocks[f]); bump(); }
export function useRewardUnlock(f) {
  const [, force] = useState(0);
  useEffect(() => { const l = () => force(n => n + 1), t = setInterval(l, 60000); unlockListeners.add(l); return () => { unlockListeners.delete(l); clearInterval(t); }; }, []);
  return isRewardUnlocked(f);
}
export const rewardedOfferAvailable = () => !web && canOfferRewarded({ entitled: ctx.entitled, onboarding: ctx.onboarding, paywallVisible: ctx.paywallVisible });
/** Returns 'earned' | 'dismissed' | 'unavailable'. On 'earned' the feature is unlocked for 24h. */
export async function showRewardedFor(feature) {
  if (!rewardedOfferAvailable()) return 'unavailable';
  if (!(ready || (await waitForAdsReady()))) return 'unavailable';
  try {
    const m = lib(), a = m.RewardedAd.createForAdRequest(adUnitId('rewarded'), reqOpts());
    return await new Promise(resolve => {
      let earned = false, done = false;
      const fin = r => { if (done) return; done = true; fullShowing = false; offs.forEach(o => o()); resolve(r); };
      const offs = [
        a.addAdEventListener(m.RewardedAdEventType.LOADED, () => { fullShowing = true; trackAd('ad_rewarded_offer_shown', { feature }); a.show().catch(() => fin('unavailable')); }),
        a.addAdEventListener(m.RewardedAdEventType.EARNED_REWARD, () => { earned = true; }),
        a.addAdEventListener(m.AdEventType.CLOSED, async () => { if (earned) { await grantReward(feature); trackAd('ad_reward_earned', { feature }); } fin(earned ? 'earned' : 'dismissed'); }),
        a.addAdEventListener(m.AdEventType.ERROR, () => fin('unavailable')),
      ];
      a.load();
    });
  } catch (e) { fullShowing = false; return 'unavailable'; }
}

// Ads are OFF unless Firebase Remote Config ads_enabled=true (real unit ids come from Remote Config).
let adsEnabledPromise = null;
function areAdsEnabled() {
  if (!adsEnabledPromise) adsEnabledPromise = (async () => {
    try {
      const rc = require('@react-native-firebase/remote-config');
      const inst = rc.getRemoteConfig();
      inst.defaultConfig = { ...(inst.defaultConfig || {}), ads_enabled: false };
      await rc.fetchAndActivate(inst);
      const v = rc.getValue(inst, 'ads_enabled');
      return v.asBoolean() || String(v.asString()).trim().toLowerCase() === 'true';
    } catch (e) { return false; }
  })();
  return adsEnabledPromise;
}
