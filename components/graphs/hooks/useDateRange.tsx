import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Text } from '@/components/ui/text/base-text'
import React, { ReactNode, useState } from 'react'
import { View } from 'react-native'
import { TIME_PERIODS } from '../constants'

/** The compact pill's labels, Apple Health style (D W M 6M Y); screen readers get the long
 *  form. */
const COMPACT_LABEL: Record<string, string> = {
  '1W': 'W',
  '1M': 'M',
  '3M': '3M',
  '1Y': 'Y',
  all: 'All',
}
const PERIOD_A11Y: Record<string, string> = {
  '1W': '1 week',
  '1M': '1 month',
  '3M': '3 months',
  '1Y': '1 year',
  all: 'All time',
}

export const DateRangeContext = React.createContext<{
  timePeriod: string
  setTimePeriod: (s: string) => void
} | null>(null)

export const useTimeRange = () => {
  const context = React.useContext(DateRangeContext)
  if (!context) {
    throw new Error('useTimeRange must be used within a DateRangeProvider')
  }
  return context
}

export function DateRangeProvider({
  children,
  renderChildren,
  isLoading,
  compact,
}: {
  children?: ReactNode
  renderChildren?: (control: ReactNode) => ReactNode
  isLoading?: boolean
  /** A small pill sized to its labels (W / M / 3M / Y / All), to sit beside a headline. */
  compact?: boolean
}) {
  const [timePeriod, setTimePeriod] = useState(TIME_PERIODS[0])

  const SegmentControlComponent = compact ? (
    isLoading ? (
      <Skeleton style={{ width: 196, height: 22, borderRadius: 1000 }} />
    ) : (
      <Tabs value={timePeriod} onValueChange={setTimePeriod}>
        <TabsList style={{ marginRight: 0, gap: 0, padding: 2 }}>
          {TIME_PERIODS.map((period) => (
            <TabsTrigger
              key={period}
              value={period}
              accessibilityLabel={PERIOD_A11Y[period] ?? period}
              // Thin and wide; the slop keeps each period a comfortable tap.
              hitSlop={{ top: 12, bottom: 12 }}
              style={{ paddingHorizontal: 10, paddingVertical: 3, minWidth: 38 }}
            >
              <Text variant="small" style={{ fontSize: 12, lineHeight: 14 }}>
                {COMPACT_LABEL[period] ?? period}
              </Text>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    )
  ) : !isLoading ? (
    <View style={{ paddingHorizontal: 12 }}>
      <Tabs value={timePeriod} onValueChange={setTimePeriod}>
        <TabsList>
          {TIME_PERIODS.map((period) => (
            <TabsTrigger key={period} value={period} style={{ paddingHorizontal: 10 }}>
              <Text variant="small" style={{ fontSize: 13, lineHeight: 16 }}>
                {period}
              </Text>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </View>
  ) : (
    <View className="w-full px-12 py-4">
      <Skeleton style={{ width: '100%', height: 34, borderRadius: 1000 }} />
    </View>
  )

  return (
    <DateRangeContext.Provider value={{ timePeriod, setTimePeriod }}>
      {renderChildren ? (
        renderChildren(SegmentControlComponent)
      ) : (
        <View>
          {children}
          {SegmentControlComponent}
        </View>
      )}
    </DateRangeContext.Provider>
  )
}
