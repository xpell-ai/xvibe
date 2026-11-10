import {
  evaluate_xvibe_initial_planning_confirmation_readiness,
} from "./InitialPlanningConfirmationReadiness.js";
import {
  normalize_xvibe_confirmed_initial_plan_for_generation,
} from "./InitialPlanningGenerationHandoff.js";
import type { XVibeJsonObject } from "./VibeOutputParser.js";

const PROJECT_MEMORY_CONFIRMATION_FIELDS = [
  "_version",
  "_stage",
  "_vision",
  "_goal",
  "_summary",
  "_current_focus",
  "_completed",
  "_achievements",
  "_milestones",
  "_parking_lot",
  "_decisions",
  "_notes",
  "_updated_at",
  "_proposed",
  "_confirmed_initial_plan",
  "_confirmed_planner_version",
  "_confirmed_application_plan_v2",
  "_planner_v2_generation_handoff",
  "_semantic_generation_plan",
] as const;

function is_json_compatible_value(value: unknown): boolean {
  if (value === null) return true;
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return typeof value !== "number" || Number.isFinite(value);
  }
  if (Array.isArray(value)) {
    return value.every((item) => item !== undefined && is_json_compatible_value(item));
  }
  if (is_plain_json_object(value)) {
    return Object.values(value).every((item) => item !== undefined && is_json_compatible_value(item));
  }

  return false;
}

function is_plain_json_object(value: unknown): value is Record<string, unknown> {
  if (Object.prototype.toString.call(value) !== "[object Object]") return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function clone_json<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function read_json_field(source: unknown, field: string): unknown {
  if (!is_plain_json_object(source)) return undefined;
  const value = source[field];
  return value !== undefined && is_json_compatible_value(value)
    ? clone_json(value)
    : undefined;
}

export function unwrap_xvibe_project_plan_payload(value: unknown): XVibeJsonObject | undefined {
  if (!is_plain_json_object(value)) return undefined;

  if (value._type === "project-plan") {
    return value;
  }

  if (
    value._artifact_type === "project-plan" &&
    is_plain_json_object(value._artifact_request)
  ) {
    return unwrap_xvibe_project_plan_payload(value._artifact_request);
  }

  if (is_plain_json_object(value._project_plan)) {
    return unwrap_xvibe_project_plan_payload(value._project_plan);
  }

  if (is_plain_json_object(value._artifact)) {
    return unwrap_xvibe_project_plan_payload(value._artifact);
  }

  return undefined;
}

export function create_xvibe_confirmed_project_memory_snapshot(input: {
  _memory?: unknown;
  _patch?: unknown;
}): XVibeJsonObject {
  const snapshot: XVibeJsonObject = {};

  for (const field of PROJECT_MEMORY_CONFIRMATION_FIELDS) {
    const memory_value = read_json_field(input._memory, field);
    const patch_value = read_json_field(input._patch, field);
    const value = memory_value !== undefined ? memory_value : patch_value;
    if (value !== undefined) {
      snapshot[field] = value;
    }
  }

  if (snapshot._stage === undefined) {
    snapshot._stage = "building";
  }

  return snapshot;
}

function canonical_confirmation_readiness(plan: unknown): XVibeJsonObject | undefined {
  if (!is_plain_json_object(plan)) return undefined;

  const readiness = evaluate_xvibe_initial_planning_confirmation_readiness(plan);
  return {
    _ready: readiness._ready,
    _summary: clone_json(readiness._summary),
    _blockers: readiness._blockers.map((blocker) => ({
      _id: blocker._id,
      _message: blocker._message,
    })),
    _warnings: readiness._warnings.map((warning) => ({
      _id: warning._id,
      _message: warning._message,
    })),
    _unresolved_required_decisions: clone_json(
      readiness._unresolved_required_decisions,
    ),
  };
}

export function create_xvibe_project_plan_confirmation_artifact_result(input: {
  _app_id: string;
  _env: string;
  _conversation_id: string;
  _message_id?: string;
  _plan?: unknown;
  _memory?: unknown;
  _patch?: unknown;
  _source?: string;
}): XVibeJsonObject {
  const memory = create_xvibe_confirmed_project_memory_snapshot({
    _memory: input._memory,
    _patch: input._patch,
  });
  const plan =
    is_plain_json_object(input._plan)
      ? input._plan
      : is_plain_json_object(memory._confirmed_initial_plan)
        ? memory._confirmed_initial_plan
        : undefined;
  const is_v2_confirmation = memory._confirmed_planner_version === "v2" ||
    (is_plain_json_object(plan) && plan._planner_version === "v2");
  const semantic_generation =
    is_v2_confirmation
      ? undefined
      : is_plain_json_object(memory._semantic_generation_plan)
        ? memory._semantic_generation_plan
        : is_plain_json_object(plan)
          ? normalize_xvibe_confirmed_initial_plan_for_generation(plan)
          : undefined;
  const semantic_plan =
    is_plain_json_object(semantic_generation) &&
    semantic_generation._ok === true &&
    is_plain_json_object(semantic_generation._plan)
      ? semantic_generation._plan
      : is_plain_json_object(semantic_generation)
        ? semantic_generation
        : undefined;

  const result: XVibeJsonObject = {
    _type: "project-plan-confirmation",
    _operation: "confirm-project-plan",
    _status: "confirmed",
    _confirmed: true,
    _app_id: input._app_id,
    _env: input._env,
    _conversation_id: input._conversation_id,
    ...(input._message_id ? { _message_id: input._message_id } : {}),
    ...(input._source ? { _source: input._source } : {}),
    _stage:
      typeof memory._stage === "string" && memory._stage.trim()
        ? memory._stage
        : "building",
  };

  for (const field of [
    "_goal",
    "_summary",
    "_current_focus",
    "_decisions",
    "_proposed",
    "_milestones",
  ] as const) {
    if (memory[field] !== undefined) {
      result[field] = clone_json(memory[field]);
    }
  }

  if (is_plain_json_object(plan) && is_json_compatible_value(plan)) {
    result._confirmed_initial_plan = clone_json(plan);
    const readiness = is_v2_confirmation
      ? is_plain_json_object(memory._confirmed_application_plan_v2)
        ? (memory._confirmed_application_plan_v2 as XVibeJsonObject)._readiness
        : undefined
      : canonical_confirmation_readiness(plan);
    if (readiness !== undefined && is_json_compatible_value(readiness)) {
      result._readiness = clone_json(readiness);
    }
  }

  if (
    is_plain_json_object(memory._confirmed_application_plan_v2) &&
    is_json_compatible_value(memory._confirmed_application_plan_v2)
  ) {
    result._confirmed_planner_version = "v2";
    result._confirmed_application_plan_v2 =
      clone_json(memory._confirmed_application_plan_v2);
  }

  if (
    is_plain_json_object(memory._planner_v2_generation_handoff) &&
    is_json_compatible_value(memory._planner_v2_generation_handoff)
  ) {
    result._planner_v2_generation_handoff =
      clone_json(memory._planner_v2_generation_handoff);
  }

  if (is_plain_json_object(semantic_plan) && is_json_compatible_value(semantic_plan)) {
    result._semantic_generation_plan = clone_json(semantic_plan);
  }

  return clone_json(result);
}
