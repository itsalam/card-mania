import { HeaderTitle } from '@/components/ui/header-title'
import {
  useDismissNotification,
  useMarkAllRead,
  useMarkRead,
  useNotifications,
  useUnreadCount,
} from '@/client/notifications'
import { hasPromptedForPush, registerForPush } from '@/client/notifications/push'
import { AppNotification, NotificationCategory } from '@/client/notifications/types'
import { TAB_CONTENT_BOTTOM_SPACING } from '@/components/consts'
import { TabRow } from '@/components/tabs/TabRow'
import { ChipRowContainer, ToggleBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { SkeletonText } from '@/components/ui/text'
import { Text } from '@/components/ui/text/base-text'
import { useRouter } from 'expo-router'
import { ArrowLeftRight, Bell, Inbox, TrendingDown, Users, X } from 'lucide-react-native'
import { useRefresh } from '@/lib/hooks/useRefresh'
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs'
import { useUserStore } from '@/lib/store/useUserStore'
import { reportError } from '@/lib/utils/report-error'
import React, { useEffect, useState } from 'react'
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Colors } from 'react-native-ui-lib'

// ── helpers ──────────────────────────────────────────────────────────────────

function relativeTime(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime()
  const mins = Math.floor(diff / 60_000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  return `${Math.floor(hrs / 24)}d ago`
}

function dateSeparatorLabel(dateStr: string): string {
  const d = new Date(dateStr)
  const today = new Date()
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)

  const isSameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()

  if (isSameDay(d, today)) return 'Today'
  if (isSameDay(d, yesterday)) return 'Yesterday'
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

// ── category icon ─────────────────────────────────────────────────────────────

const CATEGORY_COLORS: Record<NotificationCategory, string> = {
  offer: Colors.$backgroundPrimaryHeavy,
  transaction: Colors.$backgroundSuccessHeavy,
  social: Colors.$backgroundSuccessHeavy,
  price: Colors.$backgroundWarningHeavy,
  system: Colors.$backgroundNeutralMedium,
}

function CategoryIcon({ category }: { category: NotificationCategory }) {
  const bg = CATEGORY_COLORS[category]
  const IconComponent = {
    offer: Inbox,
    transaction: ArrowLeftRight,
    social: Users,
    price: TrendingDown,
    system: Bell,
  }[category]

  return (
    <View style={[styles.iconCircle, { backgroundColor: bg }]}>
      <IconComponent size={16} color={Colors.$iconOnFill} />
    </View>
  )
}

// ── NotificationRow ───────────────────────────────────────────────────────────

function NotificationRow({ notification }: { notification: AppNotification }) {
  const router = useRouter()
  const markRead = useMarkRead(notification.id)
  const dismiss = useDismissNotification(notification.id)
  const isUnread = notification.read_at === null

  const handlePress = () => {
    markRead.mutate()
    if (notification.action_url) {
      router.push(notification.action_url as Parameters<typeof router.push>[0])
    }
  }

  const handleLongPress = () => {
    dismiss.mutate()
  }

  return (
    <Pressable
      onPress={handlePress}
      onLongPress={handleLongPress}
      style={[
        styles.row,
        {
          borderLeftColor: isUnread ? Colors.$backgroundPrimaryHeavy : 'transparent',
        },
      ]}
    >
      <CategoryIcon category={notification.category} />

      <View style={styles.rowContent}>
        <View style={styles.textContent}>
          <Text
            style={[styles.rowTitle, { fontWeight: isUnread ? '600' : '400' }]}
            numberOfLines={1}
          >
            {notification.title}
          </Text>
          <Text style={[styles.rowBody, { color: Colors.$textNeutral }]} numberOfLines={2}>
            {notification.body}
          </Text>
        </View>

        <Text style={[styles.rowTime, { color: Colors.$textNeutralLight }]}>
          {relativeTime(notification.created_at)}
        </Text>
      </View>

      {isUnread && <View style={styles.unreadDot} />}
    </Pressable>
  )
}

// ── SkeletonCard ──────────────────────────────────────────────────────────────

function SkeletonCard() {
  return (
    <View
      style={[styles.row, styles.skeletonCard, { borderLeftColor: Colors.$backgroundDisabled }]}
    >
      <Skeleton style={[styles.iconCircle]} />

      <View style={styles.rowContent}>
        <View style={[styles.textContent, { gap: 4 }]}>
          <SkeletonText
            style={[styles.rowTitle, { fontWeight: '600' }]}
            numberOfLines={1}
            placeholderTextLength={15}
          />
          <SkeletonText
            style={[styles.rowBody, { color: Colors.$textNeutral }]}
            // numberOfLines={2}
            placeholderTextLength={50}
          />
        </View>

        <SkeletonText
          style={[styles.rowTime, { color: Colors.$textNeutralLight }]}
          placeholderTextLength={5}
        />
      </View>
    </View>
  )
}

// ── category chips ────────────────────────────────────────────────────────────

type ChipOption = { label: string; value: 'all' | NotificationCategory }

const CHIPS: ChipOption[] = [
  { label: 'All', value: 'all' },
  { label: 'Offers', value: 'offer' },
  { label: 'Social', value: 'social' },
  { label: 'Price', value: 'price' },
  { label: 'System', value: 'system' },
]

// ── list item types ───────────────────────────────────────────────────────────

type ListItem =
  | { type: 'separator'; label: string; key: string }
  | { type: 'notification'; data: AppNotification; key: string }

function buildListItems(notifications: AppNotification[]): ListItem[] {
  const items: ListItem[] = []
  let lastLabel = ''

  for (const n of notifications) {
    const label = dateSeparatorLabel(n.created_at)
    if (label !== lastLabel) {
      items.push({ type: 'separator', label, key: `sep-${label}` })
      lastLabel = label
    }
    items.push({ type: 'notification', data: n, key: n.id })
  }

  return items
}

// ── main component ────────────────────────────────────────────────────────────

// The OS push prompt is asked once, here — the first time a signed-in user opens the inbox,
// where the value of push is obvious — rather than at launch. Notification settings has the
// manual path after that.
function usePushPermissionPrompt() {
  const isRealUser = useUserStore((s) => Boolean(s.user && !s.user.is_anonymous))
  useEffect(() => {
    if (!isRealUser) return
    hasPromptedForPush().then((prompted) => {
      if (prompted) return
      registerForPush({ prompt: true }).catch((error) =>
        reportError({ context: 'usePushPermissionPrompt', error })
      )
    })
  }, [isRealUser])
}

export function NotificationsPage() {
  const insets = useSafeAreaInsets()
  const tabBarHeight = useBottomTabBarHeight()
  const [activeCategories, setActiveCategories] = useState<Set<NotificationCategory>>(new Set())

  const [readAll, setReadAll] = useState(false)
  usePushPermissionPrompt()
  const { data: rawNotifications, isLoading, refetch } = useNotifications({ unread: !readAll })
  const { refreshing, onRefresh } = useRefresh([refetch])

  const notifications = (rawNotifications ?? []).filter(
    (n) => activeCategories.size === 0 || activeCategories.has(n.category)
  )
  const { data: unreadCount = 0 } = useUnreadCount()
  const markAllRead = useMarkAllRead()

  const listItems = buildListItems(notifications)

  const renderItem = ({ item }: { item: ListItem; index: number }) => {
    if (item.type === 'separator') {
      return (
        <View style={styles.separator}>
          <Text style={styles.separatorText}>{item.label}</Text>
        </View>
      )
    }
    return <NotificationRow notification={item.data} />
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <HeaderTitle
          size="page"
          style={{ paddingTop: 12 }}
          caption={unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
          title="Notifications"
        />
      </View>
      <TabRow
        options={[
          { value: 'unread', label: 'Unread' },
          { value: 'all', label: 'All' },
        ]}
        onValueChange={(value) => {
          setReadAll(value === 'all')
        }}
      />

      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'flex-end',
          paddingTop: 12,
          marginBottom: -24,
        }}
      >
        <Button
          style={{ flex: 0, borderWidth: 0 }}
          variant="outline"
          onPress={() => markAllRead.mutate()}
        >
          Mark all as read
        </Button>
      </View>

      <ChipRowContainer label={'Statuses'}>
        {CHIPS.map((chip) => (
          <ToggleBadge
            key={chip.value}
            label={chip.label}
            checked={
              chip.value === 'all'
                ? activeCategories.size === 0
                : activeCategories.has(chip.value as NotificationCategory)
            }
            onPress={() => {
              if (chip.value === 'all') {
                setActiveCategories(new Set())
              } else {
                setActiveCategories((prev) => {
                  const next = new Set(prev)
                  const val = chip.value as NotificationCategory
                  if (next.has(val)) {
                    next.delete(val)
                  } else {
                    next.add(val)
                  }
                  return next
                })
              }
            }}
            style={styles.chip}
            rightElement={
              chip.value !== 'all' && activeCategories.has(chip.value) ? (
                <X
                  size={16}
                  color={Colors.$textDefault}
                  style={{ marginRight: 6 }}
                  strokeWidth={3}
                />
              ) : null
            }
          />
        ))}
      </ChipRowContainer>

      {/* List */}
      {isLoading ? (
        <View style={styles.skeletonContainer}>
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </View>
      ) : (
        <FlatList
          data={listItems}
          keyExtractor={(item) => item.key}
          renderItem={renderItem}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: TAB_CONTENT_BOTTOM_SPACING + tabBarHeight },
          ]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Bell size={40} color={Colors.$textNeutralLight} />
              <Text style={{ color: Colors.$textNeutralLight, marginTop: 12 }}>
                No notifications
              </Text>
            </View>
          }
        />
      )}
    </View>
  )
}

// ── styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
  },
  chip: {
    gap: 0,
  },
  listContent: {},
  separator: {
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  separatorText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.$textNeutralLight,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.$backgroundElevated,
    borderRadius: 10,
    marginHorizontal: 16,
    marginBottom: 8,
    padding: 12,
    borderLeftWidth: 3,
    gap: 12,
    height: 92,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowContent: {
    flex: 1,
    alignSelf: 'stretch',
    paddingTop: 4,
  },
  rowTitle: {
    fontSize: 14,
    lineHeight: 14,
  },
  rowBody: {
    fontSize: 13,
  },
  rowTime: {
    marginTop: 'auto',
    fontSize: 11,
    lineHeight: 14,
  },
  textContent: {
    flex: 1,
    justifyContent: 'center',
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.$backgroundPrimaryHeavy,
  },
  skeletonContainer: {
    padding: 16,
    gap: 8,
  },
  skeletonCard: {
    borderRadius: 10,
    marginBottom: 8,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 80,
  },
})
