import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Banner, Body, Button, Chip, Field, Heading, Row, Screen, Title } from '@/components/ui';
import { AVATAR_COLORS, AVATAR_STICKERS, NAME_WORDS_A, NAME_WORDS_B, isNameAllowed } from '@/constants/profile';
import { useAuth } from '@/lib/auth';
import { friendlyError } from '@/lib/posts';
import { supabase } from '@/lib/supabase';
import { theme } from '@/theme';

const randomNumber = () => String(10 + Math.floor(Math.random() * 90));

/**
 * Kids build a name from two word lists plus a number (like GlitterPanda42),
 * so they never type their real name. Teens may type their own (checked).
 */
export default function ProfileNameScreen() {
  const { userId, isKid, settings, refresh } = useAuth();
  const [wordA, setWordA] = useState<string>(NAME_WORDS_A[0]);
  const [wordB, setWordB] = useState<string>(NAME_WORDS_B[0]);
  const [num, setNum] = useState(randomNumber);
  const [typed, setTyped] = useState('');
  const [color, setColor] = useState<string>(AVATAR_COLORS[0].value);
  const [sticker, setSticker] = useState<string>(AVATAR_STICKERS[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const name = isKid || !typed ? `${wordA}${wordB}${num}` : typed.trim();
  const nameOk = isNameAllowed(name);

  const save = async () => {
    if (!userId) return;
    setBusy(true);
    setError(null);
    const { error: err } = await supabase
      .from('profiles')
      .insert({ id: userId, display_name: name, avatar: { color, sticker } });
    if (err) {
      setBusy(false);
      setError(friendlyError(err));
      return;
    }
    await refresh();
    setBusy(false);
    if (isKid && settings?.parent_consent === 'pending') router.replace('/parent-consent');
    else router.replace('/interests');
  };

  return (
    <Screen>
      <Title>Pick your name</Title>
      <Body soft>This is what others see. Never use your real name!</Body>

      <View style={styles.preview}>
        <View style={[styles.avatar, { backgroundColor: color }]}>
          <Text style={{ fontSize: 34 }}>{sticker}</Text>
        </View>
        <Text style={styles.name}>@{name}</Text>
      </View>

      <Heading>Word 1</Heading>
      <Row wrap>
        {NAME_WORDS_A.map((w) => (
          <Chip key={w} label={w} selected={w === wordA && (isKid || !typed)} onPress={() => { setWordA(w); setTyped(''); }} />
        ))}
      </Row>
      <Heading>Word 2</Heading>
      <Row wrap>
        {NAME_WORDS_B.map((w) => (
          <Chip key={w} label={w} selected={w === wordB && (isKid || !typed)} onPress={() => { setWordB(w); setTyped(''); }} />
        ))}
      </Row>
      <Button label={`🎲 New number (${num})`} variant="secondary" onPress={() => setNum(randomNumber())} />

      {!isKid ? (
        <Field
          label="Or type your own"
          value={typed}
          onChangeText={setTyped}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={24}
          hint="3 to 24 letters, numbers or _ . No real names, please."
        />
      ) : null}

      <Heading>Your sticker</Heading>
      <Row wrap>
        {AVATAR_STICKERS.map((s) => (
          <Pressable key={s} onPress={() => setSticker(s)} style={[styles.pick, s === sticker && styles.picked]}>
            <Text style={{ fontSize: 26 }}>{s}</Text>
          </Pressable>
        ))}
      </Row>
      <Row wrap>
        {AVATAR_COLORS.map((c) => (
          <Pressable
            key={c.value}
            accessibilityLabel={c.label}
            onPress={() => setColor(c.value)}
            style={[styles.swatch, { backgroundColor: c.value }, c.value === color && styles.picked]}
          />
        ))}
      </Row>

      {!nameOk ? <Banner tone="warn">That name can&apos;t be used. Try another one.</Banner> : null}
      {error ? <Banner tone="error">{error}</Banner> : null}
      <Button label="That's me!" onPress={save} disabled={!nameOk} loading={busy} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  preview: { alignItems: 'center', gap: theme.spacing.sm, paddingVertical: theme.spacing.md },
  avatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: theme.borders.width,
    borderColor: theme.borders.color,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { fontFamily: theme.fonts.heading, fontSize: theme.fontSizes.large, color: theme.colors.plum },
  pick: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.white,
    borderWidth: theme.borders.width,
    borderColor: theme.colors.bubblegumSoft,
  },
  swatch: { width: 40, height: 40, borderRadius: 20, borderWidth: theme.borders.width, borderColor: theme.colors.white },
  picked: { borderColor: theme.colors.plum },
});
