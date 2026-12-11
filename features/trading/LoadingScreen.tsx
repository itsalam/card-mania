import { Text } from '@/components/ui/text/base-text'
import { ActivityIndicator, StyleSheet } from 'react-native'
import Animated, { FadeIn } from 'react-native-reanimated'
import { Colors } from 'react-native-ui-lib'

/**
 * Shown in a Trading page only the first time it loads (nothing cached yet): the list and the
 * people in it. After that the page paints from cache and refreshes quietly in the background.
 */
export function TradingLoadingScreen({ label }: { label: string }) {
  return (
    <Animated.View entering={FadeIn.duration(200)} style={styles.container}>
      <ActivityIndicator color={Colors.$iconPrimary} />
      <Text style={[styles.label, { color: Colors.$textNeutral }]}>{label}</Text>
    </Animated.View>
  )
}

/** True while a page has nothing cached to show: its list, or the profiles of the people in it. */
export function isFirstLoad(
  list: { isPending: boolean },
  profiles: { isPending: boolean; fetchStatus: string }
) {
  // A disabled profiles query (empty list) is pending but idle: nothing to wait for.
  return list.isPending || (profiles.isPending && profiles.fetchStatus !== 'idle')
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingBottom: 80,
  },
  label: {
    fontFamily: 'SpaceMono',
    fontSize: 12,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
})
