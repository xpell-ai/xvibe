import { _x, _xlog, _xu } from "@xpell/core";
import {
  ExecutionGraphPlanner,
  normalizeExecutionGraphFields,
  type ExecutionGraphFieldDescriptor,
} from "../ExecutionGraph/ExecutionGraphPlanner.js";
import type {
  XVibeIntentEngineRequest,
  XVibeIntentResult,
} from "../XVibeTypes.js";
import { resolve_guide_semantic_artifact } from "../Guide/GuideActionResolver.js";
import {
  is_plan_aware_crud_recommendation_prompt,
  recommend_plan_aware_crud,
} from "../Guide/PlanAwareCrudRecommendation.js";
import { xvibe_request_has_known_view_target } from "./IntentArbitration.js";
import type { XVibeIntentProcessor } from "./XVibeIntentProcessor.js";

const ENTITY_CRUD_PATTERN =
  /^\s*(?:create|build|generate)\s+([\s\S]+?)\s+crud(?:\s*(?::|\bwith\b|\bhaving\b)\s*([\s\S]*))?\s*[.!?]?\s*$/iu;
const CRUD_FOR_ENTITY_PATTERN =
  /^\s*create\s+crud\s+for\s+([\s\S]+?)(?:\s*(?::|\bwith\b|\bhaving\b)\s*([\s\S]*))?\s*[.!?]?\s*$/iu;
const CRUD_OPERATIONS_FOR_ENTITY_PATTERN =
  /^\s*create\s+crud\s+operations\s+for\s+([\s\S]+?)\s+records(?:\s*(?::|\bwith\b|\bhaving\b)\s*([\s\S]*))?\s*[.!?]?\s*$/iu;
const FIELD_ITEM_PATTERN = /[\n,]+/u;
const DEFAULT_SUGGESTION_FALLBACK_FIELDS = ["name", "description", "status"];
const PRODUCT_SUGGESTION_FALLBACK_FIELDS = [
  "name",
  "description",
  "price",
  "category",
  "stock",
  "status",
];
const MAX_SUGGESTED_FIELDS = 8;
const MANAGED_FIELD_NAMES = new Set([
  "_id",
  "id",
  "created_at",
  "updated_at",
  "_created_at",
  "_updated_at",
]);
const crud_field_suggestion_cache = new Map<
  string,
  ExecutionGraphFieldDescriptor[]
>();

function normalize_request_id(value: string): string | null {
  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "_")
    .replace(/_+/gu, "_")
    .replace(/^_+|_+$/gu, "");
  return normalized || null;
}

function extract_field_descriptors(
  raw_fields: string | undefined,
): ExecutionGraphFieldDescriptor[] {
  if (!raw_fields?.trim()) {
    return [];
  }

  return normalizeExecutionGraphFields(
    raw_fields
      .split(FIELD_ITEM_PATTERN)
      .map((field) => field.trim())
      .filter((field) => field.length > 0),
  );
}

function normalize_entity_prefix_candidates(entity_name: string): string[] {
  const normalized = entity_name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
  const without_numeric_suffix = normalized.replace(/\d+$/u, "");
  return [...new Set([normalized, without_numeric_suffix])].filter(
    (candidate) => candidate.length > 0,
  );
}

function remove_entity_prefix(
  field_name: string,
  entity_name: string,
): string {
  for (const prefix of normalize_entity_prefix_candidates(entity_name)) {
    const prefix_with_separator = `${prefix}_`;
    if (field_name.startsWith(prefix_with_separator)) {
      return field_name.slice(prefix_with_separator.length);
    }
  }

  return field_name;
}

function is_disallowed_suggested_field(field_name: string): boolean {
  return MANAGED_FIELD_NAMES.has(field_name) || field_name.endsWith("_id");
}

function normalize_suggested_field_name(
  value: unknown,
  entity_name: string,
): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const raw_normalized = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/_+/g, "_");
  if (is_disallowed_suggested_field(raw_normalized)) {
    return null;
  }

  const normalized = remove_entity_prefix(
    value
      .trim()
      .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_+|_+$/g, ""),
    entity_name,
  );

  if (!normalized || is_disallowed_suggested_field(normalized)) {
    return null;
  }

  return normalized;
}

function normalize_suggested_fields(
  values: unknown,
  entity_name: string,
): ExecutionGraphFieldDescriptor[] {
  const raw_values = Array.isArray(values) ? values : [];
  const fields: ExecutionGraphFieldDescriptor[] = [];
  const seen = new Set<string>();

  for (const value of raw_values) {
    const raw_name =
      typeof value === "string"
        ? value
        : _xu.is_plain_object(value)
          ? value._name ?? value.name ?? value._field ?? value.field
          : null;
    const field_name = normalize_suggested_field_name(raw_name, entity_name);
    if (!field_name || seen.has(field_name)) {
      continue;
    }

    seen.add(field_name);
    const descriptor = normalizeExecutionGraphFields([field_name])[0];
    if (descriptor) {
      fields.push(descriptor);
    }
    if (fields.length >= MAX_SUGGESTED_FIELDS) {
      break;
    }
  }

  return fields;
}

function read_xai_suggestion_fields(
  value: unknown,
  entity_name: string,
): ExecutionGraphFieldDescriptor[] {
  const result = _xu.is_plain_object(value) ? value._result ?? value : value;
  const object_payload =
    _xu.is_plain_object(result) && _xu.is_plain_object(result._object)
      ? result._object
      : result;

  if (_xu.is_plain_object(object_payload)) {
    const direct_fields =
      object_payload._fields ??
      object_payload.fields ??
      object_payload.suggested_fields ??
      object_payload._suggested_fields;
    const direct_result = normalize_suggested_fields(
      direct_fields,
      entity_name,
    );
    if (direct_result.length > 0) {
      return direct_result;
    }
  }

  const text =
    _xu.is_plain_object(result) && typeof result._text === "string"
      ? result._text
      : typeof result === "string"
        ? result
        : null;
  if (!text) {
    return [];
  }

  const parsed = _xu.safe_json_parse(text, null);
  if (_xu.is_plain_object(parsed)) {
    return read_xai_suggestion_fields(parsed, entity_name);
  }

  return normalize_suggested_fields(text.split(FIELD_ITEM_PATTERN), entity_name);
}

function fallback_suggested_fields(entity_name: string): string[] {
  if (entity_name.startsWith("product")) {
    return PRODUCT_SUGGESTION_FALLBACK_FIELDS;
  }

  return DEFAULT_SUGGESTION_FALLBACK_FIELDS;
}

async function suggest_crud_fields(
  entity_name: string,
): Promise<ExecutionGraphFieldDescriptor[]> {
  const cached = crud_field_suggestion_cache.get(entity_name);
  if (cached) {
    _xlog.log("[xvibe] crud field suggestion cache hit", {
      _entity_name: entity_name,
    });
    return cached.map((field) => ({ ...field }));
  }

  try {
    const xai_response = await _x.execute({
      _module: "xai",
      _op: "generate",
      _params: {
        _task: "crud-field-suggestion",
        _capability: "json",
        _prompt:
          `Suggest minimal CRUD starter fields for entity '${entity_name}'. ` +
          `Return JSON only as {"_fields":["field_name"]}. Include at most ${MAX_SUGGESTED_FIELDS} fields. ` +
          "Use snake_case lowercase field ids only. Prefer user-facing application fields. " +
          "Do not include entity-prefixed fields. Do not include id fields, *_id fields, created_at, or updated_at.",
        response_format: {
          type: "json_object",
        },
      },
    } as any);

    if (xai_response?._ok) {
      const xai_fields = read_xai_suggestion_fields(xai_response, entity_name);
      if (xai_fields.length > 0) {
        crud_field_suggestion_cache.set(
          entity_name,
          xai_fields.map((field) => ({ ...field })),
        );
        _xlog.log("[xvibe] crud field suggestion xai received", {
          _entity_name: entity_name,
          _fields: xai_fields,
        });
        return xai_fields;
      }
    }
  } catch (error) {
    _xlog.log("[xvibe] crud field suggestion xai unavailable", {
      _entity_name: entity_name,
      _error: error instanceof Error ? error.message : String(error),
    });
  }

  const fallback_fields = normalize_suggested_fields(
    fallback_suggested_fields(entity_name),
    entity_name,
  );
  crud_field_suggestion_cache.set(
    entity_name,
    fallback_fields.map((field) => ({ ...field })),
  );
  _xlog.log("[xvibe] crud field suggestion fallback used", {
    _entity_name: entity_name,
    _fields: fallback_fields,
  });
  return fallback_fields;
}

export class CrudProcessor implements XVibeIntentProcessor {
  private readonly execution_graph_planner: ExecutionGraphPlanner;
  private diagnostic_reason = "crud_processor_no_match";

  constructor(execution_graph_planner = new ExecutionGraphPlanner()) {
    this.execution_graph_planner = execution_graph_planner;
  }

  async analyze(
    request: XVibeIntentEngineRequest,
  ): Promise<XVibeIntentResult | null> {
    const message = request._message.trim();
    if (!message) {
      return this.skip("empty_message");
    }

    const guide_recommendation =
      request._runtime_context._guide_active_recommendation;
    if (
      guide_recommendation?._type === "crud" &&
      _xu.normalize_prompt(guide_recommendation._action?._prompt) ===
        _xu.normalize_prompt(message) &&
      guide_recommendation._action?._requirement
    ) {
      if (
        guide_recommendation._action._artifact_type === "execution-graph" &&
        _xu.is_plain_object(guide_recommendation._action._artifact_request)
      ) {
        const current_recommendation = recommend_plan_aware_crud({
          _project_memory: request._runtime_context._project_memory,
          _runtime_assets: request._runtime_context._runtime_assets,
          _available_artifacts: request._runtime_context._available_artifacts,
          _app_id: request._runtime_context._app_id,
          _env: request._runtime_context._env,
        });
        const requested_entity =
          normalize_request_id(
            guide_recommendation._action._requirement._entity_id ??
              guide_recommendation._action._requirement._entity_name ??
              guide_recommendation._action._artifact_request._entity_name,
          ) || "";
        const current_entity_available =
          current_recommendation._ok &&
          current_recommendation._status === "recommended" &&
          current_recommendation._recommendations.some((candidate) =>
            candidate._entity_id === requested_entity
          );
        if (!current_entity_available) {
          this.diagnostic_reason = "guide_crud_plan_context_unavailable";
          return {
            _message_type: "question",
            _execution_level: "deterministic",
            _should_mutate: false,
            _confidence: 1,
            _reason:
              current_recommendation._ok
                ? current_recommendation._status
                : current_recommendation._reason,
            _artifact_type: "project-plan",
            _artifact_request: {
              _operation: "confirmation-required",
              _status:
                current_recommendation._ok
                  ? current_recommendation._status
                  : current_recommendation._status,
              ...(!current_recommendation._ok
                ? {
                  _reason: current_recommendation._reason,
                  _message: current_recommendation._message,
                  ...(current_recommendation._blockers?.length
                    ? { _blockers: current_recommendation._blockers }
                    : {}),
                }
                : {}),
            },
            _actions: [],
          };
        }

        this.diagnostic_reason = "crud_processor_guide_execution_graph";
        _xlog.log("[xvibe] guide crud execution graph returned", {
          _entity_name:
            guide_recommendation._action._artifact_request._entity_name,
          _operation:
            guide_recommendation._action._artifact_request._operation,
        });

        return {
          _message_type: "plan",
          _execution_level: "artifact",
          _should_mutate: true,
          _confidence: guide_recommendation._action._confidence ?? 0.9,
          _reason: "Create Guide-resolved CRUD execution plan.",
          _artifact_type: "execution-graph",
          _artifact_request: guide_recommendation._action._artifact_request,
          _actions: [
            {
              _id: "execute-crud",
              _title: guide_recommendation._title,
              _description: guide_recommendation._reason,
              _action_type: "module-op",
              _status: "suggested",
              ...(guide_recommendation._action._execution_payload
                ? { _execution_payload: guide_recommendation._action._execution_payload }
                : {}),
              _executable: Boolean(guide_recommendation._action._execution_payload),
              _requires_approval: true,
              _confidence: guide_recommendation._action._confidence ?? 0.9,
            },
          ],
        };
      }

      const artifact = resolve_guide_semantic_artifact({
        _requirement_type: "crud",
        _item_id: guide_recommendation._action._requirement._id,
        _item_title: guide_recommendation._action._requirement._title,
        _project_memory: request._runtime_context._project_memory,
      });
      const entity_name = artifact._entity_name || artifact._id;
      if (!entity_name) {
        return this.skip("guide_crud_artifact_unresolved");
      }

      const suggested_fields = await suggest_crud_fields(entity_name);
      this.diagnostic_reason = "crud_processor_field_suggestion";
      _xlog.log("[xvibe] guide crud field suggestion returned", {
        _entity_name: entity_name,
        _fields: suggested_fields,
      });

      return {
        _message_type: "generate",
        _execution_level: "artifact",
        _should_mutate: true,
        _confidence: artifact._confidence,
        _reason: "Suggest Guide-resolved CRUD fields before generating artifacts.",
        _artifact_type: "crud-field-suggestion",
        _artifact_request: {
          _operation: "suggest-fields",
          _entity_name: entity_name,
          _fields: suggested_fields,
        },
        _actions: [],
      };
    }

    if (is_plan_aware_crud_recommendation_prompt(message)) {
      const recommendation = recommend_plan_aware_crud({
        _project_memory: request._runtime_context._project_memory,
        _runtime_assets: request._runtime_context._runtime_assets,
        _available_artifacts: request._runtime_context._available_artifacts,
        _app_id: request._runtime_context._app_id,
        _env: request._runtime_context._env,
      });

      if (!recommendation._ok) {
        this.diagnostic_reason = "crud_recommendation_planning_required";
        _xlog.log("[xvibe] crud recommendation planning required", {
          _reason: recommendation._reason,
          _blockers: recommendation._blockers ?? [],
        });
        return {
          _message_type: "question",
          _execution_level: "deterministic",
          _should_mutate: false,
          _confidence: 1,
          _reason: recommendation._reason,
          _artifact_type: "project-plan",
          _artifact_request: {
            _operation: "confirmation-required",
            _status: recommendation._status,
            _reason: recommendation._reason,
            _message: recommendation._message,
            ...(recommendation._blockers?.length
              ? { _blockers: recommendation._blockers }
              : {}),
          },
          _actions: [],
        };
      }

      if (recommendation._status === "foundation-exists") {
        this.diagnostic_reason = "crud_recommendation_foundation_exists";
        _xlog.log("[xvibe] crud recommendation foundation exists", {
          _existing_entities: recommendation._existing_entities,
        });
        return {
          _message_type: "question",
          _execution_level: "deterministic",
          _should_mutate: false,
          _confidence: 1,
          _reason: "CRUD foundation already exists or no CRUD foundation is required.",
          _artifact_type: "execution-graph",
          _artifact_request: {
            _operation: "recommend",
            _graph_type: "crud",
            _status: recommendation._status,
            _message: recommendation._message,
            _existing_entities: recommendation._existing_entities,
            _recommendations: [],
          },
          _actions: [],
        };
      }

      this.diagnostic_reason = "crud_recommendation_plan_aware";
      _xlog.log("[xvibe] plan-aware crud recommendation returned", {
        _primary_entity: recommendation._primary._entity_name,
        _candidate_count: recommendation._recommendations.length,
      });
      return {
        _message_type: "question",
        _execution_level: "deterministic",
        _should_mutate: false,
        _confidence: recommendation._primary._confidence,
        _reason: recommendation._primary._reason,
        _artifact_type: "execution-graph",
        _artifact_request: {
          _operation: "recommend",
          _graph_type: "crud",
          _status: recommendation._status,
          _primary: recommendation._primary,
          _recommendations: recommendation._recommendations,
        },
        _actions: recommendation._recommendations.map((candidate) => ({
          _id: `execute-${candidate._entity_id}-crud`,
          _title: candidate._title,
          _description: candidate._explanation,
          _action_type: "module-op",
          _status: "suggested",
          _execution_payload: candidate._execution_payload,
          _expected_artifacts: candidate._expected_artifacts,
          _expected_created_artifacts: candidate._expected_artifacts,
          _recommendation_expected_artifacts: candidate._expected_artifacts,
          _executable: true,
          _requires_approval: true,
          _confidence: candidate._confidence,
          _reason: candidate._reason,
        })),
      };
    }

    const crud_operations_for_match =
      CRUD_OPERATIONS_FOR_ENTITY_PATTERN.exec(message);
    const crud_for_match = crud_operations_for_match
      ? null
      : CRUD_FOR_ENTITY_PATTERN.exec(message);
    const entity_crud_match = crud_for_match
      ? null
      : ENTITY_CRUD_PATTERN.exec(message);
    const raw_entity_name =
      crud_operations_for_match?.[1]?.trim() ??
      crud_for_match?.[1]?.trim() ??
      entity_crud_match?.[1]?.trim();
    const fields = extract_field_descriptors(
      crud_operations_for_match?.[2] ??
        crud_for_match?.[2] ??
        entity_crud_match?.[2],
    );
    if (!raw_entity_name) {
      return this.skip("crud_create_pattern_no_match");
    }

    if (xvibe_request_has_known_view_target(request, raw_entity_name)) {
      return this.skip("target_resolves_to_view");
    }

    const entity_name = normalize_request_id(raw_entity_name);
    if (!entity_name) {
      return this.skip("invalid_entity_name");
    }

    if (fields.length === 0) {
      const suggested_fields = await suggest_crud_fields(entity_name);
      this.diagnostic_reason = "crud_processor_field_suggestion";
      _xlog.log("[xvibe] crud field suggestion returned", {
        _entity_name: entity_name,
        _fields: suggested_fields,
      });

      return {
        _message_type: "generate",
        _execution_level: "artifact",
        _should_mutate: true,
        _confidence: 1,
        _reason: "Suggest CRUD fields before generating artifacts.",
        _artifact_type: "crud-field-suggestion",
        _artifact_request: {
          _operation: "suggest-fields",
          _entity_name: entity_name,
          _fields: suggested_fields,
        },
        _actions: [],
      };
    }

    const execution_graph =
      await this.execution_graph_planner.planCrud({
        _app_id: request._runtime_context._app_id,
        _env: request._runtime_context._env,
        _entity_name: entity_name,
        _fields: fields,
      });

    this.diagnostic_reason = "crud_processor_matched";
    if (fields.length > 0) {
      _xlog.log("[xvibe] crud fields parsed", {
        _entity_name: entity_name,
        _fields: fields,
      });
    }
    _xlog.log("[xvibe] crud processor matched", {
      _entity_name: entity_name,
    });

    return {
      _message_type: "plan",
      _execution_level: "artifact",
      _should_mutate: true,
      _confidence: 1,
      _reason: "Create CRUD execution plan.",
      _artifact_type: "execution-graph",
      _artifact_request: {
        _operation: "plan",
        _graph_type: "crud",
        _entity_name: entity_name,
        ...(fields.length > 0 ? { _fields: fields } : {}),
        _execution_graph: execution_graph,
      },
      _actions: [],
    };
  }

  _diagnostic_reason(): string | undefined {
    return this.diagnostic_reason;
  }

  private skip(reason: string): null {
    this.diagnostic_reason = reason;
    return null;
  }
}
