import { StyleSheet, View } from 'react-native';
import { Field } from './ui';
import { SwissAddressField } from './SwissAddressField';
import { localityForNpa } from '../lib/swissPostalCodes';
import { spacing } from '../lib/theme';
import { useTranslation } from '../lib/translations';
import type { AddressParts } from '../lib/clientAddress';

// Client address as three fields: street and number (with the Swiss address
// search), then NPA and locality side by side. Typing a known NPA fills the
// locality while it is still empty.
export function ClientAddressFields({ value, onChange }: { value: AddressParts; onChange: (next: AddressParts) => void }) {
  const { t } = useTranslation();
  return (
    <View>
      <SwissAddressField
        label={t('newClient.streetLabel')}
        value={value.street}
        onChangeText={(street) => onChange({ ...value, street })}
        onSelectAddress={(addr) => onChange({ street: addr.street, postalCode: addr.postalCode, locality: addr.locality })}
        placeholder={t('newClient.streetPlaceholder')}
      />
      <View style={styles.row}>
        <View style={styles.npa}>
          <Field
            label={t('newClient.npaLabel')}
            value={value.postalCode}
            onChangeText={(postalCode) => {
              const match = localityForNpa(postalCode);
              onChange({ ...value, postalCode, locality: match && !value.locality.trim() ? match : value.locality });
            }}
            keyboardType="number-pad"
            maxLength={4}
            placeholder="1000"
          />
        </View>
        <View style={styles.locality}>
          <Field
            label={t('newClient.localityLabel')}
            value={value.locality}
            onChangeText={(locality) => onChange({ ...value, locality })}
            placeholder="Lausanne"
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.md },
  npa: { width: 100 },
  locality: { flex: 1 },
});
