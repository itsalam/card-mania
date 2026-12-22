import {
  Montserrat_100Thin,
  Montserrat_100Thin_Italic,
  Montserrat_200ExtraLight,
  Montserrat_300Light,
  Montserrat_400Regular,
  Montserrat_500Medium,
  Montserrat_600SemiBold,
  Montserrat_700Bold,
  Montserrat_800ExtraBold,
  Montserrat_900Black,
} from '@expo-google-fonts/montserrat'
import { useFonts } from 'expo-font'
import * as SplashScreen from 'expo-splash-screen'
import React, { ReactNode } from 'react'

import { useEffectiveColorScheme } from '@/features/settings/hooks/effective-color-scheme'
import { BRAND_PURPLE, BRAND_SILVER, NAV_THEME } from '@/lib/constants'
import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider as RNThemeProvider,
  Theme,
} from '@react-navigation/native'
import { Platform } from 'react-native'
import { Colors } from 'react-native-ui-lib'

Colors.supportDarkMode()
Colors.loadSchemes({
  light: {
    $backgroundPrimaryHeavy: BRAND_PURPLE[30],
    $backgroundPrimaryMedium: BRAND_PURPLE[50],
    $backgroundPrimaryLight: BRAND_PURPLE[80],
    $textPrimary: BRAND_PURPLE[30],
    $iconPrimary: BRAND_PURPLE[30],
    $iconPrimaryLight: BRAND_PURPLE[50],
    $outlinePrimary: BRAND_PURPLE[30],
    // Sports silver (BRAND_SILVER): keylines and outlines in light; never text or fills.
    $outlineSilver: BRAND_SILVER[50],
    // A single highlight: a section's keyline, an active rim.
    $highlightSilver: BRAND_SILVER[30],
    // Text and icons on a filled primary, danger or success surface: light in both themes.
    // ui-lib's $textDefaultLight is the inverse of $textDefault, so it turns dark in dark mode.
    $textOnFill: Colors.white,
    $iconOnFill: Colors.white,
    // Promo box accents (admin.promos.accent → `$accent<Hue>`, see features/promos/accent.ts).
    $accentViolet: Colors.violet30,
    $accentPurple: Colors.purple30,
    $accentBlue: Colors.blue30,
    $accentCyan: Colors.cyan30,
    $accentGreen: Colors.green30,
    $accentYellow: Colors.yellow30,
    $accentOrange: Colors.orange30,
    $accentRed: Colors.red30,
    $accentGrey: Colors.grey30,
  },
  dark: {
    $backgroundPrimaryHeavy: BRAND_PURPLE[40],
    $backgroundPrimaryMedium: BRAND_PURPLE[10],
    $backgroundPrimaryLight: BRAND_PURPLE[5],
    $textPrimary: BRAND_PURPLE[60],
    $iconPrimary: BRAND_PURPLE[60],
    $iconPrimaryLight: BRAND_PURPLE[50],
    $outlinePrimary: BRAND_PURPLE[60],
    // In dark, silver clashes with light cards and text: everyday lines stay neutral (a muted
    // silver), and full silver is kept for highlights only.
    $outlineSilver: Colors.rgba(BRAND_SILVER[30], 0.35) ?? BRAND_SILVER[30],
    $highlightSilver: BRAND_SILVER[70],
    $textOnFill: Colors.white,
    $iconOnFill: Colors.white,
    $accentViolet: Colors.violet50,
    $accentPurple: Colors.purple50,
    $accentBlue: Colors.blue50,
    $accentCyan: Colors.cyan50,
    $accentGreen: Colors.green50,
    $accentYellow: Colors.yellow50,
    $accentOrange: Colors.orange50,
    $accentRed: Colors.red50,
    $accentGrey: Colors.grey50,
  },
})

const LIGHT_THEME: Theme = {
  ...DefaultTheme,
  colors: NAV_THEME.light,
}
const DARK_THEME: Theme = {
  ...DarkTheme,
  colors: NAV_THEME.dark,
}

const ThemeContext = React.createContext<Theme | null>(null)

const ThemeProvider = ({ children }: { children: ReactNode }) => {
  const [isColorSchemeLoaded, setIsColorSchemeLoaded] = React.useState(false)
  const hasMounted = React.useRef(false)

  const colorScheme = useEffectiveColorScheme()

  // Synchronously update Colors before any child renders.
  // useLayoutEffect fires too late — children can read Colors.* before the
  // effect runs when colorScheme changes mid-session.
  Colors.setScheme(colorScheme)

  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', colorScheme === 'dark')
  }

  const [loaded] = useFonts({
    SpaceMono: require('@/assets/fonts/SpaceMono-Regular.ttf'),
    Roboto: require('@/assets/fonts/Roboto-Regular.ttf'),
    BitcountGrid: require('@/assets/fonts/BitcountGrid.ttf'),
    Montserrat_100Thin: Montserrat_100Thin,
    Montserrat_200ExtraLight: Montserrat_200ExtraLight,
    Montserrat_300Light: Montserrat_300Light,
    Montserrat_400Regular: Montserrat_400Regular,
    Montserrat_500Medium: Montserrat_500Medium,
    Montserrat_600SemiBold: Montserrat_600SemiBold,
    Montserrat_700Bold: Montserrat_700Bold,
    Montserrat_800ExtraBold: Montserrat_800ExtraBold,
    Montserrat_900Black: Montserrat_900Black,
    Montserrat_100Thin_Italic: Montserrat_100Thin_Italic,
  })

  useIsomorphicLayoutEffect(() => {
    if (hasMounted.current) {
      return
    }

    if (Platform.OS === 'web') {
      // Adds the background color to the html element to prevent white background on overscroll.
      document.documentElement.classList.add('bg-background')
    }
    setIsColorSchemeLoaded(true)
    hasMounted.current = true
  }, [])

  if (!isColorSchemeLoaded) {
    return null
  }

  if (!loaded) {
    // Async font loading only occurs in development.
    return null
  } else {
    SplashScreen.hide()
  }

  return (
    <RNThemeProvider value={colorScheme === 'dark' ? DARK_THEME : LIGHT_THEME}>
      {children}
    </RNThemeProvider>
  )
}

const useIsomorphicLayoutEffect =
  Platform.OS === 'web' && typeof window === 'undefined' ? React.useEffect : React.useLayoutEffect

export default ThemeProvider
