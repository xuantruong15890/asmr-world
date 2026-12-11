import { useState } from 'react';

import { Banner, Body, Button, Card, Field, Heading } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { cleanPasscode, hasPasscode, PASSCODE_LENGTH, passcodeProblem, savePasscode } from '@/lib/passcode';
import { friendlyError } from '@/lib/posts';

/**
 * "Save my account with a secret passcode" on the Me page. After this they
 * can sign in on any phone with profile name + passcode, no email needed.
 * Works for guest accounts and for accounts saved with an email.
 */
export function PasscodeCard() {
  const { session, profile, isGuest, refresh } = useAuth();
  const user = session?.user;
  const saved = hasPasscode(user);

  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'info' | 'error' | 'ok'; text: string } | null>(null);

  if (!user || !profile) return null;

  const problem = code.length === PASSCODE_LENGTH ? passcodeProblem(code) : null;
  const mismatch = again.length === PASSCODE_LENGTH && again !== code;
  const ready = code.length === PASSCODE_LENGTH && !problem && again === code;

  const save = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await savePasscode(code);
      await refresh();
      setCode('');
      setAgain('');
      setOpen(false);
      setMessage({
        tone: 'ok',
        text: `Saved! 🎉 On any phone, tap "I have an account" and type ${profile.display_name} + your passcode.`,
      });
    } catch (e) {
      setMessage({ tone: 'error', text: friendlyError(e) });
    } finally {
      setBusy(false);
    }
  };

  const showForm = !saved || open;

  return (
    <Card>
      <Heading>{saved ? '🔐 My secret passcode' : '🔐 Save my account with a secret passcode'}</Heading>
      {saved ? (
        <Body soft>
          Sign in on any phone with your profile name <Body>{profile.display_name}</Body> and your 6-number passcode.
        </Body>
      ) : (
        <Body soft>
          {isGuest
            ? 'Right now your account lives only on this phone. Pick 6 secret numbers so you can sign in anywhere with your profile name '
            : 'Pick 6 secret numbers so you can also sign in with your profile name '}
          <Body>{profile.display_name}</Body>. Don&apos;t share it with friends!
        </Body>
      )}
      {showForm ? (
        <>
          <Field
            label={saved ? 'New passcode' : 'Secret passcode'}
            value={code}
            onChangeText={(t) => setCode(cleanPasscode(t))}
            secureTextEntry
            keyboardType="number-pad"
            autoComplete="new-password"
            maxLength={PASSCODE_LENGTH}
            placeholder="6 numbers"
            hint="Easy for you to remember, hard for others to guess. Not 123456 or 111111."
          />
          <Field
            label="Type it again"
            value={again}
            onChangeText={(t) => setAgain(cleanPasscode(t))}
            secureTextEntry
            keyboardType="number-pad"
            autoComplete="new-password"
            maxLength={PASSCODE_LENGTH}
            placeholder="6 numbers"
          />
          {problem ? <Banner tone="warn">{problem}</Banner> : null}
          {mismatch ? <Banner tone="warn">The two passcodes are not the same.</Banner> : null}
          <Button label={saved ? 'Save new passcode' : 'Save passcode'} onPress={save} disabled={!ready} loading={busy} />
          {saved ? <Button label="Cancel" variant="ghost" onPress={() => setOpen(false)} disabled={busy} /> : null}
        </>
      ) : (
        <Button label="Change passcode" variant="secondary" onPress={() => setOpen(true)} />
      )}
      {message ? <Banner tone={message.tone}>{message.text}</Banner> : null}
    </Card>
  );
}
