import { _xu } from "@xpell/core";
import type {
  XVibeInitialPlanningAnswer,
  XVibeInitialPlanningArchetype,
  XVibeInitialPlanningCapability,
  XVibeInitialPlanningEntity,
  XVibeInitialPlanningFact,
  XVibeInitialPlanningFlow,
  XVibeInitialPlanningMilestone,
  XVibeInitialPlanningModule,
  XVibeInitialPlanningOutput,
  XVibeInitialPlanningScope,
  XVibeInitialPlanningSelectedAppType,
  XVibeInitialPlanningView,
} from "./InitialPlanningContract.js";
import {
  XVIBE_INITIAL_PLANNING_CONTRACT_VERSION,
  create_xvibe_initial_planning_from_project_plan,
} from "./InitialPlanningContract.js";
import type {
  XVibeInitialSemanticLifecycleTrait,
  XVibeInitialSemanticObjectTrait,
  XVibeInitialSemanticPattern,
  XVibeInitialSemanticTrait,
  XVibeInitialSemanticTraits,
} from "./InitialSemanticGrammar.js";
import {
  evaluate_xvibe_initial_planning_confirmation_readiness,
  type XVibeInitialPlanningConfirmationSummary,
  type XVibeInitialPlanningDecisionSummary,
} from "./InitialPlanningConfirmationReadiness.js";
import type {
  XVibeAppPlan,
  XVibeArtifactPlanType,
  XVibeLogicLevel,
} from "./XVibePlanner.js";
import type { VibeIntentPlan } from "./VibeIntentPlanner.js";

export const XVIBE_SEMANTIC_GENERATION_PLAN_VERSION = 1;

export type XVibeSemanticGenerationTrait<TValue extends string = string> = {
  _value: TValue;
  _state: XVibeInitialSemanticTrait["_state"];
  _confidence: number;
};

export type XVibeSemanticGenerationObject = XVibeSemanticGenerationTrait & {
  _id: string;
  _label: string;
};

export type XVibeSemanticGenerationLifecycle = XVibeSemanticGenerationTrait & {
  _object_id: string;
  _states: string[];
  _transitions?: string[];
};

export type XVibeSemanticGenerationContext = {
  _patterns: XVibeSemanticGenerationTrait<XVibeInitialSemanticPattern>[];
  _primary_pattern?: XVibeInitialSemanticPattern;
  _domain: XVibeSemanticGenerationTrait;
  _core_objects: XVibeSemanticGenerationObject[];
  _object_lifecycle: XVibeSemanticGenerationLifecycle[];
  _user_actions: XVibeSemanticGenerationTrait[];
  _usage_pattern: XVibeSemanticGenerationTrait;
  _audience_scope: XVibeSemanticGenerationTrait;
  _collaboration_model: XVibeSemanticGenerationTrait;
  _interface_type: XVibeSemanticGenerationTrait;
  _persistence_needs: XVibeSemanticGenerationTrait[];
  _automation_ai_requirements: XVibeSemanticGenerationTrait[];
  _confirmed_decision_ids: string[];
  _optional_decision_ids: string[];
  _interface_expectations: string[];
  _persistence_constraints: string[];
  _capability_constraints: string[];
};

export type XVibeSemanticGenerationPlan = {
  _type: "xvibe-semantic-generation-plan";
  _version: typeof XVIBE_SEMANTIC_GENERATION_PLAN_VERSION;
  _source: "confirmed_initial_plan";
  _initial_planning_contract_version: typeof XVIBE_INITIAL_PLANNING_CONTRACT_VERSION;
  _selected_app_type: XVibeInitialPlanningSelectedAppType;
  _inferred_archetype: XVibeInitialPlanningArchetype;
  _scope: XVibeInitialPlanningScope;
  _goal: string;
  _summary: string;
  _initial_vision: string;
  _entities: XVibeInitialPlanningEntity[];
  _views: XVibeInitialPlanningView[];
  _flows: XVibeInitialPlanningFlow[];
  _modules: XVibeInitialPlanningModule[];
  _capabilities: XVibeInitialPlanningCapability[];
  _milestones: XVibeInitialPlanningMilestone[];
  _answers: Record<string, XVibeInitialPlanningAnswer>;
  _facts: XVibeInitialPlanningFact[];
  _assumptions: XVibeInitialPlanningFact[];
  _confirmed_decisions: XVibeInitialPlanningDecisionSummary[];
  _inferred_assumptions: XVibeInitialPlanningDecisionSummary[];
  _readiness_summary: XVibeInitialPlanningConfirmationSummary;
  _warnings: string[];
  _semantic_traits?: XVibeSemanticGenerationContext;
  _semantic_context?: XVibeSemanticGenerationContext;
  _app_plan: XVibeAppPlan;
  _intent_plan: Partial<VibeIntentPlan>;
};

export type XVibeSemanticGenerationPlanResult =
  | {
    _ok: true;
    _plan: XVibeSemanticGenerationPlan;
  }
  | {
    _ok: false;
    _errors: string[];
  };

function clone_json<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function normalize_id(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .trim()
    .toLowerCase()
    .replace(/[-\s]+/gu, "_")
    .replace(/[^a-z0-9_]+/gu, "_")
    .replace(/_+/gu, "_")
    .replace(/^_+|_+$/gu, "");
}

function unique_strings(values: unknown[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    if (typeof value !== "string") continue;
    const trimmed = value.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}

function unique_by_id<T extends { _id: string }>(values: T[]): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const value of values) {
    const key = normalize_id(value._id);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(value);
  }
  return result;
}

function is_required_module(module: XVibeInitialPlanningModule): boolean {
  return module._required !== false;
}

function trait_summary<TValue extends string>(
  value: XVibeInitialSemanticTrait<TValue>,
): XVibeSemanticGenerationTrait<TValue> {
  return {
    _value: value._value,
    _state: value._state,
    _confidence: value._confidence,
  };
}

function object_summary(
  value: XVibeInitialSemanticObjectTrait,
): XVibeSemanticGenerationObject {
  return {
    ...trait_summary(value),
    _id: value._id,
    _label: value._label,
  };
}

function lifecycle_summary(
  value: XVibeInitialSemanticLifecycleTrait,
): XVibeSemanticGenerationLifecycle {
  return {
    ...trait_summary(value),
    _object_id: value._object_id,
    _states: unique_strings(value._states ?? []),
    ...(value._transitions && value._transitions.length > 0
      ? { _transitions: unique_strings(value._transitions) }
      : {}),
  };
}

function confident_pattern_values(
  traits: XVibeInitialSemanticTraits | undefined,
): XVibeInitialSemanticPattern[] {
  return unique_strings(
    traits?._patterns
      ?.filter((pattern) =>
        pattern._value !== "unknown" &&
        pattern._confidence >= 0.7 &&
        pattern._state !== "unknown"
      )
      .map((pattern) => pattern._value) ?? [],
  ) as XVibeInitialSemanticPattern[];
}

function first_supported_pattern(
  traits: XVibeInitialSemanticTraits | undefined,
): XVibeInitialSemanticPattern | undefined {
  const patterns = new Set(confident_pattern_values(traits));
  const precedence: XVibeInitialSemanticPattern[] = [
    "dashboard_or_monitoring",
    "scheduling",
    "workflow",
    "crud_or_record_management",
    "catalog_or_content",
    "list_or_tracker",
  ];
  return precedence.find((pattern) => patterns.has(pattern));
}

function semantic_value(value: XVibeSemanticGenerationTrait | undefined): string {
  return value?._value ?? "";
}

function build_interface_expectations(
  pattern: XVibeInitialSemanticPattern | undefined,
  views: XVibeInitialPlanningView[],
  traits: XVibeInitialSemanticTraits | undefined,
): string[] {
  const expectations: string[] = [];
  const interface_type = traits?._interface_type?._value;
  if (interface_type && interface_type !== "unknown") expectations.push(interface_type);
  if (pattern === "list_or_tracker") expectations.push("list_or_tracker_ui", "main_list_or_tracker_view");
  if (pattern === "crud_or_record_management") expectations.push("record_list", "record_form", "record_detail");
  if (pattern === "workflow") expectations.push("workflow_queue", "status_transition_controls");
  if (pattern === "scheduling") expectations.push("schedule_or_calendar_view", "list_detail_view");
  if (pattern === "catalog_or_content") expectations.push("catalog_browse", "detail_view", "search_or_filter_when_confirmed");
  if (pattern === "dashboard_or_monitoring") expectations.push("dashboard", "indicator_grid", "drill_down_when_confirmed");
  expectations.push(...views.map((view) => view._id));
  return unique_strings(expectations);
}

function build_persistence_constraints(
  traits: XVibeInitialSemanticTraits | undefined,
  modules: XVibeInitialPlanningModule[],
  capabilities: XVibeInitialPlanningCapability[],
): string[] {
  const values = [
    ...(traits?._persistence_needs ?? []).map((item) => item._value),
    ...modules.map((module) => module._id),
    ...capabilities.map((capability) => capability._id),
  ];
  const constraints = unique_strings(values);
  if (constraints.includes("offline_or_local") && !constraints.includes("sync")) {
    constraints.push("do_not_add_unconfirmed_sync_or_server_persistence");
  }
  return constraints;
}

function build_semantic_generation_context(input: {
  _plan: XVibeInitialPlanningOutput;
  _entities: XVibeInitialPlanningEntity[];
  _views: XVibeInitialPlanningView[];
  _modules: XVibeInitialPlanningModule[];
  _capabilities: XVibeInitialPlanningCapability[];
  _readiness: ReturnType<typeof evaluate_xvibe_initial_planning_confirmation_readiness>;
}): XVibeSemanticGenerationContext | undefined {
  const traits = input._plan._semantic_traits;
  if (!traits) return undefined;
  const primary_pattern = first_supported_pattern(traits);
  const context: XVibeSemanticGenerationContext = {
    _patterns: traits._patterns
      .filter((pattern) => pattern._value !== "unknown")
      .map((pattern) => trait_summary(pattern)),
    ...(primary_pattern ? { _primary_pattern: primary_pattern } : {}),
    _domain: trait_summary(traits._domain),
    _core_objects: traits._core_objects.map(object_summary),
    _object_lifecycle: traits._object_lifecycle.map(lifecycle_summary),
    _user_actions: traits._user_actions.map((action) => trait_summary(action)),
    _usage_pattern: trait_summary(traits._usage_pattern),
    _audience_scope: trait_summary(traits._audience_scope),
    _collaboration_model: trait_summary(traits._collaboration_model),
    _interface_type: trait_summary(traits._interface_type),
    _persistence_needs: traits._persistence_needs.map((item) => trait_summary(item)),
    _automation_ai_requirements: traits._automation_ai_requirements.map((item) => trait_summary(item)),
    _confirmed_decision_ids: input._readiness._confirmed_decisions.map((decision) => decision._id),
    _optional_decision_ids: input._readiness._unresolved_optional_decisions,
    _interface_expectations: build_interface_expectations(primary_pattern, input._views, traits),
    _persistence_constraints: build_persistence_constraints(
      traits,
      input._modules,
      input._capabilities,
    ),
    _capability_constraints: unique_strings(input._capabilities.map((capability) => capability._id)),
  };
  return context;
}

function app_plan_type_for_traits(
  selected_app_type: XVibeInitialPlanningSelectedAppType,
  semantic_context: XVibeSemanticGenerationContext | undefined,
): XVibeAppPlan["_app_type"] | undefined {
  const pattern = semantic_context?._primary_pattern;
  if (pattern === "dashboard_or_monitoring") return "dashboard";
  if (pattern === "crud_or_record_management" || pattern === "workflow") return "crud";
  if (pattern === "scheduling" || pattern === "catalog_or_content" || pattern === "list_or_tracker") return "tool";
  if (semantic_value(semantic_context?._interface_type) === "api" || selected_app_type === "api") return "console-service";
  if (semantic_value(semantic_context?._interface_type) === "conversational" || selected_app_type === "agent") return "chat";
  return undefined;
}

function app_plan_type_for_archetype(
  selected_app_type: XVibeInitialPlanningSelectedAppType,
  archetype: XVibeInitialPlanningArchetype,
  semantic_context?: XVibeSemanticGenerationContext,
): XVibeAppPlan["_app_type"] {
  const trait_app_type = app_plan_type_for_traits(selected_app_type, semantic_context);
  if (trait_app_type) return trait_app_type;
  if (archetype === "game" || selected_app_type === "game") return "game";
  if (archetype === "dashboard") return "dashboard";
  if (
    archetype === "business_app" ||
    archetype === "record_management" ||
    archetype === "crm" ||
    archetype === "inventory" ||
    selected_app_type === "business_app"
  ) {
    return "crud";
  }
  if (archetype === "agent" || selected_app_type === "agent") return "chat";
  if (archetype === "api" || selected_app_type === "api") return "console-service";
  if (archetype === "personal_list" || archetype === "personal_utility") return "tool";
  return "unknown";
}

function logic_level_for_semantic_plan(input: {
  _entities: XVibeInitialPlanningEntity[];
  _flows: XVibeInitialPlanningFlow[];
  _modules: XVibeInitialPlanningModule[];
}): XVibeLogicLevel {
  if (input._modules.some(is_required_module)) return "module";
  if (input._flows.length > 0 || input._entities.length > 0) return "flow";
  return "none";
}

function artifacts_for_semantic_plan(input: {
  _views: XVibeInitialPlanningView[];
  _flows: XVibeInitialPlanningFlow[];
  _entities: XVibeInitialPlanningEntity[];
  _modules: XVibeInitialPlanningModule[];
}): XVibeArtifactPlanType[] {
  const artifacts: XVibeArtifactPlanType[] = [];
  if (input._entities.length > 0) artifacts.push("entity");
  if (input._flows.length > 0) artifacts.push("flow");
  if (input._views.length > 0) artifacts.push("view");
  if (input._modules.some(is_required_module)) artifacts.push("module-spec");
  if (artifacts.length === 0) artifacts.push("view");
  return Array.from(new Set(artifacts));
}

function module_kind_for_semantic_plan(
  archetype: XVibeInitialPlanningArchetype,
  semantic_context?: XVibeSemanticGenerationContext,
): NonNullable<XVibeAppPlan["_module_kind"]> | undefined {
  const pattern = semantic_context?._primary_pattern;
  if (pattern === "workflow" || pattern === "scheduling") return "workflow";
  if (pattern === "crud_or_record_management") return "crud";
  if (pattern === "list_or_tracker" || pattern === "catalog_or_content" || pattern === "dashboard_or_monitoring") {
    return "custom";
  }
  if (archetype === "game") return "game-logic";
  if (archetype === "agent") return "chat";
  if (archetype === "api") return "workflow";
  if (
    archetype === "business_app" ||
    archetype === "record_management" ||
    archetype === "crm" ||
    archetype === "inventory"
  ) {
    return "crud";
  }
  return "custom";
}

function infer_crud_ops(flow_ids: string[]): string[] {
  const ops: string[] = [];
  for (const id of flow_ids.map((flow_id) => flow_id.toLowerCase())) {
    if (/\b(add|create|new)\b|^(add|create|new)_/u.test(id)) ops.push("add");
    if (/\b(edit|update|rename|complete|mark|archive)\b|^(edit|update|rename|complete|mark|archive)_/u.test(id)) {
      ops.push("update");
    }
    if (/\b(delete|remove)\b|^(delete|remove)_/u.test(id)) ops.push("delete");
    if (/\b(select|list|filter|show|hide)\b|^(select|list|filter|show|hide)_/u.test(id)) {
      ops.push("list");
    }
  }
  return unique_strings(ops);
}

function intent_type_for_semantic_plan(
  archetype: XVibeInitialPlanningArchetype,
  semantic_context?: XVibeSemanticGenerationContext,
): VibeIntentPlan["_intent_type"] {
  const pattern = semantic_context?._primary_pattern;
  if (pattern === "dashboard_or_monitoring") return "dashboard";
  if (pattern === "crud_or_record_management" || pattern === "workflow") return "crud-app";
  if (pattern === "scheduling" || pattern === "catalog_or_content" || pattern === "list_or_tracker") return "app";
  if (archetype === "dashboard") return "dashboard";
  if (
    archetype === "business_app" ||
    archetype === "record_management" ||
    archetype === "crm" ||
    archetype === "inventory"
  ) {
    return "crud-app";
  }
  if (archetype === "api") return "module";
  if (archetype === "agent") return "app";
  return "app";
}

function xui_objects_for_semantic_plan(
  archetype: XVibeInitialPlanningArchetype,
  semantic_context?: XVibeSemanticGenerationContext,
): string[] {
  const pattern = semantic_context?._primary_pattern;
  if (pattern === "list_or_tracker") {
    return ["toolbar", "field", "button", "stack", "card", "table", "style-sheet"];
  }
  if (pattern === "crud_or_record_management" || pattern === "workflow") {
    return ["toolbar", "field", "button", "table", "form", "modal", "drawer", "xselect", "style-sheet"];
  }
  if (pattern === "scheduling") {
    return ["toolbar", "field", "button", "table", "form", "card", "stack", "style-sheet"];
  }
  if (pattern === "catalog_or_content") {
    return ["toolbar", "field", "button", "stack", "card", "grid", "table", "style-sheet"];
  }
  if (pattern === "dashboard_or_monitoring") {
    return ["sidebar", "toolbar", "grid", "kpi-card", "table", "card", "style-sheet"];
  }
  if (archetype === "dashboard") {
    return ["sidebar", "toolbar", "grid", "kpi-card", "table", "style-sheet"];
  }
  if (archetype === "personal_list") {
    return ["toolbar", "field", "button", "stack", "card", "grid", "style-sheet"];
  }
  if (
    archetype === "business_app" ||
    archetype === "record_management" ||
    archetype === "crm" ||
    archetype === "inventory"
  ) {
    return ["toolbar", "field", "button", "table", "form", "modal", "drawer", "xselect", "style-sheet"];
  }
  if (archetype === "game") {
    return ["grid", "button", "label", "card", "style-sheet"];
  }
  return ["toolbar", "field", "button", "stack", "label", "style-sheet"];
}

function regions_for_semantic_plan(
  archetype: XVibeInitialPlanningArchetype,
  semantic_context?: XVibeSemanticGenerationContext,
): string[] {
  const pattern = semantic_context?._primary_pattern;
  if (pattern === "dashboard_or_monitoring") return ["sidebar", "toolbar", "kpi_grid", "records_table", "filters", "content"];
  if (pattern === "crud_or_record_management" || pattern === "workflow") {
    return ["toolbar", "records_table", "create_modal", "details_drawer", "filters", "content"];
  }
  if (pattern === "scheduling") return ["toolbar", "records_table", "create_modal", "details_drawer", "content"];
  if (pattern === "catalog_or_content") return ["toolbar", "filters", "content", "details_drawer"];
  if (pattern === "list_or_tracker") return ["toolbar", "content"];
  if (archetype === "dashboard") return ["sidebar", "toolbar", "kpi_grid", "records_table", "content"];
  if (
    archetype === "business_app" ||
    archetype === "record_management" ||
    archetype === "crm" ||
    archetype === "inventory"
  ) {
    return ["toolbar", "records_table", "create_modal", "details_drawer", "filters", "content"];
  }
  return ["toolbar", "content"];
}

function build_semantic_app_plan(input: {
  _prompt: string;
  _selected_app_type: XVibeInitialPlanningSelectedAppType;
  _inferred_archetype: XVibeInitialPlanningArchetype;
  _semantic_context?: XVibeSemanticGenerationContext;
  _entities: XVibeInitialPlanningEntity[];
  _views: XVibeInitialPlanningView[];
  _flows: XVibeInitialPlanningFlow[];
  _modules: XVibeInitialPlanningModule[];
  _capabilities: XVibeInitialPlanningCapability[];
}): XVibeAppPlan {
  const logic_level =
    logic_level_for_semantic_plan(input);
  const module_kind =
    logic_level === "module"
      ? module_kind_for_semantic_plan(input._inferred_archetype, input._semantic_context)
      : undefined;

  return {
    _prompt: input._prompt,
    _app_type: app_plan_type_for_archetype(
      input._selected_app_type,
      input._inferred_archetype,
      input._semantic_context,
    ),
    _logic_level: logic_level,
    _artifacts: artifacts_for_semantic_plan(input),
    _requires_module: logic_level === "module",
    ...(module_kind ? { _module_kind: module_kind } : {}),
    _capabilities: input._capabilities.map((capability) => capability._id),
    _entity_ids: input._entities.map((entity) => entity._id),
    _view_ids: input._views.map((view) => view._id),
    _module_ids: input._modules.map((module) => module._id),
    ...(input._flows.length > 0
      ? { _flow_ids: input._flows.map((flow) => flow._id) }
      : {}),
    _reasoning: [
      "Confirmed semantic initial plan is authoritative.",
      ...(input._semantic_context?._primary_pattern
        ? [`Semantic pattern: ${input._semantic_context._primary_pattern}.`]
        : []),
      ...(input._semantic_context
        ? [`Semantic domain: ${input._semantic_context._domain._value}.`]
        : []),
      `Selected app type: ${input._selected_app_type}.`,
      `Inferred archetype: ${input._inferred_archetype}.`,
    ],
  };
}

function build_semantic_intent_plan(input: {
  _inferred_archetype: XVibeInitialPlanningArchetype;
  _semantic_context?: XVibeSemanticGenerationContext;
  _entities: XVibeInitialPlanningEntity[];
  _views: XVibeInitialPlanningView[];
  _flows: XVibeInitialPlanningFlow[];
  _modules: XVibeInitialPlanningModule[];
  _capabilities: XVibeInitialPlanningCapability[];
  _app_plan: XVibeAppPlan;
}): Partial<VibeIntentPlan> {
  const entity_ids = input._entities.map((entity) => entity._id);
  const flow_ids = input._flows.map((flow) => flow._id);
  const module_ids = input._modules.map((module) => module._id);
  const xui_objects = xui_objects_for_semantic_plan(
    input._inferred_archetype,
    input._semantic_context,
  );
  const pattern = input._semantic_context?._primary_pattern;
  const ui_patterns = unique_strings([
    ...(pattern ? [pattern] : []),
    ...(input._semantic_context?._interface_expectations ?? []),
    input._inferred_archetype === "personal_list" ? "list-management" : "",
    input._inferred_archetype === "dashboard" ? "dashboard" : "",
  ]);
  const lifecycle_keywords = unique_strings(
    input._semantic_context?._object_lifecycle.flatMap((item) => [
      item._object_id,
      ...item._states,
      ...(item._transitions ?? []),
    ]) ?? [],
  );
  const action_keywords = unique_strings(
    input._semantic_context?._user_actions.map((action) => action._value) ?? [],
  );

  return {
    _ir_version: 1,
    _intent_type: intent_type_for_semantic_plan(
      input._inferred_archetype,
      input._semantic_context,
    ),
    _artifact_types: input._app_plan._artifacts.filter((artifact) =>
      artifact !== "module-spec"
    ) as VibeIntentPlan["_artifact_types"],
    _entities: input._entities.map((entity) => ({
      _id: entity._id,
      _fields: unique_strings(entity._fields ?? []),
    })),
    _regions: regions_for_semantic_plan(
      input._inferred_archetype,
      input._semantic_context,
    ),
    _objects: xui_objects,
    _xui_objects: xui_objects,
    _actions: input._flows.map((flow) => ({
      _id: flow._id,
      _type: "flow",
      _label: flow._title,
      ...(entity_ids[0] ? { _entity: entity_ids[0] } : {}),
      _op: infer_crud_ops([flow._id])[0] ?? "run",
      _target_region: "content",
    })),
    _bindings: entity_ids.map((entity_id) => ({
      _target: `${entity_id}-records`,
      _source: `${entity_id}:records`,
    })),
    _modules: module_ids,
    _requires_module: input._modules.some(is_required_module),
    _module_target:
      input._modules.some(is_required_module)
        ? "server"
        : null,
    ...(module_ids[0] ? { _module_name: module_ids[0] } : {}),
    _module_ops: flow_ids,
    ...(module_ids[0]
      ? { _module_reason: "Confirmed semantic initial plan requires server capability." }
      : {}),
    _style: {
      _layout:
        pattern === "dashboard_or_monitoring" ||
          input._inferred_archetype === "dashboard"
          ? "dashboard"
          : pattern === "list_or_tracker" ||
              input._inferred_archetype === "personal_list"
            ? "list"
            : pattern === "catalog_or_content"
              ? "catalog"
              : pattern === "scheduling"
                ? "schedule"
                : pattern === "workflow"
                  ? "workflow"
            : "app",
    },
    _capabilities: input._capabilities.map((capability) => capability._id),
    _crud_ops: infer_crud_ops(flow_ids),
    _ui_patterns: ui_patterns,
    _ui_keywords: unique_strings([
      ...(pattern ? [pattern] : []),
      ...(input._semantic_context?._core_objects.flatMap((object) => [object._id, object._label]) ?? []),
      ...(input._semantic_context?._interface_expectations ?? []),
      ...input._views.map((view) => view._id),
      ...input._views.map((view) => view._title),
    ]),
    _flow_keywords: unique_strings([...flow_ids, ...action_keywords, ...lifecycle_keywords]),
    _entity_keywords: unique_strings([
      ...entity_ids,
      ...(input._semantic_context?._core_objects.flatMap((object) => [object._id, object._label]) ?? []),
      ...(input._semantic_context?._object_lifecycle.map((item) => item._object_id) ?? []),
    ]),
  };
}

function build_semantic_generation_plan(
  normalized_plan: XVibeInitialPlanningOutput,
  readiness: ReturnType<typeof evaluate_xvibe_initial_planning_confirmation_readiness>,
): XVibeSemanticGenerationPlan {
  const entities = unique_by_id(clone_json(normalized_plan._proposed_entities));
  const views = unique_by_id(clone_json(normalized_plan._proposed_views));
  const flows = unique_by_id(clone_json(normalized_plan._proposed_flows));
  const modules = unique_by_id(clone_json(normalized_plan._proposed_modules));
  const capabilities = unique_by_id(clone_json(normalized_plan._capabilities));
  const milestones = unique_by_id(clone_json(normalized_plan._milestones));
  const semantic_context = build_semantic_generation_context({
    _plan: normalized_plan,
    _entities: entities,
    _views: views,
    _modules: modules,
    _capabilities: capabilities,
    _readiness: readiness,
  });
  const prompt =
    normalized_plan._initial_vision.trim() ||
    normalized_plan._goal.trim();
  const app_plan = build_semantic_app_plan({
    _prompt: prompt,
    _selected_app_type: normalized_plan._selected_app_type,
    _inferred_archetype: normalized_plan._inferred_archetype,
    ...(semantic_context ? { _semantic_context: semantic_context } : {}),
    _entities: entities,
    _views: views,
    _flows: flows,
    _modules: modules,
    _capabilities: capabilities,
  });

  return {
    _type: "xvibe-semantic-generation-plan",
    _version: XVIBE_SEMANTIC_GENERATION_PLAN_VERSION,
    _source: "confirmed_initial_plan",
    _initial_planning_contract_version: normalized_plan._contract_version,
    _selected_app_type: normalized_plan._selected_app_type,
    _inferred_archetype: normalized_plan._inferred_archetype,
    _scope: normalized_plan._scope,
    _goal: normalized_plan._goal,
    _summary: normalized_plan._summary,
    _initial_vision: normalized_plan._initial_vision,
    _entities: entities,
    _views: views,
    _flows: flows,
    _modules: modules,
    _capabilities: capabilities,
    _milestones: milestones,
    _answers: clone_json(normalized_plan._answers),
    _facts: clone_json(normalized_plan._facts),
    _assumptions: clone_json(normalized_plan._assumptions),
    _confirmed_decisions: clone_json(readiness._confirmed_decisions),
    _inferred_assumptions: clone_json(readiness._inferred_assumptions),
    _readiness_summary: clone_json(readiness._summary),
    _warnings: [
      ...normalized_plan._warnings,
      ...readiness._warnings.map((warning) => warning._id),
    ],
    ...(semantic_context
      ? {
        _semantic_traits: clone_json(semantic_context),
        _semantic_context: clone_json(semantic_context),
      }
      : {}),
    _app_plan: app_plan,
    _intent_plan: build_semantic_intent_plan({
      _inferred_archetype: normalized_plan._inferred_archetype,
      ...(semantic_context ? { _semantic_context: semantic_context } : {}),
      _entities: entities,
      _views: views,
      _flows: flows,
      _modules: modules,
      _capabilities: capabilities,
      _app_plan: app_plan,
    }),
  };
}

export function normalize_xvibe_confirmed_initial_plan_for_generation(
  raw_plan: unknown,
): XVibeSemanticGenerationPlanResult {
  if (!_xu.is_plain_object(raw_plan)) {
    return {
      _ok: false,
      _errors: ["semantic_initial_plan_missing"],
    };
  }

  const readiness =
    evaluate_xvibe_initial_planning_confirmation_readiness(raw_plan);
  if (!readiness._ready) {
    return {
      _ok: false,
      _errors: [
        "semantic_initial_plan_not_ready",
        ...readiness._blockers.map((blocker) => blocker._id),
      ],
    };
  }

  return {
    _ok: true,
    _plan: build_semantic_generation_plan(
      readiness._normalized_plan,
      readiness,
    ),
  };
}

export function read_xvibe_confirmed_initial_plan_from_project_memory(
  project_memory: unknown,
): unknown | undefined {
  if (!_xu.is_plain_object(project_memory)) return undefined;

  if (_xu.is_plain_object(project_memory._confirmed_initial_plan)) {
    return project_memory._confirmed_initial_plan;
  }

  if (
    _xu.is_plain_object(project_memory._initial_planning) &&
    _xu.is_plain_object(project_memory._initial_planning._confirmed_plan)
  ) {
    return project_memory._initial_planning._confirmed_plan;
  }

  return undefined;
}

export function read_xvibe_semantic_generation_plan_from_project_memory(
  project_memory: unknown,
): XVibeSemanticGenerationPlanResult | undefined {
  if (!_xu.is_plain_object(project_memory)) return undefined;

  if (_xu.is_plain_object(project_memory._semantic_generation_plan)) {
    const raw = project_memory._semantic_generation_plan as Partial<XVibeSemanticGenerationPlan>;
    if (
      raw._type === "xvibe-semantic-generation-plan" &&
      raw._version === XVIBE_SEMANTIC_GENERATION_PLAN_VERSION
    ) {
      return {
        _ok: true,
        _plan: clone_json(raw as XVibeSemanticGenerationPlan),
      };
    }
    return {
      _ok: false,
      _errors: ["semantic_generation_plan_invalid"],
    };
  }

  const confirmed_plan =
    read_xvibe_confirmed_initial_plan_from_project_memory(project_memory);
  if (confirmed_plan === undefined) return undefined;
  return normalize_xvibe_confirmed_initial_plan_for_generation(confirmed_plan);
}

export function normalize_xvibe_project_memory_semantic_generation_plan(
  project_memory: unknown,
): XVibeSemanticGenerationPlanResult | undefined {
  return read_xvibe_semantic_generation_plan_from_project_memory(project_memory);
}

function merge_arrays_by_id<T extends { _id?: string }>(
  canonical: T[] | undefined,
  fallback: T[] | undefined,
): T[] {
  const result: T[] = [];
  const seen = new Set<string>();
  for (const item of [...(canonical ?? []), ...(fallback ?? [])]) {
    const key = normalize_id(item._id);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}

function merge_bindings(
  canonical: VibeIntentPlan["_bindings"] | undefined,
  fallback: VibeIntentPlan["_bindings"] | undefined,
): VibeIntentPlan["_bindings"] {
  const result: VibeIntentPlan["_bindings"] = [];
  const seen = new Set<string>();
  for (const binding of [...(canonical ?? []), ...(fallback ?? [])]) {
    const key = `${binding._target}::${binding._source}`;
    if (!binding._target || !binding._source || seen.has(key)) continue;
    seen.add(key);
    result.push(binding);
  }
  return result;
}

export function merge_xvibe_semantic_generation_plan_into_intent_plan(
  intent_plan: VibeIntentPlan,
  semantic_plan: XVibeSemanticGenerationPlan | undefined,
): VibeIntentPlan {
  if (!semantic_plan) return intent_plan;
  const semantic_intent = semantic_plan._intent_plan;
  const semantic_artifact_types =
    Array.isArray(semantic_intent._artifact_types)
      ? semantic_intent._artifact_types
      : [];

  return {
    ...intent_plan,
    _intent_type:
      semantic_intent._intent_type ??
      intent_plan._intent_type,
    _artifact_types:
      semantic_artifact_types.length > 0
        ? semantic_artifact_types as VibeIntentPlan["_artifact_types"]
        : intent_plan._artifact_types,
    _entities: merge_arrays_by_id(
      semantic_intent._entities,
      intent_plan._entities,
    ) as VibeIntentPlan["_entities"],
    _actions: merge_arrays_by_id(
      semantic_intent._actions,
      intent_plan._actions,
    ) as VibeIntentPlan["_actions"],
    _bindings: merge_bindings(
      semantic_intent._bindings,
      intent_plan._bindings,
    ),
    _regions: unique_strings([
      ...(semantic_intent._regions ?? []),
      ...intent_plan._regions,
    ]),
    _objects: unique_strings([
      ...(semantic_intent._objects ?? []),
      ...intent_plan._objects,
    ]),
    _xui_objects: unique_strings([
      ...(semantic_intent._xui_objects ?? []),
      ...intent_plan._xui_objects,
    ]),
    _modules: unique_strings([
      ...(semantic_intent._modules ?? []),
      ...intent_plan._modules,
    ]),
    _requires_module:
      semantic_intent._requires_module === true ||
      intent_plan._requires_module === true,
    _module_target:
      semantic_intent._module_target ??
      intent_plan._module_target,
    _module_name:
      semantic_intent._module_name ??
      intent_plan._module_name,
    _module_ops: unique_strings([
      ...(semantic_intent._module_ops ?? []),
      ...intent_plan._module_ops,
    ]),
    _module_reason:
      semantic_intent._module_reason ??
      intent_plan._module_reason,
    _style: {
      ...intent_plan._style,
      ...semantic_intent._style,
    },
    _capabilities: unique_strings([
      ...(semantic_intent._capabilities ?? []),
      ...intent_plan._capabilities,
    ]),
    _crud_ops: unique_strings([
      ...(semantic_intent._crud_ops ?? []),
      ...intent_plan._crud_ops,
    ]),
    _ui_patterns: unique_strings([
      ...(semantic_intent._ui_patterns ?? []),
      ...intent_plan._ui_patterns,
    ]),
    _ui_keywords: unique_strings([
      ...(semantic_intent._ui_keywords ?? []),
      ...intent_plan._ui_keywords,
    ]),
    _flow_keywords: unique_strings([
      ...(semantic_intent._flow_keywords ?? []),
      ...intent_plan._flow_keywords,
    ]),
    _entity_keywords: unique_strings([
      ...(semantic_intent._entity_keywords ?? []),
      ...intent_plan._entity_keywords,
    ]),
  };
}

export function semantic_generation_plan_prompt_lines(
  semantic_plan: XVibeSemanticGenerationPlan | undefined,
): string[] {
  if (!semantic_plan) return [];
  const prompt_payload = {
    _type: semantic_plan._type,
    _source: semantic_plan._source,
    _selected_app_type: semantic_plan._selected_app_type,
    _inferred_archetype: semantic_plan._inferred_archetype,
    _scope: semantic_plan._scope,
    _goal: semantic_plan._goal,
    _semantic_context: semantic_plan._semantic_context,
    _entities: semantic_plan._entities,
    _views: semantic_plan._views,
    _flows: semantic_plan._flows,
    _modules: semantic_plan._modules,
    _capabilities: semantic_plan._capabilities,
    _confirmed_decisions: semantic_plan._confirmed_decisions,
    _inferred_assumptions: semantic_plan._inferred_assumptions,
  };
  return [
    "Confirmed semantic initial plan is authoritative.",
    "Use canonical semantic fields before legacy _proposed compatibility data.",
    "Preserve confirmed IDs, semantic traits, answers, assumptions, scope, and archetype.",
    "Use the compact _semantic_context instead of rediscovering traits from the original prompt.",
    "Do not replace a Custom selected app type with a generic business app.",
    JSON.stringify(prompt_payload),
  ];
}

export function create_xvibe_semantic_generation_plan_from_memory_patch(
  patch: unknown,
): XVibeSemanticGenerationPlanResult | undefined {
  if (!_xu.is_plain_object(patch)) return undefined;
  const confirmed_plan =
    read_xvibe_confirmed_initial_plan_from_project_memory(patch);
  if (confirmed_plan === undefined) return undefined;
  return normalize_xvibe_confirmed_initial_plan_for_generation(
    create_xvibe_initial_planning_from_project_plan({
      _project_plan: confirmed_plan as Record<string, unknown>,
    }),
  );
}
