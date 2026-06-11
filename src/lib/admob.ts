import { Capacitor } from '@capacitor/core';

export async function initAdMob() {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const { AdMob } = await import('@capacitor-community/admob');
    await AdMob.initialize({});
  } catch (err) {
    console.warn('AdMob initialization skipped/failed:', err);
  }
}

export async function showBannerAd(userProStatus: boolean) {
  if (!Capacitor.isNativePlatform() || userProStatus) {
    // Hide any existing banners if the user goes PRO
    hideBannerAd();
    return;
  }
  try {
    const { AdMob, BannerAdSize, BannerAdPosition } = await import('@capacitor-community/admob');
    const options = {
      adId: 'ca-app-pub-3940256099942544/6300978111', // Test Ad Unit ID
      adSize: BannerAdSize.ADAPTIVE_BANNER,
      position: BannerAdPosition.BOTTOM_CENTER,
      margin: 65, // Positioned safely above the bottom navigation bar
      isTesting: true
    };
    await AdMob.showBanner(options);
  } catch (err) {
    console.warn('AdMob showBanner skipped/failed:', err);
  }
}

export async function hideBannerAd() {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const { AdMob } = await import('@capacitor-community/admob');
    await AdMob.removeBanner().catch(() => {});
  } catch (err) {
    console.warn('AdMob removeBanner skipped/failed:', err);
  }
}
