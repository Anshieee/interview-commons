import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

// The fonts travel with the site, so nothing is fetched from another company's servers.
import "@fontsource-variable/bricolage-grotesque/standard.css";
import "@fontsource-variable/plus-jakarta-sans/index.css";
import "./styles/app.css";
import "./styles/core.css";
import "./styles/shell.css";
import "./styles/home.css";
import "./styles/exam.css";
import "./styles/sitting.css";
import "./styles/results.css";
import "./styles/extra.css";

import { App } from "./App";
import { getStore } from "./lib/store";

// The theme is put on <html> before the first paint and kept in step with the choice.
const paint = () => {
  const { theme } = getStore();
  if (theme === "auto") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
};
paint();
window.addEventListener("storage", paint);
window.addEventListener("interview-commons:store", paint);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// A service worker keeps the pages and the questions already opened, so the site works on a weak
// connection and can be installed as an app.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => undefined);
  });
}
