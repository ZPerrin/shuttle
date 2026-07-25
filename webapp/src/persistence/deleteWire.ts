/** Endpoint path shared by the delete client probe and the dev plugin. */
export const DELETE_ENDPOINT = "/__shuttle/delete";

export type DeleteTarget =
  | { kind: "deck"; deckId: string }
  | { kind: "slide"; deckId: string; slideId: string };

export type DeletePlan = {
  target: DeleteTarget;
  title: string;
  summary: string;
  deletePaths: string[];
  writePaths: string[];
  warnings: string[];
  nextAddress: string;
};

export type DeleteRequestBody = {
  intent: "plan" | "execute";
  target: DeleteTarget;
};
