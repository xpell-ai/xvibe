import type {
  XVibeInitialPlanningAnswer,
  XVibeInitialPlanningArchetype,
  XVibeInitialPlanningFact,
  XVibeInitialPlanningOutput,
  XVibeInitialPlanningQuestion,
  XVibeInitialPlanningState,
  XVibeInitialPlanningValue,
} from "./InitialPlanningContract.js";
import {
  create_xvibe_initial_planning_from_project_plan,
  validate_xvibe_initial_planning_output,
} from "./InitialPlanningContract.js";
import {
  select_xvibe_adaptive_initial_planning_questions,
} from "./InitialPlanningQuestionSelection.js";
import type {
  XVibeInitialSemanticObjectTrait,
  XVibeInitialSemanticPattern,
} from "./InitialSemanticGrammar.js";

export type XVibeInitialPlanningReadinessSection =
  | "lifecycle"
  | "validation"
  | "facts"
  | "answers"
  | "questions"
  | "entities"
  | "views"
  | "flows"
  | "modules"
  | "capabilities"
  | "assumptions"
  | "warnings"
  | "milestones";

export type XVibeInitialPlanningReadinessBlocker = {
  _id: string;
  _message: string;
  _section: XVibeInitialPlanningReadinessSection;
  _question_id?: string;
};

export type XVibeInitialPlanningReadinessWarning = {
  _id: string;
  _message: string;
  _section: XVibeInitialPlanningReadinessSection;
  _question_id?: string;
};

export type XVibeInitialPlanningDecisionSummary = {
  _id: string;
  _label: string;
  _value: XVibeInitialPlanningValue;
  _state: XVibeInitialPlanningState;
  _source?: string;
  _affected_plan_sections: XVibeInitialPlanningReadinessSection[];
};

export type XVibeInitialPlanningDecisionEffect = {
  _decision_id: string;
  _question_id: string;
  _value: XVibeInitialPlanningValue;
  _state: XVibeInitialPlanningState;
  _affected_plan_sections: XVibeInitialPlanningReadinessSection[];
  _source?: string;
};

export type XVibeInitialPlanningConfirmationSummary = {
  _goal: string;
  _scope: XVibeInitialPlanningOutput["_scope"];
  _archetype: XVibeInitialPlanningArchetype;
  _confirmed_decisions: XVibeInitialPlanningDecisionSummary[];
  _inferred_assumptions: XVibeInitialPlanningDecisionSummary[];
  _proposed_entities: string[];
  _proposed_views: string[];
  _proposed_flows: string[];
  _capabilities: string[];
  _milestones: string[];
  _warnings: string[];
  _blockers: string[];
};

export type XVibeInitialPlanningConfirmationReadiness = {
  _type: "xvibe-initial-planning-confirmation-readiness";
  _ready: boolean;
  _blockers: XVibeInitialPlanningReadinessBlocker[];
  _warnings: XVibeInitialPlanningReadinessWarning[];
  _unresolved_required_decisions: string[];
  _unresolved_optional_decisions: string[];
  _confirmed_decisions: XVibeInitialPlanningDecisionSummary[];
  _inferred_assumptions: XVibeInitialPlanningDecisionSummary[];
  _decision_effects: XVibeInitialPlanningDecisionEffect[];
  _summary: XVibeInitialPlanningConfirmationSummary;
  _normalized_plan: XVibeInitialPlanningOutput;
};

type SemanticObjectReadinessContext = {
  _object_id: string;
  _label: string;
  _entity_ids: string[];
  _view_ids: string[];
  _add_flow_ids: string[];
  _update_flow_ids: string[];
  _lifecycle_flow_ids: string[];
  _detail_view_ids: string[];
};

const DECISION_SECTION_HINTS: Record<string, XVibeInitialPlanningReadinessSection[]> = {
  purpose_clarification: ["facts", "answers"],
  primary_user: ["facts", "answers", "views"],
  core_entities: ["entities", "views", "flows"],
  first_workflow: ["flows", "milestones"],
  authentication: ["capabilities", "modules"],
  list_structure: ["entities", "views", "flows", "milestones"],
  list_item_fields: ["entities", "views", "flows"],
  completed_item_behavior: ["views", "flows"],
  history_behavior: ["views"],
  sync_behavior: ["capabilities", "modules", "assumptions"],
  sync_requirement: ["capabilities", "modules", "assumptions"],
  record_fields: ["entities", "views", "flows"],
  tracking_unit: ["entities", "flows"],
  review_cycle: ["views", "flows"],
  reminder_behavior: ["capabilities", "flows"],
  record_lifecycle: ["entities", "views", "flows"],
  assignment_model: ["entities", "flows"],
  workflow_transitions: ["flows"],
  approval_behavior: ["flows", "capabilities"],
  scheduled_object: ["entities", "views", "flows"],
  time_model: ["entities", "views", "flows"],
  participants: ["entities", "views", "capabilities"],
  availability_conflicts: ["flows", "entities"],
  cancellation_rescheduling: ["flows"],
  content_metadata: ["entities", "views"],
  browse_detail_behavior: ["views"],
  categorization: ["entities", "views"],
  search_filter: ["views", "entities"],
  favorites_or_status: ["entities", "views", "flows"],
  monitored_data: ["entities", "views"],
  key_indicators: ["views", "entities"],
  refresh_behavior: ["views", "modules", "flows"],
  game_mode: ["entities", "views", "flows", "capabilities", "modules"],
  game_objective: ["views", "flows"],
  scoring_model: ["entities", "flows", "capabilities"],
  workflow_concepts: ["flows", "modules"],
  payload_format: ["flows", "modules", "capabilities"],
  response_behavior: ["entities", "flows", "modules"],
  agent_primary_task: ["flows", "capabilities"],
  allowed_actions: ["flows", "capabilities"],
  autonomy_boundaries: ["flows", "capabilities"],
};

const CONFIRMED_STATES = new Set<XVibeInitialPlanningState>([
  "explicit",
  "confirmed",
  "revised",
]);

const RESOLVED_STATES = new Set<XVibeInitialPlanningState>([
  "explicit",
  "confirmed",
  "revised",
  "inferred",
]);

const LOW_CONFIDENCE_THRESHOLD = 0.68;

function clone_json<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function has_value(value: XVibeInitialPlanningValue | undefined): value is XVibeInitialPlanningValue {
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "string") return value.trim().length > 0;
  return typeof value === "boolean" || typeof value === "number";
}

function value_list(value: XVibeInitialPlanningValue | undefined): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string" && value.trim().length > 0) return [value.trim()];
  if (typeof value === "boolean" || typeof value === "number") return [String(value)];
  return [];
}

function normalize_id(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .trim()
    .toLocaleLowerCase()
    .replace(/[-\s]+/gu, "_")
    .replace(/[^a-z0-9_]+/gu, "_")
    .replace(/_+/gu, "_")
    .replace(/^_+|_+$/gu, "");
}

function values_equal(
  left: XVibeInitialPlanningValue | undefined,
  right: XVibeInitialPlanningValue | undefined,
): boolean {
  return JSON.stringify(left ?? null) === JSON.stringify(right ?? null);
}

function normalized_value_list(value: XVibeInitialPlanningValue | undefined): string[] {
  return value_list(value)
    .map((item) => normalize_id(item))
    .filter((item) => item.length > 0)
    .sort();
}

function values_semantically_equal(
  left: XVibeInitialPlanningValue | undefined,
  right: XVibeInitialPlanningValue | undefined,
): boolean {
  if (values_equal(left, right)) return true;
  return JSON.stringify(normalized_value_list(left)) ===
    JSON.stringify(normalized_value_list(right));
}

function answer_for(
  plan: XVibeInitialPlanningOutput,
  decision_id: string,
): XVibeInitialPlanningAnswer | undefined {
  return plan._answers[decision_id] ??
    Object.values(plan._answers).find((answer) => answer._question_id === decision_id);
}

function fact_for(
  plan: XVibeInitialPlanningOutput,
  decision_id: string,
): XVibeInitialPlanningFact | undefined {
  return plan._facts.find((fact) =>
    fact._id === decision_id || fact._question_id === decision_id
  );
}

function question_for(
  plan: XVibeInitialPlanningOutput,
  decision_id: string,
): XVibeInitialPlanningQuestion | undefined {
  return plan._questions.find((question) =>
    question._id === decision_id || question._semantic_key === decision_id
  );
}

function decision_resolved(
  plan: XVibeInitialPlanningOutput,
  decision_id: string,
  options: { _allow_inferred?: boolean } = {},
): boolean {
  const answer = answer_for(plan, decision_id);
  if (
    answer &&
    has_value(answer._value) &&
    (options._allow_inferred ? RESOLVED_STATES : CONFIRMED_STATES).has(answer._state)
  ) {
    return true;
  }

  const fact = fact_for(plan, decision_id);
  if (!fact || !has_value(fact._value)) return false;
  if (options._allow_inferred) return RESOLVED_STATES.has(fact._state);
  return CONFIRMED_STATES.has(fact._state);
}

function has_entity(plan: XVibeInitialPlanningOutput, ids: readonly string[]): boolean {
  const allowed = new Set(ids);
  return plan._proposed_entities.some((entity) => allowed.has(entity._id));
}

function has_view(plan: XVibeInitialPlanningOutput, ids?: readonly string[]): boolean {
  if (!ids) return plan._proposed_views.length > 0;
  const allowed = new Set(ids);
  return plan._proposed_views.some((view) => allowed.has(view._id));
}

function has_flow(plan: XVibeInitialPlanningOutput, ids: readonly string[]): boolean {
  const allowed = new Set(ids);
  return plan._proposed_flows.some((flow) => allowed.has(flow._id));
}

function has_capability(plan: XVibeInitialPlanningOutput, ids: readonly string[]): boolean {
  const allowed = new Set(ids);
  return plan._capabilities.some((capability) => allowed.has(capability._id));
}

function has_module(plan: XVibeInitialPlanningOutput, ids: readonly string[]): boolean {
  const allowed = new Set(ids);
  return plan._proposed_modules.some((module) => allowed.has(module._id));
}

function entity_fields(plan: XVibeInitialPlanningOutput, entity_id: string): string[] {
  return plan._proposed_entities.find((entity) => entity._id === entity_id)?._fields ?? [];
}

function title_from_id(value: string): string {
  return value
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toLocaleUpperCase() + part.slice(1))
    .join(" ");
}

function compact_ids(values: readonly string[]): string[] {
  const result: string[] = [];
  for (const value of values) {
    const id = normalize_id(value);
    if (id && !result.includes(id)) result.push(id);
  }
  return result;
}

function semantic_patterns(plan: XVibeInitialPlanningOutput): XVibeInitialSemanticPattern[] {
  return plan._semantic_traits?._patterns
    .filter((pattern) =>
      pattern._value !== "unknown" &&
      pattern._state !== "unknown" &&
      pattern._confidence >= 0.7
    )
    .map((pattern) => pattern._value) ?? [];
}

function has_semantic_pattern(
  plan: XVibeInitialPlanningOutput,
  pattern: XVibeInitialSemanticPattern,
): boolean {
  return semantic_patterns(plan).includes(pattern);
}

function primary_semantic_object(plan: XVibeInitialPlanningOutput): XVibeInitialSemanticObjectTrait | undefined {
  return plan._semantic_traits?._core_objects
    .filter((object) => object._confidence >= 0.7 && object._state !== "unknown")
    .sort((a, b) => b._confidence - a._confidence || a._id.localeCompare(b._id))[0];
}

function semantic_lifecycle_states(
  plan: XVibeInitialPlanningOutput,
  object_id: string | undefined,
): string[] {
  if (!object_id) return [];
  return plan._semantic_traits?._object_lifecycle.find((item) =>
    item._object_id === object_id &&
    item._confidence >= 0.6 &&
    item._state !== "unknown"
  )?._states ?? [];
}

function semantic_collaboration_required(plan: XVibeInitialPlanningOutput): boolean {
  const traits = plan._semantic_traits;
  return plan._scope === "team" ||
    plan._scope === "business" ||
    plan._scope === "public" ||
    traits?._audience_scope._value === "team" ||
    traits?._audience_scope._value === "business" ||
    traits?._audience_scope._value === "public" ||
    traits?._collaboration_model._value === "collaborative";
}

function semantic_optional_readiness_decisions(plan: XVibeInitialPlanningOutput): Set<string> {
  const optional = new Set<string>();
  if (has_semantic_pattern(plan, "catalog_or_content")) {
    optional.add("search_filter");
  }
  return optional;
}

function semantic_object_ids(plan: XVibeInitialPlanningOutput): SemanticObjectReadinessContext | undefined {
  const object = primary_semantic_object(plan);
  if (!object) return undefined;
  const object_id = normalize_id(object._id);
  const label = object._label || title_from_id(object_id);
  const base = object_id.replace(/_item$/u, "");
  const lifecycle_states = semantic_lifecycle_states(plan, object_id).map(normalize_id);
  const compatibility: Record<string, Partial<SemanticObjectReadinessContext>> = {
    shopping_item: {
      _entity_ids: ["shopping_item"],
      _view_ids: ["shopping_list", "list_overview"],
      _add_flow_ids: ["add_shopping_item"],
      _update_flow_ids: ["edit_shopping_item", "edit_shopping_item_details"],
      _lifecycle_flow_ids: ["mark_purchased", "hide_completed_items", "show_completed_items", "archive_completed_item"],
      _detail_view_ids: ["shopping_item_detail", "shopping_list"],
    },
    task: {
      _entity_ids: ["task"],
      _view_ids: ["todo_list", "task_list_overview"],
      _add_flow_ids: ["add_task"],
      _update_flow_ids: ["edit_task", "edit_task_details"],
      _lifecycle_flow_ids: ["complete_task", "uncomplete_task"],
      _detail_view_ids: ["task_detail", "todo_list"],
    },
    packing_item: {
      _entity_ids: ["packing_item"],
      _view_ids: ["packing_list", "packing_list_overview"],
      _add_flow_ids: ["add_packing_item"],
      _update_flow_ids: ["edit_packing_item", "edit_packing_item_details"],
      _lifecycle_flow_ids: ["mark_packed", "mark_unpacked", "hide_packed_packing_items", "archive_packed_packing_item"],
      _detail_view_ids: ["packing_item_detail", "packing_list"],
    },
    reading_item: {
      _entity_ids: ["reading_item", "book"],
      _view_ids: ["reading_list", "reading_catalog"],
      _add_flow_ids: ["add_reading_item", "add_book"],
      _update_flow_ids: ["edit_reading_item", "update_reading_status"],
      _lifecycle_flow_ids: ["update_reading_status", "show_finished_reading_items"],
      _detail_view_ids: ["reading_item_detail", "book_detail", "reading_list"],
    },
    habit: {
      _entity_ids: ["habit"],
      _view_ids: ["habit_tracker", "habit_history"],
      _add_flow_ids: ["create_habit", "add_habit"],
      _update_flow_ids: ["edit_habit"],
      _lifecycle_flow_ids: ["record_check_in", "log_habit", "show_logged_habits"],
      _detail_view_ids: ["habit_detail", "habit_tracker"],
    },
    expense: {
      _entity_ids: ["expense"],
      _view_ids: ["expense_tracker", "expense_list", "expense_history"],
      _add_flow_ids: ["add_expense", "create_expense"],
      _update_flow_ids: ["edit_expense", "categorize_expense"],
      _lifecycle_flow_ids: ["categorize_expense", "archive_categorized_expense"],
      _detail_view_ids: ["expense_detail", "expense_tracker"],
    },
    issue: {
      _entity_ids: ["issue", "support_ticket", "ticket"],
      _view_ids: ["issue_list", "issue_queue", "queue", "issue_detail"],
      _add_flow_ids: ["create_issue", "create_ticket", "create_record"],
      _update_flow_ids: ["edit_issue", "update_issue", "update_record_status"],
      _lifecycle_flow_ids: ["update_issue_status", "resolve_issue", "update_record_status"],
      _detail_view_ids: ["issue_detail", "issue_list", "queue"],
    },
    appointment: {
      _entity_ids: ["appointment", "booking"],
      _view_ids: ["appointment_scheduler", "schedule", "calendar", "appointment_list"],
      _add_flow_ids: ["schedule_appointment", "create_appointment"],
      _update_flow_ids: ["reschedule_appointment", "edit_appointment"],
      _lifecycle_flow_ids: ["cancel_appointment", "reschedule_appointment"],
      _detail_view_ids: ["appointment_detail", "appointment_scheduler", "calendar"],
    },
    recipe: {
      _entity_ids: ["recipe"],
      _view_ids: ["recipe_catalog", "recipe_list", "recipe_browser"],
      _add_flow_ids: ["add_recipe", "create_recipe"],
      _update_flow_ids: ["edit_recipe", "favorite_recipe"],
      _lifecycle_flow_ids: ["favorite_recipe", "update_recipe_status"],
      _detail_view_ids: ["recipe_detail", "recipe_catalog"],
    },
    metric: {
      _entity_ids: ["metric", "monitored_data"],
      _view_ids: ["dashboard", "monitoring_dashboard"],
      _add_flow_ids: ["refresh_metrics", "load_metrics"],
      _update_flow_ids: ["refresh_metrics", "update_metric"],
      _lifecycle_flow_ids: ["refresh_metrics"],
      _detail_view_ids: ["metric_detail", "dashboard"],
    },
    calorie_entry: {
      _entity_ids: ["calorie_entry"],
      _view_ids: ["calorie_tracker"],
      _add_flow_ids: ["log_calorie_entry", "add_calorie_entry"],
      _update_flow_ids: ["edit_calorie_entry", "edit_calorie_entry_details"],
      _lifecycle_flow_ids: ["review_calorie_entry", "show_reviewed_calorie_entries", "hide_reviewed_calorie_entries", "archive_reviewed_calorie_entry"],
      _detail_view_ids: ["calorie_entry_detail", "calorie_tracker"],
    },
    meal: {
      _entity_ids: ["meal"],
      _view_ids: ["meal_log", "meal_tracker", "dashboard"],
      _add_flow_ids: ["log_meal", "add_meal"],
      _update_flow_ids: ["edit_meal", "edit_meal_details"],
      _lifecycle_flow_ids: ["review_meal", "show_logged_meals", "hide_logged_meals", "archive_logged_meal"],
      _detail_view_ids: ["meal_detail", "meal_log"],
    },
  };
  const mapped = compatibility[object_id];
  const generic_lifecycle_flow_ids = !mapped && lifecycle_states.length >= 2
    ? [`mark_${base}_${lifecycle_states[1]}`, `update_${base}_status`]
    : [];
  return {
    _object_id: object_id,
    _label: label,
    _entity_ids: compact_ids([
      ...(mapped?._entity_ids ?? []),
      object_id,
      normalize_id(label),
    ]),
    _view_ids: compact_ids([
      ...(mapped?._view_ids ?? []),
      `${base}_list`,
      `${base}_tracker`,
      `${base}_catalog`,
      `${base}_dashboard`,
    ]),
    _add_flow_ids: compact_ids([
      ...(mapped?._add_flow_ids ?? []),
      `add_${object_id}`,
      `create_${object_id}`,
    ]),
    _update_flow_ids: compact_ids([
      ...(mapped?._update_flow_ids ?? []),
      `edit_${object_id}`,
      `update_${object_id}`,
    ]),
    _lifecycle_flow_ids: compact_ids([
      ...(mapped?._lifecycle_flow_ids ?? []),
      ...generic_lifecycle_flow_ids,
    ]),
    _detail_view_ids: compact_ids([
      ...(mapped?._detail_view_ids ?? []),
      `${object_id}_detail`,
      `${base}_detail`,
    ]),
  };
}

function push_blocker(
  blockers: XVibeInitialPlanningReadinessBlocker[],
  _id: string,
  _message: string,
  _section: XVibeInitialPlanningReadinessSection,
  _question_id?: string,
): void {
  if (blockers.some((blocker) => blocker._id === _id && blocker._question_id === _question_id)) return;
  blockers.push({
    _id,
    _message,
    _section,
    ...(_question_id ? { _question_id } : {}),
  });
}

function push_warning(
  warnings: XVibeInitialPlanningReadinessWarning[],
  _id: string,
  _message: string,
  _section: XVibeInitialPlanningReadinessSection,
  _question_id?: string,
): void {
  if (warnings.some((warning) => warning._id === _id && warning._question_id === _question_id)) return;
  warnings.push({
    _id,
    _message,
    _section,
    ...(_question_id ? { _question_id } : {}),
  });
}

function sections_for_decision(
  plan: XVibeInitialPlanningOutput,
  decision_id: string,
): XVibeInitialPlanningReadinessSection[] {
  const question = question_for(plan, decision_id);
  const source =
    question?._affected_plan_sections ??
    DECISION_SECTION_HINTS[decision_id] ??
    DECISION_SECTION_HINTS[normalize_id(decision_id)] ??
    ["answers"];
  const normalized: XVibeInitialPlanningReadinessSection[] = [];
  for (const section of source) {
    const id = normalize_id(section);
    const mapped =
      id === "authentication" ? "capabilities" :
        id === "scope" ? "facts" :
          id === "archetype" ? "facts" :
            id === "server_modules" ? "modules" :
              id as XVibeInitialPlanningReadinessSection;
    if (
      [
        "lifecycle",
        "validation",
        "facts",
        "answers",
        "questions",
        "entities",
        "views",
        "flows",
        "modules",
        "capabilities",
        "assumptions",
        "warnings",
        "milestones",
      ].includes(mapped) &&
      !normalized.includes(mapped)
    ) {
      normalized.push(mapped);
    }
  }
  return normalized.length > 0 ? normalized : ["answers"];
}

function fact_label(plan: XVibeInitialPlanningOutput, decision_id: string): string {
  const question = question_for(plan, decision_id);
  if (question?._label) return question._label;
  const fact = fact_for(plan, decision_id);
  if (fact?._label) return fact._label;
  return decision_id
    .split("_")
    .map((part) => part.charAt(0).toLocaleUpperCase() + part.slice(1))
    .join(" ");
}

function confirmed_decisions(
  plan: XVibeInitialPlanningOutput,
): XVibeInitialPlanningDecisionSummary[] {
  const decisions: XVibeInitialPlanningDecisionSummary[] = [];
  for (const [decision_id, answer] of Object.entries(plan._answers)) {
    if (!has_value(answer._value) || !CONFIRMED_STATES.has(answer._state)) continue;
    decisions.push({
      _id: decision_id,
      _label: fact_label(plan, decision_id),
      _value: clone_json(answer._value),
      _state: answer._state,
      ...(answer._source ? { _source: answer._source } : {}),
      _affected_plan_sections: sections_for_decision(plan, decision_id),
    });
  }
  return decisions.sort((a, b) => a._id.localeCompare(b._id));
}

function inferred_assumptions(
  plan: XVibeInitialPlanningOutput,
): XVibeInitialPlanningDecisionSummary[] {
  const result: XVibeInitialPlanningDecisionSummary[] = [];
  for (const fact of [...plan._assumptions, ...plan._facts]) {
    if (!["inferred", "default", "unknown"].includes(fact._state)) continue;
    result.push({
      _id: fact._id,
      _label: fact._label,
      _value: clone_json(fact._value),
      _state: fact._state,
      ...(fact._source ? { _source: fact._source } : {}),
      _affected_plan_sections: sections_for_decision(plan, fact._question_id ?? fact._id),
    });
  }
  return result.sort((a, b) => a._id.localeCompare(b._id));
}

function decision_effects(
  plan: XVibeInitialPlanningOutput,
): XVibeInitialPlanningDecisionEffect[] {
  return Object.entries(plan._answers)
    .filter(([, answer]) => has_value(answer._value))
    .map(([decision_id, answer]) => ({
      _decision_id: decision_id,
      _question_id: answer._question_id,
      _value: clone_json(answer._value),
      _state: answer._state,
      ...(answer._source ? { _source: answer._source } : {}),
      _affected_plan_sections: sections_for_decision(plan, decision_id),
    }))
    .sort((a, b) => a._decision_id.localeCompare(b._decision_id));
}

function assert_decision(
  plan: XVibeInitialPlanningOutput,
  blockers: XVibeInitialPlanningReadinessBlocker[],
  decision_id: string,
  message: string,
  allow_inferred = false,
): void {
  if (decision_resolved(plan, decision_id, { _allow_inferred: allow_inferred })) return;
  push_blocker(blockers, `decision_unresolved:${decision_id}`, message, "answers", decision_id);
}

function assert_trait_decision(
  plan: XVibeInitialPlanningOutput,
  blockers: XVibeInitialPlanningReadinessBlocker[],
  decision_id: string,
  blocker_id: string,
  message: string,
  allow_inferred = false,
): void {
  if (decision_resolved(plan, decision_id, { _allow_inferred: allow_inferred })) return;
  push_blocker(blockers, blocker_id, message, "answers", decision_id);
}

function assert_semantic_entity(
  plan: XVibeInitialPlanningOutput,
  blockers: XVibeInitialPlanningReadinessBlocker[],
  context: SemanticObjectReadinessContext | undefined,
  message: string,
  blocker_id = "required_core_object_missing",
): void {
  if (context && has_entity(plan, context._entity_ids)) return;
  push_blocker(blockers, blocker_id, message, "entities");
}

function assert_semantic_view(
  plan: XVibeInitialPlanningOutput,
  blockers: XVibeInitialPlanningReadinessBlocker[],
  ids: readonly string[],
  blocker_id: string,
  message: string,
): void {
  if (ids.length > 0 && has_view(plan, ids)) return;
  push_blocker(blockers, blocker_id, message, "views");
}

function assert_semantic_flow(
  plan: XVibeInitialPlanningOutput,
  blockers: XVibeInitialPlanningReadinessBlocker[],
  ids: readonly string[],
  blocker_id: string,
  message: string,
): void {
  if (ids.length > 0 && has_flow(plan, ids)) return;
  push_blocker(blockers, blocker_id, message, "flows");
}

function assert_entity_has_any_field(
  plan: XVibeInitialPlanningOutput,
  blockers: XVibeInitialPlanningReadinessBlocker[],
  entity_ids: readonly string[],
  fields: readonly string[],
  blocker_id: string,
  message: string,
): void {
  const expected = new Set(fields.map(normalize_id));
  for (const entity_id of entity_ids) {
    const actual = entity_fields(plan, entity_id).map(normalize_id);
    if (actual.some((field) => expected.has(field))) return;
  }
  push_blocker(blockers, blocker_id, message, "entities");
}

function add_list_or_tracker_minimums(
  plan: XVibeInitialPlanningOutput,
  blockers: XVibeInitialPlanningReadinessBlocker[],
  context: SemanticObjectReadinessContext,
): void {
  assert_trait_decision(
    plan,
    blockers,
    "list_structure",
    "required_list_structure_unresolved",
    "List structure must be resolved before confirmation.",
  );
  assert_trait_decision(
    plan,
    blockers,
    "list_item_fields",
    "required_item_details_unresolved",
    `${context._label} details must be resolved before confirmation.`,
  );
  assert_semantic_entity(plan, blockers, context, `${context._label} entity is required.`);
  assert_semantic_view(
    plan,
    blockers,
    context._view_ids,
    "required_list_view_missing",
    "A usable list or tracker view is required.",
  );
  assert_semantic_flow(
    plan,
    blockers,
    context._add_flow_ids,
    "required_add_flow_missing",
    `Add/create behavior is required for ${context._label}.`,
  );
  assert_semantic_flow(
    plan,
    blockers,
    context._lifecycle_flow_ids.length > 0
      ? context._lifecycle_flow_ids
      : context._update_flow_ids,
    "required_lifecycle_flow_missing",
    `Lifecycle or update behavior is required for ${context._label}.`,
  );

  if (context._object_id === "habit") {
    assert_semantic_flow(
      plan,
      blockers,
      ["record_check_in", "log_habit"],
      "required_check_in_flow_missing",
      "Habit tracker needs check-in behavior.",
    );
    assert_entity_has_any_field(
      plan,
      blockers,
      context._entity_ids,
      ["recurrence", "frequency"],
      "required_recurrence_field_missing",
      "Habit tracker needs recurrence or frequency on the habit model.",
    );
  }

  if (context._object_id === "expense") {
    assert_entity_has_any_field(
      plan,
      blockers,
      context._entity_ids,
      ["amount"],
      "required_expense_amount_missing",
      "Expense tracker needs an amount field.",
    );
    assert_entity_has_any_field(
      plan,
      blockers,
      context._entity_ids,
      ["category"],
      "required_expense_category_missing",
      "Expense tracker needs categorization.",
    );
  }
}

function add_crud_or_record_management_minimums(
  plan: XVibeInitialPlanningOutput,
  blockers: XVibeInitialPlanningReadinessBlocker[],
  context: SemanticObjectReadinessContext,
): void {
  assert_trait_decision(
    plan,
    blockers,
    "record_lifecycle",
    "required_record_lifecycle_unresolved",
    "Record lifecycle must be resolved before confirmation.",
  );
  assert_semantic_entity(plan, blockers, context, `${context._label} record entity is required.`);
  assert_semantic_flow(
    plan,
    blockers,
    context._add_flow_ids,
    "required_create_flow_missing",
    `Create behavior is required for ${context._label}.`,
  );
  assert_semantic_flow(
    plan,
    blockers,
    context._update_flow_ids,
    "required_update_flow_missing",
    `Update behavior is required for ${context._label}.`,
  );
  assert_entity_has_any_field(
    plan,
    blockers,
    context._entity_ids,
    ["status"],
    "required_lifecycle_field_missing",
    "Record lifecycle needs a status field.",
  );
  if (semantic_collaboration_required(plan)) {
    assert_trait_decision(
      plan,
      blockers,
      "assignment_model",
      "required_assignment_unresolved",
      "Assignment must be resolved for collaborative record management.",
    );
  }
}

function add_workflow_minimums(
  plan: XVibeInitialPlanningOutput,
  blockers: XVibeInitialPlanningReadinessBlocker[],
  context: SemanticObjectReadinessContext,
): void {
  const lifecycle = semantic_lifecycle_states(plan, context._object_id);
  if (lifecycle.length < 2) {
    push_blocker(
      blockers,
      "required_lifecycle_states_missing",
      "Workflow lifecycle states are required.",
      "facts",
    );
  }
  assert_trait_decision(
    plan,
    blockers,
    "record_lifecycle",
    "required_workflow_lifecycle_unresolved",
    "Workflow lifecycle must be resolved before confirmation.",
  );
  assert_semantic_flow(
    plan,
    blockers,
    [...context._lifecycle_flow_ids, "workflow_transition", "update_issue_status"],
    "required_workflow_transition_missing",
    "Workflow transition behavior is required.",
  );
  if (semantic_collaboration_required(plan)) {
    assert_trait_decision(
      plan,
      blockers,
      "assignment_model",
      "required_assignment_unresolved",
      "Assignment must be resolved for collaborative workflows.",
    );
  }
}

function add_scheduling_minimums(
  plan: XVibeInitialPlanningOutput,
  blockers: XVibeInitialPlanningReadinessBlocker[],
  context: SemanticObjectReadinessContext,
): void {
  assert_trait_decision(
    plan,
    blockers,
    "time_model",
    "required_scheduling_time_model_unresolved",
    "Scheduling time model must be resolved before confirmation.",
  );
  assert_trait_decision(
    plan,
    blockers,
    "cancellation_rescheduling",
    "required_cancellation_rescheduling_unresolved",
    "Cancellation or rescheduling behavior must be resolved before confirmation.",
  );
  assert_semantic_entity(plan, blockers, context, "Scheduled object entity is required.");
  assert_semantic_view(
    plan,
    blockers,
    context._view_ids,
    "required_scheduling_view_missing",
    "A scheduling or calendar view is required.",
  );
  assert_semantic_flow(
    plan,
    blockers,
    context._add_flow_ids,
    "required_schedule_flow_missing",
    "Create/schedule behavior is required.",
  );
  assert_semantic_flow(
    plan,
    blockers,
    context._lifecycle_flow_ids,
    "required_cancellation_flow_missing",
    "Cancel or reschedule behavior is required.",
  );
}

function add_catalog_or_content_minimums(
  plan: XVibeInitialPlanningOutput,
  blockers: XVibeInitialPlanningReadinessBlocker[],
  context: SemanticObjectReadinessContext,
): void {
  assert_trait_decision(
    plan,
    blockers,
    "content_metadata",
    "required_content_metadata_unresolved",
    "Content metadata must be resolved before confirmation.",
  );
  assert_trait_decision(
    plan,
    blockers,
    "browse_detail_behavior",
    "required_browse_detail_unresolved",
    "Browse and detail behavior must be resolved before confirmation.",
  );
  assert_semantic_entity(plan, blockers, context, `${context._label} content entity is required.`);
  assert_semantic_view(
    plan,
    blockers,
    [...context._view_ids, ...context._detail_view_ids],
    "required_catalog_view_missing",
    "A browse/list catalog view is required.",
  );
  assert_semantic_view(
    plan,
    blockers,
    context._detail_view_ids,
    "required_detail_view_missing",
    "A detail view or equivalent detail behavior is required.",
  );
}

function add_dashboard_or_monitoring_minimums(
  plan: XVibeInitialPlanningOutput,
  blockers: XVibeInitialPlanningReadinessBlocker[],
  context: SemanticObjectReadinessContext | undefined,
): void {
  assert_trait_decision(
    plan,
    blockers,
    "monitored_data",
    "required_monitored_data_unresolved",
    "Monitored data must be defined before confirmation.",
    true,
  );
  assert_trait_decision(
    plan,
    blockers,
    "key_indicators",
    "required_key_indicators_unresolved",
    "Key dashboard indicators must be resolved before confirmation.",
  );
  assert_trait_decision(
    plan,
    blockers,
    "refresh_behavior",
    "required_refresh_behavior_unresolved",
    "Dashboard refresh behavior must be resolved before confirmation.",
  );
  if (context) {
    assert_semantic_entity(plan, blockers, context, "Monitored data entity is required.", "required_monitored_data_missing");
  } else if (plan._proposed_entities.length === 0 && plan._facts.every((fact) => fact._id !== "monitored_data")) {
    push_blocker(blockers, "required_monitored_data_missing", "Monitored data or source is required.", "entities");
  }
  assert_semantic_view(
    plan,
    blockers,
    context?._view_ids ?? ["dashboard", "monitoring_dashboard"],
    "required_dashboard_view_missing",
    "A dashboard or monitoring view is required.",
  );
}

function answer_value_has(
  plan: XVibeInitialPlanningOutput,
  decision_id: string,
  expected: string,
): boolean {
  const normalized = normalize_id(expected);
  const answer = answer_for(plan, decision_id);
  if (answer && value_list(answer._value).some((value) => normalize_id(value) === normalized)) return true;
  const fact = fact_for(plan, decision_id);
  return fact ? value_list(fact._value).some((value) => normalize_id(value) === normalized) : false;
}

function add_archetype_minimums(
  plan: XVibeInitialPlanningOutput,
  blockers: XVibeInitialPlanningReadinessBlocker[],
): void {
  const archetype = plan._inferred_archetype;
  if (archetype === "ambiguous_custom" || archetype === "unknown") {
    push_blocker(
      blockers,
      "archetype_unresolved",
      "The app archetype is still ambiguous.",
      "facts",
    );
    return;
  }

  if (archetype === "personal_list" || archetype === "nutrition") {
    assert_decision(plan, blockers, "list_structure", "List structure must be resolved before confirmation.");
    if (!has_view(plan)) {
      push_blocker(blockers, "personal_list_view_missing", "A personal list needs at least one usable view.", "views");
    }
    if (!has_entity(plan, ["shopping_item", "list_item", "task", "meal"])) {
      push_blocker(blockers, "personal_list_item_entity_missing", "A personal list needs an item entity or equivalent core data concept.", "entities");
    }
    if (!has_flow(plan, ["add_shopping_item", "add_list_item", "add_task", "log_meal"])) {
      push_blocker(blockers, "personal_list_add_flow_missing", "A personal list needs an add-item flow.", "flows");
    }
    if (!has_flow(plan, ["mark_purchased", "mark_item_complete", "complete_task", "edit_task", "edit_task_details", "edit_shopping_item", "edit_item_details"])) {
      push_blocker(blockers, "personal_list_update_or_complete_flow_missing", "A personal list needs an update or completion flow.", "flows");
    }
    return;
  }

  if (archetype === "api") {
    assert_decision(plan, blockers, "workflow_concepts", "API incoming work must be resolved.", true);
    assert_decision(plan, blockers, "payload_format", "API payload behavior must be resolved.");
    assert_decision(plan, blockers, "response_behavior", "API response behavior must be resolved.");
    assert_decision(plan, blockers, "authentication", "API authentication decision must be resolved.");
    if (!has_flow(plan, ["handle_request", "receive_webhook", "process_uploaded_file", "return_immediate_result", "return_job_status"])) {
      push_blocker(blockers, "api_flow_missing", "An API plan needs a request or response flow.", "flows");
    }
    return;
  }

  if (archetype === "game") {
    assert_decision(plan, blockers, "game_mode", "Game mode must be resolved.", true);
    assert_decision(plan, blockers, "game_objective", "Game objective or core loop must be resolved.");
    if (!has_view(plan, ["game_play", "lobby"])) {
      push_blocker(blockers, "game_playable_view_missing", "A game plan needs a playable view or equivalent.", "views");
    }
    if (!has_flow(plan, ["start_game", "single_player_loop", "game_objective_loop"])) {
      push_blocker(blockers, "game_core_loop_missing", "A game plan needs a core playable loop.", "flows");
    }
    if (
      answer_value_has(plan, "game_mode", "multiplayer") &&
      !has_capability(plan, ["multiplayer_sessions"])
    ) {
      push_blocker(blockers, "multiplayer_capability_missing", "A multiplayer game needs multiplayer session capability.", "capabilities");
    }
    return;
  }

  if (archetype === "agent") {
    assert_decision(plan, blockers, "primary_user", "Agent target user must be resolved.", true);
    if (
      !decision_resolved(plan, "agent_primary_task", { _allow_inferred: true }) &&
      !decision_resolved(plan, "workflow_concepts", { _allow_inferred: true })
    ) {
      push_blocker(
        blockers,
        "decision_unresolved:agent_primary_task",
        "Agent primary task must be resolved.",
        "answers",
        "agent_primary_task",
      );
    }
    assert_decision(plan, blockers, "allowed_actions", "Agent allowed actions must be resolved.");
    assert_decision(plan, blockers, "autonomy_boundaries", "Agent autonomy or approval boundary must be resolved.");
    if (!has_capability(plan, ["ai_assistant"])) {
      push_blocker(blockers, "agent_ai_capability_missing", "An agent plan needs AI assistant capability.", "capabilities");
    }
    return;
  }

  if (
    archetype === "business_app" ||
    archetype === "record_management" ||
    archetype === "crm" ||
    archetype === "inventory" ||
    archetype === "dashboard" ||
    archetype === "playlist"
  ) {
    assert_decision(plan, blockers, "primary_user", "Business roles must be resolved.", true);
    assert_decision(plan, blockers, "core_entities", "Core business records must be resolved.", true);
    assert_decision(plan, blockers, "first_workflow", "Primary business workflow must be resolved.");
    assert_decision(plan, blockers, "authentication", "Business authentication decision must be resolved.");
    if (!has_entity(plan, ["business_record", "record", "customer", "product", "metric", "playlist", "support_ticket", "request"])) {
      push_blocker(blockers, "business_record_entity_missing", "A business plan needs a core record or entity.", "entities");
    }
    if (!has_flow(plan, ["create_record", "create_customer", "create_product", "refresh_metrics", "create_playlist", "update_record_status"])) {
      push_blocker(blockers, "business_primary_flow_missing", "A business plan needs a primary workflow.", "flows");
    }
  }
}

function should_use_trait_readiness(plan: XVibeInitialPlanningOutput): boolean {
  const patterns = semantic_patterns(plan);
  if (patterns.length === 0) return false;
  const archetype = plan._inferred_archetype;
  if (archetype === "game" || archetype === "api" || archetype === "agent") return false;
  if (archetype === "crm" || archetype === "inventory" || archetype === "playlist") return false;
  if (archetype === "business_app" && !patterns.includes("dashboard_or_monitoring")) return false;
  if (
    archetype === "record_management" &&
    !patterns.includes("workflow") &&
    primary_semantic_object(plan)?._id !== "issue"
  ) {
    return false;
  }
  return true;
}

function add_trait_minimums(
  plan: XVibeInitialPlanningOutput,
  blockers: XVibeInitialPlanningReadinessBlocker[],
): boolean {
  if (!should_use_trait_readiness(plan)) return false;
  const patterns = semantic_patterns(plan);
  const context = semantic_object_ids(plan);

  for (const pattern of patterns) {
    if (pattern === "list_or_tracker") {
      if (context) add_list_or_tracker_minimums(plan, blockers, context);
      else {
        push_blocker(
          blockers,
          "required_core_object_missing",
          "A core list or tracker object is required.",
          "entities",
        );
      }
      continue;
    }

    if (pattern === "crud_or_record_management") {
      if (context) add_crud_or_record_management_minimums(plan, blockers, context);
      else {
        push_blocker(
          blockers,
          "required_core_record_missing",
          "A core record entity is required.",
          "entities",
        );
      }
      continue;
    }

    if (pattern === "workflow") {
      if (context) add_workflow_minimums(plan, blockers, context);
      else {
        push_blocker(
          blockers,
          "required_workflow_object_missing",
          "A workflow object is required.",
          "entities",
        );
      }
      continue;
    }

    if (pattern === "scheduling") {
      if (context) add_scheduling_minimums(plan, blockers, context);
      else {
        push_blocker(
          blockers,
          "required_scheduled_object_missing",
          "A scheduled object is required.",
          "entities",
        );
      }
      continue;
    }

    if (pattern === "catalog_or_content") {
      if (context) add_catalog_or_content_minimums(plan, blockers, context);
      else {
        push_blocker(
          blockers,
          "required_content_entity_missing",
          "A content entity is required.",
          "entities",
        );
      }
      continue;
    }

    if (pattern === "dashboard_or_monitoring") {
      add_dashboard_or_monitoring_minimums(plan, blockers, context);
    }
  }

  return true;
}

function add_lifecycle_blockers(
  plan: XVibeInitialPlanningOutput,
  blockers: XVibeInitialPlanningReadinessBlocker[],
  warnings: XVibeInitialPlanningReadinessWarning[],
): void {
  const selection = select_xvibe_adaptive_initial_planning_questions({
    _inferred_archetype: plan._inferred_archetype,
    _scope: plan._scope,
    _facts: plan._facts,
    _answers: plan._answers,
    _semantic_traits: plan._semantic_traits,
  });
  const unresolved = new Set([
    ...(plan._unanswered_required_question_ids ?? []),
    ...selection._unanswered_required_question_ids,
  ]);
  const semantic_optional = semantic_optional_readiness_decisions(plan);

  for (const question_id of unresolved) {
    if (semantic_optional.has(question_id)) {
      push_warning(
        warnings,
        `optional_decision_unresolved:${question_id}`,
        `Optional planning decision remains unresolved: ${question_id}.`,
        "questions",
        question_id,
      );
      continue;
    }
    push_blocker(
      blockers,
      `required_decision_unresolved:${question_id}`,
      `Required planning decision is unresolved: ${question_id}.`,
      "questions",
      question_id,
    );
  }
  const active_question_id = plan._current_question?._id ?? selection._current_question?._id;
  if (
    active_question_id &&
    !semantic_optional.has(active_question_id)
  ) {
    push_blocker(
      blockers,
      "current_question_active",
      "A current planning question is still active.",
      "lifecycle",
      active_question_id,
    );
  }
  if (plan._planning_status !== "complete") {
    push_blocker(
      blockers,
      "planning_status_not_complete",
      "Semantic planning status is not complete.",
      "lifecycle",
    );
  }
  if (plan._status && plan._status !== "ready-for-confirmation") {
    push_blocker(
      blockers,
      "legacy_status_not_ready",
      "Legacy planning status is not ready for confirmation.",
      "lifecycle",
    );
  }
}

function add_global_minimums(
  plan: XVibeInitialPlanningOutput,
  blockers: XVibeInitialPlanningReadinessBlocker[],
): void {
  if (!has_value(plan._goal)) {
    push_blocker(blockers, "goal_missing", "Plan goal is missing.", "facts");
  }
  if (!has_value(plan._summary)) {
    push_blocker(blockers, "summary_missing", "Plan summary is missing.", "facts");
  }
  if (plan._scope === "unknown") {
    push_blocker(blockers, "scope_unresolved", "Plan scope is unresolved.", "facts");
  }
  if (plan._proposed_entities.length === 0) {
    push_blocker(blockers, "proposed_entities_missing", "No proposed entities are present.", "entities");
  }
  if (plan._proposed_views.length === 0 && plan._inferred_archetype !== "api") {
    push_blocker(blockers, "proposed_views_missing", "No proposed views are present.", "views");
  }
  if (plan._proposed_flows.length === 0) {
    push_blocker(blockers, "proposed_flows_missing", "No proposed flows are present.", "flows");
  }
  if (plan._milestones.length === 0) {
    push_blocker(blockers, "milestones_missing", "No milestones are present.", "milestones");
  }
}

function add_contradiction_blockers(
  plan: XVibeInitialPlanningOutput,
  blockers: XVibeInitialPlanningReadinessBlocker[],
): void {
  for (const [question_id, answer] of Object.entries(plan._answers)) {
    if (!CONFIRMED_STATES.has(answer._state) || !has_value(answer._value)) continue;
    const related_facts = plan._facts.filter((fact) =>
      (fact._id === question_id || fact._question_id === question_id) &&
      CONFIRMED_STATES.has(fact._state) &&
      has_value(fact._value)
    );
    for (const fact of related_facts) {
      if (values_semantically_equal(answer._value, fact._value)) continue;
      push_blocker(
        blockers,
        `contradictory_confirmed_answer:${question_id}`,
        `Confirmed answer conflicts with confirmed fact for ${question_id}.`,
        "answers",
        question_id,
      );
    }
  }
}

function add_non_blocking_warnings(
  plan: XVibeInitialPlanningOutput,
  warnings: XVibeInitialPlanningReadinessWarning[],
): void {
  for (const question of plan._questions) {
    if (question._required) continue;
    if (answer_for(plan, question._id)) continue;
    push_warning(
      warnings,
      `optional_decision_unresolved:${question._id}`,
      `Optional planning decision remains unresolved: ${question._id}.`,
      "questions",
      question._id,
    );
  }
  for (const assumption of [...plan._assumptions, ...plan._facts]) {
    if (assumption._state === "default" || assumption._state === "unknown") {
      push_warning(
        warnings,
        `assumption_unconfirmed:${assumption._id}`,
        `Assumption remains unconfirmed: ${assumption._label}.`,
        "assumptions",
        assumption._question_id,
      );
      continue;
    }
    if (
      assumption._state === "inferred" &&
      assumption._confidence !== undefined &&
      assumption._confidence < LOW_CONFIDENCE_THRESHOLD
    ) {
      push_warning(
        warnings,
        `low_confidence_assumption:${assumption._id}`,
        `Low-confidence inferred assumption remains: ${assumption._label}.`,
        "assumptions",
        assumption._question_id,
      );
    }
  }
  for (const warning of plan._warnings) {
    push_warning(warnings, `plan_warning:${warning}`, warning, "warnings");
  }
}

function optional_unresolved_decisions(plan: XVibeInitialPlanningOutput): string[] {
  return plan._questions
    .filter((question) => question._required === false && !answer_for(plan, question._id))
    .map((question) => question._id);
}

function summary_for(
  plan: XVibeInitialPlanningOutput,
  blockers: XVibeInitialPlanningReadinessBlocker[],
  warnings: XVibeInitialPlanningReadinessWarning[],
  decisions: XVibeInitialPlanningDecisionSummary[],
  assumptions: XVibeInitialPlanningDecisionSummary[],
): XVibeInitialPlanningConfirmationSummary {
  return {
    _goal: plan._goal,
    _scope: plan._scope,
    _archetype: plan._inferred_archetype,
    _confirmed_decisions: decisions,
    _inferred_assumptions: assumptions,
    _proposed_entities: plan._proposed_entities.map((entity) => entity._id),
    _proposed_views: plan._proposed_views.map((view) => view._id),
    _proposed_flows: plan._proposed_flows.map((flow) => flow._id),
    _capabilities: plan._capabilities.map((capability) => capability._id),
    _milestones: plan._milestones.map((milestone) => milestone._id),
    _warnings: warnings.map((warning) => warning._id),
    _blockers: blockers.map((blocker) => blocker._id),
  };
}

export function evaluate_xvibe_initial_planning_confirmation_readiness(
  raw_plan: unknown,
): XVibeInitialPlanningConfirmationReadiness {
  const normalized_plan = create_xvibe_initial_planning_from_project_plan({
    _project_plan: typeof raw_plan === "object" && raw_plan !== null
      ? raw_plan as Record<string, unknown>
      : {},
  });
  const blockers: XVibeInitialPlanningReadinessBlocker[] = [];
  const warnings: XVibeInitialPlanningReadinessWarning[] = [];
  const validation = validate_xvibe_initial_planning_output(normalized_plan);
  if (!validation._ok) {
    for (const error of validation._errors) {
      push_blocker(
        blockers,
        `validation:${error}`,
        `Planning contract validation failed: ${error}.`,
        "validation",
      );
    }
  } else {
    for (const warning of validation._warnings) {
      push_warning(
        warnings,
        `validation:${warning}`,
        `Planning contract warning: ${warning}.`,
        "validation",
      );
    }
  }

  add_lifecycle_blockers(normalized_plan, blockers, warnings);
  const trait_minimums_applied = add_trait_minimums(normalized_plan, blockers);
  if (!trait_minimums_applied) {
    add_archetype_minimums(normalized_plan, blockers);
  }
  add_global_minimums(normalized_plan, blockers);
  add_contradiction_blockers(normalized_plan, blockers);
  if (
    blockers.length > 0 &&
    normalized_plan._planning_status === "complete" &&
    blockers.some((blocker) => blocker._section !== "warnings")
  ) {
    push_blocker(
      blockers,
      "planning_status_complete_with_readiness_blockers",
      "Planning status cannot be complete while confirmation readiness blockers remain.",
      "lifecycle",
    );
  }
  add_non_blocking_warnings(normalized_plan, warnings);

  const decisions = confirmed_decisions(normalized_plan);
  const assumptions = inferred_assumptions(normalized_plan);
  const effects = decision_effects(normalized_plan);
  const unresolved_required = blockers
    .filter((blocker) => blocker._id.startsWith("required_decision_unresolved:"))
    .map((blocker) => blocker._question_id)
    .filter((value): value is string => typeof value === "string");

  return {
    _type: "xvibe-initial-planning-confirmation-readiness",
    _ready: blockers.length === 0,
    _blockers: blockers,
    _warnings: warnings,
    _unresolved_required_decisions: [...new Set(unresolved_required)],
    _unresolved_optional_decisions: optional_unresolved_decisions(normalized_plan),
    _confirmed_decisions: decisions,
    _inferred_assumptions: assumptions,
    _decision_effects: effects,
    _summary: summary_for(normalized_plan, blockers, warnings, decisions, assumptions),
    _normalized_plan: normalized_plan,
  };
}
