import { useEffect, useRef } from "react";

/**
 * A single metaball well in SCREEN space (CSS px, origin = canvas top-left).
 * `seed` is a stable per-identity phase for the wobble/ripple — without it a
 * well falls back to its slot index, and any membership change (a well joining
 * or expiring) reshuffles slots and visibly jumps every blob's phase at once.
 */
export type AttentionWell = { x: number; y: number; radius: number; strength: number; seed?: number };

/**
 * A capsule lobe: the metaball field of the segment (x1,y1)→(x2,y2) — one
 * continuous body rather than a row of point wells. Same space as wells.
 */
export type AttentionSegment = {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  radius: number;
  strength: number;
  seed?: number;
  /** Seconds since this lobe's source last had attention (0 = held, hot). */
  age?: number;
};

/**
 * A rounded-box lobe: full density inside the rect, falling off with distance
 * from its edges — the glow hugs the element's contour instead of ballooning
 * from its center. `radius` is the falloff reach; `cornerRadius` matches the
 * element's border rounding. The seed channel also carries lobe state — a
 * NEGATIVE seed marks a charging lobe (cooling ripple muted while strength
 * climbs); a seed offset by +1000 marks a FOCUSED lobe (gentle standing waves
 * emanate for as long as it holds). The wobble phase is the remainder.
 */
export type AttentionBox = {
  x: number;
  y: number;
  halfWidth: number;
  halfHeight: number;
  cornerRadius: number;
  radius: number;
  strength: number;
  seed?: number;
  /**
   * Optional directional bloom: the lobe is masked to a soft disc of `radius`
   * around the contact point (x, y) — grow the radius over time and the glow
   * wraps the element from the approach side instead of popping in whole.
   */
  bloom?: { x: number; y: number; radius: number };
  /** Seconds since this lobe's source last had attention (0 = held, hot). */
  age?: number;
};

export type AttentionLayerProps = {
  /** Compute the current wells (screen space) for time `now`. Called once per rendered frame. */
  sampleWells: (now: number) => AttentionWell[];
  /** Optional capsule lobes (screen space) for time `now`. Capped at {@link MAX_SEGMENTS}. */
  sampleSegments?: (now: number) => AttentionSegment[];
  /** Optional rounded-box lobes (screen space) for time `now`. Capped at {@link MAX_BOXES}. */
  sampleBoxes?: (now: number) => AttentionBox[];
  /** Bump when the theme flips so the layer re-reads the accent color. */
  theme: string;
  enabled: boolean;
  /** GL unavailable (no context, or the program failed to compile) — route to the DOM blob. */
  onUnavailable?: () => void;
  /**
   * Shader well capacity (default {@link MAX_WELLS}). Baked into the compiled
   * program, so it is read once at mount — GLSL ES 1.0 needs constant loop
   * bounds, and the uniform array is sized to match.
   */
  maxWells?: number;
  /** Device-pixel-ratio ceiling (default 1.5) — the render-cost lever. */
  dprCap?: number;
  /**
   * Live material overrides; omissions fall back to the classic Spectra 04
   * constants (waveFreq 9, waveSpeed 2.6, waveAmp 0.45, heat 0). `heat`
   * slides the palette by how far local average attention has faded from
   * full — 0 disables the lifecycle tint entirely.
   */
  material?: {
    waveFreq?: number;
    waveSpeed?: number;
    waveAmp?: number;
    /** How far the waves propagate before fading (in lobe radii²; higher = further). */
    waveReach?: number;
    /** Palette phase of a fully HOT source — the green anchor (~0.70). */
    hotPhase?: number;
    /** Palette span a fully COOL source travels from the hot anchor toward blue/purple. */
    heat?: number;
    /** Density-driven bullseye texture retained on top of the temperature color (0 = clean ramp). */
    shimmer?: number;
    /** Distance (in lobe radii) over which color grades hot → cold — shared by glow and waves. */
    coolDist?: number;
    /** Seconds for an unattended source to grade fully hot → cool (advected by the waves). */
    coolPeriod?: number;
    /** 1 = solid gradient glow; 0 = pulse-only (emanating rings carry the color). */
    solidity?: number;
  };
};

const DEFAULT_MATERIAL = {
  waveFreq: 3.5,
  waveSpeed: 2.6,
  waveAmp: 0.45,
  waveReach: 2.5,
  hotPhase: 0.05,
  heat: -0.65,
  shimmer: 0,
  coolDist: 1.2,
  coolPeriod: 3,
  solidity: 1,
};

/** Default well capacity; sampleWells results are capped to the strongest. */
const MAX_WELLS = 8;
/** Capsule capacity — fixed; u_segCount stays 0 when sampleSegments is absent. */
const MAX_SEGMENTS = 12;
/** Rounded-box capacity — fixed; u_boxCount stays 0 when sampleBoxes is absent. */
const MAX_BOXES = 8;
/** Idle frames (empty / all strengths < ACTIVE) before the rAF loop sleeps. */
const SLEEP_AFTER_IDLE = 30;
/** While asleep, poll the field this often to detect a fresh live well. */
const LOW_POWER_MS = 300;
/** A well below this strength is treated as inactive for the sleep gate. */
const ACTIVE = 0.02;

const VERTEX_SRC = `
attribute vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

// The metaball field: each well contributes an inverse-square lobe normalized by
// its radius (so a well's footprint scales with its deck), summed to a scalar f.
// Color is Spectra 04's exact cosine palette (same constants, same 0.32 field
// scale, same slow drift and 0.9 gamma) so the blob and the plasma slide are
// the same material. As a well decays, a radial interference ripple rings
// outward — silent on a fresh spike, loudest through the cooling band. Alpha is
// a soft cloud, fully transparent away from the blob and never opaque; output
// is premultiplied for a transparent canvas composite.
const fragmentSrc = (maxWells: number) => `
precision highp float;
uniform vec2 u_res;
uniform float u_time;
uniform int u_count;
uniform vec4 u_wells[${maxWells}]; // x, y (GL px, y-up), radius, strength
uniform float u_seeds[${maxWells}]; // stable per-well wobble/ripple phase
uniform int u_segCount;
uniform vec4 u_segPos[${MAX_SEGMENTS}]; // x1, y1, x2, y2 (GL px, y-up)
uniform vec4 u_segMeta[${MAX_SEGMENTS}]; // radius, strength, seed, unused
uniform int u_boxCount;
uniform vec4 u_boxPos[${MAX_BOXES}]; // center x, y (GL px, y-up), half extents
uniform vec4 u_boxMeta[${MAX_BOXES}]; // corner radius, falloff radius, strength, seed
uniform vec4 u_boxBloom[${MAX_BOXES}]; // contact x, y (GL px), bloom radius, unused
uniform float u_dark;
uniform float u_waveFreq; // ripple spatial frequency (rings per radius)
uniform float u_waveSpeed; // ripple phase speed
uniform float u_waveAmp; // ripple contribution to the field
uniform float u_waveReach; // how far the waves propagate before fading (in lobe radii²)
uniform float u_hotPhase; // palette phase of a fully HOT source (green anchor)
uniform float u_heat; // palette span a fully COOL source travels from the hot anchor
uniform float u_shimmer; // density-driven bullseye texture retained on top of temperature
uniform float u_coolDist; // distance (in lobe radii) over which color grades hot -> cold
uniform float u_coolPeriod; // seconds for an unattended source to grade fully hot -> cool
uniform float u_solidity; // 1 = solid gradient glow; 0 = pulse-only (rings carry the color)

vec3 pal(float t) {
  return clamp(
    vec3(0.5) + vec3(0.5) * cos(6.28318 * (vec3(1.0) * t + vec3(0.0, 0.25, 0.6))),
    0.0, 1.0);
}

void main() {
  vec2 p = gl_FragCoord.xy;
  float m = 0.0;
  float ripple = 0.0;
  // Strength-weighted heat: heat/m is the local average attention level, so
  // color can run hot where lobes are fresh and cool as they fade.
  float heat = 0.0;
  for (int i = 0; i < ${maxWells}; i++) {
    if (i >= u_count) break;
    vec4 w = u_wells[i];
    float fi = u_seeds[i];
    // Subtle organic wobble (~5px) so the blob breathes and writhes at rest.
    vec2 wob = vec2(
      sin(u_time * 0.9 + fi * 1.7) + sin(u_time * 1.3 + fi * 0.5),
      cos(u_time * 0.8 + fi * 2.1) + sin(u_time * 1.1 + fi * 1.3)
    ) * 2.5;
    vec2 d = p - (w.xy + wob);
    float r = w.z;
    float d2 = dot(d, d);
    float c = w.w * (r * r) / (d2 + r * r * 0.08);
    m += c;
    // Coolness = distance (in radii, scaled by u_coolDist) hot->cold; wells
    // carry no age, so strength stands in for the time axis.
    float distTerm = sqrt(d2) / (r * u_coolDist);
    float hotness = clamp(w.w - distTerm, 0.0, 1.0);
    heat += c * hotness;
    // Cooling ripple: gated OFF at spike/sustain strength, ON as the well
    // decays through the middle band, fading out with the last of the charge.
    // A gaussian envelope keeps the rings inside the well's own footprint.
    float cool = (1.0 - smoothstep(0.5, 0.75, w.w)) * smoothstep(0.03, 0.15, w.w);
    // Ring envelope: zero at the core (so the center never breathes) rising to
    // a gaussian band — waves are born emanating outward like a pond, not a
    // uniform inner pulse whose contraction reads as "shrinking inward".
    ripple += cool * sin(sqrt(d2) / r * u_waveFreq - u_time * u_waveSpeed + fi)
      * exp(-d2 / (r * r * u_waveReach)) * (d2 / (d2 + r * r * 0.2));
  }
  // Capsule lobes: the same material over distance-to-segment, so a trail is
  // one continuous body that elongates instead of a row of separate balls.
  for (int i = 0; i < ${MAX_SEGMENTS}; i++) {
    if (i >= u_segCount) break;
    vec4 sp = u_segPos[i];
    vec4 sm = u_segMeta[i];
    float fi = sm.z;
    vec2 wob = vec2(
      sin(u_time * 0.9 + fi * 1.7) + sin(u_time * 1.3 + fi * 0.5),
      cos(u_time * 0.8 + fi * 2.1) + sin(u_time * 1.1 + fi * 1.3)
    ) * 2.5;
    vec2 pa = p - (sp.xy + wob);
    vec2 ba = sp.zw - sp.xy;
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-4), 0.0, 1.0);
    vec2 dv = pa - ba * h;
    float d2 = dot(dv, dv);
    float r = sm.x;
    float c = sm.y * (r * r) / (d2 + r * r * 0.08);
    m += c;
    // Coolness = distance (in radii) + a time floor that rises as the source
    // ages (sm.w = seconds since attention). Both the glow and the waves read
    // this, so their color bands line up. Held focus is age 0 → hot core.
    float distTerm = sqrt(d2) / (r * u_coolDist);
    float timeTerm = clamp(sm.w / max(u_coolPeriod, 0.01), 0.0, 1.0);
    float hotness = clamp(1.0 - distTerm - timeTerm, 0.0, 1.0);
    heat += c * hotness;
    float cool = (1.0 - smoothstep(0.5, 0.75, sm.y)) * smoothstep(0.03, 0.15, sm.y);
    ripple += cool * sin(sqrt(d2) / r * u_waveFreq - u_time * u_waveSpeed + fi)
      * exp(-d2 / (r * r * u_waveReach)) * (d2 / (d2 + r * r * 0.2));
  }
  // Rounded-box lobes: distance is measured from the element's contour (SDF),
  // so density plateaus inside the rect and the glow hugs its edges — rings
  // ride parallel to the outline instead of ballooning from the center.
  for (int i = 0; i < ${MAX_BOXES}; i++) {
    if (i >= u_boxCount) break;
    vec4 bp = u_boxPos[i];
    vec4 bm = u_boxMeta[i];
    // Seed channel carries lobe state: negative = CHARGING (cooling ripple
    // muted while strength climbs); +1000 band = FOCUSED (gentle standing
    // waves emanate for as long as the lobe holds). Phase = the remainder.
    float rawSeed = abs(bm.w);
    float focused = step(500.0, rawSeed);
    float fi = rawSeed - focused * 1000.0;
    vec2 wob = vec2(
      sin(u_time * 0.9 + fi * 1.7) + sin(u_time * 1.3 + fi * 0.5),
      cos(u_time * 0.8 + fi * 2.1) + sin(u_time * 1.1 + fi * 1.3)
    ) * 2.5;
    vec2 q = abs(p - (bp.xy + wob)) - (bp.zw - vec2(bm.x));
    float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - bm.x;
    float d = max(sd, 0.0);
    float d2 = d * d;
    float r = bm.y;
    float c = bm.z * (r * r) / (d2 + r * r * 0.08);
    // Directional bloom: a soft wavefront around the contact point gates the
    // whole lobe — density and waves alike — so a fresh glow wraps the
    // element from the approach side as the radius grows.
    vec4 bl = u_boxBloom[i];
    vec2 de = p - bl.xy;
    float bloomGate = 1.0 - smoothstep(bl.z - r, bl.z + r, length(de));
    c *= bloomGate;
    m += c;
    // Contour-out cooling from the element's edge (distance in radii) plus the
    // age floor (bl.w = seconds since attention; 0 while hovered/focused → hot
    // edge). The persistent glow and the waves share this, so they align.
    float distTerm = d / (r * u_coolDist);
    float timeTerm = clamp(bl.w / max(u_coolPeriod, 0.01), 0.0, 1.0);
    float hotness = clamp(1.0 - distTerm - timeTerm, 0.0, 1.0);
    heat += c * hotness;
    float cool = (1.0 - smoothstep(0.5, 0.75, bm.z)) * smoothstep(0.03, 0.15, bm.z)
      * step(0.0, bm.w);
    // A focused element pulses at full strength (was a timid 0.3), so a clicked
    // center keeps emitting rings for as long as it holds attention.
    float waves = max(cool, focused);
    // Ring envelope zeroed at the contour, so waves emanate from the element's
    // edge outward rather than the whole glow breathing in and out.
    ripple += waves * bloomGate * sin(d / r * u_waveFreq - u_time * u_waveSpeed + fi)
      * exp(-d2 / (r * r * u_waveReach)) * (d2 / (d2 + r * r * 0.2));
  }
  // The glow's EXTENT comes from the steady density m alone — the ripple never
  // subtracts from it, so the colored region never collapses inward. A second
  // term keeps density climbing toward the core so the ball reads filled, never
  // a donut; paper gets a touch more alpha to hold the palette's saturation.
  float glow = (smoothstep(0.35, 1.0, m) * 0.55 + smoothstep(1.0, 2.4, m) * 0.35)
    * mix(1.25, 1.0, u_dark);
  // Rings are the POSITIVE half of the ripple, added as brightness on top —
  // bright wavefronts that emanate outward (pond rings) without ever cutting
  // into the glow, so there is no inward-collapse counter-motion.
  float rings = max(ripple, 0.0) * u_waveAmp;
  // u_solidity blends between the solid gradient glow (1) and pulse-only (0),
  // where the emanating rings are the whole visual and a stationary center
  // reads as alive — colored pulses born hot at the core, cooling as they go.
  float alpha = clamp(glow * u_solidity + rings, 0.0, 1.0);
  // Color base uses the steady density, so the ramp itself never flickers.
  float f = m;
  // Temperature-anchored color: heat/m is the local average attention (a blend
  // of radial distance and age), so coolness = 1 - heat/m runs 0 at a hot
  // source to 1 where the field has fully cooled. Phase is pinned at u_hotPhase
  // (red) for hot and sweeps by u_heat through the fixed red→orange→yellow→
  // green→blue ramp as it cools. It reads the STEADY density, so the color
  // ramp itself never flickers with the waves.
  float coolness = clamp(1.0 - heat / max(m, 0.001), 0.0, 1.0);
  // ONE monotonic ramp: hot at the source, cooling outward and with age — no
  // cyclic additions, so the palette never repeats across the glow. The sense
  // of motion comes from the brightness ripple (which already travels outward)
  // sweeping through this ramp: a bright wave shifts hot->cool as it radiates.
  // u_shimmer optionally adds back the density plasma texture (0 = clean ramp).
  vec3 col = pal(u_hotPhase + coolness * u_heat + f * u_shimmer);
  col = pow(col, vec3(0.9));
  gl_FragColor = vec4(col * alpha, alpha);
}
`;

function compileProgram(gl: WebGLRenderingContext, maxWells: number): WebGLProgram | null {
  const make = (type: number, source: string) => {
    const shader = gl.createShader(type);
    if (!shader) {
      return null;
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  };
  const vertex = make(gl.VERTEX_SHADER, VERTEX_SRC);
  const fragment = make(gl.FRAGMENT_SHADER, fragmentSrc(maxWells));
  if (!vertex || !fragment) {
    return null;
  }
  const program = gl.createProgram();
  if (!program) {
    return null;
  }
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

/**
 * The attention layer — a transparent WebGL metaball field painted UNDER the
 * cards (a sibling before `.canvas-plane` inside `.canvas-shell`). It reads the
 * LIVE decaying field every frame through {@link sampleWells}; the visualization
 * IS the field. Everything except the computed blob is fully transparent.
 *
 * Sleep rule: after {@link SLEEP_AFTER_IDLE} consecutive frames with no live
 * well (empty, or every strength < {@link ACTIVE}) the rAF loop stops and a
 * {@link LOW_POWER_MS} interval takes over, waking the loop when the field grows
 * a live well again. A prop-identity change (sampleWells rebuilt on a camera or
 * layout move, theme flip) also wakes it, as does the tab becoming visible. The
 * loop never spins on an idle field.
 *
 * GL patterns follow PlasmaSlide: canvas minted in-effect for StrictMode safety,
 * DPR capped at 1.5, single fullscreen-triangle draw, WEBGL_lose_context on
 * unmount. If the context or program is unavailable it calls onUnavailable and
 * renders nothing — the DOM gaze blob is the fallback.
 */
const NO_SEGMENTS: AttentionSegment[] = [];
const sampleNoSegments = () => NO_SEGMENTS;
const NO_BOXES: AttentionBox[] = [];
const sampleNoBoxes = () => NO_BOXES;

export function AttentionLayer({
  sampleWells,
  sampleSegments,
  sampleBoxes,
  theme,
  enabled,
  onUnavailable,
  maxWells = MAX_WELLS,
  dprCap = 1.5,
  material,
}: AttentionLayerProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  // Live prop mirrors so the GL effect can stay mount-once: viewport ticks and
  // theme flips update these refs (and wake the loop) without rebuilding context.
  const sampleWellsRef = useRef(sampleWells);
  const sampleSegmentsRef = useRef(sampleSegments ?? sampleNoSegments);
  const sampleBoxesRef = useRef(sampleBoxes ?? sampleNoBoxes);
  const darkRef = useRef(0);
  const enabledRef = useRef(enabled);
  const dprCapRef = useRef(dprCap);
  const materialRef = useRef({ ...DEFAULT_MATERIAL, ...material });
  const onUnavailableRef = useRef(onUnavailable);
  onUnavailableRef.current = onUnavailable;
  // Loop controls, published by the GL effect for the prop-mirror effects below.
  const wakeRef = useRef<() => void>(() => {});
  const pauseRef = useRef<() => void>(() => {});
  const resizeRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const host = hostRef.current;
    if (!host) {
      return;
    }

    // Mint the canvas here (not in JSX): cleanup loses its GL context, and a
    // dead element can never hand out a fresh one — StrictMode's dev re-run must
    // start from a virgin canvas. Same idiom as PlasmaSlide.
    const canvas = document.createElement("canvas");
    canvas.className = "attention-layer-canvas";
    canvas.setAttribute("aria-hidden", "true");
    host.prepend(canvas);

    let gl: WebGLRenderingContext | null = null;
    try {
      gl = canvas.getContext("webgl", {
        alpha: true,
        premultipliedAlpha: true,
      }) as WebGLRenderingContext | null;
    } catch {
      gl = null;
    }
    const program = gl && !gl.isContextLost() ? compileProgram(gl, maxWells) : null;

    if (!gl || !program) {
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
      onUnavailableRef.current?.();
      return;
    }

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.useProgram(program);
    const aPos = gl.getAttribLocation(program, "a_pos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    gl.clearColor(0, 0, 0, 0);

    const uRes = gl.getUniformLocation(program, "u_res");
    const uTime = gl.getUniformLocation(program, "u_time");
    const uCount = gl.getUniformLocation(program, "u_count");
    const uWells = gl.getUniformLocation(program, "u_wells");
    const uSeeds = gl.getUniformLocation(program, "u_seeds");
    const uSegCount = gl.getUniformLocation(program, "u_segCount");
    const uSegPos = gl.getUniformLocation(program, "u_segPos");
    const uSegMeta = gl.getUniformLocation(program, "u_segMeta");
    const uBoxCount = gl.getUniformLocation(program, "u_boxCount");
    const uBoxPos = gl.getUniformLocation(program, "u_boxPos");
    const uBoxMeta = gl.getUniformLocation(program, "u_boxMeta");
    const uBoxBloom = gl.getUniformLocation(program, "u_boxBloom");
    const uDark = gl.getUniformLocation(program, "u_dark");
    const uWaveFreq = gl.getUniformLocation(program, "u_waveFreq");
    const uWaveSpeed = gl.getUniformLocation(program, "u_waveSpeed");
    const uWaveAmp = gl.getUniformLocation(program, "u_waveAmp");
    const uWaveReach = gl.getUniformLocation(program, "u_waveReach");
    const uHotPhase = gl.getUniformLocation(program, "u_hotPhase");
    const uHeat = gl.getUniformLocation(program, "u_heat");
    const uShimmer = gl.getUniformLocation(program, "u_shimmer");
    const uCoolDist = gl.getUniformLocation(program, "u_coolDist");
    const uCoolPeriod = gl.getUniformLocation(program, "u_coolPeriod");
    const uSolidity = gl.getUniformLocation(program, "u_solidity");

    // Reused every frame — no per-frame allocation in the hot loop.
    const wellData = new Float32Array(maxWells * 4);
    const seedData = new Float32Array(maxWells);
    const segPosData = new Float32Array(MAX_SEGMENTS * 4);
    const segMetaData = new Float32Array(MAX_SEGMENTS * 4);
    const boxPosData = new Float32Array(MAX_BOXES * 4);
    const boxMetaData = new Float32Array(MAX_BOXES * 4);
    const boxBloomData = new Float32Array(MAX_BOXES * 4);
    const started = performance.now();
    let dpr = 1;
    let raf = 0;
    let running = false;
    let disposed = false;
    let idleFrames = 0;
    let lowPowerTimer = 0;

    const size = () => {
      dpr = Math.min(dprCapRef.current, window.devicePixelRatio || 1);
      // Layout space stays 960×540 regardless of the canvas camera. The outer
      // canvas-plane transform scales the finished slide as one composite.
      canvas.width = Math.max(1, Math.round(host.clientWidth * dpr));
      canvas.height = Math.max(1, Math.round(host.clientHeight * dpr));
    };
    resizeRef.current = size;

    const draw = (
      wells: AttentionWell[],
      segments: AttentionSegment[],
      boxes: AttentionBox[],
      seconds: number,
    ) => {
      const count = Math.min(maxWells, wells.length);
      const h = canvas.height;
      for (let i = 0; i < count; i += 1) {
        const w = wells[i];
        const o = i * 4;
        wellData[o] = w.x * dpr;
        wellData[o + 1] = h - w.y * dpr; // flip screen (y-down) to GL (y-up)
        wellData[o + 2] = w.radius * dpr;
        wellData[o + 3] = w.strength;
        seedData[i] = w.seed ?? i;
      }
      const segCount = Math.min(MAX_SEGMENTS, segments.length);
      for (let i = 0; i < segCount; i += 1) {
        const s = segments[i];
        const o = i * 4;
        segPosData[o] = s.x1 * dpr;
        segPosData[o + 1] = h - s.y1 * dpr;
        segPosData[o + 2] = s.x2 * dpr;
        segPosData[o + 3] = h - s.y2 * dpr;
        segMetaData[o] = s.radius * dpr;
        segMetaData[o + 1] = s.strength;
        segMetaData[o + 2] = s.seed ?? i;
        segMetaData[o + 3] = s.age ?? 0;
      }
      const boxCount = Math.min(MAX_BOXES, boxes.length);
      for (let i = 0; i < boxCount; i += 1) {
        const b = boxes[i];
        const o = i * 4;
        boxPosData[o] = b.x * dpr;
        boxPosData[o + 1] = h - b.y * dpr;
        boxPosData[o + 2] = b.halfWidth * dpr;
        boxPosData[o + 3] = b.halfHeight * dpr;
        boxMetaData[o] = b.cornerRadius * dpr;
        boxMetaData[o + 1] = b.radius * dpr;
        boxMetaData[o + 2] = b.strength;
        boxMetaData[o + 3] = b.seed ?? i;
        // No bloom = a fully open gate (radius far beyond any footprint).
        boxBloomData[o] = (b.bloom?.x ?? 0) * dpr;
        boxBloomData[o + 1] = b.bloom ? h - b.bloom.y * dpr : 0;
        boxBloomData[o + 2] = (b.bloom?.radius ?? 1e6) * dpr;
        boxBloomData[o + 3] = b.age ?? 0;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, seconds);
      gl.uniform1i(uCount, count);
      gl.uniform4fv(uWells, wellData);
      gl.uniform1fv(uSeeds, seedData);
      gl.uniform1i(uSegCount, segCount);
      gl.uniform4fv(uSegPos, segPosData);
      gl.uniform4fv(uSegMeta, segMetaData);
      gl.uniform1i(uBoxCount, boxCount);
      gl.uniform4fv(uBoxPos, boxPosData);
      gl.uniform4fv(uBoxMeta, boxMetaData);
      gl.uniform4fv(uBoxBloom, boxBloomData);
      gl.uniform1f(uDark, darkRef.current);
      const mat = materialRef.current;
      gl.uniform1f(uWaveFreq, mat.waveFreq);
      gl.uniform1f(uWaveSpeed, mat.waveSpeed);
      gl.uniform1f(uWaveAmp, mat.waveAmp);
      gl.uniform1f(uWaveReach, mat.waveReach);
      gl.uniform1f(uHotPhase, mat.hotPhase);
      gl.uniform1f(uHeat, mat.heat);
      gl.uniform1f(uShimmer, mat.shimmer);
      gl.uniform1f(uCoolDist, mat.coolDist);
      gl.uniform1f(uCoolPeriod, mat.coolPeriod);
      gl.uniform1f(uSolidity, mat.solidity);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const loop = () => {
      const now = performance.now();
      const wells = sampleWellsRef.current(now);
      const segments = sampleSegmentsRef.current(now);
      const boxes = sampleBoxesRef.current(now);
      draw(wells, segments, boxes, (now - started) / 1000);

      const active =
        wells.some((w) => w.strength >= ACTIVE) ||
        segments.some((s) => s.strength >= ACTIVE) ||
        boxes.some((b) => b.strength >= ACTIVE);
      idleFrames = active ? 0 : idleFrames + 1;
      if (idleFrames >= SLEEP_AFTER_IDLE) {
        sleep();
        return;
      }
      raf = requestAnimationFrame(loop);
    };

    const start = () => {
      if (running || disposed || !enabledRef.current || document.hidden) {
        return;
      }
      running = true;
      idleFrames = 0;
      raf = requestAnimationFrame(loop);
    };

    function sleep() {
      running = false;
      cancelAnimationFrame(raf);
      if (!lowPowerTimer) {
        lowPowerTimer = window.setInterval(() => {
          if (disposed) {
            return;
          }
          const pollNow = performance.now();
          if (
            sampleWellsRef.current(pollNow).some((w) => w.strength >= ACTIVE) ||
            sampleSegmentsRef.current(pollNow).some((s) => s.strength >= ACTIVE) ||
            sampleBoxesRef.current(pollNow).some((b) => b.strength >= ACTIVE)
          ) {
            wake();
          }
        }, LOW_POWER_MS);
      }
    }

    function wake() {
      if (lowPowerTimer) {
        window.clearInterval(lowPowerTimer);
        lowPowerTimer = 0;
      }
      start();
    }

    const pause = () => {
      running = false;
      cancelAnimationFrame(raf);
      if (lowPowerTimer) {
        window.clearInterval(lowPowerTimer);
        lowPowerTimer = 0;
      }
    };

    wakeRef.current = wake;
    pauseRef.current = pause;

    const handleVisibility = () => {
      if (document.hidden) {
        pause();
      } else {
        wake();
      }
    };

    size();
    const observer = new ResizeObserver(size);
    observer.observe(host);
    document.addEventListener("visibilitychange", handleVisibility);
    start();

    return () => {
      disposed = true;
      pause();
      observer.disconnect();
      document.removeEventListener("visibilitychange", handleVisibility);
      wakeRef.current = () => {};
      pauseRef.current = () => {};
      resizeRef.current = () => {};
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    };
    // Mount-once: props are read through the refs updated by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, maxWells]);

  // A rebuilt sample function (camera/layout move) is also a wake signal.
  useEffect(() => {
    sampleWellsRef.current = sampleWells;
    sampleSegmentsRef.current = sampleSegments ?? sampleNoSegments;
    sampleBoxesRef.current = sampleBoxes ?? sampleNoBoxes;
    wakeRef.current();
  }, [sampleWells, sampleSegments, sampleBoxes]);

  // The palette is self-lit — a theme flip only retunes the alpha compensation.
  useEffect(() => {
    darkRef.current = theme === "dark" ? 1 : 0;
    wakeRef.current();
  }, [theme]);

  // A dprCap change resizes the backing store in place — no context rebuild.
  useEffect(() => {
    dprCapRef.current = dprCap;
    resizeRef.current();
    wakeRef.current();
  }, [dprCap]);

  // Material knobs are plain uniforms — live-tunable without a rebuild.
  useEffect(() => {
    materialRef.current = { ...DEFAULT_MATERIAL, ...material };
    wakeRef.current();
  }, [material]);

  useEffect(() => {
    enabledRef.current = enabled;
    if (enabled) {
      wakeRef.current();
    } else {
      pauseRef.current();
    }
  }, [enabled]);

  return <div ref={hostRef} className="attention-layer" aria-hidden="true" />;
}
