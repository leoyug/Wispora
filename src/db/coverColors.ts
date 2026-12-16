const currentCoverColors = new Map([
  ["var(--color-tag-surface)", "var(--color-background-label-emphasis)"],
  ["var(--color-brand)", "var(--color-action-primary)"],
]);

export function normalizeCoverColors<T extends { background: string; foreground: string }>(cover: T): T {
  const background = currentCoverColors.get(cover.background) ?? cover.background;
  const foreground = currentCoverColors.get(cover.foreground) ?? cover.foreground;
  return background === cover.background && foreground === cover.foreground
    ? cover
    : { ...cover, background, foreground };
}
