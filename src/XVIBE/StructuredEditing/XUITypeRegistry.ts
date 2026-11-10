import { _xu } from "@xpell/node-core";
import type { XVibeJsonObject } from "../VibeOutputParser.js";

export const XVIBE_UNSUPPORTED_XUI_TYPE = "E_XVIBE_UNSUPPORTED_XUI_TYPE";

export type XVibeXuiTypeIssue = {
  _code: typeof XVIBE_UNSUPPORTED_XUI_TYPE;
  _object_id?: string;
  _type: string;
  _raw_type?: string;
  _path: string[];
};

export type XVibeXuiTypeRegistry = {
  _types: Set<string>;
  _sources: string[];
};

const CORE_XUI_TYPES = [
  "view",
  "div",
  "header",
  "aside",
  "main",
  "section",
  "article",
  "nav",
  "footer",
  "span",
  "p",
  "a",
  "ul",
  "ol",
  "li",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "style-sheet",
  "label",
  "link",
  "button",
  "table",
  "text",
  "password",
  "input",
  "textarea",
  "select",
  "video",
  "image",
  "form",
  "webcam",
  "xhtml",
  "svg",
  "circle",
  "rect",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "path",
  "xvm-view",
];

function read_string(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : undefined;
}

function normalize_type(value: unknown): string | undefined {
  const raw =
    read_string(value);
  if (!raw) return undefined;
  return raw.toLowerCase();
}

function read_string_array(value: unknown): string[] {
  return Array.isArray(value)
    ? value
      .map((item) => read_string(item))
      .filter((item): item is string => Boolean(item))
    : [];
}

function add_type(target: Set<string>, value: unknown): void {
  const type =
    normalize_type(value);
  if (type) target.add(type);
}

function collect_skill_xui_types(target: Set<string>, skill: unknown): void {
  if (!_xu.is_plain_object(skill)) return;

  add_type(target, skill._id);
  add_type(target, skill._xtype);
  add_type(target, skill._xui_type);
  add_type(target, skill._object_type);

  for (const value of read_string_array(skill._xui_objects)) {
    add_type(target, value);
  }

  if (_xu.is_plain_object(skill._exports)) {
    for (const value of read_string_array(skill._exports._xui_objects)) {
      add_type(target, value);
    }
  }
}

function unwrap_runtime_skills(value: unknown): unknown {
  return _xu.is_plain_object(value) && _xu.is_plain_object(value._skills)
    ? value._skills
    : value;
}

function collect_runtime_skill_payload_types(target: Set<string>, value: unknown): boolean {
  const payload =
    unwrap_runtime_skills(value);
  if (!_xu.is_plain_object(payload)) return false;

  let found = false;
  if (Array.isArray(payload._skills)) {
    for (const skill of payload._skills) {
      collect_skill_xui_types(target, skill);
      found = true;
    }
  }

  if (Array.isArray(payload._objects)) {
    for (const skill of payload._objects) {
      collect_skill_xui_types(target, skill);
      found = true;
    }
  }

  if (Array.isArray(payload._modules)) {
    for (const module_item of payload._modules) {
      if (!_xu.is_plain_object(module_item)) continue;
      if (Array.isArray(module_item._skills)) {
        for (const skill of module_item._skills) {
          collect_skill_xui_types(target, skill);
          found = true;
        }
      }
      if (Array.isArray(module_item._objects)) {
        for (const skill of module_item._objects) {
          collect_skill_xui_types(target, skill);
          found = true;
        }
      }
    }
  }

  return found;
}

export function collectXuiTypeRegistry(input?: {
  _runtime_context?: unknown;
  _runtime_skills?: unknown;
  _extra_types?: unknown;
}): XVibeXuiTypeRegistry {
  const types =
    new Set<string>(CORE_XUI_TYPES);
  const sources = ["xui-core-pack"];
  const context =
    _xu.is_plain_object(input?._runtime_context)
      ? input?._runtime_context as XVibeJsonObject
      : {};

  if (collect_runtime_skill_payload_types(types, input?._runtime_skills)) {
    sources.push("runtime-skills");
  }
  if (collect_runtime_skill_payload_types(types, context._runtime_skills)) {
    sources.push("runtime-context-skills");
  }

  for (const key of [
    "_allowed_xui_objects",
    "_selected_xui_objects",
    "_xui_objects",
  ]) {
    for (const value of read_string_array(context[key])) {
      add_type(types, value);
      sources.push(`runtime-context.${key}`);
    }
  }

  for (const value of read_string_array(input?._extra_types)) {
    add_type(types, value);
    sources.push("extra-types");
  }

  return {
    _types: types,
    _sources: Array.from(new Set(sources)),
  };
}

export function normalizeSemanticXuiType(value: unknown): string | undefined {
  const type =
    normalize_type(value);
  if (!type) return undefined;
  const compact =
    type.replace(/[^a-z0-9]+/gu, "");

  if (
    compact === "label" ||
    compact === "xlabel" ||
    compact === "textlabel" ||
    compact === "text" ||
    compact === "title" ||
    compact === "heading"
  ) {
    return "label";
  }
  if (compact === "button" || compact === "xbutton") return "button";
  if (
    compact === "input" ||
    compact === "xinput" ||
    compact === "search" ||
    compact === "searchbar" ||
    compact === "searchinput"
  ) {
    return "input";
  }
  if (compact === "textarea" || compact === "textinput") return "textarea";
  if (compact === "select" || compact === "dropdown") return "select";
  if (compact === "section" || compact === "xsection") return "section";
  if (compact === "badge") return "label";
  if (
    compact === "toolbar" ||
    compact === "stack" ||
    compact === "igroup" ||
    compact === "scroll" ||
    compact === "grid" ||
    compact === "card" ||
    compact === "kpicard" ||
    compact === "empty" ||
    compact === "toast" ||
    compact === "field" ||
    compact === "modal" ||
    compact === "drawer"
  ) {
    return "div";
  }
  if (compact === "sidebar") return "aside";
  if (compact === "navlist") return "nav";
  if (compact === "xselect") return "select";

  return type;
}

export function validateXuiObjectTreeTypes(input: {
  _value: unknown;
  _registry: XVibeXuiTypeRegistry;
  _path?: string[];
}): XVibeXuiTypeIssue[] {
  const issues: XVibeXuiTypeIssue[] = [];
  const visit = (value: unknown, path: string[]): void => {
    if (!_xu.is_plain_object(value)) return;
    const type =
      normalize_type(value._type);
    if (type && !input._registry._types.has(type)) {
      issues.push({
        _code: XVIBE_UNSUPPORTED_XUI_TYPE,
        ...(read_string(value._id) ? { _object_id: read_string(value._id) } : {}),
        _type: type,
        _path: path,
      });
    }
    const children =
      Array.isArray(value._children) ? value._children : [];
    children.forEach((child, index) => {
      const child_id =
        _xu.is_plain_object(child) ? read_string(child._id) : undefined;
      visit(child, [...path, child_id ?? String(index)]);
    });
  };

  visit(input._value, input._path ?? []);
  return issues;
}

export function repairKnownUnsupportedXuiCompositions(
  value: unknown,
  registry?: XVibeXuiTypeRegistry,
): number {
  if (!_xu.is_plain_object(value)) return 0;
  let repaired = 0;
  const raw_type =
    normalize_type(value._type);
  const raw_type_supported =
    Boolean(raw_type && registry?._types.has(raw_type));

  if (raw_type_supported) {
    const children =
      Array.isArray(value._children) ? value._children : [];
    for (const child of children) {
      repaired += repairKnownUnsupportedXuiCompositions(child, registry);
    }
    return repaired;
  }

  const set_type = (next_type: string): void => {
    if (value._type !== next_type) {
      value._type = next_type;
      repaired += 1;
    }
  };

  if (raw_type === "status-summary") {
    const title =
      read_string(value._title) ?? "Status";
    const active =
      read_string(value._active_state);
    const completed =
      read_string(value._completed_state);
    const states =
      Array.isArray(value._states)
        ? value._states
          .filter((state) => _xu.is_plain_object(state))
          .map((state) => read_string(state._label) ?? read_string(state._id))
          .filter((state): state is string => Boolean(state))
        : [];
    value._type = "section";
    value.class = read_string(value.class) ?? "xvibe-status-summary";
    value._children = [
      {
        _id: `${read_string(value._id) ?? "status-summary"}-title`,
        _type: "label",
        _text: title,
        class: "xvibe-status-summary-title",
      },
      {
        _id: `${read_string(value._id) ?? "status-summary"}-details`,
        _type: "label",
        _text: [
          active ? `Active: ${active}` : undefined,
          completed ? `Completed: ${completed}` : undefined,
          states.length > 0 ? `States: ${states.join(", ")}` : undefined,
        ].filter(Boolean).join(" | ") || "Status summary",
        class: "xvibe-status-summary-details",
      },
    ];
    repaired += 1;
  } else if (raw_type === "xselect") {
    set_type("select");
  } else if (raw_type === "search") {
    set_type("input");
    value._input_type = read_string(value._input_type) ?? "search";
    value.type = read_string(value.type) ?? "search";
  } else if (raw_type === "xsection") {
    set_type("section");
  } else if (raw_type === "badge") {
    set_type("label");
    if (!read_string(value._text)) {
      value._text = read_string(value._label) ?? read_string(value._title) ?? "";
    }
  } else if (raw_type === "sidebar") {
    set_type("aside");
  } else if (raw_type === "navlist") {
    set_type("nav");
    if ((!Array.isArray(value._children) || value._children.length === 0) && Array.isArray(value._items)) {
      value._children = value._items
        .filter((item: unknown) => _xu.is_plain_object(item))
        .map((item: Record<string, unknown>, index: number) => ({
          _id: read_string(item._id) ?? `${read_string(value._id) ?? "nav"}-item-${index + 1}`,
          _type: "label",
          _text: read_string(item._label) ?? read_string(item._title) ?? read_string(item._text) ?? "Navigation item",
        }));
    }
  } else if (
    raw_type === "toolbar" ||
    raw_type === "stack" ||
    raw_type === "igroup" ||
    raw_type === "scroll" ||
    raw_type === "grid" ||
    raw_type === "card" ||
    raw_type === "kpi-card" ||
    raw_type === "empty" ||
    raw_type === "toast" ||
    raw_type === "field" ||
    raw_type === "modal" ||
    raw_type === "drawer"
  ) {
    set_type("div");
    if (raw_type === "empty" && (!Array.isArray(value._children) || value._children.length === 0)) {
      const base_id = read_string(value._id) ?? "empty-state";
      const title = read_string(value._title) ?? read_string(value._text);
      const description = read_string(value._description);
      value._children = [
        ...(title ? [{ _id: `${base_id}-title`, _type: "label", _text: title }] : []),
        ...(description ? [{ _id: `${base_id}-description`, _type: "label", _text: description }] : []),
      ];
    }
  }

  const children =
    Array.isArray(value._children) ? value._children : [];
  for (const child of children) {
    repaired += repairKnownUnsupportedXuiCompositions(child, registry);
  }
  return repaired;
}
