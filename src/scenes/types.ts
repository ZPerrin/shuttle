import type { ReactNode } from "react";

export type SceneDefinition = {
  id: string;
  /** Source deck in a composed workbench. Authored deck files may omit it. */
  deckId?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  title: string;
  /** Search-only copy for content rendered inside custom scene components. */
  searchText?: string;
  eyebrow?: ReactNode;
  body?: ReactNode;
  accent?: ReactNode;
  content?: ReactNode;
};

export type SceneComponentProps = {
  scene: SceneDefinition;
};
