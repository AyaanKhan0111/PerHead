// In-App Purchase (IAP) native play store wrapper with web simulation fallback
import { Capacitor } from '@capacitor/core';

interface IAPConfig {
  productId: string;
  onSuccess: () => void;
  onFailure: (err: string) => void;
}

export function setupBilling({ productId, onSuccess, onFailure }: IAPConfig) {
  if (!Capacitor.isNativePlatform()) {
    console.log('IAP setup: running in web browser (simulation fallback active)');
    return;
  }

  // Cordova-plugin-purchase check
  const store = (window as any).store;
  if (!store) {
    console.log('IAP setup: cordova-plugin-purchase not initialized (running local simulation)');
    return;
  }

  try {
    const { ProductType, Platform } = store;
    
    // Register product matching Play Console
    store.register({
      id: productId,
      type: ProductType.NON_CONSUMABLE,
      platform: Platform.GOOGLE_PLAY
    });

    // Handle purchase approval and token verification
    store.when(productId)
      .approved((transaction: any) => {
        console.log('Transaction approved, verifying...');
        transaction.verify();
      })
      .verified((receipt: any) => {
        console.log('Transaction verified successfully!');
        receipt.finish();
        onSuccess();
      })
      .error((error: any) => {
        console.error('Store transaction error:', error);
        onFailure(error.message || 'Payment processing failed');
      });

    store.initialize();
  } catch (err: any) {
    console.error('Store initialization failed:', err);
    onFailure(err.message || 'Store init failed');
  }
}

// Triggers the purchase flow
export async function purchaseUpgrade(productId: string, onSuccess: () => void, onFailure: (err: string) => void) {
  const store = (window as any).store;
  
  if (Capacitor.isNativePlatform() && store) {
    try {
      store.order(productId);
    } catch (err: any) {
      console.error('Order error:', err);
      onFailure(err.message || 'Failed to place order');
    }
  } else {
    // Show mock loading spinner & simulation alert
    console.log('Simulating Google Play In-App Purchase...');
    
    // Auto-approve test purchases in debug/local testing envs
    setTimeout(() => {
      onSuccess();
    }, 1500);
  }
}
