import { useEffect, useRef, useState } from 'react';
import { Animated, Linking, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTranslation } from '../lib/translations';
import { useAuth } from '../lib/auth-context';
import { IS_DEMO } from '../lib/demo';
import { colors, fontSize, radius, spacing } from '../lib/theme';

// A small card, bottom right, asking for a Trustpilot review. Shown to
// every user alike (Trustpilot's rules: no picking only happy customers, no
// reward), only once the company has used Cantia for a week, after a few
// minutes in the app. « Plus tard » asks again in 30 days; giving the
// review or closing for good never asks again on this device.

const DELAY_MS = 3 * 60 * 1000;
const MIN_ACCOUNT_AGE_DAYS = 7;
const LATER_DAYS = 30;

type Locale = 'fr' | 'de' | 'it';

const LINK: Record<Locale, string> = {
  fr: 'https://fr.trustpilot.com/evaluate/cantia.ch',
  de: 'https://de.trustpilot.com/evaluate/cantia.ch',
  it: 'https://it.trustpilot.com/evaluate/cantia.ch',
};

const COPY: Record<Locale, { title: string; text: string; cta: string; later: string; never: string }> = {
  fr: {
    title: 'Votre avis sur Cantia',
    text: 'Deux minutes sur Trustpilot : ce qui vous aide, ce qui manque. Cela aide d’autres entreprises à choisir, et nous à améliorer l’app.',
    cta: 'Donner mon avis',
    later: 'Plus tard',
    never: 'Ne plus demander',
  },
  de: {
    title: 'Ihre Meinung zu Cantia',
    text: 'Zwei Minuten auf Trustpilot: was Ihnen hilft, was fehlt. Das hilft anderen Betrieben bei der Wahl und uns, die App zu verbessern.',
    cta: 'Bewertung abgeben',
    later: 'Später',
    never: 'Nicht mehr fragen',
  },
  it: {
    title: 'La vostra opinione su Cantia',
    text: 'Due minuti su Trustpilot: cosa vi aiuta, cosa manca. Aiuta altre aziende a scegliere e noi a migliorare l’app.',
    cta: 'Lasciare una recensione',
    later: 'Più tardi',
    never: 'Non chiedere più',
  },
};

export function ReviewPrompt() {
  const { session, organization } = useAuth();
  const { i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [visible, setVisible] = useState(false);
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
    if (visible) Animated.spring(anim, { toValue: 1, useNativeDriver: true, friction: 8, tension: 60 }).start();
  }, [visible, anim]);

  function close(status: 'done' | 'later' | 'never') {
    if (key) AsyncStorage.setItem(key, JSON.stringify({ status, at: Date.now() })).catch(() => {});
    Animated.timing(anim, { toValue: 0, duration: 180, useNativeDriver: true }).start(() => setVisible(false));
  }

  if (!visible) return null;
  const phone = width < 600;
  return (
    <Animated.View
      accessibilityRole="alert"
      style={[
        styles.card,
        // Above the assistant button, which also sits bottom right.
        { bottom: insets.bottom + (phone ? 72 : 96), right: phone ? spacing.md : spacing.lg, width: phone ? Math.min(320, width - 2 * spacing.md) : 320 },
        { opacity: anim, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] },
      ]}
    >
      <View style={styles.head}>
        <View style={styles.stars} accessibilityElementsHidden>
          {[0, 1, 2, 3, 4].map((i) => (
            <View key={i} style={styles.star}>
              <Text style={styles.starGlyph}>★</Text>
            </View>
          ))}
        </View>
        <Pressable onPress={() => close('later')} hitSlop={10} accessibilityLabel={c.later}>
          <Feather name="x" size={16} color={colors.textMuted} />
        </Pressable>
      </View>
      <Text style={styles.title}>{c.title}</Text>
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
        <Feather name="external-link" size={14} color="#fff" />
      </Pressable>
      <View style={styles.links}>
        <Pressable onPress={() => close('later')}>
          <Text style={styles.link}>{c.later}</Text>
        </Pressable>
        <Pressable onPress={() => close('never')}>
          <Text style={styles.link}>{c.never}</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    zIndex: 50,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  stars: { flexDirection: 'row', gap: 2 },
  star: { width: 18, height: 18, backgroundColor: '#00B67A', alignItems: 'center', justifyContent: 'center' },
  starGlyph: { color: '#fff', fontSize: 11, lineHeight: 13 },
  title: { fontSize: fontSize.md, fontWeight: '700', color: colors.text },
  text: { fontSize: fontSize.sm, color: colors.textMuted, lineHeight: 20, marginTop: 4 },
  cta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.primary, borderRadius: radius.md, paddingVertical: 10, marginTop: spacing.md },
  ctaText: { color: '#fff', fontWeight: '700', fontSize: fontSize.sm },
  links: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.sm },
  link: { fontSize: fontSize.xs, color: colors.textMuted, textDecorationLine: 'underline' },
});
