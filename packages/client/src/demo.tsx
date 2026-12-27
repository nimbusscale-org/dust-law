import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { DemoAddressPage } from "./demo-address-page.js";

const rootElement = document.getElementById("root");
if (rootElement === null) {
  throw new Error("demo.html has no element with the ID root.");
}

const seed = Math.floor(Math.random() * Number.MAX_SAFE_INTEGER);

createRoot(rootElement).render(
  <StrictMode>
    <DemoAddressPage seed={seed} search={window.location.search} />
  </StrictMode>,
);
