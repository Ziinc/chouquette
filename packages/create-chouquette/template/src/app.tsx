import { render } from "chouquette";
import { Counter } from "./counter";

// Colour tokens, used in classes as bg-primary, text-primary-foreground…
const theme = {
  background: { light: "#ffffff", dark: "#0a0a0a" },
  foreground: { light: "#0a0a0a", dark: "#fafafa" },
  primary: { light: "#2563eb", dark: "#3b82f6" },
  "primary-foreground": "#ffffff",
};

render(<Counter />, { theme });
