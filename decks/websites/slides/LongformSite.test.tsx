import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LongformSiteSlide } from "./LongformSite";

describe("LongformSiteSlide", () => {
  it("renders a complete editorial website narrative inside one slide", () => {
    render(<LongformSiteSlide />);

    expect(
      screen.getByRole("heading", { name: "A city block, learning to breathe." }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: "The brief was not to make a park. It was to make a place that could keep changing.",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Build for succession, not completion." })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Go while the asters are still awake." })).toBeInTheDocument();
    expect(screen.getByText("1.7m")).toBeInTheDocument();
  });

  it("retunes the site atmosphere without leaving the slide", () => {
    render(<LongformSiteSlide />);

    fireEvent.click(screen.getByRole("button", { name: "Show the site at dusk" }));

    expect(screen.getByTestId("websites-longform")).toHaveAttribute(
      "data-atmosphere",
      "dusk",
    );
    expect(screen.getByRole("button", { name: "Show the site at dusk" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("moves between internal chapters within the website scroll root", () => {
    render(<LongformSiteSlide />);

    const root = screen.getByTestId("websites-longform");
    const method = root.querySelector<HTMLElement>('[data-chapter="method"]');
    const scrollTo = vi.fn();
    Object.defineProperty(root, "scrollTo", { value: scrollTo });
    Object.defineProperty(method, "offsetTop", { value: 920 });

    fireEvent.click(screen.getByRole("button", { name: "Method" }));

    expect(scrollTo).toHaveBeenCalledWith({ top: 866, behavior: "smooth" });
    expect(screen.getByRole("button", { name: "Method" })).toHaveClass("is-active");
  });

  it("completes the local field-notes interaction without a network request", () => {
    render(<LongformSiteSlide />);

    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "reader@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Join the field notes" }));

    expect(screen.getByRole("status")).toHaveTextContent(
      "You’re on the list. See you outside.",
    );
    expect(screen.queryByLabelText("Email address")).not.toBeInTheDocument();
  });
});
