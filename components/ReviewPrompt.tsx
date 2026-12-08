import { useEffect, useRef, useState } from 'react';
import { Animated, Linking, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTranslation } from '../lib/translations';
import { useAuth } from '../lib/auth-context';
import { IS_DEMO } from '../lib/demo';
import { colors, fontSize, radius, spacing } from '../lib/theme';

// Trustpilot review invitation, bottom right above the assistant button:
// first only the small Trustpilot star; a tap opens a short card with the
// link to the review page; the cross closes it. Shown to every user alike
// (Trustpilot's rules: no picking only happy customers, no reward), once
// the company has used Cantia for a week, after a few minutes in the app.
// Closed: asked again in 30 days. Review given: never again on this device.

const DELAY_MS = 3 * 60 * 1000;
const MIN_ACCOUNT_AGE_DAYS = 7;
const LATER_DAYS = 30;

type Locale = 'fr' | 'de' | 'it';

const LINK: Record<Locale, string> = {
  fr: 'https://fr.trustpilot.com/evaluate/cantia.ch',
  de: 'https://de.trustpilot.com/evaluate/cantia.ch',
  it: 'https://it.trustpilot.com/evaluate/cantia.ch',
};

const COPY: Record<Locale, { badge: string; title: string; text: string; cta: string; close: string }> = {
  fr: {
    badge: 'Donner votre avis sur Trustpilot',
    title: 'Votre avis compte beaucoup',
    text: 'Deux minutes sur Trustpilot nous aident à améliorer Cantia, et aident d’autres entreprises à choisir.',
    cta: 'Donner mon avis',
    close: 'Fermer',
  },
  de: {
    badge: 'Bewertung auf Trustpilot abgeben',
    title: 'Ihre Meinung ist uns wichtig',
    text: 'Zwei Minuten auf Trustpilot helfen uns, Cantia zu verbessern, und anderen Betrieben bei der Wahl.',
    cta: 'Bewertung abgeben',
    close: 'Schliessen',
  },
  it: {
    badge: 'Lasciare una recensione su Trustpilot',
    title: 'La vostra opinione conta molto',
    text: 'Due minuti su Trustpilot ci aiutano a migliorare Cantia e aiutano altre aziende a scegliere.',
    cta: 'Lasciare una recensione',
    close: 'Chiudere',
  },
};

function Star({ size }: { size: number }) {
  return (
    <View style={[styles.star, { width: size, height: size, borderRadius: size * 0.22 }]}>
      <Text style={[styles.starGlyph, { fontSize: size * 0.62, lineHeight: size * 0.72 }]}>★</Text>
    </View>
  );
}

export function ReviewPrompt() {
  const { session, organization } = useAuth();
  const { i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [visible, setVisible] = useState(false);
  const [open, setOpen] = useState(false);
  const anim = useRef(new Animated.Value(0)).current;
  const userId = session?.user?.id ?? null;
  const key = userId ? `cantia:review-prompt:${userId}` : null;
  const locale: Locale = i18n.language?.startsWith('de') ? 'de' : i18n.language?.startsWith('it') ? 'it' : 'fr';
  const c = COPY[locale];

  useEffect(() => {
    if (IS_DEMO || !key || !organization?.created_at) return;
    const ageDays = (Date.now() - new Date(organization.created_at).getTime()) / 86400000;
    if (ageDays < MIN_ACCOUNT_AGE_DAYS) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;
    (async () => {
      let state: { status?: string; at?: number } = {};
      try {
        state = JSON.parse((await AsyncStorage.getItem(key)) || '{}');
      } catch {
        state = {};
      }
      if (state.status === 'done' || state.status === 'never') return;
      if (state.status === 'later' && state.at && Date.now() - state.at < LATER_DAYS * 86400000) return;
      if (cancelled) return;
      timer = setTimeout(() => setVisible(true), DELAY_MS);
    })();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [key, organization?.created_at]);

  useEffect(() => {
    if (visible) Animated.spring(anim, { toValue: 1, useNativeDriver: true, friction: 6, tension: 80 }).start();
  }, [visible, anim]);

  function close(status: 'done' | 'later') {
    if (key) AsyncStorage.setItem(key, JSON.stringify({ status, at: Date.now() })).catch(() => {});
    Animated.timing(anim, { toValue: 0, duration: 160, useNativeDriver: true }).start(() => {
      setVisible(false);
      setOpen(false);
    });
  }

  if (!visible) return null;
  const phone = width < 600;
  const place = { bottom: insets.bottom + (phone ? 70 : 92), right: phone ? spacing.md + 4 : spacing.lg + 6 };
  const pop = { opacity: anim, transform: [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] };

  if (!open) {
    return (
      <Animated.View style={[styles.bubbleWrap, place, pop]}>
        <Pressable onPress={() => setOpen(true)} style={({ hovered }: any) => [styles.bubble, hovered && styles.bubbleHover]} accessibilityRole="button" accessibilityLabel={c.badge}>
          <Star size={22} />
        </Pressable>
        <Pressable onPress={() => close('later')} hitSlop={8} style={styles.bubbleClose} accessibilityLabel={c.close}>
          <Feather name="x" size={10} color={colors.textMuted} />
        </Pressable>
      </Animated.View>
    );
  }

  return (
    <Animated.View accessibilityRole="alert" style={[styles.card, place, { width: phone ? Math.min(260, width - 2 * spacing.md) : 260 }, pop]}>
      <View style={styles.head}>
        <Star size={20} />
        <Text style={styles.title}>{c.title}</Text>
        <Pressable onPress={() => close('later')} hitSlop={10} accessibilityLabel={c.close}>
          <Feather name="x" size={15} color={colors.textMuted} />
        </Pressable>
      </View>
      <Text style={styles.text}>{c.text}</Text>
      <Pressable
        style={({ hovered }: any) => [styles.cta, hovered && { opacity: 0.9 }]}
        onPress={() => {
          Linking.openURL(LINK[locale]);
          close('done');
        }}
        accessibilityRole="link"
      >
        <Text style={styles.ctaText}>{c.cta}</Text>
        <Feather name="external-link" size={13} color="#fff" />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bubbleWrap: { position: 'absolute', zIndex: 50 },
  bubble: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  bubbleHover: { transform: [{ scale: 1.06 }] },
  bubbleClose: {
    position: 'absolute',
    top: -5,
    right: -5,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    position: 'absolute',
    zIndex: 50,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  star: { backgroundColor: '#00B67A', alignItems: 'center', justifyContent: 'center' },
  starGlyph: { color: '#fff' },
  title: { flex: 1, fontSize: fontSize.sm, fontWeight: '700', color: colors.text },
  text: { fontSize: fontSize.xs, color: colors.textMuted, lineHeight: 17, marginTop: 6 },
  cta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: colors.primary, borderRadius: radius.md, paddingVertical: 8, marginTop: spacing.sm },
  ctaText: { color: '#fff', fontWeight: '700', fontSize: fontSize.xs },
});
