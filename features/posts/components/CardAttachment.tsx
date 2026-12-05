// The card a post is attached to (ITS-157): art, name, set and grade, plus a "For sale" pill when
// the copy is listed. Used in the composer (removable) and on the post (opens the card).
//
// Design ref (Mobbin): Nextdoor's composer shows the attached place as a bordered row card
// under the text: https://mobbin.com/screens/465bcf0a-4a4f-4111-a4c2-d1ad20c47167
import { useImageProxy } from '@/client/image-proxy'
import { formatCents } from '@/client/posts/format'
import { CARD_ASPECT_RATIO } from '@/components/consts'
import { Text } from '@/components/ui/text/base-text'
import { Image } from 'expo-image'
import { ChevronRight, Tag, X } from 'lucide-react-native'
import { StyleSheet, TouchableOpacity, View } from 'react-native'
import { Colors } from 'react-native-ui-lib'

export type AttachedCard = {
  card_id: string
  name: string
  set_name: string
  grade_label?: string | null
  for_sale?: boolean
  asking_price_cents?: number | null
}

const ART_HEIGHT = 64

/** The card's front art; `contain` so the whole card shows. */
export function CardArt({ cardId, height = ART_HEIGHT }: { cardId: string; height?: number }) {
  const { data } = useImageProxy({ cardId, imageType: 'front', variant: 'thumb' })
  return (
    <View
      style={{
        height,
        width: height * CARD_ASPECT_RATIO,
        borderRadius: Math.max(4, height * 0.05),
        overflow: 'hidden',
        backgroundColor: Colors.rgba(Colors.$outlineNeutral, 0.15),
      }}
    >
      {data?.url ? (
        <Image
          source={{ uri: data.url }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={150}
        />
      ) : null}
    </View>
  )
}

export function CardAttachment({
  card,
  onPress,
  onRemove,
}: {
  card: AttachedCard
  onPress?: () => void
  onRemove?: () => void
}) {
  const detail = [card.set_name, card.grade_label].filter(Boolean).join(' · ')
  const body = (
    <>
      <CardArt cardId={card.card_id} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text numberOfLines={2} style={styles.name}>
          {card.name}
        </Text>
        {detail ? (
          <Text numberOfLines={1} style={[styles.detail, { color: Colors.$textNeutral }]}>
            {detail}
          </Text>
        ) : null}
        {card.for_sale ? (
          <View
            style={[
              styles.pill,
              { backgroundColor: Colors.rgba(Colors.$backgroundSuccessHeavy, 0.18) },
            ]}
          >
            <Tag size={12} color={Colors.$textSuccess} />
            <Text style={[styles.pillText, { color: Colors.$textSuccess }]}>
              {card.asking_price_cents
                ? `For sale · ${formatCents(card.asking_price_cents)}`
                : 'For sale'}
            </Text>
          </View>
        ) : null}
      </View>
      {onRemove ? (
        <TouchableOpacity
          onPress={onRemove}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Remove card"
          style={{ padding: 4 }}
        >
          <X size={18} color={Colors.$iconNeutral} />
        </TouchableOpacity>
      ) : onPress ? (
        <ChevronRight size={18} color={Colors.$iconNeutral} />
      ) : null}
    </>
  )

  const frame = [
    styles.frame,
    {
      backgroundColor: Colors.$backgroundElevated,
      borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
    },
  ]

  return onPress ? (
    <TouchableOpacity
      onPress={onPress}
      style={frame}
      accessibilityRole="button"
      accessibilityLabel={`${card.name}${card.for_sale ? ', for sale' : ''}`}
    >
      {body}
    </TouchableOpacity>
  ) : (
    <View style={frame}>{body}</View>
  )
}

const styles = StyleSheet.create({
  frame: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  name: { fontFamily: 'Montserrat_600SemiBold', fontSize: 15, lineHeight: 19 },
  detail: { fontSize: 13 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  pillText: { fontFamily: 'Montserrat_600SemiBold', fontSize: 12 },
})
