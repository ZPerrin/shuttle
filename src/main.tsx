import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App";
import { PresentationApp } from "./present/PresentationApp";
import "./styles/global.css";

// __SHUTTLE_DECK__ is a build-time literal, so this branch constant-folds:
// a deck artifact ships only the presentation shell, the workbench build
// only the workbench.
const isDeckArtifact = typeof __SHUTTLE_DECK__ === "string" && __SHUTTLE_DECK__.length > 0;

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>{isDeckArtifact ? <PresentationApp /> : <App />}</React.StrictMode>,
);
