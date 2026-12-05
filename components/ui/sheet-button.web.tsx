import { Button } from '@/components/ui/button'
import { Text } from '@/components/ui/text'
import { Colors } from 'react-native-ui-lib'

// Web: no sheet drag gesture to work around (see sheet-button.tsx), and wrapping the Button in a
// touchable would nest one <button> inside another, which HTML doesn't allow. Same props.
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
    <Button
      size="lg"
      variant={variant}
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: Boolean(disabled) }}
    >
      {/* Light text on the primary fill, as in sheet-button.tsx. */}
      <Text style={variant === 'primary' ? { color: Colors.$textDefaultLight } : undefined}>
        {label}
      </Text>
    </Button>
  )
}
