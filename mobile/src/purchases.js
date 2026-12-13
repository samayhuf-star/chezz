// Native StoreKit 2 through expo-iap. Entitlement "pro" = an active subscription (weekly / monthly /
// yearly) or the non-consumable lifetime purchase. Status is cached so ads stay off while offline.
import { useCallback, useEffect, useState } from 'react';
import { Platform, Linking } from 'react-native';
import * as IAP from 'expo-iap';
import { PRODUCTS } from './config';
import { load, save } from './storage';
import { trackPurchaseStarted, trackPurchase, trackRestore } from './analytics';

const SUB_IDS = [PRODUCTS.weekly, PRODUCTS.monthly, PRODUCTS.yearly];
const ALL_IDS = [...SUB_IDS, PRODUCTS.lifetime];
const state = { pro: false, plans: [], loading: true, ready: false, unavailable: false };
const subs = new Set();
const emit = () => subs.forEach(f => f({ ...state }));
let connecting = null, purchaseSub = null, errorSub = null, pending = null;
export const storeReady = () => Platform.OS === 'ios' || Platform.OS === 'android';

// List prices shown only until the store answers; the localized store price always wins.
const FALLBACK = { [PRODUCTS.weekly]: ['$2.99', 'week'], [PRODUCTS.monthly]: ['$5.99', 'month'], [PRODUCTS.yearly]: ['$29.99', 'year'], [PRODUCTS.lifetime]: ['$39.99', 'once'] };
const META = {
  [PRODUCTS.weekly]: { title: 'Weekly', period: 'week', trial: 0, rank: 2 },
  [PRODUCTS.monthly]: { title: 'Monthly', period: 'month', trial: 0, rank: 1 },
  [PRODUCTS.yearly]: { title: 'Yearly', period: 'year', trial: 7, rank: 0, badge: 'BEST VALUE · 7 DAYS FREE' },
  [PRODUCTS.lifetime]: { title: 'Lifetime', period: 'once', trial: 0, rank: 3, once: true },
};
export function buildPlans(storeProducts) {
  const by = {}; (storeProducts || []).forEach(p => { by[p.id || p.productId] = p; });
  return ALL_IDS.map(id => {
    const m = META[id], p = by[id];
    return { id, ...m, price: (p && p.displayPrice) || FALLBACK[id][0], fromStore: !!p };
  }).sort((a, b) => a.rank - b.rank);
}
state.plans = buildPlans([]);

async function setPro(v) {
  if (state.pro !== v) { state.pro = v; emit(); }
  await save('proCache', v ? { at: Date.now() } : null);
}
export async function refreshEntitlement() {
  if (!storeReady() || !(await connect())) return state.pro;
  try {
    let active = false;
    if (typeof IAP.hasActiveSubscriptions === 'function') active = await IAP.hasActiveSubscriptions(SUB_IDS);
    if (!active) { const list = await IAP.getAvailablePurchases(); active = (list || []).some(p => ALL_IDS.includes(p.productId)); }
    await setPro(!!active);
  } catch (e) { /* keep the cached value */ }
  return state.pro;
}
function connect() {
  if (state.ready) return Promise.resolve(true);
  if (connecting) return connecting;
  connecting = (async () => {
    try {
      if (!(await IAP.initConnection())) return false;
      purchaseSub = IAP.purchaseUpdatedListener(async purchase => {
        try { await IAP.finishTransaction({ purchase, isConsumable: false }); } catch (e) {}
        const ok = await refreshEntitlement();
        if (ALL_IDS.includes(purchase.productId)) { trackPurchase(purchase.productId); }
        if (pending) { pending.resolve(ok); pending = null; }
      });
      errorSub = IAP.purchaseErrorListener(err => {
        if (pending) { pending.resolve(false, err && err.code === 'user-cancelled'); pending = null; }
      });
      state.ready = true; return true;
    } catch (e) { return false; } finally { connecting = null; }
  })();
  return connecting;
}
let started = false;
export async function initPurchases() {
  if (started || !storeReady()) return;
  started = true;
  const c = await load('proCache'); if (c) { state.pro = true; emit(); }
  if (!(await connect())) { state.loading = false; state.unavailable = true; emit(); return; }
  try {
    const [s, i] = await Promise.all([IAP.fetchProducts({ skus: SUB_IDS, type: 'subs' }), IAP.fetchProducts({ skus: [PRODUCTS.lifetime], type: 'in-app' })]);
    state.plans = buildPlans([...(s || []), ...(i || [])]);
    state.unavailable = !state.plans.some(p => p.fromStore);
  } catch (e) { state.unavailable = true; }
  state.loading = false; emit();
  refreshEntitlement();
}
export async function buyPlan(productId) {
  if (!(await connect())) return { ok: false, error: 'The App Store is not available right now.' };
  trackPurchaseStarted(productId);
  return new Promise(resolve => {
    const t = setTimeout(() => { if (pending) { pending = null; resolve({ ok: false, error: 'Purchase timed out.' }); } }, 120000);
    pending = { resolve: (ok, cancelled) => { clearTimeout(t); resolve({ ok, cancelled: !!cancelled, error: ok || cancelled ? null : 'Purchase did not complete.' }); } };
    const sub = SUB_IDS.includes(productId);
    IAP.requestPurchase({ type: sub ? 'subs' : 'in-app', request: { apple: { sku: productId }, google: { skus: [productId] } } })
      .catch(e => { if (pending) { pending.resolve(false, e && e.code === 'user-cancelled'); pending = null; } });
  });
}
export async function restore() {
  if (!(await connect())) return { ok: false, error: 'The App Store is not available right now.' };
  try { await IAP.restorePurchases(); } catch (e) { return { ok: false, error: e.message || 'Restore failed' }; }
  const ok = await refreshEntitlement(); trackRestore();
  return { ok };
}
export async function manageSubscriptions() {
  try { await IAP.showManageSubscriptionsIOS(); } catch (e) { Linking.openURL('https://apps.apple.com/account/subscriptions').catch(() => {}); }
}
export function usePro() {
  const [s, setS] = useState({ ...state });
  useEffect(() => { subs.add(setS); initPurchases(); setS({ ...state }); return () => { subs.delete(setS); }; }, []);
  const buy = useCallback(id => buyPlan(id), []);
  return { pro: s.pro, plans: s.plans, loading: s.loading, unavailable: s.unavailable, buy, restore };
}
