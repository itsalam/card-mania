import { avatarStoragePath, profileLocationLabel } from '@/client/profile/format'

describe('avatarStoragePath', () => {
  const base = 'https://x.supabase.co/storage/v1/object/public/images/'

  it('returns the path of our own avatar uploads', () => {
    expect(avatarStoragePath(`${base}user-uploads/u1/avatar/a.jpg`)).toBe(
      'user-uploads/u1/avatar/a.jpg'
    )
    expect(avatarStoragePath(`${base}user-uploads/u1/avatar/a.jpg?t=1`)).toBe(
      'user-uploads/u1/avatar/a.jpg'
    )
  })

  it('ignores anything that is not one of our avatars', () => {
    expect(avatarStoragePath(null)).toBeNull()
    expect(avatarStoragePath('https://lh3.googleusercontent.com/a/photo.jpg')).toBeNull()
    expect(avatarStoragePath(`${base}user-uploads/u1/item-1/photo.jpg`)).toBeNull()
    expect(avatarStoragePath(`${base}cards/front.jpg`)).toBeNull()
  })
})

describe('profileLocationLabel', () => {
  const place = (city: string | null, state: string | null, country: string | null) =>
    ({ city, state, country }) as any

  it('uses the city and its region', () => {
    expect(profileLocationLabel(place('Vancouver', 'BC', 'Canada'))).toBe('Vancouver, BC')
  })

  it('falls back to the country, then the city alone', () => {
    expect(profileLocationLabel(place('Lyon', null, 'France'))).toBe('Lyon, France')
    expect(profileLocationLabel(place('lyon', '', ''))).toBe('Lyon')
  })

  it('returns null without a city', () => {
    expect(profileLocationLabel(null)).toBeNull()
    expect(profileLocationLabel(place(null, 'BC', 'Canada'))).toBeNull()
  })
})
