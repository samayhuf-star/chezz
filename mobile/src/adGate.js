// Pure ad-gating rules (no React Native imports, so they are unit-tested with node --test).
// Subscribers see no ads. Full-screen ads the player did not ask for (interstitial, app-open)
// share one cap: at most 1 per 3 minutes and 3 per session; never during onboarding, never within
// 60 s after a paywall closes, never on the first launch for app-open. Rewarded ads are opt-in only.
const MIN = 60 * 1000;
const DEFAULT_AD_CAPS = {
  fullscreenMinIntervalMs: 3 * MIN,
  fullscreenMaxPerSession: 3,
  postPaywallQuietMs: 1 * MIN,
  rewardUnlockMs: 24 * 60 * MIN,
};
const shouldShowAds = entitled => !entitled;

function canShowFullscreenAd(i) {
  if (!shouldShowAds(i.entitled)) return false;
  if (i.onboarding || i.paywallVisible) return false;
  const caps = { ...DEFAULT_AD_CAPS, ...(i.caps || {}) };
  if (i.lastPaywallClosedAt != null && i.now - i.lastPaywallClosedAt < caps.postPaywallQuietMs) return false;
  if (i.shownThisSession >= caps.fullscreenMaxPerSession) return false;
  if (i.lastFullscreenAt != null && i.now - i.lastFullscreenAt < caps.fullscreenMinIntervalMs) return false;
  return true;
}
// Interstitials at a natural break (end of a game). Never in the first session.
const canShowInterstitial = i => !i.isFirstSession && canShowFullscreenAd(i);
// App-open: never on the first launch, never over a lock screen.
const canShowAppOpen = i => !i.isFirstLaunch && !i.locked && canShowFullscreenAd(i);
// Rewarded is opt-in: free users, outside onboarding / paywall. Not counted against the cap.
const canOfferRewarded = i => shouldShowAds(i.entitled) && !i.onboarding && !i.paywallVisible;
const isRewardUnlockActive = (until, now) => until != null && now < until;
const shouldShowBanner = i => shouldShowAds(i.entitled) && !i.onboarding && (i.tabs || ['home']).includes(i.tab);
module.exports = { DEFAULT_AD_CAPS, shouldShowAds, canShowFullscreenAd, canShowInterstitial, canShowAppOpen, canOfferRewarded, isRewardUnlockActive, shouldShowBanner };
