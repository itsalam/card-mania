// ITS-138: the bar above a collection's cards: sort (ITS-200), filters, and the list/grid toggle.
//
// Design ref (Mobbin): Lloyds "Offers": "Filter" and "Sort" pills on the left and a grid/list
// segmented toggle on the right, above the results
// (https://mobbin.com/screens/2404dc3e-427c-4545-82e0-6c70d72398e4).

import { Text } from '@/components/ui/text/base-text'
import { LayoutGrid, LayoutList, LucideIcon, SlidersHorizontal } from 'lucide-react-native'
import React, { ReactNode } from 'react'
import { Pressable, View } from 'react-native'
import { Colors } from 'react-native-ui-lib'

export type CollectionLayout = 'list' | 'grid'

const LAYOUTS: { value: CollectionLayout; icon: LucideIcon; label: string }[] = [
  { value: 'list', icon: LayoutList, label: 'List view' },
  { value: 'grid', icon: LayoutGrid, label: 'Grid view' },
]

const pillStyle = () => ({
  flexDirection: 'row' as const,
  alignItems: 'center' as const,
  gap: 6,
  paddingVertical: 6,
  paddingHorizontal: 10,
  borderRadius: 999,
  borderWidth: 1,
  borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
  backgroundColor: Colors.rgba(Colors.$backgroundDefault, 0.92),
})

/** "Filter" pill, with the number of active filter groups. */
function FilterButton({ count, onPress }: { count: number; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={count ? `Filters, ${count} on` : 'Filters'}
      hitSlop={6}
      style={[
        pillStyle(),
        count ? { backgroundColor: Colors.rgba(Colors.$backgroundPrimaryHeavy, 0.35) } : null,
      ]}
    >
      <SlidersHorizontal size={14} color={count ? Colors.$iconDefault : Colors.$iconNeutral} />
      <Text style={{ fontSize: 13, fontWeight: '600' }}>Filter</Text>
      {count > 0 && (
        <View
          style={{
            minWidth: 18,
            height: 18,
            paddingHorizontal: 5,
            borderRadius: 999,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: Colors.$backgroundPrimaryHeavy,
          }}
        >
          <Text style={{ fontSize: 11, fontWeight: '700', color: Colors.$textDefaultLight }}>
            {count}
          </Text>
        </View>
      )}
    </Pressable>
  )
}

/** List / grid: toggle convention (CLAUDE.md), bordered pill with a tinted active segment. */
export function LayoutToggle({
  value,
  onChange,
}: {
  value: CollectionLayout
  onChange: (layout: CollectionLayout) => void
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: 999,
        borderWidth: 1,
        borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
        backgroundColor: Colors.rgba(Colors.$backgroundDefault, 0.92),
        padding: 3,
        gap: 2,
      }}
    >
      {LAYOUTS.map(({ value: layout, icon: Icon, label }) => {
        const active = value === layout
        return (
          <Pressable
            key={layout}
            onPress={() => onChange(layout)}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ selected: active }}
            hitSlop={4}
            style={{
              borderRadius: 999,
              paddingVertical: 5,
              paddingHorizontal: 8,
              backgroundColor: active
                ? Colors.rgba(Colors.$backgroundPrimaryHeavy, 0.35)
                : 'transparent',
            }}
          >
            <Icon
              size={16}
              color={active ? Colors.$iconDefault : Colors.$iconNeutral}
              strokeWidth={active ? 2.5 : 2}
            />
          </Pressable>
        )
      })}
    </View>
  )
}

export function CollectionToolbar({
  sortMenu,
  filterCount,
  onOpenFilters,
  layout,
  onLayoutChange,
}: {
  /** The sort control (CollectionSortMenu), or nothing while reordering. */
  sortMenu?: ReactNode
  filterCount: number
  onOpenFilters: () => void
  layout: CollectionLayout
  onLayoutChange: (layout: CollectionLayout) => void
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
        {sortMenu}
        <FilterButton count={filterCount} onPress={onOpenFilters} />
      </View>
      <LayoutToggle value={layout} onChange={onLayoutChange} />
    </View>
  )
}
