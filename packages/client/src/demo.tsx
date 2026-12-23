import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { DemoPage } from "./demo-page.js";

const rootElement = document.getElementById("root");
if (rootElement === null) {
  throw new Error("demo.html has no element with the ID root.");
}

createRoot(rootElement).render(
  <StrictMode>
    <DemoPage />
  </StrictMode>,
);
