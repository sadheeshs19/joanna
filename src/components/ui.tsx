import { router } from 'expo-router';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { LinearGradient } from 'expo-linear-gradient';

import { Sheen } from '@/components/sheen';
import { Colors, Fonts, Radius, Space } from '@/constants/theme';

type Variant = 'title' | 'heading' | 'subheading' | 'body' | 'label' | 'small' | 'caption' | 'verse';

const textStyles: Record<Variant, TextStyle> = {
  title: { fontFamily: Fonts.serifMedium, fontSize: 28, lineHeight: 35 },
  heading: { fontFamily: Fonts.serifMedium, fontSize: 22, lineHeight: 30 },
  subheading: { fontFamily: Fonts.serifMedium, fontSize: 19, lineHeight: 25 },
  // Larger reading sizes (Candlelight): easier to read in bed and for older eyes.
  body: { fontFamily: Fonts.sans, fontSize: 17, lineHeight: 25 },
  label: { fontFamily: Fonts.sansMedium, fontSize: 14, lineHeight: 19 },
  small: { fontFamily: Fonts.sans, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: Fonts.sans, fontSize: 14, lineHeight: 19 },
  verse: { fontFamily: Fonts.serif, fontSize: 17, lineHeight: 26 },
};

export function Txt({
  variant = 'body',
  color = Colors.ink,
  style,
  ...rest
}: TextProps & { variant?: Variant; color?: string }) {
  return <Text {...rest} style={[textStyles[variant], { color }, style]} />;
}

export function Screen({
  children,
  scroll = true,
  dark = false,
  style,
  edges = ['top'],
  sky,
  skyDecor,
  onScroll,
}: {
  children: ReactNode;
  scroll?: boolean;
  /** Called as the page scrolls (Home uses it to shake the snow off the Christmas card). */
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  dark?: boolean;
  style?: StyleProp<ViewStyle>;
  edges?: ('top' | 'bottom')[];
  /** A sky at the top of the page (three colours, fading into the page). Scrolls with the content. */
  sky?: [string, string, string];
  /** Something drawn in the sky, behind the content (the sun or moon). */
  skyDecor?: ReactNode;
}) {
  const bg = dark ? Colors.night : Colors.parchment;
  const inner = [styles.inner, style];
  if (sky && scroll) {
    // The sky stays still behind the page; the content scrolls over it.
    return <SkyScreen sky={sky} skyDecor={skyDecor} edges={edges} inner={inner} bg={bg} onScroll={onScroll}>{children}</SkyScreen>;
  }
  return (
    <SafeAreaView edges={edges} style={{ flex: 1, backgroundColor: bg }}>
      {scroll ? (
        <ScrollView contentContainerStyle={inner} keyboardShouldPersistTaps="handled" onScroll={onScroll} scrollEventThrottle={32}>
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, inner]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

type ButtonKind = 'primary' | 'secondary' | 'light' | 'ghostLight' | 'answered' | 'gold';

export function Button({
  title,
  onPress,
  kind = 'primary',
  loading,
  disabled,
  icon,
  style,
  small,
  accessibilityLabel,
}: {
  title: string;
  onPress?: () => void;
  kind?: ButtonKind;
  loading?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
  accessibilityLabel?: string;
}) {
  const k = buttonKinds[kind];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: disabled || loading }}
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: k.bg, borderColor: k.border, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={k.fg} />
      ) : (
        <>
          {icon}
          <Text style={[styles.buttonText, small && { fontSize: 14 }, { color: k.fg }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

const buttonKinds: Record<ButtonKind, { bg: string; fg: string; border: string }> = {
  primary: { bg: Colors.night, fg: Colors.moon, border: Colors.night },
  secondary: { bg: 'transparent', fg: Colors.night, border: Colors.night },
  light: { bg: Colors.moon, fg: Colors.night, border: Colors.moon },
  ghostLight: { bg: 'transparent', fg: Colors.moon, border: '#5A6288' },
  answered: { bg: Colors.answeredBg, fg: Colors.answeredInk, border: Colors.answeredBg },
  gold: { bg: Colors.goldLight, fg: Colors.onGold, border: Colors.goldLight },
};

function SkyScreen({
  sky,
  skyDecor,
  edges,
  inner,
  bg,
  children,
  onScroll,
}: {
  sky: [string, string, string];
  skyDecor?: ReactNode;
  edges: ('top' | 'bottom')[];
  inner: StyleProp<ViewStyle>;
  bg: string;
  children: ReactNode;
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
}) {
  const insets = useSafeAreaInsets();
  const flat = StyleSheet.flatten(inner) ?? {};
  return (
    <View style={{ flex: 1, backgroundColor: bg }}>
      <LinearGradient pointerEvents="none" colors={sky} locations={[0, 0.45, 1]} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top + 440 }} />
      <View pointerEvents="none" style={{ position: 'absolute', top: insets.top, left: 0, right: 0 }}>
        {skyDecor}
      </View>
      {/* No safe-area band at the top: the page scrolls right up under the clock, over the still sky. */}
      <ScrollView
        style={{ flex: 1, backgroundColor: 'transparent' }}
        contentContainerStyle={[
          flat,
          {
            paddingTop: (Number(flat.paddingTop ?? flat.paddingVertical ?? flat.padding) || 0) + (edges.includes('top') ? insets.top : 0),
            paddingBottom: (Number(flat.paddingBottom ?? flat.paddingVertical ?? flat.padding) || 0) + (edges.includes('bottom') ? insets.bottom : 0),
          },
        ]}
        keyboardShouldPersistTaps="handled"
        onScroll={onScroll}
        scrollEventThrottle={32}>
        {children}
      </ScrollView>
    </View>
  );
}

/**
 * A card. `glossy` gives it a glass-like reflection with a slow sweep of light (start it a little
 * later on each card with `sheenDelay`, so the light passes down the screen) and a soft shadow.
 */
export function Card({
  children,
  style,
  dark,
  glossy,
  sheenDelay = 0,
  gradient,
  shine = true,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  dark?: boolean;
  glossy?: boolean;
  sheenDelay?: number;
  /** The glass reflection and sweep of light (on by default for glossy cards). */
  shine?: boolean;
  /** Two colours to fill the card with, top-left to bottom-right (needs `glossy`). */
  gradient?: [string, string];
}) {
  if (!glossy) return <View style={[dark ? styles.cardDark : styles.card, style]}>{children}</View>;
  // The shadow sits on an outer view, because the card itself clips the light to its corners.
  return (
    <View style={[styles.lift, { borderRadius: dark ? Radius.xl : Radius.lg, backgroundColor: dark ? Colors.night : Colors.paper }]}>
      <View style={[dark ? styles.cardDark : styles.card, style, { overflow: 'hidden' }]}>
        {gradient ? <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} /> : null}
        {shine ? <Sheen dark={dark} delay={sheenDelay} /> : null}
        {children}
      </View>
    </View>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  sublabel,
  style,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  sublabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={[styles.chip, selected ? styles.chipOn : styles.chipOff, style]}>
      <Text style={[styles.chipText, { color: selected ? Colors.night : Colors.ink, fontFamily: selected ? Fonts.sansBold : Fonts.sansMedium }]}>
        {label}
      </Text>
      {sublabel ? <Text style={[styles.chipSub, { color: selected ? Colors.night : Colors.brown }]}>{sublabel}</Text> : null}
    </Pressable>
  );
}

export function Field({ label, style, ...rest }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Txt variant="label">{label}</Txt>
      <TextInput
        placeholderTextColor="#8C7A64"
        accessibilityLabel={label}
        {...rest}
        style={[styles.input, rest.multiline && { minHeight: 76, paddingTop: 12, textAlignVertical: 'top' }, style]}
      />
    </View>
  );
}

export function StepHeader({ step, total }: { step: number; total: number }) {
  return (
    <View style={styles.stepHeader}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={styles.backButton}>
        <Text style={{ fontSize: 20, color: Colors.ink }}>‹</Text>
      </Pressable>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${(step / total) * 100}%` }]} />
      </View>
      <Txt variant="small" color={Colors.brown}>
        {step} of {total}
      </Txt>
    </View>
  );
}

export function Badge({ label, tone }: { label: string; tone: 'open' | 'answered' }) {
  const on = tone === 'answered';
  return (
    <View style={[styles.badge, { backgroundColor: on ? Colors.answeredBg : Colors.selectedBg }]}>
      <Text style={{ fontFamily: Fonts.sansMedium, fontSize: 12, color: on ? Colors.answeredInk : Colors.night }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  inner: { paddingHorizontal: Space.xl, paddingTop: Space.lg, paddingBottom: Space.huge * 3, gap: Space.lg },
  button: {
    minHeight: 52,
    borderRadius: Radius.pill,
    borderWidth: 1,
    paddingHorizontal: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  buttonSmall: { minHeight: 44, paddingHorizontal: 14 },
  buttonText: { fontFamily: Fonts.sansBold, fontSize: 16 },
  lift: { shadowColor: '#3B2A1A', shadowOpacity: 0.1, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 3 },
  card: { backgroundColor: Colors.paper, borderColor: Colors.border, borderWidth: 1, borderRadius: Radius.lg, padding: Space.lg, gap: Space.sm },
  cardDark: { backgroundColor: Colors.night, borderRadius: Radius.xl, padding: Space.xl, gap: Space.md },
  chip: { minHeight: 44, borderRadius: Radius.sm, paddingHorizontal: 14, paddingVertical: 8, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: Colors.selectedBg, borderWidth: 2, borderColor: Colors.night },
  chipOff: { backgroundColor: Colors.paper, borderWidth: 1, borderColor: Colors.borderStrong },
  chipText: { fontSize: 15 },
  chipSub: { fontFamily: Fonts.sans, fontSize: 11, marginTop: 2 },
  input: {
    minHeight: 50,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.paper,
    paddingHorizontal: 16,
    fontFamily: Fonts.sans,
    fontSize: 16,
    color: Colors.ink,
  },
  stepHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrack: { flex: 1, height: 4, borderRadius: 2, backgroundColor: Colors.border },
  progressFill: { height: 4, borderRadius: 2, backgroundColor: Colors.night },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
});
