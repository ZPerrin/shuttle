/**
 * Gear-train kinematics.
 *
 * Teeth are stylised trapezoids, but they sit on true pitch circles and the
 * rotation math is exact: meshed wheels counter-rotate with omega ∝ 1/teeth,
 * and initial angles are phase-aligned so teeth fall into gaps instead of
 * clipping through each other.
 */

export const TAU = Math.PI * 2;

export type Vec2 = { x: number; y: number };

export type TrainGear = {
  teeth: number;
  /** Pitch radius = module × teeth / 2. */
  radius: number;
  x: number;
  y: number;
  /** Angle at crank angle 0, phase-aligned with the driving wheel. */
  angle: number;
  /** Signed angular velocity per unit crank angular velocity. */
  omega: number;
};

export const normalizeAngle = (angle: number): number => {
  const wrapped = angle % TAU;
  return wrapped < 0 ? wrapped + TAU : wrapped;
};

export const pitchRadius = (teeth: number, module: number): number => (module * teeth) / 2;

/** External mesh: the driven wheel counter-rotates, slowed by its tooth count. */
export const meshedOmega = (
  driveOmega: number,
  driveTeeth: number,
  drivenTeeth: number,
): number => (-driveOmega * driveTeeth) / drivenTeeth;

/**
 * Tooth phase of a wheel seen along `direction`: 0 when a tooth centre points
 * exactly that way, π when a gap centre does.
 */
export const toothPhaseAt = (teeth: number, angle: number, direction: number): number =>
  normalizeAngle(teeth * (angle - direction));

/**
 * Initial angle for a driven wheel whose centre lies along `meshDirection`
 * from the driver. Teeth interleave when the two tooth phases at the mesh
 * point sum to π (a tooth always meets a gap); the mesh ratio keeps that sum
 * invariant for all time, so aligning it at angle 0 aligns it forever.
 */
export const meshedAngle = (
  driveTeeth: number,
  driveAngle: number,
  drivenTeeth: number,
  meshDirection: number,
): number => {
  const drivePhase = driveTeeth * (driveAngle - meshDirection);
  return meshDirection + Math.PI + (Math.PI - drivePhase) / drivenTeeth;
};

/** A chain of externally meshed wheels; the first entry is the driving wheel. */
export const solveTrain = (
  teethCounts: number[],
  module: number,
  drive: { x: number; y: number; angle: number; omega: number },
  meshDirections: number[] = [],
): TrainGear[] => {
  const gears: TrainGear[] = [];
  let previous: TrainGear = {
    teeth: teethCounts[0],
    radius: pitchRadius(teethCounts[0], module),
    x: drive.x,
    y: drive.y,
    angle: drive.angle,
    omega: drive.omega,
  };
  gears.push(previous);

  for (let i = 1; i < teethCounts.length; i += 1) {
    const direction = meshDirections[i - 1] ?? 0;
    const radius = pitchRadius(teethCounts[i], module);
    const distance = previous.radius + radius;
    const gear: TrainGear = {
      teeth: teethCounts[i],
      radius,
      x: previous.x + Math.cos(direction) * distance,
      y: previous.y + Math.sin(direction) * distance,
      angle: meshedAngle(previous.teeth, previous.angle, teethCounts[i], direction),
      omega: meshedOmega(previous.omega, previous.teeth, teethCounts[i]),
    };
    gears.push(gear);
    previous = gear;
  }

  return gears;
};

/** ω_out / ω_in of a simple train — idlers cancel except for their sign flip. */
export const trainRatio = (teethCounts: number[]): number => {
  let ratio = 1;
  for (let i = 1; i < teethCounts.length; i += 1) {
    ratio *= -teethCounts[i - 1] / teethCounts[i];
  }
  return ratio;
};

/**
 * Stylised gear outline: trapezoid teeth straddling the pitch circle, tooth 0
 * centred on +x. Local coordinates; position/rotate via SVG transform.
 */
export const gearPath = (teeth: number, module: number): string => {
  const pitch = TAU / teeth;
  const radius = pitchRadius(teeth, module);
  const rootRadius = radius - module * 1.1;
  const tipRadius = radius + module * 0.85;
  const rootHalf = pitch * 0.27;
  const tipHalf = pitch * 0.16;
  const point = (r: number, a: number): string =>
    `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`;

  const parts: string[] = [];
  for (let k = 0; k < teeth; k += 1) {
    const centre = k * pitch;
    parts.push(
      `${k === 0 ? "M" : "L"} ${point(rootRadius, centre - rootHalf)}`,
      `L ${point(tipRadius, centre - tipHalf)}`,
      `A ${tipRadius.toFixed(2)} ${tipRadius.toFixed(2)} 0 0 1 ${point(tipRadius, centre + tipHalf)}`,
      `L ${point(rootRadius, centre + rootHalf)}`,
      `A ${rootRadius.toFixed(2)} ${rootRadius.toFixed(2)} 0 0 1 ${point(rootRadius, centre + pitch - rootHalf)}`,
    );
  }
  return `${parts.join(" ")} Z`;
};

/**
 * Smoothed gear silhouette sampled as a closed loop of points — the target
 * figure for the epicycle scene. The logistic-of-cosine radius gives teeth
 * with soft shoulders so the Fourier series converges gracefully.
 */
export const gearOutlinePoints = (teeth: number, module: number, samples: number): Vec2[] => {
  const radius = pitchRadius(teeth, module);
  const rootRadius = radius - module * 1.1;
  const tipRadius = radius + module * 0.85;
  const points: Vec2[] = [];
  for (let i = 0; i < samples; i += 1) {
    const phi = (i / samples) * TAU;
    const pulse = 1 / (1 + Math.exp(-5 * Math.cos(teeth * phi)));
    const r = rootRadius + (tipRadius - rootRadius) * pulse;
    points.push({ x: r * Math.cos(phi), y: r * Math.sin(phi) });
  }
  return points;
};
