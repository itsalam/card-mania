// app/(tabs)/_layout.tsx (or wherever your TabLayout lives)
import { sheetSafeAreaLayout } from '@/lib/navigation/sheet-safe-area'
import { Stack } from 'expo-router'
import React from 'react'

// Keep your haptics + background

// ➜ Lucide icons
// Install if needed:
//   yarn add lucide-react-native
//   npx expo install react-native-svg

export default function TabLayout() {
  return (
    <Stack initialRouteName="index" screenLayout={sheetSafeAreaLayout}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen
        name="add-card"
        options={{
          presentation: 'modal',
          animation: 'slide_from_bottom',
          headerShown: false,
          contentStyle: { backgroundColor: 'transparent' },
        }}
      />
      {/* ITS-136: manual entry, opened from Add card's "Can't find it?" or a manual card's
          Options → Edit card. */}
      <Stack.Screen
        name="add-manual-card"
        options={{ presentation: 'modal', animation: 'slide_from_bottom', headerShown: false }}
      />
    </Stack>
  )
}
