import { useMarkHydrated } from '../lib/site/markHydrated';
import { Component, useEffect, useState, type ReactNode } from 'react';
import { Dimensions, Platform, Pressable, Text, View } from 'react-native';
import { Stack, useRouter, usePathname, useSegments } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider, useAuth } from '../lib/auth-context';
import { getPendingInvite } from '../lib/pendingInvite';
import { isAppHost, excludeAppHostFromIndexing } from '../lib/appHost';
import { forceLocale } from '../lib/translations';
import { installConversionTracking, trackPageview } from '../lib/siteAnalytics';
import { registerForPushNotificationsAsync } from '../lib/notifications/registerPush';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { SaveConfirmationOverlay } from '../components/SaveConfirmation';
import { DemoBanner } from '../components/DemoBanner';
import { CookieBanner } from '../components/CookieBanner';
import { getCookieConsent } from '../lib/siteAnalytics';
import { onRouteChange, startSessionReplay } from '../lib/sessionReplay';
import { holdHydrationViewport, ssrViewport } from '../lib/hydrationViewport';
import '../lib/pwaInstall';
import { useFonts } from 'expo-font';
import { savePlanIntent } from '../lib/planIntent';

// An offer link (Black Friday e-mail: app.cantia.ch/login?offer=BF2026) is
// kept as soon as the app opens, before any redirect to the login or the
// onboarding drops the query: the plan screen then shows the offer prices.
if (typeof window !== 'undefined' && window.location?.search) {
  const q = new URLSearchParams(window.location.search);
  const offer = q.get('offer') ?? q.get('promo');
  if (offer) savePlanIntent({ offer, plan: q.get('plan') ?? undefined, billing: q.get('billing') ?? undefined });
}
import { Feather } from '@expo/vector-icons';
import { captureQuoteTemplateFromUrl } from '../lib/quoteTemplateIntent';

// Build-time static rendering has no window: give React Native Web a fixed
// viewport so the HTML crawlers read is a real layout instead of a
// zero-width one. The build renders every public page twice: at desktop
// width (dist/), and at phone width when CANTIA_SSR_VIEWPORT=phone
// (dist-phone/, turned into dist/_m/ by scripts/build-phone-variants.mjs and
// served to phones by netlify/edge-functions/trailing-slash.ts). See
// lib/hydrationViewport.ts for the two sizes.
if (Platform.OS === 'web' && typeof window === 'undefined') {
  const size = ssrViewport(process.env.CANTIA_SSR_VIEWPORT);
  (Dimensions as unknown as { set: (d: unknown) => void }).set({ window: size, screen: size });
}

holdHydrationViewport();



function RootNavigation() {
  const { session, organization, role, loading, isPlatformAdmin, isPasswordRecovery, mfaPending } = useAuth();
  const segments = useSegments();
  const pathname = usePathname();
  const router = useRouter();
  // undefined = not read from storage yet, null = no pending invite.
  const [pendingInvite, setPendingInvite] = useState<string | null | undefined>(undefined);

  // Read again whenever the session changes: the invitation link may have
  // been opened after this layout mounted (sign-up in the same tab). Without
  // anything stored here (e-mail confirmed on another device), the
  // invitation kept in the account at sign-up takes over.
  const sessionUserId = session?.user?.id;
  const metaInvite = (session?.user?.user_metadata as { org_invite?: unknown } | undefined)?.org_invite;
  useEffect(() => {
    getPendingInvite().then((stored) => setPendingInvite(stored ?? (typeof metaInvite === 'string' ? metaInvite : null)));
  }, [sessionUserId, metaInvite, pathname]);

  useEffect(() => {
    excludeAppHostFromIndexing();
  }, []);

  // trackPageview no-ops off the marketing host (app.cantia.ch, native,
  // localhost/preview builds) — see lib/siteAnalytics.ts.
  useEffect(() => {
    trackPageview(pathname);
  }, [pathname]);

  useEffect(() => {
    if (Platform.OS === 'web') installConversionTracking();
  }, []);

  // Ask for push permission once signed in — the standard place to prompt
  // is right after auth resolves, not at cold start before there's even a
  // user to attach the token to.
  useEffect(() => {
    if (session?.user) {
      registerForPushNotificationsAsync(session.user.id);
    }
  }, [session?.user]);

  // Tapping a push notification (app backgrounded/closed) navigates straight
  // to whatever it was about.
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const link = response.notification.request.content.data?.link as string | undefined;
      if (link) router.push(link as any);
    });
    return () => sub.remove();
  }, [router]);

  // The landing page and auth screens render immediately regardless of
  // `loading` — only the redirect decision waits for auth to resolve, so a
  // slow/hanging auth check never blocks the public pages from showing.
  useEffect(() => {
    if (loading || pendingInvite === undefined) return;
    const segmentList = segments as string[];
    const inAuthGroup = segmentList[0] === '(auth)';
    const inAppGroup = segmentList[0] === '(app)';
    const inAdminGroup = segmentList[0] === '(admin)';
    const isLanding = segmentList.length === 0;
    const subroute = segmentList[1];

    // An account protected by an authenticator app: nothing else opens until
    // this session has given the 6-digit code (also after Google/Microsoft).
    if (session && mfaPending) {
      if (subroute !== 'mfa') router.replace('/(auth)/mfa');
      return;
    }

    // The Super Admin panel has its own access gate (app/(admin)/_layout.tsx,
    // checking isPlatformAdmin — a platform role, unrelated to whether the
    // signed-in user has an organization or has picked a plan). Letting it
    // through here means a platform admin without a Cantia organization of
    // their own isn't forced into onboarding/choose-plan just to reach it.
    if (inAdminGroup) return;

    // A password-recovery link creates a real (temporary) session — without
    // this check, the branches below would happily route that session
    // straight into the app before the person has actually set a new
    // password. Takes priority over everything except the admin group.
    if (isPasswordRecovery) {
      if (subroute !== 'update-password') router.replace('/(auth)/update-password');
      return;
    }

    // A platform admin's session is for running Cantia, not a Cantia
    // customer's workspace — every login lands straight on the admin panel,
    // skipping onboarding/choose-plan/dashboard entirely, regardless of
    // whether the account also happens to own a real organization.
    if (session && isPlatformAdmin) {
      router.replace('/(admin)');
      return;
    }

    // plan_id is only ever set by stripe-webhook once a real Stripe Checkout
    // completes (see supabase/functions/stripe-webhook) — gating on it
    // directly, rather than the plan_selected flag, means there's no way to
    // reach the app without a confirmed subscription: plan_selected used to
    // be set client-side the moment a plan was picked, before Stripe was
    // ever actually contacted.
    if (session && organization && !organization.plan_id) {
      if (subroute !== 'choose-plan') router.replace('/(auth)/choose-plan');
    } else if (session && organization && !organization.onboarding_completed && role === 'owner') {
      // Owner only: after « Réinitialiser les données » the other members
      // keep using the (now empty) app instead of facing a setup step they
      // are not allowed to save.
      // Runs once, right after Stripe confirms payment: a short step-by-step
      // wizard collects the company profile (logo, address, contact info)
      // and which modules to switch on, instead of dumping everyone straight
      // into an empty dashboard. Existing orgs are backfilled to true (see
      // the onboarding_completed migration) so this never re-triggers for
      // already-active customers.
      if (subroute !== 'onboarding' || segmentList[2] !== 'setup') router.replace('/(auth)/onboarding/setup');
    } else if (session && organization) {
      if (inAuthGroup || isLanding) router.replace('/(app)');
    } else if (session && !organization) {
      // A pending invite (from visiting a /join/<token> link) takes priority
      // over the "create your own company" onboarding flow.
      if (pendingInvite) {
        if (subroute !== 'join') router.replace(`/(auth)/join/${pendingInvite}`);
      } else if (subroute !== 'onboarding') {
        router.replace('/(auth)/onboarding');
      }
    } else if (
      !session &&
      inAuthGroup &&
      !['login', 'signup', 'forgot-password', 'update-password', 'verify-email', 'join'].includes(subroute)
    ) {
      // Signing out from a screen that assumes a signed-in user (the
      // onboarding hub, choose-plan, the create/join org wizard) previously
      // left the person stranded right where they were — nothing here was
      // driving a redirect once session went null, since inAppGroup was
      // false and isLanding was false too. The entry points a signed-out
      // visitor can legitimately land on directly (login, signup, the
      // password flows, verify-email right after signing up, and join/
      // which handles its own no-session state) are excluded.
      router.replace('/(auth)/login');
    } else if (inAppGroup) {
      router.replace('/(auth)/login');
    } else if (isLanding && isAppHost()) {
      // app.cantia.ch never shows the marketing landing page — an anonymous
      // visitor there lands straight on the login screen instead.
      router.replace('/(auth)/login');
    }
  }, [session, organization, role, loading, isPlatformAdmin, isPasswordRecovery, mfaPending, pendingInvite, segments, router]);

  // Session replay on cantia.ch, only once the visitor accepted cookies.
  const replayPath = usePathname();
  useEffect(() => {
    if (getCookieConsent() === 'accepted') void startSessionReplay();
  }, []);
  useEffect(() => {
    onRouteChange(replayPath);
  }, [replayPath]);

  return (
    <>
      <ErrorBoundary>
        <Stack screenOptions={{ headerShown: false }} />
      </ErrorBoundary>
      <SaveConfirmationOverlay />
      <CookieBanner />
      <DemoBanner />
    </>
  );
}

// The marketing URL is the source of truth for its language (/de/…, /it/…,
// French otherwise). Applied synchronously during render — not in an effect —
// so the build-time static HTML of every page (web.output "static") comes out
// in the right language, and the browser's first render matches it when it
// hydrates. Each /de and /it route file also calls forceLocale() at module
// scope, but every route module is loaded in the same process at build time,
// so those calls alone would leave whichever ran last in charge. The app host
// (app.cantia.ch) keeps the signed-in member's own language instead.
// The signed-in app also opens on cantia.ch (cantia.ch/login works): its
// screens keep the member's own language. Forcing French there fought the
// member's Italian or German at every render, and the app kept switching.
function MarketingLocaleFromPath() {
  const pathname = usePathname();
  const segments = useSegments() as string[];
  const appScreen = ['(app)', '(auth)', '(admin)'].includes(segments[0] ?? '');
  if (Platform.OS === 'web' && !isAppHost() && !appScreen) {
    const prefixed = (['de', 'it'] as const).find((loc) => pathname === `/${loc}` || pathname.startsWith(`/${loc}/`));
    forceLocale(prefixed ?? 'fr');
  }
  return null;
}

// Pre-rendered pages keep #root hidden until React has rendered in the
// browser (scripts/inject-seo-meta.mjs) — this reveals it.
// It waits for the brand fonts (at most 0.8 s) so the page appears once,
// already in DM Sans, instead of switching from the fallback in view.
function MarkHydrated() {
  useMarkHydrated();
  return null;
}

// The icon font of the site (Feather) is declared in the root layout, so the
// static build already renders every arrow and check mark, with its
// @font-face in the page head. Otherwise icons draw nothing until JavaScript
// has loaded the font, then appear and widen buttons and links (the page
// moved). The result is not awaited: nothing waits for the font.
// Last safety net, above everything (an error in the root layout's own
// effects used to leave the Android app on a plain grey screen): a short
// message with the error, so a crash at startup can be reported.
class StartupBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    console.error('Startup error', error);
  }
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <View style={{ flex: 1, backgroundColor: '#f6f4ef', justifyContent: 'center', padding: 28 }}>
        <Text style={{ fontSize: 22, fontWeight: '600', color: '#1f1a17', marginBottom: 10 }}>Cantia n’a pas pu démarrer.</Text>
        <Text style={{ fontSize: 15, color: '#5c534c', marginBottom: 20 }}>Réessayez. Si cela se reproduit, envoyez une capture de cet écran à info@cantia.ch.</Text>
        <Text selectable style={{ fontSize: 12, color: '#5c534c', marginBottom: 24 }}>{String(error?.message ?? error)}</Text>
        <Pressable onPress={() => this.setState({ error: null })} style={{ backgroundColor: '#a65d36', borderRadius: 10, paddingVertical: 14, alignItems: 'center' }}>
          <Text style={{ color: '#fff', fontSize: 16, fontWeight: '600' }}>Réessayer</Text>
        </Pressable>
      </View>
    );
  }
}

// « Utiliser ce modèle dans Cantia » (cantia.ch/modeles-devis): the model in
// ?template= is kept for after signup. Read at module load, before any
// redirect of the first render rewrites the address.
captureQuoteTemplateFromUrl();

export default function RootLayout() {
  useFonts(Feather.font);
  return (
    <StartupBoundary>
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <StatusBar style="dark" />
          <MarketingLocaleFromPath />
          <MarkHydrated />
          <RootNavigation />
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
    </StartupBoundary>
  );
}
