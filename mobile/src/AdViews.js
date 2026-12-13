// Banner + native ad views for free users. Hidden for subscribers. Native ad is always labelled "Ad".
import React, { useEffect, useRef, useState } from 'react';
import { AppState, Image, Platform, Text, View } from 'react-native';
import { C } from './theme';
import { shouldShowAds } from './adGate';
import { adUnitId, areAdsReady, waitForAdsReady, reqOpts } from './ads';
import { trackAd } from './analytics';

export function AdBanner({ entitled }) {
  const show = shouldShowAds(entitled) && Platform.OS !== 'web';
  const [mod, setMod] = useState(null), ref = useRef(null);
  useEffect(() => {
    if (!show) return;
    let dead = false;
    (async () => { if (!areAdsReady()) await waitForAdsReady(); if (dead || !areAdsReady()) return; try { setMod(require('react-native-google-mobile-ads')); } catch (e) {} })();
    return () => { dead = true; };
  }, [show]);
  useEffect(() => {
    if (Platform.OS !== 'ios' || !mod || !show) return;
    const s = AppState.addEventListener('change', st => { if (st === 'active' && ref.current) ref.current.load(); });
    return () => s.remove();
  }, [mod, show]);
  if (!show || !mod) return null;
  const { BannerAd, BannerAdSize } = mod;
  return <View style={{ alignItems: 'center', backgroundColor: C.bg }}><BannerAd ref={ref} unitId={adUnitId('banner')} size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER} requestOptions={reqOpts()} onAdImpression={() => trackAd('ad_impression_banner')} /></View>;
}

export function NativeAdCard({ entitled }) {
  const show = shouldShowAds(entitled) && Platform.OS !== 'web';
  const [st, setSt] = useState(null);
  useEffect(() => {
    if (!show) return;
    let dead = false, loaded = null;
    (async () => {
      if (!areAdsReady()) await waitForAdsReady(); if (dead || !areAdsReady()) return;
      try { const m = require('react-native-google-mobile-ads'), n = await m.NativeAd.createForAdRequest(adUnitId('native'), reqOpts()); if (dead) { n.destroy(); return; } loaded = n; setSt({ m, n }); trackAd('ad_impression_native'); } catch (e) {}
    })();
    return () => { dead = true; if (loaded) loaded.destroy(); };
  }, [show]);
  if (!show || !st) return null;
  const { m, n } = st, { NativeAdView, NativeAsset, NativeAssetType, NativeMediaView } = m;
  return (
    <NativeAdView nativeAd={n} style={{ backgroundColor: C.card, borderRadius: 14, padding: 12, marginBottom: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {n.icon ? <NativeAsset assetType={NativeAssetType.ICON}><Image source={{ uri: n.icon.url }} style={{ width: 40, height: 40, borderRadius: 10, marginRight: 10 }} /></NativeAsset> : null}
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={{ fontSize: 10, fontWeight: '800', color: C.mut, borderWidth: 1, borderColor: C.mut, borderRadius: 4, paddingHorizontal: 4, marginRight: 6 }}>Ad</Text>
            <NativeAsset assetType={NativeAssetType.HEADLINE}><Text style={{ color: C.tx, fontWeight: '700' }} numberOfLines={1}>{n.headline}</Text></NativeAsset>
          </View>
          {n.body ? <NativeAsset assetType={NativeAssetType.BODY}><Text style={{ color: C.mut, fontSize: 12, marginTop: 2 }} numberOfLines={2}>{n.body}</Text></NativeAsset> : null}
        </View>
      </View>
      {n.mediaContent ? <NativeMediaView resizeMode="cover" style={{ width: '100%', height: 140, borderRadius: 10, marginTop: 8 }} /> : null}
      {n.callToAction ? <NativeAsset assetType={NativeAssetType.CALL_TO_ACTION}><View style={{ marginTop: 8, alignSelf: 'flex-start', backgroundColor: C.ac, borderRadius: 12, paddingVertical: 6, paddingHorizontal: 14 }}><Text style={{ color: '#06261c', fontWeight: '800', fontSize: 13 }}>{n.callToAction}</Text></View></NativeAsset> : null}
    </NativeAdView>);
}
