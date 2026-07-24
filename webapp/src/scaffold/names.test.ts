import { describe, expect, it } from "vitest";
import { pascalCase, slugify } from "./names";

describe("slugify", () => {
  it("kebab-cases free text", () => {
    expect(slugify("Field Notes")).toBe("field-notes");
    expect(slugify("  Why?  It matters!  ")).toBe("why-it-matters");
    expect(slugify("Crème brûlée 3")).toBe("creme-brulee-3");
  });

  it("returns empty for unusable input", () => {
    expect(slugify("!!!")).toBe("");
  });
});

describe("pascalCase", () => {
  it("builds a component-safe name from a slug", () => {
    expect(pascalCase("field-notes")).toBe("FieldNotes");
    expect(pascalCase("intro")).toBe("Intro");
  });
});
