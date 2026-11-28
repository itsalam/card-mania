// ITS-136: manual entry for cards that aren't in the catalog (docs/collections/manual-cards.md).
//
// Layout: a full-screen form in contained sections (the card; optional details; your copy),
// with category and grade as chip pickers and one primary button at the bottom.
// References: Pangea's "Add a Spot" form, with grouped sections, "(optional)" labels and chip
// pickers (https://mobbin.com/screens/3aa2f236-91c5-40f3-8e65-e14c9ed12c14), and Pinterest's
// "Add section", a name field with chips to pick from
// (https://mobbin.com/screens/9f4e5d8f-8ae7-4444-b3c7-b5152dab53c3).
//
// Adding and saving are one-time commits (CLAUDE.md): the button shows "Adding…" / "Saving…"
// from the tap and the screen closes only once the server confirms.

import { Graders, useGradingConditions } from '@/client/card/grading'
import {
  EMPTY_MANUAL_CARD_FORM,
  formFromCard,
  MANUAL_CARD_CATEGORIES,
  ManualCardForm,
  useCreateManualCard,
  useManualCard,
  useUpdateManualCard,
  validateManualCard,
} from '@/client/collections/manual-card'
import { gradePriceKey } from '@/components/tcg-card/GradeBadge'
import { Button } from '@/components/ui/button'
import { TextField } from '@/components/ui/input/base-input'
import { NumberTicker } from '@/components/ui/number-ticker'
import { Text } from '@/components/ui/text/base-text'
import { TCard } from '@/constants/types'
import { useStores } from '@/lib/store/provider'
import { router } from 'expo-router'
import { DollarSign, X } from 'lucide-react-native'
import React, { useEffect, useMemo, useState } from 'react'
import { Pressable, ScrollView, TouchableOpacity, View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Colors } from 'react-native-ui-lib'
import { useGetCollection } from '../hooks'

function Section({
  title,
  optional,
  children,
}: {
  title: string
  optional?: boolean
  children: React.ReactNode
}) {
  return (
    <View
      style={{
        padding: 14,
        gap: 12,
        borderRadius: 16,
        backgroundColor: Colors.$backgroundElevated,
        borderWidth: 1,
        borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
      }}
    >
      <Text variant="large" style={{ fontWeight: '600' }}>
        {title}
        {optional ? (
          <Text variant="large" style={{ color: Colors.$textNeutral, fontWeight: '400' }}>
            {' (optional)'}
          </Text>
        ) : null}
      </Text>
      {children}
    </View>
  )
}

// Toggle convention (CLAUDE.md): bordered pill, translucent tinted active state.
function Chip({
  label,
  active,
  onPress,
  disabled,
}: {
  label: string
  active: boolean
  onPress: () => void
  disabled?: boolean
}) {
  return (
    // Pressable, not TouchableOpacity: picking a grader re-renders the row mid-press, which left
    // TouchableOpacity's fade stuck half-way. A static style: NativeWind's Pressable drops
    // style functions.
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected: active, disabled }}
      style={{
        borderRadius: 999,
        borderWidth: 1,
        borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
        backgroundColor: active
          ? Colors.rgba(Colors.$backgroundPrimaryHeavy, 0.35)
          : Colors.rgba(Colors.$backgroundDefault, 0.92),
        paddingHorizontal: 12,
        paddingVertical: 6,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <Text variant="small" style={{ color: active ? Colors.$textDefault : Colors.$textNeutral }}>
        {label}
      </Text>
    </Pressable>
  )
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null
  return (
    <Text variant="small" style={{ color: Colors.$textDanger }}>
      {message}
    </Text>
  )
}

function Hint({ children }: { children: string }) {
  return (
    <Text variant="small" style={{ color: Colors.$textNeutral }}>
      {children}
    </Text>
  )
}

function GradePicker({
  graders,
  gradeConditionId,
  onChange,
  disabled,
}: {
  graders: Graders[] | undefined
  gradeConditionId: string | null
  onChange: (id: string | null) => void
  disabled?: boolean
}) {
  const current = graders?.find((g) => g.grades.some((c) => c.id === gradeConditionId))
  const [company, setCompany] = useState<string | null>(current?.slug ?? null)
  useEffect(() => setCompany(current?.slug ?? null), [current?.slug])
  const selected = graders?.find((g) => g.slug === company)

  return (
    <View style={{ gap: 8 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Chip
            label="Raw"
            active={company == null}
            disabled={disabled}
            onPress={() => {
              setCompany(null)
              onChange(null)
            }}
          />
          {graders?.map((g) => (
            <Chip
              key={g.id}
              label={g.slug.toUpperCase()}
              active={company === g.slug}
              disabled={disabled}
              onPress={() => {
                setCompany(g.slug)
                // A graded card needs a grade; default to the top one.
                onChange(g.grades[0]?.id ?? null)
              }}
            />
          ))}
        </View>
      </ScrollView>
      {selected ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {selected.grades.map((c) => (
              <Chip
                key={c.id}
                label={`${c.grade_value}${c.label ? ` ${c.label}` : ''}`}
                active={c.id === gradeConditionId}
                disabled={disabled}
                onPress={() => onChange(c.id)}
              />
            ))}
          </View>
        </ScrollView>
      ) : null}
    </View>
  )
}

/**
 * Create a manual card in `collectionId`, or edit the manual card `cardId` (with the grade of
 * the row it was opened from, whose estimate it edits).
 */
export default function AddManualCard({
  collectionId,
  cardId,
  gradeConditionId: editGradeId,
  initialName,
}: {
  collectionId?: string
  cardId?: string
  gradeConditionId?: string | null
  initialName?: string
}) {
  const isEdit = Boolean(cardId)
  const { data: collection } = useGetCollection({ collectionId: collectionId ?? '' })
  const { data: card } = useManualCard(cardId)
  const { data: graders } = useGradingConditions()
  const create = useCreateManualCard()
  const update = useUpdateManualCard()
  const { cardStore } = useStores()

  const [form, setForm] = useState<ManualCardForm>({
    ...EMPTY_MANUAL_CARD_FORM,
    name: initialName ?? '',
  })
  const [touched, setTouched] = useState(false)

  const editPriceKey = useMemo(() => {
    const grader = graders?.find((g) => g.grades.some((c) => c.id === editGradeId))
    const grade = grader?.grades.find((c) => c.id === editGradeId)
    return gradePriceKey(grader?.slug, grade?.grade_value)
  }, [graders, editGradeId])

  // Edit: prefill once the card arrives.
  const [prefilled, setPrefilled] = useState(false)
  useEffect(() => {
    if (!isEdit || prefilled || !card || (editGradeId && !graders)) return
    setForm(formFromCard(card, editGradeId ?? null, editPriceKey))
    setPrefilled(true)
  }, [isEdit, prefilled, card, graders, editGradeId, editPriceKey])

  const errors = validateManualCard(form)
  const valid = Object.keys(errors).length === 0
  const mutation = isEdit ? update : create
  const set = (patch: Partial<ManualCardForm>) => setForm((f) => ({ ...f, ...patch }))
  const show = (key: keyof typeof errors) => (touched ? errors[key] : undefined)

  const submit = () => {
    setTouched(true)
    if (!valid || mutation.isPending) return
    if (isEdit && cardId) {
      update.mutate(
        { cardId, form },
        {
          onSuccess: (row) => {
            // The card detail view reads a persisted card cache; refresh it in place.
            if (row && card) {
              cardStore.getState().setCard(cardId, { ...card, ...(row as Partial<TCard>) } as TCard)
            }
            router.back()
          },
        }
      )
    } else if (collectionId) {
      create.mutate({ collectionId, form }, { onSuccess: () => router.back() })
    }
  }

  const title = isEdit ? 'Edit card' : 'Add a card manually'
  const action = isEdit
    ? update.isPending
      ? 'Saving…'
      : 'Save'
    : create.isPending
      ? 'Adding…'
      : `Add to ${collection?.name ?? 'collection'}`
  const error = (mutation.error as { message?: string } | null)?.message

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: Colors.$backgroundDefault }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 16,
          paddingVertical: 12,
          gap: 12,
        }}
      >
        <TouchableOpacity
          onPress={() => router.back()}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Cancel"
        >
          <X size={24} color={Colors.$iconDefault} />
        </TouchableOpacity>
        <Text variant="h3" style={{ flex: 1 }}>
          {title}
        </Text>
      </View>

      <KeyboardAwareScrollView
        bottomOffset={24}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 32 }}
      >
        {!isEdit ? (
          <Hint>
            {
              "For cards that aren't in the catalog. Only you can find it in search; others see it where you show it, like a public collection or a listing."
            }
          </Hint>
        ) : null}

        <Section title="Card">
          <View style={{ gap: 4 }}>
            <TextField
              placeholder="Title"
              floatingPlaceholder
              value={form.name}
              onChangeText={(name) => set({ name })}
              maxLength={200}
              autoCapitalize="words"
              accessibilityLabel="Title"
            />
            <FieldError message={show('name')} />
          </View>
          <View style={{ gap: 6 }}>
            <Text variant="small" style={{ color: Colors.$textNeutral }}>
              Category
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {MANUAL_CARD_CATEGORIES.map((c) => (
                <Chip
                  key={c}
                  label={c === 'Pokemon' ? 'Pokémon' : c}
                  active={form.category === c}
                  onPress={() => set({ category: c })}
                />
              ))}
            </View>
            <FieldError message={show('category')} />
          </View>
        </Section>

        <Section title="Details" optional>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1, gap: 4 }}>
              <TextField
                placeholder="Year"
                floatingPlaceholder
                keyboardType="number-pad"
                maxLength={4}
                value={form.year}
                onChangeText={(year) => set({ year })}
                accessibilityLabel="Year"
              />
            </View>
            <View style={{ flex: 1 }}>
              <TextField
                placeholder="Number"
                floatingPlaceholder
                autoCapitalize="characters"
                maxLength={32}
                value={form.cardNumber}
                onChangeText={(cardNumber) => set({ cardNumber })}
                accessibilityLabel="Card number"
              />
            </View>
          </View>
          <FieldError message={show('year')} />
          <TextField
            placeholder="Set"
            floatingPlaceholder
            maxLength={200}
            value={form.setName}
            onChangeText={(setName) => set({ setName })}
            accessibilityLabel="Set"
          />
          <TextField
            placeholder="Player or character"
            floatingPlaceholder
            autoCapitalize="words"
            maxLength={120}
            value={form.player}
            onChangeText={(player) => set({ player })}
            accessibilityLabel="Player or character"
          />
          <TextField
            placeholder="Parallel"
            floatingPlaceholder
            autoCapitalize="words"
            maxLength={80}
            value={form.parallel}
            onChangeText={(parallel) => set({ parallel })}
            accessibilityLabel="Parallel"
          />
          <Hint>e.g. Silver Prizm, Refractor, Gold /10</Hint>
        </Section>

        <Section title={isEdit ? 'Your estimate' : 'Your copy'}>
          {!isEdit ? (
            <>
              <View style={{ gap: 6 }}>
                <Text variant="small" style={{ color: Colors.$textNeutral }}>
                  Grade
                </Text>
                <GradePicker
                  graders={graders}
                  gradeConditionId={form.gradeConditionId}
                  onChange={(gradeConditionId) => set({ gradeConditionId })}
                />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Text variant="default">Copies</Text>
                <NumberTicker
                  min={1}
                  max={999}
                  initialNumber={form.quantity}
                  onChangeNumber={(quantity) => set({ quantity })}
                />
              </View>
            </>
          ) : null}
          <View style={{ gap: 4 }}>
            <TextField
              leadingAccessory={<DollarSign size={18} color={Colors.$textDefault} />}
              placeholder="Estimated value per copy (USD)"
              floatingPlaceholder
              keyboardType="decimal-pad"
              value={form.estimate}
              onChangeText={(estimate) => set({ estimate })}
              accessibilityLabel="Estimated value per copy in US dollars"
            />
            <FieldError message={show('estimate')} />
            <Hint>
              {
                "There's no market price for a card added by hand. Your estimate counts toward Total Value and is labeled as an estimate. Leave it blank to count it as $0."
              }
            </Hint>
          </View>
        </Section>

        {error ? (
          <Text variant="small" style={{ color: Colors.$textDanger }}>
            {error}
          </Text>
        ) : null}

        <TouchableOpacity
          onPress={submit}
          disabled={mutation.isPending || (isEdit && !prefilled)}
          accessibilityRole="button"
          accessibilityLabel={action}
          accessibilityState={{ disabled: mutation.isPending || (touched && !valid) }}
          style={{ opacity: mutation.isPending || (touched && !valid) ? 0.5 : 1 }}
        >
          <View pointerEvents="none">
            <Button size="lg">
              <Text>{action}</Text>
            </Button>
          </View>
        </TouchableOpacity>
      </KeyboardAwareScrollView>
    </SafeAreaView>
  )
}
