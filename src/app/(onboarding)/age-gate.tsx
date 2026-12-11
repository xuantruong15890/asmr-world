import { router } from 'expo-router';
import { useState } from 'react';

import { Banner, Body, Button, Chip, Row, Screen, Title } from '@/components/ui';

const THIS_YEAR = new Date().getFullYear();
// A neutral list (no hint about the minimum age), newest first.
const YEARS = Array.from({ length: 70 }, (_, i) => THIS_YEAR - 3 - i);

/**
 * Neutral age question. Only the birth year is kept. The server repeats the
 * check: under 10 cannot join, 10 to 12 get a kid account, 13+ a teen account.
 */
export default function AgeGateScreen() {
  const [year, setYear] = useState<number | null>(null);
  const [blocked, setBlocked] = useState(false);

  const next = () => {
    if (!year) return;
    // Same rule as the server: birth year only, so round age down.
    const age = THIS_YEAR - year - 1;
    if (age < 10) {
      setBlocked(true);
      return;
    }
    router.push({ pathname: '/account', params: { birthYear: String(year) } });
  };

  if (blocked) {
    return (
      <Screen>
        <Title center>Thanks for stopping by! 💕</Title>
        <Body center>ASMR World is for ages 10 and up. Come back when you&apos;re a little older!</Body>
      </Screen>
    );
  }

  return (
    <Screen>
      <Title>What year were you born?</Title>
      <Body soft>We only keep the year. It helps us keep everyone safe.</Body>
      <Row wrap>
        {YEARS.map((y) => (
          <Chip key={y} label={String(y)} selected={y === year} onPress={() => setYear(y)} />
        ))}
      </Row>
      {year ? <Banner tone="info">You picked {year}.</Banner> : null}
      <Button label="Next" onPress={next} disabled={!year} />
    </Screen>
  );
}
