import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../lib/auth-context';
import { isModuleEnabled } from '../lib/modules';
import { clockCancel, clockIn, clockOut, formatDuration, getOpenClock, type ClockSession } from '../lib/api/clock';
import { captureLocation } from '../lib/geo';
import { confirm } from '../lib/confirm';
import { getAppLocale, useTranslation } from '../lib/translations';
import { colors, fontSize, radius, spacing } from '../lib/theme';

// The position is a nice-to-have: never keep someone waiting at the gate
// for a GPS fix. Past a few seconds, clock in without it.
async function quickLocation(): Promise<{ latitude: number | null; longitude: number | null }> {
  const none = { latitude: null, longitude: null };
  return Promise.race([captureLocation().catch(() => none), new Promise<typeof none>((r) => setTimeout(() => r(none), 5000))]);
}

function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(`${getAppLocale()}-CH`, { hour: '2-digit', minute: '2-digit' });
}

// Pointage: « J'arrive » / « Je pars ». With a projectId (chantier page) it
// offers to clock in there; without one (home page) it only shows up while
// a pointage is running, to leave from anywhere. Needs the RH & Salaires
// module, where the hours end up.
export function ClockCard({ projectId, style }: { projectId?: string; style?: StyleProp<ViewStyle> }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { user, organization } = useAuth();
  const enabled = isModuleEnabled(organization?.enabled_modules, 'payroll');

  const [open, setOpen] = useState<ClockSession | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, tick] = useState(0);

  const load = useCallback(async () => {
    if (!user || !enabled) return;
    setOpen(await getOpenClock(user.id));
  }, [user?.id, enabled]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Refresh the running time every half minute.
  useEffect(() => {
    if (!open) return;
    const timer = setInterval(() => tick((n) => n + 1), 30000);
    return () => clearInterval(timer);
  }, [open?.id]);

  if (!enabled || !user || open === undefined) return null;
  if (!projectId && !open && !done) return null;

  async function arrive() {
    if (!projectId) return;
    setBusy(true);
    setError(null);
    setDone(null);
    const { session, error: err } = await clockIn(projectId, await quickLocation());
    setBusy(false);
    if (err) {
      setError(t('clock.error'));
      return;
    }
    if (session) load();
  }

  async function leave() {
    setBusy(true);
    setError(null);
    const { session, error: err } = await clockOut(await quickLocation());
    setBusy(false);
    if (err || !session) {
      setError(t('clock.error'));
      return;
    }
    const minutes = (new Date(session.ended_at ?? Date.now()).getTime() - new Date(session.started_at).getTime()) / 60000;
    setDone(t('clock.saved', { duration: formatDuration(minutes) }));
    setOpen(null);
  }

  async function cancel() {
    const ok = await confirm(t('clock.cancelTitle'), t('clock.cancelText'));
    if (!ok) return;
    await clockCancel();
    setOpen(null);
  }

  const here = !!open && open.project_id === projectId;
  const elsewhere = !!open && !here;
  const minutes = open ? (Date.now() - new Date(open.started_at).getTime()) / 60000 : 0;

  return (
    <View style={[styles.card, open && styles.cardOn, style]}>
      <View style={styles.row}>
        <View style={[styles.icon, open && styles.iconOn]}>
          <Feather name="clock" size={18} color={open ? '#fff' : colors.primary} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          {open ? (
            <>
              <Text style={styles.title} numberOfLines={1}>
                {here || !open.project_name ? t('clock.onSite', { time: clockTime(open.started_at) }) : t('clock.onOther', { name: open.project_name, time: clockTime(open.started_at) })}
              </Text>
              <Text style={styles.sub}>{formatDuration(minutes)}</Text>
            </>
          ) : (
            <>
              <Text style={styles.title}>{done ?? t('clock.notClocked')}</Text>
              <Text style={styles.sub}>{done ? t('clock.savedHint') : t('clock.hint')}</Text>
            </>
          )}
        </View>
        {open ? (
          <Pressable onPress={leave} disabled={busy} style={({ pressed }) => [styles.btn, styles.btnLeave, (pressed || busy) && { opacity: 0.7 }]}>
            <Feather name="log-out" size={16} color="#fff" />
            <Text style={styles.btnText}>{t('clock.leave')}</Text>
          </Pressable>
        ) : projectId ? (
          <Pressable onPress={arrive} disabled={busy} style={({ pressed }) => [styles.btn, (pressed || busy) && { opacity: 0.7 }]}>
            <Feather name="log-in" size={16} color="#fff" />
            <Text style={styles.btnText}>{t('clock.arrive')}</Text>
          </Pressable>
        ) : null}
      </View>
      {open ? (
        <View style={styles.links}>
          {elsewhere && open.project_id ? (
            <Pressable onPress={() => router.push(`/(app)/chantiers/${open.project_id}` as any)} hitSlop={6}>
              <Text style={styles.link}>{t('clock.openProject')}</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={cancel} hitSlop={6}>
            <Text style={styles.linkMuted}>{t('clock.cancel')}</Text>
          </Pressable>
        </View>
      ) : done ? (
        <View style={styles.links}>
          <Pressable onPress={() => router.push('/(app)/rh' as any)} hitSlop={6}>
            <Text style={styles.link}>{t('clock.seeHours')}</Text>
          </Pressable>
        </View>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.md, gap: spacing.sm },
  cardOn: { borderColor: colors.success, backgroundColor: colors.successSoft },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft },
  iconOn: { backgroundColor: colors.success },
  title: { fontSize: fontSize.md, fontWeight: '700', color: colors.text },
  sub: { fontSize: fontSize.xs, color: colors.textMuted, marginTop: 2 },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.primary, paddingHorizontal: spacing.md, paddingVertical: spacing.sm + 2, borderRadius: radius.md },
  btnLeave: { backgroundColor: colors.success },
  btnText: { color: '#fff', fontWeight: '700', fontSize: fontSize.sm },
  links: { flexDirection: 'row', gap: spacing.lg, paddingLeft: 40 + spacing.md },
  link: { fontSize: fontSize.xs, fontWeight: '700', color: colors.primary },
  linkMuted: { fontSize: fontSize.xs, color: colors.textMuted },
  error: { fontSize: fontSize.xs, color: colors.danger },
});
