import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Banner, Body, Button, Card, Chip, Field, Heading, Row, Screen, Title } from '@/components/ui';
import { CATEGORIES, INTERESTS, MAX_VIDEO_SECONDS } from '@/constants/interests';
import { useAuth } from '@/lib/auth';
import { MEDIA_BUCKET, friendlyError, parseTags } from '@/lib/posts';
import { supabase } from '@/lib/supabase';
import type { Enums } from '@/types/database';
import { theme } from '@/theme';

type Picked = { uri: string; mimeType: string; ext: string; seconds?: number };
type Ingredient = { name: string; amount: string };

const DIFFICULTIES: { value: Enums<'difficulty'>; label: string }[] = [
  { value: 'easy', label: '⭐ Easy' },
  { value: 'medium', label: '⭐⭐ Medium' },
  { value: 'hard', label: '⭐⭐⭐ Hard' },
];
const MESS = [
  { value: 1, label: '🧽 Tidy' },
  { value: 2, label: '💦 A bit messy' },
  { value: 3, label: '🌊 Very messy' },
];

function extFrom(asset: ImagePicker.ImagePickerAsset, fallback: string) {
  const fromName = asset.fileName?.split('.').pop();
  const fromMime = asset.mimeType?.split('/').pop();
  const ext = (fromName || fromMime || fallback).toLowerCase();
  return ext === 'quicktime' ? 'mov' : ext === 'jpeg' ? 'jpg' : ext;
}

async function upload(userId: string, file: Picked) {
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${file.ext}`;
  const body = await (await fetch(file.uri)).arrayBuffer();
  const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, body, { contentType: file.mimeType });
  if (error) throw error;
  return path;
}

export default function CreateScreen() {
  const { userId, canParticipate, isKid } = useAuth();
  const [video, setVideo] = useState<Picked | null>(null);
  const [cover, setCover] = useState<Picked | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<Enums<'pin_category'>>('slime');
  const [interests, setInterests] = useState<string[]>([]);
  const [tags, setTags] = useState('');
  const [difficulty, setDifficulty] = useState<Enums<'difficulty'>>('easy');
  const [minutes, setMinutes] = useState('');
  const [mess, setMess] = useState(1);
  const [ingredients, setIngredients] = useState<Ingredient[]>([{ name: '', amount: '' }]);
  const [steps, setSteps] = useState<string[]>(['']);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (!canParticipate) {
    return (
      <Screen>
        <Title>Share a recipe</Title>
        <Banner tone="warn">
          {isKid
            ? 'Your grown-up needs to say yes before you can post. Ask them to check their email!'
            : 'Posting is not available for your account yet.'}
        </Banner>
      </Screen>
    );
  }

  if (done) {
    return (
      <Screen>
        <Text style={{ fontSize: 48, textAlign: 'center' }}>🎉</Text>
        <Title center>Your pin is live!</Title>
        <Body center soft>
          Everyone can see it now. If something looks wrong, others can report it and a helper will take a look. You
          can find it on your Me page.
        </Body>
        <Button label="Make another" onPress={() => setDone(false)} />
        <Button label="Go to my page" variant="secondary" onPress={() => router.navigate('/profile')} />
      </Screen>
    );
  }

  const pickVideo = async () => {
    setError(null);
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['videos'],
      allowsEditing: true,
      videoMaxDuration: MAX_VIDEO_SECONDS,
      quality: 1,
    });
    if (res.canceled) return;
    const a = res.assets[0];
    const seconds = a.duration ? Math.round(a.duration / 1000) : undefined;
    if (seconds && seconds > MAX_VIDEO_SECONDS) {
      setError(`Videos can be up to ${MAX_VIDEO_SECONDS} seconds. Trim it and try again!`);
      return;
    }
    setVideo({ uri: a.uri, mimeType: a.mimeType ?? 'video/mp4', ext: extFrom(a, 'mp4'), seconds });
  };

  const pickCover = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [3, 4], quality: 0.8 });
    if (res.canceled) return;
    const a = res.assets[0];
    setCover({ uri: a.uri, mimeType: a.mimeType ?? 'image/jpeg', ext: extFrom(a, 'jpg') });
  };

  const cleanIngredients = ingredients.filter((i) => i.name.trim());
  const cleanSteps = steps.map((s) => s.trim()).filter(Boolean);
  const valid =
    title.trim().length >= 3 && (video || cover) && cleanIngredients.length > 0 && cleanSteps.length > 0;

  const submit = async () => {
    if (!userId || !valid) return;
    setBusy(true);
    setError(null);
    let postId: string | null = null;
    try {
      const [videoPath, coverPath] = await Promise.all([
        video ? upload(userId, video) : Promise.resolve(null),
        cover ? upload(userId, cover) : Promise.resolve(null),
      ]);
      const mins = parseInt(minutes, 10);
      const { data: post, error: postErr } = await supabase
        .from('posts')
        .insert({
          author_id: userId,
          title: title.trim(),
          description: description.trim() || null,
          category,
          video_path: videoPath,
          cover_path: coverPath,
          video_seconds: video?.seconds ? Math.max(1, Math.min(MAX_VIDEO_SECONDS, video.seconds)) : null,
          difficulty,
          time_minutes: mins > 0 ? Math.min(mins, 600) : null,
          mess_level: mess,
          tags: parseTags(tags),
        })
        .select('id')
        .single();
      if (postErr) throw postErr;
      postId = post.id;

      const results = await Promise.all([
        supabase.from('post_ingredients').insert(
          cleanIngredients.map((i, idx) => ({
            post_id: post.id,
            position: idx + 1,
            name: i.name.trim().slice(0, 80),
            amount: i.amount.trim().slice(0, 40) || null,
          }))
        ),
        supabase
          .from('post_steps')
          .insert(cleanSteps.map((body, idx) => ({ post_id: post.id, position: idx + 1, body: body.slice(0, 300) }))),
        interests.length
          ? supabase.from('post_interests').insert(interests.map((interest_slug) => ({ post_id: post.id, interest_slug })))
          : Promise.resolve({ error: null }),
      ]);
      const failed = results.find((r) => r.error);
      if (failed?.error) throw failed.error;

      // Reset the form.
      setVideo(null);
      setCover(null);
      setTitle('');
      setDescription('');
      setInterests([]);
      setTags('');
      setMinutes('');
      setIngredients([{ name: '', amount: '' }]);
      setSteps(['']);
      setDone(true);
    } catch (e) {
      // Don't leave a half-made pin behind.
      if (postId) await supabase.from('posts').delete().eq('id', postId);
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Title>Share a recipe ✨</Title>

      <Row style={{ alignItems: 'stretch' }}>
        <Pressable style={styles.mediaBox} onPress={pickVideo}>
          <Text style={styles.mediaIcon}>{video ? '✅' : '🎬'}</Text>
          <Text style={styles.mediaText}>
            {video ? `Video added${video.seconds ? ` (${video.seconds}s)` : ''}` : `Add video\n(up to ${MAX_VIDEO_SECONDS}s)`}
          </Text>
        </Pressable>
        <Pressable style={styles.mediaBox} onPress={pickCover}>
          {cover ? (
            <Image source={{ uri: cover.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
          ) : (
            <>
              <Text style={styles.mediaIcon}>🖼️</Text>
              <Text style={styles.mediaText}>Add cover photo{'\n'}(optional)</Text>
            </>
          )}
        </Pressable>
      </Row>
      <Body soft>Videos show in a tall 3:4 frame, so keep the slime in the middle of the shot.</Body>
      <Body soft>Tip: show your hands and the slime, never your face, name or school.</Body>

      <Field label="Title" value={title} onChangeText={setTitle} maxLength={80} placeholder="Galaxy cloud slime" />
      <Field
        label="Description (optional)"
        value={description}
        onChangeText={setDescription}
        maxLength={500}
        multiline
        style={{ minHeight: 80 }}
      />

      <Heading>Category</Heading>
      <Row wrap>
        {CATEGORIES.map((c) => (
          <Chip key={c.value} label={c.label} selected={category === c.value} onPress={() => setCategory(c.value)} />
        ))}
      </Row>

      <Heading>What kind is it?</Heading>
      <Row wrap>
        {INTERESTS.map((i) => (
          <Chip
            key={i.slug}
            label={i.label}
            color={theme.colors.mint}
            selected={interests.includes(i.slug)}
            onPress={() =>
              setInterests((p) => (p.includes(i.slug) ? p.filter((s) => s !== i.slug) : [...p, i.slug]))
            }
          />
        ))}
      </Row>
      <Field
        label="Tags"
        value={tags}
        onChangeText={setTags}
        autoCapitalize="none"
        placeholder="glitter, galaxy, no glue"
        hint="Separate with commas. Up to 10."
      />

      <Heading>Difficulty</Heading>
      <Row wrap>
        {DIFFICULTIES.map((d) => (
          <Chip key={d.value} label={d.label} selected={difficulty === d.value} onPress={() => setDifficulty(d.value)} />
        ))}
      </Row>
      <Heading>Mess level</Heading>
      <Row wrap>
        {MESS.map((m) => (
          <Chip key={m.value} label={m.label} selected={mess === m.value} onPress={() => setMess(m.value)} />
        ))}
      </Row>
      <Field label="Time (minutes)" value={minutes} onChangeText={setMinutes} keyboardType="number-pad" maxLength={3} />

      <Card>
        <Heading>🧴 Ingredients</Heading>
        {ingredients.map((ing, idx) => (
          <Row key={idx}>
            <View style={{ flex: 2 }}>
              <Field
                label={`#${idx + 1}`}
                value={ing.name}
                maxLength={80}
                placeholder="Clear glue"
                onChangeText={(v) => setIngredients((p) => p.map((x, i) => (i === idx ? { ...x, name: v } : x)))}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Amount"
                value={ing.amount}
                maxLength={40}
                placeholder="1 cup"
                onChangeText={(v) => setIngredients((p) => p.map((x, i) => (i === idx ? { ...x, amount: v } : x)))}
              />
            </View>
          </Row>
        ))}
        <Row>
          <Button label="+ Ingredient" variant="secondary" onPress={() => setIngredients((p) => [...p, { name: '', amount: '' }])} />
          {ingredients.length > 1 ? (
            <Button label="Remove last" variant="ghost" onPress={() => setIngredients((p) => p.slice(0, -1))} />
          ) : null}
        </Row>
      </Card>

      <Card>
        <Heading>📋 Steps</Heading>
        {steps.map((step, idx) => (
          <Field
            key={idx}
            label={`Step ${idx + 1}`}
            value={step}
            maxLength={300}
            multiline
            onChangeText={(v) => setSteps((p) => p.map((x, i) => (i === idx ? v : x)))}
          />
        ))}
        <Row>
          <Button label="+ Step" variant="secondary" onPress={() => setSteps((p) => [...p, ''])} />
          {steps.length > 1 ? <Button label="Remove last" variant="ghost" onPress={() => setSteps((p) => p.slice(0, -1))} /> : null}
        </Row>
      </Card>

      {error ? <Banner tone="error">{error}</Banner> : null}
      {!valid ? <Body soft>Add a video or photo, a title, 1+ ingredient and 1+ step to post.</Body> : null}
      <Button label={busy ? 'Uploading…' : 'Post'} onPress={submit} disabled={!valid} loading={busy} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  mediaBox: {
    flex: 1,
    aspectRatio: 3 / 4,
    borderRadius: theme.radii.card,
    borderWidth: theme.borders.width,
    borderStyle: 'dashed',
    borderColor: theme.colors.bubblegum,
    backgroundColor: theme.colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
    overflow: 'hidden',
  },
  mediaIcon: { fontSize: 36 },
  mediaText: { fontFamily: theme.fonts.bodyBold, fontSize: theme.fontSizes.small, color: theme.colors.plum, textAlign: 'center' },
});
