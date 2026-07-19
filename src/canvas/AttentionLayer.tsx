import { useEffect, useRef } from "react";

/** A single metaball well in SCREEN space (CSS px, origin = canvas top-left). */
export type AttentionWell = { x: number; y: number; radius: number; strength: number };

export type AttentionLayerProps = {
  /** Compute the current wells (screen space) for time `now`. Called once per rendered frame. */
  sampleWells: (now: number) => AttentionWell[];
  /** Bump when the theme flips so the layer re-reads the accent color. */
  theme: string;
  enabled: boolean;
  /** GL unavailable (no context, or the program failed to compile) — route to the DOM blob. */
  onUnavailable?: () => void;
};

/** Max wells the shader carries; sampleWells caps to the 8 strongest. */
const MAX_WELLS = 8;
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
const FRAGMENT_SRC = `
precision highp float;
uniform vec2 u_res;
uniform float u_time;
uniform int u_count;
uniform vec4 u_wells[8]; // x, y (GL px, y-up), radius, strength
uniform float u_dark;

vec3 pal(float t) {
  return clamp(
    vec3(0.5) + vec3(0.5) * cos(6.28318 * (vec3(1.0) * t + vec3(0.0, 0.25, 0.6))),
    0.0, 1.0);
}

void main() {
  vec2 p = gl_FragCoord.xy;
  float m = 0.0;
  float ripple = 0.0;
  for (int i = 0; i < 8; i++) {
    if (i >= u_count) break;
    vec4 w = u_wells[i];
    float fi = float(i);
    // Subtle organic wobble (~5px) so the blob breathes and writhes at rest.
    vec2 wob = vec2(
      sin(u_time * 0.9 + fi * 1.7) + sin(u_time * 1.3 + fi * 0.5),
      cos(u_time * 0.8 + fi * 2.1) + sin(u_time * 1.1 + fi * 1.3)
    ) * 2.5;
    vec2 d = p - (w.xy + wob);
    float r = w.z;
    float d2 = dot(d, d);
    m += w.w * (r * r) / (d2 + r * r * 0.08);
    // Cooling ripple: gated OFF at spike/sustain strength, ON as the well
    // decays through the middle band, fading out with the last of the charge.
    // A gaussian envelope keeps the rings inside the well's own footprint.
    float cool = (1.0 - smoothstep(0.5, 0.75, w.w)) * smoothstep(0.03, 0.15, w.w);
    ripple += cool * sin(sqrt(d2) / r * 9.0 - u_time * 2.6 + fi)
      * exp(-d2 / (r * r * 2.5));
  }
  float f = m + ripple * 0.45;
  // Transparent away from the blob; soft edge; a second term keeps density
  // CLIMBING toward the core so the ball reads filled, never a donut. Light
  // backgrounds wash color, so paper gets a touch more alpha to hold the
  // palette's saturation; the ripple term rides f, so rings band both the
  // color and the edge.
  float alpha = (smoothstep(0.35, 1.0, f) * 0.55 + smoothstep(1.0, 2.4, f) * 0.35)
    * mix(1.25, 1.0, u_dark);
  // 0.2 lands a full-strength core at ~2.5 palette cycles — the same traversal
  // Spectra 04's ball cores make — so a fresh spike is a 2–3 ring bullseye and
  // a dying ember sits inside the palette's first band.
  vec3 col = pal(f * 0.2 + u_time * 0.02);
  col = pow(col, vec3(0.9));
  gl_FragColor = vec4(col * alpha, alpha);
}
`;

function compileProgram(gl: WebGLRenderingContext): WebGLProgram | null {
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
  const fragment = make(gl.FRAGMENT_SHADER, FRAGMENT_SRC);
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
export function AttentionLayer({ sampleWells, theme, enabled, onUnavailable }: AttentionLayerProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  // Live prop mirrors so the GL effect can stay mount-once: viewport ticks and
  // theme flips update these refs (and wake the loop) without rebuilding context.
  const sampleWellsRef = useRef(sampleWells);
  const darkRef = useRef(0);
  const enabledRef = useRef(enabled);
  const onUnavailableRef = useRef(onUnavailable);
  onUnavailableRef.current = onUnavailable;
  // Loop controls, published by the GL effect for the prop-mirror effects below.
  const wakeRef = useRef<() => void>(() => {});
  const pauseRef = useRef<() => void>(() => {});

  useEffect(() => {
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
    const program = gl && !gl.isContextLost() ? compileProgram(gl) : null;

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
    const uDark = gl.getUniformLocation(program, "u_dark");

    // Reused every frame — no per-frame allocation in the hot loop.
    const wellData = new Float32Array(MAX_WELLS * 4);
    const started = performance.now();
    let dpr = 1;
    let raf = 0;
    let running = false;
    let disposed = false;
    let idleFrames = 0;
    let lowPowerTimer = 0;

    const size = () => {
      const rect = host.getBoundingClientRect();
      dpr = Math.min(1.5, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
    };

    const draw = (wells: AttentionWell[], seconds: number) => {
      const count = Math.min(MAX_WELLS, wells.length);
      const h = canvas.height;
      for (let i = 0; i < count; i += 1) {
        const w = wells[i];
        const o = i * 4;
        wellData[o] = w.x * dpr;
        wellData[o + 1] = h - w.y * dpr; // flip screen (y-down) to GL (y-up)
        wellData[o + 2] = w.radius * dpr;
        wellData[o + 3] = w.strength;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, seconds);
      gl.uniform1i(uCount, count);
      gl.uniform4fv(uWells, wellData);
      gl.uniform1f(uDark, darkRef.current);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const loop = () => {
      const now = performance.now();
      const wells = sampleWellsRef.current(now);
      draw(wells, (now - started) / 1000);

      const active = wells.some((w) => w.strength >= ACTIVE);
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
          const wells = sampleWellsRef.current(performance.now());
          if (wells.some((w) => w.strength >= ACTIVE)) {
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
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    };
    // Mount-once: props are read through the refs updated by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A rebuilt sampleWells (camera/layout move) is also a wake signal.
  useEffect(() => {
    sampleWellsRef.current = sampleWells;
    wakeRef.current();
  }, [sampleWells]);

  // The palette is self-lit — a theme flip only retunes the alpha compensation.
  useEffect(() => {
    darkRef.current = theme === "dark" ? 1 : 0;
    wakeRef.current();
  }, [theme]);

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
