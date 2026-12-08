import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { PageHeader, AppScreen } from '../../components/ui';
import { contactHref, helpHref } from '../../lib/appHost';
import { colors, fontSize, radius, spacing } from '../../lib/theme';
import { getAppLocale, type AppLocale } from '../../lib/translations';

type IconName = keyof typeof Feather.glyphMap;

// Support page, opened from the avatar menu and the desktop sidebar. No
// live chat here on purpose: Tidio only loads on the marketing site's own
// /contact page (the form card leads there).

const SUPPORT_PHONE = '+41784501457';
const SUPPORT_PHONE_DISPLAY = '+41 78 450 14 57';
const SUPPORT_EMAIL = 'info@cantia.ch';

const COPY: Record<AppLocale, { header: string; lead: string; phone: string; phoneHint: string; email: string; emailHint: string; form: string; formHint: string; help: string; helpHint: string }> = {
  fr: {
    header: 'Contacter le support',
    lead: 'Une question, un souci ou une idée ? L’équipe Cantia vous répond directement, en français, en allemand ou en italien.',
    phone: 'Appeler',
    phoneHint: SUPPORT_PHONE_DISPLAY,
    email: 'Écrire un e-mail',
    emailHint: `${SUPPORT_EMAIL}, on vous répond directement.`,
    form: 'Formulaire et chat',
    formHint: 'Sur notre page contact, avec le chat en direct.',
    help: 'Centre d’aide',
    helpHint: 'Les réponses aux questions les plus fréquentes, pas à pas.',
  },
  de: {
    header: 'Support kontaktieren',
    lead: 'Eine Frage, ein Problem oder eine Idee? Das Cantia-Team antwortet Ihnen direkt, auf Deutsch, Französisch oder Italienisch.',
    phone: 'Anrufen',
    phoneHint: SUPPORT_PHONE_DISPLAY,
    email: 'E-Mail schreiben',
    emailHint: `${SUPPORT_EMAIL}, wir antworten Ihnen direkt.`,
    form: 'Formular und Chat',
    formHint: 'Auf unserer Kontaktseite, mit Live-Chat.',
    help: 'Hilfe-Center',
    helpHint: 'Antworten auf die häufigsten Fragen, Schritt für Schritt.',
  },
  it: {
    header: 'Contattare il supporto',
    lead: 'Una domanda, un problema o un’idea? Il team Cantia vi risponde direttamente, in italiano, francese o tedesco.',
    phone: 'Chiamare',
    phoneHint: SUPPORT_PHONE_DISPLAY,
    email: 'Scrivere un’e-mail',
    emailHint: `${SUPPORT_EMAIL}, vi rispondiamo direttamente.`,
    form: 'Modulo e chat',
    formHint: 'Sulla nostra pagina contatti, con la chat dal vivo.',
    help: 'Centro assistenza',
    helpHint: 'Le risposte alle domande più frequenti, passo dopo passo.',
  },
};

export default function SupportScreen() {
  const c = COPY[getAppLocale()] ?? COPY.fr;
  const options: { icon: IconName; title: string; hint: string; url: string }[] = [
    { icon: 'phone', title: c.phone, hint: c.phoneHint, url: `tel:${SUPPORT_PHONE}` },
    { icon: 'mail', title: c.email, hint: c.emailHint, url: `mailto:${SUPPORT_EMAIL}` },
    { icon: 'message-circle', title: c.form, hint: c.formHint, url: contactHref() },
    { icon: 'book-open', title: c.help, hint: c.helpHint, url: helpHref() },
  ];

  return (
    <AppScreen>
      <PageHeader title={c.header} backTo="/(app)/compte" />
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.lead}>{c.lead}</Text>
        <View style={styles.list}>
          {options.map((o) => (
            <Pressable
              key={o.icon}
              onPress={() => Linking.openURL(o.url).catch(() => {})}
              style={({ hovered }: any) => [styles.option, hovered && styles.optionHover]}
              accessibilityRole="link"
            >
              <View style={styles.icon}>
                <Feather name={o.icon} size={18} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{o.title}</Text>
                <Text style={styles.hint}>{o.hint}</Text>
              </View>
              <Feather name="chevron-right" size={18} color={colors.textMuted} />
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, paddingBottom: spacing.xxl * 3, maxWidth: 640, width: '100%', alignSelf: 'center' },
  lead: { fontSize: fontSize.sm, color: colors.textMuted, lineHeight: 20, marginBottom: spacing.xl },
  list: { gap: spacing.sm },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  optionHover: { borderColor: colors.primary },
  icon: { width: 38, height: 38, borderRadius: radius.md, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: fontSize.md, fontWeight: '700', color: colors.text },
  hint: { fontSize: fontSize.sm, color: colors.textMuted, marginTop: 2 },
});
