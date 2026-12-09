jest.mock('@/lib/store/client', () => ({ getSupabase: jest.fn() }))

import {
  CardPhotoLimitError,
  ensureCardPhotoRoom,
  ensureUploadRoom,
  fitsCard,
  explainUploadError,
  formatBytes,
  isUploadQuotaError,
  UploadQuotaError,
  usageFraction,
  usageLevel,
} from '@/client/upload-quota'
import { getSupabase } from '@/lib/store/client'

const GB = 1024 ** 3
const usage = (usedBytes: number, quotaBytes = GB) => ({
  usedBytes,
  quotaBytes,
  fileCount: 1,
  warnPercent: 80,
})

const mockRpc = (row: object | null, error: object | null = null) =>
  (getSupabase as jest.Mock).mockReturnValue({
    rpc: jest.fn().mockResolvedValue({ data: row ? [row] : [], error }),
  })

const rpcRow = (used: number, quota = GB) => ({
  used_bytes: used,
  quota_bytes: quota,
  file_count: 3,
  warn_percent: 80,
})

describe('formatBytes', () => {
  it('uses binary units with at most one decimal', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatBytes(412 * 1024 ** 2)).toBe('412 MB')
    expect(formatBytes(GB)).toBe('1 GB')
    expect(formatBytes(5 * GB)).toBe('5 GB')
  })
})

describe('usageLevel', () => {
  it('is ok below the warning share, warn from it, full at the limit', () => {
    expect(usageLevel(usage(0.5 * GB))).toBe('ok')
    expect(usageLevel(usage(0.8 * GB))).toBe('warn')
    expect(usageLevel(usage(GB))).toBe('full')
    expect(usageLevel(usage(GB + 1))).toBe('full')
  })
  it('treats a zero limit as full', () => {
    expect(usageLevel(usage(0, 0))).toBe('full')
    expect(usageFraction(usage(0, 0))).toBe(1)
  })
  it('caps the bar at 100% when someone is over by one file', () => {
    expect(usageFraction(usage(GB + 5_000_000))).toBe(1)
  })
})

describe('ensureUploadRoom', () => {
  it('lets the upload go ahead when there is room', async () => {
    mockRpc(rpcRow(GB - 1))
    await expect(ensureUploadRoom()).resolves.toBeUndefined()
  })
  it('throws a quota error with a readable message at the limit', async () => {
    mockRpc(rpcRow(GB))
    const error = await ensureUploadRoom().catch((e) => e)
    expect(isUploadQuotaError(error)).toBe(true)
    expect(error.message).toBe(
      "You've used all 1 GB of your photo storage. Delete some photos to add more."
    )
  })
  it("doesn't block when usage can't be read (the server still enforces it)", async () => {
    mockRpc(null, { message: 'network' })
    await expect(ensureUploadRoom()).resolves.toBeUndefined()
  })
})

describe('explainUploadError', () => {
  const refusal = { statusCode: '403', message: 'new row violates row-level security policy' }

  it("turns Storage's policy refusal into a quota error when the person is at their limit", async () => {
    mockRpc(rpcRow(GB))
    expect(await explainUploadError(refusal)).toBeInstanceOf(UploadQuotaError)
  })
  it('keeps the original error when they still have room', async () => {
    mockRpc(rpcRow(10))
    expect(await explainUploadError(refusal)).toBe(refusal)
  })
  it("doesn't re-check usage for other errors", async () => {
    const rpc = jest.fn()
    ;(getSupabase as jest.Mock).mockReturnValue({ rpc })
    const other = { statusCode: '413', message: 'Payload too large' }
    expect(await explainUploadError(other)).toBe(other)
    expect(rpc).not.toHaveBeenCalled()
  })
})

describe('per-card limit', () => {
  const MB = 1024 ** 2
  const mockCard = (used: number, quota = 5 * MB) => {
    const rpc = jest
      .fn()
      .mockResolvedValue({ data: [{ used_bytes: used, quota_bytes: quota }], error: null })
    ;(getSupabase as jest.Mock).mockReturnValue({ rpc })
    return rpc
  }

  it('fits a photo only if the card has room for all of it', () => {
    expect(fitsCard({ usedBytes: 4 * MB, quotaBytes: 5 * MB }, MB)).toBe(true)
    expect(fitsCard({ usedBytes: 4 * MB, quotaBytes: 5 * MB }, MB + 1)).toBe(false)
  })

  it('refuses a photo that would take the card over its limit', async () => {
    const rpc = mockCard(4.8 * MB)
    await expect(ensureCardPhotoRoom('item-1', 0.4 * MB)).rejects.toBeInstanceOf(
      CardPhotoLimitError
    )
    expect(rpc).toHaveBeenCalledWith('my_card_upload_usage', { p_collection_item_id: 'item-1' })
  })

  it("lets a photo through when it fits, or when usage can't be read", async () => {
    mockCard(MB)
    await expect(ensureCardPhotoRoom('item-1', 0.4 * MB)).resolves.toBeUndefined()
    ;(getSupabase as jest.Mock).mockReturnValue({
      rpc: jest.fn().mockResolvedValue({ data: null, error: new Error('offline') }),
    })
    await expect(ensureCardPhotoRoom('item-1', 0.4 * MB)).resolves.toBeUndefined()
  })

  it('says what the card limit is', () => {
    expect(new CardPhotoLimitError({ usedBytes: 5 * MB, quotaBytes: 5 * MB }).message).toBe(
      "This card's photos can use up to 5 MB, and this one won't fit. Delete one of its photos to add another."
    )
  })
})
