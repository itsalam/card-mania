import { Button } from '@/components/ui/button'
import { Text } from '@/components/ui/text'
import { View } from 'react-native'
import { Colors, TouchableOpacity } from 'react-native-ui-lib'

// The sheet's drag gesture (components/ui/modal.tsx) swallows taps on Pressable-based
// buttons, so actions go through ui-lib's TouchableOpacity, as in PriceChangeModal.
export function SheetButton({
  label,
  onPress,
  disabled,
  variant,
  accessibilityHint,
}: {
  label: string
  onPress: () => void
  disabled?: boolean
  variant?: 'default' | 'outline' | 'primary'
  accessibilityHint?: string
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: Boolean(disabled) }}
      style={{ opacity: disabled ? 0.5 : 1 }}
    >
      <View pointerEvents="none">
        <Button size="lg" variant={variant}>
          {/* Light text on the primary fill, as in the onboarding overlay's primary button. */}
          <Text style={variant === 'primary' ? { color: Colors.$textDefaultLight } : undefined}>
            {label}
          </Text>
        </Button>
      </View>
    </TouchableOpacity>
  )
}
