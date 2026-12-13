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
  iosBannerUnitId: 'ca-app-pub-3940256099942544/2934735716', // TEST
  iosInterstitialUnitId: 'ca-app-pub-3940256099942544/4411468910', // TEST
  iosRewardedUnitId: 'ca-app-pub-3940256099942544/1712485313', // TEST
  iosNativeUnitId: 'ca-app-pub-3940256099942544/3986624511', // TEST
  iosAppOpenUnitId: 'ca-app-pub-3940256099942544/5575463023', // TEST
  androidBannerUnitId: 'ca-app-pub-3940256099942544/6300978111', // TEST
  androidInterstitialUnitId: 'ca-app-pub-3940256099942544/1033173712', // TEST
  androidRewardedUnitId: 'ca-app-pub-3940256099942544/5224354917', // TEST
  androidNativeUnitId: 'ca-app-pub-3940256099942544/2247696110', // TEST
  androidAppOpenUnitId: 'ca-app-pub-3940256099942544/9257395921', // TEST
};
