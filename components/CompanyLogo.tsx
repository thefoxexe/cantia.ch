import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../lib/auth-context';
import { supabase } from '../lib/supabase';
import { getSignedUrl, uploadToOrgBucket } from '../lib/api/storage';
import { assetFileInfo, normalizeImageOrientation } from '../lib/imageAsset';
import { showSavedCheckmark } from './SaveConfirmation';
import { Button } from './ui';
import { useTranslation } from '../lib/translations';
import { colors, fontSize, radius, spacing } from '../lib/theme';

// The company logo, part of its identity (Paramètres › Entreprise). Saved at
// once when chosen, like before on the documents page; the documents page
// only shows it and decides where it sits.
export function CompanyLogo({ editable }: { editable: boolean }) {
  const { t } = useTranslation();
  const { organization, refreshOrganization } = useAuth();
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    if (organization?.logo_url) getSignedUrl(organization.logo_url).then((u) => alive && setUrl(u));
    else setUrl(null);
    return () => {
      alive = false;
    };
  }, [organization?.logo_url]);

  async function pick() {
    if (!organization || !editable || busy) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({ quality: 0.8 });
    if (result.canceled || !result.assets?.length) return;
    setBusy(true);
    try {
      const asset = result.assets[0];
      const raw = assetFileInfo(asset);
      const { uri, ext, contentType } = await normalizeImageOrientation(asset.uri, raw.contentType);
      const { path } = await uploadToOrgBucket(organization.id, `branding/logo-${Date.now()}.${ext}`, uri, contentType);
      if (path) {
        await supabase.from('organizations').update({ logo_url: path }).eq('id', organization.id);
        await refreshOrganization();
        showSavedCheckmark();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <View>
      <Text style={styles.label}>{t('entreprise.logoTitle')}</Text>
      <View style={styles.row}>
        <Pressable onPress={pick} disabled={!editable} style={styles.preview}>
          {url ? <Image source={{ uri: url }} style={styles.img} resizeMode="contain" /> : <Feather name="image" size={18} color={colors.textMuted} />}
        </Pressable>
        <View style={{ flex: 1, minWidth: 160, gap: spacing.xs }}>
          {editable ? (
            <View style={{ alignSelf: 'flex-start' }}>
              <Button title={url ? t('apparence.changeLogo') : t('apparence.chooseLogo')} variant="secondary" icon="upload" onPress={pick} loading={busy} />
            </View>
          ) : null}
          <Text style={styles.hint}>{t('entreprise.logoHint')}</Text>
        </View>
      </View>
      <Text style={styles.hint}>{t('apparence.logoFormatHint')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text, marginBottom: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flexWrap: 'wrap', marginBottom: spacing.xs },
  preview: {
    width: 120,
    height: 64,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
  },
  img: { width: '100%', height: '100%' },
  hint: { fontSize: fontSize.xs, color: colors.textMuted, lineHeight: 17 },
});
