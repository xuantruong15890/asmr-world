import { router } from 'expo-router';

import { Body, Button, Card, Heading } from '@/components/ui';
import { resetDraft } from '@/lib/signup';

/** Starts the normal sign-up (birth year first, grown-up step for kids). */
export function startJoining() {
  resetDraft();
  router.push('/about-you');
}

/**
 * Shown in watch-only mode when someone taps like, save, comment, post or
 * report. Nothing happens until they choose to join.
 */
export function JoinPrompt({ onClose }: { onClose: () => void }) {
  return (
    <Card>
      <Heading>Join to do this ✨</Heading>
      <Body soft>
        Liking, saving, commenting, posting and reporting need a free Tingles account. Joining asks your birth year
        first, and kids under 13 need a grown-up to say yes.
      </Body>
      <Button label="Join Tingles" onPress={startJoining} />
      <Button label="Keep watching" variant="ghost" onPress={onClose} />
    </Card>
  );
}
