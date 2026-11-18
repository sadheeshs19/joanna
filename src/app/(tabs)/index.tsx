import { router, useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { Button, Card, Screen, Txt } from '@/components/ui';
import { Colors, Fonts, Space } from '@/constants/theme';
import { PrayingTogether } from '@/components/praying-together';
import { SkyBody } from '@/components/sky-body';
import { SnowCap, knockSnow } from '@/components/snow-cap';
import { skyAt } from '@/lib/sky';
import { Snowfall } from '@/components/snowfall';
import { adventStartsIn, adventTonight } from '@/lib/advent';
import { christmasReady, christmasThemeOn, dismissIconSuggestion, isChristmasDay, isChristmasLook, setChristmasIcon, shouldSuggestIcon, shouldUnwrap, Xmas } from '@/lib/christmas';
import { getPreviewDay, nightKey, prepareAhead } from '@/lib/api';
import { dayKey, nightAccess, nowAccess } from '@/lib/access';
import { usePurchases } from '@/lib/purchases';
import { verseFor } from '@/lib/scripture';
import { refreshReminders } from '@/lib/reminders';
import { RequestFollowUp } from '@/components/request-followup';
import { FamilyHome } from '@/components/family-home';
import { recapReady } from '@/lib/recap';
import { useStore } from '@/lib/store';
import { MILESTONES, streakInfo } from '@/lib/streak';
import { maybeAskForReview } from '@/lib/review';
import { WelcomeTour } from '@/components/welcome-tour';
import { CHILD } from '@/lib/kids';
import { KidsSummary } from '@/components/kids-summary';

const MOMENTS = ['Anxious', 'Healing', 'Big day', 'Thankful', "Can't sleep", 'Grieving'];

function greeting(d = new Date()) {
  const h = d.getHours();
  // after midnight it is still night, not morning, for someone up late
  if (h >= 4 && h < 12) return 'Good morning';
  if (h >= 12 && h < 17) return 'Good afternoon';
  if (h >= 17 && h < 21) return 'Good evening';
  return 'Good night';
}

export default function Home() {
  const { profile, requests, updateProfile } = useStore();
  const { isPremium } = usePurchases();
  const [situation, setSituation] = useState('');
  const advent = adventTonight();
  const startsIn = adventStartsIn();
  // Re-read the date each time Home is shown (the night changes, or a preview date was set).
  const [, setShown] = useState(0);
  useFocusEffect(
    useCallback(() => {
      setShown((n) => n + 1);
      // In the season, the first visit asks people to "unwrap" Christmas.
      christmasReady()
        .then(() => {
          if (shouldUnwrap()) router.push('/christmas' as never);
        })
        .catch(() => {});
    }, []),
  );
  const festive = christmasThemeOn();
  const [suggestIcon, setSuggestIcon] = useState(false);
  useEffect(() => {
    // The first time Joanna opens in the season, introduce "24 Nights to Christmas";
    // the icon suggestion waits until after that.
    christmasReady()
      .then(async () => {
        setShown((n) => n + 1); // redraw now the Christmas setting is known
        if (christmasThemeOn() || !isChristmasLook()) setSuggestIcon(await shouldSuggestIcon());
      })
      .catch(() => {});
  }, []);
  // the first two weeks start with "Who God says I am" verses, counted from the first day
  useEffect(() => {
    if (!profile.startedOn) updateProfile({ startedOn: dayKey() });
  }, [profile.startedOn, updateProfile]);
  // keep the morning cards rolling forward and the evening reminder naming the family
  useEffect(() => {
    if (profile.startedOn) refreshReminders(profile);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.startedOn, profile.name, profile.morningReminderHour, profile.family.length]);
  const verse: { text: string; ref: string; hook?: string } = advent ? { text: advent.text, ref: advent.ref } : verseFor(profile.startedOn);
  const open = requests.filter((r) => r.status === 'open' && r.includeTonight);
  const firstFamily = profile.family[0]?.name;

  // Tonight's bedtime prayer: premium, free in the season (1 to 25 December), the one free first prayer, or locked.
  const access = nightAccess(profile, isPremium);
  const freeTonight = access !== 'locked';
  const freeNow = nowAccess(profile, isPremium) !== 'locked';
  const streakNow = streakInfo(profile.prayedNights);
  const nights = streakNow.count;
  useFocusEffect(
    useCallback(() => {
      const hit = MILESTONES.find((m) => m === nights);
      // three nights in a row, each prayer heard to the end: the recap of what those nights held
      if (!profile.recapShown && streakNow.prayedTonight && recapReady(profile)) {
        updateProfile({ recapShown: true, celebrated: [...new Set([...(profile.celebrated ?? []), 3])] });
        const t = setTimeout(() => router.push('/recap' as never), 600);
        return () => clearTimeout(t);
      }
      if (hit && streakNow.prayedTonight && !(profile.celebrated ?? []).includes(hit)) {
        updateProfile({ celebrated: [...(profile.celebrated ?? []), hit] });
        const t = setTimeout(() => router.push({ pathname: '/streak', params: { celebrate: String(hit) } }), 600);
        return () => clearTimeout(t);
      }
      // after three nights in a row, ask once for a rating (the store's own sheet, easy to dismiss)
      if (nights >= 3 && streakNow.prayedTonight) {
        const t = setTimeout(() => maybeAskForReview(), 1500);
        return () => clearTimeout(t);
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [nights, streakNow.prayedTonight]),
  );
  // Whether tonight's bedtime prayer has been played (by the real date, not a preview date).
  const prayedTonight = (profile.prayedNights ?? []).includes(nightKey(new Date()));

  // Prepare the prayer ahead of time so it plays at once: tonight's in the evening, the blessing in the morning.
  useEffect(() => {
    const h = new Date().getHours();
    if (h >= 17 || h < 4) {
      if (isPremium || freeTonight) prepareAhead('night', profile, requests);
    } else if (h < 11 && isPremium) {
      prepareAhead('morning', profile, requests);
    }
    // Only when the screen opens or the plan changes; edits are picked up the next time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPremium]);

  const premiumOr = (go: () => void) => {
    if (isPremium || __DEV__) go();
    else router.push({ pathname: '/onboarding/paywall', params: { from: 'app' } });
  };

  // A bedtime prayer for a child in the family, said by name.
  const kidsPrayer = () => {
    const kids = profile.family.filter((f) => CHILD.test(f.relation));
    // the child slides to pray first: hands together, a candle lights, then the prayer
    const play = (name: string, relation: string) => router.push({ pathname: '/kids-start', params: { child: name, childRelation: relation } });
    if (kids.length === 1) return play(kids[0].name, kids[0].relation);
    if (kids.length > 1) {
      Alert.alert('Who is it for?', undefined, [...kids.slice(0, 6).map((k) => ({ text: k.name, onPress: () => play(k.name, k.relation) })), { text: 'Cancel', style: 'cancel' as const }]);
      return;
    }
    Alert.alert('Add a child first', 'Add your child in the Family tab, with a relation like Son, Daughter or Grandchild, and Joanna will pray for them by name.', [
      { text: 'Not now', style: 'cancel' },
      { text: 'Go to Family', onPress: () => router.push('/family' as never) },
    ]);
  };

  // One "Pray now" a day is free; the player notes it as used once it starts.
  const prayNow = (text: string) => {
    const t = text.trim();
    if (!t) return;
    const go = () => router.push({ pathname: '/player', params: { kind: 'now', situation: t } });
    if (freeNow) go();
    else premiumOr(go);
    setSituation('');
  };

  // The sky follows the time of day (the Christmas look takes over the tonight card in the season).
  const sky = skyAt();
  const [verseOpen, setVerseOpen] = useState(false);
  // White clock and battery over the night sky, only while Home is showing.
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle(sky.name === 'night' ? 'light' : 'dark');
      return () => setStatusBarStyle('dark');
    }, [sky.name]),
  );
  const preview = getPreviewDay();
  const today = (preview ? new Date(`${preview}T21:00:00`) : new Date()).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

  // swiping the page up or down shakes snow off the Christmas card: the faster the swipe, the more falls
  const lastScroll = useRef({ y: 0, t: 0, knocked: 0 });
  const onSwipe = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    const now = Date.now();
    const l = lastScroll.current;
    const speed = l.t ? Math.abs(y - l.y) / Math.max(1, now - l.t) : 0; // points per millisecond
    lastScroll.current = { y, t: now, knocked: l.knocked };
    if (speed > 0.8 && now - l.knocked > 250) {
      lastScroll.current.knocked = now;
      knockSnow(Math.min(1, (speed - 0.5) / 2.5));
    }
  };

  return (
    <Screen sky={sky.top} skyDecor={<SkyBody sky={sky} />} onScroll={festive ? onSwipe : undefined}>
      {/* room in the sky for the sun or moon */}
      <View style={{ height: 14 }} />
      <WelcomeTour />
      <View style={styles.header}>
        <View style={{ flex: 1, gap: 4 }}>
          <Txt variant="small" color={sky.textSoft}>{today}</Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Txt variant="title" color={sky.text} style={{ flexShrink: 1 }}>{greeting()}, {profile.name}</Txt>
          </View>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={() => router.push('/settings')} style={styles.avatar}>
          <Txt variant="label">{profile.name.slice(0, 1).toUpperCase()}</Txt>
        </Pressable>
      </View>

      {startsIn !== null ? (
        <Pressable accessibilityRole="button" onPress={() => router.push('/christmas' as never)} style={styles.soon}>
          <Txt variant="caption" color={Colors.night} style={{ fontFamily: Fonts.sansBold, letterSpacing: 0.6 }}>✦  24 NIGHTS TO CHRISTMAS</Txt>
          <Txt variant="small" color={Colors.inkSoft}>
            Starts {startsIn === 1 ? 'tomorrow night' : `in ${startsIn} nights`}, on 1 December: each bedtime prayer follows the Christmas story, from the first promise to the manger.
          </Txt>
          <Txt variant="small" color={Colors.night} style={{ fontFamily: Fonts.sansBold }}>Find out more ›</Txt>
        </Pressable>
      ) : null}

      {suggestIcon ? (
        <View style={styles.iconOffer}>
          <Txt variant="caption" color={Xmas.gold} style={{ fontFamily: Fonts.sansBold, letterSpacing: 0.6 }}>✦  A CHRISTMAS CANDLE</Txt>
          <Txt variant="small" color={Xmas.cream}>Switch Joanna&apos;s icon to the Christmas candle for the season. It goes back on its own after 6 January.</Txt>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button
              title="Use Christmas icon"
              kind="light"
              small
              onPress={() => {
                setSuggestIcon(false);
                setChristmasIcon(true).catch(() => {});
              }}
            />
            <Button
              title="Not now"
              kind="ghostLight"
              small
              onPress={() => {
                setSuggestIcon(false);
                dismissIconSuggestion();
              }}
            />
          </View>
        </View>
      ) : null}

      <View>
      <Card dark glossy shine={false} gradient={festive ? undefined : sky.card} style={festive ? styles.festive : undefined}>
        {festive ? <View style={styles.ribbon} /> : null}
        {!festive && sky.stars ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {STARS.map(([x, y, size], i) => (
              <Text key={i} style={{ position: 'absolute', right: `${x}%`, top: y, fontSize: size, color: '#FFFFFF', opacity: 0.7 }}>
                ✦
              </Text>
            ))}
          </View>
        ) : null}
        {festive ? <Snowfall /> : null}
        {isChristmasDay() ? (
          <Txt variant="caption" color={Xmas.gold} style={{ fontFamily: Fonts.sansBold, letterSpacing: 0.6 }}>✦  MERRY CHRISTMAS</Txt>
        ) : null}
        {advent ? (
          <Pressable
            style={{ gap: 6 }}
            accessibilityRole="button"
            accessibilityLabel={`24 Nights to Christmas. Night ${advent.night} of 24: ${advent.theme}. About the 24 nights`}
            onPress={() => router.push('/christmas' as never)}>
            <Txt variant="caption" color={Xmas.gold} style={{ fontFamily: Fonts.sansBold, letterSpacing: 0.5 }} numberOfLines={1}>
              ✦  NIGHT {advent.night} OF 24 · {advent.theme.toUpperCase()}
            </Txt>
            <View style={styles.marks}>
              {Array.from({ length: 24 }, (_, i) => (
                <View key={i} style={[styles.mark, i < advent.night - 1 && styles.markDone, i === advent.night - 1 && styles.markNow]} />
              ))}
            </View>
          </Pressable>
        ) : null}
        {prayedTonight ? (
          <View style={[styles.prayedBadge, styles.prayedCorner, festive && { top: 18 }]}>
            <Txt variant="caption" color={Colors.moon} style={{ fontFamily: Fonts.sansBold }}>✓ Prayed</Txt>
          </View>
        ) : null}
        <Text style={styles.tonight} numberOfLines={2}>
          Lord, watch over {profile.name} tonight{firstFamily ? `, and give ${firstFamily} your peace` : ''}.
        </Text>
        {/* one short line: streak, what's free, and journal requests (tap for the streak) */}
        <Pressable accessibilityRole="button" accessibilityLabel="Your prayer streak" onPress={() => router.push('/streak')} hitSlop={8}>
        <Txt variant="caption" color={festive ? Xmas.creamSoft : Colors.moonSoft} numberOfLines={1}>
          {[
            nights >= 1 ? `🕯 ${nights} ${nights === 1 ? 'night' : 'nights'}` : streakNow.welcomeBack ? '🕯 Welcome back' : '☾ About 8 min',
            nights >= 1 ? '☾ About 8 min' : null,
            access === 'season' ? '✦ Free until Christmas' : access === 'first' && !profile.freeNightUsed ? 'First prayer free' : null,
            open.length ? `${open.length} request${open.length > 1 ? 's' : ''} included` : null,
          ]
            .filter(Boolean)
            .join('  ·  ')}
        </Txt>
        </Pressable>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Button
            title={prayedTonight ? 'Listen again' : 'Begin prayer'}
            kind="light"
            onPress={() => {
              const go = () => router.push({ pathname: '/player', params: { kind: 'night' } });
              if (freeTonight) go();
              else premiumOr(go);
            }}
          />
          <Button title="Morning blessing" kind="ghostLight" small onPress={() => premiumOr(() => router.push({ pathname: '/player', params: { kind: 'morning' } }))} style={{ minHeight: 52 }} />
        </View>
        {/* more prayers, as small pills on one row */}
        <View style={styles.pills}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Sleep prayer, about 25 minutes${isPremium ? '' : ', Premium'}`} onPress={() => premiumOr(() => router.push({ pathname: '/player', params: { kind: 'sleep' } }))} style={[styles.pill, festive && styles.pillFestive]}>
            <Txt variant="caption" color={Colors.moon} style={{ fontFamily: Fonts.sansBold }}>☾ Sleep</Txt>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Prayer for a child, about 2 minutes${isPremium ? '' : ', Premium'}`} onPress={() => premiumOr(kidsPrayer)} style={[styles.pill, festive && styles.pillFestive]}>
            <Txt variant="caption" color={Colors.moon} style={{ fontFamily: Fonts.sansBold }}>✶ For a child</Txt>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Past prayers" onPress={() => router.push('/history' as never)} style={[styles.pill, festive && styles.pillFestive]}>
            <Txt variant="caption" color={Colors.moon} style={{ fontFamily: Fonts.sansBold }}>Past ›</Txt>
          </Pressable>
        </View>
      </Card>
        {festive ? <SnowCap /> : null}
      </View>

      {/* Everything below the tonight card sits on a cream sheet that slides up over the sky. */}
      <View style={styles.sheet}>
      <FamilyHome />
      <KidsSummary />
      <RequestFollowUp />
      <Card glossy sheenDelay={0} style={{ backgroundColor: sky.verseBg, gap: 6, paddingVertical: 14 }}>
        <View style={styles.rowBetween}>
          <Txt variant="caption" color={sky.verseAccent} style={{ fontFamily: Fonts.sansBold }}>{advent ? `Night ${advent.night} verse` : verse.hook ? 'Who God says you are' : 'Today\u2019s verse'}</Txt>
          <Pressable accessibilityRole="button" hitSlop={10} onPress={() => router.push({ pathname: '/share-verse', params: { ref: verse.ref, text: verse.text } })}>
            <Txt variant="caption" color={sky.verseAccent} style={{ fontFamily: Fonts.sansBold }}>{verse.hook ? 'Make my card ›' : 'Share ›'}</Txt>
          </Pressable>
        </View>
        {verse.hook ? <Txt style={styles.verseHook}>{verse.hook}</Txt> : null}
        {/* two lines; tap to read it all */}
        <Pressable accessibilityRole="button" accessibilityHint={verseOpen ? 'Shows less' : 'Shows the whole verse'} onPress={() => setVerseOpen((v) => !v)}>
          <Txt style={styles.verseText} numberOfLines={verseOpen ? undefined : 2}>“{verse.text}”</Txt>
        </Pressable>
        <Txt variant="caption" color={Colors.brown}>{verse.ref}{advent ? ' (KJV)' : ''}</Txt>
      </Card>

      <PrayingTogether />

      <View style={{ gap: 10 }}>
        <View style={styles.rowBetween}>
          <Txt variant="subheading">Pray now</Txt>
          <Txt variant="caption" color={Colors.brown}>{isPremium ? '2 to 3 min · plays once' : freeNow ? '2 to 3 min · 1 free today' : '2 to 3 min · Premium'}</Txt>
        </View>
        <Card glossy sheenDelay={450}>
          <Txt variant="label">What&apos;s happening right now?</Txt>
          <TextInput
            value={situation}
            onChangeText={setSituation}
            placeholder="I have a job interview in an hour and I'm nervous…"
            placeholderTextColor="#8C7A64"
            multiline
            maxLength={500}
            accessibilityLabel="What's happening right now?"
            style={styles.situation}
          />
          <View style={styles.rowBetween}>
            <Txt variant="caption" color={Colors.brown} style={{ flex: 1 }}>Private · not saved</Txt>
            <Button title="Pray for this" small onPress={() => prayNow(situation)} disabled={!situation.trim()} />
          </View>
        </Card>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {MOMENTS.map((m) => (
            <Pressable key={m} accessibilityRole="button" onPress={() => prayNow(m)} style={styles.moment}>
              <Txt variant="small" style={{ fontFamily: Fonts.sansMedium }}>{m}</Txt>
            </Pressable>
          ))}
        </View>
      </View>
      </View>
    </Screen>
  );
}

// A few small stars on the tonight card in the evening and at night: [% from right, top, size].
const STARS = [
  [6, 14, 9],
  [16, 34, 6],
  [24, 18, 5],
  [10, 52, 5],
] as const;

const styles = StyleSheet.create({
  verseHook: { fontFamily: Fonts.serifMediumItalic, fontSize: 22, lineHeight: 28, color: Colors.ink },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingTop: 8 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  soon: { backgroundColor: Colors.selectedBg, borderRadius: 18, padding: 16, gap: 6, borderWidth: 1, borderColor: Colors.night },
  marks: { flexDirection: 'row', gap: 3 },
  mark: { flex: 1, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.16)' },
  markDone: { backgroundColor: Xmas.goldSoft },
  markNow: { backgroundColor: Xmas.red, borderWidth: 1, borderColor: Xmas.gold },
  festive: { backgroundColor: Xmas.pine, overflow: 'hidden', paddingTop: 26 },
  ribbon: { position: 'absolute', top: 0, left: 0, right: 0, height: 8, backgroundColor: Xmas.red, borderBottomWidth: 2, borderBottomColor: Xmas.gold },
  iconOffer: { backgroundColor: Xmas.red, borderRadius: 18, padding: 16, gap: 10 },
  tonight: { fontFamily: Fonts.serifMedium, fontSize: 19, lineHeight: 26, color: Colors.moon },
  prayedCorner: { position: 'absolute', top: 14, right: 14, zIndex: 2 },
  prayedBadge: { backgroundColor: '#3E7D5A', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  sheet: {
    backgroundColor: Colors.parchment,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    marginHorizontal: -Space.xl,
    paddingHorizontal: Space.xl,
    paddingTop: Space.lg,
    paddingBottom: Space.lg,
    gap: Space.lg,
  },
  pills: { flexDirection: 'row', gap: 8 },
  pill: { borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)', backgroundColor: 'rgba(255,255,255,0.08)', paddingHorizontal: 12, minHeight: 34, justifyContent: 'center' },
  pillFestive: { borderColor: Xmas.pineBorder, backgroundColor: 'rgba(255,255,255,0.06)' },
  verseText: { fontFamily: Fonts.serif, fontSize: 16, lineHeight: 23, color: Colors.ink },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  situation: {
    minHeight: 64,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.parchment,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 12,
    fontFamily: Fonts.sans,
    fontSize: 15,
    color: Colors.ink,
    textAlignVertical: 'top',
  },
  moment: {
    minHeight: 36,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.paper,
  },
});
