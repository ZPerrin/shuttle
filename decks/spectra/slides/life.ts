export type LifeGrid = boolean[];

export function cellIndex(x: number, y: number, width: number): number {
  return y * width + x;
}

/**
 * A fresh random field at the given fill density (0..1). Deterministic when
 * handed a seeded `rand`; the autonomous Spectra slide feeds it `Math.random`
 * so no two soups look alike, and reseeds whenever a run stalls out.
 */
export function randomLife(
  width: number,
  height: number,
  density: number,
  rand: () => number,
): LifeGrid {
  return Array.from({ length: width * height }, () => rand() < density);
}

export function stepLife(grid: LifeGrid, width: number, height: number): LifeGrid {
  return grid.map((alive, index) => {
    const x = index % width;
    const y = Math.floor(index / width);
    let neighbors = 0;

    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (dx === 0 && dy === 0) {
          continue;
        }
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
          neighbors += grid[cellIndex(nx, ny, width)] ? 1 : 0;
        }
      }
    }

    return alive ? neighbors === 2 || neighbors === 3 : neighbors === 3;
  });
}
