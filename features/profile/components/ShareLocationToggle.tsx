// "Show on my profile" for the location (ITS-156). The location itself stays private; this
// publishes only its city-level label. A toggle, so it flips on press and rolls back on error.
import { profileLocationLabel, setProfileLocation } from '@/client/profile/location'
import { useToast } from '@/components/Toast'
import { Switch } from '@/components/ui/switch'
import { Text } from '@/components/ui/text/base-text'
import { useSetting } from '@/features/settings'
import { useUserStore } from '@/lib/store/useUserStore'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { Colors } from 'react-native-ui-lib'

export function ShareLocationToggle() {
  const place = useSetting('location').value
  const shownLabel = useUserStore((s) => s.profile?.location ?? null)
  const label = profileLocationLabel(place)
  const { showToast } = useToast()
  const qc = useQueryClient()
  const [on, setOn] = useState(Boolean(shownLabel))

  useEffect(() => setOn(Boolean(shownLabel)), [shownLabel])

  const toggle = (next: boolean) => {
    if (next && !label) return
    setOn(next)
    setProfileLocation(next ? label : null, qc).catch(() => {
      setOn(!next)
      showToast({ title: "Couldn't update your profile", message: 'Please try again.' })
    })
  }

  // Turning it on needs a picked place; turning it off never does (the profile may show a city
  // picked on another device).
  const description = on
    ? `Your profile shows ${shownLabel ?? label}. Only the city, never your exact location.`
    : label
      ? 'Only you can see it. Turn on to show the city on your profile.'
      : 'Pick a location first.'

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontSize: 15 }}>Show on my profile</Text>
        <Text variant="small" style={{ color: Colors.$textNeutralLight, lineHeight: 18 }}>
          {description}
        </Text>
      </View>
      <Switch
        checked={on}
        disabled={!on && !label}
        onCheckedChange={toggle}
        accessibilityLabel="Show my city on my profile"
      />
    </View>
  )
}
