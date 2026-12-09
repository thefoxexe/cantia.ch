import { getAppLocale } from '../translations';
import { APP_LOGOS } from './appLogos';

// Authenticator apps offered in Compte > Sécurité. Any app that reads a
// standard TOTP QR code works; these are the common ones, with where to get
// them and what to tap. The chosen app's id is kept in the factor's name
// ("google · 2026-12-09T10:00") so Cantia can show its logo afterwards.

export type AuthAppId = 'google' | 'microsoft' | 'apple' | 'onepassword' | 'authy' | 'other';

type L = { fr: string; de: string; it: string };

interface AuthApp {
  id: AuthAppId;
  name: string;
  logo: string | null;
  ios?: string;
  android?: string;
  builtIn?: boolean;
  howTo: L;
}

export const AUTH_APPS: AuthApp[] = [
  {
    id: 'google',
    name: 'Google Authenticator',
    logo: APP_LOGOS.google,
    ios: 'https://apps.apple.com/app/google-authenticator/id388497605',
    android: 'https://play.google.com/store/apps/details?id=com.google.android.apps.authenticator2',
    howTo: {
      fr: 'Ouvrez Google Authenticator, touchez + puis « Scanner un code QR ».',
      de: 'Öffnen Sie Google Authenticator, tippen Sie auf + und dann auf «QR-Code scannen».',
      it: 'Aprite Google Authenticator, toccate + e poi «Scansiona un codice QR».',
    },
  },
  {
    id: 'microsoft',
    name: 'Microsoft Authenticator',
    logo: APP_LOGOS.microsoft,
    ios: 'https://apps.apple.com/app/microsoft-authenticator/id983156458',
    android: 'https://play.google.com/store/apps/details?id=com.azure.authenticator',
    howTo: {
      fr: 'Ouvrez Microsoft Authenticator, touchez + puis « Autre compte » et scannez le code.',
      de: 'Öffnen Sie Microsoft Authenticator, tippen Sie auf + und dann auf «Anderes Konto» und scannen Sie den Code.',
      it: 'Aprite Microsoft Authenticator, toccate + e poi «Altro account» e scansionate il codice.',
    },
  },
  {
    id: 'apple',
    name: 'Apple Mots de passe',
    logo: APP_LOGOS.apple,
    builtIn: true,
    howTo: {
      fr: 'Ouvrez l’app Mots de passe de votre iPhone, choisissez « Codes », touchez + et scannez le code.',
      de: 'Öffnen Sie die App Passwörter auf Ihrem iPhone, wählen Sie «Codes», tippen Sie auf + und scannen Sie den Code.',
      it: 'Aprite l’app Password del vostro iPhone, scegliete «Codici», toccate + e scansionate il codice.',
    },
  },
  {
    id: 'onepassword',
    name: '1Password',
    logo: APP_LOGOS.onepassword,
    ios: 'https://apps.apple.com/app/1password-password-manager/id1511601750',
    android: 'https://play.google.com/store/apps/details?id=com.onepassword.android',
    howTo: {
      fr: 'Dans 1Password, ouvrez votre identifiant Cantia, ajoutez un champ « Code à usage unique » et scannez le code.',
      de: 'Öffnen Sie in 1Password Ihr Cantia-Login, fügen Sie ein Feld «Einmalpasswort» hinzu und scannen Sie den Code.',
      it: 'In 1Password aprite il vostro login Cantia, aggiungete un campo «Password monouso» e scansionate il codice.',
    },
  },
  {
    id: 'authy',
    name: 'Authy',
    logo: APP_LOGOS.authy,
    ios: 'https://apps.apple.com/app/twilio-authy/id494168017',
    android: 'https://play.google.com/store/apps/details?id=com.authy.authy',
    howTo: {
      fr: 'Ouvrez Authy, touchez + puis « Scanner le code QR ».',
      de: 'Öffnen Sie Authy, tippen Sie auf + und dann auf «QR-Code scannen».',
      it: 'Aprite Authy, toccate + e poi «Scansiona codice QR».',
    },
  },
  {
    id: 'other',
    name: '',
    logo: null,
    howTo: {
      fr: 'Dans votre application, ajoutez un compte et scannez le code.',
      de: 'Fügen Sie in Ihrer App ein Konto hinzu und scannen Sie den Code.',
      it: 'Nella vostra app aggiungete un account e scansionate il codice.',
    },
  },
];

const APPLE_NAME: L = { fr: 'Apple Mots de passe', de: 'Apple Passwörter', it: 'Apple Password' };

export function authApp(id: string | null | undefined): AuthApp {
  return AUTH_APPS.find((a) => a.id === id) ?? AUTH_APPS[AUTH_APPS.length - 1];
}

export function authAppName(app: AuthApp, otherLabel: string): string {
  if (app.id === 'apple') return APPLE_NAME[getAppLocale() as keyof L] ?? APPLE_NAME.fr;
  return app.name || otherLabel;
}

export function authAppHowTo(app: AuthApp): string {
  return app.howTo[getAppLocale() as keyof L] ?? app.howTo.fr;
}

// The app id saved in the factor's friendly name, if any.
export function appIdFromFactorName(name: string | null | undefined): AuthAppId {
  const id = (name ?? '').split(' ')[0];
  return AUTH_APPS.some((a) => a.id === id) ? (id as AuthAppId) : 'other';
}
