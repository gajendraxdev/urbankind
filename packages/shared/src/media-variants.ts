/** Long-edge bounds; derivatives keep the complete frame and never upscale evidence. */
export const mediaVariantSizes = { thumb: 128, card: 384, detail: 1600 } as const;
export const mediaVariantQuality = { thumb: 72, card: 76, detail: 82 } as const;
export type MediaVariantSize = keyof typeof mediaVariantSizes;
export const mediaVariantVersion = 1;
