import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { isTauri } from "./lib/platform";
import { serviceWorkerEnabled } from "./lib/appUpdate";

const root = ReactDOM.createRoot(document.getElementById("root") as HTMLElement);
const render = (Root: React.ComponentType) =>
  root.render(
    <React.StrictMode>
      <Root />
    </React.StrictMode>,
  );

// The web entry stays free of the editor; the desktop app loads it before its first render, so no fallback flashes.
if (isTauri()) void import("./TauriApp").then((m) => render(m.default));
else render(App);

if (serviceWorkerEnabled(import.meta.env.MODE, import.meta.env.PROD)) {
  void import("./lib/registerServiceWorker").then((m) => m.registerServiceWorker());
}
