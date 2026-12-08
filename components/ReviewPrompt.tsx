import { useEffect, useRef, useState } from 'react';
import { Animated, Linking, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Feather } from '@expo/vector-icons';
import Svg, { Polygon } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTranslation } from '../lib/translations';
import { useAuth } from '../lib/auth-context';
import { IS_DEMO } from '../lib/demo';
import { colors, spacing } from '../lib/theme';

// Trustpilot review invitation, bottom right above the assistant button: a
// small badge "Votre avis compte · Notez-nous sur Trustpilot" with the
// Trustpilot star; a tap opens the review page, the cross closes it. Shown
// to every user alike (Trustpilot's rules: no picking only happy customers,
// no reward), once the company has used Cantia for a week, after a few
// minutes in the app. Closed: asked again in 30 days. Clicked: never again
// on this device.

const DELAY_MS = 3 * 60 * 1000;
const MIN_ACCOUNT_AGE_DAYS = 7;
const LATER_DAYS = 30;

type Locale = 'fr' | 'de' | 'it';

const LINK: Record<Locale, string> = {
  fr: 'https://fr.trustpilot.com/evaluate/cantia.ch',
  de: 'https://de.trustpilot.com/evaluate/cantia.ch',
  it: 'https://it.trustpilot.com/evaluate/cantia.ch',
};

const COPY: Record<Locale, { title: string; on: string; label: string; close: string }> = {
  fr: { title: 'Votre avis compte', on: 'Notez-nous sur', label: 'Donner votre avis sur Trustpilot', close: 'Fermer' },
  de: { title: 'Ihre Meinung zählt', on: 'Bewerten Sie uns auf', label: 'Bewertung auf Trustpilot abgeben', close: 'Schliessen' },
  it: { title: 'La vostra opinione conta', on: 'Valutateci su', label: 'Lasciare una recensione su Trustpilot', close: 'Chiudere' },
};

const STAR_POINTS = '12,1.1 14.7,8.88 22.94,9.05 16.37,14.02 18.76,21.9 12,17.2 5.24,21.9 7.63,14.02 1.06,9.05 9.3,8.88';

// Trustpilot logo: green star and wordmark.
function TrustpilotLogo() {
  return (
    <View style={styles.logo}>
      <Svg width={16} height={16} viewBox="0 0 24 24">
        <Polygon points={STAR_POINTS} fill="#00B67A" />
      </Svg>
      <Text style={styles.wordmark}>Trustpilot</Text>
    </View>
  );
}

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
    if (visible) Animated.spring(anim, { toValue: 1, useNativeDriver: true, friction: 7, tension: 70 }).start();
  }, [visible, anim]);

  function close(status: 'done' | 'later') {
    if (key) AsyncStorage.setItem(key, JSON.stringify({ status, at: Date.now() })).catch(() => {});
    Animated.timing(anim, { toValue: 0, duration: 160, useNativeDriver: true }).start(() => setVisible(false));
  }

  if (!visible) return null;
  const phone = width < 600;
  const place = { bottom: insets.bottom + (phone ? 76 : 96), right: phone ? spacing.md : spacing.lg };
  const pop = { opacity: anim, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] };

  return (
    <Animated.View style={[styles.wrap, place, pop]}>
      <Pressable
        onPress={() => {
          Linking.openURL(LINK[locale]);
          close('done');
        }}
        style={({ hovered }: any) => [styles.badge, hovered && styles.badgeHover]}
        accessibilityRole="link"
        accessibilityLabel={c.label}
      >
        <Text style={styles.title}>{c.title}</Text>
        <View style={styles.row}>
          <Text style={styles.on}>{c.on}</Text>
          <TrustpilotLogo />
        </View>
      </Pressable>
      <Pressable onPress={() => close('later')} hitSlop={8} style={styles.close} accessibilityLabel={c.close}>
        <Feather name="x" size={11} color={colors.textMuted} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', zIndex: 50 },
  badge: {
    backgroundColor: '#fff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#DCDCE6',
    paddingVertical: 8,
    paddingHorizontal: 12,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  badgeHover: { borderColor: '#00B67A' },
  title: { fontSize: 13, fontWeight: '700', color: '#191919' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  on: { fontSize: 12, color: '#545454' },
  logo: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  wordmark: { fontSize: 14, fontWeight: '700', color: '#191919', letterSpacing: -0.2 },
  close: {
    position: 'absolute',
    top: -8,
    right: -8,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#DCDCE6',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
