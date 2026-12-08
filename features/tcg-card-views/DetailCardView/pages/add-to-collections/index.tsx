import { useViewCollectionsForCard } from '@/client/collections/query'
import { useWorkflowRun } from '@/lib/analytics/workflow'
import { CollectionItem, CollectionLike } from '@/client/collections/types'
import { CollectionGroupLabel, CollectionGroupList } from '@/components/collections/group-label'
import { ExpandableCollectionEntryListItem } from '@/components/collections/items/expandable-entry-item'
import { AddCollectionButtonIcon } from '@/features/collection/components/TabList'
import { FadeScrollView } from '@/components/ui/fade-scroll'
import { SearchBar } from '@/components/ui/search'
import { Text } from '@/components/ui/text/base-text'
import { getSupabase } from '@/lib/store/client'
import { viewCollectionItemsForCard } from '@/lib/store/functions/collections'
import { qk } from '@/lib/store/functions/helpers'
import { useRequiredUserId } from '@/lib/store/useUserStore'
import { useQueryClient } from '@tanstack/react-query'
import React, { useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Spacings, TouchableOpacity } from 'react-native-ui-lib'
import { useCardDetails } from '../../provider'

export const AddToCollectionsView = () => {
  const { card, setPage, setPendingRollback } = useCardDetails()
  const insets = useSafeAreaInsets()
  const qc = useQueryClient()
  const [query, setQuery] = useState<string>()
  const { data: collection } = useViewCollectionsForCard(card?.id, query)

  const username = useRequiredUserId()

  // Effect 1 — capture included collection IDs once on first data arrival
  const [initialIncludedIds, setInitialIncludedIds] = useState<Set<string> | null>(null)
  useEffect(() => {
    if (collection && initialIncludedIds === null) {
      setInitialIncludedIds(
        new Set(
          collection.included
            .map((c) => c.id)
            .filter((id): id is string => !!id && id !== 'wishlist')
        )
      )
    }
  }, [collection, initialIncludedIds])

  // Effect 2 — eager-fetch items for all initially-included collections
  const [initialItemsSnapshot, setInitialItemsSnapshot] = useState<Map<string, CollectionItem[]>>(
    new Map()
  )
  const [snapshotReady, setSnapshotReady] = useState(false)
  useEffect(() => {
    if (!initialIncludedIds || !card?.id || snapshotReady) return
    const cardId = card.id
    const snap = new Map<string, CollectionItem[]>()

    Promise.all(
      [...initialIncludedIds].map(async (colId) => {
        const key = [...qk.collectionItems(colId), 'cardId', cardId]
        const cached = qc.getQueryData<CollectionItem[]>(key)
        if (cached) {
          snap.set(colId, cached)
          return
        }
        try {
          const items = await viewCollectionItemsForCard(colId, cardId)

          if (items) {
            qc.setQueryData(key, items)
            snap.set(colId, items as CollectionItem[])
          }
        } catch (e) {
          console.warn('[AddToCollections] snapshot fetch failed for', colId, e)
        }
      })
    ).then(() => {
      setInitialItemsSnapshot(snap)
      setSnapshotReady(true)
    })
  }, [initialIncludedIds, card?.id, snapshotReady])

  // Stable refs so recompute can build a fresh execute without re-triggering the store.
  // executeRef always holds the latest rollback logic; lastCountRef avoids calling
  // setPendingRollback when the count hasn't changed (prevents Zustand → re-render → observer
  // event → recompute → Zustand … infinite loop).
  const executeRef = useRef<(() => Promise<void>) | null>(null)
  const lastCountRef = useRef<number | null>(null)

  // Drop-off tracking (ITS-176). Changes here save as they're made (with undo), so there's no
  // submit: the run counts as completed if the person leaves with a change in place.
  // madeChangeRef isn't cleared by the effect cleanup below, so it's still set when the run ends.
  const madeChangeRef = useRef(false)
  const run = useWorkflowRun('add_item', true, { isComplete: () => madeChangeRef.current })
  const stepRef = useRef(run.step)
  stepRef.current = run.step

  // Effect 3 — subscribe to QueryCache; recompute diff and register rollback on data changes
  useEffect(() => {
    if (!snapshotReady || !card?.id || !initialIncludedIds || !username) return
    const cardId = card.id

    const recompute = () => {
      // The cache stores CollectionLike[] (flat array); the included/excluded split is derived
      // inside useViewCollectionsForCard's useMemo and is never written to cache.
      const allCollections =
        qc.getQueryData<CollectionLike[]>(qk.collectionForCard(cardId, username)) ?? []

      const newlyAdded = allCollections.filter(
        (c): c is CollectionLike & { id: string } =>
          !!c.id && c.id !== 'wishlist' && !initialIncludedIds.has(c.id) && !!c.has_item
      )

      const modifiedColIds: string[] = []
      for (const [colId, snap] of initialItemsSnapshot) {
        const cur =
          qc.getQueryData<CollectionItem[]>([...qk.collectionItems(colId), 'cardId', cardId]) ?? []
        const changed =
          cur.some((ci) => {
            const s = snap.find((si) => si.id === ci.id)
            return (
              !s || s.quantity !== ci.quantity || s.grade_condition_id !== ci.grade_condition_id
            )
          }) || snap.some((si) => !cur.find((ci) => ci.id === si.id))

        if (changed) modifiedColIds.push(colId)
      }

      const totalCount = newlyAdded.length + modifiedColIds.length

      // Always keep the execute ref fresh so undo always uses current state.
      executeRef.current =
        totalCount > 0
          ? async () => {
              await Promise.all(
                newlyAdded.map((col) =>
                  getSupabase()
                    .from('collection_items')
                    .delete()
                    .eq('collection_id', col.id)
                    .eq('ref_id', cardId)
                )
              )
              for (const [colId, snap] of initialItemsSnapshot) {
                const key = [...qk.collectionItems(colId), 'cardId', cardId]
                const cur = qc.getQueryData<CollectionItem[]>(key) ?? []
                const toDelete = cur.filter((ci) => !snap.find((si) => si.id === ci.id))
                const toRestore = snap.filter((si) => {
                  const ci = cur.find((i) => i.id === si.id)
                  return (
                    !ci ||
                    ci.quantity !== si.quantity ||
                    ci.grade_condition_id !== si.grade_condition_id
                  )
                })
                await Promise.all(
                  toDelete.map((item) =>
                    getSupabase().from('collection_items').delete().eq('id', item.id)
                  )
                )
                if (toRestore.length) {
                  await getSupabase()
                    .from('collection_items')
                    .upsert(
                      toRestore.map(
                        ({
                          id,
                          collection_id,
                          ref_id,
                          quantity,
                          grade_condition_id,
                          grading_company,
                          item_kind,
                          user_id,
                        }) => ({
                          id,
                          collection_id,
                          ref_id,
                          quantity,
                          grade_condition_id,
                          grading_company,
                          item_kind,
                          user_id,
                        })
                      )
                    )
                }
              }
              qc.invalidateQueries({ queryKey: qk.collectionForCard(cardId, username) })
              for (const colId of [
                ...newlyAdded.map((c) => c.id),
                ...initialItemsSnapshot.keys(),
              ]) {
                qc.invalidateQueries({ queryKey: qk.collectionItems(colId) })
              }
            }
          : null

      // Only update the Zustand store when the count changes — prevents the
      // setPendingRollback → re-render → observer event → recompute → repeat loop.
      if (totalCount === lastCountRef.current) return
      lastCountRef.current = totalCount
      madeChangeRef.current = totalCount > 0
      if (totalCount > 0) stepRef.current('changed')

      if (totalCount === 0) {
        setPendingRollback(null)
      } else {
        // Delegate to the ref so the stored execute always calls the latest closure.
        setPendingRollback({
          count: totalCount,
          execute: () => executeRef.current?.() ?? Promise.resolve(),
        })
      }
    }

    // Prefixes of query keys we care about. Any 'updated' event whose key does
    // not start with one of these prefixes is from an unrelated query (e.g. the
    // AddCardToCollection search screen's per-card item queries) and can be skipped.
    const watchedPrefixes = [
      qk.collectionForCard(cardId, username),
      ...[...initialIncludedIds].map((colId) => qk.collectionItems(colId)),
    ]
    const isRelevantKey = (key: ReadonlyArray<unknown>) =>
      watchedPrefixes.some((prefix) => prefix.every((seg, i) => key[i] === seg))

    // Only react to actual data changes on watched keys — skip observer lifecycle
    // events ('observerAdded', 'observerRemoved', 'observerResultsUpdated') which
    // fire on every re-render, and skip unrelated queries from other screens.
    const unsubscribe = qc.getQueryCache().subscribe((event) => {
      if (event.type === 'updated' && isRelevantKey(event.query.queryKey as ReadonlyArray<unknown>))
        recompute()
    })
    recompute()
    return () => {
      unsubscribe()
      lastCountRef.current = null
      setPendingRollback(null)
    }
  }, [snapshotReady, card?.id, initialIncludedIds, initialItemsSnapshot])

  return (
    <>
      <FadeScrollView
        // TEMP: re-testing MaskedView's true alpha-mask (the default mode, which fades to the
        // ACTUAL background behind it rather than `animated` mode's flat fadeColor approximation)
        // now that FadeScrollView no longer remounts MaskedView on first layout — see that fix's
        // own comment. Remove `debug` once confirmed.
        // debug
        style={{ flex: 1, alignSelf: 'stretch' }}
        // Now the sole source of bottom clearance for this page's content — the fixed
        // New Collection/Done button bar that used to reserve this space is gone, so the
        // scroll view has to pad its own end past the device's home-indicator inset.
        contentContainerStyle={{ paddingBottom: insets.bottom + Spacings.s6 }}
      >
        <View style={{ width: '100%', paddingHorizontal: Spacings.s4, paddingBottom: Spacings.s2 }}>
          <SearchBar
            onChangeText={setQuery}
            // Replaces the default sliders/filter icon — this page has no filter options, and
            // starting a new collection is the more useful action to put one tap away here.
            // Also replaces the old fixed "New Collection" row at the end of the scroll (see the
            // CollectionGroupList this used to sit in, below) with the same setPage(1) action.
            onOptionsPress={() => setPage(1)}
            renderSideButton={({ onPress }) => (
              // Same shared visual as the pinned collections tab bar's own "+" button — see
              // AddCollectionButtonIcon's own doc. label="New" here only — this is the one
              // consumer with room (and reason) for a caption, unlike the tab bar's compact row.
              <TouchableOpacity hitSlop={12} onPress={onPress}>
                <AddCollectionButtonIcon label="New" />
              </TouchableOpacity>
            )}
          />
        </View>
        {!!collection?.included.length && (
          <>
            <CollectionGroupLabel style={{ paddingHorizontal: Spacings.s4 }}>
              Saved In
            </CollectionGroupLabel>
            <CollectionGroupList
              style={{ paddingVertical: Spacings.s2, paddingHorizontal: Spacings.s4 }}
            >
              {collection?.included.map((c) => (
                <ExpandableCollectionEntryListItem
                  card={card ?? undefined}
                  key={c.id}
                  collection={c}
                />
              ))}
            </CollectionGroupList>
          </>
        )}
        {!!collection?.excluded && (
          <>
            {!!collection?.included.length && (
              <CollectionGroupLabel style={{ paddingHorizontal: Spacings.s4 }}>
                Other Collections
              </CollectionGroupLabel>
            )}
            <CollectionGroupList
              style={{ paddingVertical: Spacings.s2, paddingHorizontal: Spacings.s4 }}
            >
              {collection?.excluded.length ? (
                collection?.excluded.map((c) => (
                  <ExpandableCollectionEntryListItem
                    card={card ?? undefined}
                    key={c.id}
                    collection={c}
                  />
                ))
              ) : (
                <View className="pt-4 flex items-center justify-center">
                  <Text className="text-sm text-muted-foreground italic">No other collections</Text>
                </View>
              )}
            </CollectionGroupList>
          </>
        )}
      </FadeScrollView>
    </>
  )
}
