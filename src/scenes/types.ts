import type { ComponentType, ReactNode } from "react";

export type SceneKind = "title" | "annotation" | "data" | "media" | "custom";

export type SceneDefinition = {
  id: string;
  kind: SceneKind;
  x: number;
  y: number;
  width: number;
  height: number;
  title: string;
  eyebrow?: ReactNode;
  body?: ReactNode;
  accent?: ReactNode;
  content?: ReactNode;
};

export type SceneComponentProps = {
  scene: SceneDefinition;
};

export type SceneComponent = ComponentType<SceneComponentProps>;
