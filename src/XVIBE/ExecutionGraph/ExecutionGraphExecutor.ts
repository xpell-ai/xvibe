import { _xlog, _xu, type XCommand } from "@xpell/core";
import { ArtifactExecutor } from "../Artifact/ArtifactExecutor.js";
import { ArtifactResolver } from "../Artifact/ArtifactResolver.js";
import { CapabilityRegistry } from "./CapabilityRegistry.js";
import {
  ExecutionGraphPlanner,
  executionGraphFieldId,
  normalizeExecutionGraphFields,
  type ExecutionGraphArtifactType,
  type ExecutionGraphNode,
} from "./ExecutionGraphPlanner.js";

export type ExecutionGraphNodeExecutionStatus =
  | "existing"
  | "created"
  | "skipped"
  | "failed";

export type ExecutionGraphExecutionNodeResult = {
  _id: string;
  _artifact_type: ExecutionGraphArtifactType;
  _artifact_id: string;
  _required?: boolean;
  _status: ExecutionGraphNodeExecutionStatus;
  _reason?: string;
  _result?: Record<string, any>;
  _error?: Record<string, any>;
  _children?: ExecutionGraphExecutionNodeResult[];
};

export type ExecutionGraphExecutionNodeRef = {
  _id: string;
  _artifact_type: ExecutionGraphArtifactType;
  _artifact_id: string;
  _status: ExecutionGraphNodeExecutionStatus;
  _reason?: string;
};

export type ExecutionGraphExecutionResult = {
  _ok: true;
  _status: "completed" | "partial_failed";
  _graph_type: "crud";
  _entity_name: string;
  _nodes: ExecutionGraphExecutionNodeResult[];
  _completed_nodes: ExecutionGraphExecutionNodeRef[];
  _skipped_existing_nodes: ExecutionGraphExecutionNodeRef[];
  _failed_node?: ExecutionGraphExecutionNodeRef & {
    _error?: Record<string, any>;
  };
  _missing_artifacts: ExecutionGraphExecutionNodeRef[];
  _error?: Record<string, any>;
  _summary: {
    _existing: number;
    _created: number;
    _skipped: number;
    _failed: number;
  };
};

type ExecutionGraphExecutorError = {
  _ok: false;
  _error: {
    _code: "E_XVIBE_EXECUTION_GRAPH_REQUEST_INVALID";
    _message: string;
    _details?: Record<string, any>;
  };
};

type ExecutionGraphExecutorApplyResult =
  | ExecutionGraphExecutionResult
  | ExecutionGraphExecutorError;

export type ExecutionGraphExecutorApplyHooks = {
  _on_node_result?: (
    node: ExecutionGraphExecutionNodeResult,
  ) => void | Promise<void>;
};

type ExecutionGraphNodeExecutionOutcome = {
  _result: ExecutionGraphExecutionNodeResult;
  _stop_required: boolean;
};

function error_result(
  message: string,
  details?: Record<string, any>,
): ExecutionGraphExecutorError {
  return {
    _ok: false,
    _error: {
      _code: "E_XVIBE_EXECUTION_GRAPH_REQUEST_INVALID",
      _message: message,
      ...(details ? { _details: details } : {}),
    },
  };
}

function nodes_in_dependency_order(nodes: ExecutionGraphNode[]): ExecutionGraphNode[] {
  const pending = new Map(nodes.map((node) => [node._id, node]));
  const ordered: ExecutionGraphNode[] = [];
  const completed = new Set<string>();

  while (pending.size > 0) {
    let progressed = false;

    for (const node of nodes) {
      if (!pending.has(node._id)) {
        continue;
      }

      const dependencies_met = node._depends_on.every(
        (dependency_id) =>
          completed.has(dependency_id) || !pending.has(dependency_id),
      );
      if (!dependencies_met) {
        continue;
      }

      ordered.push(node);
      pending.delete(node._id);
      completed.add(node._id);
      progressed = true;
    }

    if (!progressed) {
      throw new Error("Execution graph contains an unresolved dependency cycle");
    }
  }

  return ordered;
}

function collect_result_nodes(
  nodes: ExecutionGraphExecutionNodeResult[],
  collected: ExecutionGraphExecutionNodeResult[] = [],
): ExecutionGraphExecutionNodeResult[] {
  for (const node of nodes) {
    collected.push(node);
    collect_result_nodes(node._children ?? [], collected);
  }

  return collected;
}

function summarize_nodes(nodes: ExecutionGraphExecutionNodeResult[]) {
  const all_nodes = collect_result_nodes(nodes);

  return {
    _existing: all_nodes.filter((node) => node._status === "existing").length,
    _created: all_nodes.filter((node) => node._status === "created").length,
    _skipped: all_nodes.filter((node) => node._status === "skipped").length,
    _failed: all_nodes.filter((node) => node._status === "failed").length,
  };
}

function node_ref(
  node: ExecutionGraphExecutionNodeResult,
): ExecutionGraphExecutionNodeRef {
  return {
    _id: node._id,
    _artifact_type: node._artifact_type,
    _artifact_id: node._artifact_id,
    _status: node._status,
    ...(node._reason ? { _reason: node._reason } : {}),
  };
}

function first_failed_node(
  nodes: ExecutionGraphExecutionNodeResult[],
): ExecutionGraphExecutionNodeResult | undefined {
  return collect_result_nodes(nodes).find((node) => node._status === "failed");
}

function graph_error_for_failed_node(
  node: ExecutionGraphExecutionNodeResult | undefined,
): Record<string, any> | undefined {
  if (!node) return undefined;
  return {
    _code:
      typeof node._error?._code === "string"
        ? node._error._code
        : "E_XVIBE_EXECUTION_GRAPH_NODE_FAILED",
    _stage:
      typeof node._error?._stage === "string"
        ? node._error._stage
        : node._id,
    _message:
      typeof node._error?._message === "string"
        ? node._error._message
        : `Execution graph node failed: ${node._id}`,
    _node: node_ref(node),
    ...(node._error ? { _details: node._error } : {}),
  };
}

function structured_node_error(input: {
  _node: ExecutionGraphNode;
  _error: Record<string, any>;
}): Record<string, any> {
  const code =
    typeof input._error._code === "string" && input._error._code.trim().length > 0
      ? input._error._code
      : "E_XVIBE_EXECUTION_GRAPH_NODE_FAILED";
  const stage =
    typeof input._error._stage === "string" && input._error._stage.trim().length > 0
      ? input._error._stage
      : input._node._id;
  const message =
    typeof input._error._message === "string" && input._error._message.trim().length > 0
      ? input._error._message
      : `Execution graph node failed: ${input._node._id}`;

  return {
    _code: code,
    _stage: stage,
    _message: message,
    _node_id: input._node._id,
    _artifact_type: input._node._artifact_type,
    _artifact_id: input._node._artifact_id,
    _recoverable: true,
    _details: input._error,
  };
}

function graph_outcome(nodes: ExecutionGraphExecutionNodeResult[]) {
  const all_nodes = collect_result_nodes(nodes);
  const failed = first_failed_node(nodes);
  const missing_artifacts = all_nodes.filter((node) =>
    node._status === "failed" ||
    (node._required === true && node._status === "skipped")
  );

  return {
    _completed_nodes: all_nodes
      .filter((node) => node._status === "created")
      .map(node_ref),
    _skipped_existing_nodes: all_nodes
      .filter((node) => node._status === "existing")
      .map(node_ref),
    ...(failed
      ? {
        _failed_node: {
          ...node_ref(failed),
          ...(failed._error ? { _error: failed._error } : {}),
        },
      }
      : {}),
    _missing_artifacts: missing_artifacts.map(node_ref),
    ...(failed ? { _error: graph_error_for_failed_node(failed) } : {}),
  };
}

function error_payload(error: unknown): Record<string, any> {
  if (_xu.is_plain_object(error)) {
    return error as Record<string, any>;
  }

  if (error instanceof Error) {
    return {
      _message: error.message,
    };
  }

  return {
    _message: String(error),
  };
}

function collect_client_graph_nodes(
  value: unknown,
  collected: Record<string, any>[] = [],
): Record<string, any>[] {
  if (!_xu.is_plain_object(value)) {
    return collected;
  }

  if (Array.isArray(value._nodes)) {
    for (const node of value._nodes) {
      collect_client_graph_nodes(node, collected);
    }
  } else {
    collected.push(value);
  }

  if (Array.isArray(value._children)) {
    for (const child of value._children) {
      collect_client_graph_nodes(child, collected);
    }
  }

  return collected;
}

function execution_request_fields(input: {
  _params: Record<string, any>;
  _entity_name: string;
}) {
  const request_fields = normalizeExecutionGraphFields(input._params._fields);
  if (request_fields.length > 0) {
    return request_fields;
  }

  const client_graph = input._params._execution_graph;
  if (!_xu.is_plain_object(client_graph)) {
    return [];
  }

  for (const node of collect_client_graph_nodes(client_graph)) {
    if (
      node._artifact_type !== "entity" ||
      node._artifact_id !== input._entity_name
    ) {
      continue;
    }

    const graph_fields = normalizeExecutionGraphFields(node._fields);
    if (graph_fields.length > 0) {
      return graph_fields;
    }
  }

  return [];
}

function normalize_entity_id(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "_")
    .replace(/_+/gu, "_")
    .replace(/^_+|_+$/gu, "");
}

export class ExecutionGraphExecutor {
  private readonly planner: ExecutionGraphPlanner;
  private readonly artifact_executor: ArtifactExecutor;
  private readonly capability_registry: CapabilityRegistry;
  private readonly artifact_resolver: ArtifactResolver;

  constructor(
    planner = new ExecutionGraphPlanner(),
    artifact_executor = new ArtifactExecutor(),
    capability_registry = new CapabilityRegistry(),
    artifact_resolver = new ArtifactResolver(),
  ) {
    this.planner = planner;
    this.artifact_executor = artifact_executor;
    this.capability_registry = capability_registry;
    this.artifact_resolver = artifact_resolver;
  }

  private skipNodeWithChildren(
    node: ExecutionGraphNode,
    reason: string,
  ): ExecutionGraphExecutionNodeResult {
    const result: ExecutionGraphExecutionNodeResult = {
      _id: node._id,
      _artifact_type: node._artifact_type,
      _artifact_id: node._artifact_id,
      _required: node._required,
      _status: "skipped",
      _reason: reason,
      ...(node._children?.length
        ? {
            _children: node._children.map((child) =>
              this.skipNodeWithChildren(child, reason),
            ),
          }
        : {}),
    };
    _xlog.log("[xvibe] execution graph node skipped", result);
    return result;
  }

  private async executeChildren(input: {
    _nodes: ExecutionGraphNode[];
    _entity_name: string;
    _app_id: string;
    _env: string;
    _hooks?: ExecutionGraphExecutorApplyHooks;
  }): Promise<{
    _results: ExecutionGraphExecutionNodeResult[];
    _stop_required: boolean;
  }> {
    const results: ExecutionGraphExecutionNodeResult[] = [];
    const ordered_nodes = nodes_in_dependency_order(input._nodes);

    for (const node of ordered_nodes) {
      const outcome = await this.executeNode({
        _node: node,
        _entity_name: input._entity_name,
        _app_id: input._app_id,
        _env: input._env,
        _hooks: input._hooks,
      });
      results.push(outcome._result);
      await input._hooks?._on_node_result?.(outcome._result);
      if (outcome._stop_required) {
        return {
          _results: results,
          _stop_required: true,
        };
      }
    }

    return {
      _results: results,
      _stop_required: false,
    };
  }

  private async attachChildResults(input: {
    _result: ExecutionGraphExecutionNodeResult;
    _node: ExecutionGraphNode;
    _entity_name: string;
    _app_id: string;
    _env: string;
    _hooks?: ExecutionGraphExecutorApplyHooks;
  }): Promise<ExecutionGraphNodeExecutionOutcome> {
    if (!input._node._children?.length) {
      return {
        _result: input._result,
        _stop_required: false,
      };
    }

    const children = await this.executeChildren({
      _nodes: input._node._children,
      _entity_name: input._entity_name,
      _app_id: input._app_id,
      _env: input._env,
      _hooks: input._hooks,
    });
    input._result._children = children._results;

    return {
      _result: input._result,
      _stop_required: children._stop_required,
    };
  }

  private async executeNode(input: {
    _node: ExecutionGraphNode;
    _entity_name: string;
    _app_id: string;
    _env: string;
    _hooks?: ExecutionGraphExecutorApplyHooks;
  }): Promise<ExecutionGraphNodeExecutionOutcome> {
    const node = input._node;

    if (node._exists) {
      const result: ExecutionGraphExecutionNodeResult = {
        _id: node._id,
        _artifact_type: node._artifact_type,
        _artifact_id: node._artifact_id,
        _required: node._required,
        _status: "existing",
      };
      _xlog.log("[xvibe] execution graph node existing", result);
      return this.attachChildResults({
        _result: result,
        _node: node,
        _entity_name: input._entity_name,
        _app_id: input._app_id,
        _env: input._env,
        _hooks: input._hooks,
      });
    }

    const capability = this.capability_registry.lookupCapability(
      node._artifact_type,
    );
    if (!capability?._supported) {
      const result: ExecutionGraphExecutionNodeResult = {
        _id: node._id,
        _artifact_type: node._artifact_type,
        _artifact_id: node._artifact_id,
        _required: node._required,
        _status: "skipped",
        _reason: "unsupported_artifact_type",
      };
      _xlog.log("[xvibe] execution graph node skipped", result);
      return this.attachChildResults({
        _result: result,
        _node: node,
        _entity_name: input._entity_name,
        _app_id: input._app_id,
        _env: input._env,
        _hooks: input._hooks,
      });
    }

    const artifact_request = this.capability_registry.buildArtifactRequest({
      _capability: capability._id,
      _node: node,
      _entity_name: input._entity_name,
    });
    if (node._artifact_type === "entity") {
      _xlog.log("[xvibe] executor forwarding fields", {
        _node_id: node._id,
        _entity_name: input._entity_name,
        _fields: artifact_request?._artifact_request?._fields ?? [],
      });
    }
    if (!artifact_request) {
      const result: ExecutionGraphExecutionNodeResult = {
        _id: node._id,
        _artifact_type: node._artifact_type,
        _artifact_id: node._artifact_id,
        _required: node._required,
        _status: "skipped",
        _reason: "unsupported_artifact_type",
      };
      _xlog.log("[xvibe] execution graph node skipped", result);
      return this.attachChildResults({
        _result: result,
        _node: node,
        _entity_name: input._entity_name,
        _app_id: input._app_id,
        _env: input._env,
        _hooks: input._hooks,
      });
    }

    let artifact_result: unknown;
    try {
      artifact_result = await this.artifact_executor.apply({
        _params: {
          _app_id: input._app_id,
          _env: input._env,
          ...artifact_request,
        },
      } as any);
    } catch (error) {
      artifact_result = {
        _ok: false,
        _error: {
          _code: "E_XVIBE_EXECUTION_GRAPH_NODE_EXCEPTION",
          _stage: node._id,
          _message:
            error instanceof Error
              ? error.message
              : `Execution graph node threw: ${String(error)}`,
          _recoverable: true,
          _details: error_payload(error),
        },
      };
    }

    if (_xu.is_plain_object(artifact_result) && artifact_result._ok === true) {
      const result: ExecutionGraphExecutionNodeResult = {
        _id: node._id,
        _artifact_type: node._artifact_type,
        _artifact_id: node._artifact_id,
        _required: node._required,
        _status: "created",
        _result: artifact_result as Record<string, any>,
      };
      _xlog.log("[xvibe] execution graph node created", {
        _id: result._id,
        _artifact_type: result._artifact_type,
        _artifact_id: result._artifact_id,
      });
      return this.attachChildResults({
        _result: result,
        _node: node,
        _entity_name: input._entity_name,
        _app_id: input._app_id,
        _env: input._env,
        _hooks: input._hooks,
      });
    }

    const result: ExecutionGraphExecutionNodeResult = {
      _id: node._id,
      _artifact_type: node._artifact_type,
      _artifact_id: node._artifact_id,
      _required: node._required,
      _status: "failed",
      _reason: "artifact_request_failed",
      _error: structured_node_error({
        _node: node,
        _error: error_payload(
          _xu.is_plain_object(artifact_result)
            ? artifact_result._error ?? artifact_result
            : artifact_result,
        ),
      }),
    };
    if (node._children?.length) {
      result._children = node._children.map((child) =>
        this.skipNodeWithChildren(child, "parent_failed"),
      );
    }
    _xlog.error("[xvibe] execution graph node failed", {
      _node_id: result._id,
      _artifact_type: result._artifact_type,
      _artifact_id: result._artifact_id,
      _required: result._required,
      _error: result._error,
    });

    return {
      _result: result,
      _stop_required: node._required,
    };
  }

  private async verifyEntitySchema(input: {
    _app_id: string;
    _env: string;
    _entity_name: string;
    _fields: ReturnType<typeof normalizeExecutionGraphFields>;
  }): Promise<ExecutionGraphExecutionNodeResult | null> {
    if (input._fields.length === 0) return null;

    const entity = await this.artifact_resolver.getEntity(
      input._app_id,
      input._env,
      input._entity_name,
    );
    const schema = _xu.is_plain_object(entity) && _xu.is_plain_object(entity._schema)
      ? entity._schema as Record<string, any>
      : undefined;
    const missing_fields = input._fields
      .map((field) => ({
        _field_id: executionGraphFieldId(field),
        _field: field,
      }))
      .filter((item) => {
        const descriptor = schema?.[item._field_id];
        return !_xu.is_plain_object(descriptor) ||
          descriptor._type !== item._field._type ||
          (item._field._required !== undefined &&
            descriptor._required !== item._field._required) ||
          (Object.prototype.hasOwnProperty.call(item._field, "_default") &&
            JSON.stringify(descriptor._default) !== JSON.stringify(item._field._default)) ||
          (item._field._options !== undefined &&
            JSON.stringify(descriptor._options) !== JSON.stringify(item._field._options));
      })
      .map((item) => item._field_id);
    const canonical_id = _xu.is_plain_object(entity)
      ? normalize_entity_id(entity._id)
      : "";

    if (canonical_id === input._entity_name && missing_fields.length === 0) {
      return null;
    }

    const result: ExecutionGraphExecutionNodeResult = {
      _id: "entity-schema-verification",
      _artifact_type: "entity",
      _artifact_id: input._entity_name,
      _required: true,
      _status: "failed",
      _reason: "schema_verification_failed",
      _error: {
        _code: "E_XVIBE_EXECUTION_GRAPH_VERIFICATION_FAILED",
        _stage: "entity-schema-verification",
        _message: "Entity schema verification failed.",
        _entity_name: input._entity_name,
        _canonical_id: canonical_id,
        _missing_fields: missing_fields,
      },
    };
    _xlog.log("[xvibe] execution graph entity schema verification failed", result);
    return result;
  }

  private async verifyCrudArtifacts(input: {
    _app_id: string;
    _env: string;
    _entity_name: string;
  }): Promise<ExecutionGraphExecutionNodeResult | null> {
    const required_artifacts = [
      { _artifact_type: "flow" as const, _artifact_id: `create-${input._entity_name}` },
      { _artifact_type: "flow" as const, _artifact_id: `update-${input._entity_name}` },
      { _artifact_type: "flow" as const, _artifact_id: `delete-${input._entity_name}` },
      { _artifact_type: "form" as const, _artifact_id: `create-${input._entity_name}` },
      { _artifact_type: "table" as const, _artifact_id: `${input._entity_name}-list` },
    ];
    const missing: Array<{ _artifact_type: ExecutionGraphArtifactType; _artifact_id: string }> = [];

    for (const artifact of required_artifacts) {
      const exists = artifact._artifact_type === "flow"
        ? await this.artifact_resolver.flowExists(
          input._app_id,
          input._env,
          artifact._artifact_id,
        )
        : await this.artifact_resolver.viewExists(
          input._app_id,
          input._env,
          artifact._artifact_id,
        );
      if (!exists) missing.push(artifact);
    }

    if (missing.length === 0) return null;

    const result: ExecutionGraphExecutionNodeResult = {
      _id: "crud-artifact-verification",
      _artifact_type: "table",
      _artifact_id: `${input._entity_name}-list`,
      _required: true,
      _status: "failed",
      _reason: "crud_artifact_verification_failed",
      _error: {
        _code: "E_XVIBE_EXECUTION_GRAPH_VERIFICATION_FAILED",
        _stage: "crud-artifact-verification",
        _message: "CRUD artifact verification failed.",
        _missing_artifacts: missing,
      },
    };
    _xlog.error("[xvibe] execution graph CRUD artifact verification failed", result);
    return result;
  }

  async apply(
    xcmd: XCommand,
    hooks?: ExecutionGraphExecutorApplyHooks,
  ): Promise<ExecutionGraphExecutorApplyResult> {
    const params = _xu.is_plain_object(xcmd?._params) ? xcmd._params : {};

    _xlog.log("[xvibe] execution graph execute received", {
      _graph_type: params._graph_type,
      _entity_name: params._entity_name,
      _client_graph_provided: _xu.is_plain_object(params._execution_graph),
    });

    if (params._graph_type !== "crud") {
      return error_result("_graph_type must be crud", {
        _graph_type: params._graph_type,
      });
    }

    if (typeof params._app_id !== "string" || params._app_id.trim().length === 0) {
      return error_result("_app_id must be a non-empty string");
    }

    if (typeof params._env !== "string" || params._env.trim().length === 0) {
      return error_result("_env must be a non-empty string");
    }

    if (
      typeof params._entity_name !== "string" ||
      params._entity_name.trim().length === 0
    ) {
      return error_result("_entity_name must be a non-empty string");
    }

    const entity_name = normalize_entity_id(params._entity_name);
    if (!entity_name) {
      return error_result("_entity_name must normalize to a non-empty id");
    }
    const fields = execution_request_fields({
      _params: params,
      _entity_name: entity_name,
    });

    const graph = await this.planner.planCrud({
      _app_id: params._app_id.trim(),
      _env: params._env.trim(),
      _entity_name: entity_name,
      _fields: fields,
    });

    const results: ExecutionGraphExecutionNodeResult[] = [];
    const ordered_nodes = nodes_in_dependency_order(graph._nodes);

    for (const node of ordered_nodes) {
      const outcome = await this.executeNode({
        _node: node,
        _entity_name: entity_name,
        _app_id: params._app_id.trim(),
        _env: params._env.trim(),
        _hooks: hooks,
      });
      results.push(outcome._result);
      await hooks?._on_node_result?.(outcome._result);
      if (outcome._stop_required) {
        break;
      }
    }

    const verification_result = await this.verifyEntitySchema({
      _app_id: params._app_id.trim(),
      _env: params._env.trim(),
      _entity_name: entity_name,
      _fields: fields,
    });
    if (verification_result) {
      results.push(verification_result);
    }
    const crud_verification_result = await this.verifyCrudArtifacts({
      _app_id: params._app_id.trim(),
      _env: params._env.trim(),
      _entity_name: entity_name,
    });
    if (crud_verification_result) {
      results.push(crud_verification_result);
    }

    const summary = summarize_nodes(results);
    const outcome = graph_outcome(results);

    const response: ExecutionGraphExecutionResult = {
      _ok: true,
      _status: summary._failed === 0 ? "completed" : "partial_failed",
      _graph_type: "crud",
      _entity_name: entity_name,
      _nodes: results,
      ...outcome,
      _summary: summary,
    };

    _xlog.log("[xvibe] execution graph execution completed", {
      _graph_type: response._graph_type,
      _entity_name: response._entity_name,
      _status: response._status,
      ...(response._failed_node
        ? {
          _failed_node_id: response._failed_node._id,
          _failed_artifact_type: response._failed_node._artifact_type,
          _failed_artifact_id: response._failed_node._artifact_id,
        }
        : {}),
      _missing_artifacts: response._missing_artifacts,
      ...response._summary,
    });

    return response;
  }
}
