import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SignalRoomSlide } from "./SignalRoom";

describe("SignalRoomSlide", () => {
  it("opens as a calm network overview with one focused station", () => {
    render(<SignalRoomSlide />);

    expect(screen.getByRole("heading", { name: "Signal room" })).toBeInTheDocument();
    expect(screen.getByText("5 of 6 reporting")).toBeInTheDocument();
    expect(screen.getByLabelText("Selected station R-02")).toHaveTextContent(
      "Bend Wetland",
    );
    expect(screen.getByLabelText("All zone station map")).toBeInTheDocument();
  });

  it("filters the network and carries focus to a station in the chosen zone", () => {
    render(<SignalRoomSlide />);

    fireEvent.click(screen.getByRole("button", { name: "North" }));

    const map = screen.getByLabelText("North zone station map");
    expect(within(map).getAllByRole("button")).toHaveLength(2);
    expect(screen.getByLabelText("Selected station N-04")).toHaveTextContent(
      "Juniper Court",
    );
  });

  it("switches between spatial and scan-first list views", () => {
    render(<SignalRoomSlide />);

    fireEvent.click(screen.getByRole("button", { name: "List" }));

    expect(screen.getByTestId("websites-signal")).toHaveAttribute("data-view", "list");
    expect(screen.getByLabelText("All zone station list")).toBeInTheDocument();
    expect(screen.queryByLabelText("All zone station map")).not.toBeInTheDocument();
  });

  it("updates the detail panel from a selected network point", () => {
    render(<SignalRoomSlide />);

    fireEvent.click(
      screen.getByRole("button", { name: "S-09 Prairie School, watch" }),
    );

    expect(screen.getByLabelText("Selected station S-09")).toHaveTextContent(
      "Prairie School",
    );
    expect(screen.getByLabelText("Selected station S-09")).toHaveTextContent("29.1°");
  });
});
