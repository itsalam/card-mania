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
import { CORNER_TAB_RADIUS, CornerTab, CornerTabButton } from '@/components/tcg-card/CornerTab'
import { Spinner } from '@/components/ui/spinner'
import { TCard } from '@/constants/types'
import { LIST_ROW_INNER_RADIUS, ROW_CONTENT_PADDING } from '@/features/tcg-card-views/ListCard'
import type { OnboardingStepId } from '@/features/onboarding'
import { OnboardingTarget, useOnboardingStore } from '@/features/onboarding'
import { CollectionItemRow } from '@/lib/store/functions/types'
import {
  EllipsisVertical,
  Image as ImageIcon,
  NotebookPen,
  PencilLine,
  Plus,
  Store,
  Tag,
  TriangleAlert,
  Undo2,
} from 'lucide-react-native'
import Svg, { Path } from 'react-native-svg'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { StyleProp, View, ViewStyle } from 'react-native'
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
import { useRequiredUserId } from '@/lib/store/useUserStore'
import { InfiniteData, useQueryClient } from '@tanstack/react-query'
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated'
import { router } from 'expo-router'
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
          // Fill the row's accessory column so the options tab (pinned to this view's bottom)
          // reaches the row's bottom edge even when the art is taller than the entries.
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

      {/* "+ Grade" and Options share one shoulder-cutout tab across the item's bottom edge (the
          twin of its top-right expand tab). Grade keeps its primary fill and takes the width left
          over from Options; the tab's inner side butts against the art, so it has no fillet there.
          It sits below the entries and is offset past the row's bottom content padding so it's
          flush with the item's edges. */}
      <View
        style={{
          alignSelf: 'stretch',
          marginTop: 'auto',
          marginBottom: -ROW_CONTENT_PADDING,
          opacity: isLoadingOuter ? 0.5 : 1,
        }}
      >
        <CornerTab
          corner="bottom-right"
          tone="neutral"
          // Grade alone fills the whole tab, so the shoulder up the item's edge takes its colour.
          tint={canManagePhotos ? undefined : Colors.$backgroundPrimaryMedium}
          leadingShoulder={false}
          outerRadius={LIST_ROW_INNER_RADIUS}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            {(() => {
              const gradeButton = (
                <View style={{ flexGrow: 1 }}>
                  <GradeArtCutout />
                  <CornerTabButton
                    icon={Plus}
                    label="Grade"
                    disabled={isLoadingOuter}
                    hitSlop={{ top: 8, bottom: 8 }}
                    accessibilityLabel="Add a grade"
                    style={{
                      flexGrow: 1,
                      backgroundColor: Colors.$backgroundPrimaryMedium,
                    }}
                    onPress={() => {
                      setShowModal(true)
                      if (onboardingTargets) {
                        useOnboardingStore
                          .getState()
                          .advanceIfCurrentStep(onboardingTargets.gradeButton)
                      }
                    }}
                  />
                </View>
              )
              return onboardingTargets ? (
                <OnboardingTarget id={onboardingTargets.gradeButton} style={{ flexGrow: 1 }}>
                  {gradeButton}
                </OnboardingTarget>
              ) : (
                gradeButton
              )
            })()}
            {canManagePhotos && (
              <CornerTabButton
                icon={EllipsisVertical}
                label="Options"
                disabled={isLoadingOuter}
                hitSlop={{ top: 8, bottom: 8, right: 8 }}
                accessibilityLabel="Item options"
                onPress={() => setMenuOpen(true)}
              />
            )}
          </View>
        </CornerTab>
      </View>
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
                <Text variant="default">List for sale</Text>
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

/**
 * The art's bottom-right corner, rounded off and handed to "+ Grade": a quarter-round of the
 * button's fill reaching left from its bottom-left corner over the art (the accessories render
 * after the art, so on top of it). The art reads as rounding away from the button, and the
 * button's left edge curves out into the row's bottom edge. Rows whose art stops short of the
 * bottom get the same curve over the empty glass. Same radius as the tabs' corners and shoulders.
 */
const GRADE_ART_CUTOUT = CORNER_TAB_RADIUS

function GradeArtCutout() {
  const r = GRADE_ART_CUTOUT
  return (
    <Svg
      width={r}
      height={r}
      pointerEvents="none"
      style={{ position: 'absolute', left: -r, bottom: 0 }}
    >
      {/* Everything in the r×r box outside the circle centred on its top-left corner. */}
      <Path
        d={`M${r} 0 L${r} ${r} L0 ${r} A${r} ${r} 0 0 0 ${r} 0 Z`}
        fill={Colors.$backgroundPrimaryMedium}
      />
    </Svg>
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
              <Spinner color={Colors.$textDefaultLight} />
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
