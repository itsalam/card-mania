import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Text } from '@/components/ui/text/base-text'
import React, { ReactNode, useState } from 'react'
import { View } from 'react-native'
import { TIME_PERIODS } from '../constants'

/** TabsList sizes to its content (mr-auto); these stretch it and share the width evenly. */
export const FULL_WIDTH_LIST = { alignSelf: 'stretch', marginRight: 0 } as const
export const FULL_WIDTH_TRIGGER = { flex: 1, paddingHorizontal: 4 } as const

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
  fullWidth,
}: {
  children?: ReactNode
  renderChildren?: (control: ReactNode) => ReactNode
  isLoading?: boolean
  /** Stretch the pill to its container (no side padding), periods sharing the width. */
  fullWidth?: boolean
}) {
  const [timePeriod, setTimePeriod] = useState(TIME_PERIODS[0])

  const SegmentControlComponent = !isLoading ? (
    <View style={{ paddingHorizontal: fullWidth ? 0 : 12 }}>
      <Tabs value={timePeriod} onValueChange={setTimePeriod}>
        <TabsList style={fullWidth ? FULL_WIDTH_LIST : undefined}>
          {TIME_PERIODS.map((period) => (
            <TabsTrigger
              key={period}
              value={period}
              style={fullWidth ? FULL_WIDTH_TRIGGER : { paddingHorizontal: 10 }}
            >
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
