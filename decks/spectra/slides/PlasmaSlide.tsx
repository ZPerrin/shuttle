import { useEffect, useRef } from "react";
import { useReducedMotion } from "motion/react";
import { useSlideLifecycle } from "../../../webapp/src/slides/slideLifecycle";
import { cosPalette } from "./palette";
import "./spectra.css";

/** Cosine palette constants — the GLSL below and the 2D fallback share them. */
const PAL_A = [0.5, 0.5, 0.5] as const;
const PAL_B = [0.5, 0.5, 0.5] as const;
const PAL_C = [1, 1, 1] as const;
const PAL_D = [0.0, 0.25, 0.6] as const;

/** The time the still frame is rendered at; chosen for a good composition. */
const STILL_TIME = 14.5;

const VERTEX_SRC = `
attribute vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAGMENT_SRC = `
precision highp float;
uniform vec2 u_res;
uniform float u_time;

vec3 pal(float t) {
  return clamp(
    vec3(0.5) + vec3(0.5) * cos(6.28318 * (vec3(1.0) * t + vec3(0.0, 0.25, 0.6))),
    0.0, 1.0);
}

float field(vec2 p, float t) {
  vec2 b1 = vec2(0.62 * sin(t * 0.31), 0.45 * cos(t * 0.23));
  vec2 b2 = vec2(0.55 * cos(t * 0.17 + 2.1), 0.50 * sin(t * 0.27 + 1.3));
  vec2 b3 = vec2(0.70 * sin(t * 0.13 + 4.2), 0.38 * cos(t * 0.37 + 0.7));
  float m = 0.11 / (dot(p - b1, p - b1) + 0.02)
          + 0.09 / (dot(p - b2, p - b2) + 0.02)
          + 0.12 / (dot(p - b3, p - b3) + 0.02);
  float w = sin(p.x * 2.7 + t * 0.8) + sin(p.y * 3.1 - t * 0.6)
          + sin((p.x + p.y) * 2.2 + t * 0.5) + sin(length(p * 3.4) - t * 1.1);
  return m * 0.32 + w * 0.16;
}

void main() {
  vec2 uv = (gl_FragCoord.xy * 2.0 - u_res) / min(u_res.x, u_res.y);
  float v = field(uv, u_time);
  vec3 col = pal(v + u_time * 0.02);
  float vig = smoothstep(1.45, 0.35, length(uv * vec2(0.85, 1.1)));
  col *= mix(0.22, 1.0, vig);
  col = pow(col, vec3(0.9));
  gl_FragColor = vec4(col, 1.0);
}
`;

/** JS mirror of the shader's field, for the canvas-2D fallback. */
function plasmaField(x: number, y: number, t: number): number {
  const b1x = 0.62 * Math.sin(t * 0.31);
  const b1y = 0.45 * Math.cos(t * 0.23);
  const b2x = 0.55 * Math.cos(t * 0.17 + 2.1);
  const b2y = 0.5 * Math.sin(t * 0.27 + 1.3);
  const b3x = 0.7 * Math.sin(t * 0.13 + 4.2);
  const b3y = 0.38 * Math.cos(t * 0.37 + 0.7);
  const d1 = (x - b1x) ** 2 + (y - b1y) ** 2;
  const d2 = (x - b2x) ** 2 + (y - b2y) ** 2;
  const d3 = (x - b3x) ** 2 + (y - b3y) ** 2;
  const m = 0.11 / (d1 + 0.02) + 0.09 / (d2 + 0.02) + 0.12 / (d3 + 0.02);
  const w =
    Math.sin(x * 2.7 + t * 0.8) +
    Math.sin(y * 3.1 - t * 0.6) +
    Math.sin((x + y) * 2.2 + t * 0.5) +
    Math.sin(Math.hypot(x * 3.4, y * 3.4) - t * 1.1);
  return m * 0.32 + w * 0.16;
}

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
 * SPECTRA 04 — a WebGL1 fragment shader (inline GLSL, no libraries): a
 * metaball-and-interference plasma cycled through a cosine palette. If the
 * context is unavailable the slide paints the same field coarsely with
 * canvas 2D, so it never renders blank. Loop pauses when hidden; the GL
 * context is explicitly lost on unmount.
 */
export function PlasmaSlide() {
  const lifecycle = useSlideLifecycle();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const phaseRef = useRef(0);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!lifecycle.isActive) {
      return;
    }

    const host = hostRef.current;
    if (!host) {
      return;
    }

    // The canvas is minted here, not in JSX: cleanup kills its GL context via
    // loseContext(), and getContext() on the same element only ever returns
    // that dead context afterwards — StrictMode's dev re-run (and any future
    // re-run of this effect) must start from a virgin element. A canvas that
    // owns a GL context also can never hand out a 2d one, so the fallback
    // path needs a fresh element too.
    const mintCanvas = () => {
      const el = document.createElement("canvas");
      el.className = "sp-canvas";
      el.setAttribute("aria-hidden", "true");
      host.prepend(el);
      return el;
    };

    let canvas = mintCanvas();
    let raf = 0;
    let running = false;
    let disposed = false;
    const retainedPhase = phaseRef.current;
    const started = performance.now();
    const elapsedPhase = () =>
      retainedPhase + Math.max(0, performance.now() - started) / 1000;
    const currentTime = () => (reduce ? STILL_TIME : STILL_TIME + elapsedPhase());

    let renderFrame: (() => void) | null = null;
    let cleanupContext: (() => void) | null = null;

    const gl = canvas.getContext("webgl") as WebGLRenderingContext | null;
    const program = gl && !gl.isContextLost() ? compileProgram(gl) : null;

    if (gl && program) {
      canvas.dataset.renderer = "webgl";
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 3, -1, -1, 3]),
        gl.STATIC_DRAW,
      );
      gl.useProgram(program);
      const aPos = gl.getAttribLocation(program, "a_pos");
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
      const uRes = gl.getUniformLocation(program, "u_res");
      const uTime = gl.getUniformLocation(program, "u_time");

      renderFrame = () => {
        gl.uniform2f(uRes, canvas.width, canvas.height);
        gl.uniform1f(uTime, currentTime());
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };
      cleanupContext = () => {
        gl.getExtension("WEBGL_lose_context")?.loseContext();
      };
    } else {
      if (gl) {
        // A context was created but the program failed: retire this canvas
        // (it can no longer provide a 2d context) and fall back on a new one.
        gl.getExtension("WEBGL_lose_context")?.loseContext();
        canvas.remove();
        canvas = mintCanvas();
      }
      canvas.dataset.renderer = "canvas2d";
      const ctx = canvas.getContext("2d");
      if (ctx) {
        renderFrame = () => {
          const w = canvas.width;
          const h = canvas.height;
          const cell = Math.max(4, Math.round(Math.min(w, h) / 88));
          const t = currentTime();
          const minSide = Math.min(w, h);
          for (let y = 0; y < h; y += cell) {
            for (let x = 0; x < w; x += cell) {
              const px = (x * 2 + cell - w) / minSide;
              const py = -((y * 2 + cell - h) / minSide);
              const v = plasmaField(px, py, t);
              const [r, g, b] = cosPalette(v + t * 0.02, PAL_A, PAL_B, PAL_C, PAL_D);
              const edge = Math.hypot(px * 0.85, py * 1.1);
              const vig = 0.22 + 0.78 * Math.min(1, Math.max(0, (1.45 - edge) / 1.1));
              ctx.fillStyle = `rgb(${Math.round(r * 255 * vig)}, ${Math.round(
                g * 255 * vig,
              )}, ${Math.round(b * 255 * vig)})`;
              ctx.fillRect(x, y, cell, cell);
            }
          }
        };
      }
    }

    const size = () => {
      // Layout space, not screen space: clientWidth ignores the canvas zoom
      // transform, so the backing store stays at the slide's native resolution
      // and the ResizeObserver stops refiring on every zoom step.
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(host.clientWidth * dpr));
      canvas.height = Math.max(1, Math.round(host.clientHeight * dpr));
      renderFrame?.();
    };

    const loop = () => {
      if (disposed || !running) {
        return;
      }
      raf = requestAnimationFrame(loop);
      renderFrame?.();
    };

    const start = () => {
      if (running || reduce || disposed) {
        return;
      }
      running = true;
      raf = requestAnimationFrame(loop);
    };

    const stop = () => {
      running = false;
      cancelAnimationFrame(raf);
      raf = 0;
    };

    const handleVisibility = () => {
      if (document.hidden) {
        stop();
      } else {
        start();
      }
    };

    size();
    const observer = new ResizeObserver(size);
    observer.observe(host);

    if (!reduce) {
      if (!document.hidden) {
        start();
      }
      document.addEventListener("visibilitychange", handleVisibility);
    }

    return () => {
      disposed = true;
      if (!reduce) {
        phaseRef.current = elapsedPhase();
      }
      stop();
      observer.disconnect();
      document.removeEventListener("visibilitychange", handleVisibility);
      cleanupContext?.();
      canvas.remove();
    };
  }, [lifecycle.isActive, reduce]);

  return (
    <div ref={hostRef} className="spectra-slide spectra-plasma">
      <div className="sp-grain" aria-hidden="true" />
      <div className="sp-vignette" aria-hidden="true" />
      <p className="sp-caption sp-caption-light">
        <strong>Spectra 02</strong>
        <span>webgl fragment shader</span>
      </p>
    </div>
  );
}
