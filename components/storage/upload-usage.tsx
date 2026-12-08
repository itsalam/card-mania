// ITS-101: how much of their upload storage someone has used.
//
// Layout follows Google Photos' storage manager ("Storage used: 1.22 GB of 15 GB" over a thin
// bar, https://mobbin.com/screens/9887379e-abd7-42c1-ac14-0b2809caf976) and GoPro Quik's cloud
// storage sheet (used / limit with a bar, https://mobbin.com/screens/fbe0077c-92f6-479e-ad5c-f9a940bc296b).

import {
  formatBytes,
  UploadUsage,
  UploadUsageLevel,
  usageFraction,
  usageLevel,
  useUploadUsage,
} from '@/client/upload-quota'
import { Text } from '@/components/ui/text/base-text'
import { AlertTriangle, HardDrive } from 'lucide-react-native'
import { View } from 'react-native'
import { Colors } from 'react-native-ui-lib'

const barColor = (level: UploadUsageLevel) =>
  level === 'full'
    ? Colors.$backgroundDangerHeavy
    : level === 'warn'
      ? Colors.$outlineWarning
      : Colors.$backgroundPrimaryHeavy

/** "412 MB of 1 GB used" over a thin bar. */
export function UploadUsageMeter({ usage }: { usage: UploadUsage }) {
  const level = usageLevel(usage)
  const pct = Math.round(usageFraction(usage) * 100)
  return (
    <View style={{ gap: 6 }}>
      <View
        style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}
      >
        <Text style={{ fontSize: 14, color: Colors.$textNeutral }}>
          {formatBytes(usage.usedBytes)} of {formatBytes(usage.quotaBytes)} used
        </Text>
        <Text
          style={{
            fontSize: 14,
            color: level === 'full' ? Colors.$textDanger : Colors.$textNeutral,
          }}
        >
          {pct === 0 && usage.usedBytes > 0 ? '<1' : pct}%
        </Text>
      </View>
      <View
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: 100, now: pct }}
        style={{
          height: 6,
          borderRadius: 999,
          overflow: 'hidden',
          backgroundColor: Colors.rgba(Colors.$outlineNeutral, 0.3),
        }}
      >
        <View
          style={{
            width: `${Math.max(pct, usage.usedBytes > 0 ? 2 : 0)}%`,
            height: '100%',
            borderRadius: 999,
            backgroundColor: barColor(level),
          }}
        />
      </View>
    </View>
  )
}

/** The sentence for a warn/full level, or null when there's plenty of room. */
export function uploadUsageMessage(usage: UploadUsage): string | null {
  const level = usageLevel(usage)
  if (level === 'full') {
    return `Your photo storage is full (${formatBytes(usage.quotaBytes)}). Delete some photos to add more.`
  }
  if (level === 'warn') {
    return `You've used ${Math.round(usageFraction(usage) * 100)}% of your photo storage (${formatBytes(
      usage.usedBytes
    )} of ${formatBytes(usage.quotaBytes)}).`
  }
  return null
}

/** Shown where people add photos, only once they're near or at their limit. */
export function UploadUsageNotice({ usage }: { usage?: UploadUsage }) {
  if (!usage) return null
  const message = uploadUsageMessage(usage)
  if (!message) return null
  const full = usageLevel(usage) === 'full'
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: 8,
        alignItems: 'flex-start',
        padding: 10,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: full ? Colors.rgba(Colors.$textDanger, 0.4) : Colors.$outlineWarning,
        backgroundColor: Colors.rgba(full ? Colors.$textDanger : Colors.$outlineWarning, 0.08),
      }}
    >
      <AlertTriangle size={16} color={full ? Colors.$textDanger : Colors.$outlineWarning} />
      <Text style={{ flex: 1, fontSize: 13 }}>{message}</Text>
    </View>
  )
}

/** The Settings row: label, meter and a note when near or at the limit. */
export function PhotoStorageSettingsRow() {
  const { data: usage, isError } = useUploadUsage()
  return (
    <View style={{ paddingVertical: 10, paddingRight: 20, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <HardDrive size={26} color={Colors.$iconDefault} />
        <Text variant={'large'} style={{ fontSize: 18 }}>
          Photo storage
        </Text>
      </View>
      {usage ? (
        <>
          <UploadUsageMeter usage={usage} />
          <Text style={{ fontSize: 12, color: Colors.$textNeutral }}>
            Item photos, collection backgrounds and post photos count toward this. Your profile
            photo doesn&apos;t.
          </Text>
          <UploadUsageNotice usage={usage} />
        </>
      ) : (
        <Text style={{ fontSize: 14, color: Colors.$textNeutral }}>
          {isError ? "Couldn't load your storage usage." : 'Loading…'}
        </Text>
      )}
    </View>
  )
}
