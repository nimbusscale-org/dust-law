// @vitest-environment jsdom
import { act } from "@testing-library/react";
import { expect, it } from "vitest";
import { findOne } from "./page-queries.test-helper.js";

it("the demo reads the tiles per player from the page's address", async () => {
  window.history.replaceState(null, "", "/demo.html?tiles=15");
  const rootElement = document.createElement("div");
  rootElement.id = "root";
  document.body.append(rootElement);

  await act(async () => {
    await import("./demo.js");
  });

  // FR-14, FR-16, FR-38, FR-124-1: 3 players with 15 tiles each, less 2 tiles in each hand.
  expect(findOne("[data-tile-supply]").textContent.trim()).toBe("39");
});
