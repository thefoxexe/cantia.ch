import { useMemo, useRef, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import Svg, { Path } from 'react-native-svg';
import { useAuth } from '../../../lib/auth-context';
import { supabase } from '../../../lib/supabase';
import { uploadToOrgBucket } from '../../../lib/api/storage';
import { assetFileInfo, normalizeImageOrientation } from '../../../lib/imageAsset';
import { suggestBrandColorFromImage } from '../../../lib/colorFromImage';
import { OnboardingShell } from '../../../components/site/OnboardingShell';
import { BrandColorPicker } from '../../../components/BrandColorPicker';
import { SwissAddressField } from '../../../components/SwissAddressField';
import { VatQuestion } from '../../../components/VatQuestion';
import { HEX_COLOR_RE } from '../../../components/PdfTemplatePicker';
import { Button, Field } from '../../../components/ui';
import { sans, site } from '../../../lib/siteTheme';
import { getAppLocale, useTranslation } from '../../../lib/translations';
import { colors, fontSize, radius, spacing } from '../../../lib/theme';
import { SECTORS, type Sector } from '../../../lib/trades';
import { hasValidIde } from '../../../lib/vat/vatStatus';
import { localityForNpa } from '../../../lib/swissPostalCodes';
import type { WorkTerm } from '../../../lib/vocabulary';

// Creating a company, one question per screen (December 2026): the name,
// what it does, how it heard of Cantia, then what its documents show (logo
// and colour, address, contact, VAT) and a short recap. The company is
// created at the end, with its profile; the root layout then shows the plans
// (app/_layout.tsx), and after payment the tools (onboarding/setup.tsx).
// No IBAN here: it is asked for with the first invoice.

// Same values as public.set_acquisition_source (migration 20261103200000).
const SOURCES = ['google', 'ia', 'bouche_a_oreille', 'reseaux_sociaux', 'autre'] as const;
type Source = (typeof SOURCES)[number];

// What the company calls its jobs, from its sector; changed later in
// Paramètres › Entreprise.
const WORK_TERM_OF: Record<string, WorkTerm> = {
  construction: 'chantier', nettoyage: 'chantier', agriculture: 'chantier',
  finance: 'mandat', conseil: 'mandat',
  informatique: 'projet', medias: 'projet', formation: 'projet', industrie: 'projet', hotellerie: 'projet',
};

const DEFAULT_COLOR = '#1F3D3A';

type Step = 'name' | 'trades' | 'source' | 'logo' | 'address' | 'contact' | 'vat' | 'recap';
// The colour comes last, once the website is known (it can be analysed).
const STEPS: Step[] = ['name', 'trades', 'source', 'address', 'contact', 'vat', 'logo', 'recap'];

const COPY = {
  fr: {
    back: 'Retour',
    next: 'Continuer',
    skip: 'Passer cette étape',
    nameQ: 'Comment s’appelle votre entreprise ?',
    nameHint: 'Tel qu’il figurera sur vos devis et vos factures.',
    namePh: 'Ex. Menuiserie Rochat Sàrl',
    nameRequired: 'Indiquez le nom de l’entreprise.',
    tradesQ: 'Que fait votre entreprise ?',
    tradesHint: 'Cherchez votre métier ou parcourez les secteurs. Pour en ajouter un autre, cherchez à nouveau.',
    search: 'Rechercher un métier (ex. électricien, fiduciaire, coiffure)',
    noMatch: 'Aucun métier ne correspond. Choisissez le secteur le plus proche ci-dessous.',
    changeSector: 'Changer de secteur',
    browse: 'Ou choisir dans la liste des secteurs',
    tradesRequired: 'Choisissez au moins votre secteur.',
    sourceQ: 'Comment nous avez-vous connus ?',
    sourceLabels: { google: 'Recherche Google', ia: 'Intelligence artificielle', bouche_a_oreille: 'Recommandation', reseaux_sociaux: 'Réseaux sociaux', autre: 'Autre' } as Record<Source, string>,
    sourcePh: 'Sélectionnez une réponse',
    yourTrades: 'Vos métiers',
    sourceHint: 'Une réponse suffit.',
    sourceDetail: 'Précisez (facultatif)',
    sourceRequired: 'Choisissez une réponse.',
    logoQ: 'Vos devis et factures',
    logoHint: 'Le logo et la couleur qui figureront sur vos documents. Facultatif : vous pouvez passer cette étape.',
    addLogo: 'Ajouter le logo',
    changeLogo: 'Changer le logo',
    colorLabel: 'Couleur',
    addressQ: 'Où se trouve votre entreprise ?',
    addressHint: 'L’adresse figure sur vos documents et sur les factures QR.',
    street: 'Rue et numéro',
    npa: 'NPA',
    locality: 'Localité',
    addressRequired: 'Indiquez la rue, le NPA et la localité.',
    contactQ: 'Comment vos clients vous joignent-ils ?',
    contactHint: 'Affiché sur vos devis et factures.',
    email: 'E-mail professionnel',
    phone: 'Téléphone',
    website: 'Site web (facultatif)',
    websiteHint: 'Il permet de reprendre les couleurs de votre site à l’étape suivante.',
    contactRequired: 'Indiquez l’e-mail et le téléphone.',
    vatQ: 'La TVA',
    vatHint: 'Pour calculer la TVA juste sur vos documents.',
    vatRequired: 'Répondez par oui ou par non.',
    ideRequired: 'Indiquez votre numéro IDE (CHE-123.456.789).',
    recapQ: 'Tout est juste ?',
    recapHint: 'Vous pourrez tout modifier ensuite dans Paramètres › Entreprise.',
    edit: 'Modifier',
    rName: 'Entreprise',
    rTrades: 'Métiers',
    rSource: 'Nous a connus par',
    rLogo: 'Logo',
    rNoLogo: 'Pas de logo pour l’instant',
    rAddress: 'Adresse',
    rContact: 'Contact',
    rVat: 'TVA',
    rVatYes: 'Assujettie · {ide}',
    rVatNo: 'Non assujettie',
    create: 'Continuer vers les formules',
  },
  de: {
    back: 'Zurück',
    next: 'Weiter',
    skip: 'Diesen Schritt überspringen',
    nameQ: 'Wie heisst Ihr Unternehmen?',
    nameHint: 'So, wie es auf Ihren Offerten und Rechnungen stehen soll.',
    namePh: 'z. B. Schreinerei Rochat GmbH',
    nameRequired: 'Geben Sie den Namen des Unternehmens an.',
    tradesQ: 'Was macht Ihr Unternehmen?',
    tradesHint: 'Suchen Sie Ihren Beruf oder blättern Sie in den Branchen. Für einen weiteren einfach erneut suchen.',
    search: 'Beruf suchen (z. B. Elektriker, Treuhand, Coiffeur)',
    noMatch: 'Kein Beruf gefunden. Wählen Sie unten die passendste Branche.',
    changeSector: 'Branche wechseln',
    browse: 'Oder aus der Liste der Branchen wählen',
    tradesRequired: 'Wählen Sie mindestens Ihre Branche.',
    sourceQ: 'Wie haben Sie uns gefunden?',
    sourceLabels: { google: 'Google-Suche', ia: 'Künstliche Intelligenz', bouche_a_oreille: 'Empfehlung', reseaux_sociaux: 'Soziale Netzwerke', autre: 'Anderes' } as Record<Source, string>,
    sourcePh: 'Antwort auswählen',
    yourTrades: 'Ihre Berufe',
    sourceHint: 'Eine Antwort genügt.',
    sourceDetail: 'Genauer (optional)',
    sourceRequired: 'Wählen Sie eine Antwort.',
    logoQ: 'Ihre Offerten und Rechnungen',
    logoHint: 'Logo und Farbe, die auf Ihren Dokumenten erscheinen. Optional: Sie können diesen Schritt überspringen.',
    addLogo: 'Logo hinzufügen',
    changeLogo: 'Logo ändern',
    colorLabel: 'Farbe',
    addressQ: 'Wo befindet sich Ihr Unternehmen?',
    addressHint: 'Die Adresse steht auf Ihren Dokumenten und QR-Rechnungen.',
    street: 'Strasse und Nummer',
    npa: 'PLZ',
    locality: 'Ort',
    addressRequired: 'Geben Sie Strasse, PLZ und Ort an.',
    contactQ: 'Wie erreichen Sie Ihre Kunden?',
    contactHint: 'Erscheint auf Ihren Offerten und Rechnungen.',
    email: 'Geschäftliche E-Mail',
    phone: 'Telefon',
    website: 'Website (optional)',
    websiteHint: 'Damit lassen sich im nächsten Schritt die Farben Ihrer Website übernehmen.',
    contactRequired: 'Geben Sie E-Mail und Telefon an.',
    vatQ: 'Die MWST',
    vatHint: 'Damit die MWST auf Ihren Dokumenten stimmt.',
    vatRequired: 'Antworten Sie mit Ja oder Nein.',
    ideRequired: 'Geben Sie Ihre UID an (CHE-123.456.789).',
    recapQ: 'Stimmt alles?',
    recapHint: 'Sie können alles später unter Einstellungen › Unternehmen ändern.',
    edit: 'Ändern',
    rName: 'Unternehmen',
    rTrades: 'Berufe',
    rSource: 'Gefunden über',
    rLogo: 'Logo',
    rNoLogo: 'Noch kein Logo',
    rAddress: 'Adresse',
    rContact: 'Kontakt',
    rVat: 'MWST',
    rVatYes: 'MWST-pflichtig · {ide}',
    rVatNo: 'Nicht MWST-pflichtig',
    create: 'Weiter zu den Abos',
  },
  it: {
    back: 'Indietro',
    next: 'Continuare',
    skip: 'Saltare questo passo',
    nameQ: 'Come si chiama la sua azienda?',
    nameHint: 'Come comparirà su preventivi e fatture.',
    namePh: 'Es. Falegnameria Rochat Sagl',
    nameRequired: 'Indichi il nome dell’azienda.',
    tradesQ: 'Di cosa si occupa la sua azienda?',
    tradesHint: 'Cerchi il suo mestiere o sfogli i settori. Per aggiungerne un altro, cerchi di nuovo.',
    search: 'Cercare un mestiere (es. elettricista, fiduciaria, parrucchiere)',
    noMatch: 'Nessun mestiere corrisponde. Scelga qui sotto il settore più vicino.',
    changeSector: 'Cambiare settore',
    browse: 'Oppure scegliere dalla lista dei settori',
    tradesRequired: 'Scelga almeno il settore.',
    sourceQ: 'Come ci ha conosciuti?',
    sourceLabels: { google: 'Ricerca Google', ia: 'Intelligenza artificiale', bouche_a_oreille: 'Raccomandazione', reseaux_sociaux: 'Social network', autre: 'Altro' } as Record<Source, string>,
    sourcePh: 'Selezioni una risposta',
    yourTrades: 'I suoi mestieri',
    sourceHint: 'Basta una risposta.',
    sourceDetail: 'Precisare (facoltativo)',
    sourceRequired: 'Scelga una risposta.',
    logoQ: 'I suoi preventivi e fatture',
    logoHint: 'Il logo e il colore che compariranno sui documenti. Facoltativo: può saltare questo passo.',
    addLogo: 'Aggiungere il logo',
    changeLogo: 'Cambiare il logo',
    colorLabel: 'Colore',
    addressQ: 'Dove si trova la sua azienda?',
    addressHint: 'L’indirizzo compare sui documenti e sulle fatture QR.',
    street: 'Via e numero',
    npa: 'NPA',
    locality: 'Località',
    addressRequired: 'Indichi via, NPA e località.',
    contactQ: 'Come la contattano i clienti?',
    contactHint: 'Compare su preventivi e fatture.',
    email: 'E-mail professionale',
    phone: 'Telefono',
    website: 'Sito web (facoltativo)',
    websiteHint: 'Permette di riprendere i colori del suo sito al passo successivo.',
    contactRequired: 'Indichi e-mail e telefono.',
    vatQ: 'L’IVA',
    vatHint: 'Per calcolare l’IVA giusta sui documenti.',
    vatRequired: 'Risponda sì o no.',
    ideRequired: 'Indichi il numero IDI (CHE-123.456.789).',
    recapQ: 'È tutto giusto?',
    recapHint: 'Potrà modificare tutto in Impostazioni › Azienda.',
    edit: 'Modificare',
    rName: 'Azienda',
    rTrades: 'Mestieri',
    rSource: 'Ci ha conosciuti tramite',
    rLogo: 'Logo',
    rNoLogo: 'Ancora nessun logo',
    rAddress: 'Indirizzo',
    rContact: 'Contatto',
    rVat: 'IVA',
    rVatYes: 'Assoggettata · {ide}',
    rVatNo: 'Non assoggettata',
    create: 'Continuare verso i piani',
  },
};

function GoogleMark() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <Path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <Path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <Path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
    </Svg>
  );
}

// A small four-point star, for the AI assistants.
function AiMark() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Path fill="#252921" d="M12 1.5c.5 4.9 2.6 7.9 9.5 10.5-6.9 2.6-9 5.6-9.5 10.5-.5-4.9-2.6-7.9-9.5-10.5 6.9-2.6 9-5.6 9.5-10.5z" />
    </Svg>
  );
}

function SourceMark({ source }: { source: Source }) {
  if (source === 'google') return <GoogleMark />;
  if (source === 'ia') return <AiMark />;
  if (source === 'bouche_a_oreille') return <Feather name="users" size={17} color="#A65D36" />;
  if (source === 'autre') return <Feather name="more-horizontal" size={17} color={colors.textMuted} />;
  if (source === 'reseaux_sociaux') return <Feather name="share-2" size={17} color="#0A66C2" />;
  return null;
}

export default function CreateOrganizationScreen() {
  const { t } = useTranslation();
  const { createOrganization } = useAuth();
  const router = useRouter();
  const scrollRef = useRef<ScrollView>(null);
  // Set synchronously: a second tap before the re-render must not start a
  // second creation (the server also returns the same company, see
  // migration 20261215130000_create_organization_idempotent.sql).
  const creatingRef = useRef(false);
  const l = getAppLocale();
  const c = COPY[l === 'de' || l === 'it' ? l : 'fr'];

  const [step, setStep] = useState<Step>('name');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // Back to the recap after editing one answer from it.
  const [fromRecap, setFromRecap] = useState(false);

  const [name, setName] = useState('');
  const [sector, setSector] = useState<Sector | null>(null);
  const [specialties, setSpecialties] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [source, setSource] = useState<Source | null>(null);
  const [sourceDetail, setSourceDetail] = useState('');
  const [sourceOpen, setSourceOpen] = useState(false);
  // Sector unfolded in the list (no search).
  const [openSector, setOpenSector] = useState<string | null>(null);
  const [browse, setBrowse] = useState(false);
  // Locality filled from the NPA (replaced when the NPA changes).
  const [localityAuto, setLocalityAuto] = useState(true);
  const [logo, setLogo] = useState<{ uri: string; mimeType?: string | null } | null>(null);
  const [logoColors, setLogoColors] = useState<string[]>([]);
  const [color, setColor] = useState(DEFAULT_COLOR);
  const [website, setWebsite] = useState('');
  const [street, setStreet] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [locality, setLocality] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [vatLiable, setVatLiable] = useState<boolean | null>(null);
  const [ide, setIde] = useState('');

  const index = STEPS.indexOf(step);
  // Stepper: the company (name to VAT), then its documents (logo, colour).
  const companyCount = STEPS.indexOf('vat') + 1;
  const shellStep = index < companyCount ? 1 : 2;
  // Each question lengthens the bar of its part (company, then documents).
  const shellProgress = shellStep === 1 ? (index + 1) / companyCount : (index - companyCount + 1) / (STEPS.length - companyCount);

  function go(next: Step) {
    setError(null);
    setStep(next);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }

  function validate(s: Step): string | null {
    if (s === 'name' && !name.trim()) return c.nameRequired;
    if (s === 'trades' && !sector) return c.tradesRequired;
    if (s === 'source' && !source) return c.sourceRequired;
    if (s === 'address' && (!street.trim() || !postalCode.trim() || !locality.trim())) return c.addressRequired;
    if (s === 'contact' && (!email.trim() || !phone.trim())) return c.contactRequired;
    if (s === 'vat' && vatLiable === null) return c.vatRequired;
    if (s === 'vat' && vatLiable && !hasValidIde(ide)) return c.ideRequired;
    return null;
  }

  function next() {
    const problem = validate(step);
    if (problem) {
      setError(problem);
      return;
    }
    if (fromRecap) {
      setFromRecap(false);
      go('recap');
      return;
    }
    go(STEPS[index + 1]);
  }

  function back() {
    if (index === 0) router.replace('/(auth)/onboarding');
    else go(STEPS[index - 1]);
  }

  function edit(s: Step) {
    setFromRecap(true);
    go(s);
  }

  async function pickLogo() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({ quality: 0.8 });
    if (result.canceled || !result.assets?.length) return;
    const asset = result.assets[0];
    setLogo({ uri: asset.uri, mimeType: asset.mimeType });
    const suggested = await suggestBrandColorFromImage(asset.uri);
    if (suggested) {
      setLogoColors([suggested.toUpperCase()]);
      setColor(suggested.toUpperCase());
    }
  }

  // Trades matching the search, across sectors.
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const out: { sector: Sector; key: string; label: string }[] = [];
    for (const s of SECTORS) {
      const sectorName = String(t(`sectors.${s.key}` as any)).toLowerCase();
      for (const k of s.specialties) {
        const label = String(t(`specialties.${k}` as any));
        if (label.toLowerCase().includes(q) || sectorName.includes(q)) out.push({ sector: s, key: k, label });
      }
    }
    return out.slice(0, 12);
  }, [query, t]);

  // A trade is added by tapping it, removed with its cross; the company's
  // sector is the one of the first trade.
  function addTrade(s: Sector, key: string | null) {
    setQuery('');
    setOpenSector(null);
    setBrowse(false);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
    if (!key) {
      setSector(s);
      setSpecialties([]);
      return;
    }
    if (!sector || !specialties.length) setSector(s);
    setSpecialties((prev) => (prev.includes(key) ? prev : [...prev, key]));
  }

  function removeTrade(key: string | null) {
    const rest = key ? specialties.filter((k) => k !== key) : [];
    setSpecialties(rest);
    if (!rest.length) setSector(null);
  }

  async function create() {
    if (creatingRef.current) return;
    creatingRef.current = true;
    setError(null);
    setLoading(true);
    const workTerm = (sector && WORK_TERM_OF[sector.key]) ?? 'dossier';
    const { error: createError } = await createOrganization(
      name.trim(),
      sector?.label ?? null,
      workTerm,
      specialties,
      source ? { source, detail: sourceDetail.trim() || null } : null,
      async (orgId) => {
        const updates: Record<string, string | null> = {
          street: street.trim(),
          postal_code: postalCode.trim(),
          locality: locality.trim(),
          phone: phone.trim(),
          email: email.trim(),
          ide_number: ide.trim(),
        };
        if (website.trim()) updates.website = website.trim();
        if (HEX_COLOR_RE.test(color) && color.toLowerCase() !== DEFAULT_COLOR.toLowerCase()) updates.brand_color = color;
        if (logo) {
          const raw = assetFileInfo(logo);
          const { uri, ext, contentType } = await normalizeImageOrientation(logo.uri, raw.contentType);
          const { path } = await uploadToOrgBucket(orgId, `branding/logo-${Date.now()}.${ext}`, uri, contentType);
          if (path) updates.logo_url = path;
        }
        // Tried twice (a dropped connection must not lose the answers), then
        // without the colour, which is the only field a database rule can
        // refuse (organizations_branding_requires_plan).
        const write = (u: Record<string, string | null>) => supabase.from('organizations').update(u).eq('id', orgId);
        let { error: profileError } = await write(updates);
        if (profileError) ({ error: profileError } = await write(updates));
        if (profileError && updates.brand_color) {
          const { brand_color: _color, ...rest } = updates;
          ({ error: profileError } = await write(rest));
        }
        if (profileError) console.error('[onboarding] profile not saved:', profileError.message);
        // Separate write: VAT registration (grant from migration 20261002090000).
        if (vatLiable !== null) {
          const { error: vatError } = await supabase.from('organizations').update({ vat_liable: vatLiable }).eq('id', orgId);
          if (vatError) await supabase.from('organizations').update({ vat_liable: vatLiable }).eq('id', orgId);
        }
      },
    );
    setLoading(false);
    creatingRef.current = false;
    if (createError) setError(createError);
    // The root layout now shows the plans (organization set, no plan yet).
  }

  const tradeNames = specialties.map((k) => String(t(`specialties.${k}` as any)));

  return (
    <OnboardingShell ref={scrollRef} step={shellStep} progress={shellProgress} contentContainerStyle={styles.container}>
      <Pressable onPress={back} style={[styles.backLink, { marginBottom: spacing.lg }]} hitSlop={8}>
        <Feather name="arrow-left" size={16} color={colors.textMuted} />
        <Text style={styles.backLinkText}>{c.back}</Text>
      </Pressable>

      {step === 'name' ? (
        <>
          <Text style={styles.title}>{c.nameQ}</Text>
          <Text style={styles.subtitle}>{c.nameHint}</Text>
          <TextInput value={name} onChangeText={setName} placeholder={c.namePh} placeholderTextColor={colors.textMuted} autoFocus onSubmitEditing={next} style={styles.bigInput} />
        </>
      ) : null}

      {step === 'trades' ? (
        <>
          <Text style={styles.title}>{c.tradesQ}</Text>
          <Text style={styles.subtitle}>{c.tradesHint}</Text>

          {sector ? (
            <View style={{ marginBottom: spacing.md }}>
              <Text style={styles.label}>{c.yourTrades}</Text>
              <View style={styles.chips}>
                {(specialties.length ? specialties : [null]).map((k) => (
                  <View key={k ?? 'sector'} style={[styles.chip, styles.chipOn]}>
                    <Text style={[styles.chipText, styles.chipTextOn]}>{k ? t(`specialties.${k}` as any) : t(`sectors.${sector.key}` as any)}</Text>
                    <Pressable onPress={() => removeTrade(k)} hitSlop={8}>
                      <Feather name="x" size={14} color={colors.primary} />
                    </Pressable>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          <View style={styles.search}>
            <Feather name="search" size={16} color={colors.textMuted} />
            <TextInput value={query} onChangeText={setQuery} placeholder={c.search} placeholderTextColor={colors.textMuted} style={styles.searchInput} />
            {query ? (
              <Pressable onPress={() => setQuery('')} hitSlop={8}>
                <Feather name="x" size={16} color={colors.textMuted} />
              </Pressable>
            ) : null}
          </View>

          {query.trim() ? (
            matches.filter((m) => !specialties.includes(m.key)).length ? (
              <View style={styles.list}>
                {matches
                  .filter((m) => !specialties.includes(m.key))
                  .map((m) => (
                    <Pressable key={`${m.sector.key}-${m.key}`} onPress={() => addTrade(m.sector, m.key)} style={({ hovered }: any) => [styles.row, hovered && styles.rowOn]}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowText}>{m.label}</Text>
                        <Text style={styles.rowSub}>{t(`sectors.${m.sector.key}` as any)}</Text>
                      </View>
                      <Feather name="plus" size={16} color={colors.primary} />
                    </Pressable>
                  ))}
              </View>
            ) : (
              <Text style={styles.hint}>{c.noMatch}</Text>
            )
          ) : null}

          {!query.trim() && sector && !browse ? (
            <Pressable onPress={() => setBrowse(true)} hitSlop={8} style={{ alignSelf: 'flex-start' }}>
              <Text style={styles.link}>{c.browse}</Text>
            </Pressable>
          ) : null}

          {(!query.trim() && (!sector || browse)) || (query.trim() && !matches.length) ? (
            <View style={[styles.list, query.trim() ? { marginTop: spacing.sm } : null]}>
              {SECTORS.map((s) => {
                const open = openSector === s.key;
                return (
                  <View key={s.key}>
                    <Pressable
                      onPress={() => (s.specialties.length ? setOpenSector(open ? null : s.key) : addTrade(s, null))}
                      style={({ hovered }: any) => [styles.row, (open || hovered) && styles.rowOn]}
                    >
                      <Text style={[styles.rowText, { flex: 1, fontWeight: open ? '600' : '400' }]}>{t(`sectors.${s.key}` as any)}</Text>
                      <Feather name={s.specialties.length ? (open ? 'chevron-up' : 'chevron-down') : 'plus'} size={16} color={colors.textMuted} />
                    </Pressable>
                    {open
                      ? s.specialties
                          .filter((k) => !specialties.includes(k))
                          .map((k) => (
                            <Pressable key={k} onPress={() => addTrade(s, k)} style={({ hovered }: any) => [styles.row, styles.subRow, hovered && styles.rowOn]}>
                              <Text style={[styles.rowText, { flex: 1 }]}>{t(`specialties.${k}` as any)}</Text>
                              <Feather name="plus" size={16} color={colors.primary} />
                            </Pressable>
                          ))
                      : null}
                  </View>
                );
              })}
            </View>
          ) : null}
        </>
      ) : null}

      {step === 'source' ? (
        <>
          <Text style={styles.title}>{c.sourceQ}</Text>
          <Text style={styles.subtitle}>{c.sourceHint}</Text>
          <Pressable onPress={() => setSourceOpen((o) => !o)} style={[styles.select, sourceOpen && styles.selectOpen]}>
            {source ? (
              <>
                <View style={styles.markBox}>
                  <SourceMark source={source} />
                </View>
                <Text style={[styles.rowText, { flex: 1 }]}>{c.sourceLabels[source]}</Text>
              </>
            ) : (
              <Text style={[styles.rowText, { flex: 1, color: colors.textMuted }]}>{c.sourcePh}</Text>
            )}
            <Feather name={sourceOpen ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textMuted} />
          </Pressable>
          {sourceOpen ? (
            <View style={[styles.list, styles.menu]}>
              {SOURCES.map((key) => (
                <Pressable
                  key={key}
                  onPress={() => {
                    setSource(key);
                    setSourceOpen(false);
                    setError(null);
                  }}
                  style={({ hovered }: any) => [styles.row, (source === key || hovered) && styles.rowOn]}
                >
                  <View style={styles.markBox}>
                    <SourceMark source={key} />
                  </View>
                  <Text style={[styles.rowText, { flex: 1 }]}>{c.sourceLabels[key]}</Text>
                  {source === key ? <Feather name="check" size={16} color={colors.primary} /> : null}
                </Pressable>
              ))}
            </View>
          ) : null}
          {!sourceOpen && (source === 'autre' || source === 'reseaux_sociaux') ? (
            <View style={{ marginTop: spacing.md }}>
              <Field label={c.sourceDetail} value={sourceDetail} onChangeText={setSourceDetail} placeholder={c.sourceDetail} />
            </View>
          ) : null}
        </>
      ) : null}

      {step === 'logo' ? (
        <>
          <Text style={styles.title}>{c.logoQ}</Text>
          <Text style={styles.subtitle}>{c.logoHint}</Text>
          <View style={styles.logoRow}>
            <Pressable onPress={pickLogo} style={styles.logoBox}>
              {logo ? <Image source={{ uri: logo.uri }} style={{ width: '100%', height: '100%' }} resizeMode="contain" /> : <Feather name="image" size={22} color={colors.textMuted} />}
            </Pressable>
            <Button title={logo ? c.changeLogo : c.addLogo} variant="secondary" icon="upload" onPress={pickLogo} />
          </View>
          <Text style={[styles.label, { marginTop: spacing.lg }]}>{c.colorLabel}</Text>
          <BrandColorPicker value={color} onChange={setColor} website={website} logoColors={logoColors} companyName={name.trim()} onAddWebsite={(siteUrl) => setWebsite(siteUrl)} />
        </>
      ) : null}

      {step === 'address' ? (
        <>
          <Text style={styles.title}>{c.addressQ}</Text>
          <Text style={styles.subtitle}>{c.addressHint}</Text>
          <SwissAddressField
            label={c.street}
            value={street}
            onChangeText={setStreet}
            onSelectAddress={(a) => {
              setStreet(a.street);
              setPostalCode(a.postalCode);
              setLocality(a.locality);
            }}
            placeholder="Rue du Lac 14"
          />
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <View style={{ width: 110 }}>
              <Field
                label={c.npa}
                value={postalCode}
                onChangeText={(v) => {
                  setPostalCode(v);
                  const match = localityForNpa(v);
                  if (match && (localityAuto || !locality.trim())) {
                    setLocality(match);
                    setLocalityAuto(true);
                  }
                }}
                keyboardType="number-pad"
                placeholder="1800"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label={c.locality}
                value={locality}
                onChangeText={(v) => {
                  setLocality(v);
                  setLocalityAuto(false);
                }}
                placeholder="Vevey"
              />
            </View>
          </View>
        </>
      ) : null}

      {step === 'contact' ? (
        <>
          <Text style={styles.title}>{c.contactQ}</Text>
          <Text style={styles.subtitle}>{c.contactHint}</Text>
          <Field label={c.email} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" placeholder="info@entreprise.ch" />
          <Field label={c.phone} value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+41 21 000 00 00" />
          <Field label={c.website} value={website} onChangeText={setWebsite} keyboardType="url" autoCapitalize="none" placeholder="www.entreprise.ch" />
          <Text style={styles.hint}>{c.websiteHint}</Text>
        </>
      ) : null}

      {step === 'vat' ? (
        <>
          <Text style={styles.title}>{c.vatQ}</Text>
          <Text style={styles.subtitle}>{c.vatHint}</Text>
          <VatQuestion
            liable={vatLiable}
            onLiableChange={(v) => {
              setVatLiable(v);
              // « Non »: nothing more to ask.
              if (!v) {
                setError(null);
                if (fromRecap) {
                  setFromRecap(false);
                  go('recap');
                } else go('logo');
              }
            }}
            ide={ide}
            onIdeChange={setIde}
          />
        </>
      ) : null}

      {step === 'recap' ? (
        <>
          <Text style={styles.title}>{c.recapQ}</Text>
          <Text style={styles.subtitle}>{c.recapHint}</Text>
          <View style={styles.recap}>
            <RecapRow label={c.rName} value={name.trim()} onEdit={() => edit('name')} editLabel={c.edit} />
            <RecapRow label={c.rTrades} value={[sector ? String(t(`sectors.${sector.key}` as any)) : '', tradeNames.join(', ')].filter(Boolean).join(' · ')} onEdit={() => edit('trades')} editLabel={c.edit} />
            <RecapRow label={c.rSource} value={source ? c.sourceLabels[source] : ''} onEdit={() => edit('source')} editLabel={c.edit} />
            <RecapRow
              label={c.rLogo}
              value={logo ? '' : c.rNoLogo}
              onEdit={() => edit('logo')}
              editLabel={c.edit}
              extra={
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  {logo ? <Image source={{ uri: logo.uri }} style={{ width: 56, height: 28 }} resizeMode="contain" /> : null}
                  <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: HEX_COLOR_RE.test(color) ? color : DEFAULT_COLOR }} />
                </View>
              }
            />
            <RecapRow label={c.rAddress} value={`${street.trim()}, ${postalCode.trim()} ${locality.trim()}`} onEdit={() => edit('address')} editLabel={c.edit} />
            <RecapRow label={c.rContact} value={[email.trim(), phone.trim(), website.trim()].filter(Boolean).join(' · ')} onEdit={() => edit('contact')} editLabel={c.edit} />
            <RecapRow label={c.rVat} value={vatLiable ? c.rVatYes.replace('{ide}', ide.trim()) : c.rVatNo} onEdit={() => edit('vat')} editLabel={c.edit} last />
          </View>
        </>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {step === 'recap' ? (
        <Button title={c.create} onPress={create} loading={loading} icon="arrow-right" style={{ marginTop: spacing.xl }} />
      ) : (
        <View style={styles.footer}>
          {step === 'logo' && !fromRecap ? (
            <Pressable onPress={() => go('recap')} hitSlop={8}>
              <Text style={styles.skip}>{c.skip}</Text>
            </Pressable>
          ) : (
            <View />
          )}
          <Button title={c.next} onPress={next} icon="arrow-right" />
        </View>
      )}
    </OnboardingShell>
  );
}

function RecapRow({ label, value, onEdit, editLabel, extra, last }: { label: string; value: string; onEdit: () => void; editLabel: string; extra?: React.ReactNode; last?: boolean }) {
  return (
    <View style={[styles.recapRow, last && { borderBottomWidth: 0 }]}>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={styles.recapLabel}>{label}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {extra}
          {value ? <Text style={styles.recapValue}>{value}</Text> : null}
        </View>
      </View>
      <Pressable onPress={onEdit} hitSlop={8}>
        <Text style={styles.link}>{editLabel}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  // Centred on the screen, not stuck to the top.
  container: { flexGrow: 1, maxWidth: 560, width: '100%', alignSelf: 'center', justifyContent: 'center', paddingBottom: spacing.xxxl },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  backLink: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  backLinkText: { fontSize: fontSize.sm, color: colors.textMuted, fontWeight: '600' },
  counter: { fontSize: fontSize.xs, color: colors.textMuted, fontWeight: '600' },
  progress: { height: 3, borderRadius: 2, backgroundColor: colors.border, overflow: 'hidden', marginBottom: spacing.xl },
  progressFill: { height: 3, backgroundColor: site.copper },
  title: { ...sans, fontSize: 30, lineHeight: 36, fontWeight: '400', letterSpacing: -1, color: site.ink },
  subtitle: { ...sans, fontSize: 14, lineHeight: 21, color: site.muted, marginTop: spacing.xs, marginBottom: spacing.lg },
  label: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text, marginBottom: spacing.sm },
  bigInput: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    fontSize: 18,
    color: colors.text,
    ...(Platform.OS === 'web' ? ({ outlineColor: colors.primary } as any) : {}),
  },
  search: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md, backgroundColor: colors.surface, marginBottom: spacing.md },
  searchInput: { flex: 1, paddingVertical: 12, fontSize: fontSize.md, color: colors.text, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {}) },
  list: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surface, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: colors.border },
  rowOn: { backgroundColor: colors.surfaceAlt },
  rowText: { fontSize: fontSize.md, color: colors.text },
  rowSub: { fontSize: fontSize.xs, color: colors.textMuted, marginTop: 2 },
  markBox: { width: 46, alignItems: 'flex-start' },
  subRow: { paddingLeft: spacing.xl, backgroundColor: colors.bg },
  select: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surface, paddingHorizontal: spacing.md, paddingVertical: 14 },
  selectOpen: { borderColor: colors.primary },
  menu: { marginTop: spacing.xs },
  check: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.primary },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
  sectorHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectorName: { fontSize: fontSize.md, fontWeight: '700', color: colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: spacing.md, paddingVertical: 8, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipOn: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  chipText: { fontSize: fontSize.sm, color: colors.text },
  chipTextOn: { color: colors.primary, fontWeight: '600' },
  link: { fontSize: fontSize.sm, color: colors.primary, fontWeight: '600' },
  hint: { fontSize: fontSize.sm, color: colors.textMuted, marginBottom: spacing.md },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  logoBox: { width: 140, height: 76, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed', backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', padding: 8 },
  recap: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surface, paddingHorizontal: spacing.md },
  recapRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: colors.border },
  recapLabel: { fontSize: fontSize.xs, color: colors.textMuted, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.6 },
  recapValue: { fontSize: fontSize.md, color: colors.text },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.xl },
  skip: { fontSize: fontSize.sm, color: colors.textMuted, fontWeight: '600', textDecorationLine: 'underline' },
  error: { color: colors.danger, fontSize: fontSize.sm, marginTop: spacing.md },
});
