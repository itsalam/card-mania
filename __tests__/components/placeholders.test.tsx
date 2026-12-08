import { CardPlaceholderImage } from '@/components/tcg-card/placeholders'
import { act, fireEvent, render, screen } from '@testing-library/react-native'

// ITS-111: which state the card image slot shows.

jest.mock('expo-image', () => {
  const { View } = require('react-native')
  return { Image: (props: any) => <View testID="card-photo" {...props} /> }
})
jest.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }))

const LOADING = 'Loading card image'
const NO_IMAGE = 'No card image'

describe('CardPlaceholderImage', () => {
  it('shows the ShadowBX art when there is no image', async () => {
    await render(<CardPlaceholderImage width={96} source={{ uri: undefined }} />)
    expect(screen.getByLabelText(NO_IMAGE)).toBeTruthy()
    expect(screen.queryByTestId('card-photo')).toBeNull()
  })

  it('shimmers while the image URL is loading', async () => {
    await render(<CardPlaceholderImage width={96} isLoading source={{ uri: undefined }} />)
    expect(screen.getByLabelText(LOADING)).toBeTruthy()
    expect(screen.queryByLabelText(NO_IMAGE)).toBeNull()
  })

  it('shimmers behind the photo until it loads', async () => {
    await render(<CardPlaceholderImage width={96} source={{ uri: 'https://cdn.test/a.png' }} />)
    expect(screen.getByLabelText(LOADING)).toBeTruthy()
    await act(async () => fireEvent(screen.getByTestId('card-photo'), 'load', {}))
    expect(screen.queryByLabelText(LOADING)).toBeNull()
  })

  it('falls back to the art when the photo fails', async () => {
    await render(<CardPlaceholderImage width={96} source={{ uri: 'https://cdn.test/a.png' }} />)
    await act(async () => fireEvent(screen.getByTestId('card-photo'), 'error', {}))
    expect(screen.getByLabelText(NO_IMAGE)).toBeTruthy()
    expect(screen.queryByTestId('card-photo')).toBeNull()
  })

  it('placeholderOnly ignores the source', async () => {
    await render(
      <CardPlaceholderImage width={96} placeholderOnly source={{ uri: 'https://cdn.test/a.png' }} />
    )
    expect(screen.getByLabelText(NO_IMAGE)).toBeTruthy()
    expect(screen.queryByTestId('card-photo')).toBeNull()
  })
})
