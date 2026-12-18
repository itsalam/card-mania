import React, { createContext, useContext, useMemo, useState } from 'react'

/**
 * A collection row hides each grade's − / + until the row (or its Options) is tapped, so a
 * browsing list reads as quantities rather than a column of steppers. Rows outside a provider
 * (add-card search results, the card's Add-to-collection sheet) keep the stepper visible.
 */
type EntryStepperState = {
  shown: boolean
  show: () => void
  toggle: () => void
}

const EntryStepperContext = createContext<EntryStepperState | null>(null)

export function EntryStepperProvider({ children }: { children: React.ReactNode }) {
  const [shown, setShown] = useState(false)
  const value = useMemo<EntryStepperState>(
    () => ({ shown, show: () => setShown(true), toggle: () => setShown((s) => !s) }),
    [shown]
  )
  return <EntryStepperContext.Provider value={value}>{children}</EntryStepperContext.Provider>
}

/** Null outside a collection row: the stepper is always shown there. */
export function useEntryStepper() {
  return useContext(EntryStepperContext)
}
