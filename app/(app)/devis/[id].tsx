import { useCallback, useRef, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useAuth } from '../../../lib/auth-context';
import { supabase } from '../../../lib/supabase';
import { getSignedUrl } from '../../../lib/api/storage';
import { generateDevisPdf } from '../../../lib/api/pdf';
import { downloadFile } from '../../../lib/downloadFile';
import { sendDevisEmail } from '../../../lib/api/devis';
import { backfillDocumentClientContact } from '../../../lib/api/clients';
import { translateEmailMessage } from '../../../lib/api/ai';
import { convertDevisToFacture, listFacturesForDevis } from '../../../lib/api/factures';
import { useIbanGate } from '../../../components/IbanRequiredModal';
import { publicDevisUrl } from '../../../lib/api/publicPortal';
import { createTrameFromDevis } from '../../../lib/api/trames';
import { getDevisBexioMapping, getIntegration, pushClientToBexio, pushDevisToBexio, type BexioSyncDirection } from '../../../lib/api/integrations';
import { confirm } from '../../../lib/confirm';
import { Button, Card, Container, Field, LangToggle, LoadingScreen, AppScreen, StatusBadge, Switch } from '../../../components/ui';
import { RowActionMenu } from '../../../components/RowActionMenu';
import { StatusDropdown } from '../../../components/StatusDropdown';
import { DocumentPreview, type PreviewLine } from '../../../components/DocumentPreview';
import { ProjectPicker } from '../../../components/ProjectPicker';
import { breakpoints, colors, fontSize, radius, spacing } from '../../../lib/theme';
import { defaultDevisEmailMessage } from '../../../lib/emailDefaults';
import { getAppLocale, useTranslation } from '../../../lib/translations';
import type { Devis, DevisItem, DevisStatus, Facture, Plan, Project } from '../../../lib/types';
import { DevisTrackingPanel } from '../../../components/DevisTrackingPanel';
import { SignaturePromptModal } from '../../../components/SignaturePromptModal';
import { formatChf as fmtChf } from '../../../lib/tenders/numbers';

type RelatedFacture = Pick<Facture, 'id' | 'number' | 'status' | 'is_deposit'>;

const STATUS_FLOW: DevisStatus[] = ['draft', 'ready', 'sent', 'accepted', 'refused'];

export default function DevisDetailScreen() {
  const { t } = useTranslation();
  const STATUS_LABELS: Record<DevisStatus, string> = {
    draft: t('common.status.draft'),
    ready: t('common.status.ready'),
    sent: t('common.status.sent'),
    accepted: t('common.status.accepted'),
    refused: t('common.status.refused'),
  };
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { organization, role, user } = useAuth();
  const { ensureIban, ibanModal } = useIbanGate();
  const isAdmin = role === 'owner' || role === 'admin';
  const [devis, setDevis] = useState<Devis | null>(null);
  const [items, setItems] = useState<DevisItem[]>([]);
  const [linkedProject, setLinkedProject] = useState<Project | null>(null);
  const [generating, setGenerating] = useState(false);
  const [converting, setConverting] = useState(false);
  const [relatedFactures, setRelatedFactures] = useState<RelatedFacture[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [trameModalVisible, setTrameModalVisible] = useState(false);
  const [trameName, setTrameName] = useState('');
  const [savingTrame, setSavingTrame] = useState(false);
  const [trameError, setTrameError] = useState<string | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [emailModalVisible, setEmailModalVisible] = useState(false);
  const [emailMessage, setEmailMessage] = useState('');
  // « Inclure le lien de consultation en ligne »: on by default for a devis
  // (read, accept and sign online), off for a facture (paid in one go).
  const [includeLink, setIncludeLink] = useState(true);
  const [translatingMessage, setTranslatingMessage] = useState(false);
  const [translateError, setTranslateError] = useState<string | null>(null);
  // Which language the message box currently reads as being in — drives the
  // FR/DE toggle's slide position. Seeded from this devis's resolved locale
  // when the modal opens (a reasonable starting guess, not a hard rule: the
  // org's own saved message could be in either language regardless of any
  // locale setting), then updated to whichever side the member actually
  // translates into. Deliberately independent of the member's own current
  // UI language — translating is a free choice in either direction, not
  // something the platform's own current locale should constrain.
  const [messageLocale, setMessageLocale] = useState<'fr' | 'de' | 'it'>('fr');
  const [bexioConnected, setBexioConnected] = useState(false);
  const [bexioExternalId, setBexioExternalId] = useState<string | null>(null);
  const [bexioLastSyncedAt, setBexioLastSyncedAt] = useState<string | null>(null);
  const [bexioDirection, setBexioDirection] = useState<BexioSyncDirection | null>(null);
  const [pushingBexio, setPushingBexio] = useState(false);
  const [previewVisible, setPreviewVisible] = useState(false);
  const [validatingDraft, setValidatingDraft] = useState(false);
  // On a wide screen the preview reads better docked to the right, like the
  // live side-by-side preview on devis/new.tsx and factures/new.tsx — a
  // bottom sheet stretched across a desktop-wide window (the previous
  // behaviour here) just produced a giant, oddly-proportioned overlay.
  const { width } = useWindowDimensions();
  const isDesktop = width >= breakpoints.desktop;

  const load = useCallback(async () => {
    const [{ data: d }, { data: i }, f] = await Promise.all([
      supabase.from('devis').select('*').eq('id', id).single(),
      supabase.from('devis_items').select('*').eq('devis_id', id).order('sort_order', { ascending: true }),
      listFacturesForDevis(id),
    ]);
    if (d?.client_id && (!d.client_email || !d.client_address)) {
      const backfilled = await backfillDocumentClientContact('devis', d.id, d.client_id, {
        email: d.client_email,
        address: d.client_address,
      });
      if (backfilled) {
        if (backfilled.email) d.client_email = backfilled.email;
        if (backfilled.address) d.client_address = backfilled.address;
      }
    }
    setDevis(d ?? null);
    setItems(i ?? []);
    setRelatedFactures(f);
    if (organization) {
      const { data: planRow } = await supabase.from('plans').select('*').eq('id', organization.plan_id).single();
      setPlan(planRow ?? null);
      if (planRow?.has_bexio_integration && d) {
        const [{ data: integration }, mapping] = await Promise.all([
          getIntegration(organization.id, 'bexio'),
          getDevisBexioMapping(organization.id, id),
        ]);
        setBexioConnected(integration?.status === 'connected');
        setBexioExternalId(mapping.externalId);
        setBexioLastSyncedAt(mapping.lastSyncedAt);
        setBexioDirection(mapping.direction);
      } else {
        setBexioConnected(false);
        setBexioExternalId(null);
        setBexioLastSyncedAt(null);
        setBexioDirection(null);
      }
    }
    if (d?.project_id) {
      const { data: p } = await supabase.from('projects').select('*').eq('id', d.project_id).single();
      setLinkedProject(p ?? null);
    } else {
      setLinkedProject(null);
    }
  }, [id, organization]);

  async function handleProjectChange(project: Project | null) {
    setLinkedProject(project);
    await supabase.from('devis').update({ project_id: project?.id ?? null }).eq('id', id);
  }

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Accepting a devis creates its final invoice on the spot — no separate
  // "transformer en facture" step — and jumps straight to it, since that's
  // the next thing the user needs after acceptance. Skipped if a non-deposit
  // facture already exists for this devis (re-accepting shouldn't duplicate it).
  async function changeStatus(status: DevisStatus) {
    const wasDraft = devis?.status === 'draft';
    await supabase.from('devis').update({ status }).eq('id', id);
    // Finalizing (leaving draft) generates the PDF right away so it's ready
    // the moment the org wants to copy the client link or send it by e-mail
    // — both of those also regenerate on their own, this is just convenience.
    if (wasDraft && status !== 'draft') {
      generateDevisPdf(id);
    }
    if (status === 'accepted' && !relatedFactures.some((f) => !f.is_deposit)) {
      await ensureIban();
      setConverting(true);
      setError(null);
      const { id: newId, error: rpcError } = await convertDevisToFacture(id);
      setConverting(false);
      if (rpcError) {
        setError(rpcError);
        load();
        return;
      }
      if (newId) {
        router.push(`/(app)/devis/factures/${newId}`);
        return;
      }
    }
    load();
  }

  async function handleValidateDraft() {
    setValidatingDraft(true);
    await changeStatus('ready');
    setValidatingDraft(false);
  }

  async function handleGeneratePdf() {
    setGenerating(true);
    setError(null);
    const { error } = await generateDevisPdf(id);
    setGenerating(false);
    if (error) {
      setError(error);
      return;
    }
    load();
  }

  async function openPdf() {
    if (!devis?.pdf_path) return;
    const url = await getSignedUrl(devis.pdf_path);
    if (!url) return;
    const { error: dlError } = await downloadFile(url, `Devis ${devis.number || devis.client_name}.pdf`);
    if (dlError) setError(dlError);
  }

  function handleDuplicate() {
    router.push(`/(app)/devis/new?duplicateFromId=${id}`);
  }

  function handleEdit() {
    router.push(`/(app)/devis/new?editId=${id}`);
  }

  async function handleDelete() {
    const ok = await confirm(t('devisDetail.deleteConfirmTitle'), t('devisDetail.deleteConfirmBody', { number: devis?.number ?? '' }));
    if (!ok) return;
    setError(null);
    const { error: delError } = await supabase.from('devis').delete().eq('id', id);
    if (delError) {
      setError(delError.message);
      return;
    }
    router.replace('/(app)/devis');
  }

  // Per-document override of the org's default document locale (see
  // compte/entreprise.tsx's own fr/de picker) — for the occasional client who
  // needs this one devis in the other language without changing the whole
  // org's default. null clears the override back to "inherit the org's".
  async function handleSetDocLocale(locale: 'fr' | 'de' | 'it' | null) {
    if (!devis) return;
    const { error: updateError } = await supabase.from('devis').update({ locale }).eq('id', devis.id);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setDevis({ ...devis, locale });
  }

  // The public link is only ever checkable client-side by the client's own
  // email matching devis.client_email (see accept_public_devis RPC) — so
  // without an email on file, the link would never verify.
  // Devis PDFs draw the sender's personal signature (organization_members
  // .signature_url) next to the client's. It used to be asked for as soon as
  // « Nouveau devis » opened, before any work; now it is asked once, the
  // first time this person sends a devis without one, and the send goes on
  // right after (saved or « Plus tard »).
  const [signatureAsk, setSignatureAsk] = useState<null | (() => void)>(null);
  const hasSignature = useRef<boolean | null>(null);
  async function withSignature(action: () => void) {
    if (hasSignature.current === null && organization && user) {
      const { data } = await supabase
        .from('organization_members')
        .select('signature_url')
        .eq('organization_id', organization.id)
        .eq('user_id', user.id)
        .maybeSingle();
      hasSignature.current = !!data?.signature_url;
    }
    if (hasSignature.current === false) {
      hasSignature.current = true; // ask only once per visit
      setSignatureAsk(() => action);
      return;
    }
    action();
  }

  async function handleCopyClientLink() {
    if (!devis) return;
    await Clipboard.setStringAsync(publicDevisUrl(devis.public_token));
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2000);
  }

  function handleOpenEmailModal() {
    // The message actually reaching the client should match this devis's own
    // resolved locale (its override, or else the org's default) — not
    // necessarily whatever language the sender is currently browsing the app
    // in — same reasoning as resolveDocLocale server-side. Only a starting
    // guess for the toggle though (see messageLocale above), never a
    // constraint on which direction the member can translate afterwards.
    const docLocale = devis?.locale ?? (organization?.locale === 'de' ? 'de' : organization?.locale === 'it' ? 'it' : 'fr');
    setEmailMessage(organization?.devis_email_message ?? defaultDevisEmailMessage(docLocale));
    setMessageLocale(docLocale);
    setTranslateError(null);
    setIncludeLink(true);
    setEmailModalVisible(true);
  }

  // Translates the current message text into whichever language the member
  // actually taps on the toggle — a free choice either way, not dictated by
  // this devis's resolved locale, the org's default, or the member's own
  // current UI language. (Earlier version always targeted the devis's
  // resolved locale, which broke exactly the case a German-locale member
  // reported: their message was already in French and they wanted it in
  // German, but the button only ever offered French — following whatever
  // the org's default document locale happened to be, regardless of what
  // language the member was actually working in or wanted.)
  async function handleTranslateMessage(target: 'fr' | 'de' | 'it') {
    if (!organization || !emailMessage.trim() || translatingMessage || target === messageLocale) return;
    setTranslatingMessage(true);
    setTranslateError(null);
    const { text, error: translateErr } = await translateEmailMessage(organization.id, emailMessage, target);
    setTranslatingMessage(false);
    if (translateErr || !text) {
      setTranslateError(translateErr ?? t('devisDetail.translateFailed'));
      return;
    }
    setEmailMessage(text);
    setMessageLocale(target);
  }

  async function handleConfirmSendEmail() {
    if (!devis) return;
    setSendingEmail(true);
    setError(null);
    const { sent, error: sendError } = await sendDevisEmail(id, emailMessage, includeLink);
    setSendingEmail(false);
    if (sendError || !sent) {
      setError(sendError ?? t('devisDetail.emailSendFailed'));
      return;
    }
    setEmailModalVisible(false);
    setEmailSent(true);
    setTimeout(() => setEmailSent(false), 2500);
    load();
  }

  async function handlePushToBexio() {
    if (!devis || pushingBexio) return;
    setPushingBexio(true);
    setError(null);
    const { error: pushError } = await pushDevisToBexio(devis.organization_id, devis.id);
    setPushingBexio(false);
    if (pushError) {
      setError(pushError);
      return;
    }
    load();
  }

  // Same shortcut as the facture detail screen: a client created in Cantia
  // (rather than pulled from Bexio) has no Bexio contact yet, which is what
  // triggers this error. Pushes that client to Bexio, then retries the
  // devis push in one tap instead of sending the user to the client's own
  // page or Compte > Intégrations.
  async function handleSyncClientsAndRetryPush() {
    if (!devis || !devis.client_id || pushingBexio) return;
    setPushingBexio(true);
    setError(null);
    const { error: clientPushError } = await pushClientToBexio(devis.organization_id, devis.client_id);
    if (clientPushError) {
      setPushingBexio(false);
      setError(clientPushError);
      return;
    }
    const { error: pushError } = await pushDevisToBexio(devis.organization_id, devis.id);
    setPushingBexio(false);
    if (pushError) {
      setError(pushError);
      return;
    }
    load();
  }

  async function handleSaveTrame() {
    if (!organization) return;
    if (!trameName.trim()) {
      setTrameError(t('devisDetail.trameNameRequired'));
      return;
    }
    setSavingTrame(true);
    setTrameError(null);
    const { id: newId, error: createError } = await createTrameFromDevis(organization.id, trameName.trim(), id);
    setSavingTrame(false);
    if (createError || !newId) {
      setTrameError(createError ?? t('devisDetail.createFailed'));
      return;
    }
    setTrameModalVisible(false);
    router.push(`/(app)/devis/trames/${newId}`);
  }

  if (!devis) {
    return (
      <AppScreen>
        <LoadingScreen />
      </AppScreen>
    );
  }

  const subtotal = items.reduce((sum, it) => sum + Number(it.quantity) * Number(it.unit_price), 0);
  const vat = subtotal * (Number(devis.vat_rate) / 100);
  const total = subtotal + vat;
  const canPushToBexio = !!plan?.has_bexio_integration && bexioConnected && devis.status !== 'draft' && !!devis.client_id;
  // Already reflects the exact saved lines (a discount is one of them, as a
  // negative row, same as at creation time) — discountPercent stays '0' here
  // so DocumentPreview doesn't try to fold in a second discount on top.
  const previewLines: PreviewLine[] = items.map((it) => ({
    description: it.description,
    quantity: String(it.quantity),
    unit: it.unit ?? '',
    unitPrice: String(it.unit_price),
  }));

  return (
    <AppScreen>
      {ibanModal}
      <ScrollView contentContainerStyle={styles.scroll}>
      <Container>
        <Card>
          <View style={styles.headerRow}>
            <Text style={styles.number}>{devis.number}</Text>
            <View style={styles.headerRight}>
              <StatusDropdown status={devis.status} options={STATUS_FLOW} labels={STATUS_LABELS} onChange={changeStatus} />
              <RowActionMenu
                actions={[
                  ...(devis.status === 'draft'
                    ? [{ key: 'edit', icon: 'edit-3' as const, label: t('devisDetail.edit'), onPress: handleEdit }]
                    : []),
                  { key: 'duplicate', icon: 'copy', label: t('devisDetail.duplicate'), onPress: handleDuplicate },
                  // Bexio lives in the menu: it is a sync, not the main step.
                  ...(canPushToBexio
                    ? [{ key: 'bexio', icon: 'refresh-cw' as const, label: bexioExternalId ? t('devisDetail.resyncBexio') : t('devisDetail.sendToBexio'), onPress: handlePushToBexio, disabled: pushingBexio }]
                    : []),
                  {
                    key: 'save-trame',
                    icon: 'layout',
                    label: t('devisDetail.saveAsTrame'),
                    onPress: () => {
                      setTrameName('');
                      setTrameError(null);
                      setTrameModalVisible(true);
                    },
                  },
                  ...(isAdmin
                    ? [{ key: 'delete', icon: 'trash-2' as const, label: t('devisDetail.delete'), danger: true, onPress: handleDelete }]
                    : []),
                ]}
              />
            </View>
          </View>
          <View style={styles.summaryRow}>
            <View style={{ flex: 1, minWidth: 200 }}>
              <Text style={styles.client}>{devis.client_name}</Text>
              {devis.client_address ? <Text style={styles.meta}>{devis.client_address}</Text> : null}
              {devis.client_email ? <Text style={styles.meta}>{devis.client_email}</Text> : null}
            </View>
            <View style={styles.summaryTotal}>
              <Text style={styles.summaryTotalLabel}>{Number(devis.vat_rate) > 0 ? t('devisDetail.totalInclVat') : t('devisDetail.total')}</Text>
              <Text style={styles.summaryTotalValue}>CHF {fmtChf(total)}</Text>
            </View>
          </View>
          {bexioExternalId ? (
            <View style={styles.bexioBadge}>
              <Feather name={bexioDirection === 'pull' ? 'download' : 'upload'} size={12} color={colors.success} />
              <Text style={styles.bexioBadgeText}>
                {devis.bexio_document_nr
                  ? t('devisDetail.bexioDocNr', { number: devis.bexio_document_nr })
                  : bexioDirection === 'pull'
                    ? t('devisDetail.bexioImported')
                    : t('devisDetail.bexioSynced')}
                {bexioLastSyncedAt ? ` · ${new Date(bexioLastSyncedAt).toLocaleDateString(`${getAppLocale()}-CH`)}` : ''}
              </Text>
            </View>
          ) : null}
          <View style={styles.projectPickerRow}>
            <ProjectPicker organizationId={devis.organization_id} selectedProject={linkedProject} onSelect={handleProjectChange} />
          </View>
          {!devis.client_email ? (
            <Text style={styles.copyLinkHint}>{t('devisDetail.emailRequiredForLink')}</Text>
          ) : devis.status === 'draft' ? (
            <View>
              <Button
                title={t('devisDetail.validateDraft')}
                icon="check-circle"
                onPress={handleValidateDraft}
                loading={validatingDraft}
                style={{ marginTop: spacing.md, alignSelf: 'flex-start' }}
              />
              <Text style={styles.copyLinkHint}>{t('devisDetail.readyToSendHint')}</Text>
            </View>
          ) : (
            <View style={styles.clientLinkRow}>
              <Button
                title={emailSent ? t('devisDetail.emailSent') : t('devisDetail.sendByEmail')}
                icon={emailSent ? 'check' : 'mail'}
                disabled={plan?.has_email_sending === false}
                onPress={() => withSignature(handleOpenEmailModal)}
                style={styles.clientLinkButton}
              />
              <Button
                title={linkCopied ? t('devisDetail.linkCopied') : t('devisDetail.copyClientLink')}
                variant="secondary"
                icon={linkCopied ? 'check' : 'link'}
                onPress={() => withSignature(handleCopyClientLink)}
                style={styles.clientLinkButton}
              />
              <Button
                title={t('devisDetail.previewButton')}
                icon="eye"
                variant="secondary"
                onPress={() => setPreviewVisible(true)}
                style={styles.clientLinkButton}
              />
            </View>
          )}
          {plan?.has_email_sending === false ? (
            <Text style={styles.copyLinkHint}>
              {t('devisDetail.emailPaidPlanOnly')}
            </Text>
          ) : null}
        </Card>

        {devis.client_signed_at ? (
          <Card style={styles.signatureCard}>
            <View style={styles.signatureHeader}>
              <Feather name="check-circle" size={16} color={colors.success} />
              <Text style={styles.signatureTitle}>{t('devisDetail.signedElectronically')}</Text>
            </View>
            <Text style={styles.meta}>
              {devis.client_signer_name ? t('devisDetail.signedBy', { name: devis.client_signer_name }) : ''}
              {new Date(devis.client_signed_at).toLocaleString(`${getAppLocale()}-CH`, {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </Text>
            {devis.client_signature_data ? (
              <Image source={{ uri: devis.client_signature_data }} style={styles.signatureImage} resizeMode="contain" />
            ) : null}
            <Text style={styles.signatureFootnote}>
              {t('devisDetail.signatureFootnote')}
            </Text>
          </Card>
        ) : null}

        <DevisTrackingPanel
          devisId={devis.id}
          status={devis.status}
          hasTracking={!!plan?.has_sales_tracking}
          ready={plan?.has_sales_tracking !== undefined}
          followupsPaused={!!(devis as typeof devis & { followups_paused?: boolean }).followups_paused}
          onChanged={load}
        />

        <Text style={styles.sectionTitle}>{t('devisDetail.linesTitle')}</Text>
        <Card>
          {items.map((it, idx) => (
            <View key={it.id} style={[styles.itemRow, idx > 0 && styles.itemRowBorder]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.itemDesc}>{it.description}</Text>
                <Text style={styles.meta}>
                  {it.quantity} {it.unit} × CHF {fmtChf(Number(it.unit_price))}
                </Text>
              </View>
              <Text style={styles.itemTotal}>CHF {fmtChf((Number(it.quantity) * Number(it.unit_price)))}</Text>
            </View>
          ))}
          <View style={styles.totalsBlock}>
            <View style={styles.totalRow}>
              <Text style={styles.meta}>{t('devisDetail.subtotal')}</Text>
              <Text style={styles.meta}>CHF {fmtChf(subtotal)}</Text>
            </View>
            {/* No VAT line for a company that isn't VAT-registered (rate 0). */}
            {Number(devis.vat_rate) > 0 ? (
              <View style={styles.totalRow}>
                <Text style={styles.meta}>{t('devisDetail.vat', { rate: devis.vat_rate })}</Text>
                <Text style={styles.meta}>CHF {fmtChf(vat)}</Text>
              </View>
            ) : null}
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>{Number(devis.vat_rate) > 0 ? t('devisDetail.totalInclVat') : t('devisDetail.total')}</Text>
              <Text style={styles.totalLabel}>CHF {fmtChf(total)}</Text>
            </View>
          </View>
        </Card>

        {plan?.has_document_locale_override ? (
          <Card style={{ marginTop: spacing.lg }}>
            <Text style={styles.docLocaleLabel}>{t('devisDetail.documentLocaleLabel')}</Text>
            <Text style={styles.copyLinkHint}>{t('devisDetail.documentLocaleHint')}</Text>
            <View style={styles.docLocaleChips}>
              {([null, 'fr', 'de', 'it'] as const).map((loc) => (
                <Pressable
                  key={loc ?? 'auto'}
                  onPress={() => handleSetDocLocale(loc)}
                  style={[styles.docLocaleChip, devis.locale === loc && styles.docLocaleChipActive]}
                >
                  <Text style={[styles.docLocaleChipText, devis.locale === loc && styles.docLocaleChipTextActive]}>
                    {loc === 'fr' ? t('entreprise.localeFr') : loc === 'de' ? t('entreprise.localeDe') : loc === 'it' ? t('entreprise.localeIt') : t('devisDetail.documentLocaleAuto')}
                  </Text>
                </Pressable>
              ))}
            </View>
          </Card>
        ) : null}

        {error ? (
          <View>
            <Text style={styles.error}>{error}</Text>
            {error.includes("n'est pas relié à un contact Bexio") ? (
              <Button
                title={t('devisDetail.linkClientToBexioRetry')}
                variant="secondary"
                icon="refresh-cw"
                onPress={handleSyncClientsAndRetryPush}
                loading={pushingBexio}
                style={styles.errorBlockButton}
              />
            ) : null}
          </View>
        ) : null}
        {error?.includes('plan payant') ? (
          <Button
            title={t('devisDetail.upgradeToPaidPlan')}
            icon="arrow-up-circle"
            variant="secondary"
            onPress={() => router.push('/(app)/compte/facturation')}
            style={{ marginTop: spacing.sm }}
          />
        ) : null}

        {!devis.client_email || devis.status === 'draft' ? (
          <Button
            title={t('devisDetail.previewButton')}
            icon="eye"
            variant="secondary"
            onPress={() => setPreviewVisible(true)}
            style={{ marginTop: spacing.lg }}
          />
        ) : null}
        <Button
          title={devis.pdf_path ? t('devisDetail.regeneratePdf') : t('devisDetail.generatePdf')}
          onPress={handleGeneratePdf}
          loading={generating}
          disabled={devis.status === 'draft'}
          style={{ marginTop: spacing.md }}
        />
        {devis.status === 'draft' ? (
          <Text style={styles.pdfHint}>{t('devisDetail.readyToGeneratePdfHint')}</Text>
        ) : null}
        {devis.pdf_path ? (
          <Button
            title={t('devisDetail.openPdf')}
            icon="file-text"
            onPress={openPdf}
            variant="secondary"
            style={{ marginTop: spacing.md }}
          />
        ) : null}

        {relatedFactures.length ? (
          <>
            <Text style={styles.sectionTitle}>{t('devisDetail.linkedFacturesTitle')}</Text>
            <Card style={{ padding: 0, overflow: 'hidden' }}>
              {relatedFactures.map((f, idx) => (
                <Pressable
                  key={f.id}
                  onPress={() => router.push(`/(app)/devis/factures/${f.id}`)}
                  style={[styles.factureRow, idx > 0 && styles.itemRowBorder]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemDesc}>{f.number}</Text>
                    <Text style={styles.meta}>{f.is_deposit ? t('devisDetail.deposit') : t('devisDetail.finalFacture')}</Text>
                  </View>
                  <StatusBadge status={f.status} />
                  <Feather name="chevron-right" size={16} color={colors.textMuted} />
                </Pressable>
              ))}
            </Card>
          </>
        ) : null}

      </Container>
      </ScrollView>

      <Modal visible={trameModalVisible} transparent animationType="fade" onRequestClose={() => setTrameModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t('devisDetail.saveAsTrameTitle')}</Text>
            <Text style={styles.meta}>{t('devisDetail.saveAsTrameHint')}</Text>
            <Field label={t('devisDetail.trameNameLabel')} value={trameName} onChangeText={setTrameName} placeholder={t('devisDetail.trameNamePlaceholder')} />
            {trameError ? <Text style={styles.error}>{trameError}</Text> : null}
            <View style={styles.modalActions}>
              <Button title={t('devisDetail.cancel')} variant="secondary" onPress={() => setTrameModalVisible(false)} style={{ flex: 1 }} />
              <Button title={t('devisDetail.save')} onPress={handleSaveTrame} loading={savingTrame} style={{ flex: 1 }} />
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={emailModalVisible} transparent animationType="fade" onRequestClose={() => setEmailModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t('devisDetail.sendEmailTitle')}</Text>
            <Text style={styles.meta}>
              {t('devisDetail.sendEmailHint')}
            </Text>
            <Field
              label={t('devisDetail.messageLabel')}
              value={emailMessage}
              onChangeText={setEmailMessage}
              multiline
              numberOfLines={4}
              style={{ minHeight: 90, textAlignVertical: 'top', paddingTop: spacing.sm }}
            />
            <View style={styles.translateRow}>
              <Text style={styles.translateLinkText}>{t('devisDetail.translateLabel')}</Text>
              <LangToggle value={messageLocale} onChange={handleTranslateMessage} loading={translatingMessage} />
            </View>
            {translateError ? <Text style={styles.error}>{translateError}</Text> : null}
            <View style={styles.translateRow}>
              <View style={{ flex: 1, paddingRight: spacing.md }}>
                <Text style={styles.translateLinkText}>{t('devisDetail.includeLinkLabel')}</Text>
                <Text style={styles.meta}>{t('devisDetail.includeLinkHint')}</Text>
              </View>
              <Switch value={includeLink} onChange={setIncludeLink} />
            </View>
            <Text style={styles.lockedNoticeText}>
              {includeLink ? t('devisDetail.lockedNoticeText') : t('devisDetail.lockedNoticeNoLink')}
            </Text>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <View style={styles.modalActions}>
              <Button title={t('devisDetail.cancel')} variant="secondary" onPress={() => setEmailModalVisible(false)} style={{ flex: 1 }} />
              <Button title={t('devisDetail.send')} onPress={handleConfirmSendEmail} loading={sendingEmail} style={{ flex: 1 }} />
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={previewVisible} animationType="slide" transparent onRequestClose={() => setPreviewVisible(false)}>
        <View style={[styles.previewOverlay, isDesktop && styles.previewOverlayDesktop]}>
          <View style={[styles.previewSheet, isDesktop && styles.previewSheetDesktop]}>
            <View style={styles.previewHeader}>
              <Text style={styles.modalTitle}>{t('devisDetail.previewTitle')}</Text>
              <Pressable hitSlop={8} onPress={() => setPreviewVisible(false)}>
                <Feather name="x" size={20} color={colors.textMuted} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.previewBody}>
              <DocumentPreview
                kind="devis"
                organization={organization}
                clientName={devis.client_name}
                clientAddress={devis.client_address ?? ''}
                clientEmail={devis.client_email ?? ''}
                projectName={linkedProject?.name}
                lines={previewLines}
                discountPercent="0"
              />
            </ScrollView>
          </View>
        </View>
      </Modal>
      <SignaturePromptModal
        visible={!!signatureAsk}
        onDone={() => {
          const next = signatureAsk;
          setSignatureAsk(null);
          next?.();
        }}
      />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  scroll: {
    padding: spacing.xl,
    paddingBottom: spacing.xxl * 3,
  },
  headerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  number: {
    fontSize: fontSize.lg,
    fontWeight: '800',
    color: colors.text,
  },
  client: {
    fontSize: fontSize.md,
    fontWeight: '600',
    color: colors.text,
  },
  meta: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
  },
  projectPickerRow: {
    marginTop: spacing.sm,
  },
  bexioBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: spacing.xs,
  },
  bexioBadgeText: {
    fontSize: fontSize.xs,
    color: colors.success,
    fontWeight: '600',
  },
  clientLinkRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  clientLinkButton: {
    flexGrow: 1,
  },
  copyLinkHint: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    marginTop: spacing.md,
  },
  translateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },
  translateLinkText: {
    fontSize: fontSize.xs,
    fontWeight: '600',
    color: colors.textMuted,
  },
  docLocaleBlock: {
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  docLocaleLabel: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.text,
  },
  docLocaleChips: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  docLocaleChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  docLocaleChipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  docLocaleChipText: {
    fontSize: fontSize.xs,
    color: colors.text,
  },
  docLocaleChipTextActive: {
    color: colors.primary,
    fontWeight: '600',
  },
  signatureCard: {
    marginTop: spacing.md,
  },
  signatureHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  signatureTitle: {
    fontSize: fontSize.sm,
    fontWeight: '800',
    color: colors.success,
  },
  signatureImage: {
    width: '100%',
    height: 90,
    marginTop: spacing.sm,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
  },
  signatureFootnote: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    marginTop: spacing.sm,
  },
  summaryRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: spacing.lg, marginTop: spacing.xs },
  summaryTotal: { alignItems: 'flex-start' },
  summaryTotalLabel: { fontSize: fontSize.xs, color: colors.textMuted, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.6 },
  summaryTotalValue: { fontSize: 24, fontWeight: '600', color: colors.text, letterSpacing: -0.6, fontVariant: ['tabular-nums'], marginTop: 2 },
  sectionTitle: {
    fontSize: fontSize.lg,
    fontWeight: '700',
    color: colors.text,
    marginTop: spacing.xl,
    marginBottom: spacing.md,
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
  },
  itemRowBorder: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  itemDesc: {
    fontSize: fontSize.md,
    color: colors.text,
  },
  itemTotal: {
    fontSize: fontSize.md,
    fontWeight: '600',
    color: colors.text,
  },
  totalsBlock: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    gap: spacing.xs,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  totalLabel: {
    fontSize: fontSize.md,
    fontWeight: '800',
    color: colors.text,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.sm,
    marginTop: spacing.md,
  },
  errorBlockButton: {
    marginTop: spacing.sm,
    alignSelf: 'flex-start',
  },
  lockedNoticeText: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    lineHeight: 16,
  },
  pdfHint: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },
  factureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  modalTitle: {
    fontSize: fontSize.lg,
    fontWeight: '800',
    color: colors.text,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  previewOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  // On a bottom-sheet width equal to the full (desktop) window, the A4-
  // proportioned page inside just became a giant, oddly-stretched panel.
  // Docking it to the right at a fixed width — same idea as new.tsx's
  // previewColumn — keeps it at a real document size instead.
  previewOverlayDesktop: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  previewSheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    maxHeight: '88%',
  },
  previewSheetDesktop: {
    width: 460,
    maxHeight: '100%',
    height: '100%',
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: 0,
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  previewBody: {
    padding: spacing.lg,
  },
});
