import { Image, ImageSource } from 'expo-image'
import { ComponentProps, useState } from 'react'
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native'
import { cardArtRadius, THUMBNAIL_HEIGHT, THUMBNAIL_WIDTH } from './consts'
import { CardShimmer, ShadowBxCardArt, SlotCorners } from './ShadowBxCardArt'

type Source = ComponentProps<typeof Image>['source']

/** True when `source` points at an actual image (not an empty `{ uri: undefined }`). */
function hasImage(source: Source): boolean {
  if (source == null) return false
  if (typeof source === 'number') return true
  if (typeof source === 'string') return source.length > 0
  if (Array.isArray(source)) return source.some((s) => hasImage(s as Source))
  return !!(source as ImageSource).uri
}

/**
 * A card image slot (5:7) with the ShadowBX placeholder (ITS-111):
 * - `isLoading`, or an image that hasn't arrived yet → CardShimmer.
 * - No image, or it failed to load → ShadowBxCardArt.
 */
export function CardPlaceholderImage({
  style,
  isLoading,
  width,
  height,
  placeholderOnly,
  source,
  onLoad,
  onError,
  ...props
}: {
  isLoading?: boolean
  width?: number
  height?: number
  /** Always show the placeholder art, ignoring `source`. */
  placeholderOnly?: boolean
  /** Style for the slot (the image fills it). */
  style?: StyleProp<ViewStyle>
} & Omit<ComponentProps<typeof Image>, 'style'>) {
  const finalWidth = Math.round(width ? width : height ? height * (5 / 7) : THUMBNAIL_WIDTH)
  const finalHeight = Math.round(height ? height : width ? width * (7 / 5) : THUMBNAIL_HEIGHT)
  // The slot's corners, including a caller's per-corner overrides: the placeholder's frame is
  // drawn on exactly these, so it lies on the edge of whatever clips the slot.
  const flat = (StyleSheet.flatten(style) ?? {}) as ViewStyle
  const corners: SlotCorners = {
    borderRadius:
      typeof flat.borderRadius === 'number' ? flat.borderRadius : cardArtRadius(finalWidth),
    borderTopLeftRadius: flat.borderTopLeftRadius,
    borderTopRightRadius: flat.borderTopRightRadius,
    borderBottomLeftRadius: flat.borderBottomLeftRadius,
    borderBottomRightRadius: flat.borderBottomRightRadius,
  }

  // Callers remount this (key) when the image changes, so these start fresh per image.
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)
  const showImage = !placeholderOnly && !failed && hasImage(source)
  const shimmer = !!isLoading || (showImage && !loaded)

  return (
    <View
      // Caller `style` goes last so it can override the defaults (e.g. borderRadius: 0).
      style={[{ width: finalWidth, height: finalHeight, overflow: 'hidden' }, style, corners]}
    >
      {shimmer ? (
        <CardShimmer width={finalWidth} corners={corners} />
      ) : (
        <ShadowBxCardArt width={finalWidth} corners={corners} />
      )}
      {showImage && (
        <Image
          style={StyleSheet.absoluteFill}
          source={source}
          cachePolicy="memory-disk"
          transition={200}
          contentFit="cover"
          onLoad={(e) => {
            setLoaded(true)
            onLoad?.(e)
          }}
          onError={(e) => {
            setFailed(true)
            onError?.(e)
          }}
          {...props}
        />
      )}
    </View>
  )
}
