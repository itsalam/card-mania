import { useManualCard } from '@/client/collections/manual-card'
import { useViewCollectionItemsForCard } from '@/client/collections/query'
import { CollectionItem, CollectionLike, EditCollectionArgsItem } from '@/client/collections/types'
import {
  CollectionItemEntry,
  PriceChangeModal,
  PriceModalPayload,
  VariantsSelect,
} from '@/components/collections/items/editable-entry-item'
import {
  ListForSaleModal,
  ManageListingModal,
} from '@/components/collections/items/list-for-sale-sheet'
import { ItemDetailsModal } from '@/components/collections/items/item-details-sheet'
import { CollectionItemPhotosModal } from '@/components/collections/items/photos-modal'
import { Spinner } from '@/components/ui/spinner'
import { TCard } from '@/constants/types'
import { ROW_CONTENT_PADDING } from '@/features/tcg-card-views/ListCard'
import type { OnboardingStepId } from '@/features/onboarding'
import { OnboardingTarget, useOnboardingStore } from '@/features/onboarding'
import { CollectionItemRow } from '@/lib/store/functions/types'
import {
  EllipsisVertical,
  Image as ImageIcon,
  NotebookPen,
  PencilLine,
  Plus,
  Send,
  Store,
  Tag,
  TriangleAlert,
  Undo2,
} from 'lucide-react-native'
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native'
import { Colors, TouchableOpacity } from 'react-native-ui-lib'

import { useGradingConditions } from '@/client/card/grading'
import { getGradedPrice } from '@/components/tcg-card/helpers'
import { Button } from '@/components/ui/button'
import { getContentInsets, Modal } from '@/components/ui/modal'
import {
  NativeSelectScrollView,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Text } from '@/components/ui/text/base-text'
import { formatPrice } from '@/components/utils'
import { sortCollectionItem } from '@/features/tcg-card-views/helpers'
import { qk } from '@/lib/store/functions/helpers'
import {
  EntryStepperProvider,
  useEntryStepper,
} from '@/components/collections/items/entry-stepper-context'
import { useRequiredUserId } from '@/lib/store/useUserStore'
import { InfiniteData, useQueryClient } from '@tanstack/react-query'
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated'
import { router } from 'expo-router'
import { LinearGradient } from 'expo-linear-gradient'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { v4 as uuidv4 } from 'uuid'
// import { Label } from '@react-navigation/elements'

export const CollectionCardItemEntries = ({
  collection,
  isShown,
  isSearch,
  card,
  style,
  editable,
  isLoading: isLoadingOuter,
  onboardingTargets,
}: {
  collection: CollectionLike
  isShown: boolean
  isSearch?: boolean
  card: TCard
  style?: StyleProp<ViewStyle>
  editable?: boolean
  isLoading?: boolean
  /** Set only by the one caller instance that should carry the add-card tour's coach-marks
   *  (see add-card.tsx) — every other consumer of this component (the Add-to-collection footer
   *  sheet, a collection's own item list) omits this and renders exactly as before. */
  onboardingTargets?: { numberTicker: OnboardingStepId; gradeButton: OnboardingStepId }
}) => {
  const {
    data: loadedEntries,
    isLoading,
    refetch,
  } = useViewCollectionItemsForCard(collection?.id, card?.id, isShown)

  const username = useRequiredUserId()

  const qc = useQueryClient()

  const [showModal, setShowModal] = useState(false)
  const [priceChangeEntry, setPriceChangeEntry] = useState<PriceModalPayload | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [photosModalOpen, setPhotosModalOpen] = useState(false)
  // ITS-134: List for Sale (PC copies in the Vault) and Manage listing (copies for sale).
  const [listSheetOpen, setListSheetOpen] = useState(false)
  const [manageSheetOpen, setManageSheetOpen] = useState(false)
  // ITS-137: cost basis, serial number and condition notes.
  const [detailsSheetOpen, setDetailsSheetOpen] = useState(false)
  const handleDismiss = useCallback(() => {
    setShowModal(false)
  }, [refetch])

  const knownEntryKeysRef = useRef(new Set<string>())
  const isMountedRef = useRef(false)

  const entryStableKey = (e: Partial<CollectionItemRow>) => {
    // Real rows use their DB id — guaranteed unique regardless of grade/variants.
    if ((e as any).id) return String((e as any).id)
    // Placeholder { quantity: 0 } has no id; fall back to a grade+variants fingerprint.
    const rawVariants = (e as any).variants
    const variants = Array.isArray(rawVariants) ? [...rawVariants].sort().join(',') : ''
    const gradeId = (e as any).grade_condition_id
    return gradeId != null ? `${gradeId}-${variants}` : `ungraded-${variants}`
  }

  const sortedEntries = useMemo(() => {
    const hasItems = loadedEntries.some((e) => e.quantity >= 1)
    const hasUngradedEntry = loadedEntries.some((e) => (e as any).grade_condition_id == null)
    const needsPlaceholder = !hasItems && !hasUngradedEntry
    const baseEntries = needsPlaceholder ? [{ quantity: 0 }, ...loadedEntries] : loadedEntries
    return [...baseEntries].sort(sortCollectionItem)
  }, [loadedEntries])

  // Photos attach to a real DB row — pick the first persisted entry (not the client-side
  // `{ quantity: 0 }` placeholder) as the target for the card-level photo menu, mirroring
  // how CardListView's own primary-photo lookup targets a single representative entry.
  const primaryEntry = useMemo(
    () => sortedEntries.find((e) => (e as any).id && !String((e as any).id).includes('temp')),
    [sortedEntries]
  )
  const canManagePhotos = Boolean(editable && primaryEntry)

  const persisted = useMemo(
    () =>
      sortedEntries.filter(
        (e) => (e as any).id && !String((e as any).id).includes('temp')
      ) as CollectionItem[],
    [sortedEntries]
  )
  // PC copies: Vault rows that aren't mirrors of a listing.
  const pcEntries = useMemo(
    () =>
      collection?.is_vault ? persisted.filter((e) => !e.mirror_of && (e.quantity ?? 0) > 0) : [],
    [persisted, collection?.is_vault]
  )
  // Copies for sale: a storefront listing, or its Selling / Vault mirror.
  const listedEntries = useMemo(
    () => persisted.filter((e) => Boolean(e.mirror_of) || Boolean(collection?.is_storefront)),
    [persisted, collection?.is_storefront]
  )
  const canList = Boolean(editable) && pcEntries.length > 0
  // ITS-136: the creator of a manual card can edit its details and estimate.
  // The row says whether the card is manual; created_by comes from the card itself.
  const { data: manualCard } = useManualCard(card?.id, Boolean(editable && card?.is_manual))
  const canEditManualCard = Boolean(editable) && manualCard?.created_by === username
  // ITS-137: any row with copies; a mirror edits its listing's details.
  const detailEntries = useMemo(() => persisted.filter((e) => (e.quantity ?? 0) > 0), [persisted])
  const canEditDetails = Boolean(editable) && detailEntries.length > 0
  const canManageListing = Boolean(editable) && listedEntries.length > 0

  useEffect(() => {
    isMountedRef.current = true
    sortedEntries.forEach((e) => knownEntryKeysRef.current.add(entryStableKey(e as any)))
  }, [sortedEntries])

  // "+ Grade" / Options. Inside an EntryActionsSlot (a collection row) they're handed to the
  // row's footer, which runs under the art; otherwise they render below the entries.
  const setRowActions = useContext(EntryActionsSetterContext)
  const openGrade = useCallback(() => {
    setShowModal(true)
    if (onboardingTargets) {
      useOnboardingStore.getState().advanceIfCurrentStep(onboardingTargets.gradeButton)
    }
  }, [onboardingTargets])
  const stepper = useEntryStepper()
  const showStepper = stepper?.show
  // Options also brings up the − / + on this row's grades (they're hidden while browsing).
  const openOptions = useCallback(() => {
    showStepper?.()
    setMenuOpen(true)
  }, [showStepper])
  const actions = useMemo<EntryActions>(
    () => ({
      onGrade: openGrade,
      onOptions: canManagePhotos ? openOptions : undefined,
      disabled: Boolean(isLoadingOuter),
      gradeOnboardingTarget: onboardingTargets?.gradeButton,
    }),
    [openGrade, openOptions, canManagePhotos, isLoadingOuter, onboardingTargets?.gradeButton]
  )
  useEffect(() => {
    setRowActions?.(actions)
  }, [setRowActions, actions])
  useEffect(() => () => setRowActions?.(null), [setRowActions])

  return (
    <View
      // className="pl-2"
      style={[
        style,
        {
          // paddingRight: editable ? 0 : 12,
          display: 'flex',
          flexDirection: 'column',
          alignSelf: 'stretch',
          // Fill the row's accessory column so an inline Grade / Options bar (pinned to this
          // view's bottom) reaches the row's bottom edge even when the art is taller.
          flexGrow: 1,
        },
      ]}
    >
      {isLoading || card === null ? (
        <Spinner />
      ) : (
        <View style={{ width: '100%' }}>
          {sortedEntries.map((entry, index) => {
            const stableKey = entryStableKey(entry as any)
            const isNew = isMountedRef.current && !knownEntryKeysRef.current.has(stableKey)
            return (
              <Animated.View
                key={stableKey}
                layout={LinearTransition}
                entering={isNew ? FadeIn.duration(150) : undefined}
              >
                <CollectionItemEntry
                  card={card}
                  collectionItem={entry}
                  collection={collection}
                  editable={editable}
                  isLoading={isLoadingOuter}
                  showDelete={!isSearch}
                  onboardingTargetId={index === 0 ? onboardingTargets?.numberTicker : undefined}
                  isFirst={index === 0}
                  onPriceModalOpen={(data) => setPriceChangeEntry(data)}
                  onDelete={() => {
                    qc.invalidateQueries({
                      queryKey: [
                        ...qk.collectionItems(collection?.id),
                        ...(card?.id ? ['cardId', card?.id] : []),
                      ],
                    })
                    if (card?.id && username) {
                      qc.invalidateQueries({ queryKey: qk.collectionForCard(card.id, username) })
                    }
                    if (loadedEntries.length <= 1 && card?.id && collection?.id) {
                      qc.setQueriesData<InfiniteData<{ ref_id: string }[]>>(
                        { queryKey: [...qk.collectionItems(collection.id), 'infinite'] },
                        (prev) => {
                          if (!prev?.pages) return prev
                          return {
                            ...prev,
                            pages: prev.pages.map((page) =>
                              page.filter((item) => item.ref_id !== card.id)
                            ),
                          }
                        }
                      )
                    }
                  }}
                />
              </Animated.View>
            )
          })}
        </View>
      )}

      {/* No row footer to hand them to (the add-card search results, the card detail sheet):
          the bar sits at the bottom of the entries, flush with the row's bottom edge. */}
      {!setRowActions && (
        <View
          style={{ alignSelf: 'stretch', marginTop: 'auto', marginBottom: -ROW_CONTENT_PADDING }}
        >
          <EntryActionBar {...actions} />
        </View>
      )}
      {collection && (
        <AddVariantModal
          entries={sortedEntries}
          collection={collection}
          item={card}
          visible={showModal}
          onDismiss={handleDismiss}
        />
      )}
      {canManagePhotos && (
        <Modal visible={menuOpen} onDismiss={() => setMenuOpen(false)}>
          <View style={{ width: '100%', paddingVertical: 8 }}>
            <TouchableOpacity
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                paddingVertical: 14,
                paddingHorizontal: 16,
              }}
              onPress={() => {
                setMenuOpen(false)
                setPhotosModalOpen(true)
              }}
            >
              <ImageIcon size={18} color={Colors.$iconGeneral} style={{ marginRight: 8 }} />
              <Text variant="default">Upload Photos</Text>
            </TouchableOpacity>
            {/* ITS-157: post this card to your profile (a listing posts as for sale). */}
            {primaryEntry &&
              (primaryEntry as CollectionItem).quantity > 0 &&
              !collection?.is_wishlist && (
                <TouchableOpacity
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    paddingVertical: 14,
                    paddingHorizontal: 16,
                  }}
                  onPress={() => {
                    setMenuOpen(false)
                    const entry = primaryEntry as CollectionItem
                    router.push({
                      pathname: '/post/new',
                      params: { itemId: String(entry.id) },
                    } as never)
                  }}
                  accessibilityRole="button"
                >
                  <Send size={18} color={Colors.$iconGeneral} style={{ marginRight: 8 }} />
                  <Text variant="default">Share as a post</Text>
                </TouchableOpacity>
              )}
            {canEditManualCard && (
              <TouchableOpacity
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingVertical: 14,
                  paddingHorizontal: 16,
                }}
                onPress={() => {
                  setMenuOpen(false)
                  router.push({
                    pathname: '/collection/add-manual-card',
                    params: {
                      cardId: card.id,
                      gradeConditionId:
                        (primaryEntry as CollectionItem | undefined)?.grade_condition_id ?? '',
                    },
                  })
                }}
                accessibilityRole="button"
              >
                <PencilLine size={18} color={Colors.$iconGeneral} style={{ marginRight: 8 }} />
                <Text variant="default">Edit card</Text>
              </TouchableOpacity>
            )}
            {canEditDetails && (
              <TouchableOpacity
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingVertical: 14,
                  paddingHorizontal: 16,
                }}
                onPress={() => {
                  setMenuOpen(false)
                  setDetailsSheetOpen(true)
                }}
                accessibilityRole="button"
              >
                <NotebookPen size={18} color={Colors.$iconGeneral} style={{ marginRight: 8 }} />
                <Text variant="default">{'Cost, serial & notes'}</Text>
              </TouchableOpacity>
            )}
            {canList && (
              <TouchableOpacity
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingVertical: 14,
                  paddingHorizontal: 16,
                }}
                onPress={() => {
                  setMenuOpen(false)
                  setListSheetOpen(true)
                }}
                accessibilityRole="button"
              >
                <Tag size={18} color={Colors.$iconGeneral} style={{ marginRight: 8 }} />
                <Text variant="default">List for Sale</Text>
              </TouchableOpacity>
            )}
            {canManageListing && (
              <TouchableOpacity
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingVertical: 14,
                  paddingHorizontal: 16,
                }}
                onPress={() => {
                  setMenuOpen(false)
                  setManageSheetOpen(true)
                }}
                accessibilityRole="button"
              >
                <Store size={18} color={Colors.$iconGeneral} style={{ marginRight: 8 }} />
                <Text variant="default">{'Price & listing'}</Text>
              </TouchableOpacity>
            )}
          </View>
        </Modal>
      )}
      {canManagePhotos && primaryEntry && (
        <CollectionItemPhotosModal
          visible={photosModalOpen}
          onDismiss={() => setPhotosModalOpen(false)}
          collectionItemId={String((primaryEntry as any).id)}
        />
      )}
      {canList && (
        <ListForSaleModal
          visible={listSheetOpen}
          onDismiss={() => setListSheetOpen(false)}
          card={card}
          entries={pcEntries}
        />
      )}
      {canEditDetails && (
        <ItemDetailsModal
          visible={detailsSheetOpen}
          onDismiss={() => setDetailsSheetOpen(false)}
          card={card}
          entries={detailEntries}
        />
      )}
      {canManageListing && (
        <ManageListingModal
          visible={manageSheetOpen}
          onDismiss={() => setManageSheetOpen(false)}
          card={card}
          entries={listedEntries}
        />
      )}
      <PriceChangeModal
        cardData={card}
        visible={!!priceChangeEntry}
        onDismiss={() => setPriceChangeEntry(null)}
        data={priceChangeEntry}
      />
    </View>
  )
}

// ─── Grade / Options bar ─────────────────────────────────────────────────────

type EntryActions = {
  onGrade: () => void
  /** Only for the owner's saved rows (photos, listing, editing a manual card). */
  onOptions?: () => void
  disabled: boolean
  gradeOnboardingTarget?: OnboardingStepId
}

// Two contexts so registering the actions doesn't re-render the entries that register them.
const EntryActionsSetterContext = createContext<((actions: EntryActions | null) => void) | null>(
  null
)
const EntryActionsContext = createContext<EntryActions | null>(null)

/**
 * Wraps a list row whose CollectionCardItemEntries should hand "+ Grade" / Options to the row's
 * footer (ItemListView's renderFooter → <EntryActionsFooter />), so the bar can run the row's
 * full width under the art. The entries keep the state; the footer only draws the bar.
 */
export function EntryActionsSlot({ children }: { children: React.ReactNode }) {
  const [actions, setActions] = useState<EntryActions | null>(null)
  return (
    <EntryActionsSetterContext.Provider value={setActions}>
      <EntryActionsContext.Provider value={actions}>
        <EntryStepperProvider>{children}</EntryStepperProvider>
      </EntryActionsContext.Provider>
    </EntryActionsSetterContext.Provider>
  )
}

export function EntryActionsFooter() {
  const actions = useContext(EntryActionsContext)
  return actions ? <EntryActionBar {...actions} /> : null
}

/** Short bar; the hit slop makes up the height it gave up. */
const ACTION_BAR_HEIGHT = 26
const ACTION_ICON_SIZE = 13

// Depth (picked from a few treatments on PR #86): the bar is lifted (a soft shadow up onto the
// row), and each button's face is sunk in under a lit rim along its top edge, like an active
// tab, with a little light along its floor.
// The shading reads as light from above in either theme, like a shadow (CLAUDE.md's
// shadowColor exception), so it's white / black at low alpha rather than theme tokens.
const lit = (a: number) => Colors.rgba(Colors.white, a) as string
const shade = (a: number) => Colors.rgba(Colors.black, a) as string
const BAR_LIFT = { y: 2, radius: 4, opacity: 0.22 }
const FACE_INSET = { height: 5, alpha: 0.24 }
const RIM_ALPHA = 0.45
const FLOOR_ALPHA = 0.15

/** The sunk-in face: rim, shade falling in below it, and floor light, over the button's fill. */
function InsetFace() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient
        colors={[shade(FACE_INSET.alpha), shade(0)]}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: FACE_INSET.height }}
      />
      <View
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 1,
          backgroundColor: lit(RIM_ALPHA),
        }}
      />
      <View
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: 1,
          backgroundColor: lit(FLOOR_ALPHA),
        }}
      />
    </View>
  )
}

/**
 * "+ Grade" (taking the width) and Options, edge to edge along the bottom of a collection row.
 * Solid fills, darker than the tabs around them: Grade the primary colour, Options a mid grey.
 */
function EntryActionBar({ onGrade, onOptions, disabled, gradeOnboardingTarget }: EntryActions) {
  const grade = (
    <TouchableOpacity
      onPress={onGrade}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel="Add a grade"
      hitSlop={{ top: 10, bottom: 8, left: 8 }}
      style={{
        flex: 1,
        height: ACTION_BAR_HEIGHT,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
        backgroundColor: Colors.$backgroundPrimaryHeavy,
      }}
    >
      <InsetFace />
      <Plus size={ACTION_ICON_SIZE} color={Colors.$iconOnFill} strokeWidth={2.5} />
      <Text style={{ fontSize: 12, lineHeight: 15, fontWeight: '600', color: Colors.$textOnFill }}>
        Grade
      </Text>
    </TouchableOpacity>
  )
  return (
    <View
      style={{
        flexDirection: 'row',
        alignSelf: 'stretch',
        height: ACTION_BAR_HEIGHT,
        opacity: disabled ? 0.5 : 1,
        // A fill of its own: iOS draws the lift's shadow from the bar's shape.
        backgroundColor: Colors.$backgroundPrimaryHeavy,
        shadowColor: Colors.black,
        shadowOffset: { width: 0, height: -BAR_LIFT.y },
        shadowOpacity: BAR_LIFT.opacity,
        shadowRadius: BAR_LIFT.radius,
      }}
    >
      {gradeOnboardingTarget ? (
        <OnboardingTarget id={gradeOnboardingTarget} style={{ flex: 1 }}>
          {grade}
        </OnboardingTarget>
      ) : (
        grade
      )}
      {onOptions && (
        <TouchableOpacity
          onPress={onOptions}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel="Item options"
          hitSlop={{ top: 10, bottom: 8, right: 8 }}
          style={{
            height: ACTION_BAR_HEIGHT,
            paddingHorizontal: 12,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 3,
            backgroundColor: Colors.$backgroundNeutralIdle,
            // A shaded seam between the two.
            borderLeftWidth: 1,
            borderLeftColor: shade(0.18),
          }}
        >
          <InsetFace />
          <EllipsisVertical size={ACTION_ICON_SIZE} color={Colors.$iconDefault} />
          <Text style={{ fontSize: 12, lineHeight: 15, fontWeight: '600' }}>Options</Text>
        </TouchableOpacity>
      )}
    </View>
  )
}

const AddVariantModal = ({
  collection,
  item,
  visible,
  onDismiss,
  entries,
}: {
  entries: Partial<CollectionItemRow>[]
  collection: CollectionLike
  item: TCard
  visible: boolean
  onDismiss: () => void
}) => {
  const qc = useQueryClient()
  const { data: gradeData } = useGradingConditions()

  const insets = useSafeAreaInsets()
  const contentInsets = getContentInsets(insets)

  const [saving, setSaving] = useState(false)

  const initialDraft = useMemo<EditCollectionArgsItem>(() => {
    return {
      ref_id: item?.id,
      quantity: 0,
      grading_company: null,
      grade_condition_id: null,
      collection_id: collection?.id,
      item_kind: 'card',
    }
  }, [item?.id, gradeData])

  const [draft, setDraft] = useState<EditCollectionArgsItem>(initialDraft)

  useEffect(() => {
    setDraft(initialDraft)
  }, [initialDraft])

  const collectionItemsKey = useMemo(
    () => [...qk.collectionItems(collection?.id), 'cardId', item?.id],
    [collection?.id, item?.id]
  )

  const company = useMemo(
    () => gradeData?.find((c) => c.slug === draft.grading_company),
    [draft, gradeData]
  )
  const gradeIdx = useMemo(
    () => company?.grades.findIndex((g) => g.id === draft.grade_condition_id),
    [company, draft]
  )

  const isComplete = (draft: EditCollectionArgsItem) =>
    Boolean(draft.grading_company && draft.grade_condition_id)

  const isEqualToInitial = (draft: EditCollectionArgsItem) =>
    draft.quantity === initialDraft.quantity &&
    draft.grading_company === initialDraft.grading_company &&
    draft.grade_condition_id === initialDraft.grade_condition_id

  const variantsEqual = (a?: string[] | null, b?: string[] | null) => {
    const aVariants = a ?? []
    const bVariants = b ?? []
    if (aVariants.length !== bVariants.length) return false
    return aVariants.every((variant, idx) => variant === bVariants[idx])
  }

  const alreadyExists = useCallback(
    (incoming: EditCollectionArgsItem) => {
      const currentEntries =
        qc.getQueryData<Partial<CollectionItem>[]>(collectionItemsKey) ?? entries ?? []
      return currentEntries.some(
        (e) =>
          e.grade_condition_id === incoming.grade_condition_id &&
          variantsEqual(
            e.variants as string[] | undefined,
            incoming.variants as string[] | undefined
          )
      )
    },
    [collectionItemsKey, entries, qc]
  )

  const enableSave = useMemo(() => {
    return !(!isComplete(draft) || isEqualToInitial(draft) || alreadyExists(draft))
  }, [alreadyExists, draft])

  const updateDraft = (patch: Partial<typeof initialDraft>) => {
    setDraft((prev) => ({ ...prev, ...patch }))
  }

  const defaultGrader = gradeData?.find((grader) => grader.name.toLocaleLowerCase() === 'psa')

  return (
    <Modal visible={visible} onDismiss={onDismiss}>
      <View className="flex flex-col gap-4 py-4 w-full">
        <View className="flex flex-row gap-4 w-full">
          <Select
            defaultValue={
              defaultGrader
                ? {
                    value: defaultGrader?.id,
                    label: defaultGrader?.slug.toLocaleLowerCase(),
                  }
                : undefined
            }
            value={
              company
                ? {
                    value: company.id,
                    label: company.slug.toLocaleUpperCase(),
                  }
                : undefined
            }
            onValueChange={(option) => {
              const company = gradeData?.find((c) => c.id === option?.value)
              updateDraft({
                grading_company: company?.slug ?? null,
                // reset condition when company changes
                grade_condition_id: null,
              })
            }}
            style={{
              flex: 1.0,
            }}
          >
            <SelectTrigger label="Format">
              <SelectValue />
            </SelectTrigger>
            <SelectContent insets={contentInsets} side="top" sideOffset={12}>
              <SelectGroup>
                {gradeData?.map((gradingCompany) => (
                  <SelectItem
                    groupItem
                    key={gradingCompany.id}
                    label={gradingCompany.slug.toLocaleUpperCase()}
                    value={gradingCompany.id}
                  >
                    {gradingCompany.slug}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>

          <Select
            style={{
              flex: 1,
            }}
            disabled={!draft.grading_company}
            value={
              gradeIdx !== undefined && gradeIdx >= 0 && company?.grades[gradeIdx]
                ? {
                    value: String(gradeIdx),
                    label: String(company.grades[gradeIdx].grade_value),
                  }
                : undefined
            }
            onValueChange={(option) => {
              const gradeIdx = Number(option?.value)
              if (isFinite(gradeIdx)) {
                const grade = company?.grades[gradeIdx]
                const grade_condition = {
                  ...grade,
                  company_id: company?.id,
                }
                updateDraft({ grade_condition_id: grade?.id, grade_condition })
              }
            }}
          >
            <SelectTrigger label="Condition" disabled={!draft.grading_company}>
              <SelectValue>
                <View
                  style={{
                    flex: 1,
                    justifyContent: 'flex-end',
                    alignContent: 'flex-end',
                  }}
                >
                  {company && draft.grade_condition_id && (
                    <Text style={{ textAlign: 'right' }}>
                      {formatPrice(
                        getGradedPrice({
                          card: item,
                          graders: gradeData ?? [],
                          gradeId: draft.grade_condition_id,
                        }) ?? undefined
                      )}
                    </Text>
                  )}
                </View>
              </SelectValue>
            </SelectTrigger>
            <SelectContent insets={contentInsets} side="top" sideOffset={12}>
              <NativeSelectScrollView>
                <SelectGroup>
                  {company?.grades.map((grade, index) => (
                    <SelectItem
                      key={`${grade.id}-${grade.grade_value}`}
                      label={`${grade.grade_value}`}
                      value={String(index)}
                      groupItem
                    >
                      <View
                        style={{
                          flex: 1,
                          justifyContent: 'flex-end',
                          alignContent: 'flex-end',
                        }}
                      >
                        <Text style={{ textAlign: 'right' }}>
                          {formatPrice(
                            getGradedPrice({
                              card: item,
                              graders: gradeData ?? [],
                              gradeId: grade.id,
                            }) ?? undefined
                          )}
                        </Text>
                      </View>
                    </SelectItem>
                  ))}
                </SelectGroup>
              </NativeSelectScrollView>
            </SelectContent>
          </Select>
        </View>

        <View className="flex-col grow-0 shrink">
          <VariantsSelect
            card={item}
            inputProps={{
              onItemsChange: (items) => {
                updateDraft({
                  variants: items.map((i) => i.name),
                })
              },
            }}
          />
        </View>
        {alreadyExists(draft) && draft.grade_condition_id && (
          <View
            style={{
              width: '100%',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              marginTop: 4,
            }}
          >
            <TriangleAlert size={20} color={Colors.$textDanger} />
            <Text style={{ color: Colors.$textDanger }}>{'Collection type already exists.'}</Text>
          </View>
        )}
        <View
          style={{
            flexDirection: 'row',
            gap: 12,
          }}
        >
          <Button
            size="lg"
            style={{
              flex: 1,
            }}
            variant="default"
            onPress={() => {
              onDismiss()
            }}
          >
            <Undo2 size={24} color={Colors.$iconDefault} />
            <Text variant={'large'}>Back</Text>
          </Button>
          <Button
            style={{
              flex: 1,
            }}
            disabled={!enableSave}
            size="lg"
            variant="primary"
            onPress={() => {
              setSaving(true)
              if (collection.id) {
                qc.setQueryData<Partial<CollectionItem>[]>(collectionItemsKey, (prev) => {
                  const current = prev ?? []
                  const exists = current.some(
                    (e) =>
                      e.grade_condition_id === draft.grade_condition_id &&
                      variantsEqual(
                        e.variants as string[] | undefined,
                        draft.variants as string[] | undefined
                      )
                  )
                  if (exists) return current
                  return [...current, { id: uuidv4(), ...draft }]
                })
              }
              setSaving(false)
              onDismiss()
            }}
          >
            {saving ? (
              <Spinner color={Colors.$iconOnFill} />
            ) : (
              <Plus size={24} color={Colors.$iconDefault} />
            )}
            <Text variant={'large'}>Add</Text>
          </Button>
        </View>
      </View>
    </Modal>
  )
}
