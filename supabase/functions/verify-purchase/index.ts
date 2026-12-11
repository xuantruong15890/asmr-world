// Checks a Premium purchase with Apple or Google, then adds 3 years of
// Premium to the signed-in user's account. Premium is only ever turned on
// here, never by the app itself.
//
// The app sends:
//   iOS:     { platform: "ios", productId, transactionId }
//   Android: { platform: "android", productId, purchaseToken }
// The purchase must carry the user's id (appAccountToken on iOS,
// obfuscatedAccountId on Android), so one receipt cannot unlock Premium for
// a different account.
//
// Secrets (npx supabase secrets set NAME=value):
//   PREMIUM_PRODUCT_ID           same id as the product in both stores
//   APPLE_BUNDLE_ID              e.g. com.yourcompany.asmrworld
//   APPLE_IAP_ISSUER_ID          App Store Connect > Users and Access > Integrations > In-App Purchase
//   APPLE_IAP_KEY_ID             key id of the In-App Purchase key
//   APPLE_IAP_PRIVATE_KEY        contents of the .p8 file
//   APPLE_ALLOW_SANDBOX          "true" while testing with TestFlight / sandbox
//   GOOGLE_PACKAGE_NAME          e.g. com.yourcompany.asmrworld
//   GOOGLE_SERVICE_ACCOUNT_JSON  service account key JSON with access to Play Console
// Deploy: npx supabase functions deploy verify-purchase --no-verify-jwt

import { SignJWT, decodeJwt, importPKCS8 } from 'npm:jose@5';

import { corsHeaders, fail, json, requireEnv } from '../_shared/http.ts';
import { adminClient, callerId } from '../_shared/supabase.ts';

type Body = { platform?: string; productId?: string; transactionId?: string; purchaseToken?: string };
type Verified = { transactionId: string; purchasedAt: Date };

class NotValid extends Error {}

// ---------------------------------------------------------------- Apple --

async function appleToken(): Promise<string> {
  const key = await importPKCS8(requireEnv('APPLE_IAP_PRIVATE_KEY').replaceAll('\\n', '\n'), 'ES256');
  return new SignJWT({ bid: requireEnv('APPLE_BUNDLE_ID') })
    .setProtectedHeader({ alg: 'ES256', kid: requireEnv('APPLE_IAP_KEY_ID'), typ: 'JWT' })
    .setIssuer(requireEnv('APPLE_IAP_ISSUER_ID'))
    .setIssuedAt()
    .setExpirationTime('5m')
    .setAudience('appstoreconnect-v1')
    .sign(key);
}

async function verifyApple(userId: string, productId: string, transactionId: string): Promise<Verified> {
  const hosts = ['https://api.storekit.itunes.apple.com'];
  if (Deno.env.get('APPLE_ALLOW_SANDBOX') === 'true') hosts.push('https://api.storekit-sandbox.itunes.apple.com');
  const token = await appleToken();

  for (const host of hosts) {
    const res = await fetch(`${host}/inApps/v1/transactions/${encodeURIComponent(transactionId)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 404) continue;
    if (!res.ok) throw new Error(`Apple answered ${res.status}: ${await res.text()}`);

    // Read over HTTPS straight from Apple, so the signed payload can be trusted.
    const { signedTransactionInfo } = await res.json();
    const tx = decodeJwt(signedTransactionInfo) as Record<string, unknown>;
    if (tx.bundleId !== requireEnv('APPLE_BUNDLE_ID')) throw new NotValid('Wrong app');
    if (tx.productId !== productId) throw new NotValid('Wrong product');
    if (tx.revocationDate) throw new NotValid('This purchase was refunded');
    if (String(tx.appAccountToken ?? '').toLowerCase() !== userId.toLowerCase()) {
      throw new NotValid('This purchase belongs to another account');
    }
    return { transactionId: String(tx.transactionId), purchasedAt: new Date(Number(tx.purchaseDate)) };
  }
  throw new NotValid('Apple does not know this purchase yet. Please try again in a few minutes.');
}

// --------------------------------------------------------------- Google --

async function googleAccessToken(): Promise<string> {
  const account = JSON.parse(requireEnv('GOOGLE_SERVICE_ACCOUNT_JSON'));
  const key = await importPKCS8(account.private_key, 'RS256');
  const assertion = await new SignJWT({ scope: 'https://www.googleapis.com/auth/androidpublisher' })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
    .setIssuer(account.client_email)
    .setAudience('https://oauth2.googleapis.com/token')
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(key);
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  });
  if (!res.ok) throw new Error(`Google sign-in failed: ${res.status} ${await res.text()}`);
  return (await res.json()).access_token;
}

async function verifyGoogle(userId: string, productId: string, purchaseToken: string): Promise<Verified> {
  const pkg = requireEnv('GOOGLE_PACKAGE_NAME');
  const url =
    `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(pkg)}` +
    `/purchases/products/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(purchaseToken)}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${await googleAccessToken()}` } });
  if (res.status === 404 || res.status === 410) throw new NotValid('Google does not know this purchase.');
  if (!res.ok) throw new Error(`Google answered ${res.status}: ${await res.text()}`);

  const p = await res.json();
  // purchaseState: 0 = purchased, 1 = cancelled, 2 = pending (e.g. waiting for a parent).
  if (p.purchaseState === 2) throw new NotValid('The purchase is still waiting for approval.');
  if (p.purchaseState !== 0) throw new NotValid('This purchase was cancelled.');
  if (String(p.obfuscatedExternalAccountId ?? '') !== userId) {
    throw new NotValid('This purchase belongs to another account');
  }
  return { transactionId: p.orderId ?? purchaseToken, purchasedAt: new Date(Number(p.purchaseTimeMillis)) };
}

// ----------------------------------------------------------------- main --

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return fail('Use POST', 405);

  try {
    const admin = adminClient();
    const userId = await callerId(req, admin);
    if (!userId) return fail('Please sign in again.', 401);

    const body = (await req.json()) as Body;
    if (body.productId !== requireEnv('PREMIUM_PRODUCT_ID')) return fail('Unknown product');

    let verified: Verified;
    if (body.platform === 'ios' && body.transactionId) {
      verified = await verifyApple(userId, body.productId, body.transactionId);
    } else if (body.platform === 'android' && body.purchaseToken) {
      verified = await verifyGoogle(userId, body.productId, body.purchaseToken);
    } else {
      return fail('Missing purchase details');
    }

    const { data: premiumUntil, error } = await admin.rpc('grant_premium', {
      p_user_id: userId,
      p_platform: body.platform,
      p_product_id: body.productId,
      p_transaction_id: verified.transactionId,
      p_purchased_at: verified.purchasedAt.toISOString(),
    });
    if (error) {
      if (error.message.includes('another account')) return fail('This purchase belongs to another account.', 409);
      throw error;
    }
    return json({ premiumUntil });
  } catch (e) {
    if (e instanceof NotValid) return fail(e.message, 422);
    console.error('verify-purchase failed', e);
    return fail('We could not check the purchase right now. It is safe: please try again in a few minutes.', 502);
  }
});
