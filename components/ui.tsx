import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { Link, usePathname, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation, AVAILABLE_LOCALES, type AppLocale } from '../lib/translations';
import { displayType } from '../lib/marketingTheme';
import { colors, fontSize, radius, spacing } from '../lib/theme'
import { releaseHydrationViewport } from '../lib/hydrationViewport';
import { isMenuRoot } from '../lib/appNav';

type IconName = keyof typeof Feather.glyphMap;

// A separate spacer (rather than folding insets.top into the `padding`
// merged from the `style` prop) sidesteps padding/paddingTop shorthand
// precedence, which resolves inconsistently between native (Yoga) and web
// (CSS) when both are present in a merged style array. On phones with a
// notch/status bar, content was rendering flush under it (reported on a
// Samsung S26); on web, insets.top is 0 so this is a no-op there.
export function Screen({
  children,
  style,
  background,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  // 'mountain': the same faint, fixed-in-place backdrop as the dashboard —
  // see AppScreen below, which is what every authenticated app screen
  // actually uses. Plain <Screen> (the marketing site, auth screens)
  // never opts in, so this stays a no-op for every existing caller.
  background?: 'mountain';
}) {
  const insets = useSafeAreaInsets();
  useEffect(releaseHydrationViewport, []);
  return (
    <View style={[styles.screen, style]}>
      {background === 'mountain' ? <MountainBackdrop /> : null}
      <View style={{ height: insets.top + spacing.sm }} />
      {children}
    </View>
  );
}

// position: 'absolute' (not the web-only 'fixed') filling <Screen>'s own
// non-scrolling View is enough to keep it in place while a descendant
// ScrollView's own content scrolls over it — and unlike 'fixed', 'absolute'
// works the same way on native, which is what lets this render on the
// phone too via a bundled asset (web keeps using the lighter public/
// copy instead of bundling the same image twice).
function MountainBackdrop() {
  const source = Platform.OS === 'web' ? { uri: '/hero-mountain.webp' } : require('../assets/hero-mountain.webp');
  return (
    <View pointerEvents="none" style={styles.mountainBackdropWrap}>
      <Image source={source} style={styles.mountainBackdropImage} resizeMode="cover" />
    </View>
  );
}

// Every authenticated app screen (app/(app)/**) uses this instead of the
// bare <Screen> — the marketing site and auth screens keep the plain one
// untouched. Kept as a thin wrapper rather than changing <Screen>'s own
// default so nothing here can leak onto the public site by accident.
// Plain paper, like the public site: the faint mountain backdrop it used to
// carry made text harder to read (November 2026 redesign).
export function AppScreen(props: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <Screen {...props} />;
}

export function Container({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.container, style]}>{children}</View>;
}

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

// Reusable back-button + title row, matching what most nested screens need.
// Tab switches on web can replace history in a way that leaves nothing to
// pop back to, so router.back() isn't reliable — pass backTo to always land
// on a known parent screen instead of guessing from history.
export function PageHeader({
  title,
  subtitle,
  backTo,
  right,
  style,
  onBeforeBack,
}: {
  title: string;
  // One line under the title, in the muted body colour.
  subtitle?: string;
  backTo?: string;
  right?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  // Called before actually navigating back — return (or resolve) false to
  // cancel the navigation. Used by settings screens to confirm unsaved
  // changes instead of silently discarding them; see useUnsavedChanges's
  // confirmBeforeBack.
  onBeforeBack?: () => boolean | Promise<boolean>;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useTranslation();
  // Pages opened from the menu need no way back: the menu is right there.
  const showBack = !isMenuRoot(pathname);
  async function handleBack() {
    if (onBeforeBack) {
      const canLeave = await onBeforeBack();
      if (!canLeave) return;
    }
    backTo ? router.replace(backTo as any) : router.back();
  }
  // Measured rather than left to flexWrap: on Android (Yoga) the wrap never
  // kicked in and the title shrank to « Ma… » with the subtitle one word per
  // line. Under 600 px the actions go on their own line below the title.
  const [w, setW] = useState(0);
  const narrow = w > 0 && w < 600;
  return (
    <View
      // A width of 0 (the header shrunk to its content inside a row) is
      // ignored: switching back to the wide layout on it made Android
      // alternate between the two on every layout pass (Soumissions flickered).
      onLayout={(e) => {
        const next = e.nativeEvent.layout.width;
        if (next > 0) setW(next);
      }}
      style={[styles.pageHeader, subtitle ? { marginBottom: spacing.xl } : null, narrow && styles.pageHeaderNarrow, style]}
    >
      <View style={[styles.pageHeaderMain, narrow && { flexBasis: 'auto', flexGrow: 0 }]}>
        {showBack ? (
          <Pressable
            onPress={handleBack}
            hitSlop={8}
            style={styles.pageHeaderBack}
            accessibilityLabel={t('ui.back')}
          >
            <Feather name="arrow-left" size={18} color={colors.text} />
          </Pressable>
        ) : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            style={[styles.pageHeaderTitle, narrow && styles.pageHeaderTitleNarrow]}
            numberOfLines={narrow ? 2 : 1}
            accessibilityRole="header"
          >
            {title}
          </Text>
          {subtitle ? <Text style={styles.pageHeaderSubtitle}>{subtitle}</Text> : null}
        </View>
      </View>
      {right ? <View style={[styles.pageHeaderRight, narrow && styles.pageHeaderRightNarrow]}>{right}</View> : null}
    </View>
  );
}

// Small top-left arrow on login/signup back to the marketing site — those
// screens can be reached directly (a bookmark, a shared link) with no
// in-app history to go "back" to, so this is a real navigation (possibly
// cross-origin, app.cantia.ch -> cantia.ch) via <Link>, not router.back().
// Native has no marketing site to return to, so it renders nothing there.
export function BackToSiteButton({ href, style }: { href: string; style?: StyleProp<ViewStyle> }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  if (Platform.OS !== 'web') return null;
  return (
    <Link href={href as any} asChild>
      {/* StyleSheet.flatten, not a bare array — <Link asChild> clones this
          Pressable through react-native-web's Slot, which crashes on web
          ("Failed to set an indexed property [0] on 'CSSStyleDeclaration'")
          the moment its direct child's own style prop is an array rather
          than a single merged object. Still needs a real <Link> (not
          router.push) since href here is a cross-origin URL
          (app.cantia.ch -> cantia.ch) that only a genuine <a> navigates. */}
      <Pressable
        hitSlop={8}
        style={StyleSheet.flatten([styles.pageHeaderBack, styles.backToSiteButton, { top: insets.top + spacing.md }, style])}
        accessibilityLabel={t('ui.back')}
      >
        <Feather name="arrow-left" size={20} color={colors.text} />
      </Pressable>
    </Link>
  );
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  icon,
  loading = false,
  disabled = false,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const isDisabled = disabled || loading;
  const textColor = variant === 'secondary' ? colors.text : '#fff';
  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.button,
        variant === 'primary' && styles.buttonPrimary,
        variant === 'secondary' && styles.buttonSecondary,
        variant === 'danger' && styles.buttonDanger,
        isDisabled && styles.buttonDisabled,
        pressed && !isDisabled && (variant === 'secondary' ? styles.buttonPressedSecondary : styles.buttonPressed),
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={variant === 'secondary' ? colors.primary : '#fff'} />
      ) : (
        <>
          {icon ? <Feather name={icon} size={17} color={textColor} style={{ marginRight: spacing.sm }} /> : null}
          <Text style={[styles.buttonText, variant === 'secondary' && styles.buttonTextSecondary]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

// The main action of a page (« Nouveau devis », « Nouvelle facture »…),
// placed in PageHeader's right slot, top right of the title, the way the
// public site places its call to action. Same look as the primary Button,
// sized for a header.
export function HeaderAction({
  title,
  icon = 'plus',
  onPress,
  variant = 'primary',
}: {
  title: string;
  icon?: IconName;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
}) {
  const primary = variant === 'primary';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.headerAction, primary ? styles.buttonPrimary : styles.buttonSecondary, pressed && (primary ? styles.buttonPressed : styles.buttonPressedSecondary)]}
    >
      {icon ? <Feather name={icon} size={15} color={primary ? '#fff' : colors.text} /> : null}
      <Text style={[styles.headerActionText, !primary && { color: colors.text }]} numberOfLines={1}>{title}</Text>
    </Pressable>
  );
}

// A row of filter chips: wraps on a computer, scrolls sideways on a phone so
// it stays one line high above the list.
export function ChipRow({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const [w, setW] = useState(0);
  const narrow = w > 0 && w < 560;
  if (narrow) {
    return (
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[style, { flexDirection: 'row', flexWrap: 'nowrap', gap: spacing.xs, paddingRight: spacing.lg }]}>
          {children}
        </ScrollView>
      </View>
    );
  }
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }, style]}>
      {children}
    </View>
  );
}

export function Field({
  label,
  style,
  onFocus,
  onBlur,
  ...props
}: { label: string; ref?: React.Ref<TextInput> } & TextInputProps) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.textMuted}
        style={[styles.input, focused && styles.inputFocused, props.editable === false && styles.inputDisabled, style]}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        {...props}
      />
    </View>
  );
}

// Enter on a field that isn't the last of its form: submits on a computer,
// like any web form; on a phone it moves on to the next field instead.
export function enterGoesTo(next: React.RefObject<TextInput | null>, submit: () => void) {
  return () => (Platform.OS === 'web' ? submit() : next.current?.focus());
}

export function EmptyState({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyTitle}>{title}</Text>
      {subtitle ? <Text style={styles.emptySubtitle}>{subtitle}</Text> : null}
    </View>
  );
}

const SWITCH_WIDTH = 44;
const SWITCH_HEIGHT = 26;
const SWITCH_KNOB = 20;
const SWITCH_PAD = 3;

// A small animated pill toggle — RN's built-in Switch renders as the raw
// platform control (grey on web, wildly inconsistent across iOS/Android),
// which reads as an afterthought next to the rest of the design system.
export function Switch({ value, onChange, disabled }: { value: boolean; onChange: (next: boolean) => void; disabled?: boolean }) {
  const anim = useRef(new Animated.Value(value ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(anim, {
      toValue: value ? 1 : 0,
      duration: 180,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [value, anim]);

  const trackColor = anim.interpolate({ inputRange: [0, 1], outputRange: [colors.border, colors.primary] });
  const knobTranslate = anim.interpolate({ inputRange: [0, 1], outputRange: [0, SWITCH_WIDTH - SWITCH_KNOB - SWITCH_PAD * 2] });

  return (
    <Pressable
      onPress={() => !disabled && onChange(!value)}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      hitSlop={6}
      style={{ opacity: disabled ? 0.5 : 1 }}
    >
      <Animated.View style={[switchStyles.track, { backgroundColor: trackColor }]}>
        <Animated.View style={[switchStyles.knob, { transform: [{ translateX: knobTranslate }] }]} />
      </Animated.View>
    </Pressable>
  );
}

const switchStyles = StyleSheet.create({
  track: {
    width: SWITCH_WIDTH,
    height: SWITCH_HEIGHT,
    borderRadius: SWITCH_HEIGHT / 2,
    padding: SWITCH_PAD,
    justifyContent: 'center',
  },
  knob: {
    width: SWITCH_KNOB,
    height: SWITCH_KNOB,
    borderRadius: SWITCH_KNOB / 2,
    backgroundColor: '#fff',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
});

const LANG_TOGGLE_SEGMENT_WIDTH = 38;
const LANG_TOGGLE_HEIGHT = 36;
const LANG_TOGGLE_PAD = 3;

const LANG_TOGGLE_LABELS: Record<AppLocale, string> = { fr: 'FR', de: 'DE', it: 'IT' };
const LANG_TOGGLE_FULL_NAMES: Record<AppLocale, string> = { fr: 'Français', de: 'Deutsch', it: 'Italiano' };

// A small sliding language toggle — same animated-thumb pattern as Switch
// above, but with one labeled segment per available locale instead of a
// boolean knob. `value` is which segment currently reads as "selected"
// (e.g. the language the shown text is currently in); tapping another
// segment calls onChange with that locale and the thumb slides under it.
// Tapping the already-active segment is a no-op. Used both as a real
// toggle (site language switcher) and as a one-shot action trigger
// (translate this text into the tapped language) — either way the slide
// affordance is the same "pick a side" gesture. Defaults to every locale
// the app ships (AVAILABLE_LOCALES) so adding a language never requires
// touching call sites — only pass `locales` to show a narrower subset.
export function LangToggle({
  value,
  onChange,
  locales = AVAILABLE_LOCALES,
  disabled,
  loading,
}: {
  value: AppLocale;
  onChange: (next: AppLocale) => void;
  locales?: AppLocale[];
  disabled?: boolean;
  loading?: boolean;
}) {
  const activeIndex = Math.max(0, locales.indexOf(value));
  const anim = useRef(new Animated.Value(activeIndex)).current;

  useEffect(() => {
    Animated.timing(anim, {
      toValue: Math.max(0, locales.indexOf(value)),
      duration: 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [value, anim, locales]);

  const thumbTranslate = anim.interpolate({
    inputRange: locales.map((_, i) => i),
    outputRange: locales.map((_, i) => i * LANG_TOGGLE_SEGMENT_WIDTH),
  });
  const isBusy = !!disabled || !!loading;
  const trackWidth = LANG_TOGGLE_PAD * 2 + LANG_TOGGLE_SEGMENT_WIDTH * locales.length;

  return (
    <View style={[langToggleStyles.track, { width: trackWidth }, isBusy && langToggleStyles.trackBusy]}>
      <Animated.View
        pointerEvents="none"
        style={[langToggleStyles.thumb, { width: LANG_TOGGLE_SEGMENT_WIDTH - LANG_TOGGLE_PAD, transform: [{ translateX: thumbTranslate }] }]}
      />
      {locales.map((loc) => (
        <Pressable
          key={loc}
          style={[langToggleStyles.half, { width: LANG_TOGGLE_SEGMENT_WIDTH }]}
          onPress={() => !isBusy && value !== loc && onChange(loc)}
          disabled={isBusy}
          accessibilityRole="button"
          accessibilityLabel={LANG_TOGGLE_FULL_NAMES[loc]}
        >
          <Text style={[langToggleStyles.text, value === loc && langToggleStyles.textActive]}>{LANG_TOGGLE_LABELS[loc]}</Text>
        </Pressable>
      ))}
      {loading ? (
        <View style={langToggleStyles.spinnerOverlay}>
          <ActivityIndicator size="small" color={colors.primary} />
        </View>
      ) : null}
    </View>
  );
}

const langToggleStyles = StyleSheet.create({
  track: {
    height: LANG_TOGGLE_HEIGHT,
    borderRadius: LANG_TOGGLE_HEIGHT / 2,
    backgroundColor: colors.surfaceAlt,
    flexDirection: 'row',
    padding: LANG_TOGGLE_PAD,
  },
  trackBusy: {
    opacity: 0.7,
  },
  thumb: {
    position: 'absolute',
    top: LANG_TOGGLE_PAD,
    left: LANG_TOGGLE_PAD,
    height: LANG_TOGGLE_HEIGHT - LANG_TOGGLE_PAD * 2,
    borderRadius: (LANG_TOGGLE_HEIGHT - LANG_TOGGLE_PAD * 2) / 2,
    backgroundColor: colors.surface,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  half: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontSize: fontSize.xs,
    fontWeight: '700',
    color: colors.textMuted,
  },
  textActive: {
    color: colors.primary,
  },
  spinnerOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.5)',
    borderRadius: LANG_TOGGLE_HEIGHT / 2,
  },
});

export function LoadingScreen({ label }: { label?: string }) {
  const { t } = useTranslation();
  return (
    <View style={styles.loading}>
      <ActivityIndicator size="large" color={colors.primary} />
      <Text style={styles.loadingText}>{label ?? t('ui.loading')}</Text>
    </View>
  );
}

// Colors only — the label itself comes from common.status.<key> in
// lib/translations, kept in one place so it doesn't drift between here and
// any screen that used to hardcode its own copy of this same map.
const STATUS_STYLES: Record<string, { bg: string; fg: string }> = {
  draft: { bg: colors.warningSoft, fg: colors.warning },
  ready: { bg: colors.accentSoft, fg: colors.accent },
  sent: { bg: colors.primarySoft, fg: colors.primary },
  partial: { bg: colors.accentSoft, fg: colors.accent },
  accepted: { bg: colors.successSoft, fg: colors.success },
  refused: { bg: colors.dangerSoft, fg: colors.danger },
  generated: { bg: colors.successSoft, fg: colors.success },
  finalized: { bg: colors.successSoft, fg: colors.success },
  active: { bg: colors.primarySoft, fg: colors.primary },
  completed: { bg: colors.successSoft, fg: colors.success },
  archived: { bg: colors.border, fg: colors.textMuted },
  paid: { bg: colors.successSoft, fg: colors.success },
  cancelled: { bg: colors.border, fg: colors.textMuted },
  planifie: { bg: colors.accentSoft, fg: colors.accent },
  en_cours: { bg: colors.primarySoft, fg: colors.primary },
  termine: { bg: colors.successSoft, fg: colors.success },
  annule: { bg: colors.border, fg: colors.textMuted },
};

export function StatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  const s = STATUS_STYLES[status] ?? { bg: colors.border, fg: colors.textMuted };
  const label = STATUS_STYLES[status] ? t(`common.status.${status}`) : status;
  return (
    <View style={[styles.badge, { backgroundColor: s.bg }]}>
      <Text style={[styles.badgeText, { color: s.fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  mountainBackdropWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0.1,
  },
  mountainBackdropImage: {
    width: '100%',
    height: '100%',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  pageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.md,
    marginBottom: spacing.xl,
  },
  pageHeaderNarrow: {
    flexDirection: 'column',
    alignItems: 'stretch',
    flexWrap: 'nowrap',
  },
  pageHeaderMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 260,
    minWidth: 0,
  },
  pageHeaderTitleNarrow: {
    fontSize: 28,
    lineHeight: 34,
  },
  pageHeaderRightNarrow: {
    flexShrink: 1,
    flexWrap: 'wrap',
  },
  pageHeaderBack: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  backToSiteButton: {
    position: 'absolute',
    left: spacing.lg,
    zIndex: 10,
  },
  pageHeaderTitle: {
    ...displayType,
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '500',
    letterSpacing: -1,
    color: colors.text,
  },
  pageHeaderSubtitle: {
    fontSize: fontSize.sm,
    lineHeight: 20,
    color: colors.textMuted,
    marginTop: 4,
  },
  pageHeaderRight: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  headerAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: radius.md,
  },
  headerActionText: {
    color: '#fff',
    fontSize: fontSize.sm,
    fontWeight: '600',
  },
  button: {
    flexDirection: 'row',
    minHeight: 46,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  container: {
    maxWidth: 1080,
    width: '100%',
    alignSelf: 'center',
  },
  buttonPrimary: {
    backgroundColor: colors.primary,
  },
  buttonSecondary: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  buttonDanger: {
    backgroundColor: colors.danger,
  },
  buttonDisabled: {
    opacity: 0.5,
    shadowOpacity: 0,
    elevation: 0,
  },
  buttonPressed: {
    opacity: 0.88,
  },
  buttonPressedSecondary: {
    backgroundColor: colors.surfaceAlt,
  },
  buttonText: {
    color: '#fff',
    fontSize: fontSize.md,
    fontWeight: '600',
    flexShrink: 1,
    textAlign: 'center',
  },
  buttonTextSecondary: {
    color: colors.text,
  },
  field: {
    width: '100%',
    marginBottom: spacing.lg,
  },
  fieldLabel: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    marginBottom: spacing.xs,
    fontWeight: '500',
  },
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontSize: fontSize.md,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  inputFocused: {
    borderColor: colors.primary,
    borderWidth: 1.5,
  },
  inputDisabled: {
    backgroundColor: colors.surfaceAlt,
    color: colors.textMuted,
  },
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xxl,
  },
  emptyTitle: {
    fontSize: fontSize.md,
    fontWeight: '600',
    color: colors.text,
  },
  emptySubtitle: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    marginTop: spacing.xs,
    textAlign: 'center',
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xxl,
  },
  loadingText: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    fontWeight: '500',
  },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
  },
  badgeText: {
    fontSize: fontSize.xs,
    fontWeight: '600',
  },
});
