import { useToast } from '@/components/Toast'
import { ToggleGroup, ToggleGroupIcon, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useSetting } from '@/features/settings'
import { useEffect, useRef, useState } from 'react'
import { SettingKey } from '../registry'
import { SettingsDisplay } from '../types'

/**
 * The icon toggle group for a `toggle` setting, as a row's accessory. Flips on press and saves in
 * the background, rolling back with a toast if the save fails.
 */
export function ToggleControl({
  settingKey,
  display,
}: {
  display: Extract<SettingsDisplay, { type: 'toggle' }>
  settingKey: SettingKey
}) {
  const setting = useSetting<SettingKey>(settingKey)
  type SettingType = typeof setting.value
  const toast = useToast()

  const safeValue = useRef<SettingType | undefined>(setting.value)
  const [immediateSetting, setImmediateSetting] = useState<SettingType | undefined>(setting.value)

  useEffect(() => {
    setImmediateSetting(setting.value)
  }, [setting.value])

  const onSelectChange = (v?: string) => {
    if (!v) return
    const settingVal = v as SettingType
    setImmediateSetting(settingVal)
    setting
      .set(settingVal)
      .then(() => {
        safeValue.current = settingVal
      })
      .catch((e) => {
        toast.showToast({ message: e })
        setImmediateSetting(safeValue.current)
      })
  }

  const { values, label } = display
  return (
    <ToggleGroup
      value={String(immediateSetting)}
      onValueChange={onSelectChange}
      variant="outline"
      type="single"
    >
      {values.map(({ Icon, value }, i) => (
        <ToggleGroupItem
          value={value}
          key={value}
          aria-label={`${label}: ${value}`}
          variant="outline"
          size="sm"
          group={i === 0 ? 'first' : i === values.length - 1 ? 'last' : undefined}
        >
          <ToggleGroupIcon icon={Icon} size={16} />
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
