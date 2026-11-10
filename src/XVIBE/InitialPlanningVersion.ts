import { _xu } from "@xpell/core";

export type XVibePlannerVersion = "v1" | "v2";

export const XVIBE_PLANNER_VERSION_V1: XVibePlannerVersion = "v1";
export const XVIBE_PLANNER_VERSION_V2: XVibePlannerVersion = "v2";
export const XVIBE_DEFAULT_PLANNER_VERSION: XVibePlannerVersion =
  XVIBE_PLANNER_VERSION_V1;

export type XVibePlannerVersionSource =
  | "runtime-context"
  | "metadata"
  | "current-project-plan"
  | "project-memory"
  | "confirmed-plan"
  | "default";

export type XVibePlannerVersionResolution = {
  _planner_version: XVibePlannerVersion;
  _source: XVibePlannerVersionSource;
  _explicit: boolean;
};

export function is_xvibe_planner_version(
  value: unknown,
): value is XVibePlannerVersion {
  return value === XVIBE_PLANNER_VERSION_V1 || value === XVIBE_PLANNER_VERSION_V2;
}

export function read_xvibe_explicit_planner_version(
  value: unknown,
): XVibePlannerVersion | undefined {
  return is_xvibe_planner_version(value) ? value : undefined;
}

function read_record_field(
  value: unknown,
  field: string,
): unknown {
  return _xu.is_plain_object(value)
    ? (value as Record<string, unknown>)[field]
    : undefined;
}

function read_planner_version_from_record(
  value: unknown,
): XVibePlannerVersion | undefined {
  return read_xvibe_explicit_planner_version(read_record_field(value, "_planner_version")) ??
    read_xvibe_explicit_planner_version(read_record_field(value, "_initial_planner_version")) ??
    read_xvibe_explicit_planner_version(read_record_field(value, "_confirmed_planner_version"));
}

export function resolve_xvibe_planner_version(input: {
  _runtime_context?: unknown;
  _metadata?: unknown;
  _current_project_plan?: unknown;
  _project_memory?: unknown;
  _confirmed_initial_plan?: unknown;
}): XVibePlannerVersionResolution {
  const runtime_context = _xu.is_plain_object(input._runtime_context)
    ? input._runtime_context as Record<string, unknown>
    : {};
  const project_memory =
    _xu.is_plain_object(input._project_memory)
      ? input._project_memory
      : read_record_field(runtime_context, "_project_memory");
  const current_project_plan =
    input._current_project_plan ??
    read_record_field(runtime_context, "_current_project_plan");
  const confirmed_initial_plan =
    input._confirmed_initial_plan ??
    read_record_field(project_memory, "_confirmed_initial_plan");

  const runtime_version = read_planner_version_from_record(runtime_context);
  if (runtime_version) {
    return {
      _planner_version: runtime_version,
      _source: "runtime-context",
      _explicit: true,
    };
  }

  const metadata_version = read_planner_version_from_record(input._metadata);
  if (metadata_version) {
    return {
      _planner_version: metadata_version,
      _source: "metadata",
      _explicit: true,
    };
  }

  const plan_version = read_planner_version_from_record(current_project_plan);
  if (plan_version) {
    return {
      _planner_version: plan_version,
      _source: "current-project-plan",
      _explicit: true,
    };
  }

  const memory_version = read_planner_version_from_record(project_memory);
  if (memory_version) {
    return {
      _planner_version: memory_version,
      _source: "project-memory",
      _explicit: true,
    };
  }

  const confirmed_version = read_planner_version_from_record(confirmed_initial_plan);
  if (confirmed_version) {
    return {
      _planner_version: confirmed_version,
      _source: "confirmed-plan",
      _explicit: true,
    };
  }

  return {
    _planner_version: XVIBE_DEFAULT_PLANNER_VERSION,
    _source: "default",
    _explicit: false,
  };
}

export function normalize_xvibe_planner_version(
  value: unknown,
): XVibePlannerVersion {
  return read_xvibe_explicit_planner_version(value) ??
    XVIBE_DEFAULT_PLANNER_VERSION;
}
