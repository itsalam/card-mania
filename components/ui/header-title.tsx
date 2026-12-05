import { PAGE_HEADER_TITLE_STYLE } from '@/components/consts'
import { Text } from '@/components/ui/text/base-text'
import { StyleProp, StyleSheet, TextStyle, View, ViewStyle } from 'react-native'
import { Colors } from 'react-native-ui-lib'

/**
 * Screen and page titles: a Montserrat title with a small uppercase mono caption (context or
 * status): above the title when centred, as in Shopify's order header
 * (https://mobbin.com/screens/5e469993-7f0b-4e71-91d5-8df0742ec031), below it when left-aligned.
 *
 * - `page`: the large left-aligned title of a top-level tab (Market, Offers, Notifications…).
 * - `screen`: the compact title between a back button and an optional action.
 *
 * Centre the title only on modals and pushed stack screens (with a right-hand spacer the back
 * button's width, so it sits in the true centre). Tab pages and views inline in a tab stay left.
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
  // Centred titles read caption-first (an eyebrow); left-aligned ones read title-first, with the
  // caption underneath as a subtitle.
  const captionBelow = align === 'left'
  const captionEl = caption ? (
    <Text
      numberOfLines={1}
      style={[
        styles.caption,
        size === 'page' && styles.pageCaption,
        // Read at render, not in StyleSheet.create, so it follows the active theme.
        { color: Colors.$textNeutral },
        captionBelow ? styles.captionBelow : styles.captionAbove,
        { textAlign: align },
      ]}
    >
      {caption}
    </Text>
  ) : null
  return (
    <View style={[{ alignItems }, style]}>
      {captionBelow ? null : captionEl}
      <Text
        numberOfLines={1}
        style={[
          size === 'page' ? PAGE_HEADER_TITLE_STYLE : styles.screenTitle,
          { color: Colors.$textDefault },
          titleStyle,
        ]}
      >
        {title}
      </Text>
      {captionBelow ? captionEl : null}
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
  },
  pageCaption: {
    fontSize: 12,
    lineHeight: 16,
  },
  captionAbove: { marginBottom: 2 },
  captionBelow: { marginTop: 2 },
  screenTitle: {
    fontFamily: 'Montserrat_600SemiBold',
    fontSize: 17,
    lineHeight: 22,
  },
})
