import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../../../lib/auth-context';
import { supabase } from '../../../lib/supabase';
import { acceptInvite, getInviteDetails, type InviteDetails } from '../../../lib/api/invites';
import { InviteAccess, companyModules, inviteLevels, inviteRoleName } from '../../../components/team/InviteAccess';
import { fmt, teamCopy } from '../../../lib/team/copy';
import type { PermModule } from '../../../lib/permissions/modules';
import { setPendingInvite, clearPendingInvite } from '../../../lib/pendingInvite';
import { OnboardingShell } from '../../../components/site/OnboardingShell';
import { sans, site } from '../../../lib/siteTheme';
import { Button, LoadingScreen, Screen } from '../../../components/ui';
import { useTranslation } from '../../../lib/translations';
import { colors, fontSize, spacing } from '../../../lib/theme';
import { displayType } from '../../../lib/marketingTheme';
import { BrandLogo } from '../../../components/brand/Logo';

export default function JoinScreen() {
  const { t } = useTranslation();
  const { token } = useLocalSearchParams<{ token: string }>();
  const router = useRouter();
  const { session, organization, refreshOrganization } = useAuth();
  const [orgName, setOrgName] = useState<string | null>(null);
  const [valid, setValid] = useState<boolean | null>(null);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentMemberCount, setCurrentMemberCount] = useState<number | null>(null);
  const [confirmSwitch, setConfirmSwitch] = useState(false);
  const [details, setDetails] = useState<InviteDetails | null>(null);
  // Joined: the welcome step (what shows in the menu) before entering.
  const [joined, setJoined] = useState(false);
  const [hidden, setHidden] = useState<PermModule[]>([]);
  const [starting, setStarting] = useState(false);
  const c = teamCopy();

  useEffect(() => {
    if (token) setPendingInvite(token);
  }, [token]);

  useEffect(() => {
    if (!token) return;
    getInviteDetails(token).then((d) => {
      setDetails(d);
      setOrgName(d.organizationName);
      setValid(d.valid);
    });
  }, [token]);

  useEffect(() => {
    if (organization && !joined) clearPendingInvite();
  }, [organization, joined]);

  const loadCurrentMemberCount = useCallback(async () => {
    if (!organization) return;
    const { count } = await supabase
      .from('organization_members')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organization.id);
    setCurrentMemberCount(count ?? null);
  }, [organization]);

  useFocusEffect(
    useCallback(() => {
      loadCurrentMemberCount();
    }, [loadCurrentMemberCount]),
  );

  async function handleAccept(confirmLeaveCurrent = false) {
    setJoining(true);
    setError(null);
    const { error: err } = await acceptInvite(token, confirmLeaveCurrent);
    setJoining(false);
    if (err) {
      // Already in this company (e.g. the team link opened a second time):
      // nothing to join, just take the person into the app.
      if (/déjà membre/i.test(err)) {
        await forgetInvite();
        await refreshOrganization();
        router.replace('/(app)');
        return;
      }
      setError(err);
      return;
    }
    setJoined(true);
  }

  // Arriving from the invitation link with a fresh account (no company yet):
  // the person joins straight away, without a second click. Someone who
  // already runs a company still confirms below before leaving it.
  const autoTried = useRef(false);
  useEffect(() => {
    if (!session || organization || valid !== true || joined || autoTried.current) return;
    autoTried.current = true;
    handleAccept();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, organization, valid, joined]);

  // Welcome step done: what is unticked stays out of the menu (per person).
  async function handleStart() {
    setStarting(true);
    if (hidden.length) await supabase.auth.updateUser({ data: { hidden_nav: hidden } }).catch(() => undefined);
    await clearPendingInvite();
    await refreshOrganization();
  }

  const levels = inviteLevels(details);
  const modules = companyModules(details?.enabledModules ?? []);
  const roleLine = (
    <>
      {details?.invitedBy ? <Text style={styles.inviter}>{fmt(c.invitedBy, { name: details.invitedBy })}</Text> : null}
      <Text style={styles.orgName}>{orgName}</Text>
      <View style={styles.rolePill}>
        <Text style={styles.rolePillText}>{fmt(c.invitedAs, { role: inviteRoleName(details) })}</Text>
      </View>
    </>
  );
  const access = (
    <View style={{ marginTop: spacing.lg, gap: 8 }}>
      <Text style={styles.accessTitle}>{c.accessTitle}</Text>
      <InviteAccess levels={levels} modules={modules} />
    </View>
  );

  // Forget the invitation everywhere (storage and the account), so the app
  // stops bringing the person back here.
  async function forgetInvite() {
    await clearPendingInvite();
    if (session) await supabase.auth.updateUser({ data: { org_invite: null } }).catch(() => undefined);
  }

  useEffect(() => {
    if (valid === false) forgetInvite();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valid]);

  async function handleCreateInstead() {
    await forgetInvite();
    router.replace('/(auth)/onboarding');
  }

  if (joined) {
    return (
      <OnboardingShell contentContainerStyle={styles.scroll}>
        <View style={[styles.container, { maxWidth: 520 }]}>
          <BrandLogo height={36} style={{ alignSelf: 'center', marginBottom: 20 }} />
          <Text style={styles.title}>{fmt(c.welcomeTitle, { org: orgName ?? '' })}</Text>
          <Text style={styles.subtitle}>{c.welcomeText}</Text>
          <View style={{ marginTop: spacing.lg }}>
            <InviteAccess
              levels={levels}
              modules={modules}
              hidden={hidden}
              onToggle={(m) => setHidden((h) => (h.includes(m) ? h.filter((x) => x !== m) : [...h, m]))}
            />
          </View>
          <Button title={c.start} onPress={handleStart} loading={starting} style={{ marginTop: spacing.xl }} />
        </View>
      </OnboardingShell>
    );
  }

  // Joining on its own (see above): nothing to click, so nothing to show.
  if (valid === null || (valid && session && !organization && !error && !joined)) {
    return (
      <OnboardingShell>
        <LoadingScreen />
      </OnboardingShell>
    );
  }

  if (!valid) {
    return (
      <OnboardingShell contentContainerStyle={styles.scroll}>
          <View style={styles.container}>
            <BrandLogo height={36} style={{ alignSelf: 'center', marginBottom: 20 }} />
            <Text style={styles.title}>{t('authJoinToken.invalidTitle')}</Text>
            <Text style={styles.subtitle}>
              {t('authJoinToken.invalidText')}
            </Text>
            <Button
              title={session ? t('authJoinToken.createInsteadBtn') : t('authJoinToken.goToLogin')}
              onPress={() => router.replace(session ? '/(auth)/onboarding' : '/(auth)/login')}
              style={{ marginTop: spacing.xl }}
            />
          </View>
        </OnboardingShell>
    );
  }

  if (!session) {
    return (
      <OnboardingShell contentContainerStyle={styles.scroll}>
          <View style={styles.container}>
            <BrandLogo height={36} style={{ alignSelf: 'center', marginBottom: 20 }} />
            <Text style={styles.title}>{t('authJoinToken.invitedTitle')}</Text>
            {roleLine}
            <Text style={styles.subtitle}>{t('authJoinToken.createAccountToJoin')}</Text>
            {access}
            <Button title={t('authJoinToken.createAccountBtn')} onPress={() => router.push(`/(auth)/signup?invite=${encodeURIComponent(token)}` as any)} style={{ marginTop: spacing.xl }} />
            <Button
              title={t('authJoinToken.alreadyHaveAccount')}
              variant="secondary"
              onPress={() => router.push('/(auth)/login')}
              style={{ marginTop: spacing.md }}
            />
          </View>
        </OnboardingShell>
    );
  }

  if (organization) {
    if (currentMemberCount === null) {
      return (
        <OnboardingShell>
          <LoadingScreen />
        </OnboardingShell>
      );
    }

    if (currentMemberCount > 1) {
      return (
        <OnboardingShell contentContainerStyle={styles.scroll}>
            <View style={styles.container}>
              <Text style={styles.title}>{t('authJoinToken.alreadyInOrgTitle')}</Text>
              <Text style={styles.subtitle}>
                {t('authJoinToken.alreadyInOrgManyText', { org: organization.name, count: currentMemberCount })}
              </Text>
              <Button title={t('authJoinToken.backToApp')} onPress={() => router.replace('/(app)')} style={{ marginTop: spacing.xl }} />
            </View>
          </OnboardingShell>
      );
    }

    // Sole member of their current org: switching is allowed, but it
    // deletes that org and all its data, so require an explicit,
    // separate confirmation step before calling acceptInvite(token, true).
    if (!confirmSwitch) {
      return (
        <OnboardingShell contentContainerStyle={styles.scroll}>
            <View style={styles.container}>
              <Text style={styles.title}>{t('authJoinToken.alreadyInOrgTitle')}</Text>
              <Text style={styles.subtitle}>
                {t('authJoinToken.switchConfirmText', { currentOrg: organization.name, newOrg: orgName })}
              </Text>
              <Button
                title={t('authJoinToken.joinInstead', { org: orgName })}
                variant="secondary"
                onPress={() => setConfirmSwitch(true)}
                style={{ marginTop: spacing.xl }}
              />
              <Button title={t('authJoinToken.backToApp')} onPress={() => router.replace('/(app)')} style={{ marginTop: spacing.md }} />
            </View>
          </OnboardingShell>
      );
    }

    return (
      <OnboardingShell contentContainerStyle={styles.scroll}>
          <View style={styles.container}>
            <Feather name="alert-triangle" size={32} color={colors.danger} style={{ alignSelf: 'center', marginBottom: spacing.md }} />
            <Text style={[styles.title, { color: colors.danger }]}>{t('authJoinToken.irreversibleTitle')}</Text>
            <Text style={styles.subtitle}>
              {t('authJoinToken.irreversibleText', { newOrg: orgName, currentOrg: organization.name })}
            </Text>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Button
              title={t('authJoinToken.deleteAndJoin', { org: organization.name, newOrg: orgName })}
              variant="danger"
              onPress={() => handleAccept(true)}
              loading={joining}
              style={{ marginTop: spacing.xl }}
            />
            <Button title={t('authJoinToken.cancel')} variant="secondary" onPress={() => setConfirmSwitch(false)} style={{ marginTop: spacing.md }} />
          </View>
        </OnboardingShell>
    );
  }

  return (
    <OnboardingShell contentContainerStyle={styles.scroll}>
        <View style={styles.container}>
          <BrandLogo height={36} style={{ alignSelf: 'center', marginBottom: 20 }} />
          <Text style={styles.title}>{t('authJoinToken.joinTitle')}</Text>
          {roleLine}
          <Text style={styles.subtitle}>{t('authJoinToken.joinSubtitle')}</Text>
          {access}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button title={t('authJoinToken.joinBtn')} onPress={() => handleAccept(false)} loading={joining} style={{ marginTop: spacing.xl }} />
          <Button
            title={t('authJoinToken.createInsteadBtn')}
            variant="secondary"
            onPress={handleCreateInstead}
            style={{ marginTop: spacing.md }}
          />
        </View>
      </OnboardingShell>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  container: {
    padding: spacing.xl,
    maxWidth: 440,
    width: '100%',
    alignSelf: 'center',
  },
  logo: {
    width: 44,
    height: 44,
    alignSelf: 'center',
    marginBottom: spacing.lg,
  },
  title: {
    fontSize: fontSize.xl,
    fontWeight: '800',
    color: colors.text,
    textAlign: 'center',
  },
  orgName: {
    ...displayType,
    fontSize: fontSize.xxl,
    fontWeight: '800',
    color: colors.primary,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  subtitle: {
    ...sans,
    fontSize: 14,
    color: site.muted,
    textAlign: 'center',
    marginTop: spacing.md,
    lineHeight: 21,
  },
  inviter: {
    ...sans,
    fontSize: 13,
    color: site.muted,
    textAlign: 'center',
    marginTop: spacing.md,
  },
  rolePill: {
    alignSelf: 'center',
    marginTop: spacing.sm,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 4,
    backgroundColor: '#F1EEE6',
  },
  rolePillText: {
    ...sans,
    fontSize: 13,
    fontWeight: '600',
    color: '#1F2420',
  },
  accessTitle: {
    ...sans,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: site.muted,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.sm,
    textAlign: 'center',
    marginTop: spacing.lg,
  },
});
