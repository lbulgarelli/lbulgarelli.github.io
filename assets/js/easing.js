// Share the small timing helpers that the Work cards and the melt both use.
export const clamp = value => Math.min(1, Math.max(0, value));

// Return how far a time is through a span, from 0 before it to 1 after it.
export const span = (time, from, to) => clamp((time - from) / (to - from));

// Slow down at both ends.
export const easeInOut = progress => progress * progress * (3 - 2 * progress);
