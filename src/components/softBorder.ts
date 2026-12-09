import type { CSSProperties } from 'react';
import { tokens } from '@fluentui/react-components';

/* Fluent draws a darker bottom border on inputs and dropdowns. Pointing its colour
   variables at the normal border colours gives an even outline, for this control only.
   The blue line shown on focus uses a different colour and is unaffected. */
export const softBorder = {
  '--colorNeutralStrokeAccessible': tokens.colorNeutralStroke1,
  '--colorNeutralStrokeAccessibleHover': tokens.colorNeutralStroke1Hover,
  '--colorNeutralStrokeAccessiblePressed': tokens.colorNeutralStroke1Pressed,
} as CSSProperties;
