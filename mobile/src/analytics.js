// Firebase Analytics (best-effort: never throws, no-op if the native module/plist is missing).
let mod = null, tried = false;
function get() {
  if (!tried) { tried = true; try { mod = require('@react-native-firebase/analytics'); } catch (e) { mod = null; } }
  return mod;
}
export function logEvent(name, params) {
  try {
    const m = get(); if (!m) return;
    const clean = {};
    if (params) for (const k of Object.keys(params)) { const v = params[k]; if (v != null) clean[k] = typeof v === 'boolean' ? (v ? 1 : 0) : v; }
    m.logEvent(m.getAnalytics(), name, Object.keys(clean).length ? clean : undefined);
  } catch (e) {}
}
export const initAnalytics = () => { get(); };
export const trackOnboardingStep = n => logEvent('onboarding_step_' + n);
export const trackOnboardingComplete = () => logEvent('onboarding_complete');
export const trackPaywallView = placement => logEvent('paywall_view', { placement });
export const trackPaywallDismissed = placement => logEvent('paywall_dismissed', { placement });
export const trackPurchaseStarted = product_id => logEvent('purchase_started', { product_id });
export const trackPurchase = product_id => logEvent('purchase', { product_id });
export const trackRestore = () => logEvent('purchase_restored');
export const trackAd = (name, params) => logEvent(name, params);
