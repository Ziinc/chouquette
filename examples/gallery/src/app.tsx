import { render } from "chouquette";
import { Gallery } from "./gallery";

const theme = {
  primary: { light: "#2563eb", dark: "#3b82f6" },
  muted: { light: "#e5e5e5", dark: "#262626" },
  border: { light: "#e5e5e5", dark: "#404040" },
};

render(<Gallery />, { theme });
