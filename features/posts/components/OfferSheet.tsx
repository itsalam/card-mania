// Make an offer, or propose a trade, on a post's card (ITS-159). Design refs are in
// ListingActions.tsx (TikTok Shop's bid sheet: the item, one large amount, one button).
//
// Sending is a one-time commit (CLAUDE.md): the button shows "Sending…" and the sheet stays open
// until the server has the offer. A trade is an offer with the buyer's card named in its note
// (offers only hold the seller's items) and any cash on top as its total.
import { useSubmitOffer } from '@/client/offers'
import { useWorkflowRun } from '@/lib/analytics/workflow'
import { formatCents, parseAmountCents, Post, PostableItem, tradeNote } from '@/client/posts'
import { useToast } from '@/components/Toast'
import { HeaderTitle } from '@/components/ui/header-title'
import { Text } from '@/components/ui/text/base-text'
import { Plus, X } from 'lucide-react-native'
import { useState } from 'react'
import {
  ActivityIndicator,
  Modal,
  Platform,
  ScrollView,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { KeyboardAvoidingView as NativeKeyboardAvoidingView } from 'react-native-keyboard-controller'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Colors } from 'react-native-ui-lib'
import { CardAttachment } from './CardAttachment'
import { CardPickerSheet } from './CardPickerSheet'

export type OfferSheetMode = 'offer' | 'trade'

const NOTE_MAX = 300

// keyboard-controller runs on worklets, which are stubbed on web (and the web has no keyboard
// to avoid).
const KeyboardAvoidingView = Platform.OS === 'web' ? View : NativeKeyboardAvoidingView

export function OfferSheet({
  post,
  mode,
  visible,
  onDismiss,
}: {
  post: Post
  mode: OfferSheetMode
  visible: boolean
  onDismiss: () => void
}) {
  const card = post.card!
  const isTrade = mode === 'trade'
  const submit = useSubmitOffer({ keepCart: true })
  const { showToast } = useToast()
  const [amount, setAmount] = useState(
    !isTrade && card.asking_price_cents ? (card.asking_price_cents / 100).toFixed(0) : ''
  )
  const [note, setNote] = useState('')
  const [myCard, setMyCard] = useState<PostableItem | null>(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  // Drop-off tracking (ITS-176): one run per time the sheet opens.
  const run = useWorkflowRun('make_offer', visible, { meta: { mode } })

  const cents = parseAmountCents(amount)
  // A trade needs your card; cash on top is optional. An offer needs an amount.
  const amountOk = isTrade ? amount.trim() === '' || cents !== null : cents !== null
  const canSend = amountOk && (!isTrade || Boolean(myCard)) && !submit.isPending
  const cash = cents ?? 0

  const send = () => {
    if (!canSend) return
    run.step('submit')
    submit.mutate(
      {
        seller_id: post.user_id,
        total_amount: cash,
        buyer_note: isTrade ? tradeNote(myCard!, cash, note) : note.trim() || undefined,
        items: [
          {
            collection_item_id: card.listing_item_id,
            quantity: 1,
            offered_price_per_unit: cash,
            card_snapshot: {
              card_id: card.card_id,
              title: card.name,
              set_name: card.set_name,
              listing_price: card.asking_price_cents ?? undefined,
            },
          },
        ],
      },
      {
        onSuccess: () => {
          run.complete({ mode })
          onDismiss()
          // The toast is its own modal: iOS won't show it while this sheet is still closing
          // (the cart's Send Offer waits the same way).
          setTimeout(
            () =>
              showToast({
                autoDismiss: 5000,
                title: isTrade ? 'Trade offer sent' : 'Offer sent',
                message: 'The seller can accept, decline or counter. Find it under Offers.',
              }),
            1500
          )
        },
        onError: (err) => {
          run.fail(err)
          showToast({
            title: "Couldn't send",
            // create_offer's validation errors are written for the buyer.
            message: ['22023', 'P0002'].includes((err as { code?: string })?.code ?? '')
              ? (err as Error).message
              : 'Please try again.',
          })
        },
      }
    )
  }

  // ITS-172: the standard action labels, Make Offer and Trade.
  const label = isTrade ? 'Trade' : cents ? `Make Offer · ${formatCents(cents)}` : 'Make Offer'

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      // Web: a dimmed page behind the phone-width column.
      transparent={Platform.OS === 'web'}
      onRequestClose={onDismiss}
    >
      <View style={{ flex: 1, backgroundColor: Colors.rgba(Colors.$backgroundDefault, 0.7) }}>
        <SafeAreaView
          edges={['bottom']}
          style={{
            flex: 1,
            // A phone-width column on desktop web; a no-op on phones.
            width: '100%',
            maxWidth: 640,
            alignSelf: 'center',
            backgroundColor: Colors.$backgroundDefault,
          }}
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
            <HeaderTitle
              style={{ flex: 1 }}
              caption={post.author.username ? `@${post.author.username}` : 'Offer'}
              title={isTrade ? 'Trade' : 'Make Offer'}
            />
            <View style={{ width: 32 }} />
          </View>

          <KeyboardAvoidingView
            behavior="padding"
            // A page sheet sits below the status bar; without this the keyboard covers the button.
            keyboardVerticalOffset={56}
            style={{ flex: 1 }}
          >
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ padding: 16, gap: 20 }}
            >
              <View style={{ gap: 8 }}>
                <SectionLabel>{isTrade ? 'You get' : 'Their card'}</SectionLabel>
                <CardAttachment card={card} />
              </View>

              {isTrade ? (
                <View style={{ gap: 8 }}>
                  <SectionLabel>You give</SectionLabel>
                  {myCard ? (
                    <CardAttachment card={myCard} onRemove={() => setMyCard(null)} />
                  ) : (
                    <TouchableOpacity
                      onPress={() => setPickerOpen(true)}
                      accessibilityRole="button"
                      style={{
                        height: 64,
                        borderRadius: 14,
                        borderWidth: 1,
                        borderStyle: 'dashed',
                        borderColor: Colors.rgba(Colors.$outlineNeutral, 0.6),
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                      }}
                    >
                      <Plus size={18} color={Colors.$iconDefault} />
                      <Text style={{ fontFamily: 'Montserrat_600SemiBold', fontSize: 15 }}>
                        Choose a card from your collection
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              ) : null}

              <View style={{ gap: 8 }}>
                <SectionLabel>{isTrade ? 'Add cash (optional)' : 'Your offer'}</SectionLabel>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Text
                    style={{
                      fontFamily: 'Montserrat_700Bold',
                      fontSize: isTrade ? 28 : 40,
                      // The shared Text's default line height clips a large "$".
                      lineHeight: isTrade ? 36 : 50,
                      color: Colors.$textNeutral,
                    }}
                  >
                    $
                  </Text>
                  <TextInput
                    value={amount}
                    onChangeText={(v) => {
                      setAmount(v)
                      run.step('amount')
                    }}
                    keyboardType="decimal-pad"
                    placeholder="0"
                    placeholderTextColor={Colors.$textNeutralLight}
                    autoFocus={!isTrade}
                    editable={!submit.isPending}
                    accessibilityLabel={isTrade ? 'Cash to add' : 'Offer amount'}
                    testID="offer-amount"
                    style={{
                      flex: 1,
                      fontFamily: 'Montserrat_700Bold',
                      fontSize: isTrade ? 28 : 40,
                      color: Colors.$textDefault,
                      paddingVertical: 4,
                    }}
                  />
                </View>
                {!isTrade && card.asking_price_cents ? (
                  <Text style={{ fontSize: 13, color: Colors.$textNeutral }}>
                    Asking {formatCents(card.asking_price_cents)}
                  </Text>
                ) : null}
                {!amountOk && amount.trim() ? (
                  <Text style={{ fontSize: 13, color: Colors.$textDanger }}>
                    Enter an amount in dollars.
                  </Text>
                ) : null}
              </View>

              <View style={{ gap: 8 }}>
                <SectionLabel>Note (optional)</SectionLabel>
                <TextInput
                  value={note}
                  onChangeText={setNote}
                  multiline
                  maxLength={NOTE_MAX}
                  editable={!submit.isPending}
                  placeholder={
                    isTrade ? 'Condition, shipping, anything else…' : 'Say something to the seller…'
                  }
                  placeholderTextColor={Colors.$textNeutralLight}
                  accessibilityLabel="Note to the seller"
                  testID="offer-note"
                  style={{
                    minHeight: 72,
                    padding: 12,
                    fontSize: 15,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
                    backgroundColor: Colors.$backgroundElevated,
                    color: Colors.$textDefault,
                    textAlignVertical: 'top',
                  }}
                />
              </View>
            </ScrollView>

            <View style={{ padding: 16, gap: 8 }}>
              <TouchableOpacity
                onPress={send}
                disabled={!canSend}
                accessibilityRole="button"
                accessibilityState={{ disabled: !canSend, busy: submit.isPending }}
                testID="offer-send"
                style={{
                  height: 50,
                  borderRadius: 999,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  backgroundColor:
                    canSend || submit.isPending
                      ? Colors.$backgroundPrimaryHeavy
                      : Colors.rgba(Colors.$backgroundPrimaryHeavy, 0.35),
                }}
              >
                {submit.isPending ? (
                  <ActivityIndicator size="small" color={Colors.$iconOnFill} />
                ) : null}
                <Text
                  style={{
                    fontFamily: 'Montserrat_600SemiBold',
                    fontSize: 16,
                    color: Colors.$textOnFill,
                  }}
                >
                  {submit.isPending ? 'Sending…' : label}
                </Text>
              </TouchableOpacity>
              <Text style={{ fontSize: 12, color: Colors.$textNeutral, textAlign: 'center' }}>
                The seller can accept, decline or counter.
              </Text>
            </View>
          </KeyboardAvoidingView>

          <CardPickerSheet
            visible={pickerOpen}
            caption="Your collection"
            title="Offer a card"
            onDismiss={() => setPickerOpen(false)}
            onPick={(picked) => {
              setMyCard(picked)
              run.step('card_picked')
              setPickerOpen(false)
            }}
          />
        </SafeAreaView>
      </View>
    </Modal>
  )
}

function SectionLabel({ children }: { children: string }) {
  return (
    <Text
      style={{
        fontFamily: 'SpaceMono',
        fontSize: 11,
        letterSpacing: 1,
        textTransform: 'uppercase',
        color: Colors.$textNeutral,
      }}
    >
      {children}
    </Text>
  )
}
