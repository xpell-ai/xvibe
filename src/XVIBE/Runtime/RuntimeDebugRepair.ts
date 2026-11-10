import { _x, _xlog, _xu } from "@xpell/core";
import { ArtifactResolver } from "../Artifact/ArtifactResolver.js";
import type {
  XVibeIntentAction,
  XVibeIntentEngineRequest,
  XVibeIntentResult,
  XVibeIntentRuntimeContext,
} from "../XVibeTypes.js";

export type XVibeRuntimeRepairChange =
  | {
      _id: string;
      _change_type: "view-set-property";
      _title: string;
      _summary: string;
      _operation: {
        _module: "xvibe";
        _op: "apply-view-edit";
        _params: Record<string, unknown>;
      };
    }
  | {
      _id: string;
      _change_type: "flow-add-refresh-step";
      _title: string;
      _summary: string;
      _flow_id: string;
      _entity: string;
      _data_source: string;
    };

export type XVibeRuntimeRepairArtifact = {
  _type: "runtime-repair";
  _status: "proposed" | "inspected" | "needs-selection" | "unsupported";
  _target: Record<string, unknown>;
  _diagnosis: {
    _code: string;
    _message: string;
  };
  _inspection: Record<string, unknown>;
  _changes: XVibeRuntimeRepairChange[];
  _requires_approval: boolean;
};

type RuntimeActionTarget = {
  _label: string;
  _object_id?: string;
  _object_path: string;
  _target_id: string;
  _property_prefix: string;
  _action: Record<string, unknown>;
  _flow_id?: string;
  _source: "object" | "action-template";
};

type FlowRecordContract = {
  _requires_event_id: boolean;
  _entity?: string;
  _operation?: "delete" | "update" | "add";
  _has_records_refresh: boolean;
  _records_key?: string;
};

const DEBUG_FAILURE_PATTERN =
  /\b(?:not\s+working|does\s+nothing|do\s+nothing|doesn['’]?t\s+work|does\s+not\s+work|broken|failing|fails?|fix(?:\s+the)?|error|no\s+response|nothing\s+happens)\b/iu;
const ORDINARY_EDIT_PATTERN =
  /^(?:change|move|add|create|make|set|rename|hide|show|remove|delete)\b/iu;
const ACTION_WORD_PATTERN =
  /\b(?:button|action|flow|workflow|delete|remove|edit|update|save|submit|add|create|open|close)\b/iu;
const OP_WORDS = new Set([
  "delete",
  "remove",
  "edit",
  "update",
  "save",
  "submit",
  "add",
  "create",
]);
const GENERIC_TARGET_WORDS = new Set([
  "the",
  "a",
  "an",
  "this",
  "that",
  "button",
  "action",
  "flow",
  "workflow",
  "entry",
  "entries",
  "record",
  "records",
  "item",
  "items",
  "is",
  "not",
  "working",
  "work",
  "works",
  "broken",
  "fix",
  "failing",
  "fails",
  "does",
  "do",
  "nothing",
  "happens",
]);

function read_string(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : undefined;
}

function clone_json<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function normalize_text(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[_-]+/gu, " ")
    .replace(/[^a-z0-9\s]+/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

function text_terms(value: unknown): string[] {
  return normalize_text(value)
    .split(/\s+/u)
    .filter((term) => term.length > 0);
}

function meaningful_terms(value: unknown): string[] {
  return text_terms(value).filter((term) => !GENERIC_TARGET_WORDS.has(term));
}

function operation_from_text(value: unknown): string | undefined {
  const terms = text_terms(value);
  if (terms.some((term) => term === "delete" || term === "remove")) return "delete";
  if (terms.some((term) => term === "edit" || term === "update")) return "edit";
  if (terms.some((term) => term === "add" || term === "create" || term === "save" || term === "submit")) return "add";
  return undefined;
}

function project_stage(runtime_context: XVibeIntentRuntimeContext): string {
  const memory = _xu.is_plain_object(runtime_context._project_memory)
    ? runtime_context._project_memory as Record<string, unknown>
    : undefined;
  return read_string(memory?._stage) ?? read_string(runtime_context._stage) ?? "";
}

export function should_route_runtime_debug_repair(
  request: XVibeIntentEngineRequest,
): boolean {
  const stage = project_stage(request._runtime_context);
  if (!["completed", "runtime", "editing"].includes(stage)) return false;

  const message = request._message.trim();
  if (!message) return false;
  if (!DEBUG_FAILURE_PATTERN.test(message)) return false;
  if (ORDINARY_EDIT_PATTERN.test(message) && !/\b(?:not\s+working|broken|fix|failing|fails?|does\s+nothing|nothing\s+happens)\b/iu.test(message)) {
    return false;
  }
  return ACTION_WORD_PATTERN.test(message);
}

function visible_label(object: Record<string, unknown>): string | undefined {
  return read_string(object._text) ??
    read_string(object.text) ??
    read_string(object._label) ??
    read_string(object.label) ??
    read_string(object._title) ??
    read_string(object.title);
}

function path_join(base: string, next: string): string {
  return base ? `${base}.${next}` : next;
}

function indexed_path(base: string, field: string, index: number): string {
  return `${path_join(base, field)}[${index}]`;
}

function command_from_action(action: Record<string, unknown>): Record<string, unknown> | undefined {
  const on = _xu.is_plain_object(action._on) ? action._on as Record<string, unknown> : undefined;
  const click = _xu.is_plain_object(on?.click) ? on?.click as Record<string, unknown> : undefined;
  if (click) return click;
  const flow = _xu.is_plain_object(action._flow) ? action._flow as Record<string, unknown> : undefined;
  if (flow) {
    return {
      _module: "flow-client",
      _op: "trigger",
      _params: {
        _flow_id: flow._id,
        _event_payload: flow._payload,
      },
    };
  }
  return undefined;
}

function flow_id_from_action(action: Record<string, unknown>): string | undefined {
  const command = command_from_action(action);
  const params = _xu.is_plain_object(command?._params)
    ? command?._params as Record<string, unknown>
    : undefined;
  return read_string(params?._flow_id);
}

function is_flow_trigger(action: Record<string, unknown>): boolean {
  const command = command_from_action(action);
  return command?._module === "flow-client" && command?._op === "trigger";
}

function collect_action_targets_from_actions(input: {
  _actions: unknown;
  _owner_id: string;
  _owner_path: string;
  _property_prefix: string;
  _found: RuntimeActionTarget[];
}): void {
  if (!Array.isArray(input._actions)) return;
  input._actions.forEach((action, index) => {
    if (!_xu.is_plain_object(action)) return;
    const action_record = action as Record<string, unknown>;
    const property_prefix = `${input._property_prefix}[${index}]`;
    const label = visible_label(action_record) ?? flow_id_from_action(action_record) ?? read_string(action_record._id) ?? "action";
    input._found.push({
      _label: label,
      _object_id: read_string(action_record._id),
      _object_path: path_join(input._owner_path, property_prefix),
      _target_id: input._owner_id,
      _property_prefix: property_prefix,
      _action: action_record,
      _flow_id: flow_id_from_action(action_record),
      _source: "action-template",
    });
  });
}

function collect_action_targets(
  value: unknown,
  path = "",
  found: RuntimeActionTarget[] = [],
): RuntimeActionTarget[] {
  if (!_xu.is_plain_object(value)) return found;
  const object = value as Record<string, unknown>;
  const object_id = read_string(object._id);
  const object_path = path || (object_id ?? "$view");

  if (object_id && (is_flow_trigger(object) || _xu.is_plain_object(object._flow))) {
    found.push({
      _label: visible_label(object) ?? flow_id_from_action(object) ?? object_id,
      _object_id: object_id,
      _object_path: object_path,
      _target_id: object_id,
      _property_prefix: "",
      _action: object,
      _flow_id: flow_id_from_action(object),
      _source: "object",
    });
  }

  if (object_id) {
    const item = _xu.is_plain_object(object._item) ? object._item as Record<string, unknown> : undefined;
    collect_action_targets_from_actions({
      _actions: item?._actions,
      _owner_id: object_id,
      _owner_path: object_path,
      _property_prefix: "_item._actions",
      _found: found,
    });
    collect_action_targets_from_actions({
      _actions: object._actions,
      _owner_id: object_id,
      _owner_path: object_path,
      _property_prefix: "_actions",
      _found: found,
    });
    if (Array.isArray(object._columns)) {
      object._columns.forEach((column, index) => {
        if (!_xu.is_plain_object(column)) return;
        collect_action_targets_from_actions({
          _actions: (column as Record<string, unknown>)._actions,
          _owner_id: object_id,
          _owner_path: object_path,
          _property_prefix: `_columns[${index}]._actions`,
          _found: found,
        });
      });
    }
  }

  const children = Array.isArray(object._children) ? object._children : [];
  children.forEach((child, index) => {
    collect_action_targets(child, indexed_path(object_path, "_children", index), found);
  });

  return found;
}

function target_matches_message(target: RuntimeActionTarget, message: string): boolean {
  const normalized_message = normalize_text(message);
  const label = normalize_text(target._label);
  if (target._object_id && normalized_message.includes(normalize_text(target._object_id))) return true;
  if (target._flow_id && normalized_message.includes(normalize_text(target._flow_id))) return true;
  if (label && normalized_message.includes(label)) return true;

  const label_terms = meaningful_terms(target._label);
  if (label_terms.length > 0 && label_terms.every((term) => normalized_message.includes(term))) {
    return true;
  }

  const label_operation = operation_from_text(target._label) ?? operation_from_text(target._flow_id);
  const prompt_operation = operation_from_text(message);
  if (!label_operation || !prompt_operation || label_operation !== prompt_operation) return false;

  const prompt_terms = meaningful_terms(message);
  if (prompt_terms.length === 0) return true;
  const combined = `${normalize_text(target._label)} ${normalize_text(target._flow_id)}`;
  return prompt_terms.some((term) => !OP_WORDS.has(term) && combined.includes(term));
}

function resolve_action_target(input: {
  _request: XVibeIntentEngineRequest;
  _targets: RuntimeActionTarget[];
}): (
  | { _ok: true; _target: RuntimeActionTarget }
  | { _ok: false; _reason: "target_not_found" | "ambiguous_target"; _candidates: RuntimeActionTarget[] }
) {
  const selected_id = read_string(input._request._runtime_context._selected_object?._id);
  if (selected_id) {
    const selected = input._targets.filter((target) =>
      target._object_id === selected_id || target._target_id === selected_id
    );
    if (selected.length === 1) return { _ok: true, _target: selected[0] };
    if (selected.length > 1) return { _ok: false, _reason: "ambiguous_target", _candidates: selected };
  }

  const matches = input._targets.filter((target) =>
    target_matches_message(target, input._request._message)
  );
  if (matches.length === 1) return { _ok: true, _target: matches[0] };
  if (matches.length > 1) return { _ok: false, _reason: "ambiguous_target", _candidates: matches };
  return { _ok: false, _reason: "target_not_found", _candidates: [] };
}

async function list_flow_refs(
  app_id: string,
  env: string,
): Promise<Array<{ _id: string; _title?: string }>> {
  try {
    const response = await _x.execute({
      _module: "server-xvm",
      _op: "list_flows",
      _params: { _app_id: app_id, _env: env },
    } as any);
    const flows = _xu.is_plain_object(response?._result) && Array.isArray(response._result._flows)
      ? response._result._flows
      : [];
    return flows
      .map((flow: unknown) => {
        if (typeof flow === "string") return { _id: flow };
        if (_xu.is_plain_object(flow) && read_string(flow._id)) {
          return {
            _id: read_string(flow._id) as string,
            ...(read_string(flow._title) ? { _title: read_string(flow._title) } : {}),
          };
        }
        return undefined;
      })
      .filter((flow: unknown): flow is { _id: string; _title?: string } => _xu.is_plain_object(flow));
  } catch {
    return [];
  }
}

function flow_candidate_score(input: {
  _flow: { _id: string; _title?: string };
  _message: string;
  _target: RuntimeActionTarget;
}): number {
  const prompt_operation = operation_from_text(input._message) ?? operation_from_text(input._target._label);
  const flow_operation = operation_from_text(input._flow._id) ?? operation_from_text(input._flow._title);
  if (prompt_operation && flow_operation && prompt_operation !== flow_operation) return 0;
  if (prompt_operation && !flow_operation) return 0;

  const haystack = `${normalize_text(input._flow._id)} ${normalize_text(input._flow._title)}`;
  const terms = meaningful_terms(input._message).filter((term) => !OP_WORDS.has(term));
  let score = flow_operation ? 3 : 1;
  for (const term of terms) {
    if (haystack.includes(term)) score += 2;
  }
  if (input._target._flow_id && normalize_text(input._target._flow_id) === normalize_text(input._flow._id)) {
    score += 1;
  }
  return score;
}

async function resolve_replacement_flow(input: {
  _app_id: string;
  _env: string;
  _request: XVibeIntentEngineRequest;
  _target: RuntimeActionTarget;
}): Promise<{ _flow_id: string; _candidates: Array<{ _id: string; _title?: string }> } | null> {
  const flows = await list_flow_refs(input._app_id, input._env);
  const scored = flows
    .map((flow) => ({
      _flow: flow,
      _score: flow_candidate_score({
        _flow: flow,
        _message: input._request._message,
        _target: input._target,
      }),
    }))
    .filter((item) => item._score > 0)
    .sort((a, b) => b._score - a._score);
  if (scored.length === 0) return null;
  const best_score = scored[0]._score;
  const best = scored.filter((item) => item._score === best_score);
  return best.length === 1
    ? { _flow_id: best[0]._flow._id, _candidates: flows }
    : null;
}

function event_payload(action: Record<string, unknown>): Record<string, unknown> | undefined {
  const command = command_from_action(action);
  const params = _xu.is_plain_object(command?._params)
    ? command?._params as Record<string, unknown>
    : undefined;
  return _xu.is_plain_object(params?._event_payload)
    ? params?._event_payload as Record<string, unknown>
    : undefined;
}

function action_property_path(target: RuntimeActionTarget, suffix: string): string {
  return target._property_prefix
    ? `${target._property_prefix}.${suffix}`
    : suffix;
}

function view_set_property_change(input: {
  _id: string;
  _title: string;
  _summary: string;
  _app_id: string;
  _env: string;
  _view_id: string;
  _target: RuntimeActionTarget;
  _property_path: string;
  _property_value: unknown;
}): XVibeRuntimeRepairChange {
  return {
    _id: input._id,
    _change_type: "view-set-property",
    _title: input._title,
    _summary: input._summary,
    _operation: {
      _module: "xvibe",
      _op: "apply-view-edit",
      _params: {
        _app_id: input._app_id,
        _env: input._env,
        _view_id: input._view_id,
        _edit_action: "set-property",
        _target_id: input._target._target_id,
        _property_path: input._property_path,
        _property_value: input._property_value,
      },
    },
  };
}

function inspect_flow_record_contract(flow: Record<string, unknown>): FlowRecordContract {
  const steps = Array.isArray(flow._steps) ? flow._steps : [];
  let requires_event_id = false;
  let entity: string | undefined;
  let operation: FlowRecordContract["_operation"];

  for (const step of steps) {
    if (!_xu.is_plain_object(step)) continue;
    const command = _xu.is_plain_object(step._command)
      ? step._command as Record<string, unknown>
      : undefined;
    const params = _xu.is_plain_object(command?._params)
      ? command?._params as Record<string, unknown>
      : undefined;
    if (command?._module !== "entity-manager" || !params) continue;
    const op = read_string(command._op);
    if (op === "delete") {
      operation = "delete";
      entity = read_string(params._entity) ?? entity;
      if (params._id === "$event._id") requires_event_id = true;
    }
    if (op === "update") {
      operation = "update";
      entity = read_string(params._entity) ?? entity;
      const filter = _xu.is_plain_object(params._filter)
        ? params._filter as Record<string, unknown>
        : undefined;
      if (filter?._id === "$event._id") requires_event_id = true;
    }
    if (op === "add") {
      operation = operation ?? "add";
      entity = read_string(params._entity) ?? entity;
    }
  }

  const expected_records_key = entity ? `${entity}:records` : undefined;
  const has_records_refresh = Boolean(entity && steps.some((step) => {
    if (!_xu.is_plain_object(step)) return false;
    const command = _xu.is_plain_object(step._command)
      ? step._command as Record<string, unknown>
      : undefined;
    const params = _xu.is_plain_object(command?._params)
      ? command?._params as Record<string, unknown>
      : undefined;
    const output = _xu.is_plain_object(step._output)
      ? step._output as Record<string, unknown>
      : undefined;
    const to = _xu.is_plain_object(output?._to)
      ? output?._to as Record<string, unknown>
      : undefined;
    return command?._module === "entity-manager" &&
      command?._op === "find" &&
      params?._entity === entity &&
      to?._type === "xdata" &&
      to?._key === expected_records_key;
  }));

  return {
    _requires_event_id: requires_event_id,
    ...(entity ? { _entity: entity } : {}),
    ...(operation ? { _operation: operation } : {}),
    _has_records_refresh: has_records_refresh,
    ...(expected_records_key ? { _records_key: expected_records_key } : {}),
  };
}

function build_repair_artifact(input: {
  _status: XVibeRuntimeRepairArtifact["_status"];
  _target: Record<string, unknown>;
  _diagnosis_code: string;
  _diagnosis_message: string;
  _inspection: Record<string, unknown>;
  _changes?: XVibeRuntimeRepairChange[];
}): XVibeRuntimeRepairArtifact {
  const changes = input._changes ?? [];
  return {
    _type: "runtime-repair",
    _status: input._status,
    _target: input._target,
    _diagnosis: {
      _code: input._diagnosis_code,
      _message: input._diagnosis_message,
    },
    _inspection: input._inspection,
    _changes: changes,
    _requires_approval: changes.length > 0,
  };
}

function intent_from_artifact(artifact: XVibeRuntimeRepairArtifact, app_id: string, env: string): XVibeIntentResult {
  const has_changes = artifact._changes.length > 0;
  const action: XVibeIntentAction = has_changes
    ? {
        _id: "apply-runtime-repair",
        _title: "Apply Repair",
        _description: artifact._diagnosis._message,
        _action_type: "module-op",
        _status: "suggested",
        _requires_approval: true,
        _executable: true,
        _params: {
          _repair: artifact,
        },
        _execution_payload: {
          _module: "xvibe",
          _op: "apply-runtime-repair",
          _params: {
            _app_id: app_id,
            _env: env,
            _repair: artifact,
          },
        },
      }
    : {
        _id: artifact._status === "needs-selection" ? "select-runtime-target" : "runtime-repair-inspection",
        _title: artifact._status === "needs-selection" ? "Select target" : "Runtime inspection",
        _description: artifact._diagnosis._message,
        _action_type: artifact._status === "needs-selection" ? "ask-user" : "inspect-runtime",
        _status: "suggested",
        _requires_approval: false,
        _executable: false,
        _non_executable_reason: artifact._diagnosis._code,
        _params: {
          _repair: artifact,
        },
      };

  return {
    _message_type: "debug",
    _execution_level: "deterministic",
    _should_mutate: has_changes,
    _confidence: 0.94,
    _reason: "runtime_debug_repair_inspected",
    _artifact_type: "runtime-repair",
    _artifact_request: artifact,
    _actions: [action],
  };
}

export async function inspect_runtime_debug_repair(
  request: XVibeIntentEngineRequest,
  artifact_resolver = new ArtifactResolver(),
): Promise<XVibeIntentResult | null> {
  if (!should_route_runtime_debug_repair(request)) return null;

  const app_id = request._runtime_context._app_id;
  const env = request._runtime_context._env;
  const view_id =
    read_string(request._runtime_context._active_view_id) ??
    read_string(request._runtime_context._current_view?._id) ??
    "main";
  const view = _xu.is_plain_object(request._runtime_context._current_view)
    ? request._runtime_context._current_view as Record<string, unknown>
    : await artifact_resolver.getView(app_id, env, view_id);

  _xlog.log("[xvibe] runtime debug repair accepted", {
    _app_id: app_id,
    _env: env,
    _view_id: view_id,
  });

  if (!view) {
    return intent_from_artifact(build_repair_artifact({
      _status: "unsupported",
      _target: { _view_id: view_id },
      _diagnosis_code: "active_view_not_found",
      _diagnosis_message: "The active view could not be loaded for runtime repair inspection.",
      _inspection: { _view_loaded: false },
    }), app_id, env);
  }

  const targets = collect_action_targets(view);
  const resolution = resolve_action_target({
    _request: request,
    _targets: targets,
  });
  if (!resolution._ok) {
    return intent_from_artifact(build_repair_artifact({
      _status: resolution._reason === "ambiguous_target" ? "needs-selection" : "unsupported",
      _target: {
        _view_id: view_id,
        _candidate_count: resolution._candidates.length,
      },
      _diagnosis_code: resolution._reason,
      _diagnosis_message: resolution._reason === "ambiguous_target"
        ? "Multiple matching runtime actions were found. Select the exact button or action to repair."
        : "No matching runtime action was found in the active view.",
      _inspection: {
        _view_loaded: true,
        _action_count: targets.length,
        _candidates: resolution._candidates.map((target) => ({
          _label: target._label,
          _object_id: target._object_id,
          _object_path: target._object_path,
          _flow_id: target._flow_id,
        })),
      },
    }), app_id, env);
  }

  const target = resolution._target;
  const target_info = {
    _view_id: view_id,
    _object_id: target._object_id,
    _object_path: target._object_path,
    _flow_id: target._flow_id,
  };

  if (!is_flow_trigger(target._action)) {
    return intent_from_artifact(build_repair_artifact({
      _status: "unsupported",
      _target: target_info,
      _diagnosis_code: "unsupported_action_contract",
      _diagnosis_message: "The matched action does not use the supported flow-client.trigger contract.",
      _inspection: {
        _view_loaded: true,
        _action_label: target._label,
      },
    }), app_id, env);
  }

  const changes: XVibeRuntimeRepairChange[] = [];
  let flow_id = target._flow_id;
  let flow = flow_id ? await artifact_resolver.getFlow(app_id, env, flow_id) : null;
  const replacement = !flow
    ? await resolve_replacement_flow({
        _app_id: app_id,
        _env: env,
        _request: request,
        _target: target,
      })
    : null;
  if (!flow && replacement) {
    flow_id = replacement._flow_id;
    changes.push(view_set_property_change({
      _id: "repair-action-flow-id",
      _title: "Bind action to existing flow",
      _summary: `Update the action flow id to ${replacement._flow_id}.`,
      _app_id: app_id,
      _env: env,
      _view_id: view_id,
      _target: target,
      _property_path: action_property_path(target, "_on.click._params._flow_id"),
      _property_value: replacement._flow_id,
    }));
    flow = await artifact_resolver.getFlow(app_id, env, replacement._flow_id);
  }

  if (!flow_id || !flow) {
    return intent_from_artifact(build_repair_artifact({
      _status: "unsupported",
      _target: target_info,
      _diagnosis_code: flow_id ? "referenced_flow_not_found" : "missing_flow_id",
      _diagnosis_message: flow_id
        ? `The action references flow '${flow_id}', but that flow was not found.`
        : "The action does not reference a flow id.",
      _inspection: {
        _view_loaded: true,
        _action_label: target._label,
        _flow_id: flow_id,
        _available_flows: await list_flow_refs(app_id, env),
      },
    }), app_id, env);
  }

  const flow_contract = inspect_flow_record_contract(flow);
  const payload = event_payload(target._action);
  const payload_id = payload?._id;
  if (
    flow_contract._requires_event_id &&
    payload_id !== "$row._id"
  ) {
    const next_payload = {
      ...clone_json(payload ?? {}),
      _id: "$row._id",
    };
    changes.push(view_set_property_change({
      _id: "repair-action-record-payload",
      _title: "Pass the row record id to the flow",
      _summary: "Set the action event payload record id to $row._id.",
      _app_id: app_id,
      _env: env,
      _view_id: view_id,
      _target: target,
      _property_path: action_property_path(target, "_on.click._params._event_payload"),
      _property_value: next_payload,
    }));
  }

  if (
    flow_contract._operation === "delete" &&
    flow_contract._entity &&
    flow_contract._records_key &&
    !flow_contract._has_records_refresh
  ) {
    changes.push({
      _id: "repair-flow-records-refresh",
      _change_type: "flow-add-refresh-step",
      _title: "Refresh records after delete",
      _summary: `Add a records refresh step writing ${flow_contract._records_key}.`,
      _flow_id: flow_id,
      _entity: flow_contract._entity,
      _data_source: flow_contract._records_key,
    });
  }

  const diagnosis_code = changes.length > 0
    ? "deterministic_contract_defect"
    : "no_static_contract_defect";

  return intent_from_artifact(build_repair_artifact({
    _status: changes.length > 0 ? "proposed" : "inspected",
    _target: {
      ...target_info,
      _flow_id: flow_id,
    },
    _diagnosis_code: diagnosis_code,
    _diagnosis_message: changes.length > 0
      ? "A deterministic action/flow contract repair is available."
      : "No static action/flow contract defect found.",
    _inspection: {
      _view_loaded: true,
      _action_label: target._label,
      _action_source: target._source,
      _action_payload: payload ?? null,
      _flow_loaded: true,
      _flow_id: flow_id,
      _flow_contract: flow_contract,
    },
    _changes: changes,
  }), app_id, env);
}

export function runtime_repair_refresh_step(input: {
  _app_id: string;
  _env: string;
  _entity: string;
  _data_source: string;
}): Record<string, unknown> {
  const step_id = `refresh-${input._entity}-records`;
  return {
    _id: step_id,
    _command: {
      _module: "entity-manager",
      _op: "find",
      _params: {
        _app_id: input._app_id,
        _env: input._env,
        _entity: input._entity,
        _filter: {},
      },
    },
    _output: {
      _to: {
        _type: "xdata",
        _key: input._data_source,
      },
      _value: `$step.${step_id}._result._records`,
    },
  };
}

export async function apply_runtime_flow_refresh_repair(input: {
  _app_id: string;
  _env: string;
  _flow_id: string;
  _entity: string;
  _data_source: string;
  _artifact_resolver?: ArtifactResolver;
}): Promise<Record<string, unknown>> {
  const artifact_resolver = input._artifact_resolver ?? new ArtifactResolver();
  const flow = await artifact_resolver.getFlow(input._app_id, input._env, input._flow_id);
  if (!flow) {
    return {
      _ok: false,
      _error: {
        _code: "E_XVIBE_RUNTIME_REPAIR_FLOW_NOT_FOUND",
        _message: `Flow not found: ${input._flow_id}`,
      },
    };
  }

  const current_contract = inspect_flow_record_contract(flow);
  if (current_contract._has_records_refresh) {
    return {
      _ok: true,
      _flow_id: input._flow_id,
      _changed: false,
      _already_completed: true,
    };
  }
  if (
    current_contract._operation !== "delete" ||
    current_contract._entity !== input._entity ||
    current_contract._records_key !== input._data_source
  ) {
    return {
      _ok: false,
      _error: {
        _code: "E_XVIBE_RUNTIME_REPAIR_FLOW_CONTRACT_MISMATCH",
        _message: "The current flow no longer matches the proposed repair contract.",
        _details: current_contract,
      },
    };
  }

  const next_flow = clone_json(flow);
  const steps = Array.isArray(next_flow._steps) ? next_flow._steps as unknown[] : [];
  const step_id = `refresh-${input._entity}-records`;
  if (steps.some((step) => _xu.is_plain_object(step) && step._id === step_id)) {
    return {
      _ok: false,
      _error: {
        _code: "E_XVIBE_RUNTIME_REPAIR_FLOW_STEP_CONFLICT",
        _message: `Cannot add refresh step because '${step_id}' already exists with a different contract.`,
      },
    };
  }
  next_flow._steps = [
    ...steps,
    runtime_repair_refresh_step({
      _app_id: input._app_id,
      _env: input._env,
      _entity: input._entity,
      _data_source: input._data_source,
    }),
  ];
  const next_contract = inspect_flow_record_contract(next_flow);
  if (!next_contract._has_records_refresh) {
    return {
      _ok: false,
      _error: {
        _code: "E_XVIBE_RUNTIME_REPAIR_FLOW_VALIDATION_FAILED",
        _message: "The repaired flow did not satisfy the records refresh contract.",
      },
    };
  }

  const response = await _x.execute({
    _module: "server-xvm",
    _op: "set_flow",
    _params: {
      _app_id: input._app_id,
      _env: input._env,
      _flow: next_flow,
    },
  } as any);
  if (!response?._ok) {
    return {
      _ok: false,
      _error: {
        _code: "E_XVIBE_RUNTIME_REPAIR_FLOW_PERSIST_FAILED",
        _message: "Failed to persist repaired flow.",
        _details: response?._error ?? response?._result ?? response,
      },
    };
  }

  return {
    _ok: true,
    _flow_id: input._flow_id,
    _changed: true,
    _flow: next_flow,
  };
}
