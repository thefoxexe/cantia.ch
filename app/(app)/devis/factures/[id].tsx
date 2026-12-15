import { useCallback, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useAuth } from '../../../../lib/auth-context';
import { supabase } from '../../../../lib/supabase';
import { generateFacturePdf } from '../../../../lib/api/pdf';
import { downloadFile } from '../../../../lib/downloadFile';
import { publicFactureUrl } from '../../../../lib/api/publicPortal';
import {
  convertDevisToFacture,
  listFacturesForDevis,
  listFacturePayments,
  addFacturePayment,
  deleteFacturePayment,
  recomputeFactureDepositDeduction,
  sendFactureEmail,
} from '../../../../lib/api/factures';
import { translateEmailMessage } from '../../../../lib/api/ai';
import { confirm } from '../../../../lib/confirm';
import { getFactureBexioMapping, getIntegration, pushClientToBexio, pushFactureToBexio, type BexioSyncDirection } from '../../../../lib/api/integrations';
import { backfillDocumentClientContact } from '../../../../lib/api/clients';
import { Button, Card, Container, Field, LangToggle, LoadingScreen, AppScreen, StatusBadge, Switch } from '../../../../components/ui';
import { RowActionMenu } from '../../../../components/RowActionMenu';
import { ProjectPicker } from '../../../../components/ProjectPicker';
import { SendToFiduciaryModal, sendToFiduciaryLabel } from '../../../../components/SendToFiduciaryModal';
import { DateField } from '../../../../components/DateField';
import { colors, fontSize, radius, spacing } from '../../../../lib/theme';
import { generatePaymentReference, formatReferenceForDisplay } from '../../../../lib/qrReference';
import { defaultFactureEmailMessage } from '../../../../lib/emailDefaults';
import { getAppLocale, useTranslation } from '../../../../lib/translations';
import type { Facture, FactureItem, FacturePayment, FactureStatus, Plan, Project } from '../../../../lib/types';
import { formatChf as fmtChf } from '../../../../lib/tenders/numbers';
import { useIbanGate } from '../../../../components/IbanRequiredModal';

const DEPOSIT_PRESETS = [20, 30, 50];

function todayDisplay(): string {
  return new Date().toLocaleDateString(`${getAppLocale()}-CH`);
}

// "JJ.MM.AAAA" -> ISO "AAAA-MM-JJ", or null if unparsable.
function parseSwissDate(value: string): string | null {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(value.trim());
  if (!m) return null;
  const [, d, mo, y] = m;
  const iso = `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
  return Number.isNaN(new Date(iso).getTime()) ? null : iso;
}

interface ActionRow {
  key: string;
  icon: React.ComponentProps<typeof Feather>['name'];
  label: string;
  onPress: () => void;
  disabled?: boolean;
  soon?: boolean;
  danger?: boolean;
}

// Chiffr-style: a single full-width "Actions" button right under the header
// (status + reference), expanding into a panel whose contents depend on the
// facture's status — instead of a small status-only dropdown up top, which
// buried anything beyond "change status" at the very bottom of the page,
// past however many line items the facture has.
export default function FactureDetailScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { role, organization } = useAuth();
  const { ensureIban, ibanModal } = useIbanGate();
  const isAdmin = role === 'owner' || role === 'admin';
  const [facture, setFacture] = useState<Facture | null>(null);
  const [items, setItems] = useState<FactureItem[]>([]);
  const [payments, setPayments] = useState<FacturePayment[]>([]);
  const [orgIban, setOrgIban] = useState<string | null>(null);
  const [siblingFactures, setSiblingFactures] = useState<{ id: string; is_deposit: boolean }[]>([]);
  const [linkedProject, setLinkedProject] = useState<Project | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [fiduciaryOpen, setFiduciaryOpen] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [defaultEmailMessage, setDefaultEmailMessage] = useState('');
  const [bexioConnected, setBexioConnected] = useState(false);
  const [bexioExternalId, setBexioExternalId] = useState<string | null>(null);
  const [bexioLastSyncedAt, setBexioLastSyncedAt] = useState<string | null>(null);
  const [bexioDirection, setBexioDirection] = useState<BexioSyncDirection | null>(null);
  const [pushingBexio, setPushingBexio] = useState(false);
  const [emailModalVisible, setEmailModalVisible] = useState(false);
  const [emailMessage, setEmailMessage] = useState('');
  // « Inclure le lien de consultation en ligne »: on by default for a devis
  // (read, accept and sign online), off for a facture (paid in one go).
  const [includeLink, setIncludeLink] = useState(false);
  const [orgLocale, setOrgLocale] = useState<'fr' | 'de' | 'it'>('fr');
  const [translatingMessage, setTranslatingMessage] = useState(false);
  const [translateError, setTranslateError] = useState<string | null>(null);
  // Which language the message box currently reads as being in — drives the
  // FR/DE toggle's slide position, independent of the member's own current
  // UI language (see devis/[id].tsx's handleTranslateMessage for why: a
  // fixed target broke exactly the case a German-UI member reported — their
  // message was already French and they wanted German, but the old button
  // only ever offered French, following the org's default document locale
  // rather than the member's actual choice).
  const [messageLocale, setMessageLocale] = useState<'fr' | 'de' | 'it'>('fr');

  const [depositModalVisible, setDepositModalVisible] = useState(false);
  const [depositMode, setDepositMode] = useState<'percent' | 'amount'>('percent');
  const [depositPercent, setDepositPercent] = useState('30');
  const [depositAmount, setDepositAmount] = useState('');
  const [depositError, setDepositError] = useState<string | null>(null);

  const [paymentModalVisible, setPaymentModalVisible] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState('0');
  const [paymentDate, setPaymentDate] = useState(todayDisplay());
  const [paymentError, setPaymentError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [{ data: f }, { data: i }, p] = await Promise.all([
      supabase.from('factures').select('*').eq('id', id).single(),
      supabase.from('facture_items').select('*').eq('facture_id', id).order('sort_order', { ascending: true }),
      listFacturePayments(id),
    ]);
    if (f?.client_id && (!f.client_email || !f.client_address)) {
      const backfilled = await backfillDocumentClientContact('factures', f.id, f.client_id, {
        email: f.client_email,
        address: f.client_address,
      });
      if (backfilled) {
        if (backfilled.email) f.client_email = backfilled.email;
        if (backfilled.address) f.client_address = backfilled.address;
      }
    }
    setFacture(f ?? null);
    setItems(i ?? []);
    setPayments(p);
    if (f?.organization_id) {
      // The IBAN is not readable from the table: org_iban() gives it to the
      // roles that make invoices (20261209160000_org_iban_private.sql).
      const [{ data: org }, { data: iban }] = await Promise.all([
        supabase.from('organizations').select('plan_id, facture_email_message, locale').eq('id', f.organization_id).single(),
        supabase.rpc('org_iban', { p_org: f.organization_id }),
      ]);
      setOrgIban((iban as string | null) ?? null);
      // The message actually reaching the client should match this facture's
      // own resolved locale (its override, or else the org's default) — not
      // necessarily whatever language the sender is currently browsing the
      // app in — same reasoning as resolveDocLocale server-side.
      const resolvedOrgLocale: 'fr' | 'de' | 'it' = org?.locale === 'de' ? 'de' : org?.locale === 'it' ? 'it' : 'fr';
      setOrgLocale(resolvedOrgLocale);
      const docLocale = f.locale ?? resolvedOrgLocale;
      setDefaultEmailMessage(org?.facture_email_message ?? defaultFactureEmailMessage(docLocale));
      if (org?.plan_id) {
        const { data: planRow } = await supabase.from('plans').select('*').eq('id', org.plan_id).single();
        setPlan(planRow ?? null);
        if (planRow?.has_bexio_integration) {
          const [{ data: integration }, mapping] = await Promise.all([
            getIntegration(f.organization_id, 'bexio'),
            getFactureBexioMapping(f.organization_id, id),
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
    }
    setSiblingFactures(f?.devis_id ? await listFacturesForDevis(f.devis_id) : []);
    if (f?.project_id) {
      const { data: p } = await supabase.from('projects').select('*').eq('id', f.project_id).single();
      setLinkedProject(p ?? null);
    } else {
      setLinkedProject(null);
    }
  }, [id]);

  async function handleProjectChange(project: Project | null) {
    setLinkedProject(project);
    await supabase.from('factures').update({ project_id: project?.id ?? null }).eq('id', id);
  }

  async function handleChangeDueDate(dueDate: string) {
    setFacture((prev) => (prev ? { ...prev, due_date: dueDate } : prev));
    await supabase.from('factures').update({ due_date: dueDate }).eq('id', id);
  }

  function addDaysIso(days: number): string {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  async function handleCopyClientLink() {
    if (!facture) return;
    await Clipboard.setStringAsync(publicFactureUrl(facture.public_token));
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2000);
  }

  // Per-document override of the org's default document locale (see
  // compte/entreprise.tsx's own fr/de picker) — for the occasional client who
  // needs this one facture in the other language without changing the whole
  // org's default. null clears the override back to "inherit the org's".
  async function handleSetDocLocale(locale: 'fr' | 'de' | 'it' | null) {
    if (!facture) return;
    const { error: updateError } = await supabase.from('factures').update({ locale }).eq('id', facture.id);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    // Reload rather than patch local state in place — defaultEmailMessage
    // (the compose modal's prefill) is derived from the facture's locale at
    // load time and needs to be recomputed too, not just `facture` itself.
    await load();
  }

  function handleOpenEmailModal() {
    setEmailMessage(defaultEmailMessage);
    setMessageLocale(facture?.locale ?? orgLocale);
    setTranslateError(null);
    setIncludeLink(false);
    setEmailModalVisible(true);
  }

  // Translates the current message text into whichever language the member
  // taps on the toggle — a free choice either way, not dictated by this
  // facture's resolved locale or the member's own current UI language.
  async function handleTranslateMessage(target: 'fr' | 'de' | 'it') {
    if (!facture || !emailMessage.trim() || translatingMessage || target === messageLocale) return;
    setTranslatingMessage(true);
    setTranslateError(null);
    const { text, error: translateErr } = await translateEmailMessage(facture.organization_id, emailMessage, target);
    setTranslatingMessage(false);
    if (translateErr || !text) {
      setTranslateError(translateErr ?? t('factureDetail.translateFailed'));
      return;
    }
    setEmailMessage(text);
    setMessageLocale(target);
  }

  async function handleSendEmail() {
    if (!facture) return;
    setSendingEmail(true);
    setError(null);
    const { sent, error: sendError } = await sendFactureEmail(id, emailMessage, includeLink);
    setSendingEmail(false);
    if (sendError || !sent) {
      setError(sendError ?? t('factureDetail.emailSendFailed'));
      return;
    }
    setEmailModalVisible(false);
    setEmailSent(true);
    setTimeout(() => setEmailSent(false), 2500);
    load();
  }

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function setStatus(status: FactureStatus, paidAt?: string | null) {
    const patch: { status: FactureStatus; paid_at?: string | null } = { status };
    if (paidAt !== undefined) patch.paid_at = paidAt;
    await supabase.from('factures').update(patch).eq('id', id);
    setActionsOpen(false);
    load();
  }

  // Generates the PDF right away so it's ready the moment the org wants to
  // copy the client link or send it by e-mail — both of those also
  // regenerate on their own, this is just convenience.
  async function handleFinalize() {
    setBusy(true);
    await setStatus('ready');
    setBusy(false);
    generateFacturePdf(id);
  }

  async function handleDownloadPdf() {
    setBusy(true);
    setError(null);
    const { url, error: genError } = await generateFacturePdf(id);
    setBusy(false);
    if (genError || !url) {
      setError(genError ?? t('factureDetail.pdfGenFailed'));
      return;
    }
    setActionsOpen(false);
    const { error: dlError } = await downloadFile(url, t('uiMisc.invoiceFile', { name: facture?.number || facture?.client_name }));
    if (dlError) setError(dlError);
    load();
  }

  function handleDuplicate() {
    setActionsOpen(false);
    router.push(`/(app)/devis/factures/new?duplicateFromId=${id}`);
  }

  function handleEdit() {
    setActionsOpen(false);
    router.push(`/(app)/devis/factures/new?editId=${id}`);
  }

  async function handlePushToBexio() {
    if (!facture || pushingBexio) return;
    setPushingBexio(true);
    setError(null);
    setActionsOpen(false);
    const { error: pushError } = await pushFactureToBexio(facture.organization_id, facture.id);
    setPushingBexio(false);
    if (pushError) {
      setError(pushError);
      return;
    }
    load();
  }

  // Shown as a shortcut under the "client not linked to a Bexio contact"
  // error — a client created in Cantia (rather than pulled from Bexio) has
  // no Bexio contact yet, which is what triggers this error. Pushes that
  // client to Bexio, then retries the facture push in one tap instead of
  // sending the user to the client's own page or Compte > Intégrations.
  async function handleSyncClientsAndRetryPush() {
    if (!facture || !facture.client_id || pushingBexio) return;
    setPushingBexio(true);
    setError(null);
    const { error: clientPushError } = await pushClientToBexio(facture.organization_id, facture.client_id);
    if (clientPushError) {
      setPushingBexio(false);
      setError(clientPushError);
      return;
    }
    const { error: pushError } = await pushFactureToBexio(facture.organization_id, facture.id);
    setPushingBexio(false);
    if (pushError) {
      setError(pushError);
      return;
    }
    load();
  }

  async function handleDeleteOrCancel() {
    const isDraft = facture?.status === 'draft';
    const ok = await confirm(
      isDraft ? t('factureDetail.deleteConfirmTitle') : t('factureDetail.cancelConfirmTitle'),
      isDraft
        ? t('factureDetail.deleteConfirmBody', { number: facture?.number ?? '' })
        : t('factureDetail.cancelConfirmBody', { number: facture?.number ?? '' }),
    );
    if (!ok) return;
    setError(null);
    if (isDraft) {
      const { error: delError } = await supabase.from('factures').delete().eq('id', id);
      if (delError) {
        setError(delError.message);
        return;
      }
      if (facture?.is_deposit && facture.devis_id) await recomputeFactureDepositDeduction(facture.devis_id);
      router.replace('/(app)/devis/factures');
      return;
    }
    await setStatus('cancelled');
    if (facture?.is_deposit && facture.devis_id) await recomputeFactureDepositDeduction(facture.devis_id);
  }

  async function handleRecordPayment() {
    const iso = parseSwissDate(paymentDate);
    if (!iso) {
      setPaymentError(t('factureDetail.invalidDate'));
      return;
    }
    const amount = Number(paymentAmount.replace(',', '.'));
    if (!amount || amount <= 0) {
      setPaymentError(t('factureDetail.invalidAmount'));
      return;
    }
    setPaymentError(null);
    setBusy(true);
    const { error: payError } = await addFacturePayment(id, amount, new Date(iso).toISOString(), total);
    setBusy(false);
    if (payError) {
      setPaymentError(payError);
      return;
    }
    setPaymentModalVisible(false);
    generateFacturePdf(id);
    load();
  }

  // One-tap "fully paid now" — records whatever's still owed as a single
  // payment (dated today) so the ledger stays accurate, rather than just
  // flipping the status flag without a matching entry.
  async function handleMarkPaid() {
    setBusy(true);
    setActionsOpen(false);
    if (remaining > 0.01) {
      await addFacturePayment(id, remaining, new Date().toISOString(), total);
    } else {
      await setStatus('paid', new Date().toISOString());
    }
    setBusy(false);
    generateFacturePdf(id);
    load();
  }

  async function handleDeletePayment(payment: FacturePayment) {
    const ok = await confirm(t('factureDetail.deletePaymentConfirmTitle'), t('factureDetail.deletePaymentConfirmBody', { amount: Number(payment.amount).toFixed(2) }));
    if (!ok) return;
    const { error: delError } = await deleteFacturePayment(payment.id, id, total);
    if (delError) {
      setError(delError);
      return;
    }
    generateFacturePdf(id);
    load();
  }

  async function handleCreateDeposit() {
    if (!facture?.devis_id) return;
    let percent: number | undefined;
    let amount: number | undefined;
    if (depositMode === 'percent') {
      percent = Number(depositPercent.replace(',', '.'));
      if (!percent || percent <= 0 || percent > 100) {
        setDepositError(t('factureDetail.invalidPercent'));
        return;
      }
    } else {
      amount = Number(depositAmount.replace(',', '.'));
      if (!amount || amount <= 0) {
        setDepositError(t('factureDetail.invalidAmount'));
        return;
      }
    }
    await ensureIban();
    setBusy(true);
    setDepositError(null);
    const { id: newId, error: rpcError } = await convertDevisToFacture(facture.devis_id, percent, amount);
    setBusy(false);
    if (rpcError) {
      setDepositError(rpcError);
      return;
    }
    setDepositModalVisible(false);
    router.push(`/(app)/devis/factures/${newId}`);
  }

  if (!facture) {
    return (
      <AppScreen>
        <LoadingScreen />
      </AppScreen>
    );
  }

  const subtotal = items.reduce((sum, it) => sum + Number(it.quantity) * Number(it.unit_price), 0);
  const vat = subtotal * (Number(facture.vat_rate) / 100);
  const total = subtotal + vat;
  const totalPaid = payments.reduce((sum, p) => sum + Number(p.amount), 0);
  const remaining = Math.max(0, total - totalPaid);
  const overdue =
    (facture.status === 'ready' || facture.status === 'sent' || facture.status === 'partial') &&
    facture.due_date < new Date().toISOString().slice(0, 10);
  const paymentRef = generatePaymentReference(orgIban, facture.id);

  const canDeposit = !facture.is_deposit && !!facture.devis_id && !siblingFactures.some((f) => f.is_deposit);
  const canPushToBexio =
    !!plan?.has_bexio_integration && bexioConnected && facture.status !== 'draft' && facture.status !== 'cancelled' && !!facture.client_id;

  const actionRows: ActionRow[] = [
    { key: 'pdf', icon: 'download', label: t('factureDetail.downloadPdf'), onPress: handleDownloadPdf },
    ...(facture.status !== 'draft'
      ? ([
          {
            key: 'fiduciary',
            icon: 'send',
            label: sendToFiduciaryLabel(),
            onPress: () => {
              setActionsOpen(false);
              setFiduciaryOpen(true);
            },
          },
        ] as ActionRow[])
      : []),
    ...(facture.status === 'draft'
      ? ([{ key: 'finalize', icon: 'check', label: t('factureDetail.finalize'), onPress: handleFinalize }] as ActionRow[])
      : []),
    ...(facture.status !== 'draft' && facture.status !== 'cancelled' && facture.status !== 'paid'
      ? ([
          {
            key: 'record-payment',
            icon: 'plus-circle',
            label: t('factureDetail.recordPayment'),
            onPress: () => {
              setPaymentDate(todayDisplay());
              setPaymentAmount(remaining.toFixed(2));
              setPaymentError(null);
              setPaymentModalVisible(true);
              setActionsOpen(false);
            },
          },
          { key: 'mark-paid', icon: 'check-circle', label: t('factureDetail.markPaid'), onPress: handleMarkPaid },
        ] as ActionRow[])
      : []),
    // Unlike recording a payment, invoicing a deposit doesn't touch THIS
    // facture at all — it spawns a brand-new one from the same devis (see
    // convertDevisToFacture) — so there's no reason this facture being
    // 'draft' should hide it, only 'cancelled' (a dead-end chain) should.
    ...(facture.status !== 'cancelled'
      ? ([
          {
            key: 'deposit',
            icon: 'percent',
            label: t('factureDetail.invoiceDeposit'),
            disabled: !canDeposit,
            onPress: () => {
              setDepositError(null);
              setDepositModalVisible(true);
              setActionsOpen(false);
            },
          },
        ] as ActionRow[])
      : []),
    ...(facture.status === 'draft'
      ? ([{ key: 'edit', icon: 'edit-3', label: t('factureDetail.edit'), onPress: handleEdit }] as ActionRow[])
      : []),
    { key: 'duplicate', icon: 'copy', label: t('factureDetail.duplicate'), onPress: handleDuplicate },
    // Bexio lives in the menu, as on the devis page: a sync, not the main step.
    ...(canPushToBexio
      ? ([{ key: 'bexio', icon: 'refresh-cw', label: bexioExternalId ? t('factureDetail.resyncBexio') : t('factureDetail.sendToBexio'), onPress: handlePushToBexio, disabled: pushingBexio }] as ActionRow[])
      : []),
    ...(facture.devis_id
      ? ([{ key: 'devis', icon: 'file-text', label: t('factureDetail.viewDevis'), onPress: () => router.push(`/(app)/devis/${facture.devis_id}`) }] as ActionRow[])
      : []),
    ...(isAdmin && facture.status !== 'cancelled'
      ? ([
          {
            key: 'delete-or-cancel',
            icon: facture.status === 'draft' ? 'trash-2' : 'slash',
            label: facture.status === 'draft' ? t('factureDetail.deleteFacture') : t('factureDetail.cancelFacture'),
            danger: true,
            onPress: handleDeleteOrCancel,
          },
        ] as ActionRow[])
      : []),
  ];
  // Shown as buttons under the client; the rest goes to the « … » menu.
  // (« Finaliser » already has its own button on a draft.)
  const primaryKeys = ['record-payment', 'pdf'] as const;

  return (
    <AppScreen>
      {ibanModal}
      <ScrollView contentContainerStyle={styles.scroll}>
      <Container>
        <Card>
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              <Text style={styles.number}>{facture.number}</Text>
              {facture.is_deposit ? (
                <View style={styles.depositBadge}>
                  <Text style={styles.depositBadgeText}>{t('factureDetail.deposit')}</Text>
                </View>
              ) : null}
              {facture.is_situation ? (
                <View style={styles.depositBadge}>
                  <Text style={styles.depositBadgeText}>
                    {facture.situation_number ? t('factureDetail.situationWithIndex', { index: facture.situation_number }) : t('factureDetail.situation')}
                  </Text>
                </View>
              ) : null}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
              <StatusBadge status={facture.status} />
              {/* Same « … » menu as the devis page: everything except the
                  main actions shown under the client. */}
              <RowActionMenu
                actions={actionRows
                  .filter((a) => a.key !== 'finalize' && !(primaryKeys as readonly string[]).includes(a.key))
                  .map((a) => ({ key: a.key, icon: a.icon, label: a.label, onPress: a.onPress, danger: a.danger, disabled: a.disabled }))}
              />
            </View>
          </View>
          <View style={styles.summaryRow}>
            <View style={{ flex: 1, minWidth: 200 }}>
              <Text style={styles.client}>{facture.client_name}</Text>
              {facture.client_address ? <Text style={styles.meta}>{facture.client_address}</Text> : null}
              {facture.client_email ? <Text style={styles.meta}>{facture.client_email}</Text> : null}
            </View>
            <View>
              <Text style={styles.summaryTotalLabel}>{totalPaid > 0 ? t('factureDetail.remainingDue') : Number(facture.vat_rate) > 0 ? t('factureDetail.totalInclVat') : t('devisDetail.total')}</Text>
              <Text style={styles.summaryTotalValue}>CHF {fmtChf(totalPaid > 0 ? remaining : total)}</Text>
            </View>
          </View>
          {facture.status === 'draft' ? (
            <View style={styles.dueDateEditor}>
              <Text style={styles.fieldLabel}>{t('factureDetail.dueDateEditLabel')}</Text>
              <View style={styles.validityChips}>
                {([20, 30, 60] as const).map((days) => (
                  <Pressable key={days} onPress={() => handleChangeDueDate(addDaysIso(days))} style={styles.validityChip}>
                    <Text style={styles.validityChipText}>{t('devisNew.validityDays', { days })}</Text>
                  </Pressable>
                ))}
              </View>
              <DateField label={t('devisNew.validityCustomLabel')} value={facture.due_date} onChange={(iso) => iso && handleChangeDueDate(iso)} />
            </View>
          ) : (
            <Text style={[styles.meta, overdue && styles.overdue]}>
              {overdue ? t('factureDetail.overduePrefix') : ''}{t('factureDetail.dueDate', { date: new Date(facture.due_date).toLocaleDateString(`${getAppLocale()}-CH`) })}
            </Text>
          )}
          {bexioExternalId ? (
            <View style={styles.bexioBadge}>
              <Feather name={bexioDirection === 'pull' ? 'download' : 'upload'} size={12} color={colors.success} />
              <Text style={styles.bexioBadgeText}>
                {bexioDirection === 'pull' ? t('factureDetail.bexioImported') : t('factureDetail.bexioSynced')}
                {bexioLastSyncedAt ? ` · ${new Date(bexioLastSyncedAt).toLocaleDateString(`${getAppLocale()}-CH`)}` : ''}
              </Text>
            </View>
          ) : null}
          <View style={styles.projectPickerRow}>
            <ProjectPicker organizationId={facture.organization_id} selectedProject={linkedProject} onSelect={handleProjectChange} />
          </View>
          {facture.status === 'draft' ? (
            <>
              <Button
                title={t('factureDetail.finalizeDraft')}
                icon="check"
                onPress={handleFinalize}
                loading={busy}
                style={{ marginTop: spacing.md }}
              />
              <Text style={styles.copyLinkHint}>
                {facture.client_email
                  ? t('factureDetail.finalizedHintWithEmail')
                  : t('factureDetail.finalizedHintNoEmail')}
              </Text>
            </>
          ) : !facture.client_email ? (
            <Text style={styles.copyLinkHint}>{t('factureDetail.emailRequiredForLink')}</Text>
          ) : (
            <View style={styles.clientLinkRow}>
              <Button
                title={emailSent ? t('factureDetail.emailSent') : t('factureDetail.sendByEmail')}
                icon={emailSent ? 'check' : 'mail'}
                disabled={plan?.has_email_sending === false}
                onPress={handleOpenEmailModal}
                style={styles.clientLinkButton}
              />
              <Button
                title={linkCopied ? t('factureDetail.linkCopied') : t('factureDetail.copyClientLink')}
                variant="secondary"
                icon={linkCopied ? 'check' : 'link'}
                onPress={handleCopyClientLink}
                style={styles.clientLinkButton}
              />
            </View>
          )}
          {plan?.has_email_sending === false ? (
            <Text style={styles.copyLinkHint}>
              {t('factureDetail.emailPaidPlanOnly')}
            </Text>
          ) : null}
          {/* The other everyday actions, one tap away (no « Actions » panel). */}
          <View style={[styles.clientLinkRow, { marginTop: spacing.sm }]}>
            {actionRows
              .filter((a) => (primaryKeys as readonly string[]).includes(a.key))
              .map((a) => (
                <Button key={a.key} title={a.label} icon={a.icon} variant="secondary" onPress={a.onPress} disabled={a.disabled || busy} style={styles.clientLinkButton} />
              ))}
          </View>
          {plan?.has_document_locale_override ? (
            <View style={styles.docLocaleBlock}>
              <Text style={styles.docLocaleLabel}>{t('factureDetail.documentLocaleLabel')}</Text>
              <Text style={styles.copyLinkHint}>{t('factureDetail.documentLocaleHint')}</Text>
              <View style={styles.docLocaleChips}>
                {([null, 'fr', 'de', 'it'] as const).map((loc) => (
                  <Pressable
                    key={loc ?? 'auto'}
                    onPress={() => handleSetDocLocale(loc)}
                    style={[styles.docLocaleChip, facture.locale === loc && styles.docLocaleChipActive]}
                  >
                    <Text style={[styles.docLocaleChipText, facture.locale === loc && styles.docLocaleChipTextActive]}>
                      {loc === 'fr' ? t('entreprise.localeFr') : loc === 'de' ? t('entreprise.localeDe') : loc === 'it' ? t('entreprise.localeIt') : t('factureDetail.documentLocaleAuto')}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}
        </Card>

        {paymentRef ? (
          <View style={styles.refCard}>
            <Feather name="hash" size={16} color={colors.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.refLabel}>{t('factureDetail.paymentRefLabel')}</Text>
              <Text selectable style={styles.refValue}>
                {formatReferenceForDisplay(paymentRef.reference, paymentRef.type)}
              </Text>
              <Text style={styles.refHint}>{t('factureDetail.longPressToCopy')}</Text>
            </View>
          </View>
        ) : null}

        {error ? (
          <View>
            <Text style={styles.error}>{error}</Text>
            {error.includes("n'est pas relié à un contact Bexio") ? (
              <Button
                title={t('factureDetail.linkClientToBexioRetry')}
                variant="secondary"
                icon="refresh-cw"
                onPress={handleSyncClientsAndRetryPush}
                loading={pushingBexio}
                style={styles.errorBlockButton}
              />
            ) : null}
          </View>
        ) : null}

        <Text style={styles.sectionTitle}>{t('factureDetail.linesTitle')}</Text>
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
              <Text style={styles.meta}>{t('factureDetail.subtotal')}</Text>
              <Text style={styles.meta}>CHF {fmtChf(subtotal)}</Text>
            </View>
            {/* No VAT line for a company that isn't VAT-registered (rate 0). */}
            {Number(facture.vat_rate) > 0 ? (
              <View style={styles.totalRow}>
                <Text style={styles.meta}>{t('factureDetail.vat', { rate: facture.vat_rate })}</Text>
                <Text style={styles.meta}>CHF {fmtChf(vat)}</Text>
              </View>
            ) : null}
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>{Number(facture.vat_rate) > 0 ? t('factureDetail.totalInclVat') : t('factureDetail.total')}</Text>
              <Text style={styles.totalLabel}>CHF {fmtChf(total)}</Text>
            </View>
          </View>
        </Card>

        {payments.length || facture.status === 'ready' || facture.status === 'sent' || facture.status === 'partial' ? (
          <>
            <Text style={styles.sectionTitle}>{t('factureDetail.paymentsTitle')}</Text>
            <Card>
              <View style={styles.totalRow}>
                <Text style={styles.meta}>{t('factureDetail.paid')}</Text>
                <Text style={styles.meta}>CHF {fmtChf(totalPaid)}</Text>
              </View>
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>{t('factureDetail.remainingDue')}</Text>
                <Text style={styles.totalLabel}>CHF {fmtChf(remaining)}</Text>
              </View>
              {payments.length ? (
                <View style={styles.totalsBlock}>
                  {payments.map((p) => (
                    <View key={p.id} style={styles.paymentRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemDesc}>CHF {fmtChf(Number(p.amount))}</Text>
                        <Text style={styles.meta}>{new Date(p.paid_at).toLocaleDateString(`${getAppLocale()}-CH`)}</Text>
                      </View>
                      {isAdmin ? (
                        <Pressable onPress={() => handleDeletePayment(p)} hitSlop={8}>
                          <Feather name="trash-2" size={16} color={colors.danger} />
                        </Pressable>
                      ) : null}
                    </View>
                  ))}
                </View>
              ) : null}
            </Card>
          </>
        ) : null}
      </Container>
      </ScrollView>

      {organization ? (
        <SendToFiduciaryModal
          visible={fiduciaryOpen}
          onClose={() => setFiduciaryOpen(false)}
          orgId={organization.id}
          kind="invoice"
          title={t('uiMisc.invoiceTitle', { number: facture.number ?? '', client: facture.client_name }).replace('  ', ' ')}
          amountChf={total}
          docDate={facture.created_at?.slice(0, 10) ?? null}
          sourceTable="factures"
          sourceId={facture.id}
          getFile={async () => {
            const { url, error: genError } = await generateFacturePdf(id);
            if (genError || !url) return { file: null, error: genError ?? t('factureDetail.pdfGenFailed') };
            return { file: { uri: url, name: t('uiMisc.invoiceFile', { name: facture.number || facture.client_name }), mimeType: 'application/pdf' }, error: null };
          }}
        />
      ) : null}

      <Modal visible={paymentModalVisible} transparent animationType="fade" onRequestClose={() => setPaymentModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t('factureDetail.recordPaymentTitle')}</Text>
            <Text style={styles.meta}>{t('factureDetail.recordPaymentHint')}</Text>
            <Field label={t('factureDetail.amountLabel')} value={paymentAmount} onChangeText={setPaymentAmount} keyboardType="decimal-pad" />
            <Field label={t('factureDetail.dateLabel')} value={paymentDate} onChangeText={setPaymentDate} />
            {paymentError ? <Text style={styles.error}>{paymentError}</Text> : null}
            <View style={styles.modalActions}>
              <Button title={t('factureDetail.cancel')} variant="secondary" onPress={() => setPaymentModalVisible(false)} style={{ flex: 1 }} />
              <Button title={t('factureDetail.confirm')} onPress={handleRecordPayment} loading={busy} style={{ flex: 1 }} />
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={depositModalVisible} transparent animationType="fade" onRequestClose={() => setDepositModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t('factureDetail.invoiceDepositTitle')}</Text>
            <Text style={styles.meta}>{t('factureDetail.invoiceDepositHint')}</Text>
            <View style={styles.percentPresets}>
              <Pressable
                onPress={() => setDepositMode('percent')}
                style={[styles.percentChip, depositMode === 'percent' && styles.percentChipActive]}
              >
                <Text style={[styles.percentChipText, depositMode === 'percent' && styles.percentChipTextActive]}>
                  {t('factureDetail.depositModePercent')}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setDepositMode('amount')}
                style={[styles.percentChip, depositMode === 'amount' && styles.percentChipActive]}
              >
                <Text style={[styles.percentChipText, depositMode === 'amount' && styles.percentChipTextActive]}>
                  {t('factureDetail.depositModeAmount')}
                </Text>
              </Pressable>
            </View>
            {depositMode === 'percent' ? (
              <>
                <View style={styles.percentPresets}>
                  {DEPOSIT_PRESETS.map((p) => (
                    <Pressable
                      key={p}
                      onPress={() => setDepositPercent(String(p))}
                      style={[styles.percentChip, depositPercent === String(p) && styles.percentChipActive]}
                    >
                      <Text style={[styles.percentChipText, depositPercent === String(p) && styles.percentChipTextActive]}>{p}%</Text>
                    </Pressable>
                  ))}
                </View>
                <Field label={t('factureDetail.percentLabel')} value={depositPercent} onChangeText={setDepositPercent} keyboardType="decimal-pad" />
              </>
            ) : (
              <Field label={t('factureDetail.amountLabel')} value={depositAmount} onChangeText={setDepositAmount} keyboardType="decimal-pad" />
            )}
            {depositError ? <Text style={styles.error}>{depositError}</Text> : null}
            <View style={styles.modalActions}>
              <Button title={t('factureDetail.cancel')} variant="secondary" onPress={() => setDepositModalVisible(false)} style={{ flex: 1 }} />
              <Button title={t('factureDetail.createFacture')} onPress={handleCreateDeposit} loading={busy} style={{ flex: 1 }} />
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={emailModalVisible} transparent animationType="fade" onRequestClose={() => setEmailModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t('factureDetail.sendEmailTitle')}</Text>
            <Text style={styles.meta}>
              {t('factureDetail.sendEmailHint')}
            </Text>
            <Field
              label={t('factureDetail.messageLabel')}
              value={emailMessage}
              onChangeText={setEmailMessage}
              multiline
              numberOfLines={4}
              style={{ minHeight: 90, textAlignVertical: 'top', paddingTop: spacing.sm }}
            />
            <View style={styles.translateRow}>
              <Text style={styles.translateLinkText}>{t('factureDetail.translateLabel')}</Text>
              <LangToggle value={messageLocale} onChange={handleTranslateMessage} loading={translatingMessage} />
            </View>
            {translateError ? <Text style={styles.error}>{translateError}</Text> : null}
            <View style={styles.translateRow}>
              <View style={{ flex: 1, paddingRight: spacing.md }}>
                <Text style={styles.translateLinkText}>{t('factureDetail.includeLinkLabel')}</Text>
                <Text style={styles.meta}>{t('factureDetail.includeLinkHint')}</Text>
              </View>
              <Switch value={includeLink} onChange={setIncludeLink} />
            </View>
            <Text style={styles.lockedNoticeText}>
              {includeLink ? t('factureDetail.lockedNoticeText') : t('factureDetail.lockedNoticeNoLink')}
            </Text>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <View style={styles.modalActions}>
              <Button title={t('factureDetail.cancel')} variant="secondary" onPress={() => setEmailModalVisible(false)} style={{ flex: 1 }} />
              <Button title={t('factureDetail.send')} onPress={handleSendEmail} loading={sendingEmail} style={{ flex: 1 }} />
            </View>
          </View>
        </View>
      </Modal>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  summaryRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: spacing.lg, marginTop: spacing.xs },
  summaryTotalLabel: { fontSize: fontSize.xs, color: colors.textMuted, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.6 },
  summaryTotalValue: { fontSize: 24, fontWeight: '600', color: colors.text, letterSpacing: -0.6, fontVariant: ['tabular-nums'], marginTop: 2 },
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
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  depositBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: colors.accentSoft,
  },
  depositBadgeText: {
    fontSize: fontSize.xs,
    fontWeight: '700',
    color: colors.accent,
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
  overdue: {
    color: colors.danger,
    fontWeight: '600',
  },
  dueDateEditor: {
    marginTop: spacing.sm,
  },
  fieldLabel: {
    fontSize: fontSize.xs,
    fontWeight: '700',
    color: colors.textMuted,
    marginBottom: spacing.xs,
  },
  validityChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  validityChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  validityChipText: {
    fontSize: fontSize.sm,
    color: colors.text,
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
  sectionTitle: {
    fontSize: fontSize.lg,
    fontWeight: '700',
    color: colors.text,
    marginTop: spacing.xl,
    marginBottom: spacing.md,
  },
  refCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  refLabel: {
    fontSize: fontSize.xs,
    fontWeight: '700',
    color: colors.primary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  refValue: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  refHint: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    marginTop: 2,
  },
  actionsPanel: {
    padding: 0,
    overflow: 'hidden',
    marginTop: spacing.sm,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  actionRowBorder: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  actionRowDisabled: {
    opacity: 0.45,
  },
  actionRowText: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.text,
    flex: 1,
  },
  actionRowTextDanger: {
    color: colors.danger,
  },
  soonBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: colors.surfaceAlt,
  },
  soonBadgeText: {
    fontSize: fontSize.xs,
    fontWeight: '600',
    color: colors.textMuted,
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
  paymentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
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
  percentPresets: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
    marginBottom: spacing.xs,
  },
  percentChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  percentChipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  percentChipText: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.text,
  },
  percentChipTextActive: {
    color: colors.primary,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
});
