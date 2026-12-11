import { Text } from 'react-native';

import { BuyPremium } from '@/components/BuyPremium';
import { Banner, Body, Card, Heading, Screen, Title } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { PREMIUM, premiumReminder } from '@/lib/premium';

/**
 * Premium = watch saved boards offline. One payment, lasts 3 years, never
 * renews by itself. Purchase goes through the App Store / Google Play only
 * (kids: the parent approves with Ask to Buy / Family Link). See BuyPremium.
 */
export default function PremiumScreen() {
  const { isKid, isPremium, settings } = useAuth();
  const reminder = premiumReminder(settings?.premium_expires_at ?? null);

  return (
    <Screen edges={['bottom']}>
      <Text style={{ fontSize: 56, textAlign: 'center' }}>👑</Text>
      <Title center>ASMR World Premium</Title>

      {isPremium ? (
        <Banner tone="ok">
          You have Premium until {new Date(settings!.premium_expires_at!).toLocaleDateString()}. Thank you! 💖
        </Banner>
      ) : null}
      {reminder ? <Banner tone="warn">{reminder}</Banner> : null}

      <Card>
        <Heading>What you get</Heading>
        <Body>📥 Save boards to your phone and watch them without internet</Body>
        <Body>✈️ Perfect for car trips and places with no Wi-Fi</Body>
        <Body>💖 Everything else in ASMR World stays free</Body>
      </Card>

      <Card>
        <Heading>Price</Heading>
        <Title>{PREMIUM.priceLabel}</Title>
        <Body soft>
          Pay once for {PREMIUM.years} years. It never renews by itself. We&apos;ll remind you {PREMIUM.reminderDays} days
          before it ends.
        </Body>
      </Card>

      {isKid ? (
        <Banner tone="info">
          A grown-up has to approve the purchase on their phone (Ask to Buy on iPhone, Family Link on Android).
        </Banner>
      ) : null}

      <BuyPremium />
      <Body center soft>
        Paid through {'the App Store or Google Play'}. Refunds are handled by Apple or Google.
      </Body>
    </Screen>
  );
}
