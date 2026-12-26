import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AttentionLayer } from "./AttentionLayer";

const sampleWells = () => [];

describe("AttentionLayer lifecycle ownership", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("does not allocate a WebGL canvas while its owner is inactive", () => {
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, "getContext");
    const { container, rerender } = render(
      <AttentionLayer sampleWells={sampleWells} theme="light" enabled={false} />,
    );

    expect(getContext).not.toHaveBeenCalled();
    expect(container.querySelector("canvas")).toBeNull();

    rerender(<AttentionLayer sampleWells={sampleWells} theme="light" enabled />);
    expect(getContext).toHaveBeenCalledWith(
      "webgl",
      expect.objectContaining({ alpha: true, premultipliedAlpha: true }),
    );
  });
});
