/**
 * Single source of truth for AdMob app IDs and ad unit IDs.
 * Publisher: pub-1744216572388334
 *
 * NO real iOS ad units exist for Chesz yet, so every ID below is a Google
 * TEST id (https://developers.google.com/admob/ios/test-ads). Replace each
 * line marked // TEST with the real ca-app-pub-1744216572388334/... id once
 * created in AdMob. Units can also be overridden at runtime from Firebase
 * Remote Config (see src/ads.js).
 */
module.exports = {
  publisherId: 'pub-1744216572388334',
  iosAppId: 'ca-app-pub-3940256099942544~1458002511', // TEST
  androidAppId: 'ca-app-pub-3940256099942544~3347511713', // TEST
  iosBannerUnitId: '', // TEST
  iosInterstitialUnitId: '', // TEST
  iosRewardedUnitId: '', // TEST
  iosNativeUnitId: '', // TEST
  iosAppOpenUnitId: '', // TEST
  androidBannerUnitId: '', // TEST
  androidInterstitialUnitId: '', // TEST
  androidRewardedUnitId: '', // TEST
  androidNativeUnitId: '', // TEST
  androidAppOpenUnitId: '', // TEST
};
