import { createElement } from "react";
import type { DeckContent } from "../../src/decks/types";
import type { SceneDefinition } from "../../src/scenes/types";
import { CANVAS_SLIDE_SIZE, DECK_ROW_GAP } from "../../src/workbench/canvasModel";
import { AuroraScene } from "./scenes/AuroraScene";
import { FlowScene } from "./scenes/FlowScene";
import { PlasmaScene } from "./scenes/PlasmaScene";
import { RosetteScene } from "./scenes/RosetteScene";
import { TypeScene } from "./scenes/TypeScene";

const STRIDE = CANVAS_SLIDE_SIZE.width + DECK_ROW_GAP;

const definitions = [
  {
    id: "spectra-aurora",
    searchText:
      "aurora pure CSS gradients conic radial blend blur drift slow weather northern lights curtain ridge pointer tilt warm night sky",
    content: createElement(AuroraScene),
  },
  {
    id: "spectra-flow",
    searchText:
      "flow field curl noise particles canvas 2D trails additive glow stir pointer current ink rivers luminous drift palette",
    content: createElement(FlowScene),
  },
  {
    id: "spectra-rosette",
    searchText:
      "rosette guilloché guilloche engraving banknote linework epitrochoid spirograph seed shuffle new engraving wheel depth plate generative SVG",
    content: createElement(RosetteScene),
  },
  {
    id: "spectra-plasma",
    searchText:
      "plasma WebGL fragment shader GLSL metaball blobs palette cycling iridescent vivid fullscreen quad fallback",
    content: createElement(PlasmaScene),
  },
  {
    id: "spectra-type",
    searchText:
      "the browser painted all of this giant type glass panes parallax 3D perspective backdrop-filter refraction finale",
    content: createElement(TypeScene),
  },
];

const scenes: SceneDefinition[] = definitions.map((definition, index) => ({
  ...definition,
  x: index * STRIDE,
  y: 0,
  width: CANVAS_SLIDE_SIZE.width,
  height: CANVAS_SLIDE_SIZE.height,
}));

const content: DeckContent = {
  scenes,
  cameraTargets: scenes.map((scene) => ({
    id: scene.id,
    x: scene.x + scene.width / 2,
    y: scene.y + scene.height / 2,
    scale: 1,
  })),
  route: scenes.map((scene) => scene.id),
};

export default content;
