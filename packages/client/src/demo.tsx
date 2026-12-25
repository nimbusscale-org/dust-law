import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { DemoPage } from "./demo-page.js";

const rootElement = document.getElementById("root");
if (rootElement === null) {
  throw new Error("demo.html has no element with the ID root.");
}

const seed = Math.floor(Math.random() * Number.MAX_SAFE_INTEGER);

createRoot(rootElement).render(
  <StrictMode>
    <DemoPage seed={seed} />
  </StrictMode>,
);
