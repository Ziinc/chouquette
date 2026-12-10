// The event objects handlers receive, from the host's events.
import type { HostEvent } from "./wire";

/** A read-only FormData, from the values a form submits. */
export class FormValues {
  constructor(private readonly values: Record<string, unknown>) {}
  get(name: string) {
    return name in this.values ? String(this.values[name]) : null;
  }
  getAll(name: string) {
    return name in this.values ? [String(this.values[name])] : [];
  }
  has(name: string) {
    return name in this.values;
  }
  *entries(): IterableIterator<[string, string]> {
    for (const [k, v] of Object.entries(this.values)) yield [k, String(v)];
  }
  keys() {
    return Object.keys(this.values)[Symbol.iterator]();
  }
  [Symbol.iterator]() {
    return this.entries();
  }
}

/** The element an event is on, as far as handlers read it (next/link does). */
export type EventTarget = {
  name?: string;
  value?: string;
  checked?: boolean;
  nodeName: string;
  tagName: string;
  getAttribute(name: string): string | null;
  hasAttribute(name: string): boolean;
};

export type HostSyntheticEvent = {
  type: string;
  values: Record<string, unknown>;
  target: EventTarget;
  currentTarget: EventTarget;
  defaultPrevented: boolean;
  preventDefault(): void;
  stopPropagation(): void;
  formData?: FormValues;
  key?: string;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
  button?: number;
  path?: string;
  dx?: number;
  dy?: number;
};

type Raw = HostEvent & { dx?: number; dy?: number };

const attribute = (props: Record<string, unknown>, name: string) => {
  const v = props[name];
  return typeof v === "string" || typeof v === "number" ? String(v) : v === true ? "" : null;
};

/** The event a handler of `type` gets for the host's `event` on `element`. */
export function syntheticEvent(type: string, event: Raw, element: { type: string; props: Record<string, unknown> } = { type: "div", props: {} }): HostSyntheticEvent {
  const values = event.values ?? {};
  const target: EventTarget = {
    nodeName: element.type.toUpperCase(),
    tagName: element.type.toUpperCase(),
    getAttribute: name => attribute(element.props, name),
    hasAttribute: name => attribute(element.props, name) !== null,
  };
  const e: HostSyntheticEvent = {
    type, values, target, currentTarget: target, defaultPrevented: false,
    preventDefault() {
      e.defaultPrevented = true;
    },
    stopPropagation() {},
  };
  if (type === "click") {
    // The primary button, no modifiers: what routers check before handling a link.
    Object.assign(e, { button: 0, ctrlKey: false, shiftKey: false, altKey: false, metaKey: false });
  } else if (type === "change" && event.type === "click") {
    target.checked = Boolean(values.checked);
  } else if (type === "change") {
    const name = String(values._target ?? "value");
    target.name = name;
    target.value = values[name] === undefined ? "" : String(values[name]);
  } else if (type === "submit") {
    e.formData = new FormValues(values);
  } else if (type === "keydown") {
    Object.assign(e, { key: values.key, ctrlKey: values.ctrl, shiftKey: values.shift, altKey: values.alt, metaKey: values.meta });
  } else if (type === "pick") {
    e.path = String(values.path);
  } else if (type === "drag") {
    Object.assign(e, { dx: event.dx, dy: event.dy });
  }
  return e;
}
