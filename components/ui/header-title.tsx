import { PAGE_HEADER_TITLE_STYLE } from '@/components/consts'
import { Text } from '@/components/ui/text/base-text'
import { StyleProp, StyleSheet, TextStyle, View, ViewStyle } from 'react-native'
import { Colors } from 'react-native-ui-lib'

/**
 * Screen and page titles: a small uppercase mono caption (context or status) over a Montserrat
 * title, as in Shopify's order header: https://mobbin.com/screens/5e469993-7f0b-4e71-91d5-8df0742ec031
 *
 * - `page`: the large left-aligned title of a top-level tab (Market, Offers, Notifications…).
 * - `screen`: the compact title between a back button and an optional action.
 *
 * iOS ignores `fontWeight` on custom fonts, so the weight comes from the font family's name.
 */
export function HeaderTitle({
  caption,
  title,
  size = 'screen',
  align = size === 'page' ? 'left' : 'center',
  style,
  titleStyle,
}: {
  caption?: string
  title: string
  size?: 'page' | 'screen'
  align?: 'left' | 'center'
  style?: StyleProp<ViewStyle>
  titleStyle?: StyleProp<TextStyle>
}) {
  const alignItems = align === 'center' ? 'center' : 'flex-start'
  return (
    <View style={[{ alignItems }, style]}>
      {caption ? (
        <Text
          numberOfLines={1}
          style={[styles.caption, size === 'page' && styles.pageCaption, { textAlign: align }]}
        >
          {caption}
        </Text>
      ) : null}
      <Text
        numberOfLines={1}
        style={[size === 'page' ? PAGE_HEADER_TITLE_STYLE : styles.screenTitle, titleStyle]}
      >
        {title}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  caption: {
    fontFamily: 'SpaceMono',
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: Colors.$textNeutral,
  },
  pageCaption: {
    fontSize: 12,
    lineHeight: 16,
    marginBottom: 2,
  },
  screenTitle: {
    fontFamily: 'Montserrat_600SemiBold',
    fontSize: 17,
    lineHeight: 22,
  },
})
