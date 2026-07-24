import { createElement } from "react";
import type { DeckContent } from "../../webapp/src/decks/types";
import { rowDeckContent } from "../../webapp/src/decks/rowDeckContent";
import { LandscapeSlide } from "./slides/LandscapeSlide";
import { SlicesSlide } from "./slides/SlicesSlide";
import { ThresholdSlide } from "./slides/ThresholdSlide";
// shuttle:scaffold-imports

const definitions = [
  {
    id: "facet-landscape",
    searchText:
      "facet machine learning model analytics experiment landscape compare candidates precision recall calibration latency interactive dashboard",
    content: createElement(LandscapeSlide),
  },
  {
    id: "facet-threshold",
    searchText:
      "facet confidence threshold confusion matrix precision recall false positive false negative score distribution interactive selection",
    content: createElement(ThresholdSlide),
  },
  {
    id: "facet-slices",
    searchText:
      "facet multidimensional crossfilter linked charts cohort region channel device segment model performance slice explorer",
    content: createElement(SlicesSlide),
  },
  // shuttle:scaffold-slides
];

const content: DeckContent = rowDeckContent(definitions);

export default content;
