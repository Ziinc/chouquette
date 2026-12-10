import "./jsx";
import { installStorage } from "./storage";

// localStorage, where the host keeps one (both runtimes, and a Next.js page).
installStorage(globalThis);

export { createRoot, render, type Root, type RootOptions, type Theme, type Transport } from "./root";
export { useAppState, useAppearance, useKeymap, useWindowEvent } from "./hooks";
export { List, type ListProps } from "./list";
export {
  app, appState, call, cli, clipboard, dialog, haptics, location, menu, notification, Platform, shortcut, tray, updates, windows,
  type AppInfo, type AppPaths, type AppState, type Appearance, type DialogKind, type FileFilter, type Menu, type MenuItem, type OS,
  type Permission, type Position, type Update, type WindowEvent, type WindowEventName,
} from "./platform";
export type { FormValues, HostSyntheticEvent } from "./events";
export type { Frame, HostEvent, Node, Op } from "./wire";
export { createStorage, type Backing } from "./storage";
