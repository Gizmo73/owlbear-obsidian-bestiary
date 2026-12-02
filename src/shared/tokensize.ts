// Token footprint on the grid: how many squares across a saved image is, and fitting it to a
// creature's size (Large = 2×2, Huge = 3×3, ...).

interface Art {
  image: { width: number };
  grid: { dpi: number };
  scale: { x: number; y: number };
}

/** Squares across the token covers, as saved (image width ÷ its grid dpi × scale). */
export function footprint(art: Art): number {
  return (art.image.width / art.grid.dpi) * Math.abs(art.scale.x);
}

/**
 * The art scaled so it covers exactly `squares` across. Art already at that size (you scaled it
 * in the asset panel) is returned as is, and creatures of 1 square never rescale the art.
 */
export function fitToSquares<T extends Art>(art: T, squares: number): T {
  const have = footprint(art);
  if (squares <= 1 || !have || Math.abs(have - squares) < 0.02) return art;
  const factor = squares / have;
  return { ...art, scale: { x: art.scale.x * factor, y: art.scale.y * factor } };
}

/** Even sizes sit on grid corners, odd sizes on cell centres. */
export const sitsOnCorners = (squares: number) => squares % 2 === 0;
