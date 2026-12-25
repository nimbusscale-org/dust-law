import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { DemoHostPage } from "./demo-host-page.js";
import { DemoServerGamePage } from "./demo-server-game-page.js";
import { openPlayerLink } from "./server-connection.js";

const rootElement = document.getElementById("root");
if (rootElement === null) {
  throw new Error("demo.html has no element with the ID root.");
}

const seed = Math.floor(Math.random() * Number.MAX_SAFE_INTEGER);
const { origin, pathname, search } = window.location;
const linkCode = new URLSearchParams(search).get("link");

createRoot(rootElement).render(
  <StrictMode>
    {linkCode === null ? (
      <DemoHostPage seed={seed} demoAddress={`${origin}${pathname}`} />
    ) : (
      <DemoServerGamePage linkCode={linkCode} openPlayerLink={openPlayerLink} />
    )}
  </StrictMode>,
);
