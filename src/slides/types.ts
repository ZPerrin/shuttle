import type { ReactNode } from "react";

export type SlideDefinition = {
  id: string;
  /** Source deck in the composed global scene. Authored deck files may omit it. */
  deckId?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Search-only copy for content rendered inside custom slide components. */
  searchText?: string;
  content?: ReactNode;
};

export type SlideComponentProps = {
  slide: SlideDefinition;
};
