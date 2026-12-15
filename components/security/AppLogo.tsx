import { StyleSheet, View } from 'react-native';
import { DataSvgImage } from '../brand/DataSvgImage';
import { Feather } from '@expo/vector-icons';
import { colors } from '../../lib/theme';
import { authApp, type AuthAppId } from '../../lib/security/apps';

// An authenticator app's logo on a white rounded tile, like an app icon.
export function AppLogo({ app, size }: { app: AuthAppId; size: number }) {
  const a = authApp(app);
  return (
    <View style={[styles.box, { width: size, height: size, borderRadius: size * 0.26 }]}>
      {a.logo ? (
        <DataSvgImage uri={a.logo} width={size * 0.58} height={size * 0.58} />
      ) : (
        <Feather name="key" size={size * 0.42} color={colors.textMuted} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
});
