import { _xu, type XCommand } from "@xpell/core";
import { ArtifactResolver } from "../Artifact/ArtifactResolver.js";
import {
  ExecutionGraphPlanner,
  executionGraphFieldId,
  type ExecutionGraphNode,
  type ExecutionGraphPlan,
  type ExecutionGraphFieldDescriptor,
} from "../ExecutionGraph/ExecutionGraphPlanner.js";
import {
  ExecutionGraphExecutor,
  type ExecutionGraphExecutionResult,
} from "../ExecutionGraph/ExecutionGraphExecutor.js";

export type DataFeatureFieldType = "String" | "Number" | "Boolean" | "Date";

type DataFeatureErrorReason =
  | "invalid_entity_id"
  | "invalid_field"
  | "unsupported_field_type"
  | "duplicate_field_id"
  | "artifact_conflict"
  | "planning_failed"
  | "execution_failed"
  | "partial_failed"
  | "unsupported_artifact_selection";

type DataFeatureArtifactStatus = "created" | "reused" | "conflicted";

export type DataFeatureArtifactSummary = {
  _artifact_type: "entity" | "flow" | "view";
  _artifact_id: string;
  _role: "entity" | "create_flow" | "update_flow" | "delete_flow" | "create_form" | "list_view";
  _node_id: string;
  _status: DataFeatureArtifactStatus;
};

export type DataFeatureConflict = {
  _reason: "artifact_conflict";
  _artifact_type: "entity" | "flow" | "view";
  _artifact_id: string;
  _node_id: string;
  _message: string;
};

type DataFeatureValidationResult =
  | {
      _ok: true;
      _app_id: string;
      _env: string;
      _feature_name: string;
      _entity_id: string;
      _fields: ExecutionGraphFieldDescriptor[];
      _apply: boolean;
    }
  | DataFeatureErrorResult;

export type DataFeatureErrorResult = {
  _ok: false;
  _op?: "data-feature";
  _app_id?: string;
  _env?: string;
  _feature_name?: string;
  _entity_id?: string;
  _apply?: boolean;
  _graph?: ExecutionGraphPlan;
  _artifacts?: DataFeatureArtifactSummary[];
  _conflicts?: DataFeatureConflict[];
  _can_apply?: boolean;
  _code: string;
  _reason: DataFeatureErrorReason;
  _message: string;
  _error: {
    _code: string;
    _reason: DataFeatureErrorReason;
    _message: string;
    _details?: Record<string, any>;
  };
};

export type DataFeaturePlanResult = {
  _ok: true;
  _op: "data-feature";
  _app_id: string;
  _env: string;
  _feature_name: string;
  _entity_id: string;
  _apply: false;
  _graph: ExecutionGraphPlan;
  _artifacts: DataFeatureArtifactSummary[];
  _conflicts: DataFeatureConflict[];
  _can_apply: boolean;
};

export type DataFeatureApplyResult =
  | (Omit<DataFeaturePlanResult, "_apply"> & {
      _apply: true;
      _execution_status: "completed" | "partial_failed";
      _execution_result: ExecutionGraphExecutionResult;
      _completed_nodes: ExecutionGraphExecutionResult["_completed_nodes"];
      _skipped_existing_nodes: ExecutionGraphExecutionResult["_skipped_existing_nodes"];
      _failed_node?: ExecutionGraphExecutionResult["_failed_node"];
      _missing_artifacts: ExecutionGraphExecutionResult["_missing_artifacts"];
      _summary: ExecutionGraphExecutionResult["_summary"];
      _reason?: "partial_failed";
    })
  | DataFeatureErrorResult;

const DEFAULT_ENV = "default";
const ALLOWED_FIELD_TYPES = new Set<DataFeatureFieldType>([
  "String",
  "Number",
  "Boolean",
  "Date",
]);
const RESERVED_FIELDS = new Set(["_id", "_created_at", "_updated_at"]);
const OPTIONAL_FIELD_KEYS = new Set([
  "_field_id",
  "_name",
  "_type",
  "_required",
  "_default",
  "_default_value",
  "_options",
]);

function clone_json<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function error_result(
  reason: DataFeatureErrorReason,
  message: string,
  details?: Record<string, any>,
): DataFeatureErrorResult {
  const code = `E_XVIBE_DATA_FEATURE_${reason.toUpperCase()}`;
  return {
    _ok: false,
    _code: code,
    _reason: reason,
    _message: message,
    _error: {
      _code: code,
      _reason: reason,
      _message: message,
      ...(details ? { _details: details } : {}),
    },
  };
}

function is_error_result(value: unknown): value is DataFeatureErrorResult {
  return _xu.is_plain_object(value) && value._ok === false;
}

function read_non_empty_string(value: unknown): string {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : "";
}

function canonical_id(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "_")
    .replace(/_+/gu, "_")
    .replace(/^_+|_+$/gu, "");
}

function is_canonical_id(value: string): boolean {
  return value === canonical_id(value) && /^[a-z][a-z0-9_]*$/u.test(value);
}

function normalize_feature_name(value: unknown, entity_id: string): string {
  const explicit = read_non_empty_string(value);
  if (explicit) return explicit;
  return entity_id
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function is_json_compatible(value: unknown): boolean {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean"
  ) {
    return true;
  }
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(is_json_compatible);
  if (_xu.is_plain_object(value)) {
    return Object.values(value).every(is_json_compatible);
  }
  return false;
}

function normalize_field(
  value: unknown,
  index: number,
): ExecutionGraphFieldDescriptor | DataFeatureErrorResult {
  if (!_xu.is_plain_object(value)) {
    return error_result(
      "invalid_field",
      `_fields[${index}] must be an object`,
      { _index: index },
    );
  }

  for (const key of Object.keys(value)) {
    if (!OPTIONAL_FIELD_KEYS.has(key)) {
      return error_result(
        "invalid_field",
        `_fields[${index}] contains unsupported key ${key}`,
        { _index: index, _key: key },
      );
    }
  }

  const field_id = read_non_empty_string(value._field_id);
  if (!field_id || !is_canonical_id(field_id) || RESERVED_FIELDS.has(field_id)) {
    return error_result(
      "invalid_field",
      `_fields[${index}]._field_id must be a canonical runtime field id`,
      { _index: index, _field_id: field_id || value._field_id },
    );
  }

  const type = read_non_empty_string(value._type);
  if (!ALLOWED_FIELD_TYPES.has(type as DataFeatureFieldType)) {
    return error_result(
      "unsupported_field_type",
      `_fields[${index}]._type must be one of String, Number, Boolean, or Date`,
      { _index: index, _field_id: field_id, _type: value._type },
    );
  }

  if (
    Object.prototype.hasOwnProperty.call(value, "_required") &&
    typeof value._required !== "boolean"
  ) {
    return error_result(
      "invalid_field",
      `_fields[${index}]._required must be boolean when provided`,
      { _index: index, _field_id: field_id },
    );
  }

  const default_value =
    Object.prototype.hasOwnProperty.call(value, "_default")
      ? value._default
      : Object.prototype.hasOwnProperty.call(value, "_default_value")
        ? value._default_value
        : undefined;
  if (
    default_value !== undefined &&
    !is_json_compatible(default_value)
  ) {
    return error_result(
      "invalid_field",
      `_fields[${index}] default value must be JSON-compatible`,
      { _index: index, _field_id: field_id },
    );
  }

  if (
    Object.prototype.hasOwnProperty.call(value, "_options") &&
    (!Array.isArray(value._options) || !is_json_compatible(value._options))
  ) {
    return error_result(
      "invalid_field",
      `_fields[${index}]._options must be a JSON-compatible array`,
      { _index: index, _field_id: field_id },
    );
  }

  return {
    _field_id: field_id,
    _name: read_non_empty_string(value._name) || field_id,
    _type: type as DataFeatureFieldType,
    ...(typeof value._required === "boolean" ? { _required: value._required } : {}),
    ...(default_value !== undefined ? { _default: clone_json(default_value) } : {}),
    ...(Array.isArray(value._options) ? { _options: clone_json(value._options) } : {}),
  };
}

function validate_request(xcmd: XCommand): DataFeatureValidationResult {
  const params = _xu.is_plain_object(xcmd?._params) ? xcmd._params : {};
  const app_id = read_non_empty_string(params._app_id);
  if (!app_id) {
    return error_result("planning_failed", "_app_id must be a non-empty string");
  }

  const env = read_non_empty_string(params._env) || DEFAULT_ENV;
  const entity_id = read_non_empty_string(params._entity_id);
  if (!entity_id || !is_canonical_id(entity_id)) {
    return error_result(
      "invalid_entity_id",
      "_entity_id must be a canonical runtime entity id",
      { _entity_id: params._entity_id },
    );
  }

  if (
    Object.prototype.hasOwnProperty.call(params, "_apply") &&
    typeof params._apply !== "boolean"
  ) {
    return error_result("planning_failed", "_apply must be boolean when provided");
  }

  if (
    Object.prototype.hasOwnProperty.call(params, "_artifacts") &&
    params._artifacts !== undefined &&
    params._artifacts !== null
  ) {
    return error_result(
      "unsupported_artifact_selection",
      "Data Feature V1 always plans the full CRUD artifact set",
    );
  }

  if (!Array.isArray(params._fields) || params._fields.length === 0) {
    return error_result("invalid_field", "_fields must be a non-empty array");
  }

  const field_ids = new Set<string>();
  const fields: ExecutionGraphFieldDescriptor[] = [];
  for (const [index, raw_field] of params._fields.entries()) {
    const field = normalize_field(raw_field, index);
    if (is_error_result(field)) return field;
    if (field_ids.has(field._field_id)) {
      return error_result(
        "duplicate_field_id",
        `Duplicate field id: ${field._field_id}`,
        { _field_id: field._field_id },
      );
    }
    field_ids.add(field._field_id);
    fields.push(field);
  }

  return {
    _ok: true,
    _app_id: app_id,
    _env: env,
    _feature_name: normalize_feature_name(params._feature_name, entity_id),
    _entity_id: entity_id,
    _fields: fields,
    _apply: params._apply === true,
  };
}

function collect_nodes(
  nodes: ExecutionGraphNode[],
  collected: ExecutionGraphNode[] = [],
): ExecutionGraphNode[] {
  for (const node of nodes) {
    collected.push(node);
    collect_nodes(node._children ?? [], collected);
  }
  return collected;
}

function find_node(graph: ExecutionGraphPlan, node_id: string): ExecutionGraphNode | undefined {
  return collect_nodes(graph._nodes).find((node) => node._id === node_id);
}

function expected_data(fields: ExecutionGraphFieldDescriptor[]): Record<string, string> {
  return Object.fromEntries(
    fields.map((field) => {
      const field_id = executionGraphFieldId(field);
      return [field_id, `$event.${field_id}`];
    }),
  );
}

function expected_updates(fields: ExecutionGraphFieldDescriptor[]): Record<string, string> {
  return Object.fromEntries(
    fields.map((field) => {
      const field_id = executionGraphFieldId(field);
      return [field_id, `$event._patch.${field_id}`];
    }),
  );
}

function deep_equal(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function flow_matches(input: {
  _flow: Record<string, any>;
  _app_id: string;
  _env: string;
  _entity_id: string;
  _fields: ExecutionGraphFieldDescriptor[];
  _action: "create" | "update" | "delete";
}): boolean {
  if (input._flow._id !== `${input._action}-${input._entity_id}`) return false;
  if (!Array.isArray(input._flow._steps) || input._flow._steps.length !== 1) {
    return false;
  }
  const command = input._flow._steps[0]?._command;
  if (!_xu.is_plain_object(command) || command._module !== "entity-manager") {
    return false;
  }
  if (!_xu.is_plain_object(command._params)) return false;
  const params = command._params as Record<string, any>;
  if (
    params._app_id !== input._app_id ||
    params._env !== input._env ||
    params._entity !== input._entity_id
  ) {
    return false;
  }

  if (input._action === "create") {
    return command._op === "add" &&
      input._flow._steps[0]?._id === `add-${input._entity_id}` &&
      deep_equal(params._data, expected_data(input._fields)) &&
      deep_equal(params._mapped_fields, input._fields.map(executionGraphFieldId));
  }

  if (input._action === "update") {
    return command._op === "update" &&
      input._flow._steps[0]?._id === `update-${input._entity_id}` &&
      deep_equal(params._filter, { _id: "$event._id" }) &&
      deep_equal(params._updates, expected_updates(input._fields)) &&
      deep_equal(params._mapped_fields, input._fields.map(executionGraphFieldId));
  }

  return command._op === "delete" &&
    input._flow._steps[0]?._id === `delete-${input._entity_id}` &&
    params._id === "$event._id";
}

function artifact_summaries(
  graph: ExecutionGraphPlan,
  conflicts: DataFeatureConflict[],
  entity_id: string,
): DataFeatureArtifactSummary[] {
  const conflict_ids = new Set(conflicts.map((conflict) => conflict._node_id));
  const entries: Array<{
    _node_id: string;
    _artifact_type: DataFeatureArtifactSummary["_artifact_type"];
    _artifact_id: string;
    _role: DataFeatureArtifactSummary["_role"];
  }> = [
    {
      _node_id: `entity:${entity_id}`,
      _artifact_type: "entity",
      _artifact_id: entity_id,
      _role: "entity",
    },
    {
      _node_id: `flow:create-${entity_id}`,
      _artifact_type: "flow",
      _artifact_id: `create-${entity_id}`,
      _role: "create_flow",
    },
    {
      _node_id: `flow:update-${entity_id}`,
      _artifact_type: "flow",
      _artifact_id: `update-${entity_id}`,
      _role: "update_flow",
    },
    {
      _node_id: `flow:delete-${entity_id}`,
      _artifact_type: "flow",
      _artifact_id: `delete-${entity_id}`,
      _role: "delete_flow",
    },
    {
      _node_id: `form:create-${entity_id}`,
      _artifact_type: "view",
      _artifact_id: `create-${entity_id}`,
      _role: "create_form",
    },
    {
      _node_id: `table:${entity_id}-list`,
      _artifact_type: "view",
      _artifact_id: `${entity_id}-list`,
      _role: "list_view",
    },
  ];

  return entries.map((entry) => {
    const node = find_node(graph, entry._node_id);
    return {
      ...entry,
      _status: conflict_ids.has(entry._node_id)
        ? "conflicted"
        : node?._exists
          ? "reused"
          : "created",
    };
  });
}

function conflict(input: {
  _artifact_type: DataFeatureConflict["_artifact_type"];
  _artifact_id: string;
  _node_id: string;
  _message: string;
}): DataFeatureConflict {
  return {
    _reason: "artifact_conflict",
    ...input,
  };
}

export class DataFeatureOperation {
  private readonly planner: ExecutionGraphPlanner;
  private readonly executor: ExecutionGraphExecutor;
  private readonly artifact_resolver: ArtifactResolver;

  constructor(
    executor: ExecutionGraphExecutor,
    planner = new ExecutionGraphPlanner(),
    artifact_resolver = new ArtifactResolver(),
  ) {
    this.executor = executor;
    this.planner = planner;
    this.artifact_resolver = artifact_resolver;
  }

  private async detect_conflicts(input: {
    _app_id: string;
    _env: string;
    _entity_id: string;
    _fields: ExecutionGraphFieldDescriptor[];
    _graph: ExecutionGraphPlan;
  }): Promise<DataFeatureConflict[]> {
    const conflicts: DataFeatureConflict[] = [];
    const entity_node = find_node(input._graph, `entity:${input._entity_id}`);
    if (
      !entity_node?._exists &&
      await this.artifact_resolver.entityExists(
        input._app_id,
        input._env,
        input._entity_id,
      )
    ) {
      conflicts.push(conflict({
        _artifact_type: "entity",
        _artifact_id: input._entity_id,
        _node_id: `entity:${input._entity_id}`,
        _message: "Existing entity schema differs from the Data Feature request.",
      }));
    }

    for (const action of ["create", "update", "delete"] as const) {
      const flow_id = `${action}-${input._entity_id}`;
      const existing = await this.artifact_resolver.getFlow(
        input._app_id,
        input._env,
        flow_id,
      );
      if (
        existing &&
        !flow_matches({
          _flow: existing,
          _app_id: input._app_id,
          _env: input._env,
          _entity_id: input._entity_id,
          _fields: input._fields,
          _action: action,
        })
      ) {
        conflicts.push(conflict({
          _artifact_type: "flow",
          _artifact_id: flow_id,
          _node_id: `flow:${flow_id}`,
          _message: `Existing ${action} flow differs from the Data Feature request.`,
        }));
      }
    }

    for (const entry of [
      {
        _node_id: `form:create-${input._entity_id}`,
        _artifact_id: `create-${input._entity_id}`,
        _message: "Existing create form differs from the Data Feature request.",
      },
      {
        _node_id: `table:${input._entity_id}-list`,
        _artifact_id: `${input._entity_id}-list`,
        _message: "Existing list view differs from the Data Feature request.",
      },
    ]) {
      const node = find_node(input._graph, entry._node_id);
      if (
        !node?._exists &&
        await this.artifact_resolver.viewExists(
          input._app_id,
          input._env,
          entry._artifact_id,
        )
      ) {
        conflicts.push(conflict({
          _artifact_type: "view",
          _artifact_id: entry._artifact_id,
          _node_id: entry._node_id,
          _message: entry._message,
        }));
      }
    }

    return conflicts;
  }

  async apply(xcmd: XCommand): Promise<DataFeaturePlanResult | DataFeatureApplyResult> {
    const request = validate_request(xcmd);
    if (request._ok === false) return request;

    let graph: ExecutionGraphPlan;
    try {
      graph = await this.planner.planCrud({
        _app_id: request._app_id,
        _env: request._env,
        _entity_name: request._entity_id,
        _fields: request._fields,
      });
    } catch (error) {
      return error_result(
        "planning_failed",
        "Data Feature planning failed.",
        {
          _message: error instanceof Error ? error.message : String(error),
        },
      );
    }

    let conflicts: DataFeatureConflict[];
    try {
      conflicts = await this.detect_conflicts({
        _app_id: request._app_id,
        _env: request._env,
        _entity_id: request._entity_id,
        _fields: request._fields,
        _graph: graph,
      });
    } catch (error) {
      return error_result(
        "planning_failed",
        "Data Feature conflict inspection failed.",
        {
          _message: error instanceof Error ? error.message : String(error),
        },
      );
    }
    const artifacts = artifact_summaries(graph, conflicts, request._entity_id);
    const plan_result: DataFeaturePlanResult = {
      _ok: true,
      _op: "data-feature",
      _app_id: request._app_id,
      _env: request._env,
      _feature_name: request._feature_name,
      _entity_id: request._entity_id,
      _apply: false,
      _graph: graph,
      _artifacts: artifacts,
      _conflicts: conflicts,
      _can_apply: conflicts.length === 0,
    };

    if (!request._apply) {
      return plan_result;
    }

    if (conflicts.length > 0) {
      return {
        ...error_result(
          "artifact_conflict",
          "Data Feature apply blocked by existing artifact conflicts.",
          { _conflicts: conflicts },
        ),
        _op: "data-feature",
        _app_id: request._app_id,
        _env: request._env,
        _feature_name: request._feature_name,
        _entity_id: request._entity_id,
        _apply: true,
        _graph: graph,
        _artifacts: artifacts,
        _conflicts: conflicts,
        _can_apply: false,
      };
    }

    let execution_result: Awaited<ReturnType<ExecutionGraphExecutor["apply"]>>;
    try {
      execution_result = await this.executor.apply({
        ...xcmd,
        _params: {
          _app_id: request._app_id,
          _env: request._env,
          _graph_type: "crud",
          _entity_name: request._entity_id,
          _fields: request._fields,
          _execution_graph: graph,
        },
      } as unknown as XCommand);
    } catch (error) {
      return {
        ...error_result(
          "execution_failed",
          "Data Feature execution failed.",
          {
            _message: error instanceof Error ? error.message : String(error),
          },
        ),
        _op: "data-feature",
        _app_id: request._app_id,
        _env: request._env,
        _feature_name: request._feature_name,
        _entity_id: request._entity_id,
        _apply: true,
        _graph: graph,
        _artifacts: artifacts,
        _conflicts: [],
        _can_apply: true,
      };
    }
    if (execution_result._ok === false) {
      return error_result(
        "execution_failed",
        "Data Feature execution failed.",
        { _error: execution_result._error },
      );
    }

    return {
      ...plan_result,
      _apply: true,
      _execution_status: execution_result._status,
      _execution_result: execution_result,
      _completed_nodes: execution_result._completed_nodes,
      _skipped_existing_nodes: execution_result._skipped_existing_nodes,
      ...(execution_result._failed_node
        ? { _failed_node: execution_result._failed_node }
        : {}),
      _missing_artifacts: execution_result._missing_artifacts,
      _summary: execution_result._summary,
      ...(execution_result._status === "partial_failed"
        ? { _reason: "partial_failed" as const }
        : {}),
    };
  }
}
