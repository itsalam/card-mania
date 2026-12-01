import { useViewCollectionForUser } from '@/client/collections/query'
import { CollectionIdArgs } from '@/client/collections/types'
import {
  collectionAccentColor,
  collectionIcon,
  DEFAULT_COLLECTION_ICON,
} from '@/components/collections/appearance'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { WishlistCard } from '@/components/ui/icon'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { TabsLabel, TabsScrollList, TabsTrigger } from '@/components/ui/tabs'
import { Text } from '@/components/ui/text'
import { OnboardingTarget, useOnboardingStore } from '@/features/onboarding'
import { TOURS } from '@/features/onboarding/steps'
import { Coins, Layers, LucideIcon, Pin, Plus, Vault, X } from 'lucide-react-native'
import React, { useEffect, useRef } from 'react'
import { LayoutChangeEvent, ScrollView, TouchableOpacity, View } from 'react-native'
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated'
import { BorderRadiuses, Colors } from 'react-native-ui-lib'
import { getCollectionName, isDefaultCollection } from '../helpers'
import { useDefaultCollectionIds, useGetCollection } from '../hooks'
import {
  DefaultPageTypes,
  defaultPages,
  getCollectionIdArgs,
  useCollectionsPageStore,
} from '../provider'

type CollectionTabProps = {
  collectionKey: CollectionIdArgs
  onLayout?: (event: LayoutChangeEvent) => void
}

/** The pinned collections tab bar's own "+" visual — a bordered square, not a bare icon. Shared
 *  (not just visually matched) with the "Save Card To" search bar's add-collection button
 *  (features/tcg-card-views/DetailCardView/pages/add-to-collections/index.tsx) so both read as
 *  the exact same control. Fixed size (not flex:1/aspectRatio:1, which needs a bounded flex
 *  ancestor to compute against) so it renders identically regardless of context — the tab bar
 *  wraps it in a flex:1 TouchableOpacity to keep the full row as the tap target; the search bar
 *  wraps it in a small hitSlop'd one instead. */
export const AddCollectionButtonIcon = ({ label }: { label?: string } = {}) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
    <View
      style={[
        {
          height: 28,
          borderColor: Colors.$outlinePrimary,
          borderWidth: 2,
          borderRadius: BorderRadiuses.br40,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
        },
        !label ? { width: 28 } : {},
      ]}
    >
      <Plus size={16} color={Colors.$outlinePrimary} />
      {label && (
        <Text style={{ color: Colors.$outlinePrimary, fontSize: 12, fontWeight: '600' }}>
          {label}
        </Text>
      )}
    </View>
    {/* Only the "Save Card To" search bar usage passes this — the tab bar's own button stays
        icon-only, matching its existing compact row. */}
  </View>
)

// The CLAUDE.md "panel-entry" spring: the bar moving up or down as the "Pinned" label leaves or
// comes back.
const BAR_LAYOUT = LinearTransition.springify().damping(20).stiffness(260).mass(0.9)

export const CollectionTabList = () => {
  const { currentPage, pinnedCollectionsState, setCurrentPage, newCollectionInfo } =
    useCollectionsPageStore()
  const { data: defaultIds } = useDefaultCollectionIds()
  const hasCollectionName = Boolean(newCollectionInfo?.name?.length)
  const collectionTitleLabel = newCollectionInfo?.name?.length
    ? newCollectionInfo.name
    : 'New Collection'

  const tabs = React.useMemo(() => {
    const defaultIdValues = Object.values(defaultIds ?? {}).filter(Boolean) as string[]
    const customIds = pinnedCollectionsState.data
      .map((row) => row.collection_id)
      .filter((id): id is string => !!id && !defaultIdValues.includes(id))
    return [...new Set([...defaultPages.slice(1), ...customIds])]
  }, [pinnedCollectionsState.data, defaultIds])

  // ── Left slot: the "default" (all collections) trigger ──────────────────
  const leftSlot = (
    <TabsTrigger
      value={defaultPages[0]}
      style={{
        zIndex: 2,
        backgroundColor: Colors.$backgroundElevated,
        borderTopRightRadius: 0,
        borderBottomRightRadius: 0,
        borderRightWidth: 1,
        borderWidth: 0,
        paddingLeft: 14,
        paddingRight: 10,
        borderColor: Colors.$outlineDefault,
        height: '100%',
        padding: 0,
      }}
    >
      <TabsLabel
        value={defaultPages[0]}
        style={{ color: Colors.$textDefault }}
        leftElement={(current) =>
          React.createElement(tabIcons[defaultPages[0]], {
            size: 13,
            color: current ? Colors.$backgroundPrimaryHeavy : Colors.$textNeutral,
            style: { marginBottom: 0 },
          })
        }
      />
    </TabsTrigger>
  )

  // ── Right slot: add button ────────────────────────────────────────────────
  const rightSlot = (
    <OnboardingTarget id="collection-new-button" style={{ alignSelf: 'stretch' }}>
      <AddCollectionMenu pinnedIds={tabs} onNew={() => setCurrentPage('new')} />
    </OnboardingTarget>
  )

  return (
    <OnboardingTarget id="collection-pinned-header">
      <View className="mx-3 overflow-hidden mr-5" style={{ gap: 6 }}>
        {/* The bar is a "New Collection" title while one is being created, not the pinned
            list, so its label fades out and the bar slides up into its place. */}
        {currentPage !== 'new' ? (
          <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(120)}>
            <Text
              variant="stats"
              style={{
                paddingLeft: 12,
                color: Colors.$textNeutral,
                textTransform: 'uppercase',
                letterSpacing: 0.8,
              }}
            >
              Pinned
            </Text>
          </Animated.View>
        ) : null}
        <Animated.View layout={BAR_LAYOUT}>
          {currentPage === 'new' ? (
            // TabsScrollList's middle scroll area claims half the row's width via its own
            // flex: 1 wrapper even with nothing inside it (no tab items render while creating a
            // collection) — splitting space with a label that should instead have the whole row.
            // Rendering the "New Collection" label directly here, replicating TabsScrollList's own
            // chrome (bg/border/radius/minHeight) rather than going through it, gives the label the
            // full width instead of half of it.
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                minHeight: 44,
                paddingHorizontal: 12,
                backgroundColor: Colors.rgba(Colors.$backgroundDefault, 0.92),
                borderWidth: 1,
                borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
                borderRadius: 999,
              }}
            >
              <TabsLabel
                label={collectionTitleLabel}
                value="new"
                style={{
                  // Still just a stand-in for the real title — styled as secondary text (dimmer
                  // color, regular weight, not TabsLabel's own default bold h4) until the user
                  // actually types a name, at which point it should read like a real title.
                  color: hasCollectionName ? Colors.$textDefault : Colors.$textNeutral,
                  fontWeight: hasCollectionName ? '600' : '400',
                  flex: 1,
                  alignItems: 'center',
                  justifyContent: 'center',
                  textAlign: 'center',
                  textAlignVertical: 'center',
                }}
                containerStyle={{
                  flex: 1,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              />
            </View>
          ) : (
            <TabsScrollList
              masked
              leftSlot={leftSlot}
              rightSlot={rightSlot}
              style={{
                // Match the previous TabsList overrides
                paddingVertical: 0,
                minHeight: 44,
              }}
            >
              {tabs.map((tab, index) => (
                <CollectionTab
                  key={`${tab}-${index}`}
                  collectionKey={getCollectionIdArgs(tab as (typeof defaultPages)[number])}
                />
              ))}
            </TabsScrollList>
          )}
        </Animated.View>
      </View>
    </OnboardingTarget>
  )
}

const CollectionTab = ({ collectionKey, onLayout }: CollectionTabProps) => {
  const { currentPage, pinnedCollectionsState, setCurrentPage } = useCollectionsPageStore()

  const key = [...Object.values(collectionKey)][0] as string

  const handledMissingRef = useRef(false)
  const isDefault = Boolean(collectionKey.collectionType)
  const isCurrent = currentPage === key
  const { data: collection, ...other } = useGetCollection(collectionKey)
  const label = getCollectionName({ collectionKey, collection })

  useEffect(() => {
    if (handledMissingRef.current) return
    const fetchError = other.error as { code?: string; message?: string } | null
    const missingCollection =
      fetchError &&
      (!fetchError.code ||
        fetchError.code === 'PGRST116' ||
        fetchError.message?.toLowerCase?.().includes('not found'))

    if (!isDefault && missingCollection) {
      handledMissingRef.current = true
      pinnedCollectionsState.remove(key)
      if (currentPage === key) setCurrentPage('default')
    }
  }, [currentPage, isDefault, key, other.error, pinnedCollectionsState, setCurrentPage])

  return (
    <TabsTrigger
      value={key}
      onLayout={onLayout}
      style={{
        flexGrow: 0,
        flexShrink: 0,
        marginVertical: 3,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <TabsLabel
        label={label}
        value={key}
        style={{
          color: isCurrent ? Colors.$textDefault : Colors.$textNeutral,
        }}
        leftElement={(current: boolean) =>
          label?.length ? (
            React.createElement(tabIcons[key as keyof typeof tabIcons] ?? tabIcons['default'], {
              size: 13,
              color: current ? Colors.$textDefault : Colors.$textNeutral,
            })
          ) : (
            <Spinner />
          )
        }
        rightElement={(current: boolean) =>
          current && !isDefault ? (
            <TouchableOpacity
              hitSlop={10}
              onPress={() => {
                pinnedCollectionsState.remove(key)
                setCurrentPage('default')
              }}
            >
              <X size={13} color={Colors.$backgroundPrimaryHeavy} />
            </TouchableOpacity>
          ) : !label?.length ? (
            <Skeleton style={{ borderRadius: 999, width: 48, height: 18 }} />
          ) : null
        }
      />
    </TabsTrigger>
  )
}

// flex: 1, not alignSelf: 'stretch' — OnboardingTarget's own wrapper View sits between the
// button and the row, and it's a column-direction container (RN's default), so alignSelf would
// stretch along the WRONG (horizontal) axis. flex: 1 fills the wrapper's main axis (vertical,
// matching the row's height) regardless of the wrapper's direction.
const ADD_BUTTON_STYLE = {
  flex: 1,
  padding: 8,
  alignItems: 'center',
  justifyContent: 'center',
} as const

/**
 * The pinned bar's "+": a menu to start a new collection or pin one you already have that isn't
 * in the bar (Vault / Wishlist / Selling are always there). Picking one pins it and opens it.
 *
 * Design refs (Mobbin): v0 "Add to Chat", a "New" action above the existing items
 * (https://mobbin.com/screens/c2e2ecdc-ab74-44c1-bc58-dde4739ca143); Mindtrip "Add to trip",
 * existing trips listed with "Create a trip" beside them
 * (https://mobbin.com/screens/ad7c2b08-cf7f-4e5c-94e2-5dcd528c2725); ChatGPT's "+" menu,
 * icon + label rows anchored to the button
 * (https://mobbin.com/screens/4572a437-d48c-422c-adcc-c6d03d1c02ba).
 */
function AddCollectionMenu({ pinnedIds, onNew }: { pinnedIds: string[]; onNew: () => void }) {
  const { pinnedCollectionsState, setCurrentPage } = useCollectionsPageStore()
  const { data: collections } = useViewCollectionForUser(false)
  // While the tour points at "+", it goes straight to the new-collection screen the next step
  // is on, as it always has; a menu there would be a detour the tour doesn't explain.
  const tourOnButton = useOnboardingStore(
    (s) => s.active && TOURS[s.tourId][s.currentIndex]?.id === 'collection-new-button'
  )
  const owned = (collections ?? []).filter((c) => !isDefaultCollection(c))
  const unpinned = owned.filter((c) => !pinnedIds.includes(c.id))

  const startNew = () => {
    // Real user action, not the tour panel's own Next — see COLLECTION_TOUR_STEPS' comment in
    // features/onboarding/steps.ts for why cross-screen steps advance here.
    useOnboardingStore.getState().advanceIfCurrentStep('collection-new-button')
    onNew()
  }

  if (tourOnButton) {
    return (
      <TouchableOpacity
        style={ADD_BUTTON_STYLE}
        onPress={startNew}
        accessibilityRole="button"
        accessibilityLabel="New collection"
      >
        <AddCollectionButtonIcon />
      </TouchableOpacity>
    )
  }

  return (
    // The menu's root is a View of its own; it needs flex: 1 too, or the trigger can't fill the
    // row's height and the "+" sits off-centre.
    <DropdownMenu style={{ flex: 1 }}>
      <DropdownMenuTrigger
        style={ADD_BUTTON_STYLE}
        accessibilityLabel="Add a collection"
        accessibilityHint="Start a new collection or pin one you have"
      >
        <AddCollectionButtonIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" style={{ minWidth: 230, maxWidth: 290 }}>
        <DropdownMenuItem onPress={startNew}>
          <Plus size={16} color={Colors.$iconPrimary} />
          <Text style={{ fontSize: 15, fontWeight: '600', color: Colors.$textPrimary }}>
            New collection
          </Text>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>
          <Text variant="small" style={{ color: Colors.$textNeutral }}>
            Pin a collection
          </Text>
        </DropdownMenuLabel>
        {unpinned.length ? (
          <ScrollView style={{ maxHeight: 264 }} bounces={false}>
            {unpinned.map((c) => {
              const Icon = collectionIcon(c.icon_key) ?? DEFAULT_COLLECTION_ICON
              return (
                <DropdownMenuItem
                  key={c.id}
                  onPress={() => {
                    pinnedCollectionsState.touch(c.id)
                    setCurrentPage(c.id)
                  }}
                  accessibilityLabel={`Pin ${c.name}`}
                >
                  <Icon
                    size={16}
                    color={collectionAccentColor(c.accent_color) ?? Colors.$iconNeutral}
                  />
                  <Text style={{ fontSize: 15, flexShrink: 1 }} numberOfLines={1}>
                    {c.name}
                  </Text>
                </DropdownMenuItem>
              )
            })}
          </ScrollView>
        ) : (
          <DropdownMenuItem disabled>
            <Pin size={16} color={Colors.$iconNeutral} />
            <Text style={{ fontSize: 14, color: Colors.$textNeutral }}>
              {owned.length ? 'All your collections are pinned' : 'No other collections yet'}
            </Text>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const tabIcons: Record<DefaultPageTypes, LucideIcon> = {
  default: Layers,
  vault: Vault,
  wishlist: WishlistCard,
  selling: Coins,
}
