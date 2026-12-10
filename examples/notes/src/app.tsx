import { render } from "chouquette";
import { Notes } from "./notes";

const theme = {
  background: "#fafaf9",
  foreground: "#1c1917",
  muted: "#e7e5e4",
  "muted-foreground": "#78716c",
  border: "#e7e5e4",
  primary: "#ea580c",
  "primary-foreground": "#ffffff",
};

render(<Notes />, { theme });
