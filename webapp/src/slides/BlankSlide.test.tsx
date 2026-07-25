import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BlankSlide } from "./BlankSlide";

describe("BlankSlide", () => {
  it("renders the brief and carries the data-blank marker", () => {
    render(<BlankSlide slideId="field-notes-intro" brief="Why field notes exist" />);

    const root = document.querySelector('[data-blank="field-notes-intro"]');
    expect(root).toBeInTheDocument();
    expect(screen.getByText("Why field notes exist")).toBeInTheDocument();
    expect(screen.getByText("field-notes-intro")).toBeInTheDocument();
  });

  it("renders a default brief when none was given", () => {
    render(<BlankSlide slideId="field-notes-intro" />);

    expect(screen.getByText(/unfilled slide/i)).toBeInTheDocument();
  });

  it("treats an empty or whitespace brief as absent", () => {
    render(<BlankSlide slideId="field-notes-intro" brief="   " />);

    expect(screen.getByText(/unfilled slide/i)).toBeInTheDocument();
  });
});
