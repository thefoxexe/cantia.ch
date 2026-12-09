import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getPendingInvite } from './pendingInvite';
import { DEFAULT_MEMBER_LEVELS, FULL_LEVELS, levelsOf, type Levels } from './permissions/modules';
import { AppState, Platform } from 'react-native';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import * as QueryParams from 'expo-auth-session/build/QueryParams';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { ORG_COLUMNS } from './orgColumns';
import { isPlatformAdmin as checkIsPlatformAdmin } from './api/admin';
import { updateMyMember } from './api/members';
import { applyLocaleFromUrlParam, AVAILABLE_LOCALES, getAppLocale, i18next, restoreCachedLocale, setAppLocale, type AppLocale } from './translations';
import { setWorkTerm, type WorkTerm } from './vocabulary';
import { getStoredAttribution, getStoredFiduciaryInvite, getStoredOrigin, getStoredReferral } from './siteAnalytics';
import { readPlanIntent } from './planIntent';
import type { Organization, OrgRole } from './types';
import { IS_DEMO } from './demo';

// The public demo (demo.cantia.ch) never opens the super admin, whatever
// its local fixtures say: the panel is internal to Cantia.
const checkAdmin = () => (IS_DEMO ? Promise.resolve(false) : checkIsPlatformAdmin());

// Required for web only: lets the popup opened by signInWithGoogle() close
// itself and hand the session back to the tab that opened it, once Google's
// redirect lands back on our own page.
WebBrowser.maybeCompleteAuthSession();

// Everything besides Finance defaults to granted for a member with no
// custom role assigned — assigning one and only touching, say, the Finance
// checkbox shouldn't silently strip access to Métré/Planning/Documents the
// member already had. Finance is the one opt-in-only permission (see équipe
// screen and 20260812130000's rationale).
interface RolePermissions {
  metre: boolean;
  planning: boolean;
  documents: boolean;
  subcontractors: boolean;
}

const FULL_ACCESS: RolePermissions = { metre: true, planning: true, documents: true, subcontractors: true };

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  organization: Organization | null;
  role: OrgRole | null;
  // Whether the signed-in member can see aggregate financial data —
  // chiffre d'affaires, rentabilité, trésorerie, comptabilité — always true
  // for owner/admin, opt-in per member otherwise (see équipe screen).
  // Derived from the role itself, not just the raw DB flag, so a
  // stale/missing can_view_finances value on an admin/owner row can never
  // lock them out. Devis/facture creation itself is gated by
  // canManageDevis below, not this — see its own comment for why they're
  // separate.
  canViewFinances: boolean;
  // Whether the signed-in member can create/manage devis, factures,
  // travaux supplémentaires and situations de chantier — always true for
  // owner/admin or anyone with canViewFinances (the broader permission
  // implies the narrower one), opt-in per member otherwise. Deliberately
  // separate from canViewFinances: a chef de chantier should be able to
  // create a devis without also seeing the company's aggregate financial
  // health.
  canManageDevis: boolean;
  // Same opt-in-only semantics as canViewFinances: always true for
  // owner/admin, granted per member via a custom role otherwise.
  canCreateProjects: boolean;
  canManagePayroll: boolean;
  permissions: RolePermissions;
  // Level per module (none / view / manage) of the signed-in member.
  levels: Levels;
  // Cantia's own platform role (super-admin panel), entirely separate from
  // org-level owner/admin — resolved server-side via is_platform_admin(),
  // never derived from anything in the organization/role payload above.
  isPlatformAdmin: boolean;
  loading: boolean;
  // Set once Supabase reports a PASSWORD_RECOVERY auth event (the user
  // followed the "mot de passe oublié" e-mail link) — the root layout's
  // redirect effect checks this to force them onto /(auth)/update-password
  // instead of wherever the session/organization state would otherwise
  // send them.
  isPasswordRecovery: boolean;
  // The user has an authenticator app and this session has not yet given
  // its code (signed in with the password, Google or Microsoft only): the
  // root layout keeps them on /(auth)/mfa until it is entered.
  mfaPending: boolean;
  refreshOrganization: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  // needsVerification is true when Supabase's "Confirm email" setting is on
  // and the account isn't confirmed yet — signUp() then returns no session
  // (nothing to sign in with) until verifySignupCode() succeeds.
  signUp: (email: string, password: string, fullName: string, newsletterOptIn?: boolean) => Promise<{ error: string | null; needsVerification: boolean; alreadyRegistered?: boolean }>;
  verifySignupCode: (email: string, code: string) => Promise<{ error: string | null }>;
  resendSignupCode: (email: string) => Promise<{ error: string | null }>;
  // Updates organization_members.locale (the source of truth) for the
  // current user+org and switches the running app's language immediately.
  changeLocale: (locale: AppLocale) => Promise<{ error: string | null }>;
  signInWithGoogle: () => Promise<{ error: string | null }>;
  signInWithMicrosoft: () => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  createOrganization: (
    name: string,
    trade: string | null,
    workTerm?: WorkTerm,
    specialties?: string[],
    acquisition?: { source: string; detail?: string | null } | null,
    afterCreate?: (orgId: string) => Promise<void>,
  ) => Promise<{ error: string | null }>;
  resetPassword: (email: string) => Promise<{ error: string | null }>;
  updatePassword: (newPassword: string) => Promise<{ error: string | null }>;
  // Supabase sends a confirmation link to the NEW address before the
  // change actually takes effect (and, with "Secure email change" on in
  // the dashboard, one to the old address too) — the account's email
  // doesn't change until that link is followed, so callers must not treat
  // a successful call here as "done", only as "check your inbox".
  updateEmail: (newEmail: string) => Promise<{ error: string | null }>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

// Whether a session still owes the code of its authenticator app: the user
// has a verified TOTP factor and the access token is not at level aal2 yet.
// Read from the session itself (no network call).
function sessionNeedsMfa(session: Session | null): boolean {
  if (!session?.user) return false;
  const hasTotp = (session.user.factors ?? []).some((f) => f.factor_type === 'totp' && f.status === 'verified');
  if (!hasTotp) return false;
  try {
    const part = session.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = typeof atob === 'function' ? atob(part) : Buffer.from(part, 'base64').toString('utf8');
    return JSON.parse(json).aal !== 'aal2';
  } catch {
    return true;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [organization, setOrganization] = useState<Organization | null>(null);
  // Every screen's own data-loading effect is typically
  // `useCallback(..., [organization])` + `useFocusEffect` — and
  // useFocusEffect re-runs its callback immediately whenever that callback's
  // *reference* changes while the screen is already focused, not just on an
  // actual navigation focus event (see expo-router's useFocusEffect: its
  // outer useEffect depends on `[effect, navigation]`). loadOrganization()
  // refetches on every app-foreground (e.g. returning from the native
  // camera to take a receipt photo) — without this guard, that refetch
  // handed out a brand-new `organization` object every time even when
  // nothing about it had changed, which cascaded into every open screen's
  // load() re-running, flipping its `loading` flag, and unmounting (then
  // remounting fresh) anything gated behind `if (loading) return
  // <LoadingScreen/>` — including open modals, silently wiping whatever the
  // user was mid-typing or mid-scanning right as a photo finished uploading.
  const lastOrgSnapshotRef = useRef<string | null>(null);
  const unsavedLocaleRef = useRef<AppLocale | null>(null);
  const [role, setRole] = useState<OrgRole | null>(null);
  const [canViewFinances, setCanViewFinances] = useState(false);
  const [canManageDevis, setCanManageDevis] = useState(false);
  const [canCreateProjects, setCanCreateProjects] = useState(false);
  const [canManagePayroll, setCanManagePayroll] = useState(false);
  const [permissions, setPermissions] = useState<RolePermissions>(FULL_ACCESS);
  const [levels, setLevels] = useState<Levels>({ ...DEFAULT_MEMBER_LEVELS });
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);

  const loadOrganization = useCallback(async (userId: string) => {
    try {
      const { data: membershipRaw } = await supabase
        .from('organization_members')
        .select(
          (`role, role_id, organization_id, locale, organizations(${ORG_COLUMNS}), organization_roles(*)`) as string,
        )
        .eq('user_id', userId)
        .limit(1)
        .maybeSingle();
      const membership = membershipRaw as unknown as {
        role: string;
        role_id: string | null;
        locale: string | null;
        organizations: unknown;
        organization_roles: unknown;
      } | null;

      if (membership?.organizations) {
        const orgData = membership.organizations as unknown as Organization;
        // The company IBAN is not readable from the table: org_iban() returns
        // it to the owner, the admins and the roles that make invoices, pay
        // or run payroll, and null to everyone else.
        const { data: iban, error: ibanError } = await supabase.rpc('org_iban', { p_org: orgData.id });
        if (!ibanError) orgData.iban = (iban as string | null) ?? null;
        else {
          // Database not migrated yet (no org_iban): the column is still readable.
          const { data: row } = await supabase.from('organizations').select('iban').eq('id', orgData.id).maybeSingle();
          orgData.iban = (row as { iban: string | null } | null)?.iban ?? null;
        }
        // Keep the same object reference when nothing actually changed —
        // see lastOrgSnapshotRef above for why this matters far beyond a
        // wasted render.
        const snapshot = JSON.stringify(orgData);
        if (snapshot !== lastOrgSnapshotRef.current) {
          lastOrgSnapshotRef.current = snapshot;
          // Chantier / projet / mandat / dossier: re-render every string
          // with the company's word (lib/vocabulary.ts).
          if (setWorkTerm(orgData.work_term)) i18next.changeLanguage(i18next.language);
          setOrganization(orgData);
        }
        setRole(membership.role as OrgRole);
        // organization_members.locale is the source of truth — reconcile
        // it against whatever the AsyncStorage cache guessed at boot.
        // A language the member picked but that could not be saved stays in
        // force for this session instead of being reset at every reload.
        const dbLocale = membership.locale as AppLocale | null;
        if (!unsavedLocaleRef.current && dbLocale && AVAILABLE_LOCALES.includes(dbLocale) && dbLocale !== getAppLocale()) {
          setAppLocale(dbLocale);
        }
        const assignedRole = membership.organization_roles as unknown as {
          can_view_finances: boolean;
          can_manage_devis: boolean;
          can_view_metre: boolean;
          can_view_planning: boolean;
          can_view_documents: boolean;
          can_view_subcontractors: boolean;
          can_create_projects: boolean;
          can_manage_payroll: boolean;
        } | null;
        const isStructuralAdmin = membership.role !== 'member';
        const hasNoCustomRole = !membership.role_id;
        setLevels(isStructuralAdmin ? { ...FULL_LEVELS } : levelsOf(hasNoCustomRole ? null : (membership.organization_roles as any)));
        const financeAccess = isStructuralAdmin || !!assignedRole?.can_view_finances;
        setCanViewFinances(financeAccess);
        setCanManageDevis(financeAccess || !!assignedRole?.can_manage_devis);
        setCanCreateProjects(isStructuralAdmin || !!assignedRole?.can_create_projects);
        setCanManagePayroll(isStructuralAdmin || !!assignedRole?.can_manage_payroll);
        setPermissions(
          isStructuralAdmin || hasNoCustomRole
            ? FULL_ACCESS
            : {
                metre: !!assignedRole?.can_view_metre,
                planning: !!assignedRole?.can_view_planning,
                documents: !!assignedRole?.can_view_documents,
                subcontractors: !!assignedRole?.can_view_subcontractors,
              },
        );
      } else {
        lastOrgSnapshotRef.current = null;
        if (setWorkTerm(null)) i18next.changeLanguage(i18next.language);
        setOrganization(null);
        setRole(null);
        setCanViewFinances(false);
        setCanManageDevis(false);
        setCanCreateProjects(false);
        setCanManagePayroll(false);
        setPermissions(FULL_ACCESS);
      }
    } catch (err) {
      console.error('Failed to load organization', err);
      lastOrgSnapshotRef.current = null;
      setOrganization(null);
      setRole(null);
      setCanViewFinances(false);
      setCanManageDevis(false);
      setCanCreateProjects(false);
      setCanManagePayroll(false);
      setPermissions(FULL_ACCESS);
    }
  }, []);

  const refreshOrganization = useCallback(async () => {
    if (session?.user) await loadOrganization(session.user.id);
  }, [session, loadOrganization]);

  // Fire-and-forget: gets the app into the right language immediately on a
  // repeat visit, before the session/org round-trip below even resolves.
  // loadOrganization() reconciles it against organization_members.locale
  // (the real source of truth) once that lands. applyLocaleFromUrlParam runs
  // after, so an explicit ?locale=de carried over from the marketing site
  // (see lib/appHost.ts's authHref) wins over a stale cached guess.
  useEffect(() => {
    restoreCachedLocale().then(applyLocaleFromUrlParam);
  }, []);

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        setSession(data.session);
        if (data.session?.user) {
          await Promise.all([loadOrganization(data.session.user.id), checkAdmin().then(setIsPlatformAdmin)]);
        }
      })
      .catch((err) => {
        console.error('Failed to get session', err);
      })
      .finally(() => {
        setLoading(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange(async (_event, newSession) => {
      if (_event === 'PASSWORD_RECOVERY') setIsPasswordRecovery(true);
      setSession(newSession);
      if (newSession?.user) {
        await Promise.all([loadOrganization(newSession.user.id), checkAdmin().then(setIsPlatformAdmin)]);
      } else {
        setOrganization(null);
        setRole(null);
        setCanViewFinances(false);
        setPermissions(FULL_ACCESS);
        setIsPlatformAdmin(false);
      }
      setLoading(false);
    });

    return () => listener.subscription.unsubscribe();
  }, [loadOrganization]);

  // On web, a tab left open in the background (e.g. while working in
  // another app) still counts as "active" per AppState — it just tracks
  // document.visibilitychange, not real engagement. That let last_seen_at
  // look fresh for hours with no one actually using Cantia. Track genuine
  // interaction ourselves and only let the periodic beats through when
  // something real happened recently; native doesn't need this since an
  // unattended screen dims/locks well before it would matter.
  const lastInteractionRef = useRef(Date.now());
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const markActive = () => {
      lastInteractionRef.current = Date.now();
    };
    const events: Array<keyof DocumentEventMap> = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((event) => document.addEventListener(event, markActive, { passive: true }));
    return () => {
      events.forEach((event) => document.removeEventListener(event, markActive));
    };
  }, []);

  // "Online" presence for the équipe screen/dashboard: bumps last_seen_at
  // every 60s while signed in, foregrounded, and (on web) recently
  // interacted with — see lastInteractionRef above.
  useEffect(() => {
    if (!session?.user) return;
    const ACTIVITY_WINDOW_MS = 5 * 60 * 1000;
    const recentlyActive = () =>
      Platform.OS !== 'web' || Date.now() - lastInteractionRef.current < ACTIVITY_WINDOW_MS;
    const beat = () => {
      supabase.rpc('touch_presence').then(() => {}, () => {});
    };
    beat();
    const interval = setInterval(() => {
      if (AppState.currentState === 'active' && recentlyActive()) beat();
    }, 60000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && recentlyActive()) beat();
    });
    return () => {
      clearInterval(interval);
      sub.remove();
    };
  }, [session?.user?.id]);

  // Refreshes organization/role on foreground — otherwise a change made by
  // someone else (e.g. being promoted to admin, or removed from the org)
  // only appears after a full sign-out/sign-in, since loadOrganization
  // above only runs once at mount and on auth events, never in response to
  // another user's write. Rate-limited so switching tabs/apps repeatedly
  // doesn't refetch on every single foreground.
  useEffect(() => {
    if (!session?.user) return;
    let lastRefresh = Date.now();
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      const now = Date.now();
      if (now - lastRefresh < 30000) return;
      lastRefresh = now;
      loadOrganization(session.user.id);
    });
    return () => sub.remove();
  }, [session?.user?.id, loadOrganization]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error?.message ?? null };
  }, []);

  const signUp = useCallback(async (email: string, password: string, fullName: string, newsletterOptIn: boolean = true) => {
    // Whatever language the marketing site was showing when they signed up
    // (French by default, German on /de/... pages) — create_organization()
    // reads this back out of raw_user_meta_data and seeds
    // organization_members.locale with it, same mechanism as full_name.
    // newsletter_opt_in travels the same way, read by
    // handle_new_user_newsletter_pref() the moment the auth.users row is
    // created — there's no session yet to write newsletter_subscriptions
    // directly while "Confirm email" is still pending.
    const locale = getAppLocale();
    // Cantia Partners: the partner link clicked before signing up travels
    // with the account, so it survives an email confirmed on another
    // device or a cleared cookie (read back when the company is created).
    const stored = Platform.OS === 'web' ? getStoredReferral() : null;
    const referral = stored ? { ...stored, source: 'link' } : undefined;
    // Cantia Accounting: same for a fiduciary's invitation link.
    const fiduciaryInvite = Platform.OS === 'web' ? getStoredFiduciaryInvite() : null;
    // An offer code of the sign-up link (Black Friday BF2026…) also travels
    // with the account: the plan screen still finds it on another device.
    const offerCode = readPlanIntent().offer;
    // An invitation to join a company: the same, read back by app/_layout.tsx
    // when the account has no company yet.
    const orgInvite = await getPendingInvite().catch(() => null);
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          locale,
          newsletter_opt_in: newsletterOptIn,
          ...(referral ? { referral } : {}),
          ...(fiduciaryInvite ? { fiduciary_invite: fiduciaryInvite } : {}),
          ...(offerCode ? { offer_code: offerCode } : {}),
          ...(orgInvite ? { org_invite: orgInvite } : {}),
        },
      },
    });
    // Supabase returns a user with no session when "Confirm email" is
    // enabled and this account isn't confirmed yet — that's the only
    // reliable signal here, since the call itself still succeeds either way.
    // An address that already has an account comes back with no identity
    // and no e-mail is sent (Supabase hides that the account exists).
    const alreadyRegistered = !error && !!data.user && (data.user.identities?.length ?? 1) === 0;
    return { error: error?.message ?? null, needsVerification: !error && !data.session && !alreadyRegistered, alreadyRegistered };
  }, []);

  const changeLocale = useCallback(
    async (locale: AppLocale) => {
      await setAppLocale(locale);
      if (!session?.user || !organization) return { error: null };
      const { error } = await updateMyMember(organization.id, session.user.id, { locale });
      unsavedLocaleRef.current = error ? locale : null;
      return { error };
    },
    [session, organization],
  );

  const verifySignupCode = useCallback(async (email: string, code: string) => {
    const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'signup' });
    return { error: error?.message ?? null };
  }, []);

  const resendSignupCode = useCallback(async (email: string) => {
    const { error } = await supabase.auth.resend({ type: 'signup', email });
    return { error: error?.message ?? null };
  }, []);

  // Web: a plain full-page redirect (Supabase's own default behavior when
  // skipBrowserRedirect isn't set) — no popup, so no risk of mobile Safari/
  // Chrome blocking a window.open() call, and the returning page picks the
  // session straight out of the URL since detectSessionInUrl is enabled.
  //
  // Native: skipBrowserRedirect gets us the auth URL without any redirect
  // happening, WebBrowser.openAuthSessionAsync opens it as an in-app browser
  // sheet and waits for the provider to bounce back to our own `cantia://`
  // scheme, and the tokens are pulled out of that return URL by hand since
  // native has no "current page" for Supabase to auto-detect a session from.
  // Shared by Google and Microsoft — same dance either way, only the
  // provider id and the generic error message differ.
  const signInWithOAuthProvider = useCallback(async (provider: 'google' | 'azure', providerLabel: string) => {
    if (Platform.OS === 'web') {
      const redirectTo = typeof window !== 'undefined' ? window.location.origin : undefined;
      const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo } });
      return { error: error?.message ?? null };
    }

    const redirectTo = Linking.createURL('auth-callback');
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo, skipBrowserRedirect: true },
    });
    if (error || !data?.url) return { error: error?.message ?? `Impossible de démarrer la connexion ${providerLabel}.` };

    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (result.type !== 'success') return { error: null };

    const { params, errorCode } = QueryParams.getQueryParams(result.url);
    if (errorCode) return { error: errorCode };
    const { access_token, refresh_token } = params;
    if (!access_token || !refresh_token) return { error: `Connexion ${providerLabel} incomplète.` };

    const { error: sessionError } = await supabase.auth.setSession({ access_token, refresh_token });
    return { error: sessionError?.message ?? null };
  }, []);

  const signInWithGoogle = useCallback(() => signInWithOAuthProvider('google', 'Google'), [signInWithOAuthProvider]);
  // Supabase's built-in provider id for Microsoft Entra ID (formerly Azure
  // AD) is 'azure' — set up in Supabase Dashboard > Authentication >
  // Providers > Azure, using an app registration created in the Azure
  // Portal.
  const signInWithMicrosoft = useCallback(() => signInWithOAuthProvider('azure', 'Microsoft'), [signInWithOAuthProvider]);

  // Only this browser or device. The default ('global') revokes every
  // session of the account: signing out of Cantia Accounting, or on the
  // phone, then broke the session still open in app.cantia.ch (the
  // database kept accepting its token, the edge functions refused it).
  const signOut = useCallback(async () => {
    await supabase.auth.signOut({ scope: 'local' });
  }, []);

  // Web: redirect back to the app's own origin — the recovery link lands
  // there with the token in the URL, detectSessionInUrl picks it up, and
  // the PASSWORD_RECOVERY event above sends them to update-password.
  // Native: same idea via the cantia:// deep link scheme.
  const resetPassword = useCallback(async (email: string) => {
    const redirectTo = Platform.OS === 'web' ? (typeof window !== 'undefined' ? window.location.origin : undefined) : Linking.createURL('/');
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    return { error: error?.message ?? null };
  }, []);

  const updatePassword = useCallback(async (newPassword: string) => {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (!error) setIsPasswordRecovery(false);
    return { error: error?.message ?? null };
  }, []);

  const updateEmail = useCallback(async (newEmail: string) => {
    const redirectTo = Platform.OS === 'web' ? (typeof window !== 'undefined' ? window.location.origin : undefined) : Linking.createURL('/');
    const { error } = await supabase.auth.updateUser({ email: newEmail }, { emailRedirectTo: redirectTo });
    return { error: error?.message ?? null };
  }, []);

  const createOrganization = useCallback(
    async (
      name: string,
      trade: string | null,
      workTerm: WorkTerm = 'chantier',
      specialties: string[] = [],
      acquisition: { source: string; detail?: string | null } | null = null,
      // The company profile typed during the onboarding (address, logo…),
      // written before the organization is loaded: the plan screen comes
      // next as soon as it is.
      afterCreate?: (orgId: string) => Promise<void>,
    ) => {
      // Attribution was captured (if any) back on cantia.ch's first pageview
      // and survives the domain jump to app.cantia.ch via a shared cookie —
      // see lib/siteAnalytics.ts. Native has no such cookie/URL, so this is
      // naturally a no-op there.
      const attr = Platform.OS === 'web' ? getStoredAttribution() : null;
      const referrer = Platform.OS === 'web' && typeof document !== 'undefined' ? document.referrer || null : null;
      // Cantia Partners: the referral is put on the user just before the
      // company is created; a database trigger then attributes the company
      // in the same transaction (see
      // supabase/migrations/20260929190000_partners_attribution_hardening.sql).
      // The link clicked (cookie), unless the account already carries one
      // from its signup (first touch). Nothing to type for the client.
      const stored = Platform.OS === 'web' ? getStoredReferral() : null;
      const existing = (session?.user?.user_metadata as { referral?: { code?: string } } | undefined)?.referral;
      // Cantia Accounting: a fiduciary's invitation link, same mechanism
      // (fiduciary_claim_on_new_owner trigger).
      const metadata = session?.user?.user_metadata as { fiduciary_invite?: string } | undefined;
      const fiduciaryInvite = (Platform.OS === 'web' ? getStoredFiduciaryInvite() : null) ?? metadata?.fiduciary_invite ?? null;
      const patch: Record<string, unknown> = {};
      if (stored && !existing?.code) patch.referral = { ...stored, source: 'link' };
      if (fiduciaryInvite && metadata?.fiduciary_invite !== fiduciaryInvite) patch.fiduciary_invite = fiduciaryInvite;
      if (Object.keys(patch).length) await supabase.auth.updateUser({ data: patch });
      const { data: created, error } = await supabase.rpc('create_organization', {
        org_name: name,
        org_trade: trade,
        p_utm_source: attr?.utm_source ?? null,
        p_utm_medium: attr?.utm_medium ?? null,
        p_utm_campaign: attr?.utm_campaign ?? null,
        p_utm_content: attr?.utm_content ?? null,
        p_utm_term: attr?.utm_term ?? null,
        p_gclid: attr?.gclid ?? null,
        p_referrer: referrer,
      });
      if (error) return { error: error.message };
      // Second chance if the trigger could not use the metadata (update
      // refused, older session): the server ignores it when the company is
      // already attributed. Failing here never blocks the signup.
      const orgId = (created as { id?: string } | null)?.id;
      const fallback = stored ?? (existing?.code ? (existing as { code: string; visitor_id?: string; first_click_at?: string }) : null);
      if (fallback && orgId) {
        const { error: refError } = await supabase.rpc('attribute_referral', {
          p_organization_id: orgId,
          p_code: fallback.code,
          p_visitor_id: fallback.visitor_id ?? null,
          p_first_click_at: fallback.first_click_at ?? null,
        });
        if (refError) console.warn('[partners] attribution skipped:', refError.message);
      }
      if (fiduciaryInvite && orgId) {
        await supabase.rpc('org_claim_fiduciary_invite', { p_org: orgId, p_token: fiduciaryInvite });
      }
      // Where the signup came from, for the admin dashboard: the first
      // visit on cantia.ch (only kept when cookies were accepted) and the
      // surface it happened on. Never blocks the signup.
      if (orgId) {
        const origin = Platform.OS === 'web' ? getStoredOrigin() : null;
        const { error: originError } = await supabase.rpc('record_signup_origin', {
          p_org: orgId,
          p_visitor_id: origin?.visitor_id ?? null,
          p_landing_path: origin?.landing_path ?? null,
          p_landing_referrer: origin?.referrer ?? null,
          p_first_seen_at: origin?.first_seen_at ?? null,
          p_host: Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.hostname : Platform.OS,
        });
        if (originError) console.warn('[signup] origin not recorded:', originError.message);
      }
      // Chantier / projet / mandat / dossier, asked on the same screen.
      // and the trades inside the sector.
      if ((workTerm !== 'chantier' || specialties.length) && orgId) {
        await supabase.from('organizations').update({ work_term: workTerm, ...(specialties.length ? { trade_specialties: specialties } : {}) }).eq('id', orgId);
      }
      // « Comment avez-vous connu Cantia ? » — never blocks the signup.
      if (acquisition && orgId) {
        const { error: acqError } = await supabase.rpc('set_acquisition_source', {
          p_organization_id: orgId,
          p_source: acquisition.source,
          p_detail: acquisition.detail ?? null,
        });
        if (acqError) console.warn('[signup] acquisition source not recorded:', acqError.message);
      }
      if (afterCreate && orgId) {
        try {
          await afterCreate(orgId);
        } catch (e) {
          console.warn('[signup] profile not fully saved:', e);
        }
      }
      if (session?.user) await loadOrganization(session.user.id);
      return { error: null };
    },
    [session, loadOrganization],
  );

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      mfaPending: sessionNeedsMfa(session),
      organization,
      role,
      canViewFinances,
      canManageDevis,
      canCreateProjects,
      canManagePayroll,
      permissions,
      levels,
      isPlatformAdmin,
      loading,
      isPasswordRecovery,
      refreshOrganization,
      signIn,
      signUp,
      verifySignupCode,
      resendSignupCode,
      changeLocale,
      signInWithGoogle,
      signInWithMicrosoft,
      signOut,
      createOrganization,
      resetPassword,
      updatePassword,
      updateEmail,
    }),
    [
      session,
      organization,
      role,
      canViewFinances,
      canManageDevis,
      canCreateProjects,
      canManagePayroll,
      permissions,
      levels,
      isPlatformAdmin,
      loading,
      isPasswordRecovery,
      refreshOrganization,
      signIn,
      signUp,
      verifySignupCode,
      resendSignupCode,
      changeLocale,
      signInWithGoogle,
      signInWithMicrosoft,
      signOut,
      createOrganization,
      resetPassword,
      updatePassword,
      updateEmail,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
