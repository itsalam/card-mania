import { Colors } from 'react-native-ui-lib'

/**
 * ShadowBx brand purple, taken from the box mark (assets/brand/shadowbx-logo.svg). ITS-171.
 * 30 = filled surfaces and primary text on light; 50 = mid tone; 70/80 = tints;
 * 60 = primary text/icons on dark backgrounds; 10/5 = deep tints on dark.
 */
export const BRAND_PURPLE = {
  5: '#2a1540',
  10: '#3b1858',
  30: '#662d91',
  40: '#7440a0',
  50: '#8557a7',
  60: '#b89ad0',
  70: '#d6c5e4',
  80: '#ece3f3',
} as const

export const NAV_THEME = {
  light: {
    background: Colors.white, // background
    border: BRAND_PURPLE[30],
    card: Colors.white,
    notification: 'hsl(0 84.2% 60.2%)', // destructive
    primary: BRAND_PURPLE[30],
    text: BRAND_PURPLE[30],
  },
  dark: {
    background: Colors.dark, // background
    border: BRAND_PURPLE[60],
    card: Colors.dark,
    notification: 'hsl(0 84.2% 60.2%)', // destructive
    primary: BRAND_PURPLE[60],
    text: BRAND_PURPLE[60],
  },
}
