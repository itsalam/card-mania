jest.mock('@/lib/store/client', () => ({ getSupabase: jest.fn() }))
jest.mock('@/lib/store/functions/helpers', () => ({ requireUser: jest.fn() }))
jest.mock('expo-crypto', () => ({ randomUUID: () => 'uuid' }))
jest.mock('expo-image-manipulator', () => ({ ImageManipulator: {}, SaveFormat: {} }))
jest.mock('expo-device', () => ({ osVersion: '26.0', modelName: 'iPhone 17 Pro' }))
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '1.2.3', ios: { buildNumber: '45' } } },
}))

import { feedbackContext, feedbackErrorMessage, useFeedbackSheet } from '@/client/feedback'
import { Platform } from 'react-native'

describe('feedbackContext', () => {
  it('has the device, OS and app version, and nothing about the account', () => {
    const ctx = feedbackContext()
    expect(ctx).toMatchObject({
      os: Platform.OS,
      os_version: '26.0',
      device: 'iPhone 17 Pro',
      app_version: '1.2.3',
    })
    expect(Object.keys(ctx).sort()).toEqual(
      ['app_version', 'build', 'device', 'os', 'os_version'].sort()
    )
  })
})

describe('feedbackErrorMessage', () => {
  it("passes the RPC's own wording through for known errors", () => {
    const msg = "You've sent a lot of feedback this hour. Try again later."
    expect(feedbackErrorMessage({ message: msg })).toBe(msg)
    expect(feedbackErrorMessage({ message: 'Tell us what happened' })).toBe('Tell us what happened')
  })
  it('falls back to a generic message otherwise', () => {
    expect(feedbackErrorMessage(new Error('network'))).toBe(
      'Could not send your feedback. Please try again.'
    )
  })
})

describe('useFeedbackSheet', () => {
  it('opens on a kind and closes', () => {
    useFeedbackSheet.getState().open('idea')
    expect(useFeedbackSheet.getState()).toMatchObject({ visible: true, kind: 'idea' })
    useFeedbackSheet.getState().close()
    expect(useFeedbackSheet.getState().visible).toBe(false)
    useFeedbackSheet.getState().open()
    expect(useFeedbackSheet.getState().kind).toBe('bug')
  })
})
