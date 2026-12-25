import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HostPage } from "./host-page.js";
import { PlayerPage } from "./player-page.js";
import { openPlayerLink, startGameOnServer } from "./server-connection.js";

const rootElement = document.getElementById("root");
if (rootElement === null) {
  throw new Error("index.html has no element with the ID root.");
}

const { origin, pathname, search } = window.location;
const linkCode = new URLSearchParams(search).get("link");

createRoot(rootElement).render(
  <StrictMode>
    {linkCode === null ? (
      <HostPage
        appAddress={`${origin}${pathname}`}
        startGameOnServer={startGameOnServer}
      />
    ) : (
      <PlayerPage linkCode={linkCode} openPlayerLink={openPlayerLink} />
    )}
  </StrictMode>,
);
