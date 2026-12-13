import Constants from 'expo-constants';
// Public configuration. Set these as EAS environment variables (EXPO_PUBLIC_*) in expo.dev.
// In the browser build the API is the site the page came from.
const WEB_ORIGIN = typeof window !== 'undefined' && window.location && /^https?:/.test(window.location.origin || '') ? window.location.origin : '';
export const API_URL = (process.env.EXPO_PUBLIC_API_URL || WEB_ORIGIN).replace(/\/$/, '');
// Plans (Samay): weekly $2.99, monthly $5.99, yearly $29.99 (7-day StoreKit free-trial intro offer),
// lifetime $39.99 (non-consumable). Native StoreKit 2 through expo-iap; no third-party billing service.
// The paywall shows the localized price returned by the store, not these list prices (fallbacks only).
export const PRODUCTS = {
  weekly: 'chezz_pro_weekly',
  monthly: 'chezz_pro_monthly',
  yearly: 'chezz_pro_yearly',
  lifetime: 'chezz_pro_lifetime',
};
export const TRIAL_DAYS = 7; // yearly plan only
export const FREE_LEVELS = 10; // levels 1..10 are free, 11..50 need Chesz Pro
export const PRIVACY_URL = process.env.EXPO_PUBLIC_PRIVACY_URL || 'https://chezz.samayhuf.workers.dev/privacy.html';
export const TERMS_URL = process.env.EXPO_PUBLIC_TERMS_URL || 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
export const SUPPORT_URL = 'https://chezz.samayhuf.workers.dev/support.html';
export const SUPPORT_EMAIL = 'samayhuf@gmail.com';
// app id: EAS env var first, then app.json extra.oneSignalAppId
const OS_ID = (process.env.EXPO_PUBLIC_ONESIGNAL_APP_ID || (Constants.expoConfig && Constants.expoConfig.extra && Constants.expoConfig.extra.oneSignalAppId) || '').trim();
// Empty or PENDING means push is not set up for this build: initPush() then does nothing.
export const ONESIGNAL_APP_ID = OS_ID.toUpperCase() === 'PENDING' ? '' : OS_ID;
export const FREE_ONLINE_PER_DAY = 5; // live games a day without Chesz Pro
export const SOURCE_URL = 'https://github.com/samayhuf-star/chezz';
export const GPL_URL = 'https://www.gnu.org/licenses/gpl-3.0.html';
