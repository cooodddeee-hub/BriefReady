import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./index.css";
import "./components/LandingPage.css";
import "./components/LiveWorkspaceTour.css";
import "./components/LiveWorkspaceScroll.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
