import { _xu } from "@xpell/core";
import {
  normalize_xvibe_project_memory_semantic_generation_plan,
  type XVibeSemanticGenerationPlan,
} from "../InitialPlanningGenerationHandoff.js";
import { normalizeExecutionGraphFields } from "../ExecutionGraph/ExecutionGraphPlanner.js";
import { CapabilityRegistry } from "../ExecutionGraph/CapabilityRegistry.js";
import {
  ExecutionRecipeLoader,
  substituteExecutionRecipeTemplate,
} from "../ExecutionGraph/ExecutionRecipes.js";
import type {
  XVibeGuideActionResolution,
  XVibeGuideRecommendation,
  XVibeRuntimeAssets,
} from "../XVibeTypes.js";
import {
  resolve_xvibe_guide_execution_state,
  XVIBE_GUIDE_CONFIRMATION_REQUIRED_MESSAGE,
} from "./GuideActivation.js";

export type PlanAwareCrudRecommendation = {
  _rank: number;
  _title: string;
  _explanation: string;
  _entity_id: string;
  _entity_name: string;
  _entity_title: string;
  _capability_id: "crud";
  _action_identifier: "xvibe.execute-execution-graph:crud";
  _artifact_type: "execution-graph";
  _artifact_request: Record<string, any>;
  _execution_payload: {
    _module: "xvibe";
    _op: "execute-execution-graph";
    _params: Record<string, any>;
  };
  _expected_artifacts: Array<{
    _artifact_type: "entity" | "flow" | "form" | "table" | "view";
    _artifact_id: string;
    _required: boolean;
  }>;
  _required_operations: {
    _create: string[];
    _read: string[];
    _update: string[];
    _delete: string[];
  };
  _confidence: number;
  _reason: string;
  _dependency_reason?: string;
  _missing_artifacts: string[];
  _existing_artifacts: string[];
};

export type PlanAwareCrudRecommendationResult =
  | {
    _ok: true;
    _status: "recommended";
    _recommendations: PlanAwareCrudRecommendation[];
    _primary: PlanAwareCrudRecommendation;
  }
  | {
    _ok: true;
    _status: "foundation-exists";
    _message: string;
    _existing_entities: string[];
  }
  | {
    _ok: false;
    _status: "planning-required";
    _reason: string;
    _message: string;
    _blockers?: string[];
  };

type EntityCandidate = {
  _entity: Record<string, any>;
  _entity_id: string;
  _entity_title: string;
  _fields: Array<{ _name: string }>;
  _ops: {
    _create: string[];
    _read: string[];
    _update: string[];
    _delete: string[];
  };
  _views: string[];
  _score: number;
  _reason_parts: string[];
  _dependency_reason?: string;
};

const CRUD_RECOMMENDATION_PATTERN =
  /^\s*(?:(?:suggest|recommend)\s+(?:the\s+|next\s+)?crud|which\s+crud\s+should\s+i\s+add|suggest\s+the\s+next\s+crud\s+capability)\s*[?!.]?\s*$/iu;

const LIFECYCLE_FLOW_PREFIXES = new Set([
  "archive",
  "complete",
  "favorite",
  "hide",
  "mark",
  "restore",
  "show",
  "unarchive",
  "uncomplete",
  "undeprecate",
]);

function read_string(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : undefined;
}

function normalize_id(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "_")
    .replace(/_+/gu, "_")
    .replace(/^_+|_+$/gu, "");
}

function title_case(value: string): string {
  return value
    .replace(/[_-]+/gu, " ")
    .split(" ")
    .filter(Boolean)
    .map((word) => {
      if (/^[A-Z0-9]{2,}$/u.test(word)) return word;
      if (!/[A-Za-z]/u.test(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

function lower_title(value: string): string {
  return value.trim().toLowerCase();
}

function plural_title(value: string): string {
  const lower = lower_title(value);
  if (!lower) return "records";
  if (/\bitems$/u.test(lower) || lower.endsWith("s")) return lower;
  if (lower.endsWith("y")) return `${lower.slice(0, -1)}ies`;
  return `${lower}s`;
}

function canonical_crud_prompt(input: {
  _entity_title: string;
  _fields: Array<{ _name: string }>;
}): string {
  const fields = input._fields
    .map((field) => field._name)
    .filter(Boolean);
  return fields.length > 0
    ? `Create ${input._entity_title} CRUD with fields: ${fields.join(", ")}.`
    : `Create ${input._entity_title} CRUD.`;
}

function singular_id(value: string): string {
  if (value.endsWith("ies") && value.length > 3) return `${value.slice(0, -3)}y`;
  if (value.endsWith("s") && value.length > 1) return value.slice(0, -1);
  return value;
}

function id_terms(value: string): Set<string> {
  const normalized = normalize_id(value);
  const singular = singular_id(normalized);
  return new Set([
    normalized,
    singular,
    `${singular}s`,
    normalized.replace(/_/gu, "-"),
    singular.replace(/_/gu, "-"),
    `${singular}s`.replace(/_/gu, "-"),
  ].filter(Boolean));
}

function id_matches_entity(value: string, entity_id: string): boolean {
  const normalized_value = normalize_id(value).replace(/-/gu, "_");
  const terms = id_terms(entity_id);
  for (const term of terms) {
    const normalized_term = term.replace(/-/gu, "_");
    if (
      normalized_value === normalized_term ||
      normalized_value.includes(normalized_term)
    ) {
      return true;
    }
  }
  return false;
}

function flow_operation(flow_id: string): "create" | "read" | "update" | "delete" | undefined {
  const normalized = normalize_id(flow_id);
  const prefix = normalized.split(/[_-]/u)[0] ?? "";
  if (LIFECYCLE_FLOW_PREFIXES.has(prefix)) return undefined;
  if (["add", "create", "log", "new", "record"].includes(prefix)) return "create";
  if (["edit", "rename", "update"].includes(prefix)) return "update";
  if (["delete", "remove"].includes(prefix)) return "delete";
  if (["find", "list", "load", "read", "search", "select", "view"].includes(prefix)) return "read";
  return undefined;
}

function object_array(value: unknown): Record<string, any>[] {
  return Array.isArray(value)
    ? value.filter((item): item is Record<string, any> => _xu.is_plain_object(item))
    : [];
}

function semantic_plan_from_memory(project_memory: unknown): XVibeSemanticGenerationPlan | undefined {
  const generation = normalize_xvibe_project_memory_semantic_generation_plan(project_memory);
  return generation?._ok ? generation._plan : undefined;
}

function normalized_runtime_ids(
  assets: Partial<XVibeRuntimeAssets> | null | undefined,
  key: "_entities" | "_flows" | "_views",
): Set<string> {
  const raw = Array.isArray(assets?.[key]) ? assets?.[key] ?? [] : [];
  return new Set(
    raw
      .map((item) =>
        typeof item === "string"
          ? normalize_id(item)
          : _xu.is_plain_object(item)
            ? normalize_id(read_string(item._id) ?? read_string((item as Record<string, unknown>).id) ?? "")
            : "",
      )
      .filter(Boolean),
  );
}

function equivalent_id_variants(value: string): Set<string> {
  const normalized = normalize_id(value);
  return new Set([
    normalized,
    normalized.replace(/-/gu, "_"),
    normalized.replace(/_/gu, "-"),
  ].filter(Boolean));
}

function has_equivalent_id(ids: Set<string>, value: string): boolean {
  for (const variant of equivalent_id_variants(value)) {
    if (ids.has(variant)) return true;
  }
  return false;
}

function available_artifact_ids(
  available: unknown,
  key: "_entities" | "_flows" | "_views",
): Set<string> {
  if (!_xu.is_plain_object(available)) return new Set();
  const raw = Array.isArray(available[key]) ? available[key] : [];
  return new Set(raw.map(normalize_id).filter(Boolean));
}

function merged_existing_ids(input: {
  _runtime_assets?: Partial<XVibeRuntimeAssets> | null;
  _available_artifacts?: unknown;
  _key: "_entities" | "_flows" | "_views";
}): Set<string> {
  return new Set([
    ...normalized_runtime_ids(input._runtime_assets, input._key),
    ...available_artifact_ids(input._available_artifacts, input._key),
  ]);
}

function entity_fields(entity: Record<string, any>): Array<{ _name: string }> {
  return normalizeExecutionGraphFields(
    Array.isArray(entity._fields) ? entity._fields : [],
  );
}

function relation_parent_ids(entity: Record<string, any>): string[] {
  return entity_fields(entity)
    .map((field) => field._name)
    .filter((field) => field.endsWith("_id"))
    .map((field) => field.slice(0, -3))
    .filter(Boolean);
}

function related_views(input: {
  _plan: XVibeSemanticGenerationPlan;
  _entity_id: string;
}): string[] {
  const views = object_array(input._plan._views);
  if (views.length === 0) return [];

  if (object_array(input._plan._entities).length === 1) {
    return views.map((view) => normalize_id(read_string(view._id) ?? "")).filter(Boolean);
  }

  return views
    .map((view) => normalize_id(read_string(view._id) ?? ""))
    .filter((view_id) => view_id && id_matches_entity(view_id, input._entity_id));
}

function collect_candidate(input: {
  _plan: XVibeSemanticGenerationPlan;
  _entity: Record<string, any>;
  _entity_ids: Set<string>;
}): EntityCandidate | undefined {
  const entity_id = normalize_id(read_string(input._entity._id) ?? "");
  if (!entity_id) return undefined;

  const entity_title =
    read_string(input._entity._title) ??
    read_string(input._entity.title) ??
    title_case(entity_id);
  const ops = {
    _create: [] as string[],
    _read: [] as string[],
    _update: [] as string[],
    _delete: [] as string[],
  };

  for (const flow of object_array(input._plan._flows)) {
    const flow_id = normalize_id(read_string(flow._id) ?? "");
    if (!flow_id || !id_matches_entity(flow_id, entity_id)) continue;
    const op = flow_operation(flow_id);
    if (op === "create") ops._create.push(flow_id);
    if (op === "read") ops._read.push(flow_id);
    if (op === "update") ops._update.push(flow_id);
    if (op === "delete") ops._delete.push(flow_id);
  }

  const mutating_ops = ops._create.length + ops._update.length + ops._delete.length;
  if (mutating_ops === 0) return undefined;

  const explicit_parents = relation_parent_ids(input._entity)
    .filter((parent_id) => input._entity_ids.has(parent_id));
  const inferred_list_parent =
    entity_id.endsWith("_item") &&
    input._entity_ids.has(`${entity_id.slice(0, -5)}_list`)
      ? [`${entity_id.slice(0, -5)}_list`]
      : [];
  const parents = [...new Set([...explicit_parents, ...inferred_list_parent])];
  const dependents = [...input._entity_ids]
    .filter((candidate_id) => candidate_id !== entity_id)
    .filter((candidate_id) => {
      const candidate = object_array(input._plan._entities)
        .find((item) => normalize_id(read_string(item._id) ?? "") === candidate_id);
      return candidate ? relation_parent_ids(candidate).includes(entity_id) : false;
    });

  const views = related_views({
    _plan: input._plan,
    _entity_id: entity_id,
  });
  const reason_parts: string[] = [];
  let score = 40;
  if (ops._create.length > 0) {
    score += 20;
    reason_parts.push("create flow required");
  }
  if (ops._update.length > 0) {
    score += 12;
    reason_parts.push("update flow required");
  }
  if (ops._delete.length > 0) {
    score += 12;
    reason_parts.push("delete flow required");
  }
  if (views.length > 0) score += 6;
  if (dependents.length > 0) {
    score += 14;
    reason_parts.push("parent entity for dependent records");
  }
  if (parents.length > 0) {
    score -= 8;
    reason_parts.push(`depends on ${parents.join(", ")} CRUD`);
  }

  return {
    _entity: input._entity,
    _entity_id: entity_id,
    _entity_title: entity_title,
    _fields: entity_fields(input._entity),
    _ops: ops,
    _views: views,
    _score: score,
    _reason_parts: reason_parts,
    ...(parents.length > 0
      ? { _dependency_reason: `Create ${title_case(parents[0])} CRUD first when named lists are enabled.` }
      : dependents.length > 0
        ? { _dependency_reason: `${entity_title} is a parent record for ${dependents.map(title_case).join(", ")}.` }
        : {}),
  };
}

function expected_artifacts(entity_name: string): PlanAwareCrudRecommendation["_expected_artifacts"] {
  const recipe = new ExecutionRecipeLoader().loadRecipe("crud");
  const capabilities = new CapabilityRegistry();
  const artifacts: PlanAwareCrudRecommendation["_expected_artifacts"] = [];
  const collect = (items: typeof recipe._artifacts) => {
    for (const item of items) {
      const capability = capabilities.requireCapability(item._capability);
      artifacts.push({
        _artifact_type: capability._artifact_type,
        _artifact_id: substituteExecutionRecipeTemplate(
          item._artifact_id_template,
          { _entity_name: entity_name },
        ),
        _required: item._required,
      });
      if (item._children?.length) collect(item._children);
    }
  };

  collect(recipe._artifacts);
  return artifacts;
}

function existing_and_missing(input: {
  _candidate: EntityCandidate;
  _existing_entities: Set<string>;
  _existing_flows: Set<string>;
  _existing_views: Set<string>;
}): { _existing: string[]; _missing: string[]; _foundation_exists: boolean } {
  const existing: string[] = [];
  const missing: string[] = [];

  for (const artifact of expected_artifacts(input._candidate._entity_id)) {
    const key = `${artifact._artifact_type}:${artifact._artifact_id}`;
    const artifact_exists =
      artifact._artifact_type === "entity"
        ? has_equivalent_id(input._existing_entities, artifact._artifact_id)
        : artifact._artifact_type === "flow"
          ? has_equivalent_id(input._existing_flows, artifact._artifact_id) ||
            input._candidate._ops._create.some((flow_id) =>
              has_equivalent_id(input._existing_flows, flow_id)
            )
          : has_equivalent_id(input._existing_views, artifact._artifact_id);
    if (artifact_exists) existing.push(key);
    else missing.push(key);
  }

  return {
    _existing: existing,
    _missing: missing,
    _foundation_exists: missing.length === 0,
  };
}

function recommendation_from_candidate(input: {
  _candidate: EntityCandidate;
  _rank: number;
  _app_id?: string;
  _env?: string;
  _existing: string[];
  _missing: string[];
}): PlanAwareCrudRecommendation {
  const entity_name = input._candidate._entity_id;
  const fields = input._candidate._fields;
  const management_title = `Set up ${lower_title(input._candidate._entity_title)} management`;
  const management_description =
    `Create the ${lower_title(input._candidate._entity_title)} data, screens, and actions needed to add, view, edit, and remove ${plural_title(input._candidate._entity_title)}.`;
  const artifact_request = {
    _operation: "plan",
    _graph_type: "crud",
    _entity_name: entity_name,
    _entity_id: entity_name,
    _entity_title: input._candidate._entity_title,
    ...(fields.length > 0 ? { _fields: fields } : {}),
    _capability_id: "crud",
    _action_identifier: "xvibe.execute-execution-graph:crud",
    _expected_artifacts: expected_artifacts(entity_name),
    _existing_artifacts: [...input._existing],
    _missing_artifacts: [...input._missing],
    _required_operations: {
      _create: [...input._candidate._ops._create],
      _read: [...input._candidate._ops._read],
      _update: [...input._candidate._ops._update],
      _delete: [...input._candidate._ops._delete],
    },
    _recommendation: {
      _title: management_title,
      _explanation: management_description,
      _confidence: Math.min(0.98, Math.max(0.65, input._candidate._score / 100)),
      _reason: input._candidate._reason_parts.join("; ") || "Confirmed plan requires record management for this entity.",
      ...(input._candidate._dependency_reason
        ? { _dependency_reason: input._candidate._dependency_reason }
        : {}),
    },
  };

  return {
    _rank: input._rank,
    _title: management_title,
    _explanation: management_description,
    _entity_id: entity_name,
    _entity_name: entity_name,
    _entity_title: input._candidate._entity_title,
    _capability_id: "crud",
    _action_identifier: "xvibe.execute-execution-graph:crud",
    _artifact_type: "execution-graph",
    _artifact_request: artifact_request,
    _execution_payload: {
      _module: "xvibe",
      _op: "execute-execution-graph",
      _params: {
        ...(input._app_id ? { _app_id: input._app_id } : {}),
        ...(input._env ? { _env: input._env } : {}),
        _graph_type: "crud",
        _entity_name: entity_name,
        ...(fields.length > 0 ? { _fields: fields } : {}),
      },
    },
    _expected_artifacts: expected_artifacts(entity_name),
    _required_operations: {
      _create: [...input._candidate._ops._create],
      _read: [...input._candidate._ops._read],
      _update: [...input._candidate._ops._update],
      _delete: [...input._candidate._ops._delete],
    },
    _confidence: Math.min(0.98, Math.max(0.65, input._candidate._score / 100)),
    _reason: input._candidate._reason_parts.join("; ") || "Confirmed plan requires record management for this entity.",
    ...(input._candidate._dependency_reason
      ? { _dependency_reason: input._candidate._dependency_reason }
      : {}),
    _missing_artifacts: input._missing,
    _existing_artifacts: input._existing,
  };
}

function resolution_for_crud(runtime_skills: unknown): XVibeGuideActionResolution {
  const payload =
    _xu.is_plain_object(runtime_skills) && _xu.is_plain_object(runtime_skills._skills)
      ? runtime_skills._skills
      : runtime_skills;
  const modules = _xu.is_plain_object(payload) && Array.isArray(payload._modules)
    ? payload._modules
    : [];
  const has_runtime_op = modules.some((module_item) =>
    _xu.is_plain_object(module_item) &&
    read_string(module_item._name) === "xvibe" &&
    Array.isArray(module_item._ops) &&
    module_item._ops.some((op: unknown) =>
      typeof op === "string"
        ? op === "execute-execution-graph"
        : _xu.is_plain_object(op) && read_string(op._name) === "execute-execution-graph"
    )
  );

  return {
    _type: has_runtime_op ? "runtime-module-op" : "fallback-prompt",
    _source: has_runtime_op ? "runtime-skill-registry" : "fallback",
    _confidence: has_runtime_op ? 0.9 : 0.78,
    _module: "xvibe",
    _op: "execute-execution-graph",
    _capability_id: "crud",
    _supported: true,
  };
}

export function is_plan_aware_crud_recommendation_prompt(message: string): boolean {
  return CRUD_RECOMMENDATION_PATTERN.test(message);
}

export function recommend_plan_aware_crud(input: {
  _project_memory?: unknown;
  _runtime_assets?: Partial<XVibeRuntimeAssets> | null;
  _available_artifacts?: unknown;
  _app_id?: string;
  _env?: string;
}): PlanAwareCrudRecommendationResult {
  const guide_state = resolve_xvibe_guide_execution_state(input._project_memory);
  if (!guide_state._available) {
    return {
      _ok: false,
      _status: "planning-required",
      _reason: guide_state._reason,
      _message: guide_state._message ?? XVIBE_GUIDE_CONFIRMATION_REQUIRED_MESSAGE,
      ...(guide_state._blockers?.length ? { _blockers: guide_state._blockers } : {}),
    };
  }

  const plan = semantic_plan_from_memory(input._project_memory);
  if (!plan) {
    return {
      _ok: false,
      _status: "planning-required",
      _reason: "semantic_generation_plan_unavailable",
      _message: XVIBE_GUIDE_CONFIRMATION_REQUIRED_MESSAGE,
      _blockers: ["semantic_generation_plan_missing"],
    };
  }

  const entities = object_array(plan._entities);
  const entity_ids = new Set(
    entities.map((entity) => normalize_id(read_string(entity._id) ?? "")).filter(Boolean),
  );
  const existing_entities = merged_existing_ids({
    _runtime_assets: input._runtime_assets,
    _available_artifacts: input._available_artifacts,
    _key: "_entities",
  });
  const existing_flows = merged_existing_ids({
    _runtime_assets: input._runtime_assets,
    _available_artifacts: input._available_artifacts,
    _key: "_flows",
  });
  const existing_views = merged_existing_ids({
    _runtime_assets: input._runtime_assets,
    _available_artifacts: input._available_artifacts,
    _key: "_views",
  });

  const ranked = entities
    .map((entity) => collect_candidate({
      _plan: plan,
      _entity: entity,
      _entity_ids: entity_ids,
    }))
    .filter((candidate): candidate is EntityCandidate => candidate !== undefined)
    .sort((left, right) => right._score - left._score || left._entity_id.localeCompare(right._entity_id));

  const recommendations: PlanAwareCrudRecommendation[] = [];
  const complete_entities: string[] = [];
  for (const candidate of ranked) {
    const status = existing_and_missing({
      _candidate: candidate,
      _existing_entities: existing_entities,
      _existing_flows: existing_flows,
      _existing_views: existing_views,
    });
    if (status._foundation_exists) {
      complete_entities.push(candidate._entity_id);
      continue;
    }
    recommendations.push(recommendation_from_candidate({
      _candidate: candidate,
      _rank: recommendations.length + 1,
      _app_id: input._app_id,
      _env: input._env,
      _existing: status._existing,
      _missing: status._missing,
    }));
  }

  if (recommendations.length === 0) {
    return {
      _ok: true,
      _status: "foundation-exists",
      _message:
        complete_entities.length > 0
          ? "CRUD foundation already exists for the confirmed plan."
          : "The confirmed plan does not require a new CRUD foundation.",
      _existing_entities: complete_entities,
    };
  }

  return {
    _ok: true,
    _status: "recommended",
    _recommendations: recommendations,
    _primary: recommendations[0],
  };
}

export function guide_recommendation_from_plan_aware_crud(input: {
  _recommendation: PlanAwareCrudRecommendation;
  _priority?: number;
  _runtime_skills?: unknown;
}): XVibeGuideRecommendation {
  const recommendation = input._recommendation;
  const resolution = resolution_for_crud(input._runtime_skills);
  return {
    _title: recommendation._title,
    _reason: recommendation._dependency_reason
      ? `${recommendation._explanation} ${recommendation._dependency_reason}`
      : recommendation._explanation,
    _type: "crud",
    _priority: input._priority ?? 92,
    _action: {
      _prompt: canonical_crud_prompt({
        _entity_title: recommendation._entity_title,
        _fields: normalizeExecutionGraphFields(recommendation._artifact_request._fields),
      }),
      _requirement: {
        _id: `${recommendation._entity_id}-crud`,
        _title: recommendation._title,
        _type: "crud",
        _entity_id: recommendation._entity_id,
        _entity_name: recommendation._entity_name,
      },
      _resolution: resolution,
      _confidence: recommendation._confidence,
      _resolution_source: resolution._source,
      _artifact_type: recommendation._artifact_type,
      _artifact_request: recommendation._artifact_request,
      _execution_payload: recommendation._execution_payload,
      _expected_artifacts: recommendation._expected_artifacts,
      _expected_created_artifacts: recommendation._expected_artifacts,
    },
  };
}
