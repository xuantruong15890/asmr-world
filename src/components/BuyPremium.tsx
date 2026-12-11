import { ErrorCode, useIAP, type Purchase } from 'expo-iap';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { Banner, Body, Button } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { callFunction } from '@/lib/functions';
import { PREMIUM, PREMIUM_PRODUCT_ID } from '@/lib/premium';

/**
 * Buys Premium through the App Store or Google Play (expo-iap).
 *
 * 1. The store sells the product (Apple: non-renewing subscription,
 *    Google: one-time product), tagged with the user's id.
 * 2. Our verify-purchase function checks it with Apple / Google and adds
 *    3 years of Premium. The app never turns Premium on by itself.
 * 3. Only then is the purchase finished. On Android it is "consumed", so the
 *    same product can be bought again after 3 years.
 *
 * Kids: Apple Ask to Buy and Google Family Link send the request to the
 * parent; the purchase arrives later once they approve.
 * Needs a development build (not Expo Go) and store test accounts.
 */
export function BuyPremium() {
  const { userId, isKid, refresh } = useAuth();
  const [message, setMessage] = useState<{ tone: 'info' | 'error' | 'ok'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const checking = useRef(new Set<string>());
  const restoring = useRef(false);

  const finishRef = useRef<((args: { purchase: Purchase; isConsumable?: boolean }) => Promise<void>) | null>(null);

  const handlePurchase = useCallback(
    async (purchase: Purchase) => {
      if (purchase.productId !== PREMIUM_PRODUCT_ID) return;
      if (purchase.purchaseState === 'pending') {
        setMessage({ tone: 'info', text: 'Waiting for your grown-up to approve the purchase. 💌' });
        return;
      }
      const key = purchase.purchaseToken ?? purchase.id;
      if (checking.current.has(key)) return;
      checking.current.add(key);
      setBusy(true);
      try {
        await callFunction('verify-purchase', {
          platform: Platform.OS,
          productId: purchase.productId,
          transactionId: Platform.OS === 'ios' ? purchase.id : undefined,
          purchaseToken: Platform.OS === 'android' ? purchase.purchaseToken : undefined,
        });
        await finishRef.current?.({ purchase, isConsumable: Platform.OS === 'android' });
        await refresh();
        setMessage({ tone: 'ok', text: 'Premium is on! Thank you 💖' });
      } catch (e) {
        // Not finished, so the store offers it again next time and nothing is lost.
        setMessage({ tone: 'error', text: e instanceof Error ? e.message : 'Could not check the purchase.' });
      } finally {
        checking.current.delete(key);
        setBusy(false);
      }
    },
    [refresh]
  );

  const { connected, products, fetchProducts, requestPurchase, finishTransaction, getAvailablePurchases, availablePurchases } =
    useIAP({
      onPurchaseSuccess: handlePurchase,
      onPurchaseError: (error) => {
        setBusy(false);
        if (error.code === ErrorCode.UserCancelled) return;
        if (error.code === ErrorCode.DeferredPayment) {
          setMessage({ tone: 'info', text: 'Asked your grown-up! Premium turns on once they approve. 💌' });
          return;
        }
        setMessage({ tone: 'error', text: 'The purchase did not go through. Please try again.' });
      },
    });
  useEffect(() => {
    finishRef.current = finishTransaction;
  }, [finishTransaction]);

  useEffect(() => {
    if (!connected) return;
    fetchProducts({ skus: [PREMIUM_PRODUCT_ID], type: 'in-app' });
    // Android: pick up purchases that were paid but not finished (e.g. the app
    // closed, or a parent approved later).
    if (Platform.OS === 'android') getAvailablePurchases();
  }, [connected, fetchProducts, getAvailablePurchases]);

  useEffect(() => {
    availablePurchases.forEach((p) => {
      if (Platform.OS === 'android' || restoring.current) handlePurchase(p);
    });
    restoring.current = false;
  }, [availablePurchases, handlePurchase]);

  const product = products.find((p) => p.id === PREMIUM_PRODUCT_ID);

  const buy = async () => {
    if (!userId) return;
    setMessage(null);
    setBusy(true);
    try {
      await requestPurchase({
        type: 'in-app',
        request: {
          apple: { sku: PREMIUM_PRODUCT_ID, appAccountToken: userId },
          google: { skus: [PREMIUM_PRODUCT_ID], obfuscatedAccountId: userId },
        },
      });
    } catch {
      // onPurchaseError shows the message.
      setBusy(false);
    }
  };

  const restore = async () => {
    setMessage(null);
    restoring.current = true;
    await getAvailablePurchases();
  };

  const price = product?.displayPrice ?? PREMIUM.priceLabel;

  return (
    <>
      {message ? <Banner tone={message.tone}>{message.text}</Banner> : null}
      <Button
        label={isKid ? `Ask my grown-up · ${price}` : `Get Premium · ${price}`}
        onPress={buy}
        loading={busy}
        disabled={!connected || !product}
      />
      {!connected || !product ? (
        <Body center soft>
          Connecting to the {Platform.OS === 'ios' ? 'App Store' : 'Play Store'}…
        </Body>
      ) : null}
      <Button label="I already bought it" variant="ghost" onPress={restore} disabled={!connected || busy} />
    </>
  );
}
