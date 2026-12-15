import { useEffect, useRef, useState } from 'react';
import { Animated, Linking, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Feather } from '@expo/vector-icons';
import Svg, { Path } from 'react-native-svg';
import { GOOGLE_REVIEWS_URL } from '../lib/api/siteReviews';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTranslation } from '../lib/translations';
import { useAuth } from '../lib/auth-context';
import { IS_DEMO } from '../lib/demo';
import { colors, spacing } from '../lib/theme';

// Google review invitation, bottom right above the assistant button: a
// small badge "Votre avis compte · Notez-nous sur Google" with the Google
// logo; a tap opens the Cantia place on Google, the cross closes it. Shown
// to every user alike (Google's rules: no picking only happy customers, no
// reward), a few seconds after the app opens. Closed with the cross:
// back a week later. Clicked: never again on this device.

const DELAY_MS = 20 * 1000;
const LATER_DAYS = 7;

type Locale = 'fr' | 'de' | 'it';


const COPY: Record<Locale, { title: string; on: string; label: string; close: string }> = {
  fr: { title: 'Votre avis compte', on: 'Notez-nous sur', label: 'Donner votre avis sur Google', close: 'Fermer' },
  de: { title: 'Ihre Meinung zählt', on: 'Bewerten Sie uns auf', label: 'Bewertung auf Google abgeben', close: 'Schliessen' },
  it: { title: 'La vostra opinione conta', on: 'Valutateci su', label: 'Lasciare una recensione su Google', close: 'Chiudere' },
};

// Google logo: the « G » in its four colours and the name.
function GoogleLogo() {
  return (
    <View style={styles.logo}>
      <Svg width={15} height={15} viewBox="0 0 48 48">
        <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
        <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
        <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
        <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
      </Svg>
      <Text style={styles.wordmark}>Google</Text>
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
    if (IS_DEMO || !key || !organization) return;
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
  }, [key, organization?.id]);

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
          Linking.openURL(GOOGLE_REVIEWS_URL);
          close('done');
        }}
        style={({ hovered }: any) => [styles.badge, hovered && styles.badgeHover]}
        accessibilityRole="link"
        accessibilityLabel={c.label}
      >
        <Text style={styles.title}>{c.title}</Text>
        <View style={styles.row}>
          <Text style={styles.on}>{c.on}</Text>
          <GoogleLogo />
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
