// Safe-area insets for screens presented as iOS sheets.
//
// useSafeAreaInsets() / SafeAreaView read the nearest SafeAreaProvider, which is the app root,
// so they report the whole window's insets. A screen with `presentation: 'modal'` on iOS is a
// page sheet that already starts below the status bar, so those screens got the status-bar
// inset a second time: an empty band above their header (e.g. Transaction).
//
// Wrapping each sheet screen in its own SafeAreaProvider makes the insets measure that screen's
// own frame instead: the top inset becomes 0 inside a sheet, and stays the full value when a
// "modal" screen ends up full-screen (some nested stacks present that way). The bottom inset
// (home indicator) is unchanged.
//
// Use as a navigator's `screenLayout`: <Stack screenLayout={sheetSafeAreaLayout}>.
import type { ReactElement } from 'react'
import { Platform } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'

const SHEET_PRESENTATIONS = new Set(['modal', 'pageSheet', 'formSheet'])

export function sheetSafeAreaLayout({
  children,
  options,
}: {
  children: ReactElement
  options: { presentation?: string }
}) {
  if (Platform.OS !== 'ios' || !SHEET_PRESENTATIONS.has(options.presentation ?? '')) {
    return children
  }
  return <SafeAreaProvider style={{ flex: 1 }}>{children}</SafeAreaProvider>
}
