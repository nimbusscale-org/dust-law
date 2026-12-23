import { expect, it } from "vitest";
import { pointAtShareOfLength, type Curve } from "./tile-geometry.js";

it("finds points at the same height on both sides of a symmetric curve", () => {
  const curve: Curve = [
    [0, 0],
    [28, 36],
    [72, 36],
    [100, 0],
  ];
  const [leftX, leftY] = pointAtShareOfLength(curve, 0.18);
  const [middleX, middleY] = pointAtShareOfLength(curve, 0.5);
  const [rightX, rightY] = pointAtShareOfLength(curve, 0.82);

  // Bug: each point was past its share of the length, so the towers on a wall weren't level.
  expect(middleX).toBeCloseTo(50);
  expect(middleY).toBeCloseTo(27);
  expect(leftX + rightX).toBeCloseTo(100);
  expect(leftY).toBeCloseTo(rightY);
});
