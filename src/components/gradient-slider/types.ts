export interface ColorStop {
  id: string;
  hex: string;      // "#rrggbb" | "#rrggbbaa"
  position: number; // 0–100
}

export type GradientColorSpace = 'oklch' | 'oklab' | 'srgb' | 'p3';