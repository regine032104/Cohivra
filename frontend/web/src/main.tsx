import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { cssVariables } from "@cohivra/shared";
import { Shell } from "./components/Shell";
import { AppRoutes } from "./routes";
import { initializeTheme } from "./lib/theme";
import "@fontsource-variable/outfit";
import "./app/globals.css";
import "./app/studio.css";
import "./app/palette-preview.css";
import "@cohivra/editor/editor.css";
import "./app/workspace.css";
import "./app/workflows.css";

const tokens = document.createElement("style");
tokens.textContent = cssVariables();
document.head.prepend(tokens);
initializeTheme();

createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <Shell>
      <AppRoutes />
    </Shell>
  </BrowserRouter>,
);
