import { isRecord } from "../lib/record";
import {
  DELETE_ENDPOINT,
  type DeletePlan,
  type DeleteRequestBody,
  type DeleteTarget,
} from "./deleteWire";

export { DELETE_ENDPOINT };
export type { DeletePlan, DeleteTarget };

let available = false;

export function isDeleteAvailable(): boolean {
  return available;
}

export async function initDelete(): Promise<boolean> {
  try {
    const response = await fetch(DELETE_ENDPOINT);
    const payload: unknown = response.ok ? await response.json() : null;

    available = isRecord(payload) && payload.enabled === true;
  } catch {
    available = false;
  }

  return available;
}

function parseDeletePlan(payload: unknown): DeletePlan {
  if (
    !isRecord(payload) ||
    !isRecord(payload.target) ||
    (payload.target.kind !== "deck" && payload.target.kind !== "slide") ||
    typeof payload.target.deckId !== "string" ||
    typeof payload.title !== "string" ||
    typeof payload.summary !== "string" ||
    !Array.isArray(payload.deletePaths) ||
    !payload.deletePaths.every((item) => typeof item === "string") ||
    !Array.isArray(payload.writePaths) ||
    !payload.writePaths.every((item) => typeof item === "string") ||
    !Array.isArray(payload.warnings) ||
    !payload.warnings.every((item) => typeof item === "string") ||
    typeof payload.nextAddress !== "string"
  ) {
    throw new Error("malformed delete response");
  }

  if (payload.target.kind === "slide" && typeof payload.target.slideId !== "string") {
    throw new Error("malformed delete response");
  }

  return payload as DeletePlan;
}

async function requestDelete(body: DeleteRequestBody): Promise<DeletePlan> {
  const response = await fetch(DELETE_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const reason = (await response.text()).trim();

    throw new Error(reason.length > 0 ? reason : `delete refused (${response.status})`);
  }

  return parseDeletePlan(await response.json());
}

export function requestDeletePlan(target: DeleteTarget): Promise<DeletePlan> {
  return requestDelete({ intent: "plan", target });
}

export function executeDelete(target: DeleteTarget): Promise<DeletePlan> {
  return requestDelete({ intent: "execute", target });
}

export function resetDeleteForTests(): void {
  available = false;
}
