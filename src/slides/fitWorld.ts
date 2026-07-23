export type WorldFit = { scale: number; left: number; top: number; width: number; height: number };

/** Contain-fit a fixed world into a measured container, centered. */
export function fitWorld(
  world: { width: number; height: number },
  width: number,
  height: number,
): WorldFit {
  const scale = Math.min(width / world.width, height / world.height);
  return {
    scale,
    left: (width - world.width * scale) / 2,
    top: (height - world.height * scale) / 2,
    width,
    height,
  };
}

/** World size straight from the exported SVG's viewBox. */
export function parseSvgSize(svgMarkup: string): { width: number; height: number } {
  const match = svgMarkup.match(/viewBox="[-\d.]+ [-\d.]+ ([\d.]+) ([\d.]+)"/);
  if (!match) return { width: 1600, height: 900 };
  return { width: Number(match[1]), height: Number(match[2]) };
}
