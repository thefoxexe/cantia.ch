import { StepUpHost } from '../../components/security/StepUp';
import { ModuleLockScreen, isLockedNow, useModuleLocks } from '../../components/security/ModuleLock';
import { lockedModuleOfPath, type PermModule } from '../../lib/permissions/modules';
import { useEffect, useState } from 'react';
import { releaseHydrationViewport } from '../../lib/hydrationViewport';
import { Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Slot, usePathname, useRouter, useSegments } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../../lib/auth-context';
import { fillsSoumissions } from '../../lib/trades';
import { routeArea, trackOrgScreen } from '../../lib/api/usage';
import { isModuleEnabled } from '../../lib/modules';
import { canOpenRoute } from '../../lib/routeAccess';
import { displayType, monoType } from '../../lib/marketingTheme';
import { colors, fontSize, radius, spacing, breakpoints } from '../../lib/theme';
import { AccountMenu } from '../../components/AccountMenu';
import { NotificationBell } from '../../components/NotificationBell';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { NavDrawer, type NavLink, type NavSection } from '../../components/NavDrawer';
import { VoiceAssistant } from '../../components/VoiceAssistant';
import { ReviewPrompt } from '../../components/ReviewPrompt';
import { useTranslation } from '../../lib/translations';
import { salesTrackingReady } from '../../lib/api/salesTracking';
import { StatusLink } from '../../components/StatusLink';
import { BrandLogo, BrandMark } from '../../components/brand/Logo';
import { useSiteFontScope } from '../../components/site/Primitives';
import { useApplyQuoteTemplateIntent } from '../../lib/quoteTemplateIntent';

// The bell renders in the top bar of every authenticated screen — a crash
// in it (bad data, a realtime hiccup) must not take the whole app down with
// it. Falling back to nothing rather than a message: the trigger is a small
// icon in a header, not worth a visible error card, but it must not wipe
// out navigation and everything else on the page.
function SafeNotificationBell() {
  return (
    <ErrorBoundary fallback={null}>
      <NotificationBell />
    </ErrorBoundary>
  );
}

// The feed screen (chantiers/[id]/feed, aka "Notes et suivi") has its own
// composer with a dedicated mic button for in-note dictation, sitting flush
// against the bottom of the screen — the global assistant FAB, also
// bottom-right, would sit right on top of it and block taps on the
// composer's own controls (reported: mic button unreachable in Notes).
function isFeedScreen(pathname: string): boolean {
  return /\/chantiers\/[^/]+\/feed$/.test(pathname);
}

// The permission module behind a menu entry.
function moduleOfHref(href: string): PermModule | null {
  const path = href.replace('/(app)', '');
  if (path === '/planning') return 'planning';
  if (path === '/soumissions' || path === '/metres') return 'metre';
  if (path === '/rh/salaires') return 'payroll';
  return lockedModuleOfPath(path);
}

function hideModules(sections: NavSection[], hidden: PermModule[]): NavSection[] {
  return sections
    .map((s) => ({ ...s, links: s.links.filter((l) => {
      const m = moduleOfHref(l.href);
      return !m || !hidden.includes(m);
    }) }))
    .filter((s) => s.links.length > 0);
}

function buildSections(
  t: (key: string) => string,
  devisVisible: boolean,
  planningEnabled: boolean,
  subcontractorsVisible: boolean,
  payrollEnabled: boolean,
  canManagePayroll: boolean,
  treasuryEnabled: boolean,
  accountingEnabled: boolean,
  emailsVisible: boolean,
  soumissionsVisible: boolean,
  metresVisible: boolean,
): NavSection[] {
  // What people open every day sits on top: home (tasks live there, no
  // separate entry), the mailbox and the planning.
  const daily = [
    { href: '/(app)', label: t('nav.home'), icon: 'home' as const },
    // Finance members only (the mail is about quotes and invoices). Follow-up
    // automations and templates live in its settings.
    ...(emailsVisible ? [{ href: '/(app)/emails', label: t('nav.emails'), icon: 'mail' as const }] : []),
    ...(planningEnabled ? [{ href: '/(app)/planning', label: t('nav.planning'), icon: 'calendar' as const }] : []),
  ];
  const teamLinks = [
    // Open to every member (they log their own hours here).
    ...(payrollEnabled ? [{ href: '/(app)/rh', label: t('nav.hoursExpenses'), icon: 'clock' as const }] : []),
    // A separate entry, payroll managers only: a plain member never even
    // sees that a payroll section exists.
    ...(payrollEnabled && canManagePayroll ? [{ href: '/(app)/rh/salaires', label: t('nav.salaries'), icon: 'user-check' as const }] : []),
  ];
  const financeLinks = [
    ...(treasuryEnabled ? [{ href: '/(app)/tresorerie', label: t('nav.treasury'), icon: 'archive' as const }] : []),
    // Same gate as Trésorerie: every expense, chantier-linked or general.
    ...(treasuryEnabled ? [{ href: '/(app)/depenses', label: t('nav.depenses'), icon: 'shopping-bag' as const }] : []),
    ...(accountingEnabled ? [{ href: '/(app)/compta', label: t('nav.accounting'), icon: 'book' as const }] : []),
    // The VAT return is reached from Comptabilité (its TVA tab), not the menu.
  ];
  return [
    { links: daily },
    {
      title: t('nav.sectionChantiers'),
      links: [
        { href: '/(app)/chantiers', label: t('nav.chantiers'), icon: 'layers' as const },
        // Every soumission across chantiers (building companies, beta).
        ...(soumissionsVisible ? [{ href: '/(app)/soumissions', label: t('nav.soumissions'), icon: 'clipboard' as const }] : []),
        // Post-calcul: the soumission sold vs what the chantier really cost
        // (module Métrés, Paramètres › Modules).
        ...(metresVisible ? [{ href: '/(app)/metres', label: t('nav.metres'), icon: 'sliders' as const }] : []),
        // Contacts (clients + sous-traitants) normally sits under Facturation;
        // without devis access it lands here, sous-traitants only.
        ...(!devisVisible && subcontractorsVisible ? [{ href: '/(app)/clients', label: t('nav.clients'), icon: 'users' as const }] : []),
      ],
    },
    ...(devisVisible
      ? [
          {
            title: t('nav.sectionFacturation'),
            // Quote templates are picked right where a devis / facture is
            // created ("Utiliser un modèle"), not from the menu.
            links: [
              { href: '/(app)/clients', label: t('nav.clients'), icon: 'users' as const },
              { href: '/(app)/devis', label: t('nav.devis'), icon: 'file-text' as const },
              { href: '/(app)/devis/factures', label: t('nav.factures'), icon: 'dollar-sign' as const },
              { href: '/(app)/devis/inventaire', label: t('nav.catalogue'), icon: 'box' as const },
            ],
          },
        ]
      : []),
    ...(teamLinks.length > 0 ? [{ title: t('nav.sectionEquipe'), links: teamLinks }] : []),
    ...(financeLinks.length > 0 ? [{ title: t('nav.sectionFinances'), links: financeLinks }] : []),
    { links: [{ href: '/(app)/compte', label: t('nav.settings'), icon: 'settings' }] },
  ];
}

// The most specific matching link wins (e.g. '/devis/factures' over '/devis'),
// so sub-sections highlight correctly instead of always lighting up the parent.
function activeHrefFor(pathname: string, sections: NavSection[]): string | null {
  let best: string | null = null;
  for (const section of sections) {
    for (const link of section.links) {
      const compare = link.href.replace('/(app)', '') || '/';
      const matches = compare === '/' ? pathname === '/' : pathname === compare || pathname.startsWith(`${compare}/`);
      if (matches && (!best || link.href.length > best.length)) best = link.href;
    }
  }
  return best;
}

// Two shells sharing the same underlying file-based routes: a hamburger-driven
// drawer on phones (grouped sections, same structure as the desktop sidebar —
// just presented as an overlay since there's no room for a persistent one) and
// a persistent left sidebar from tablet width up. Switching the wrapper
// component doesn't affect routing itself: expo-router resolves the active
// child route the same way whether it's rendered by <Slot/> in either shell.
export default function AppLayout() {
  useEffect(releaseHydrationViewport, []);
  // Same typeface as the public site everywhere in the app: any text that
  // names no font of its own is set in DM Sans (see SITE_SCOPE_CSS).
  useSiteFontScope();
  const { width } = useWindowDimensions();
  const pathname = usePathname();
  const { t } = useTranslation();
  const { organization, canViewFinances, canManageDevis, canManagePayroll, permissions, levels, user } = useAuth();
  // Super Admin › Entreprises: which screens this company uses.
  const segments = useSegments();
  const area = routeArea(segments as string[]);
  useEffect(() => {
    if (organization?.id) trackOrgScreen(organization.id, area);
  }, [organization?.id, area]);
  // A quote model picked on cantia.ch/modeles-devis opens as a new quote.
  useApplyQuoteTemplateIntent(organization?.id, !!organization?.onboarding_completed, canManageDevis);
  const devisEnabled = isModuleEnabled(organization?.enabled_modules, 'devis');
  const planningEnabled = isModuleEnabled(organization?.enabled_modules, 'planning') && permissions.planning;
  // Unlike Planning, RH & Salaires has no view permission gate: every member
  // needs the module to log their own hours, regardless of canManagePayroll
  // (that only controls what they see once inside it).
  const payrollEnabled = isModuleEnabled(organization?.enabled_modules, 'payroll');
  const treasuryEnabled = isModuleEnabled(organization?.enabled_modules, 'treasury') && canViewFinances;
  // Independent toggle from Trésorerie (see compte/modules.tsx) — the
  // auto-generated ledger pulls from devis, dépenses and salaires too, so
  // it isn't naturally "owned" by any single existing module. Still gated
  // on canViewFinances like Trésorerie: it's the same class of sensitive
  // data.
  const accountingEnabled = isModuleEnabled(organization?.enabled_modules, 'accounting') && (canViewFinances || levels.accounting !== 'none');
  // A standard member without the "voir devis & factures" permission (see
  // équipe screen) doesn't get the FACTURATION section at all — Trames and
  // Inventaire live under the same /devis route subtree and only make sense
  // alongside Devis/Factures, so they're hidden together rather than left
  // as orphaned entries. Clients stays a separate top-level route and isn't
  // affected.
  const devisVisible = devisEnabled && canManageDevis;
  const [salesReady, setSalesReady] = useState(false);
  useEffect(() => {
    salesTrackingReady().then(setSalesReady);
  }, []);
  const built = buildSections(t, devisVisible, planningEnabled, permissions.subcontractors, payrollEnabled, canManagePayroll, treasuryEnabled, accountingEnabled, devisVisible && canViewFinances && salesReady, fillsSoumissions(organization) && permissions.metre, fillsSoumissions(organization) && permissions.metre && isModuleEnabled(organization?.enabled_modules, 'metres'));
  // What the person unticked at their welcome step stays out of their menu.
  const hiddenNav = (user?.user_metadata as { hidden_nav?: unknown } | undefined)?.hidden_nav;
  const sections = Array.isArray(hiddenNav) && hiddenNav.length ? hideModules(built, hiddenNav as PermModule[]) : built;
  // The signed-in app is private: its build-time HTML serves no one, and
  // hydrating it against the visitor's real session, screen and date only
  // produced mismatches (React error #418). Render it in the browser only.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;

  if (width >= breakpoints.tablet) {
    return <DesktopShell sections={sections} />;
  }
  return <MobileShell sections={sections} />;
}

// The current screen, unless the member's role does not open it
// (lib/routeAccess.ts), however it was reached. A layout must keep rendering
// its <Slot/>, or expo-router drops the route and falls back to the home
// screen on its own: so the member is sent home on purpose, with a notice.
// When the last refusal happened: the notice survives the remounts the
// redirect causes and disappears after a few seconds.
let deniedAt = 0;

function GuardedSlot() {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useTranslation();
  const { organization, canViewFinances, canManageDevis, canCreateProjects, permissions, loading, levels } = useAuth();
  const [notice, setNotice] = useState(() => Date.now() - deniedAt < 8000);
  // A module the company locked: the code first (only for people the module
  // is open to; for the others the route guard above already sends them home).
  const locks = useModuleLocks(organization?.id);
  const lockModule = lockedModuleOfPath(pathname);
  const lockedNow = !!lockModule && levels[lockModule] !== 'none' && isLockedNow(locks, lockModule);
  const [unlockKey, setUnlockKey] = useState(0);
  const denied = !loading && !!organization && !canOpenRoute(pathname, { canViewFinances, canManageDevis, canCreateProjects, permissions });
  useEffect(() => {
    if (!denied) return;
    deniedAt = Date.now();
    setNotice(true);
    router.replace('/(app)');
  }, [denied, router]);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(false), Math.max(1000, 8000 - (Date.now() - deniedAt)));
    return () => clearTimeout(id);
  }, [notice]);
  if (denied) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  return (
    <View style={{ flex: 1 }}>
      {notice ? (
        <Pressable onPress={() => { deniedAt = 0; setNotice(false); }} style={styles.deniedNotice} accessibilityRole="alert">
          <Feather name="lock" size={16} color={colors.text} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.deniedNoticeTitle}>{t('devisLayout.deniedTitle')}</Text>
            <Text style={styles.deniedNoticeText}>{t('devisLayout.deniedRouteText')}</Text>
          </View>
          <Feather name="x" size={16} color={colors.textMuted} />
        </Pressable>
      ) : null}
      <View key={unlockKey} style={{ flex: 1 }}>
        <Slot />
      </View>
      {lockedNow && lockModule ? (
        <ModuleLockScreen
          module={lockModule}
          onUnlocked={async () => {
            await locks.refresh();
            setUnlockKey((k) => k + 1);
          }}
        />
      ) : null}
    </View>
  );
}

// A top bar sitting above the content consumes the top safe-area inset
// itself, so screens rendered inside must not also reserve it (the shared
// <Screen> wrapper used by every screen file adds `insets.top` on its own,
// assuming it's flush against the physical top edge). Rather than touch
// every screen file, the content is wrapped in a SafeAreaInsetsContext
// override reporting top:0 — <Screen>'s own spacer then collapses to just
// its small fixed margin, and nothing double-pads.
function MobileShell({ sections }: { sections: NavSection[] }) {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const activeHref = activeHrefFor(pathname, sections);

  return (
    <View style={styles.mobileRoot}>
      <View style={[styles.mobileTopBar, { paddingTop: insets.top + spacing.sm }]}>
        <Pressable onPress={() => setDrawerOpen(true)} hitSlop={8} style={styles.hamburger}>
          <Feather name="menu" size={22} color={colors.text} />
        </Pressable>
        <BrandMark size={30} />
        <View style={{ flex: 1 }} />
        <SafeNotificationBell />
        <AccountMenu />
      </View>
      <SafeAreaInsetsContext.Provider value={{ ...insets, top: 0 }}>
        <GuardedSlot />
      </SafeAreaInsetsContext.Provider>
      <NavDrawer visible={drawerOpen} onClose={() => setDrawerOpen(false)} sections={sections} activeHref={activeHref} />
      {!isFeedScreen(pathname) ? <VoiceAssistant /> : null}
      <ReviewPrompt />
      <StepUpHost />
    </View>
  );
}

const SIDEBAR_COLLAPSED_KEY = 'cantia:sidebarCollapsed';

function DesktopShell({ sections }: { sections: NavSection[] }) {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useTranslation();
  const activeHref = activeHrefFor(pathname, sections);
  // Persisted so the choice sticks across reloads — mainly useful on iPad,
  // where the fixed 232px sidebar eats a noticeable chunk of a narrower
  // screen. Starts expanded (matches prior behavior) until storage resolves.
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(SIDEBAR_COLLAPSED_KEY).then((v) => {
      if (v === '1') setCollapsed(true);
    });
  }, []);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      AsyncStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? '1' : '0');
      return next;
    });
  }

  function renderLink(link: NavLink) {
    const active = link.href === activeHref;
    return (
      <Pressable
        key={link.href}
        style={StyleSheet.flatten([
          styles.sidebarItem,
          collapsed && styles.sidebarItemCollapsed,
          active && styles.sidebarItemActive,
        ])}
        // Plain Pressable + router.push instead of <Link asChild> — the
        // asChild/Slot combo can't take an array style on its child
        // without crashing (see git history), so this sidesteps it.
        onPress={() => router.push(link.href as any)}
      >
        <Feather name={link.icon} size={18} color={active ? colors.primary : colors.textMuted} />
        {collapsed ? null : (
          <Text style={StyleSheet.flatten([styles.sidebarItemText, active && styles.sidebarItemTextActive])}>
            {link.label}
          </Text>
        )}
      </Pressable>
    );
  }

  // The last section is always the standalone "Paramètres" entry (see
  // buildSections) — kept out of the scrollable area below and pinned to
  // the sidebar's bottom together with Support, so both stay reachable
  // without scrolling no matter how many modules a plan enables (this is
  // also what was missing entirely before: on a shorter viewport — an iPad
  // in particular — the nav list simply overflowed past the bottom of the
  // sidebar with no way to scroll down to the rest of it).
  const scrollableSections = sections.slice(0, -1);
  const pinnedSection = sections[sections.length - 1];

  return (
    <View style={styles.desktopRoot}>
      <View
        style={[
          styles.sidebar,
          collapsed && styles.sidebarCollapsed,
          { paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom },
        ]}
      >
        <View style={[styles.sidebarBrand, collapsed && styles.sidebarBrandCollapsed]}>
          {collapsed ? <BrandMark size={28} /> : null}
          {collapsed ? null : (
            <>
              <BrandLogo height={28} />
              <View style={{ flex: 1 }} />
              <Pressable onPress={toggleCollapsed} hitSlop={8} style={styles.sidebarToggle}>
                <Feather name="chevrons-left" size={16} color={colors.textMuted} />
              </Pressable>
            </>
          )}
        </View>
        {collapsed ? (
          <Pressable onPress={toggleCollapsed} hitSlop={8} style={styles.sidebarToggleCollapsed}>
            <Feather name="chevrons-right" size={16} color={colors.textMuted} />
          </Pressable>
        ) : null}
        <View style={styles.sidebarNav}>
          <ScrollView style={styles.sidebarScroll} contentContainerStyle={styles.sidebarScrollContent} showsVerticalScrollIndicator={false}>
            {scrollableSections.map((section, i) => (
              <View key={section.title ?? `s${i}`} style={styles.sidebarSection}>
                {section.title && !collapsed ? <Text style={styles.sidebarSectionTitle}>{section.title}</Text> : null}
                {section.links.map((link) => renderLink(link))}
              </View>
            ))}
          </ScrollView>
          <View style={styles.sidebarFooter}>
            {pinnedSection.links.map((link) => renderLink(link))}
            <Pressable
              style={StyleSheet.flatten([styles.sidebarItem, collapsed && styles.sidebarItemCollapsed])}
              onPress={() => router.push('/(app)/support' as any)}
            >
              <Feather name="life-buoy" size={18} color={colors.textMuted} />
              {collapsed ? null : <Text style={styles.sidebarItemText}>{t('accountMenu.contactSupport')}</Text>}
            </Pressable>
            {collapsed ? null : <StatusLink label={t('accountMenu.serviceStatus')} textStyle={styles.statusText} style={styles.statusLink} />}
          </View>
        </View>
      </View>
      <View style={styles.desktopContent}>
        <View style={[styles.desktopTopBar, { paddingTop: insets.top + spacing.sm }]}>
          <SafeNotificationBell />
          <AccountMenu />
        </View>
        <SafeAreaInsetsContext.Provider value={{ ...insets, top: 0 }}>
          <GuardedSlot />
        </SafeAreaInsetsContext.Provider>
      </View>
      {!isFeedScreen(pathname) ? <VoiceAssistant /> : null}
      <ReviewPrompt />
      <StepUpHost />
    </View>
  );
}

const styles = StyleSheet.create({
  mobileRoot: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  mobileTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    backgroundColor: colors.bg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  hamburger: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.xs,
  },
  mobileLogo: {
    width: 24,
    height: 24,
  },
  mobileBrand: {
    ...displayType,
    fontSize: 20,
    fontWeight: '800',
    color: colors.text,
    flexShrink: 1,
  },
  desktopRoot: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: colors.bg,
  },
  sidebar: {
    width: 232,
    borderRightWidth: 1,
    borderRightColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    flexDirection: 'column',
  },
  sidebarCollapsed: {
    width: 68,
    paddingHorizontal: spacing.sm,
  },
  sidebarBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    marginBottom: spacing.xl,
  },
  sidebarBrandCollapsed: {
    justifyContent: 'center',
    paddingHorizontal: 0,
  },
  sidebarToggle: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
  },
  sidebarToggleCollapsed: {
    alignSelf: 'center',
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.xl,
  },
  sidebarLogo: {
    width: 28,
    height: 28,
  },
  sidebarBrandText: {
    ...displayType,
    fontSize: 24,
    fontWeight: '800',
    color: colors.text,
  },
  sidebarNav: {
    flex: 1,
  },
  sidebarScroll: {
    flex: 1,
  },
  sidebarScrollContent: {
    gap: spacing.lg,
    paddingBottom: spacing.md,
  },
  statusLink: { paddingHorizontal: spacing.md, paddingVertical: 6 },
  statusText: { fontSize: 12, color: colors.textMuted },
  sidebarFooter: {
    gap: spacing.xs,
    paddingTop: spacing.sm,
    marginTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  sidebarSection: {
    gap: spacing.xs,
  },
  sidebarSectionTitle: {
    ...monoType,
    fontSize: 10.5,
    color: colors.textMuted,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    paddingHorizontal: spacing.sm,
    marginBottom: spacing.xs,
  },
  sidebarItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
  },
  sidebarItemCollapsed: {
    justifyContent: 'center',
    paddingHorizontal: 0,
  },
  // Active item: a terracotta rule on the left edge and ink text, like the
  // marketing site's selected tabs — no filled bubble.
  sidebarItemActive: {
    backgroundColor: colors.primarySoft,
    borderLeftWidth: 2,
    borderLeftColor: colors.primary,
    borderTopLeftRadius: 0,
    borderBottomLeftRadius: 0,
  },
  sidebarItemText: {
    fontSize: fontSize.md,
    fontWeight: '600',
    color: colors.textMuted,
  },
  sidebarItemTextActive: {
    color: colors.text,
    fontWeight: '700',
  },
  desktopContent: {
    flex: 1,
  },
  desktopTopBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.sm,
    backgroundColor: colors.bg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  deniedNotice: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, marginHorizontal: spacing.lg, marginTop: spacing.md, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  deniedNoticeTitle: { fontSize: fontSize.sm, fontWeight: '700', color: colors.text },
  deniedNoticeText: { fontSize: fontSize.sm, color: colors.textMuted, marginTop: 2 },
});
