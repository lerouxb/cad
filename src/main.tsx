import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { deserializeDoc, loadDoc } from "./core/doc/persistence";
import { App } from "./app/App";
import { applyTheme, loadTheme } from "./app/theme";
import "./app/app.css";

// Apply the saved appearance before the first React paint.
applyTheme(loadTheme());

const container = document.getElementById("root");
if (!container) throw new Error("Missing #root element");

const root = createRoot(container);
void loadDoc().catch(() => {
  try { return deserializeDoc(localStorage.getItem("cad.doc") ?? ""); } catch { return null; }
}).then(saved => root.render(
  <StrictMode>
    <App saved={saved} />
  </StrictMode>,
));
