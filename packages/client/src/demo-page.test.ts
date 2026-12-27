// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, expect, it } from "vitest";
import { DemoPage } from "./demo-page.js";

afterEach(cleanup);

it("opens with a start tile that is open wasteland with no hostile", () => {
  render(createElement(DemoPage, { seed: 1, tilesPerPlayer: 10 }));

  const startTile = document.querySelector('[data-space="0,0"]');
  // FR-15.
  expect(startTile).not.toBeNull();
  // FR-15: the drawing has no bastion, road or outpost, and no hostile.
  expect(
    startTile?.querySelectorAll("[data-segment], [data-hostile]"),
  ).toHaveLength(0);
});
