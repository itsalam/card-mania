// Address entry for saved shipping addresses (ITS-151). Canada only: a province picker and a
// postal code that formats itself as it's typed.
import { AddressDraft, DraftErrors, formatPostalCode, PROVINCES } from '@/client/addresses'
import { TextField } from '@/components/ui/input/base-input'
import { Text } from '@/components/ui/text/base-text'
import { Pressable, StyleSheet, View } from 'react-native'
import { Colors } from 'react-native-ui-lib'

export function AddressForm({
  value,
  onChange,
  errors,
}: {
  value: AddressDraft
  onChange: (next: AddressDraft) => void
  /** Shown once the user has tried to save. */
  errors: DraftErrors
}) {
  const set = <K extends keyof AddressDraft>(key: K, v: AddressDraft[K]) =>
    onChange({ ...value, [key]: v })

  return (
    <View style={styles.container}>
      <Field error={errors.recipient_name}>
        <TextField
          placeholder="Full name"
          value={value.recipient_name}
          onChangeText={(v) => set('recipient_name', v)}
          autoCapitalize="words"
          autoComplete="name"
          textContentType="name"
          floatingPlaceholder
        />
      </Field>
      <Field error={errors.line1}>
        <TextField
          placeholder="Street address"
          value={value.line1}
          onChangeText={(v) => set('line1', v)}
          autoCapitalize="words"
          autoComplete="address-line1"
          textContentType="streetAddressLine1"
          floatingPlaceholder
        />
      </Field>
      <Field>
        <TextField
          placeholder="Apt, suite or unit (optional)"
          value={value.line2}
          onChangeText={(v) => set('line2', v)}
          autoCapitalize="words"
          autoComplete="address-line2"
          textContentType="streetAddressLine2"
          floatingPlaceholder
        />
      </Field>
      <View style={styles.row}>
        <View style={styles.flex3}>
          <Field error={errors.city}>
            <TextField
              placeholder="City"
              value={value.city}
              onChangeText={(v) => set('city', v)}
              autoCapitalize="words"
              textContentType="addressCity"
              floatingPlaceholder
            />
          </Field>
        </View>
        <View style={styles.flex2}>
          <Field error={errors.postal_code}>
            <TextField
              placeholder="Postal code"
              value={value.postal_code}
              onChangeText={(v) => set('postal_code', formatPostalCode(v))}
              autoCapitalize="characters"
              autoCorrect={false}
              autoComplete="postal-code"
              textContentType="postalCode"
              maxLength={7}
              floatingPlaceholder
            />
          </Field>
        </View>
      </View>

      <Field error={errors.province}>
        <Text variant="small" style={{ color: Colors.$textNeutral }}>
          Province or territory
        </Text>
        <View style={styles.chips} accessibilityRole="radiogroup">
          {PROVINCES.map((p) => {
            const active = value.province === p.code
            return (
              <Pressable
                key={p.code}
                onPress={() => set('province', p.code)}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                accessibilityLabel={p.name}
                style={[
                  styles.chip,
                  {
                    borderColor: active
                      ? Colors.rgba(Colors.$backgroundPrimaryHeavy, 0.6)
                      : Colors.rgba(Colors.$outlineNeutral, 0.4),
                    backgroundColor: active
                      ? Colors.rgba(Colors.$backgroundPrimaryHeavy, 0.35)
                      : Colors.rgba(Colors.$backgroundDefault, 0.92),
                  },
                ]}
              >
                <Text
                  variant="small"
                  style={{
                    color: active ? Colors.$textDefault : Colors.$textNeutral,
                    fontWeight: active ? '600' : '400',
                  }}
                >
                  {p.code}
                </Text>
              </Pressable>
            )
          })}
        </View>
        <Text variant="small" style={{ color: Colors.$textNeutralLight }}>
          Canada · we ship within Canada for now
        </Text>
      </Field>

      <Field error={errors.phone}>
        <TextField
          placeholder="Phone for the carrier (optional)"
          value={value.phone}
          onChangeText={(v) => set('phone', v)}
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          floatingPlaceholder
        />
      </Field>
      <Field>
        <TextField
          placeholder="Label, e.g. Home or Work (optional)"
          value={value.label}
          onChangeText={(v) => set('label', v)}
          autoCapitalize="words"
          maxLength={40}
          floatingPlaceholder
        />
      </Field>
    </View>
  )
}

function Field({ error, children }: { error?: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 4 }}>
      {children}
      {error ? (
        <Text variant="small" style={{ color: Colors.$textDanger }}>
          {error}
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  container: { gap: 10 },
  row: { flexDirection: 'row', gap: 10 },
  flex3: { flex: 3 },
  flex2: { flex: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    minWidth: 44,
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
})
