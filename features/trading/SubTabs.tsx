import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Text } from '@/components/ui/text/base-text'
import { StyleSheet, View } from 'react-native'
import { Colors } from 'react-native-ui-lib'

/**
 * The second-level toggle on the Trading tab (Inbox / My Offers, Buying / Selling), drawn with
 * the shared pill `Tabs` so it matches the Vault/Wishlist/Selling tabs (CLAUDE.md toggle styling).
 */
export function SubTabs<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T
  options: { value: T; label: string; count?: number }[]
  onChange: (value: T) => void
}) {
  return (
    <View style={styles.wrap}>
      <Tabs value={value} onValueChange={(v) => onChange(v as T)}>
        <TabsList style={styles.list}>
          {options.map((o) => {
            const active = o.value === value
            const color = active ? Colors.$textDefault : Colors.$textNeutral
            return (
              <TabsTrigger key={o.value} value={o.value} style={styles.trigger}>
                <View style={styles.label}>
                  <Text style={[styles.text, { color, fontWeight: active ? '600' : '400' }]}>
                    {o.label}
                  </Text>
                  {o.count ? (
                    <Text style={[styles.count, { color: Colors.$textNeutral }]}>{o.count}</Text>
                  ) : null}
                </View>
              </TabsTrigger>
            )
          })}
        </TabsList>
      </Tabs>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: 16,
  },
  list: {
    alignSelf: 'stretch',
    padding: 3,
  },
  trigger: {
    flex: 1,
    paddingVertical: 8,
  },
  label: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  text: {
    fontSize: 14,
  },
  count: {
    fontFamily: 'SpaceMono',
    fontSize: 11,
  },
})
