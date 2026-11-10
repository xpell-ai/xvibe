import { _xu } from "@xpell/core";
import type {
  XVibeInitialPlanningEntity,
  XVibeInitialPlanningFlow,
  XVibeInitialPlanningModule,
  XVibeInitialPlanningQuestionType,
  XVibeInitialPlanningValue,
  XVibeInitialPlanningView,
} from "./InitialPlanningContract.js";
import type { XVibePlannerVersion } from "./InitialPlanningVersion.js";

export const XVIBE_PLANNER_V2_CANONICAL_PLAN_VERSION = 1;
export const XVIBE_PLANNER_V2_STARTER_CAPABILITY_CONTRACT_VERSION = 1;

export type XVibePlannerV2Confidence = {
  _score: number;
  _reason?: string;
};

export type XVibePlannerV2ProvenanceSource =
  | "user"
  | "model"
  | "starter"
  | "xvibe"
  | "default"
  | "system";

export type XVibePlannerV2Provenance = {
  _source: XVibePlannerV2ProvenanceSource;
  _source_id?: string;
  _confidence?: XVibePlannerV2Confidence;
};

export type XVibePlannerV2SemanticConceptKind =
  | "domain"
  | "entity"
  | "record"
  | "metric"
  | "unit"
  | "time"
  | "action"
  | "goal"
  | "constraint"
  | "audience"
  | "integration"
  | "unknown";

export type XVibePlannerV2SemanticConcept = {
  _concept_id: string;
  _kind: XVibePlannerV2SemanticConceptKind;
  _label: string;
  _description?: string;
  _aliases?: string[];
  _attributes?: Record<string, unknown>;
  _relations?: Array<{
    _relation: string;
    _target_concept_id: string;
  }>;
  _provenance: XVibePlannerV2Provenance;
};

export type XVibePlannerV2SemanticSourceContext = {
  _message: string;
  _app_id?: string;
  _env?: string;
  _conversation_id?: string;
  _starter_id?: string;
  _starter_shape?: XVibePlannerV2StarterShape;
};

export type XVibePlannerV2SemanticInterpretation = {
  _type: "xvibe-planner-v2-semantic-interpretation";
  _purpose: string;
  _summary?: string;
  _domain_label?: string;
  _audience?: string;
  _concepts: XVibePlannerV2SemanticConcept[];
  _unresolved_information: Array<{
    _id: string;
    _label: string;
    _reason: string;
    _required?: boolean;
  }>;
  _confidence: XVibePlannerV2Confidence;
  _provenance: XVibePlannerV2Provenance;
  _source_context?: XVibePlannerV2SemanticSourceContext;
};

export type XVibePlannerV2StarterShape =
  | "tracker"
  | "dashboard"
  | "cli"
  | "crud"
  | "blank"
  | "custom";

export type XVibePlannerV2StarterCapabilityKind =
  | "record_collection"
  | "metric_collection"
  | "aggregation"
  | "visualization"
  | "command_surface"
  | "argument_schema"
  | "operation_binding"
  | "text_output"
  | "entity_crud"
  | "search"
  | "filtering"
  | "history"
  | "goal_tracking"
  | "navigation"
  | "unknown";

export type XVibePlannerV2StarterDecisionSlot = {
  _id: string;
  _label: string;
  _required: boolean;
  _capability_ids: string[];
  _value_kind?: "concept" | "boolean" | "number" | "text" | "choice" | "list";
};

export type XVibePlannerV2StarterCapability = {
  _id: string;
  _kind: XVibePlannerV2StarterCapabilityKind;
  _label: string;
  _description?: string;
  _requires?: string[];
  _supports?: string[];
  _decision_slots?: string[];
};

export type XVibePlannerV2StarterCapabilityContract = {
  _type: "xvibe-planner-v2-starter-capability-contract";
  _contract_version: typeof XVIBE_PLANNER_V2_STARTER_CAPABILITY_CONTRACT_VERSION;
  _starter_id: string;
  _title?: string;
  _shape: XVibePlannerV2StarterShape;
  _capabilities: XVibePlannerV2StarterCapability[];
  _decision_slots: XVibePlannerV2StarterDecisionSlot[];
  _execution_surfaces?: {
    _primary_container_id?: string;
    _entry_view_id?: string;
    _preferred_view_patterns?: string[];
  };
};

export type XVibePlannerV2CapabilityBinding = {
  _capability_id: string;
  _concept_ids: string[];
  _decision_ids?: string[];
  _status: "planned" | "blocked" | "unsupported" | "missing_optional" | "declined";
  _reason?: string;
};

export type XVibePlannerV2CapabilityPlan = {
  _type: "xvibe-planner-v2-capability-plan";
  _starter_shape: XVibePlannerV2StarterShape;
  _starter_capability_contract: XVibePlannerV2StarterCapabilityContract;
  _bindings: XVibePlannerV2CapabilityBinding[];
};

export type XVibePlannerV2PlanningDecision = {
  _id: string;
  _label: string;
  _value?: XVibeInitialPlanningValue | Record<string, unknown>;
  _state: "missing" | "inferred" | "defaulted" | "answered" | "confirmed" | "blocked" | "skipped";
  _required: boolean;
  _blocks_confirmation?: boolean;
  _capability_id?: string;
  _input_id?: string;
  _provenance?: XVibePlannerV2Provenance;
  _depends_on?: string[];
  _options?: Array<{
    _id: string;
    _label: string;
    _value?: XVibeInitialPlanningValue;
  }>;
  _recommended_value?: XVibeInitialPlanningValue | Record<string, unknown>;
  _recommendation_reason?: string;
};

export type XVibePlannerV2PlanningQuestion = {
  _id: string;
  _decision_id: string;
  _type: XVibeInitialPlanningQuestionType;
  _question: string;
  _required: boolean;
  _blocks_confirmation: boolean;
  _options?: Array<{
    _id: string;
    _label: string;
  }>;
  _recommended_value?: XVibeInitialPlanningValue;
  _reason?: string;
};

export type XVibePlannerV2Readiness = {
  _status: "draft" | "awaiting_decisions" | "ready_for_confirmation" | "confirmed" | "blocked";
  _ready: boolean;
  _blockers: Array<{
    _id: string;
    _message: string;
    _decision_id?: string;
  }>;
  _warnings: Array<{
    _id: string;
    _message: string;
  }>;
};

export type XVibePlannerV2CompiledFieldType =
  | "text"
  | "number"
  | "date"
  | "datetime"
  | "boolean"
  | "choice";

export type XVibePlannerV2CompiledField = {
  _id: string;
  _title: string;
  _type: XVibePlannerV2CompiledFieldType;
  _required?: boolean;
  _purpose?: string;
  _semantic_concept_ids?: string[];
  _unit_concept_id?: string;
  _options?: Array<{
    _id: string;
    _label: string;
    _semantic_concept_id?: string;
  }>;
  _provenance?: XVibePlannerV2Provenance;
};

export type XVibePlannerV2CompiledEntity = XVibeInitialPlanningEntity & {
  _semantic_concept_ids?: string[];
  _fields_detailed?: XVibePlannerV2CompiledField[];
  _provenance?: XVibePlannerV2Provenance;
};

export type XVibePlannerV2CompiledView = XVibeInitialPlanningView & {
  _semantic_concept_ids?: string[];
  _view_kind?: "tracker_main" | "tracker_history" | "summary" | "detail" | "custom";
  _provenance?: XVibePlannerV2Provenance;
};

export type XVibePlannerV2CompiledFlow = XVibeInitialPlanningFlow & {
  _semantic_concept_ids?: string[];
  _flow_kind?: "create_record" | "update_record" | "delete_record" | "record_action" | "custom";
  _target_entity_id?: string;
  _provenance?: XVibePlannerV2Provenance;
};

export type XVibePlannerV2TrackerAggregation = {
  _id: string;
  _label: string;
  _metric_field_id?: string;
  _period_field_id?: string;
  _operation: "sum" | "count";
  _period?: string;
  _semantic_concept_ids?: string[];
};

export type XVibePlannerV2TrackerCompiledProposal = {
  _type: "xvibe-planner-v2-tracker-compiled-proposal";
  _primary_entity_id?: string;
  _primary_record_concept_id?: string;
  _metric_field_ids: string[];
  _time_field_id?: string;
  _history_enabled: boolean;
  _goal_tracking: {
    _enabled: boolean;
    _decision_id?: string;
    _status: "planned" | "missing_optional" | "blocked" | "declined";
    _value?: XVibeInitialPlanningValue | Record<string, unknown>;
  };
  _aggregations: XVibePlannerV2TrackerAggregation[];
  _record_action_flow_ids: string[];
};

export type XVibePlannerV2CompiledApplicationProposal = {
  _entities: XVibePlannerV2CompiledEntity[];
  _views: XVibePlannerV2CompiledView[];
  _flows: XVibePlannerV2CompiledFlow[];
  _modules: XVibeInitialPlanningModule[];
  _tracker?: XVibePlannerV2TrackerCompiledProposal;
};

export type XVibePlannerV2CanonicalApplicationPlan = {
  _type: "xvibe-planner-v2-canonical-application-plan";
  _contract_version: typeof XVIBE_PLANNER_V2_CANONICAL_PLAN_VERSION;
  _planner_version: Extract<XVibePlannerVersion, "v2">;
  _intent: XVibePlannerV2SemanticInterpretation | null;
  _concepts: XVibePlannerV2SemanticConcept[];
  _capability_plan: XVibePlannerV2CapabilityPlan | null;
  _decisions: XVibePlannerV2PlanningDecision[];
  _compiled_application: XVibePlannerV2CompiledApplicationProposal;
  _questions: XVibePlannerV2PlanningQuestion[];
  _readiness: XVibePlannerV2Readiness;
};

export type XVibePlannerV2ValidationResult<T> =
  | {
    _ok: true;
    _value: T;
    _warnings: string[];
  }
  | {
    _ok: false;
    _errors: string[];
    _warnings: string[];
  };

function capability(
  input: Omit<XVibePlannerV2StarterCapability, "_label"> & {
    _label?: string;
  },
): XVibePlannerV2StarterCapability {
  return {
    ...input,
    _label: input._label ??
      input._id
        .replace(/_/gu, " ")
        .replace(/\b\w/gu, (character) => character.toLocaleUpperCase()),
  };
}

function decision_slot(
  input: XVibePlannerV2StarterDecisionSlot,
): XVibePlannerV2StarterDecisionSlot {
  return input;
}

function starter_shape_from_id(value: unknown): XVibePlannerV2StarterShape {
  if (typeof value !== "string") return "custom";
  const normalized = value.trim().toLocaleLowerCase();
  if (normalized === "list" || normalized === "tracker" || normalized === "list-tracker") {
    return "tracker";
  }
  if (normalized === "dashboard") return "dashboard";
  if (normalized === "cli" || normalized === "command-line") return "cli";
  if (normalized === "crud" || normalized === "data-app") return "crud";
  if (normalized === "empty" || normalized === "blank") return "blank";
  return "custom";
}

function starter_capabilities_for_shape(
  shape: XVibePlannerV2StarterShape,
): XVibePlannerV2StarterCapability[] {
  if (shape === "tracker") {
    return [
      capability({
        _id: "record_collection",
        _kind: "record_collection",
        _requires: ["primary_record"],
        _supports: ["create", "edit", "history"],
        _decision_slots: ["primary_record"],
      }),
      capability({
        _id: "metric_tracking",
        _kind: "metric_collection",
        _supports: ["units", "periods", "goals"],
        _decision_slots: ["primary_metric", "tracking_period", "goal"],
      }),
      capability({
        _id: "aggregation",
        _kind: "aggregation",
        _supports: ["sum", "count", "periods"],
        _decision_slots: ["primary_metric", "tracking_period"],
      }),
      capability({
        _id: "history",
        _kind: "history",
        _supports: ["timeline", "activity"],
      }),
      capability({
        _id: "goal_tracking",
        _kind: "goal_tracking",
        _supports: ["target", "progress"],
        _decision_slots: ["goal"],
      }),
    ];
  }

  if (shape === "dashboard") {
    return [
      capability({
        _id: "metric_collection",
        _kind: "metric_collection",
        _requires: ["metrics"],
        _supports: ["cards", "trends"],
        _decision_slots: ["metrics"],
      }),
      capability({
        _id: "aggregation",
        _kind: "aggregation",
        _supports: ["sum", "count", "change", "periods"],
        _decision_slots: ["aggregation_period"],
      }),
      capability({
        _id: "visualization",
        _kind: "visualization",
        _supports: ["summary", "table", "chart"],
        _decision_slots: ["visualization_priority"],
      }),
      capability({
        _id: "filtering",
        _kind: "filtering",
        _supports: ["time_range", "status", "category"],
      }),
    ];
  }

  if (shape === "cli") {
    return [
      capability({
        _id: "command_surface",
        _kind: "command_surface",
        _requires: ["commands"],
        _supports: ["commands", "subcommands"],
        _decision_slots: ["commands"],
      }),
      capability({
        _id: "argument_schema",
        _kind: "argument_schema",
        _supports: ["arguments", "options", "flags"],
      }),
      capability({
        _id: "operation_binding",
        _kind: "operation_binding",
        _supports: ["module_ops", "external_operations"],
      }),
      capability({
        _id: "text_output",
        _kind: "text_output",
        _supports: ["plain_text", "tables", "status"],
      }),
    ];
  }

  if (shape === "crud") {
    return [
      capability({
        _id: "entity_crud",
        _kind: "entity_crud",
        _requires: ["primary_entity"],
        _supports: ["create", "read", "update", "delete"],
        _decision_slots: ["primary_entity", "fields"],
      }),
      capability({
        _id: "search",
        _kind: "search",
        _supports: ["text_search"],
      }),
      capability({
        _id: "filtering",
        _kind: "filtering",
        _supports: ["field_filters"],
      }),
    ];
  }

  return [];
}

function starter_decision_slots_for_shape(
  shape: XVibePlannerV2StarterShape,
): XVibePlannerV2StarterDecisionSlot[] {
  if (shape === "tracker") {
    return [
      decision_slot({
        _id: "primary_record",
        _label: "Primary record",
        _required: true,
        _capability_ids: ["record_collection"],
        _value_kind: "concept",
      }),
      decision_slot({
        _id: "primary_metric",
        _label: "Primary metric",
        _required: false,
        _capability_ids: ["metric_tracking"],
        _value_kind: "concept",
      }),
      decision_slot({
        _id: "tracking_period",
        _label: "Tracking period",
        _required: false,
        _capability_ids: ["metric_tracking"],
        _value_kind: "choice",
      }),
      decision_slot({
        _id: "goal",
        _label: "Goal",
        _required: false,
        _capability_ids: ["metric_tracking"],
        _value_kind: "number",
      }),
    ];
  }

  if (shape === "dashboard") {
    return [
      decision_slot({
        _id: "metrics",
        _label: "Metrics",
        _required: true,
        _capability_ids: ["metric_collection"],
        _value_kind: "list",
      }),
      decision_slot({
        _id: "aggregation_period",
        _label: "Aggregation period",
        _required: false,
        _capability_ids: ["aggregation"],
        _value_kind: "choice",
      }),
      decision_slot({
        _id: "visualization_priority",
        _label: "Visualization priority",
        _required: false,
        _capability_ids: ["visualization"],
        _value_kind: "choice",
      }),
    ];
  }

  if (shape === "cli") {
    return [
      decision_slot({
        _id: "commands",
        _label: "Commands",
        _required: true,
        _capability_ids: ["command_surface"],
        _value_kind: "list",
      }),
    ];
  }

  if (shape === "crud") {
    return [
      decision_slot({
        _id: "primary_entity",
        _label: "Primary entity",
        _required: true,
        _capability_ids: ["entity_crud"],
        _value_kind: "concept",
      }),
      decision_slot({
        _id: "fields",
        _label: "Fields",
        _required: true,
        _capability_ids: ["entity_crud"],
        _value_kind: "list",
      }),
    ];
  }

  return [];
}

export function create_xvibe_planner_v2_starter_capability_contract(input: {
  _starter_id?: unknown;
  _title?: unknown;
  _entry_view_id?: unknown;
}): XVibePlannerV2StarterCapabilityContract {
  const starter_id =
    typeof input._starter_id === "string" && input._starter_id.trim().length > 0
      ? input._starter_id.trim()
      : "custom";
  const shape = starter_shape_from_id(starter_id);
  return {
    _type: "xvibe-planner-v2-starter-capability-contract",
    _contract_version: XVIBE_PLANNER_V2_STARTER_CAPABILITY_CONTRACT_VERSION,
    _starter_id: starter_id,
    ...(typeof input._title === "string" && input._title.trim().length > 0
      ? { _title: input._title.trim() }
      : {}),
    _shape: shape,
    _capabilities: starter_capabilities_for_shape(shape),
    _decision_slots: starter_decision_slots_for_shape(shape),
    _execution_surfaces: {
      ...(typeof input._entry_view_id === "string" && input._entry_view_id.trim().length > 0
        ? { _entry_view_id: input._entry_view_id.trim() }
        : {}),
    },
  };
}

export function create_xvibe_planner_v2_empty_canonical_application_plan(input: {
  _starter_capability_contract: XVibePlannerV2StarterCapabilityContract;
  _blocker_id: string;
  _blocker_message: string;
}): XVibePlannerV2CanonicalApplicationPlan {
  return {
    _type: "xvibe-planner-v2-canonical-application-plan",
    _contract_version: XVIBE_PLANNER_V2_CANONICAL_PLAN_VERSION,
    _planner_version: "v2",
    _intent: null,
    _concepts: [],
    _capability_plan: {
      _type: "xvibe-planner-v2-capability-plan",
      _starter_shape: input._starter_capability_contract._shape,
      _starter_capability_contract: input._starter_capability_contract,
      _bindings: [],
    },
    _decisions: [],
    _compiled_application: {
      _entities: [],
      _views: [],
      _flows: [],
      _modules: [],
    },
    _questions: [],
    _readiness: {
      _status: "blocked",
      _ready: false,
      _blockers: [
        {
          _id: input._blocker_id,
          _message: input._blocker_message,
        },
      ],
      _warnings: [],
    },
  };
}

function is_non_empty_string(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

const SEMANTIC_CONCEPT_KINDS = new Set<XVibePlannerV2SemanticConceptKind>([
  "domain",
  "entity",
  "record",
  "metric",
  "unit",
  "time",
  "action",
  "goal",
  "constraint",
  "audience",
  "integration",
  "unknown",
]);

const SEMANTIC_PROVENANCE_SOURCES = new Set<XVibePlannerV2ProvenanceSource>([
  "user",
  "model",
  "starter",
  "xvibe",
  "default",
  "system",
]);

const PLANNER_V2_FORBIDDEN_SEMANTIC_OUTPUT_KEYS = new Set([
  "_module",
  "module",
  "_op",
  "op",
  "_params",
  "params",
  "_x",
  "x",
  "_xem",
  "xem",
  "_xdata",
  "xdata",
  "_execution_payload",
  "execution_payload",
  "_execution_graph",
  "execution_graph",
  "_compiled_application",
  "compiled_application",
  "_entities",
  "entities",
  "_views",
  "views",
  "_flows",
  "flows",
  "_modules",
  "modules",
  "_entity_id",
  "entity_id",
  "_view_id",
  "view_id",
  "_flow_id",
  "flow_id",
  "_module_id",
  "module_id",
  "_persistence_path",
  "persistence_path",
  "_mutation_plan",
  "mutation_plan",
  "_readiness",
  "readiness",
  "_confirmation_state",
  "confirmation_state",
  "_xui",
  "xui",
  "_children",
  "children",
]);

function clamp_confidence_score(value: unknown, fallback = 0.5): number {
  const numeric = typeof value === "number"
    ? value
    : typeof value === "string" && value.trim().length > 0
      ? Number(value)
      : fallback;
  if (!Number.isFinite(numeric)) return fallback;
  return Math.max(0, Math.min(1, numeric));
}

function normalize_confidence(
  value: unknown,
  fallback = 0.5,
): XVibePlannerV2Confidence {
  if (_xu.is_plain_object(value)) {
    return {
      _score: clamp_confidence_score(value._score, fallback),
      ...(is_non_empty_string(value._reason)
        ? { _reason: value._reason.trim() }
        : {}),
    };
  }
  return {
    _score: clamp_confidence_score(value, fallback),
  };
}

function normalize_provenance(
  value: unknown,
  fallback_source: XVibePlannerV2ProvenanceSource,
  fallback_confidence = 0.5,
): XVibePlannerV2Provenance {
  if (_xu.is_plain_object(value)) {
    const source =
      typeof value._source === "string" &&
        SEMANTIC_PROVENANCE_SOURCES.has(value._source as XVibePlannerV2ProvenanceSource)
        ? value._source as XVibePlannerV2ProvenanceSource
        : fallback_source;
    return {
      _source: source,
      ...(is_non_empty_string(value._source_id)
        ? { _source_id: value._source_id.trim() }
        : {}),
      _confidence: normalize_confidence(value._confidence, fallback_confidence),
    };
  }
  return {
    _source: fallback_source,
    _confidence: {
      _score: clamp_confidence_score(fallback_confidence),
    },
  };
}

function normalize_string_array(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const output: string[] = [];
  for (const item of value) {
    if (!is_non_empty_string(item)) continue;
    const normalized = item.trim();
    if (!output.includes(normalized)) output.push(normalized);
  }
  return output;
}

function normalize_concept_id(input: {
  _raw_id?: unknown;
  _kind: XVibePlannerV2SemanticConceptKind;
  _label: string;
  _index: number;
}): string {
  const raw = is_non_empty_string(input._raw_id)
    ? input._raw_id.trim()
    : `${input._kind}_${input._label}`;
  const normalized = raw
    .trim()
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/gu, "_")
    .replace(/^_+|_+$/gu, "")
    .replace(/_+/gu, "_");
  return normalized || `${input._kind}_${input._index + 1}`;
}

function normalize_semantic_concept(
  value: unknown,
  index: number,
): XVibePlannerV2SemanticConcept | null {
  if (!_xu.is_plain_object(value)) return null;
  const label = is_non_empty_string(value._label)
    ? value._label.trim()
    : is_non_empty_string(value.label)
      ? value.label.trim()
      : "";
  if (!label) return null;
  const kind =
    typeof value._kind === "string" &&
      SEMANTIC_CONCEPT_KINDS.has(value._kind as XVibePlannerV2SemanticConceptKind)
      ? value._kind as XVibePlannerV2SemanticConceptKind
      : typeof value.kind === "string" &&
          SEMANTIC_CONCEPT_KINDS.has(value.kind as XVibePlannerV2SemanticConceptKind)
        ? value.kind as XVibePlannerV2SemanticConceptKind
        : "unknown";
  const concept_id = normalize_concept_id({
    _raw_id: value._concept_id ?? value.concept_id,
    _kind: kind,
    _label: label,
    _index: index,
  });
  const relations = Array.isArray(value._relations)
    ? value._relations
      .filter((relation): relation is Record<string, unknown> =>
        _xu.is_plain_object(relation) &&
        is_non_empty_string(relation._relation) &&
        is_non_empty_string(relation._target_concept_id)
      )
      .map((relation) => ({
        _relation: String(relation._relation).trim(),
        _target_concept_id: String(relation._target_concept_id).trim(),
      }))
    : [];
  return {
    _concept_id: concept_id,
    _kind: kind,
    _label: label,
    ...(is_non_empty_string(value._description)
      ? { _description: value._description.trim() }
      : {}),
    _aliases: normalize_string_array(value._aliases),
    ...(_xu.is_plain_object(value._attributes)
      ? { _attributes: JSON.parse(JSON.stringify(value._attributes)) as Record<string, unknown> }
      : {}),
    ...(relations.length > 0 ? { _relations: relations } : {}),
    _provenance: normalize_provenance(value._provenance, "model", 0.7),
  };
}

function normalize_unresolved_information(
  value: unknown,
): XVibePlannerV2SemanticInterpretation["_unresolved_information"] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is Record<string, unknown> =>
      _xu.is_plain_object(item) &&
      is_non_empty_string(item._label ?? item.label) &&
      is_non_empty_string(item._reason ?? item.reason)
    )
    .map((item, index) => {
      const label = String(item._label ?? item.label).trim();
      const raw_id = is_non_empty_string(item._id)
        ? item._id.trim()
        : `unresolved_${label}`;
      return {
        _id: raw_id
          .toLocaleLowerCase()
          .replace(/[^a-z0-9]+/gu, "_")
          .replace(/^_+|_+$/gu, "") || `unresolved_${index + 1}`,
        _label: label,
        _reason: String(item._reason ?? item.reason).trim(),
        ...(typeof item._required === "boolean"
          ? { _required: item._required }
          : {}),
      };
    });
}

function find_forbidden_semantic_output_keys(
  value: unknown,
  path: string[] = [],
  output: string[] = [],
): string[] {
  if (Array.isArray(value)) {
    value.forEach((item, index) =>
      find_forbidden_semantic_output_keys(item, [...path, String(index)], output)
    );
    return output;
  }
  if (!_xu.is_plain_object(value)) return output;
  for (const [key, nested] of Object.entries(value)) {
    if (PLANNER_V2_FORBIDDEN_SEMANTIC_OUTPUT_KEYS.has(key)) {
      output.push([...path, key].join("."));
    }
    find_forbidden_semantic_output_keys(nested, [...path, key], output);
  }
  return output;
}

export function normalize_xvibe_planner_v2_semantic_interpretation(input: {
  _value: unknown;
  _source_context: XVibePlannerV2SemanticSourceContext;
}): XVibePlannerV2ValidationResult<XVibePlannerV2SemanticInterpretation> {
  const value = input._value;
  if (!_xu.is_plain_object(value)) {
    return {
      _ok: false,
      _errors: ["semantic_interpretation_missing"],
      _warnings: [],
    };
  }

  const forbidden_keys = find_forbidden_semantic_output_keys(value);
  if (forbidden_keys.length > 0) {
    return {
      _ok: false,
      _errors: forbidden_keys.map((key) => `semantic_output_forbidden_key:${key}`),
      _warnings: [],
    };
  }

  const warnings: string[] = [];
  const purpose = is_non_empty_string(value._purpose)
    ? value._purpose.trim()
    : is_non_empty_string(value.purpose)
      ? value.purpose.trim()
      : "";
  if (!purpose) {
    return {
      _ok: false,
      _errors: ["semantic_purpose_missing"],
      _warnings: [],
    };
  }

  const raw_concepts = Array.isArray(value._concepts)
    ? value._concepts
    : Array.isArray(value.concepts)
      ? value.concepts
      : [];
  const concepts = raw_concepts
    .map((concept, index) => normalize_semantic_concept(concept, index))
    .filter((concept): concept is XVibePlannerV2SemanticConcept => concept !== null);
  if (raw_concepts.length !== concepts.length) {
    warnings.push("semantic_concepts_normalized_or_dropped");
  }

  const interpretation: XVibePlannerV2SemanticInterpretation = {
    _type: "xvibe-planner-v2-semantic-interpretation",
    _purpose: purpose,
    ...(is_non_empty_string(value._summary)
      ? { _summary: value._summary.trim() }
      : is_non_empty_string(value.summary)
        ? { _summary: value.summary.trim() }
        : {}),
    ...(is_non_empty_string(value._domain_label)
      ? { _domain_label: value._domain_label.trim() }
      : is_non_empty_string(value.domain_label)
        ? { _domain_label: value.domain_label.trim() }
        : {}),
    ...(is_non_empty_string(value._audience)
      ? { _audience: value._audience.trim() }
      : is_non_empty_string(value.audience)
        ? { _audience: value.audience.trim() }
        : {}),
    _concepts: concepts,
    _unresolved_information: normalize_unresolved_information(
      value._unresolved_information ?? value.unresolved_information,
    ),
    _confidence: normalize_confidence(value._confidence ?? value.confidence, 0.7),
    _provenance: normalize_provenance(value._provenance, "model", 0.7),
    _source_context: JSON.parse(JSON.stringify(input._source_context)) as XVibePlannerV2SemanticSourceContext,
  };

  return {
    _ok: true,
    _value: interpretation,
    _warnings: warnings,
  };
}

export function validate_xvibe_planner_v2_semantic_interpretation(input: {
  _value: unknown;
  _source_context: XVibePlannerV2SemanticSourceContext;
}): XVibePlannerV2ValidationResult<XVibePlannerV2SemanticInterpretation> {
  return normalize_xvibe_planner_v2_semantic_interpretation(input);
}

function validate_starter_capability_contract_errors(
  value: unknown,
): string[] {
  const errors: string[] = [];
  if (!_xu.is_plain_object(value)) return ["starter_capability_contract_missing"];
  if (value._type !== "xvibe-planner-v2-starter-capability-contract") {
    errors.push("starter_capability_contract_type_invalid");
  }
  if (
    value._contract_version !==
    XVIBE_PLANNER_V2_STARTER_CAPABILITY_CONTRACT_VERSION
  ) {
    errors.push("starter_capability_contract_version_invalid");
  }
  if (!is_non_empty_string(value._starter_id)) {
    errors.push("starter_id_missing");
  }
  if (!is_non_empty_string(value._shape)) {
    errors.push("starter_shape_missing");
  }
  if (!Array.isArray(value._capabilities)) {
    errors.push("starter_capabilities_missing");
  }
  if (!Array.isArray(value._decision_slots)) {
    errors.push("starter_decision_slots_missing");
  }
  return errors;
}

export function validate_xvibe_planner_v2_starter_capability_contract(
  value: unknown,
): XVibePlannerV2ValidationResult<XVibePlannerV2StarterCapabilityContract> {
  const errors = validate_starter_capability_contract_errors(value);
  if (errors.length > 0) {
    return {
      _ok: false,
      _errors: errors,
      _warnings: [],
    };
  }
  return {
    _ok: true,
    _value: JSON.parse(JSON.stringify(value)) as XVibePlannerV2StarterCapabilityContract,
    _warnings: [],
  };
}

export function validate_xvibe_planner_v2_canonical_application_plan(
  value: unknown,
): XVibePlannerV2ValidationResult<XVibePlannerV2CanonicalApplicationPlan> {
  const errors: string[] = [];
  if (!_xu.is_plain_object(value)) {
    return {
      _ok: false,
      _errors: ["canonical_application_plan_missing"],
      _warnings: [],
    };
  }
  if (value._type !== "xvibe-planner-v2-canonical-application-plan") {
    errors.push("canonical_application_plan_type_invalid");
  }
  if (value._contract_version !== XVIBE_PLANNER_V2_CANONICAL_PLAN_VERSION) {
    errors.push("canonical_application_plan_version_invalid");
  }
  if (value._planner_version !== "v2") {
    errors.push("planner_version_invalid");
  }
  if (value._intent !== null && !_xu.is_plain_object(value._intent)) {
    errors.push("intent_invalid");
  }
  for (const field of [
    "_concepts",
    "_decisions",
    "_questions",
  ] as const) {
    if (!Array.isArray(value[field])) errors.push(`${field.slice(1)}_missing`);
  }
  if (!_xu.is_plain_object(value._compiled_application)) {
    errors.push("compiled_application_missing");
  } else {
    for (const field of ["_entities", "_views", "_flows", "_modules"] as const) {
      if (!Array.isArray(value._compiled_application[field])) {
        errors.push(`compiled_application_${field.slice(1)}_missing`);
      }
    }
  }
  if (!_xu.is_plain_object(value._readiness)) {
    errors.push("readiness_missing");
  } else {
    if (typeof value._readiness._ready !== "boolean") {
      errors.push("readiness_ready_invalid");
    }
    if (!Array.isArray(value._readiness._blockers)) {
      errors.push("readiness_blockers_missing");
    }
    if (!Array.isArray(value._readiness._warnings)) {
      errors.push("readiness_warnings_missing");
    }
  }
  if (value._capability_plan !== null && !_xu.is_plain_object(value._capability_plan)) {
    errors.push("capability_plan_invalid");
  } else if (_xu.is_plain_object(value._capability_plan)) {
    errors.push(
      ...validate_starter_capability_contract_errors(
        value._capability_plan._starter_capability_contract,
      ).map((error) => `capability_plan_${error}`),
    );
  }

  if (errors.length > 0) {
    return {
      _ok: false,
      _errors: errors,
      _warnings: [],
    };
  }

  return {
    _ok: true,
    _value: JSON.parse(JSON.stringify(value)) as XVibePlannerV2CanonicalApplicationPlan,
    _warnings: [],
  };
}
