import Workspace from "./Workspace.jsx";
import LiveWorkspace from "./LiveWorkspace.jsx";

export function App() {
  return new URLSearchParams(window.location.search).get("demo") === "1" ? (
    <Workspace />
  ) : (
    <LiveWorkspace />
  );
}
