import { useAuth } from '@/lib/auth';
import { Banner, Body, Card, Mochi, Screen, Title } from '@/components/ui';

/**
 * Shown when the phone has no internet. Without Premium the app cannot be used
 * offline (spec decision). Premium members will see their downloaded boards here.
 */
export function OfflineScreen() {
  const { isPremium } = useAuth();
  return (
    <Screen>
      <Mochi />
      <Title center>No internet</Title>
      <Body center soft>
        Mochi can&apos;t reach the slime world right now. Check your Wi-Fi or mobile data and we&apos;ll come back
        automatically.
      </Body>
      {isPremium ? (
        <Card>
          <Title>Your offline boards</Title>
          <Body soft>
            Downloaded boards will appear here so you can keep watching without internet.
          </Body>
          <Banner tone="warn">Offline downloads are coming in the next update.</Banner>
        </Card>
      ) : (
        <Banner tone="info">
          With Premium you can watch the boards you saved even without internet.
        </Banner>
      )}
    </Screen>
  );
}
