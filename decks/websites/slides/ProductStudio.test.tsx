import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProductStudioSlide } from "./ProductStudio";

describe("ProductStudioSlide", () => {
  it("presents a configurable product with a live default setup", () => {
    render(<ProductStudioSlide />);

    expect(
      screen.getByRole("heading", { name: "Shape the light. Keep the moment." }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("websites-product")).toHaveAttribute(
      "data-shot",
      "portrait",
    );
    expect(screen.getByRole("button", { name: "Soft portrait" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByText("ƒ 2.8")).toBeInTheDocument();
  });

  it("retunes the staged object through scene, output, and finish controls", () => {
    render(<ProductStudioSlide />);

    fireEvent.click(screen.getByRole("button", { name: "Frozen motion" }));
    fireEvent.change(screen.getByRole("slider", { name: "Light output" }), {
      target: { value: "84" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Field moss" }));

    const product = screen.getByTestId("websites-product");
    expect(product).toHaveAttribute("data-shot", "motion");
    expect(product).toHaveAttribute("data-intensity", "84");
    expect(product).toHaveAttribute("data-material", "moss");
    expect(screen.getByText("ƒ 4")).toBeInTheDocument();
  });

  it("keeps the purchase gesture local and reversible", () => {
    render(<ProductStudioSlide />);

    fireEvent.click(screen.getByRole("button", { name: "Add to kit" }));

    expect(
      screen.getByRole("button", { name: "In your kit · 01" }),
    ).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "In your kit · 01" }));
    expect(screen.getByRole("button", { name: "Add to kit" })).toBeInTheDocument();
  });
});
