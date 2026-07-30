import { createElement } from "react";
import type { DeckContent } from "../../webapp/src/decks/types";
import { rowDeckContent } from "../../webapp/src/decks/rowDeckContent";
import { LongformSiteSlide } from "./slides/LongformSite";
import { ProductStudioSlide } from "./slides/ProductStudio";
import { SignalRoomSlide } from "./slides/SignalRoom";
// shuttle:scaffold-imports

const definitions = [
  {
    id: "websites-longform",
    searchText:
      "websites interactive React HTML long scroll editorial field report contemporary landscape architecture climate public space Common Ground responsive website",
    content: createElement(LongformSiteSlide),
  },
  {
    id: "websites-product-studio",
    searchText:
      "websites interactive product experience configurator light camera creative tool presets material intensity responsive live stage ecommerce",
    content: createElement(ProductStudioSlide),
  },
  {
    id: "websites-signal-room",
    searchText:
      "websites utility dashboard operations workspace urban climate network stations filters incidents map list metrics monitoring responsive interface",
    content: createElement(SignalRoomSlide),
  },
  // shuttle:scaffold-slides
];

const content: DeckContent = rowDeckContent(definitions);

export default content;
