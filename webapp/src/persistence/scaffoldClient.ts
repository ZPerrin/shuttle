// Probe/POST client for the scaffold endpoint — mirrors deckWriteBack's
// posture: availability lives in memory for the session, and only the
// endpoint's own JSON handshake counts (a static host answers any path with
// the SPA fallback page, so a 200 alone proves nothing).
import { isRecord } from "../lib/record";
import { SCAFFOLD_ENDPOINT } from "./scaffoldWire";

export { SCAFFOLD_ENDPOINT };

export type ScaffoldRequestBody =
  | { kind: "deck"; name: string; template: string; brief?: string }
  | { kind: "slide"; deckId: string; name: string; template: string; brief?: string };

export type ScaffoldResponse = { deckId: string; slideId: string; template: string };

let available = false;

export function isScaffoldAvailable(): boolean {
  return available;
}

/**
 * Probe the dev server for the scaffold endpoint. Resolves true when it
 * answers its handshake; without it the Create surface never opens and `N`
 * keeps minting an ephemeral in-memory slide.
 */
export async function initScaffold(): Promise<boolean> {
  try {
    const response = await fetch(SCAFFOLD_ENDPOINT);
    const payload: unknown = response.ok ? await response.json() : null;

    available = isRecord(payload) && payload.enabled === true;
  } catch {
    available = false;
  }

  return available;
}

/**
 * Stamp a deck or a slide. A refusal (the endpoint's 400/404/409) throws
 * carrying the endpoint's own plain-text reason, which the Create surface
 * renders inline — the endpoint stays the single authority on what is legal.
 */
export async function requestScaffold(body: ScaffoldRequestBody): Promise<ScaffoldResponse> {
  const response = await fetch(SCAFFOLD_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const reason = (await response.text()).trim();

    throw new Error(reason.length > 0 ? reason : `scaffold refused (${response.status})`);
  }

  const payload: unknown = await response.json();

  if (
    !isRecord(payload) ||
    typeof payload.deckId !== "string" ||
    typeof payload.slideId !== "string" ||
    typeof payload.template !== "string"
  ) {
    throw new Error("malformed scaffold response");
  }

  return { deckId: payload.deckId, slideId: payload.slideId, template: payload.template };
}

/** Test-only: forget the session's availability. */
export function resetScaffoldForTests(): void {
  available = false;
}
