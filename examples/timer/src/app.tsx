import { render } from "chouquette";
import { Timer } from "./timer";

const theme = {
  background: "#0f172a",
  foreground: "#f8fafc",
  muted: "#1e293b",
  "muted-foreground": "#94a3b8",
  border: "#334155",
  primary: "#22c55e",
  "primary-foreground": "#052e16",
};

render(<Timer />, { theme });
