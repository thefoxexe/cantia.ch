import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../lib/auth-context';
import { supabase } from '../lib/supabase';
import { compactIban, isValidSwissIban } from '../lib/iban';
import { IbanField, ibanMessage } from './IbanField';
import { Button } from './ui';
import { getAppLocale } from '../lib/translations';
import { colors, fontSize, radius, spacing } from '../lib/theme';

// The IBAN is not asked during onboarding (a quote does not need it). It is
// asked here, the first time an invoice is made: the QR-bill cannot be
// printed without it. Saved to the company (Paramètres › Entreprise).

const COPY = {
  fr: {
    title: 'L’IBAN pour vos factures QR',
    lead: 'Une facture QR indique le compte sur lequel votre client paie. Indiquez-le une fois : il est enregistré dans Paramètres › Entreprise.',
    label: 'IBAN de l’entreprise',
    save: 'Enregistrer et continuer',
    cancel: 'Plus tard',
    invalid: 'Cet IBAN n’est pas valide.',
  },
  de: {
    title: 'Die IBAN für Ihre QR-Rechnungen',
    lead: 'Eine QR-Rechnung zeigt das Konto, auf das Ihr Kunde zahlt. Einmal angeben: Sie wird unter Einstellungen › Unternehmen gespeichert.',
    label: 'IBAN des Unternehmens',
    save: 'Speichern und weiter',
    cancel: 'Später',
    invalid: 'Diese IBAN ist ungültig.',
  },
  it: {
    title: 'L’IBAN per le fatture QR',
    lead: 'Una fattura QR indica il conto su cui il cliente paga. Lo indichi una volta: viene salvato in Impostazioni › Azienda.',
    label: 'IBAN dell’azienda',
    save: 'Salvare e continuare',
    cancel: 'Più tardi',
    invalid: 'Questo IBAN non è valido.',
  },
};

export function IbanRequiredModal({ visible, onSaved, onCancel }: { visible: boolean; onSaved: () => void; onCancel: () => void }) {
  const { organization, refreshOrganization } = useAuth();
  const l = getAppLocale();
  const c = COPY[l === 'de' || l === 'it' ? l : 'fr'];
  const [iban, setIban] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!organization) return;
    if (!isValidSwissIban(iban.trim())) {
      setError(ibanMessage(iban) ?? c.invalid);
      return;
    }
    setBusy(true);
    setError(null);
    const { error: dbError } = await supabase.from('organizations').update({ iban: compactIban(iban) }).eq('id', organization.id);
    if (dbError) {
      setBusy(false);
      setError(dbError.message);
      return;
    }
    await refreshOrganization();
    setBusy(false);
    onSaved();
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable style={styles.backdrop} onPress={onCancel}>
        <Pressable style={styles.card} onPress={() => {}}>
          <Text style={styles.title}>{c.title}</Text>
          <Text style={styles.lead}>{c.lead}</Text>
          <IbanField label={c.label} value={iban} onChangeText={setIban} />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={styles.actions}>
            <Pressable onPress={onCancel} hitSlop={8}>
              <Text style={styles.cancel}>{c.cancel}</Text>
            </Pressable>
            <Button title={c.save} onPress={save} loading={busy} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(20,22,18,0.45)', alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  card: { width: '100%', maxWidth: 460, backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.xl },
  title: { fontSize: 20, fontWeight: '700', color: colors.text, marginBottom: spacing.xs },
  lead: { fontSize: fontSize.sm, lineHeight: 20, color: colors.textMuted, marginBottom: spacing.lg },
  error: { color: colors.danger, fontSize: fontSize.sm, marginTop: spacing.sm },
  actions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.lg },
  cancel: { fontSize: fontSize.sm, color: colors.textMuted, fontWeight: '600' },
});

// Before making an invoice: asks for the IBAN when the company has none,
// then lets the action go on either way (« Plus tard » keeps the old
// behaviour, an invoice without QR-bill until the IBAN is added).
export function useIbanGate() {
  const { organization } = useAuth();
  const [pending, setPending] = useState<(() => void) | null>(null);
  function ensureIban(): Promise<void> {
    if (organization?.iban) return Promise.resolve();
    return new Promise((resolve) => setPending(() => resolve));
  }
  function done() {
    const r = pending;
    setPending(null);
    r?.();
  }
  const modal = <IbanRequiredModal visible={!!pending} onSaved={done} onCancel={done} />;
  return { ensureIban, ibanModal: modal };
}
