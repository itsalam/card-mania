import { useCardQuery } from '@/client/card'
import { Graders, useGradingConditions } from '@/client/card/grading'
import { suggestedVariantsOptions, Variant } from '@/client/collections/items'

import { useEditCollectionItem } from '@/client/collections/mutate'
import { CollectionItem, CollectionLike, EditCollectionArgsItem } from '@/client/collections/types'
import { gradePriceKey, parseGrade } from '@/components/tcg-card/GradeBadge'
import { getGradedPrice } from '@/components/tcg-card/helpers'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { TextField } from '@/components/ui/input/base-input'
import { useInputColors } from '@/components/ui/input/provider'
import { styles } from '@/components/ui/input/styles'
import { useEntryStepper } from '@/components/collections/items/entry-stepper-context'
import { Label } from '@/components/ui/label'
import { Modal } from '@/components/ui/modal'
import {
  MultiChipInput,
  MultiChipInputProps,
} from '@/components/ui/multi-select-input/multi-select-input'
import { NumberTicker } from '@/components/ui/number-ticker'
import { Separator } from '@/components/ui/separator'
import { SkeletonText, Text } from '@/components/ui/text'
import { formatPrice } from '@/components/utils'
import { TCard } from '@/constants/types'
import type { OnboardingStepId } from '@/features/onboarding'
import { OnboardingTarget, useOnboardingStore } from '@/features/onboarding'
import { useEffectiveColorScheme } from '@/features/settings/hooks/effective-color-scheme'
import { qk } from '@/lib/store/functions/helpers'
import { CollectionItemRow } from '@/lib/store/functions/types'
import { useQueryClient } from '@tanstack/react-query'
import { debounce } from 'lodash'
import { Check, DollarSign, GripVertical, Pencil, Tag, Trash2, X } from 'lucide-react-native'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Pressable, View } from 'react-native'
import ReanimatedSwipeable, {
  SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable'
import Animated, { FadeOutRight, SharedValue } from 'react-native-reanimated'
import { Colors, TouchableOpacity, Typography } from 'react-native-ui-lib'

const ATag = Animated.createAnimatedComponent(Tag)

const AccessoryTag = ({ size = 24 }: { size?: number }) => {
  const { color } = useInputColors()
  //@ts-ignore
  return <ATag size={size} color={color} />
}

export const VariantsSelect = ({
  card,
  inputProps = {},
}: {
  card: TCard
  onChange?: () => {}
  inputProps?: Partial<MultiChipInputProps<Partial<Variant> & Pick<Variant, 'id' | 'name'>>>
}) => {
  const qc = useQueryClient()

  const fetchSuggestions = useCallback(
    (q?: string) => {
      const search = (q ?? '').trim()
      if (!card?.id) return Promise.resolve([])
      return qc
        .fetchQuery(suggestedVariantsOptions({ cardId: card?.id, search }))
        .then((allTags) => {
          return allTags
        })
    },
    [qc]
  )

  return (
    <MultiChipInput<Partial<Variant> & Pick<Variant, 'id' | 'name'>>
      leadingAccessory={<AccessoryTag />}
      placeholder={'Variants'}
      floatingPlaceholder
      fetchSuggestions={fetchSuggestions}
      extractCat={() => 'general'}
      unique
      {...inputProps}
    />
  )
}

export type PriceModalPayload = {
  draft: EditCollectionArgsItem
  updateDraft: (patch: Partial<EditCollectionArgsItem>) => void
  onDelete: () => void
  price: number | null
  currentGrade: { grade_value: number; label: string; id: string } | undefined
  currentGrader: Graders | undefined
}

// Bare stepper (no floating box/border) so the entry band is its only frame.
const ENTRY_STEPPER_STYLE = {
  borderWidth: 0,
  backgroundColor: 'transparent',
  paddingVertical: 0,
  paddingHorizontal: 0,
}

// Hairline vertical rule between an entry's grade / price / quantity segments.
function EntryDivider() {
  return (
    <View
      style={{
        width: 1,
        alignSelf: 'stretch',
        marginVertical: 4,
        // Tight, so the price gets the width.
        marginHorizontal: 4,
        backgroundColor: Colors.rgba(Colors.$outlineNeutral, 0.6),
      }}
    />
  )
}

function GradeLabel({ priceKey }: { priceKey: string }) {
  const parsed = parseGrade(priceKey)
  if (!parsed) return null
  const isRaw = parsed === 'raw'
  return (
    <Text variant="stats" numberOfLines={1} style={{ fontSize: 12, color: Colors.$textNeutral }}>
      {isRaw ? 'RAW' : parsed.company}
      {!isRaw && parsed.grade !== '' && (
        <Text
          variant="stats"
          style={{ fontSize: 12, fontWeight: '700', color: Colors.$textDefault }}
        >
          {` ${parsed.grade}`}
        </Text>
      )}
    </Text>
  )
}

export const CollectionItemEntry = ({
  collection,
  collectionItem,
  onDelete,
  card,
  editable,
  isLoading,
  onPriceModalOpen,
  showDelete,
  onboardingTargetId,
  isFirst = true,
}: {
  showDelete: boolean
  collection?: CollectionLike
  collectionItem?: Partial<CollectionItemRow>
  onDelete?: () => void
  card: TCard | null
  editable?: boolean
  isLoading?: boolean
  onPriceModalOpen?: (data: PriceModalPayload) => void
  /** Set only for the one entry row a caller wants coach-marked (see the add-card tour's
   *  "first result" targeting in add-to-collections/components.tsx) — wraps the quantity ticker
   *  in an OnboardingTarget when present, otherwise renders it plain. */
  onboardingTargetId?: OnboardingStepId
  /** Entries stack with no gap and share one hairline: only the first draws a top border. */
  isFirst?: boolean
}) => {
  const { data: gradeData, error } = useGradingConditions()
  const [hide, setHide] = useState(false)
  // In a collection row the − / + stay hidden until the row or its Options is tapped.
  const stepper = useEntryStepper()
  const stepperCollapsed = Boolean(stepper && !stepper.shown)
  const qc = useQueryClient()

  const editableItem = useEditCollectionItem(
    collectionItem?.collection_id || collection?.id,
    card?.id,
    collectionItem?.id
  )

  const { data: cardData } = useCardQuery(card?.id)

  const initialDraft = useMemo(() => {
    const gradeFormat = gradeData?.find((c) => c.slug === collectionItem?.grading_company)
    const grade =
      currentGrade ?? gradeFormat?.grades.find((g) => g.id === collectionItem?.grade_condition_id)

    return {
      collection_id: collection?.id,
      ref_id: card?.id,
      quantity: collectionItem?.quantity ?? 0,
      grading_company: gradeFormat?.slug ?? null,
      grade_condition_id: collectionItem?.grade_condition?.id ?? grade?.id ?? null,
      item_kind: 'card' as const,
    }
  }, [collection?.id, card?.id, collectionItem, gradeData])

  const [draft, setDraft] = useState<EditCollectionArgsItem>(initialDraft)

  const currentGrader = useMemo(() => {
    if (!gradeData || !collectionItem?.grade_condition_id) return undefined
    const gradingCompany = gradeData.find((gd) =>
      gd.grades.some((grade) => grade.id === collectionItem.grade_condition_id)
    )

    return gradingCompany
  }, [gradeData, collectionItem?.grade_condition_id])

  const currentGrade = useMemo(() => {
    return currentGrader?.grades.find((grade) => grade.id === collectionItem?.grade_condition_id)
  }, [currentGrader])

  // Refs so the stable debounce below always calls the latest logic without
  // being recreated (useMutation returns a new object reference every render,
  // which was causing a new debounce instance per render — old timers were
  // never cancelled, firing stale INSERTs and producing duplicate rows).
  const editableItemRef = useRef(editableItem)
  editableItemRef.current = editableItem
  // Prefer the resolved card from useCardQuery over the (possibly partial, still-
  // populating) prefetch prop, so ensure_card_stub seeds the fullest data available
  // when the row is first created from a search handoff.
  const cardRef = useRef<TCard | null>(card)
  cardRef.current = cardData ?? card
  const initialDraftRef = useRef(initialDraft)
  initialDraftRef.current = initialDraft
  // Tracks the most-recently committed draft so the debounce can detect a rollback.
  // Updated synchronously at every setDraft call site (not via useEffect) so it is
  // always current by the time the 1000ms debounce fires.
  const draftRef = useRef(draft)

  useEffect(() => {
    setDraft(initialDraft)
    draftRef.current = initialDraft
  }, [initialDraft])

  // Created once — never recreated, so its internal timer is always the same.
  const mutateDebounce = useMemo(
    () =>
      debounce((draft: EditCollectionArgsItem, patch: Partial<EditCollectionArgsItem>) => {
        const merged = { ...draft, ...patch }
        const id = initialDraftRef.current
        if (
          merged.quantity === id.quantity &&
          merged.grading_company === id.grading_company &&
          merged.grade_condition_id === id.grade_condition_id
        )
          return
        // If the component was reset (e.g., rollback) while this debounce was pending,
        // draftRef.current will no longer match the captured merged values — skip the
        // server write to prevent the rolled-back cache from being overwritten.
        const cur = draftRef.current
        if (
          cur.quantity !== merged.quantity ||
          cur.grade_condition_id !== merged.grade_condition_id ||
          cur.grading_company !== merged.grading_company
        )
          return
        editableItemRef.current.mutate(
          { item: merged, card: cardRef.current ?? undefined },
          {
            onSuccess: (res) => {
              if (res) setDraft(res as EditCollectionArgsItem)
            },
            onError: (...e) => {
              console.error({ e })
              setHide(false)
              setDraft(draft)
            },
          }
        )
      }, 1000),
    [] // intentionally empty — stable for component lifetime
  )

  const deleteEntry = useCallback(
    (draft: EditCollectionArgsItem) => {
      mutateDebounce.cancel()
      editableItemRef.current.mutate(
        { delete: true, item: { ...draft, quantity: 0 } },
        {
          onSettled: () => {
            setHide(true)
            onDelete?.()
          },
          onError: (a) => console.log(a),
        }
      )
    },
    [mutateDebounce, onDelete]
  )

  const updateDraft = (patch: Partial<typeof initialDraft>) => {
    if (patch.quantity === 0 && (draft.quantity ?? 0) > 0) {
      deleteEntry(draft)
    } else {
      setDraft((prev) => ({ ...prev, ...patch }))
      draftRef.current = { ...draftRef.current, ...patch }

      // Immediately reflect the patch in the query cache so that add-card.tsx's
      // cache subscriber detects the change without waiting for the 1000ms debounce
      // + server round-trip. The debounced mutate still handles persistence.
      const itemCollectionId = collectionItem?.collection_id || collection?.id
      if (itemCollectionId && card?.id && collectionItem?.id) {
        qc.setQueryData<CollectionItem[]>(
          [...qk.collectionItems(itemCollectionId), 'cardId', card.id],
          (prev) =>
            prev?.map((item) =>
              item.id === collectionItem.id ? ({ ...item, ...patch } as CollectionItem) : item
            ) ?? prev
        )
      }

      mutateDebounce(draft, patch)
    }
  }

  const price = useMemo(() => {
    const cardForPrice = card ?? cardData
    if (cardForPrice && gradeData) {
      return getGradedPrice({ card: cardForPrice, graders: gradeData, gradeId: currentGrade?.id })
    } else return null
  }, [card, cardData, gradeData, currentGrade])
  const scheme = useEffectiveColorScheme() // 'light' | 'dark' | null
  const swipeableRef = useRef<SwipeableMethods>(null)
  //TODO: Implement modal overriwte/selling options

  const renderRightActions = useCallback(
    (_progress: SharedValue<number>, _translation: SharedValue<number>) => (
      <View style={{ flexDirection: 'row', marginLeft: 12 }}>
        <TouchableOpacity
          onPress={() => {
            swipeableRef.current?.close()
            deleteEntry(draft)
          }}
          disabled={isLoading}
          style={{
            backgroundColor: Colors.$backgroundDangerHeavy ?? '#d9534f',
            justifyContent: 'center',
            alignItems: 'center',
            width: 48,
            opacity: isLoading ? 0.4 : 1,
          }}
        >
          <Trash2 size={20} color={'white'} />
        </TouchableOpacity>
        {editable && (
          <TouchableOpacity
            onPress={() => {
              swipeableRef.current?.close()
              onPriceModalOpen?.({
                draft,
                updateDraft,
                onDelete: () => deleteEntry(draft),
                price,
                currentGrade,
                currentGrader,
              })
            }}
            disabled={isLoading}
            style={{
              backgroundColor: Colors.$backgroundNeutralLight,
              justifyContent: 'center',
              alignItems: 'center',
              width: 56,
              gap: 2,
              opacity: isLoading ? 0.4 : 1,
            }}
            accessibilityRole="button"
            accessibilityLabel="Edit entry"
          >
            <Pencil size={20} color={Colors.$iconDefault} />
          </TouchableOpacity>
        )}
      </View>
    ),
    [
      deleteEntry,
      draft,
      isLoading,
      editable,
      onPriceModalOpen,
      updateDraft,
      price,
      currentGrade,
      currentGrader,
    ]
  )

  return !hide ? (
    <Animated.View
      exiting={FadeOutRight}
      key={scheme + (!hide ? 'show' : '')}
      style={{ position: 'relative' }}
    >
      <ReanimatedSwipeable
        ref={swipeableRef}
        enabled={showDelete && !isLoading}
        renderRightActions={showDelete ? renderRightActions : undefined}
        rightThreshold={40}
        overshootRight={false}
        // Each entry is a full-width band, edge to edge from the card art to the item's right
        // edge, so only its top and bottom are bordered (the art and the item's own border close
        // the sides). Stays opaque: it covers the swipe actions behind it.
        childrenContainerStyle={{
          zIndex: 1,
          backgroundColor: Colors.$backgroundElevated,
          borderTopWidth: isFirst ? 1 : 0,
          borderBottomWidth: 1,
          borderColor: Colors.rgba(Colors.$outlineNeutral, 0.5),
        }}
      >
        <Pressable
          onPress={stepper?.toggle}
          disabled={!stepper}
          accessibilityRole={stepper ? 'button' : undefined}
          accessibilityLabel={
            stepper ? (stepper.shown ? 'Hide quantity controls' : 'Change quantity') : undefined
          }
          style={{
            position: 'relative',
            width: '100%',
            paddingVertical: 8,
            paddingLeft: 12,
            display: 'flex',
            flexDirection: 'column',
            paddingRight: editable ? 0 : 6,
          }}
        >
          <View
            style={{
              width: '100%',
              alignItems: 'center',
              display: 'flex',
              flexDirection: 'row',
            }}
          >
            {/* Grade as plain text right before the stepper ("PSA 10", "RAW") — no pill. */}
            <GradeLabel priceKey={gradePriceKey(currentGrader?.slug, currentGrade?.grade_value)} />
            <EntryDivider />
            {/* The price takes all the width the grade, quantity and grip leave, at full size;
                everything else keeps its natural width. */}
            <View
              style={{
                flexGrow: 1,
                flexShrink: 1,
                minWidth: 0,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: 4,
              }}
            >
              {/* ITS-136: a manual card's price is its owner's estimate, not a market price. */}
              {price && (card?.is_manual || cardData?.is_manual) ? (
                <Text
                  variant="small"
                  accessibilityLabel="Estimate"
                  style={{ fontSize: 10, color: Colors.$textNeutral }}
                >
                  Est.
                </Text>
              ) : null}
              <SkeletonText
                numberOfLines={1}
                className="text-base uppercase font-spaceMono"
                defaultDimensions={{ height: 15, width: 66 }}
                style={price ? null : { color: Colors.$textNeutralLight }}
                loading={isLoading ?? false}
              >
                {/* ITS-133: no price for this grade counts as $0; say so. */}
                {price ? formatPrice(price) : 'No price'}
              </SkeletonText>
              {/* Quantity sits on the right, just left of the grip: "$price × [− n +]". */}
              <X size={8} color={Colors.$iconDefault} />
            </View>
            <EntryDivider />
            {stepperCollapsed ? (
              // Read-only count until the row is tapped; same width as the stepper's number.
              <Text
                className="text-base font-spaceMono"
                accessibilityLabel={`Quantity ${draft.quantity ?? 0}`}
                style={{
                  minWidth: 28,
                  paddingHorizontal: 6,
                  textAlign: 'center',
                  opacity: isLoading ? 0.6 : 1,
                }}
              >
                {String(draft.quantity ?? 0)}
              </Text>
            ) : (
              (() => {
                const ticker = (
                  <NumberTicker
                    disabled={isLoading}
                    containerStyle={{ opacity: isLoading ? 0.6 : 1 }}
                    stepperProps={{ small: true, style: ENTRY_STEPPER_STYLE }}
                    min={0}
                    // ITS-137: a serial number is one physical copy.
                    max={collectionItem?.serial_number ? 1 : 999}
                    initialNumber={isLoading ? undefined : (draft.quantity ?? 0)}
                    onChangeNumber={(n) => {
                      updateDraft({ quantity: n })
                      if (onboardingTargetId) {
                        useOnboardingStore.getState().advanceIfCurrentStep(onboardingTargetId)
                      }
                    }}
                  />
                )
                return onboardingTargetId ? (
                  <OnboardingTarget id={onboardingTargetId}>{ticker}</OnboardingTarget>
                ) : (
                  ticker
                )
              })()
            )}
            {showDelete && <EntryDivider />}
            {showDelete && (
              // Swipe affordance only — the row's actions live behind the swipe.
              <View style={{ opacity: isLoading ? 0.4 : 1 }} pointerEvents="none">
                <GripVertical
                  size={16}
                  color={Colors.$iconNeutral ?? Colors.$iconDefault}
                  strokeWidth={1.5}
                />
              </View>
            )}
          </View>
          {collectionItem?.serial_number ? (
            // ITS-137: the copy's serial number, e.g. "#12/99".
            <Text
              variant="stats"
              numberOfLines={1}
              accessibilityLabel={`Serial number ${collectionItem.serial_number}`}
              style={{ fontSize: 11, paddingTop: 2, color: Colors.$textNeutral }}
            >
              {`#${collectionItem.serial_number.replace(/^#/, '')}`}
            </Text>
          ) : null}
          {collectionItem?.variants?.length ? (
            <View style={{ flexDirection: 'row', paddingTop: 2 }}>
              {collectionItem.variants?.map((v) => (
                <Badge
                  key={v}
                  label={String(v)}
                  size={{ height: 10 }}
                  leftElement={<AccessoryTag size={14} />}
                  labelStyle={{
                    ...Typography.text100,
                    lineHeight: 0,
                    padding: 0,
                  }}
                  containerStyle={{ padding: 3, paddingLeft: 8, paddingRight: 0, borderWidth: 0 }}
                />
              ))}
            </View>
          ) : null}
        </Pressable>
      </ReanimatedSwipeable>
    </Animated.View>
  ) : null
}

export const PriceChangeModal = ({
  cardData: _cardData,
  data,
  onDismiss,
  visible,
}: {
  cardData: TCard
  data: PriceModalPayload | null
  onDismiss: () => void
  visible: boolean
}) => {
  if (!data) return

  const { currentGrader, currentGrade, price, draft, updateDraft, onDelete } = data
  return (
    <Modal visible={visible} onDismiss={onDismiss}>
      <View className="pt-4" style={{ paddingRight: 1, width: '100%', height: '100%' }}>
        <Separator orientation="horizontal" />
        <View className="flex flex-col flex-1 py-4" style={{ width: '100%' }}>
          {/* Header */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'baseline',
              width: '100%',
              gap: 4,
              paddingBottom: 12,
            }}
          >
            <Text variant={'h3'} style={{ fontSize: 24, lineHeight: 26 }}>
              Sell Quantity -{' '}
              <Text
                className="text-base uppercase font-spaceMono"
                style={{
                  color: Colors.$textNeutral,
                  fontSize: 20,
                  lineHeight: 22,
                }}
              >
                {(currentGrader ? `${currentGrader.slug} ` : 'ungraded').toLocaleUpperCase()}
                {currentGrade?.grade_value.toPrecision(2)}
              </Text>
            </Text>
          </View>

          {/* Fields */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'flex-start',
              width: '100%',
            }}
          >
            <View
              style={{
                flex: 0.5,
                alignSelf: 'stretch',
                gap: 2,
                paddingBottom: 8,
                paddingTop: 2,
              }}
            >
              <Label style={[styles.floatingPlaceholderTextStyle]}>Quantity</Label>
              <NumberTicker
                min={0}
                max={999}
                initialNumber={draft.quantity ?? 0}
                onChangeNumber={(n) => updateDraft({ quantity: n })}
                containerStyle={{ marginRight: 0, paddingRight: 0 }}
              />
            </View>

            <X size={20} color={Colors.$outlineDefault} style={{ alignSelf: 'center' }} />
            <View style={{ paddingVertical: 8, flex: 1, marginLeft: 8 }}>
              <TextField
                leadingAccessory={<DollarSign color={Colors.$textDefault} />}
                validate={'number'}
                placeholder="Selling Price"
                floatingPlaceholder
                containerStyle={{ flex: 1 }}
                value={price ? formatPrice(price).slice(1) : '0.00'}
              />
            </View>
          </View>

          <Separator orientation="horizontal" style={{ marginVertical: 12 }} />

          {/* Actions */}
          <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'flex-end' }}>
            <TouchableOpacity
              style={{ flex: 1 }}
              onPress={() => {
                onDelete()
                onDismiss()
              }}
            >
              <Button
                size={'lg'}
                style={{
                  width: '100%',
                  backgroundColor: Colors.$backgroundDangerHeavy ?? '#d9534f',
                }}
              >
                <Trash2 color={'white'} size={16} strokeWidth={2} style={{ marginRight: 4 }} />
                <Text style={{ color: 'white' }}>Delete</Text>
              </Button>
            </TouchableOpacity>

            <TouchableOpacity
              style={{ flex: 1 }}
              onPress={() => {
                updateDraft(draft)
                onDismiss()
              }}
            >
              <Button size={'lg'} style={{ width: '100%' }}>
                <Check
                  color={Colors.$iconDefault}
                  size={16}
                  strokeWidth={2}
                  style={{ marginRight: 4 }}
                />
                <Text>Save</Text>
              </Button>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  )
}
