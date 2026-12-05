import { Text } from '@/components/ui/text/base-text'
import { Image } from 'expo-image'
import { View } from 'react-native'
import { Colors } from 'react-native-ui-lib'

/** A round profile photo, or the name's initial when there's none. */
export function PostAvatar({
  url,
  name,
  size = 36,
}: {
  url?: string | null
  name?: string | null
  size?: number
}) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: Colors.$backgroundElevated,
        borderWidth: 1,
        borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
      }}
    >
      {url ? (
        <Image source={{ uri: url }} style={{ width: size, height: size }} contentFit="cover" />
      ) : (
        <Text style={{ fontFamily: 'Montserrat_600SemiBold', fontSize: size * 0.42 }}>
          {(name || '?').trim().charAt(0).toUpperCase()}
        </Text>
      )}
    </View>
  )
}
