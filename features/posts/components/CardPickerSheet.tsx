// Pick a card from your own collection to attach to a post (ITS-157). Lists collection items
// (listings once, not their Selling / Vault mirrors; never wishlist cards), newest first, with
// a search on card name and set.
import { PostableItem, usePostableItems } from '@/client/posts'
import { HeaderTitle } from '@/components/ui/header-title'
import { Text } from '@/components/ui/text/base-text'
import { Search, X } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, Modal, TextInput, TouchableOpacity, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Colors } from 'react-native-ui-lib'
import { CardAttachment } from './CardAttachment'

export function CardPickerSheet({
  visible,
  onDismiss,
  onPick,
  caption = 'Your collection',
  title = 'Attach a card',
}: {
  visible: boolean
  onDismiss: () => void
  onPick: (item: PostableItem) => void
  caption?: string
  title?: string
}) {
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setSearch(query), 250)
    return () => clearTimeout(t)
  }, [query])
  const { data: items, isPending, isFetching } = usePostableItems(search, visible)

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onDismiss}
    >
      <SafeAreaView
        edges={['bottom']}
        style={{ flex: 1, backgroundColor: Colors.$backgroundDefault }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: 16,
            paddingTop: 16,
            paddingBottom: 12,
          }}
        >
          <TouchableOpacity
            onPress={onDismiss}
            style={{ padding: 4, width: 32 }}
            accessibilityLabel="Close"
          >
            <X size={22} color={Colors.$iconDefault} />
          </TouchableOpacity>
          <HeaderTitle style={{ flex: 1 }} caption={caption} title={title} />
          <View style={{ width: 32 }} />
        </View>

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            marginHorizontal: 16,
            marginBottom: 12,
            paddingHorizontal: 12,
            height: 42,
            borderRadius: 999,
            borderWidth: 1,
            borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
            backgroundColor: Colors.$backgroundElevated,
          }}
        >
          <Search size={16} color={Colors.$iconNeutral} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search your cards"
            placeholderTextColor={Colors.$textNeutralLight}
            autoCorrect={false}
            returnKeyType="search"
            style={{ flex: 1, fontSize: 15, color: Colors.$textDefault }}
          />
          {isFetching ? <ActivityIndicator size="small" color={Colors.$iconNeutral} /> : null}
        </View>

        {isPending ? (
          <ActivityIndicator color={Colors.$iconNeutral} style={{ marginTop: 32 }} />
        ) : (
          <FlatList
            data={items ?? []}
            keyExtractor={(i) => i.collection_item_id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, gap: 10 }}
            ListEmptyComponent={
              <Text
                style={{
                  textAlign: 'center',
                  marginTop: 32,
                  paddingHorizontal: 24,
                  color: Colors.$textNeutral,
                }}
              >
                {search.trim()
                  ? `No cards in your collection match “${search.trim()}”.`
                  : 'Cards you add to your collection show up here.'}
              </Text>
            }
            renderItem={({ item }) => (
              <View>
                <CardAttachment card={item} onPress={() => onPick(item)} />
                <Text
                  numberOfLines={1}
                  style={{
                    fontSize: 12,
                    marginTop: 4,
                    marginLeft: 4,
                    color: Colors.$textNeutralLight,
                  }}
                >
                  {item.collection_name}
                  {item.quantity > 1 ? ` · ${item.quantity} copies` : ''}
                </Text>
              </View>
            )}
          />
        )}
      </SafeAreaView>
    </Modal>
  )
}
