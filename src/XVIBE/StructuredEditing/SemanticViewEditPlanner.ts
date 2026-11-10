import { _xu } from "@xpell/node-core";
import type { XVibeJsonObject } from "../VibeOutputParser.js";
import { resolveViewTarget } from "./ViewTargetResolution.js";

export type SemanticViewEditPlanInput = {
  _app_id: string;
  _env: string;
  _view_id: string;
  _view: XVibeJsonObject;
  _target: XVibeJsonObject;
  _changes: unknown[];
  _runtime_skills?: unknown;
};

export type SemanticViewEditPlanResult =
  | {
    _ok: true;
    _artifact_type: "mutation-plan";
    _plan: XVibeJsonObject;
    _resolved_target: XVibeJsonObject;
    _semantic_child?: XVibeJsonObject;
  }
  | {
    _ok: false;
    _reason: string;
    _error: XVibeJsonObject;
    _details?: XVibeJsonObject;
  };

type SemanticFieldMetadata = {
  _key: string;
  _semantic_key: string;
  _options?: unknown[];
};

type SemanticChildMetadata = {
  _key: string;
  _label?: string;
  _property_path?: string;
  _style_object_path?: string;
  _semantic_path: string;
  _match_keys: string[];
  _label_match_keys: string[];
  _capabilities?: string[];
};

const SEMANTIC_FIELD_CANDIDATES: Record<string, string[]> = {
  density: ["_density", "density"],
  variant: ["_variant", "variant"],
  width: ["_width", "width"],
  size: ["_size", "size"],
  elevation: ["_elevation", "elevation"],
  title: ["_title", "title"],
  subtitle: ["_subtitle", "subtitle"],
  text: ["_text", "text"],
  visible: ["_visible", "visible"],
};

const BLOCKED_PROPERTY_KEYS = new Set(["_id", "_type", "_children"]);

function read_string(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function semantic_key(value: unknown): string {
  return read_string(value)
    .toLowerCase()
    .replace(/^_+/u, "")
    .replace(/[^a-z0-9]+/gu, "_")
    .replace(/^_+|_+$/gu, "");
}

function unique_semantic_keys(values: unknown[]): string[] {
  return Array.from(new Set(values.map(semantic_key).filter(Boolean)));
}

function semantic_path_segment(value: unknown): string {
  return read_string(value)
    .toLowerCase()
    .replace(/^_+/u, "")
    .replace(/[^a-z0-9-]+/gu, "-")
    .replace(/^-+|-+$/gu, "");
}

function compose_semantic_data_path(parent_path: string, child_path: string): string {
  const parent = read_string(parent_path);
  const child = read_string(child_path);
  if (!child) return "";
  if (!parent) return child;
  if (child.startsWith("/") || child.startsWith("$") || child.startsWith("#")) return child;
  if (child === parent || child.startsWith(`${parent}.`)) return child;
  if (child.startsWith(".")) return `${parent}${child}`;
  return `${parent}.${child}`;
}

function candidate_property_keys(value: string): string[] {
  const key = semantic_key(value);
  if (!key) return [];
  return Array.from(new Set([
    ...(SEMANTIC_FIELD_CANDIDATES[key] ?? []),
    `_${key}`,
    key,
  ]));
}

function json_clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function primitive_or_null(value: unknown): boolean {
  return (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  );
}

function collect_design_skill_candidates(value: unknown, out: XVibeJsonObject[] = []): XVibeJsonObject[] {
  if (!_xu.is_plain_object(value)) return out;

  if (_xu.is_plain_object(value._skill)) {
    collect_design_skill_candidates(value._skill, out);
  }
  if (_xu.is_plain_object(value._design)) {
    out.push(value);
  }
  if (Array.isArray(value._skills)) {
    for (const item of value._skills) collect_design_skill_candidates(item, out);
  }
  if (Array.isArray(value._objects)) {
    for (const item of value._objects) collect_design_skill_candidates(item, out);
  }
  if (Array.isArray(value._modules)) {
    for (const item of value._modules) collect_design_skill_candidates(item, out);
  }
  if (_xu.is_plain_object(value._skills)) {
    collect_design_skill_candidates(value._skills, out);
  }

  return out;
}

function normalized_type(value: unknown): string {
  return read_string(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "");
}

function skill_matches_node_type(skill: XVibeJsonObject, node: XVibeJsonObject): boolean {
  const node_type = normalized_type(node._type);
  if (!node_type) return true;

  return [
    skill._id,
    skill._xtype,
    skill._xui_type,
    skill._object_type,
    skill._type,
    skill._name,
  ].some((value) => normalized_type(value) === node_type);
}

function matching_design_skills(input: {
  _node: XVibeJsonObject;
  _runtime_skills?: unknown;
}): XVibeJsonObject[] {
  const candidates = collect_design_skill_candidates(input._node);
  collect_design_skill_candidates(input._runtime_skills, candidates);
  return candidates.filter((skill) => skill_matches_node_type(skill, input._node));
}

function option_values(value: unknown): unknown[] | undefined {
  if (!Array.isArray(value)) return undefined;

  const options: unknown[] = [];
  for (const option of value) {
    if (primitive_or_null(option)) {
      options.push(option);
      continue;
    }
    if (!_xu.is_plain_object(option)) continue;
    if (Object.prototype.hasOwnProperty.call(option, "_value")) {
      options.push(option._value);
    } else if (Object.prototype.hasOwnProperty.call(option, "value")) {
      options.push(option.value);
    } else if (Object.prototype.hasOwnProperty.call(option, "_id")) {
      options.push(option._id);
    }
  }
  return options.length > 0 ? options : undefined;
}

function design_field_metadata(skill: XVibeJsonObject): SemanticFieldMetadata[] {
  const fields =
    _xu.is_plain_object(skill._design) &&
    _xu.is_plain_object(skill._design._inspector) &&
    Array.isArray(skill._design._inspector._fields)
      ? skill._design._inspector._fields
      : [];
  const metadata: SemanticFieldMetadata[] = [];

  for (const field of fields) {
    if (!_xu.is_plain_object(field)) continue;
    const key = read_string(field._key);
    if (!key || BLOCKED_PROPERTY_KEYS.has(key)) continue;
    const field_semantic_key =
      semantic_key(field._semantic_property) ||
      semantic_key(field._semantic_key) ||
      semantic_key(field._id) ||
      semantic_key(field._label) ||
      semantic_key(field._title) ||
      semantic_key(key);
    metadata.push({
      _key: key,
      _semantic_key: field_semantic_key,
      _options:
        option_values(field._options) ??
        (_xu.is_plain_object(field._control) ? option_values(field._control._options) : undefined),
    });
  }

  return metadata;
}

function semantic_field_map(input: {
  _node: XVibeJsonObject;
  _runtime_skills?: unknown;
}): Map<string, SemanticFieldMetadata> {
  const map = new Map<string, SemanticFieldMetadata>();

  for (const [key, value] of Object.entries(input._node)) {
    if (BLOCKED_PROPERTY_KEYS.has(key) || !primitive_or_null(value)) continue;
    map.set(key, {
      _key: key,
      _semantic_key: semantic_key(key),
    });
  }

  for (const skill of matching_design_skills(input)) {
    for (const field of design_field_metadata(skill)) {
      map.set(field._key, field);
    }
  }

  return map;
}

function semantic_child_source_nodes(value: unknown): XVibeJsonObject[] {
  if (Array.isArray(value)) {
    return value
      .map((item) => _xu.is_plain_object(item) ? item as XVibeJsonObject : null)
      .filter((item): item is XVibeJsonObject => Boolean(item));
  }
  if (_xu.is_plain_object(value)) {
    return Object.entries(value).map(([key, child]) =>
      _xu.is_plain_object(child)
        ? { _key: key, ...child as XVibeJsonObject }
        : { _key: key, _path: child }
    );
  }
  return [];
}

function semantic_child_nested_nodes(child: XVibeJsonObject): XVibeJsonObject[] {
  return [
    ...semantic_child_source_nodes(child._children),
    ...semantic_child_source_nodes(child._semantic_children),
    ...semantic_child_source_nodes(child._slots),
  ];
}

function semantic_child_candidate_details(child: SemanticChildMetadata): XVibeJsonObject {
  return {
    _key: child._key,
    _semantic_path: child._semantic_path,
    ...(child._label ? { _label: child._label } : {}),
    ...(child._property_path ? { _property_path: child._property_path } : {}),
    ...(child._style_object_path ? { _style_object_path: child._style_object_path } : {}),
  };
}

function semantic_child_metadata(skill: XVibeJsonObject): SemanticChildMetadata[] {
  if (!_xu.is_plain_object(skill._design)) return [];
  const metadata: SemanticChildMetadata[] = [];
  const visit = (child: XVibeJsonObject, parent_path: string, parent_data_path: string, depth: number) => {
    if (depth > 8) return;
    const match_keys = unique_semantic_keys([
      child._semantic_id,
      child._semantic_key,
      child._key,
      child._id,
      child._name,
      child._role,
    ]);
    const label_match_keys = unique_semantic_keys([
      child._label,
      child._title,
    ]);
    const key = match_keys[0] || label_match_keys[0] || "";
    if (!key) return;
    const path_segment =
      semantic_path_segment(child._semantic_id) ||
      semantic_path_segment(child._semantic_key) ||
      semantic_path_segment(child._key) ||
      semantic_path_segment(child._id) ||
      semantic_path_segment(child._name) ||
      semantic_path_segment(child._role) ||
      semantic_path_segment(child._label) ||
      semantic_path_segment(child._title) ||
      key;
    const semantic_path = parent_path ? `${parent_path}.${path_segment}` : path_segment;
    const child_data_path = compose_semantic_data_path(
      parent_data_path,
      read_string(child._path) ||
        read_string(child._target_path) ||
        read_string(child._property_path),
    );
    const property_path =
      compose_semantic_data_path(
        parent_data_path,
        read_string(child._property_path) ||
          read_string(child._path) ||
          read_string(child._target_path),
      );
    const style_object_path =
      read_string(child._style_object_path) ||
      read_string(child._canonical_style_path) ||
      compose_semantic_data_path(parent_data_path, read_string(child._style_path));
    metadata.push({
      _key: key,
      ...(read_string(child._label) ? { _label: read_string(child._label) } : {}),
      ...(property_path ? { _property_path: property_path } : {}),
      ...(style_object_path ? { _style_object_path: style_object_path } : {}),
      _semantic_path: semantic_path,
      _match_keys: match_keys,
      _label_match_keys: label_match_keys,
      ...(Array.isArray(child._capabilities) ? { _capabilities: child._capabilities.map(read_string).filter(Boolean) } : {}),
    });
    for (const nested of semantic_child_nested_nodes(child)) {
      visit(nested, semantic_path, child_data_path, depth + 1);
    }
  };

  for (const child of semantic_child_source_nodes(skill._design._semantic_children)) {
    visit(child, "", "", 0);
  }

  return metadata;
}

function resolve_semantic_child(input: {
  _node: XVibeJsonObject;
  _runtime_skills?: unknown;
  _semantic_child: string;
}): (
  | { _ok: true; _child: SemanticChildMetadata }
  | { _ok: false; _reason: "semantic_child_not_found" | "semantic_child_ambiguous"; _details: XVibeJsonObject }
) {
  const requested = semantic_key(input._semantic_child);
  if (!requested) {
    return {
      _ok: false,
      _reason: "semantic_child_not_found",
      _details: { _semantic_child: input._semantic_child },
    };
  }
  const canonical_matches: SemanticChildMetadata[] = [];
  const label_matches: SemanticChildMetadata[] = [];
  const seen = new Set<string>();

  for (const skill of matching_design_skills(input)) {
    for (const child of semantic_child_metadata(skill)) {
      const dedupe_key = [
        child._semantic_path,
        child._key,
        child._property_path ?? "",
        child._style_object_path ?? "",
      ].join("\u0000");
      if (seen.has(dedupe_key)) continue;
      seen.add(dedupe_key);
      if (child._match_keys.includes(requested)) {
        canonical_matches.push(child);
      } else if (child._label_match_keys.includes(requested)) {
        label_matches.push(child);
      }
    }
  }

  const matches = canonical_matches.length > 0 ? canonical_matches : label_matches;
  if (matches.length === 1) {
    return { _ok: true, _child: matches[0] };
  }
  if (matches.length > 1) {
    return {
      _ok: false,
      _reason: "semantic_child_ambiguous",
      _details: {
        _semantic_child: input._semantic_child,
        _needs_disambiguation: true,
        _candidates: matches.slice(0, 12).map(semantic_child_candidate_details),
      },
    };
  }
  return {
    _ok: false,
    _reason: "semantic_child_not_found",
    _details: { _semantic_child: input._semantic_child },
  };
}

function resolve_property_field(input: {
  _node: XVibeJsonObject;
  _runtime_skills?: unknown;
  _semantic_property: string;
}): SemanticFieldMetadata | undefined {
  const fields = semantic_field_map(input);
  for (const key of candidate_property_keys(input._semantic_property)) {
    const field = fields.get(key);
    if (field) return field;
  }
  const requested = semantic_key(input._semantic_property);
  for (const field of fields.values()) {
    if (field._semantic_key === requested) return field;
  }
  return undefined;
}

function option_allowed(options: unknown[] | undefined, value: unknown): boolean {
  if (!options) return true;
  return options.some((option) => Object.is(option, value));
}

function semantic_error(reason: string, message: string, details?: XVibeJsonObject): SemanticViewEditPlanResult {
  return {
    _ok: false,
    _reason: reason,
    _error: {
      _code: `E_XVIBE_SEMANTIC_VIEW_EDIT_${reason.toUpperCase()}`,
      _message: message,
      ...(details ? { _details: details } : {}),
    },
    ...(details ? { _details: details } : {}),
  };
}

function read_target_descriptor(target: XVibeJsonObject): {
  _target_id?: string;
  _target_text?: string;
  _target_type?: string;
  _semantic_child?: string;
} {
  const target_id =
    read_string(target._id) ||
    read_string(target._target_id);
  const target_text =
    read_string(target._text) ||
    read_string(target._label) ||
    read_string(target._title) ||
    read_string(target._subtitle) ||
    read_string(target.text) ||
    read_string(target.label) ||
    read_string(target.title) ||
    read_string(target.subtitle);
  return {
    ...(target_id ? { _target_id: target_id } : {}),
    ...(target_text ? { _target_text: target_text } : {}),
    ...(read_string(target._type) ? { _target_type: read_string(target._type) } : {}),
    ...(read_string(target._semantic_child) ? { _semantic_child: read_string(target._semantic_child) } : {}),
  };
}

function change_semantic_property(change: XVibeJsonObject): string {
  return (
    read_string(change._semantic_property) ||
    read_string(change._property) ||
    read_string(change._style_property)
  );
}

function is_style_change(change: XVibeJsonObject, semantic_property: string, child?: SemanticChildMetadata): boolean {
  if (read_string(change._style_property)) return true;
  if (read_string(change._change_type) === "style" || read_string(change._kind) === "style") return true;
  return Boolean(child && semantic_property.includes("-"));
}

function step_id(input: { _index: number; _property: string; _target_id: string }): string {
  const property =
    semantic_key(input._property).replace(/_/gu, "-") || `change-${input._index + 1}`;
  const target =
    semantic_key(input._target_id).replace(/_/gu, "-") || "target";
  return `semantic-${target}-${property}`;
}

function mutation_plan(input: {
  _app_id: string;
  _env: string;
  _view_id: string;
  _steps: XVibeJsonObject[];
}): XVibeJsonObject {
  return {
    _type: "mutation-plan",
    _title: "Semantic View Edit",
    _goal: "Apply deterministic semantic view edits.",
    _summary: `Apply ${input._steps.length} deterministic semantic view edit${input._steps.length === 1 ? "" : "s"}.`,
    _app_id: input._app_id,
    _env: input._env,
    _view_id: input._view_id,
    _steps: input._steps,
    _estimated_mutations: input._steps.length,
    _executable_steps: input._steps.length,
    _unsupported_steps: 0,
    _can_apply: input._steps.length > 0,
    _status: "planned",
    _buttons: [
      { _id: "apply-plan", _title: "Apply Plan", _status: "placeholder" },
      { _id: "edit-plan", _title: "Edit Plan", _status: "placeholder" },
      { _id: "cancel-plan", _title: "Cancel", _status: "placeholder" },
    ],
  };
}

export function planSemanticViewEdit(input: SemanticViewEditPlanInput): SemanticViewEditPlanResult {
  if (!_xu.is_plain_object(input._view)) {
    return semantic_error("view_not_found", "Persisted view is required.");
  }
  if (!_xu.is_plain_object(input._target)) {
    return semantic_error("target_not_found", "Semantic target is required.");
  }
  if (!Array.isArray(input._changes) || input._changes.length === 0) {
    return semantic_error("semantic_property_unsupported", "At least one semantic change is required.");
  }

  const target_descriptor = read_target_descriptor(input._target);
  const root_id = read_string(input._view._id);
  const root_type = read_string(input._view._type);
  const target_id =
    target_descriptor._target_id ||
    (!target_descriptor._target_text &&
      target_descriptor._target_type &&
      root_id &&
      normalized_type(root_type) === normalized_type(target_descriptor._target_type)
      ? root_id
      : undefined);
  const resolved = resolveViewTarget(input._view, {
    ...(target_id ? { _target_id: target_id } : {}),
    ...(target_descriptor._target_text ? { _target_text: target_descriptor._target_text } : {}),
    ...(target_descriptor._target_type ? { _target_type: target_descriptor._target_type } : {}),
    _include_id: true,
    _target_id_text_fallback: true,
    _allow_root: true,
    _view_id: input._view_id,
  });

  if (!resolved._ok) {
    const reason =
      resolved._reason === "ambiguous_text_target" ||
      resolved._reason === "ambiguous_normalized_text_target"
        ? "target_ambiguous"
        : "target_not_found";
    const details =
      _xu.is_plain_object(resolved._details)
        ? resolved._details as XVibeJsonObject
        : { _resolver_reason: resolved._reason };
    return semantic_error(reason, reason === "target_ambiguous" ? "Semantic target is ambiguous." : "Semantic target was not found.", {
      ...details,
      _resolver_reason: resolved._reason,
      ...(reason === "target_ambiguous" ? { _needs_disambiguation: true } : {}),
    });
  }

  const target_node = resolved.object;
  const resolved_target_id = resolved._resolved_target_id ?? read_string(target_node._id);
  if (!resolved_target_id) {
    return semantic_error("target_not_found", "Semantic target has no persisted identity.");
  }
  const target_type = read_string(target_node._type);
  const semantic_child_resolution =
    target_descriptor._semantic_child
      ? resolve_semantic_child({
        _node: target_node,
        _runtime_skills: input._runtime_skills,
        _semantic_child: target_descriptor._semantic_child,
      })
      : undefined;
  if (target_descriptor._semantic_child && semantic_child_resolution?._ok === false) {
    const reason = semantic_child_resolution._reason;
    return semantic_error(
      reason,
      reason === "semantic_child_ambiguous"
        ? "Semantic child is ambiguous."
        : "Semantic child was not found in design metadata.",
      {
      _target_id: resolved_target_id,
      _target_type: target_type,
      _semantic_child: target_descriptor._semantic_child,
        ...semantic_child_resolution._details,
      },
    );
  }
  const semantic_child =
    semantic_child_resolution?._ok === true
      ? semantic_child_resolution._child
      : undefined;

  const steps: XVibeJsonObject[] = [];
  for (const [index, raw_change] of input._changes.entries()) {
    if (!_xu.is_plain_object(raw_change)) {
      return semantic_error("semantic_property_unsupported", "Semantic change must be an object.", {
        _change_index: index,
      });
    }
    const change = raw_change as XVibeJsonObject;
    const property = change_semantic_property(change);
    if (!property) {
      return semantic_error("semantic_property_unsupported", "Semantic property is required.", {
        _change_index: index,
      });
    }
    const value =
      Object.prototype.hasOwnProperty.call(change, "_value")
        ? change._value
        : change._style_value;

    if (is_style_change(change, property, semantic_child)) {
      const style_object_path =
        read_string(change._style_object_path) ||
        semantic_child?._style_object_path;
      if (!style_object_path) {
        return semantic_error("style_path_unavailable", "Semantic style edit requires a canonical style path.", {
          _target_id: resolved_target_id,
          _semantic_child: target_descriptor._semantic_child,
          _style_property: property,
        });
      }
      if (typeof value !== "string" && typeof value !== "number") {
        return semantic_error("semantic_property_unsupported", "Semantic style value must be a string or number.", {
          _style_property: property,
        });
      }
      const style_value = String(value);
      const params: XVibeJsonObject = {
        _app_id: input._app_id,
        _env: input._env,
        _view_id: input._view_id,
        _edit_action: "set-style",
        _target_id: resolved_target_id,
        ...(target_type ? { _target_type: target_type } : {}),
        _style_object_path: style_object_path,
        _style_property: property,
        _style_value: style_value,
      };
      steps.push({
        _id: step_id({ _index: index, _property: property, _target_id: resolved_target_id }),
        _title: `Set ${property}`,
        _status: "planned",
        _resolution_state: "deterministic",
        _semantic_property: property,
        ...(target_descriptor._semantic_child ? { _semantic_child: target_descriptor._semantic_child } : {}),
        ...(semantic_child?._semantic_path ? { _semantic_path: semantic_child._semantic_path } : {}),
        _primitive: {
          _module: "xvibe",
          _op: "apply-view-edit",
          _params: params,
        },
      });
      continue;
    }

    const field =
      resolve_property_field({
        _node: target_node,
        _runtime_skills: input._runtime_skills,
        _semantic_property: property,
      });
    const property_path =
      semantic_child?._property_path;
    if (!field && !property_path) {
      return semantic_error("semantic_property_unsupported", "Semantic property is not supported by the target metadata.", {
        _target_id: resolved_target_id,
        _target_type: target_type,
        _semantic_property: property,
      });
    }
    if (field && !option_allowed(field._options, value)) {
      return semantic_error("invalid_option", "Semantic property value is not allowed by design metadata.", {
        _target_id: resolved_target_id,
        _target_type: target_type,
        _semantic_property: property,
        _property_name: field._key,
        _value: value,
        _options: field._options,
      });
    }

    const params: XVibeJsonObject = {
      _app_id: input._app_id,
      _env: input._env,
      _view_id: input._view_id,
      _edit_action: "set-property",
      _target_id: resolved_target_id,
      ...(target_type ? { _target_type: target_type } : {}),
      ...(property_path ? { _property_path: property_path } : { _property_name: field?._key as string }),
      _property_value: json_clone(value),
    };
    steps.push({
      _id: step_id({ _index: index, _property: property, _target_id: resolved_target_id }),
      _title: `Set ${property}`,
      _status: "planned",
      _resolution_state: "deterministic",
      _semantic_property: property,
      ...(field ? { _property_name: field._key } : {}),
      ...(property_path ? { _property_path: property_path } : {}),
      ...(target_descriptor._semantic_child ? { _semantic_child: target_descriptor._semantic_child } : {}),
      ...(semantic_child?._semantic_path ? { _semantic_path: semantic_child._semantic_path } : {}),
      _primitive: {
        _module: "xvibe",
        _op: "apply-view-edit",
        _params: params,
      },
    });
  }

  const plan = mutation_plan({
    _app_id: input._app_id,
    _env: input._env,
    _view_id: input._view_id,
    _steps: steps,
  });
  return {
    _ok: true,
    _artifact_type: "mutation-plan",
    _plan: plan,
    _resolved_target: {
      _id: resolved_target_id,
      ...(target_type ? { _type: target_type } : {}),
      _path: resolved._resolved_target_path,
      _resolved_by: resolved.resolution_strategy,
    },
    ...(semantic_child ? { _semantic_child: semantic_child } : {}),
  };
}
