import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useAuth } from '../../lib/auth-context';
import { supabase } from '../../lib/supabase';
import { AuthField, AuthHeading, AuthLayout, AuthNote, AuthSubmit, authStyles } from '../../components/site/AuthLayout';
import { siteHomeHref } from '../../lib/appHost';
import { listTotpFactors, verifyTotp } from '../../lib/security/api';
import { securityCopy } from '../../lib/security/copy';

// Second step of the sign-in for an account protected by an authenticator
// app (app/_layout.tsx sends here while auth-context's mfaPending is true).
// Once the code is verified the session is at level aal2, mfaPending turns
// false and the root layout carries on to the app.
export default function MfaScreen() {
  const c = securityCopy();
  const { signOut } = useAuth();
  const [code, setCode] = useState('');
  const [factorId, setFactorId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    listTotpFactors().then((f) => setFactorId(f[0]?.id ?? null));
  }, []);

  async function submit() {
    if (loading || !factorId) return;
    const digits = code.replace(/\D/g, '');
    if (digits.length !== 6) {
      setError(c.wrongCode);
      return;
    }
    setLoading(true);
    setError(null);
    const { error: err } = await verifyTotp(factorId, digits);
    if (err) {
      setLoading(false);
      setError(c.wrongCode);
      setCode('');
      return;
    }
    // The new aal2 session reaches auth-context through onAuthStateChange;
    // refresh to be sure it is picked up at once.
    await supabase.auth.refreshSession();
    setLoading(false);
  }

  return (
    <AuthLayout backHref={siteHomeHref()}>
      <AuthHeading eyebrow={c.mfaEyebrow} title={c.mfaTitle} text={c.mfaText} />
      <AuthField
        label={c.codeLabel}
        value={code}
        onChangeText={(v: string) => setCode(v.replace(/[^\d ]/g, '').slice(0, 7))}
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        placeholder="123 456"
        returnKeyType="go"
        onSubmitEditing={submit}
        autoFocus
      />
      {error ? <AuthNote tone="error">{error}</AuthNote> : null}
      <AuthSubmit label={c.confirm} onPress={submit} loading={loading} />
      <View style={{ gap: 14, marginTop: 6 }}>
        <Pressable onPress={() => signOut()} accessibilityRole="button">
          <Text style={authStyles.smallLink}>{c.otherAccount}</Text>
        </Pressable>
        <Text style={[authStyles.smallLink, { opacity: 0.75 }]}>{c.lost}</Text>
      </View>
    </AuthLayout>
  );
}
