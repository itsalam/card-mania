// People, Collections and Shops results for the app's search screen (ITS-160). The Cards tab
// keeps the existing card search; these three tabs search what other collectors share.
//
// Design refs (Mobbin):
// - TikTok search, "Top · Shop" tabs above the results:
//   https://mobbin.com/screens/5cce5bcd-4344-4acd-bba2-798059f8498e
// - Reddit / Savee people results, avatar + handle + a Follow pill on each row:
//   https://mobbin.com/screens/9f6d0a9d-29a8-4ab7-82d3-8df3b63aab5a
//   https://mobbin.com/screens/884b7c9f-33df-4b9f-a502-58bec950eb02
// - talabat search, each store as a header row with a strip of its matching products under it:
//   https://mobbin.com/screens/5c00e74a-3e43-4af7-80e2-3e33dba56420
// - Alta "Find people", suggestions listed before anything is typed:
//   https://mobbin.com/screens/085af4e5-0e66-43fc-8779-510ed2ee9094
// - Etsy search, "Shop names including …" rows above the results with a "See more shops"
//   link (ITS-228's people block on the Cards tab):
//   https://mobbin.com/screens/20333286-a922-4cb5-a017-2946cc892e16
// - Whatnot search, the seller's handle on every result: Follow lives with the seller:
//   https://mobbin.com/screens/d5e33a3b-cbb9-4612-b6e8-7780221f82fe
import { countLabel } from '@/client/posts/format'
import { CARD_ASPECT_RATIO } from '@/components/consts'
import {
  CollectionResult,
  PersonResult,
  resultName,
  ShopResult,
  SocialSearchKind,
  useSocialSearch,
} from '@/client/social-search'
import { useToast } from '@/components/Toast'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Text } from '@/components/ui/text/base-text'
import { CardArt } from '@/features/posts/components/CardAttachment'
import { PostAvatar } from '@/features/posts/components/PostAvatar'
import { useFollowedSellerIds, useToggleSellerFollow } from '@/features/users/client/follow'
import { useRouter } from 'expo-router'
import { ChevronRight, Layers, Search, Store, Users } from 'lucide-react-native'
import React from 'react'
import { ActivityIndicator, FlatList, TouchableOpacity, View } from 'react-native'
import { Colors } from 'react-native-ui-lib'

export type SearchTab = 'cards' | SocialSearchKind

const TABS: { key: SearchTab; label: string }[] = [
  { key: 'cards', label: 'Cards' },
  { key: 'people', label: 'People' },
  { key: 'collections', label: 'Collections' },
  { key: 'shops', label: 'Shops' },
]

/** Cards · People · Collections · Shops, as the shared pill toggle (CLAUDE.md). */
export function SearchTabs({
  value,
  onChange,
}: {
  value: SearchTab
  onChange: (tab: SearchTab) => void
}) {
  return (
    <View style={{ paddingHorizontal: 12, paddingBottom: 8 }}>
      <Tabs value={value} onValueChange={(v) => onChange(v as SearchTab)}>
        <TabsList style={{ alignSelf: 'stretch' }}>
          {TABS.map(({ key, label }) => (
            <TabsTrigger
              key={key}
              value={key}
              style={{ flexGrow: 1, flexShrink: 0, paddingHorizontal: 10 }}
              accessibilityLabel={`${label} results`}
              testID={`search-tab-${key}`}
            >
              <Text
                numberOfLines={1}
                style={{
                  fontSize: 13,
                  fontFamily: value === key ? 'Montserrat_600SemiBold' : 'Montserrat_400Regular',
                  color: value === key ? Colors.$textDefault : Colors.$textNeutral,
                }}
              >
                {label}
              </Text>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </View>
  )
}

const EMPTY: Record<SocialSearchKind, { icon: typeof Users; typed: string; blank: string }> = {
  people: {
    icon: Users,
    typed: 'No collectors match',
    blank: 'Search collectors by name or @handle.',
  },
  collections: {
    icon: Layers,
    typed: 'No public collections match',
    blank: 'Collections people have made public show up here.',
  },
  shops: {
    icon: Store,
    typed: 'No shops match',
    blank: 'Search shops by seller or by a card they have for sale.',
  },
}

const SUGGESTED_TITLE: Record<SocialSearchKind, string> = {
  people: 'Suggested collectors',
  collections: 'Recent collections',
  shops: 'Recently listed shops',
}

export function SocialResults({
  kind,
  query,
  bottomPadding = 0,
}: {
  kind: SocialSearchKind
  /** The debounced search text. */
  query: string
  bottomPadding?: number
}) {
  const { data, isPending, isFetching, isError, refetch } = useSocialSearch(kind, query)
  const typed = query.trim().length > 0

  const header = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 4,
        paddingBottom: 4,
      }}
    >
      <Text
        style={{
          fontFamily: 'SpaceMono',
          fontSize: 11,
          letterSpacing: 1,
          textTransform: 'uppercase',
          color: Colors.$textNeutral,
        }}
      >
        {typed ? `Results for “${query.trim()}”` : SUGGESTED_TITLE[kind]}
      </Text>
      {isFetching && !isPending ? (
        <ActivityIndicator size="small" color={Colors.$iconNeutral} />
      ) : null}
    </View>
  )

  if (isPending) {
    return <ActivityIndicator color={Colors.$iconNeutral} style={{ marginTop: 48 }} />
  }

  if (isError) {
    return (
      <View style={{ alignItems: 'center', paddingTop: 48, gap: 12 }}>
        <Text style={{ color: Colors.$textNeutral }}>{"Couldn't load results."}</Text>
        <TouchableOpacity onPress={() => refetch()} accessibilityRole="button">
          <Text style={{ fontFamily: 'Montserrat_600SemiBold', color: Colors.$textPrimary }}>
            Try again
          </Text>
        </TouchableOpacity>
      </View>
    )
  }

  const empty = EMPTY[kind]
  const EmptyIcon = typed ? Search : empty.icon

  return (
    <FlatList
      data={data as (PersonResult | CollectionResult | ShopResult)[]}
      keyExtractor={(item) =>
        'storefront_id' in item
          ? item.storefront_id
          : 'collection_id' in item
            ? item.collection_id
            : item.user_id
      }
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      ListHeaderComponent={data?.length ? header : null}
      ListEmptyComponent={
        <View style={{ alignItems: 'center', paddingTop: 56, paddingHorizontal: 32, gap: 10 }}>
          <EmptyIcon size={28} color={Colors.$iconNeutral} />
          <Text style={{ fontFamily: 'Montserrat_600SemiBold', fontSize: 16 }}>
            {typed ? empty.typed : 'Nothing here yet'}
          </Text>
          <Text style={{ color: Colors.$textNeutral, textAlign: 'center', fontSize: 14 }}>
            {typed ? 'Try a different spelling, or another tab.' : empty.blank}
          </Text>
        </View>
      }
      renderItem={({ item }) =>
        'storefront_id' in item ? (
          <ShopRow shop={item} query={typed ? query.trim() : undefined} />
        ) : 'collection_id' in item ? (
          <CollectionRow collection={item} />
        ) : (
          <PersonRow person={item} />
        )
      }
      ItemSeparatorComponent={() => (
        <View
          style={{
            height: 1,
            marginLeft: 60,
            backgroundColor: Colors.rgba(Colors.$outlineNeutral, 0.2),
          }}
        />
      )}
      contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: bottomPadding + 24 }}
    />
  )
}

function Handle({ username, extra }: { username?: string | null; extra?: (string | null)[] }) {
  const parts = [username ? `@${username}` : null, ...(extra ?? [])].filter(Boolean)
  if (!parts.length) return null
  return (
    <Text numberOfLines={1} style={{ fontSize: 13, color: Colors.$textNeutral }}>
      {parts.join(' · ')}
    </Text>
  )
}

function PersonRow({ person }: { person: PersonResult }) {
  const router = useRouter()
  const name = resultName(person)
  // The follow state lives in the shared followed-ids cache, so the count moves with the pill.
  const { data: followed } = useFollowedSellerIds()
  const following = followed ? followed.has(person.user_id) : person.is_following
  const followers = Math.max(
    0,
    person.follower_count + Number(following) - Number(person.is_following)
  )
  // The row and the Follow pill are siblings, so VoiceOver reaches both.
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <TouchableOpacity
        onPress={() => router.push(`/user/${person.user_id}` as never)}
        accessibilityRole="link"
        accessibilityLabel={`${name}, @${person.username}`}
        style={{
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingVertical: 10,
        }}
      >
        <PostAvatar size={44} url={person.avatar_url} name={name} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text
              numberOfLines={1}
              style={{ fontFamily: 'Montserrat_600SemiBold', fontSize: 15, flexShrink: 1 }}
            >
              {name}
            </Text>
            {person.is_seller ? <SellerBadge /> : null}
          </View>
          <Handle
            username={person.username}
            extra={[followers ? countLabel(followers, 'follower', 'followers') : null]}
          />
        </View>
      </TouchableOpacity>
      <FollowPill userId={person.user_id} name={name} following={following} />
    </View>
  )
}

function SellerBadge() {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
        paddingHorizontal: 6,
        paddingVertical: 1,
        borderRadius: 999,
        backgroundColor: Colors.rgba(Colors.$backgroundPrimaryHeavy, 0.18),
      }}
    >
      <Store size={10} color={Colors.$iconPrimary} />
      <Text
        style={{ fontSize: 10, fontFamily: 'Montserrat_600SemiBold', color: Colors.$textPrimary }}
      >
        Seller
      </Text>
    </View>
  )
}

/** Follow / Following. Flips on tap and rolls back if the server says no (CLAUDE.md toggles). */
function FollowPill({
  userId,
  name,
  following,
}: {
  userId: string
  name: string
  following: boolean
}) {
  const toggle = useToggleSellerFollow()
  const { showToast } = useToast()
  return (
    <TouchableOpacity
      onPress={() =>
        toggle.mutate(userId, {
          onError: () =>
            showToast({ title: "Couldn't update follow", message: 'Please try again.' }),
        })
      }
      accessibilityRole="button"
      accessibilityLabel={following ? `Unfollow ${name}` : `Follow ${name}`}
      testID={`follow-${userId}`}
      accessibilityState={{ selected: following }}
      hitSlop={6}
      style={{
        minWidth: 92,
        height: 32,
        paddingHorizontal: 14,
        borderRadius: 999,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: following ? Colors.rgba(Colors.$outlineNeutral, 0.5) : 'transparent',
        backgroundColor: following ? 'transparent' : Colors.$backgroundPrimaryHeavy,
      }}
    >
      <Text
        style={{
          fontFamily: 'Montserrat_600SemiBold',
          fontSize: 13,
          color: following ? Colors.$textDefault : Colors.$textOnFill,
        }}
      >
        {following ? 'Following' : 'Follow'}
      </Text>
    </TouchableOpacity>
  )
}

/** Up to three cards, overlapping like a fanned hand. */
function CardStack({ ids, height }: { ids: string[]; height: number }) {
  const width = height * CARD_ASPECT_RATIO
  const shown = ids.slice(0, 3)
  return (
    <View style={{ width: width + 10 * Math.max(0, shown.length - 1), height }}>
      {shown.length ? (
        shown.map((id, i) => (
          <View key={`${id}-${i}`} style={{ position: 'absolute', left: i * 10, zIndex: 3 - i }}>
            <CardArt cardId={id} height={height - i * 6} />
          </View>
        ))
      ) : (
        <View
          style={{
            width,
            height,
            borderRadius: 6,
            backgroundColor: Colors.rgba(Colors.$outlineNeutral, 0.15),
          }}
        />
      )}
    </View>
  )
}

function CollectionRow({ collection }: { collection: CollectionResult }) {
  const router = useRouter()
  const owner = resultName({
    display_name: collection.owner_display_name,
    username: collection.owner_username,
  })
  return (
    <TouchableOpacity
      onPress={() =>
        router.push({
          pathname: '/user/[userId]',
          params: {
            userId: collection.owner_id,
            tab: 'collections',
            collection: collection.collection_id,
          },
        } as never)
      }
      accessibilityRole="link"
      accessibilityLabel={`${collection.name} by ${owner}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}
    >
      <View style={{ width: 48, alignItems: 'flex-start' }}>
        <CardStack ids={collection.preview_card_ids} height={52} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={1} style={{ fontFamily: 'Montserrat_600SemiBold', fontSize: 15 }}>
          {collection.name}
        </Text>
        <Text numberOfLines={1} style={{ fontSize: 13, color: Colors.$textNeutral }}>
          {`by ${owner} · ${countLabel(collection.item_count, 'card', 'cards')}`}
        </Text>
        {collection.description ? (
          <Text numberOfLines={1} style={{ fontSize: 13, color: Colors.$textNeutralLight }}>
            {collection.description}
          </Text>
        ) : null}
      </View>
      <ChevronRight size={18} color={Colors.$iconNeutral} />
    </TouchableOpacity>
  )
}

function ShopRow({ shop, query }: { shop: ShopResult; query?: string }) {
  const router = useRouter()
  const { data: followed } = useFollowedSellerIds()
  const name =
    shop.title ||
    resultName({ display_name: shop.seller_display_name, username: shop.seller_username })
  const summary = shop.matched_item_count
    ? `${countLabel(shop.matched_item_count, 'card', 'cards')} matching “${query}”`
    : `${countLabel(shop.item_count, 'card', 'cards')} for sale`
  const open = () => router.push(`/user/${shop.seller_id}` as never)

  // The shop header and the Follow pill are siblings (as on People rows), so both are reachable.
  return (
    <View style={{ paddingVertical: 12, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <TouchableOpacity
          onPress={open}
          accessibilityRole="link"
          accessibilityLabel={`${name}'s shop, ${summary}`}
          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}
        >
          <PostAvatar size={44} url={shop.seller_avatar_url} name={name} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text numberOfLines={1} style={{ fontFamily: 'Montserrat_600SemiBold', fontSize: 15 }}>
              {name}
            </Text>
            <Handle username={shop.seller_username} extra={[summary]} />
          </View>
        </TouchableOpacity>
        <FollowPill
          userId={shop.seller_id}
          name={name}
          following={followed?.has(shop.seller_id) ?? false}
        />
      </View>
      {shop.preview_card_ids.length ? (
        <TouchableOpacity
          onPress={open}
          accessible={false}
          style={{ flexDirection: 'row', gap: 8, paddingLeft: 56 }}
        >
          {shop.preview_card_ids.map((id, i) => (
            <CardArt key={`${id}-${i}`} cardId={id} height={84} />
          ))}
          {shop.item_count > shop.preview_card_ids.length ? (
            <View
              style={{
                height: 84,
                width: 84 * CARD_ASPECT_RATIO,
                borderRadius: 6,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 1,
                borderColor: Colors.rgba(Colors.$outlineNeutral, 0.3),
              }}
            >
              <Text style={{ fontFamily: 'Montserrat_600SemiBold', fontSize: 13 }}>
                +{shop.item_count - shop.preview_card_ids.length}
              </Text>
            </View>
          ) : null}
        </TouchableOpacity>
      ) : null}
    </View>
  )
}

/**
 * People at the top of the Cards tab (ITS-228), so a seller's name or handle finds them
 * without switching tabs. Typed: the best few matches, then "See all". Before typing: sellers
 * you don't follow yet, so a new account has someone to follow. Hidden when there's no one.
 */
export function PeopleMatches({
  query,
  onSeeAll,
}: {
  /** The debounced search text. */
  query: string
  onSeeAll: () => void
}) {
  const q = query.trim()
  const typed = q.length >= 2
  const { data } = useSocialSearch('people', typed ? q : '', q.length !== 1)
  const people = (data ?? []).filter((p) => typed || (p.is_seller && !p.is_following)).slice(0, 3)
  if (!people.length) return null

  return (
    <View
      style={{
        marginBottom: 4,
        paddingHorizontal: 12,
        paddingTop: 6,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: Colors.rgba(Colors.$outlineNeutral, 0.25),
        backgroundColor: Colors.rgba(Colors.$backgroundDefault, 0.6),
      }}
      testID="people-matches"
    >
      <Text
        style={{
          fontFamily: 'SpaceMono',
          fontSize: 11,
          letterSpacing: 1,
          textTransform: 'uppercase',
          color: Colors.$textNeutral,
          paddingTop: 4,
        }}
      >
        {typed ? `People matching “${q}”` : 'Sellers to follow'}
      </Text>
      {people.map((p) => (
        <PersonRow key={p.user_id} person={p} />
      ))}
      <TouchableOpacity
        onPress={onSeeAll}
        accessibilityRole="button"
        testID="people-see-all"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingVertical: 12,
          borderTopWidth: 1,
          borderColor: Colors.rgba(Colors.$outlineNeutral, 0.2),
        }}
      >
        <Text style={{ fontFamily: 'Montserrat_600SemiBold', fontSize: 14 }}>
          {typed ? `See all people matching “${q}”` : 'Find more people'}
        </Text>
        <ChevronRight size={18} color={Colors.$iconNeutral} />
      </TouchableOpacity>
    </View>
  )
}
