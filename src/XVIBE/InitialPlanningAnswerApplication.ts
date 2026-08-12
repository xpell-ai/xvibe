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
  XVibeInitialPlanningQuestion,
  XVibeInitialPlanningQuestionOption,
  XVibeInitialPlanningScope,
  XVibeInitialPlanningState,
  XVibeInitialPlanningValue,
  XVibeInitialPlanningView,
} from "./InitialPlanningContract.js";
import {
  validate_xvibe_initial_planning_output,
} from "./InitialPlanningContract.js";
import {
  infer_xvibe_initial_archetype,
  xvibe_archetype_domain,
} from "./InitialArchetypeInference.js";
import {
  extract_xvibe_initial_vision_facts,
  merge_xvibe_initial_planning_answers,
  merge_xvibe_initial_planning_facts,
} from "./InitialVisionFactExtraction.js";
import {
  select_xvibe_adaptive_initial_planning_questions,
} from "./InitialPlanningQuestionSelection.js";
import {
  evaluate_xvibe_initial_planning_confirmation_readiness,
} from "./InitialPlanningConfirmationReadiness.js";
import type {
  XVibeInitialSemanticObjectTrait,
} from "./InitialSemanticGrammar.js";

export type XVibeInitialPlanningAnswerApplicationInput = {
  _plan: XVibeInitialPlanningOutput;
  _question?: XVibeInitialPlanningQuestion | null;
  _answer: unknown;
  _state?: XVibeInitialPlanningState;
  _source?: string;
  _updated_at?: string;
};

export type XVibeInitialPlanningAnswerApplicationResult =
  | {
    _ok: true;
    _output: XVibeInitialPlanningOutput;
    _applied_question_id: string;
    _changed_sections: string[];
    _next_question_id?: string;
    _warnings: string[];
  }
  | {
    _ok: false;
    _errors: string[];
    _warnings: string[];
  };

type PlanSection =
  | "goal"
  | "summary"
  | "facts"
  | "assumptions"
  | "answers"
  | "questions"
  | "entities"
  | "views"
  | "flows"
  | "modules"
  | "capabilities"
  | "milestones"
  | "warnings"
  | "lifecycle";

type MutablePlan = XVibeInitialPlanningOutput;

type EffectContext = {
  _plan: MutablePlan;
  _question?: XVibeInitialPlanningQuestion;
  _question_key: string;
  _answer_value: XVibeInitialPlanningValue | undefined;
  _answers: Record<string, XVibeInitialPlanningAnswer>;
  _changed_sections: Set<PlanSection>;
};

type AnswerEffectHandler = {
  _id: string;
  _profiles: readonly XVibeInitialPlanningArchetype[];
  _question_keys: readonly string[];
  _apply: (context: EffectContext) => void;
};

type ListTrackerSynthesisContext = {
  _object_id: string;
  _object_title: string;
  _object_lower: string;
  _object_plural: string;
  _domain: string;
  _entity_id: string;
  _entity_title: string;
  _entity_fields: string[];
  _view_id: string;
  _view_title: string;
  _collection_entity_id: string;
  _collection_title: string;
  _collection_relation_field: string;
  _overview_view_id: string;
  _add_flow_id: string;
  _add_flow_title: string;
  _edit_flow_id: string;
  _edit_flow_title: string;
  _delete_flow_id?: string;
  _delete_flow_title?: string;
  _lifecycle_flow_id?: string;
  _lifecycle_flow_title?: string;
  _reverse_lifecycle_flow_id?: string;
  _reverse_lifecycle_flow_title?: string;
  _history_view_id: string;
  _history_view_title: string;
  _baseline_milestone_id: string;
  _baseline_milestone_title: string;
  _multi_milestone_id: string;
  _lifecycle_states: string[];
  _default_field_options: string[];
};

type DomainActionSynthesis = {
  _verb: string;
  _flow_id: string;
  _flow_title: string;
  _state_field_id: string;
};

function clone_json<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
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

function title_from_id(value: string): string {
  return value
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toLocaleUpperCase() + part.slice(1))
    .join(" ");
}

function pluralize_label(value: string): string {
  const lower = value.trim().toLocaleLowerCase();
  if (!lower) return "items";
  if (lower.endsWith("s")) return lower;
  if (lower.endsWith("y")) return `${lower.slice(0, -1)}ies`;
  return `${lower}s`;
}

function past_participle(value: string): string {
  const irregular: Record<string, string> = {
    feed: "fed",
    water: "watered",
  };
  if (irregular[value]) return irregular[value];
  if (value.endsWith("e")) return `${value}d`;
  if (/^[a-z]+[^aeiou][aeiou][^aeiouwxy]$/u.test(value)) return `${value}${value.slice(-1)}ed`;
  return `${value}ed`;
}

function singularize_object_id(value: string): string {
  if (value.endsWith("_ies") && value.length > 4) return `${value.slice(0, -4)}y`;
  if (value.endsWith("ies") && value.length > 3) return `${value.slice(0, -3)}y`;
  if (value.endsWith("s") && !value.endsWith("ss") && value.length > 3) return value.slice(0, -1);
  return value;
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

function value_has(value: XVibeInitialPlanningValue | undefined, expected: string): boolean {
  const normalized = normalize_id(expected);
  return value_list(value).some((item) => normalize_id(item) === normalized);
}

function value_label(value: XVibeInitialPlanningValue | undefined): string {
  const values = value_list(value);
  return values.length > 0 ? values.join(", ") : "";
}

function meaningful_core_object_id(value: string): boolean {
  return ![
    "app",
    "application",
    "tracker",
    "list",
    "thing",
    "item",
    "record",
    "stuff",
    "data",
  ].includes(value);
}

function core_object_from_answer(value: XVibeInitialPlanningValue | undefined): {
  _id: string;
  _label: string;
} | undefined {
  const raw = value_label(value);
  if (!raw) return undefined;
  const primary = raw
    .replace(/\([^)]*\)/gu, " ")
    .split(/[,;/]|\bor\b/iu)[0]
    .replace(/\b(?:a|an|the|my|our)\b/giu, " ")
    .trim()
    .replace(/\s+/gu, " ");
  const id = singularize_object_id(normalize_id(primary));
  if (!id || !meaningful_core_object_id(id)) return undefined;
  return {
    _id: id,
    _label: title_from_id(id),
  };
}

function option_match(
  options: readonly XVibeInitialPlanningQuestionOption[],
  raw_value: unknown,
): string | undefined {
  if (typeof raw_value !== "string") return undefined;
  const normalized = normalize_id(raw_value);
  const lower = raw_value.trim().toLocaleLowerCase();
  const option = options.find((candidate) =>
    normalize_id(candidate._id) === normalized ||
    normalize_id(candidate._label) === normalized ||
    candidate._label.toLocaleLowerCase() === lower
  );
  return option?._id;
}

function parse_choice_values(
  question: XVibeInitialPlanningQuestion,
  raw_answer: unknown,
): string[] | undefined {
  const options = question._options ?? [];
  const raw_values = Array.isArray(raw_answer)
    ? raw_answer
    : typeof raw_answer === "string" && raw_answer.includes(",")
      ? raw_answer.split(",")
      : [raw_answer];
  const values: string[] = [];

  for (const raw_value of raw_values) {
    const direct = option_match(options, raw_value);
    if (direct && !values.includes(direct)) {
      values.push(direct);
      continue;
    }
    if (typeof raw_value !== "string") continue;
    for (const option of options) {
      const escaped = option._label.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
      if (new RegExp(`\\b${escaped}\\b`, "iu").test(raw_value)) {
        if (!values.includes(option._id)) values.push(option._id);
      }
    }
  }

  return values.length > 0 ? values : undefined;
}

function normalize_answer_value(
  question: XVibeInitialPlanningQuestion,
  raw_answer: unknown,
): { _ok: true; _value: XVibeInitialPlanningValue } | { _ok: false; _error: string } {
  if (question._type === "single_choice" || question._type === "confirmation") {
    const values = parse_choice_values(question, raw_answer);
    if (!values || values.length === 0) {
      return { _ok: false, _error: `answer_option_invalid:${question._id}` };
    }
    return { _ok: true, _value: values[0] };
  }

  if (question._type === "multiple_choice") {
    const values = parse_choice_values(question, raw_answer);
    if (!values || values.length === 0) {
      return { _ok: false, _error: `answer_option_invalid:${question._id}` };
    }
    return { _ok: true, _value: values };
  }

  if (question._type === "boolean") {
    if (typeof raw_answer === "boolean") return { _ok: true, _value: raw_answer };
    if (typeof raw_answer === "string") {
      const normalized = normalize_id(raw_answer);
      if (["yes", "true"].includes(normalized)) return { _ok: true, _value: true };
      if (["no", "false"].includes(normalized)) return { _ok: true, _value: false };
    }
    return { _ok: false, _error: `answer_boolean_invalid:${question._id}` };
  }

  if (question._type === "number") {
    const value = typeof raw_answer === "number"
      ? raw_answer
      : typeof raw_answer === "string"
        ? Number(raw_answer.trim())
        : Number.NaN;
    if (!Number.isFinite(value)) return { _ok: false, _error: `answer_number_invalid:${question._id}` };
    return { _ok: true, _value: value };
  }

  if (typeof raw_answer !== "string" || raw_answer.trim().length === 0) {
    return { _ok: false, _error: `answer_text_invalid:${question._id}` };
  }
  return { _ok: true, _value: raw_answer.trim().replace(/\s+/gu, " ") };
}

function values_equal(
  left: XVibeInitialPlanningValue | undefined,
  right: XVibeInitialPlanningValue | undefined,
): boolean {
  return JSON.stringify(left ?? null) === JSON.stringify(right ?? null);
}

function upsert_entity(
  plan: MutablePlan,
  item: XVibeInitialPlanningEntity,
  changed: Set<PlanSection>,
): void {
  const existing = plan._proposed_entities.find((candidate) => candidate._id === item._id);
  if (!existing) {
    plan._proposed_entities.push(clone_json(item));
    changed.add("entities");
    return;
  }
  const fields = unique_strings([...(existing._fields ?? []), ...(item._fields ?? [])]);
  Object.assign(existing, {
    ...existing,
    ...clone_json(item),
    _fields: fields,
  });
  changed.add("entities");
}

function upsert_view(
  plan: MutablePlan,
  item: XVibeInitialPlanningView,
  changed: Set<PlanSection>,
): void {
  const existing = plan._proposed_views.find((candidate) => candidate._id === item._id);
  if (existing) Object.assign(existing, clone_json(item));
  else plan._proposed_views.push(clone_json(item));
  changed.add("views");
}

function upsert_flow(
  plan: MutablePlan,
  item: XVibeInitialPlanningFlow,
  changed: Set<PlanSection>,
): void {
  const existing = plan._proposed_flows.find((candidate) => candidate._id === item._id);
  if (existing) Object.assign(existing, clone_json(item));
  else plan._proposed_flows.push(clone_json(item));
  changed.add("flows");
}

function upsert_module(
  plan: MutablePlan,
  item: XVibeInitialPlanningModule,
  changed: Set<PlanSection>,
): void {
  const existing = plan._proposed_modules.find((candidate) => candidate._id === item._id);
  if (existing) Object.assign(existing, clone_json(item));
  else plan._proposed_modules.push(clone_json(item));
  changed.add("modules");
}

function upsert_capability(
  plan: MutablePlan,
  item: XVibeInitialPlanningCapability,
  changed: Set<PlanSection>,
): void {
  const existing = plan._capabilities.find((candidate) => candidate._id === item._id);
  if (existing) Object.assign(existing, clone_json(item));
  else plan._capabilities.push(clone_json(item));
  changed.add("capabilities");
}

function upsert_milestone(
  plan: MutablePlan,
  item: XVibeInitialPlanningMilestone,
  changed: Set<PlanSection>,
): void {
  const existing = plan._milestones.find((candidate) => candidate._id === item._id);
  if (!existing) {
    plan._milestones.push(clone_json(item));
    changed.add("milestones");
    return;
  }
  existing._title = item._title;
  existing._items = unique_strings(item._items);
  changed.add("milestones");
}

function remove_by_ids<T extends { _id: string }>(
  items: T[],
  ids: readonly string[],
): T[] {
  const remove = new Set(ids);
  return items.filter((item) => !remove.has(item._id));
}

function remove_plan_items(
  plan: MutablePlan,
  changed: Set<PlanSection>,
  input: {
    _entities?: readonly string[];
    _views?: readonly string[];
    _flows?: readonly string[];
    _modules?: readonly string[];
    _capabilities?: readonly string[];
    _milestones?: readonly string[];
  },
): void {
  if (input._entities) {
    const next = remove_by_ids(plan._proposed_entities, input._entities);
    if (next.length !== plan._proposed_entities.length) changed.add("entities");
    plan._proposed_entities = next;
  }
  if (input._views) {
    const next = remove_by_ids(plan._proposed_views, input._views);
    if (next.length !== plan._proposed_views.length) changed.add("views");
    plan._proposed_views = next;
  }
  if (input._flows) {
    const next = remove_by_ids(plan._proposed_flows, input._flows);
    if (next.length !== plan._proposed_flows.length) changed.add("flows");
    plan._proposed_flows = next;
  }
  if (input._modules) {
    const next = remove_by_ids(plan._proposed_modules, input._modules);
    if (next.length !== plan._proposed_modules.length) changed.add("modules");
    plan._proposed_modules = next;
  }
  if (input._capabilities) {
    const next = remove_by_ids(plan._capabilities, input._capabilities);
    if (next.length !== plan._capabilities.length) changed.add("capabilities");
    plan._capabilities = next;
  }
  if (input._milestones) {
    const next = remove_by_ids(plan._milestones, input._milestones);
    if (next.length !== plan._milestones.length) changed.add("milestones");
    plan._milestones = next;
  }
}

function unique_strings(values: readonly string[]): string[] {
  const result: string[] = [];
  for (const value of values) {
    const normalized = value.trim().replace(/\s+/gu, " ");
    if (normalized && !result.includes(normalized)) result.push(normalized);
  }
  return result;
}

function add_entity_fields(
  plan: MutablePlan,
  entity_id: string,
  fields: readonly string[],
  changed: Set<PlanSection>,
): void {
  const entity = plan._proposed_entities.find((candidate) => candidate._id === entity_id);
  if (!entity) return;
  entity._fields = unique_strings([...(entity._fields ?? []), ...fields]);
  changed.add("entities");
}

function remove_entity_fields(
  plan: MutablePlan,
  entity_id: string,
  fields: readonly string[],
  changed: Set<PlanSection>,
): void {
  const entity = plan._proposed_entities.find((candidate) => candidate._id === entity_id);
  if (!entity?._fields) return;
  const remove = new Set(fields);
  const next = entity._fields.filter((field) => !remove.has(field));
  if (next.length !== entity._fields.length) {
    entity._fields = next;
    changed.add("entities");
  }
}

function upsert_fact(
  plan: MutablePlan,
  item: XVibeInitialPlanningFact,
  changed: Set<PlanSection>,
): void {
  const existing_index = plan._facts.findIndex((candidate) =>
    candidate._id === item._id ||
    (Boolean(item._question_id) && candidate._question_id === item._question_id)
  );
  if (existing_index >= 0) {
    plan._facts[existing_index] = clone_json(item);
  } else {
    plan._facts.push(clone_json(item));
  }
  changed.add("facts");
}

function remove_assumptions_for_answer(
  plan: MutablePlan,
  ids: readonly string[],
  changed: Set<PlanSection>,
): void {
  const remove = new Set(ids);
  const next = plan._assumptions.filter((item) =>
    !remove.has(item._id) && !(item._question_id && remove.has(item._question_id))
  );
  if (next.length !== plan._assumptions.length) {
    plan._assumptions = next;
    changed.add("assumptions");
  }
}

function add_assumption(
  plan: MutablePlan,
  item: XVibeInitialPlanningFact,
  changed: Set<PlanSection>,
): void {
  const existing = plan._assumptions.find((candidate) => candidate._id === item._id);
  if (existing) Object.assign(existing, clone_json(item));
  else plan._assumptions.push(clone_json(item));
  changed.add("assumptions");
}

function has_fact_value(plan: XVibeInitialPlanningOutput, id: string, value: string): boolean {
  const fact = plan._facts.find((candidate) => candidate._id === id);
  return value_has(fact?._value, value);
}

function has_shopping_list_signal(plan: XVibeInitialPlanningOutput): boolean {
  return has_fact_value(plan, "core_concept", "shopping_list") ||
    has_fact_value(plan, "core_entities", "Shopping items");
}

function has_task_list_signal(plan: XVibeInitialPlanningOutput): boolean {
  return has_fact_value(plan, "core_concept", "task_manager") ||
    has_fact_value(plan, "core_entities", "Tasks");
}

function has_semantic_pattern(plan: XVibeInitialPlanningOutput, pattern: string): boolean {
  return !!plan._semantic_traits?._patterns.some((item) =>
    item._value === pattern &&
    item._confidence >= 0.7 &&
    item._state !== "unknown"
  );
}

function primary_semantic_object(plan: XVibeInitialPlanningOutput): XVibeInitialSemanticObjectTrait | undefined {
  return plan._semantic_traits?._core_objects
    .filter((item) => item._confidence >= 0.7 && item._state !== "unknown")
    .sort((a, b) => b._confidence - a._confidence || a._id.localeCompare(b._id))[0];
}

function semantic_lifecycle_states(plan: XVibeInitialPlanningOutput, object_id: string): string[] {
  return plan._semantic_traits?._object_lifecycle.find((item) =>
    item._object_id === object_id &&
    item._confidence >= 0.6 &&
    item._state !== "unknown"
  )?._states ?? [];
}

function explicit_domain_action(plan: XVibeInitialPlanningOutput, entity_id: string, object_title: string): DomainActionSynthesis | undefined {
  const text = `${plan._initial_vision} ${plan._summary} ${value_label(plan._answers.purpose_clarification?._value)}`.toLocaleLowerCase();
  const completion_signal = /\b(?:complete|finish|done|check\s+off|checked\s+off|todo|to-do|task|checklist|purchased?|bought|packed?)\b/u;
  if (completion_signal.test(text)) return undefined;

  const domain_action_match = text.match(
    /\b(?:when\s+(?:i|we|the\s+user|users)\s+|after\s+(?:i|we|the\s+user|users)\s+|to\s+|and\s+(?:when\s+)?(?:i|we)?\s*)(water|feed|log|record|renew|inspect|review|clean|prune|fertilize|harvest|measure|service|maintain|polish)\b/u,
  );
  const verb = domain_action_match?.[1];
  if (!verb) return undefined;

  return {
    _verb: verb,
    _flow_id: `${verb}_${entity_id}`,
    _flow_title: `${title_from_id(verb)} ${object_title}`,
    _state_field_id: `last_${past_participle(verb)}_at`,
  };
}

function supports_list_tracker_synthesis(plan: XVibeInitialPlanningOutput): boolean {
  return has_semantic_pattern(plan, "list_or_tracker") ||
    has_shopping_list_signal(plan) ||
    has_task_list_signal(plan);
}

function selected_list_tracker_object(plan: XVibeInitialPlanningOutput): {
  _id: string;
  _label: string;
} | undefined {
  if (has_shopping_list_signal(plan)) return { _id: "shopping_item", _label: "Shopping Item" };
  if (has_task_list_signal(plan)) return { _id: "task", _label: "Task" };
  const object = primary_semantic_object(plan);
  if (object) return { _id: object._id, _label: object._label };
  if (
    plan._inferred_archetype === "nutrition" ||
    plan._domain === "nutrition" ||
    has_fact_value(plan, "core_entities", "Meals")
  ) {
    return { _id: "calorie_entry", _label: "Calorie Entry" };
  }
  if (has_fact_value(plan, "core_entities", "Habits")) return { _id: "habit", _label: "Habit" };
  return undefined;
}

function list_tracker_context(plan: XVibeInitialPlanningOutput): ListTrackerSynthesisContext | undefined {
  if (!supports_list_tracker_synthesis(plan)) return undefined;
  const object = selected_list_tracker_object(plan);
  if (!object) return undefined;
  const lifecycle_states = semantic_lifecycle_states(plan, object._id);
  const object_title = object._label.trim() || title_from_id(object._id);
  const object_lower = object_title.toLocaleLowerCase();
  const object_plural = pluralize_label(object_title);
  const compatibility: Partial<Record<string, Partial<ListTrackerSynthesisContext>>> = {
    shopping_item: {
      _entity_id: "shopping_item",
      _view_id: "shopping_list",
      _view_title: "Shopping List",
      _collection_entity_id: "shopping_list",
      _collection_title: "Shopping List",
      _overview_view_id: "list_overview",
      _add_flow_id: "add_shopping_item",
      _add_flow_title: "Add Shopping Item",
      _edit_flow_id: "edit_shopping_item",
      _edit_flow_title: "Edit Shopping Item",
      _delete_flow_id: "delete_shopping_item",
      _delete_flow_title: "Delete Shopping Item",
      _lifecycle_flow_id: "mark_purchased",
      _lifecycle_flow_title: "Mark Purchased",
      _history_view_id: "completed_items_history",
      _history_view_title: "Completed Items History",
      _baseline_milestone_id: "working_shopping_list",
      _baseline_milestone_title: "Working Shopping List",
      _multi_milestone_id: "multi_list_support",
      _entity_fields: ["name", "quantity", "status"],
      _default_field_options: ["quantity", "category"],
    },
    task: {
      _entity_id: "task",
      _view_id: "todo_list",
      _view_title: "To-do List",
      _collection_entity_id: "task_list",
      _collection_title: "Task List",
      _overview_view_id: "task_list_overview",
      _add_flow_id: "add_task",
      _add_flow_title: "Add Task",
      _edit_flow_id: "edit_task",
      _edit_flow_title: "Edit Task",
      _delete_flow_id: "delete_task",
      _delete_flow_title: "Delete Task",
      _lifecycle_flow_id: "complete_task",
      _lifecycle_flow_title: "Complete Task",
      _reverse_lifecycle_flow_id: "uncomplete_task",
      _reverse_lifecycle_flow_title: "Uncomplete Task",
      _history_view_id: "completed_items_history",
      _history_view_title: "Completed Items History",
      _baseline_milestone_id: "working_task_list",
      _baseline_milestone_title: "Working To-do List",
      _multi_milestone_id: "multi_task_list_support",
      _entity_fields: ["title", "status", "priority"],
      _default_field_options: ["priority"],
    },
    packing_item: {
      _view_id: "packing_list",
      _view_title: "Packing List",
      _collection_entity_id: "packing_list",
      _collection_title: "Packing List",
      _add_flow_id: "add_packing_item",
      _add_flow_title: "Add Packing Item",
      _edit_flow_id: "edit_packing_item",
      _edit_flow_title: "Edit Packing Item",
      _delete_flow_id: "delete_packing_item",
      _delete_flow_title: "Delete Packing Item",
      _lifecycle_flow_id: "mark_packed",
      _lifecycle_flow_title: "Mark Packed",
      _reverse_lifecycle_flow_id: "mark_unpacked",
      _reverse_lifecycle_flow_title: "Mark Unpacked",
      _history_view_id: "packing_history",
      _history_view_title: "Packing History",
      _baseline_milestone_id: "working_packing_list",
      _baseline_milestone_title: "Working Packing List",
      _entity_fields: ["name", "status", "category"],
      _default_field_options: ["category", "notes"],
    },
    reading_item: {
      _view_id: "reading_list",
      _view_title: "Reading List",
      _collection_entity_id: "reading_list",
      _collection_title: "Reading List",
      _add_flow_id: "add_reading_item",
      _add_flow_title: "Add Reading Item",
      _edit_flow_id: "edit_reading_item",
      _edit_flow_title: "Edit Reading Item",
      _delete_flow_id: "remove_reading_item",
      _delete_flow_title: "Remove Reading Item",
      _lifecycle_flow_id: "update_reading_status",
      _lifecycle_flow_title: "Update Reading Status",
      _history_view_id: "reading_history",
      _history_view_title: "Reading History",
      _baseline_milestone_id: "working_reading_list",
      _baseline_milestone_title: "Working Reading List",
      _entity_fields: ["title", "status", "category"],
      _default_field_options: ["category", "notes"],
    },
    habit: {
      _view_id: "habit_tracker",
      _view_title: "Habit Tracker",
      _collection_entity_id: "habit_group",
      _collection_title: "Habit Group",
      _add_flow_id: "create_habit",
      _add_flow_title: "Create Habit",
      _edit_flow_id: "edit_habit",
      _edit_flow_title: "Edit Habit",
      _lifecycle_flow_id: "record_check_in",
      _lifecycle_flow_title: "Record Check-in",
      _history_view_id: "habit_history",
      _history_view_title: "Habit History",
      _baseline_milestone_id: "working_habit_tracker",
      _baseline_milestone_title: "Working Habit Tracker",
      _entity_fields: ["name", "status", "recurrence"],
      _default_field_options: ["recurrence", "notes"],
    },
    expense: {
      _view_id: "expense_tracker",
      _view_title: "Expense Tracker",
      _collection_entity_id: "expense_group",
      _collection_title: "Expense Group",
      _add_flow_id: "add_expense",
      _add_flow_title: "Add Expense",
      _edit_flow_id: "edit_expense",
      _edit_flow_title: "Edit Expense",
      _delete_flow_id: "delete_expense",
      _delete_flow_title: "Delete Expense",
      _lifecycle_flow_id: "categorize_expense",
      _lifecycle_flow_title: "Categorize Expense",
      _history_view_id: "expense_history",
      _history_view_title: "Expense History",
      _baseline_milestone_id: "working_expense_tracker",
      _baseline_milestone_title: "Working Expense Tracker",
      _entity_fields: ["name", "amount", "category", "status"],
      _default_field_options: ["amount", "category", "date"],
    },
    calorie_entry: {
      _entity_id: "calorie_entry",
      _entity_title: "Calorie Entry",
      _view_id: "calorie_tracker",
      _view_title: "Calorie Tracker",
      _collection_entity_id: "nutrition_log",
      _collection_title: "Nutrition Log",
      _overview_view_id: "nutrition_log_overview",
      _add_flow_id: "log_calorie_entry",
      _add_flow_title: "Log Calorie Entry",
      _edit_flow_id: "edit_calorie_entry",
      _edit_flow_title: "Edit Calorie Entry",
      _delete_flow_id: "delete_calorie_entry",
      _delete_flow_title: "Delete Calorie Entry",
      _lifecycle_flow_id: "review_calorie_entry",
      _lifecycle_flow_title: "Review Calorie Entry",
      _history_view_id: "nutrition_history",
      _history_view_title: "Nutrition History",
      _baseline_milestone_id: "working_calorie_tracker",
      _baseline_milestone_title: "Working Calorie Tracker",
      _multi_milestone_id: "multi_nutrition_log_support",
      _entity_fields: ["name", "calories", "meal_time", "status"],
      _default_field_options: ["name", "date", "notes"],
    },
    meal: {
      _entity_id: "meal",
      _entity_title: "Meal",
      _view_id: "meal_log",
      _view_title: "Meal Log",
      _collection_entity_id: "nutrition_log",
      _collection_title: "Nutrition Log",
      _overview_view_id: "nutrition_log_overview",
      _add_flow_id: "log_meal",
      _add_flow_title: "Log Meal",
      _edit_flow_id: "edit_meal",
      _edit_flow_title: "Edit Meal",
      _delete_flow_id: "delete_meal",
      _delete_flow_title: "Delete Meal",
      _lifecycle_flow_id: "review_meal",
      _lifecycle_flow_title: "Review Meal",
      _history_view_id: "nutrition_history",
      _history_view_title: "Nutrition History",
      _baseline_milestone_id: "working_meal_log",
      _baseline_milestone_title: "Working Meal Log",
      _multi_milestone_id: "multi_nutrition_log_support",
      _entity_fields: ["name", "meal_time", "calories", "status"],
      _default_field_options: ["name", "date", "notes"],
    },
  };
  const mapped = compatibility[object._id] ?? {};
  const entity_id = mapped._entity_id ?? normalize_id(object._id || object_title);
  const domain_action = mapped._lifecycle_flow_id
    ? undefined
    : explicit_domain_action(plan, entity_id, object_title);
  const collection_entity_id = mapped._collection_entity_id ?? `${entity_id.replace(/_item$/u, "")}_list`;
  const collection_title = mapped._collection_title ?? `${title_from_id(collection_entity_id)} `;
  const view_id = mapped._view_id ?? collection_entity_id;
  const add_flow_id = mapped._add_flow_id ?? `add_${entity_id}`;
  const edit_flow_id = mapped._edit_flow_id ?? `edit_${entity_id}`;
  const delete_flow_id = object._id === "habit" ? undefined : mapped._delete_flow_id ?? `delete_${entity_id}`;
  const lifecycle_target = lifecycle_states[1] ? normalize_id(lifecycle_states[1]) : undefined;
  const lifecycle_flow_id = mapped._lifecycle_flow_id ??
    domain_action?._flow_id ??
    (lifecycle_target ? `mark_${entity_id}_${lifecycle_target}` : undefined);
  const entity_fields = mapped._entity_fields ??
    (domain_action
      ? ["name", domain_action._state_field_id, "notes"]
      : ["name", "notes"]);

  return {
    _object_id: object._id,
    _object_title: object_title,
    _object_lower: object_lower,
    _object_plural: object_plural,
    _domain: plan._semantic_traits?._domain._value ?? plan._domain ?? "list_tracker",
    _entity_id: entity_id,
    _entity_title: mapped._entity_title ?? object_title,
    _entity_fields: entity_fields,
    _view_id: view_id,
    _view_title: mapped._view_title ?? title_from_id(view_id),
    _collection_entity_id: collection_entity_id,
    _collection_title: collection_title.trim(),
    _collection_relation_field: `${collection_entity_id}_id`,
    _overview_view_id: mapped._overview_view_id ?? `${collection_entity_id}_overview`,
    _add_flow_id: add_flow_id,
    _add_flow_title: mapped._add_flow_title ?? `Add ${object_title}`,
    _edit_flow_id: edit_flow_id,
    _edit_flow_title: mapped._edit_flow_title ?? `Edit ${object_title}`,
    _delete_flow_id: delete_flow_id,
    _delete_flow_title: delete_flow_id ? mapped._delete_flow_title ?? `Delete ${object_title}` : undefined,
    _lifecycle_flow_id: lifecycle_flow_id,
    _lifecycle_flow_title: mapped._lifecycle_flow_title ?? domain_action?._flow_title ?? (lifecycle_flow_id ? title_from_id(lifecycle_flow_id) : undefined),
    _reverse_lifecycle_flow_id: mapped._reverse_lifecycle_flow_id,
    _reverse_lifecycle_flow_title: mapped._reverse_lifecycle_flow_title,
    _history_view_id: mapped._history_view_id ?? `${entity_id}_history`,
    _history_view_title: mapped._history_view_title ?? `${object_title} History`,
    _baseline_milestone_id: mapped._baseline_milestone_id ?? `working_${view_id}`,
    _baseline_milestone_title: mapped._baseline_milestone_title ?? `Working ${title_from_id(view_id)}`,
    _multi_milestone_id: mapped._multi_milestone_id ?? `multi_${collection_entity_id}_support`,
    _lifecycle_states: lifecycle_states,
    _default_field_options: mapped._default_field_options ?? (domain_action ? [domain_action._state_field_id, "notes"] : ["category"]),
  };
}

const LIST_TRACKER_BASELINE_ENTITY_IDS = [
  "item",
  "list-item",
  "list_item",
  "personal-record",
  "personal_record",
  "personal_entry",
  "shopping_item",
  "task",
  "packing_item",
  "reading_item",
  "habit",
  "expense",
];

const LIST_TRACKER_BASELINE_VIEW_IDS = [
  "main",
  "item-list",
  "item_list",
  "list",
  "frequent-items",
  "frequent_items",
  "personal_tracker",
  "shopping_list",
  "todo_list",
  "packing_list",
  "reading_list",
  "habit_tracker",
  "expense_tracker",
];

const LIST_TRACKER_BASELINE_FLOW_IDS = [
  "add-item",
  "add_item",
  "add-entry",
  "add_entry",
  "add-list-item",
  "add_list_item",
  "mark-item-complete",
  "mark_item_complete",
  "add_shopping_item",
  "mark_purchased",
  "edit_shopping_item",
  "delete_shopping_item",
  "add_task",
  "complete_task",
  "uncomplete_task",
  "edit_task",
  "delete_task",
  "add_packing_item",
  "edit_packing_item",
  "delete_packing_item",
  "mark_packed",
  "mark_unpacked",
  "add_reading_item",
  "edit_reading_item",
  "remove_reading_item",
  "update_reading_status",
  "create_habit",
  "edit_habit",
  "record_check_in",
  "add_expense",
  "edit_expense",
  "delete_expense",
  "categorize_expense",
];

const LIST_TRACKER_BASELINE_MILESTONE_IDS = [
  "custom-app-direction",
  "custom_app_direction",
  "list-basics",
  "list_basics",
  "personal-utility-basics",
  "personal_utility_basics",
  "working_shopping_list",
  "working_task_list",
  "working_packing_list",
  "working_reading_list",
  "working_habit_tracker",
  "working_expense_tracker",
];

function is_profile(
  archetype: XVibeInitialPlanningArchetype,
  profiles: readonly XVibeInitialPlanningArchetype[],
): boolean {
  if (profiles.includes(archetype)) return true;
  if (profiles.includes("business_app")) {
    return archetype === "crm" || archetype === "inventory" || archetype === "dashboard" || archetype === "playlist";
  }
  if (profiles.includes("personal_list")) {
    return archetype === "nutrition";
  }
  return false;
}

function sync_legacy_fields(plan: MutablePlan): void {
  plan._proposed = {
    _entities: clone_json(plan._proposed_entities),
    _views: clone_json(plan._proposed_views),
    _flows: clone_json(plan._proposed_flows),
    _server_modules: clone_json(plan._proposed_modules),
  };
}

function refresh_questions_and_lifecycle(
  plan: MutablePlan,
  changed: Set<PlanSection>,
): void {
  const selection = select_xvibe_adaptive_initial_planning_questions({
    _inferred_archetype: plan._inferred_archetype,
    _scope: plan._scope,
    _facts: plan._facts,
    _answers: plan._answers,
    _semantic_traits: plan._semantic_traits,
  });

  plan._questions = selection._questions;
  plan._current_question = selection._current_question;
  plan._unanswered_required_question_ids = selection._unanswered_required_question_ids;
  const semantic_direction_resolved =
    Boolean(primary_semantic_object(plan)) &&
    Boolean(plan._semantic_traits?._patterns.some((item) =>
      item._value !== "unknown" &&
      item._state !== "unknown" &&
      item._confidence >= 0.6
    ));
  const unresolved_archetype =
    ((plan._inferred_archetype === "ambiguous_custom" ||
      plan._inferred_archetype === "unknown") &&
      !semantic_direction_resolved) ||
    plan._scope === "unknown";
  let planning_status: XVibeInitialPlanningOutput["_planning_status"] = selection._current_question
    ? "awaiting_answer"
    : unresolved_archetype
      ? "blocked"
      : "complete";
  let readiness:
    | ReturnType<typeof evaluate_xvibe_initial_planning_confirmation_readiness>
    | undefined;
  let readiness_blockers: ReturnType<
    typeof evaluate_xvibe_initial_planning_confirmation_readiness
  >["_blockers"] = [];

  if (planning_status === "complete") {
    const confirmation_candidate = {
      ...clone_json(plan),
      _questions: selection._questions,
      _current_question: null,
      _unanswered_required_question_ids: [],
      _planning_status: "complete",
      _status: "ready-for-confirmation",
      _status_label: "Ready for confirmation",
    };
    readiness = evaluate_xvibe_initial_planning_confirmation_readiness(confirmation_candidate);
    readiness_blockers = readiness._blockers.filter((blocker) =>
      blocker._id !== "planning_status_complete_with_readiness_blockers"
    );
    if (!readiness._ready) {
      planning_status = "blocked";
    }
  }

  plan._planning_status = planning_status;
  if (!selection._current_question && !unresolved_archetype && readiness?._ready === true) {
    (plan as unknown as Record<string, unknown>)._questions_complete = true;
    (plan as unknown as Record<string, unknown>)._confirmation_ready = readiness?._ready === true;
    if (readiness) {
      (plan as unknown as Record<string, unknown>)._confirmation_readiness = readiness._ready
        ? readiness
        : {
          ...readiness,
          _blockers: readiness_blockers,
        };
    }
  } else {
    delete (plan as unknown as Record<string, unknown>)._questions_complete;
    delete (plan as unknown as Record<string, unknown>)._confirmation_ready;
    delete (plan as unknown as Record<string, unknown>)._confirmation_readiness;
  }

  plan._status = plan._planning_status === "complete"
    ? "ready-for-confirmation"
    : "collecting-information";
  plan._status_label = plan._planning_status === "complete"
    ? "Ready for confirmation"
    : "Planning";
  plan._next_step = {
    _title: selection._current_question
      ? "Answer planning question"
      : plan._planning_status === "complete"
        ? "Ready for confirmation"
        : readiness_blockers.length > 0
          ? "Resolve planning blockers"
          : "Clarify planning direction",
    _prompt: selection._current_question
      ? selection._current_question._question
      : plan._planning_status === "complete"
        ? "Planning complete."
        : readiness_blockers.length > 0
          ? readiness_blockers.map((blocker) => blocker._message).join(" ")
          : "The app direction is still ambiguous.",
    ...(selection._current_question ? { _question_id: selection._current_question._id } : {}),
  };
  changed.add("questions");
  changed.add("lifecycle");
}

function normalize_scope_from_answer(value: XVibeInitialPlanningValue | undefined): XVibeInitialPlanningScope | undefined {
  if (
    value_has(value, "self") ||
    value_has(value, "personal") ||
    value_has(value, "for_me") ||
    value_has(value, "private")
  ) return "personal";
  if (value_has(value, "team") || value_has(value, "support") || value_has(value, "sales")) return "team";
  if (
    value_has(value, "business") ||
    value_has(value, "organization") ||
    value_has(value, "operations") ||
    value_has(value, "managers")
  ) return "business";
  if (value_has(value, "public") || value_has(value, "customers") || value_has(value, "users")) return "public";
  return undefined;
}

function apply_scope_answer(context: EffectContext): void {
  const scope = normalize_scope_from_answer(context._answer_value);
  if (!scope) return;
  context._plan._scope = scope;
  const existing_scope_fact = context._plan._facts.find((fact) => fact._id === "scope");
  const scope_question_id = context._question?._id ?? existing_scope_fact?._question_id;
  upsert_fact(context._plan, {
    _id: "scope",
    _label: "Scope",
    _value: scope,
    _state: "confirmed",
    _source: "planning_answer_application",
    _confidence: 1,
    ...(scope_question_id ? { _question_id: scope_question_id } : {}),
  }, context._changed_sections);
  if (context._plan._semantic_traits) {
    context._plan._semantic_traits._audience_scope = {
      _value: scope,
      _state: "explicit",
      _source: "planning_answer_application",
      _confidence: 0.9,
      _evidence: ["scope_answer"],
    };
    context._plan._semantic_traits._usage_pattern = {
      _value: scope,
      _state: "explicit",
      _source: "planning_answer_application",
      _confidence: 0.82,
      _evidence: ["scope_answer"],
    };
    context._changed_sections.add("facts");
  }
}

function is_core_object_question(question: XVibeInitialPlanningQuestion | undefined): boolean {
  if (!question) return false;
  return question._label === "Core item" ||
    /\bwhat\s+should\s+this\s+list\s+or\s+tracker\s+manage\b/iu.test(question._question);
}

function ensure_list_tracker_pattern(plan: MutablePlan): void {
  if (!plan._semantic_traits) return;
  const existing = plan._semantic_traits._patterns.find((item) => item._value === "list_or_tracker");
  if (existing) {
    existing._state = existing._state === "unknown" ? "explicit" : existing._state;
    existing._confidence = Math.max(existing._confidence, 0.88);
    existing._source = existing._source || "planning_answer_application";
    return;
  }
  plan._semantic_traits._patterns.push({
    _value: "list_or_tracker",
    _state: "explicit",
    _source: "planning_answer_application",
    _confidence: 0.9,
    _evidence: ["core_object_answer"],
  });
}

function upsert_semantic_core_object(
  plan: MutablePlan,
  object: { _id: string; _label: string },
  changed: Set<PlanSection>,
): void {
  if (!plan._semantic_traits) return;
  const existing = plan._semantic_traits._core_objects.find((item) => item._id === object._id);
  const trait: XVibeInitialSemanticObjectTrait = {
    _id: object._id,
    _label: object._label,
    _value: object._id,
    _state: "explicit",
    _source: "planning_answer_application",
    _confidence: 0.95,
    _evidence: ["core_object_answer"],
  };
  if (existing) Object.assign(existing, trait);
  else plan._semantic_traits._core_objects.push(trait);
  if (
    plan._semantic_traits._domain._value === "unknown" ||
    plan._semantic_traits._domain._value === "ambiguous_custom" ||
    plan._semantic_traits._domain._state === "unknown"
  ) {
    plan._semantic_traits._domain = {
      _value: object._id,
      _state: "explicit",
      _source: "planning_answer_application",
      _confidence: 0.72,
      _evidence: ["core_object_answer"],
    };
  }
  changed.add("facts");
}

function apply_core_object_answer(context: EffectContext): void {
  if (!is_core_object_question(context._question)) return;
  const object = core_object_from_answer(context._answer_value);
  if (!object) return;
  context._plan._selected_app_type = "custom";
  context._plan._inferred_archetype = "personal_list";
  context._plan._domain = "personal-list";
  context._plan._warnings = context._plan._warnings
    .filter((warning) => warning !== "ambiguous_custom_requires_clarification");
  clear_semantic_scaffold(context._plan, context._changed_sections);
  ensure_list_tracker_pattern(context._plan);
  upsert_semantic_core_object(context._plan, object, context._changed_sections);
  upsert_fact(context._plan, {
    _id: "semantic_core_objects",
    _label: "Semantic core objects",
    _value: [object._id],
    _state: "confirmed",
    _source: "planning_answer_application",
    _confidence: 1,
  }, context._changed_sections);
  upsert_fact(context._plan, {
    _id: "core_entities",
    _label: "Core entities",
    _value: object._label,
    _state: "confirmed",
    _source: "planning_answer_application",
    _confidence: 1,
  }, context._changed_sections);
  apply_reclassified_goal_summary(context._plan, context._changed_sections);
  apply_personal_list_baseline(context);
}

function primary_record_id(value: string): string {
  if (value === "customers") return "customer";
  if (value === "contacts") return "contact";
  if (value === "tasks") return "task";
  if (value === "orders") return "order";
  if (value === "requests") return "request";
  if (value === "support_tickets") return "support_ticket";
  if (value === "cases") return "case";
  return "record";
}

function record_title(value: string): string {
  if (value === "support_tickets") return "Support Ticket";
  return value
    .split("_")
    .map((part) => part.charAt(0).toLocaleUpperCase() + part.slice(1))
    .join(" ")
    .replace(/s$/u, "");
}

function add_business_records(plan: MutablePlan, values: readonly string[], changed: Set<PlanSection>): void {
  for (const value of values) {
    const id = primary_record_id(normalize_id(value));
    upsert_entity(plan, {
      _id: id,
      _title: record_title(normalize_id(value)),
      _fields: ["title", "status", "owner", "updated_at"],
      _purpose: "Core record selected during initial planning.",
    }, changed);
    upsert_view(plan, {
      _id: `${id}_list`,
      _title: `${record_title(normalize_id(value))} List`,
      _purpose: `Browse and manage ${record_title(normalize_id(value)).toLocaleLowerCase()} records.`,
    }, changed);
  }
}

function add_authentication(
  plan: MutablePlan,
  value: XVibeInitialPlanningValue | undefined,
  changed: Set<PlanSection>,
  api = false,
): void {
  if (!has_value(value) || value_has(value, "no")) {
    remove_plan_items(plan, changed, {
      _modules: api ? ["api_authentication"] : ["authentication"],
      _capabilities: api ? ["api_authentication"] : ["authentication"],
    });
    return;
  }

  upsert_capability(plan, {
    _id: api ? "api_authentication" : "authentication",
    _title: api ? "API authentication" : "Authentication",
    _category: "security",
    _state: "confirmed",
    _reason: `Required by the selected access-control answer: ${value_label(value)}.`,
  }, changed);
  upsert_module(plan, {
    _id: api ? "api_authentication" : "authentication",
    _title: api ? "API Authentication" : "Authentication",
    _required: true,
    _reason: `Required by the selected access-control answer: ${value_label(value)}.`,
  }, changed);
}

function apply_personal_list_baseline(context: EffectContext): void {
  const synthesis = list_tracker_context(context._plan);
  if (!synthesis) return;

  remove_plan_items(context._plan, context._changed_sections, {
    _entities: LIST_TRACKER_BASELINE_ENTITY_IDS.filter((id) => id !== synthesis._entity_id),
    _views: LIST_TRACKER_BASELINE_VIEW_IDS.filter((id) => id !== synthesis._view_id),
    _flows: unique_strings([
      ...LIST_TRACKER_BASELINE_FLOW_IDS,
      `mark_${synthesis._entity_id}_complete`,
      `mark_${synthesis._entity_id.replace(/_item$/u, "")}_complete`,
      `update_${synthesis._entity_id}_status`,
      `update_${synthesis._entity_id.replace(/_item$/u, "")}_status`,
    ]).filter((id) =>
        id !== synthesis._add_flow_id &&
        id !== synthesis._edit_flow_id &&
        id !== synthesis._delete_flow_id &&
        id !== synthesis._lifecycle_flow_id &&
        id !== synthesis._reverse_lifecycle_flow_id
      ),
    _milestones: LIST_TRACKER_BASELINE_MILESTONE_IDS.filter((id) => id !== synthesis._baseline_milestone_id),
  });

  const goal_suffix = ["calorie_entry", "meal", "task", "shopping_item", "habit"]
    .includes(synthesis._object_id)
    ? ""
    : " app";
  context._plan._goal = `Build a ${synthesis._view_title.toLocaleLowerCase()}${goal_suffix}`;
  const behavior_summary = synthesis._lifecycle_flow_title
    ? ` and ${synthesis._lifecycle_flow_title.toLocaleLowerCase()} behavior`
    : "";
  context._plan._summary = `Plan a ${synthesis._view_title.toLocaleLowerCase()} app for managing ${synthesis._object_plural}${behavior_summary}.`;
  context._changed_sections.add("goal");
  context._changed_sections.add("summary");

  upsert_entity(context._plan, {
    _id: synthesis._entity_id,
    _title: synthesis._entity_title,
    _fields: synthesis._entity_fields,
    _purpose: `Represents a ${synthesis._object_lower} managed by the ${synthesis._view_title.toLocaleLowerCase()}.`,
  }, context._changed_sections);
  upsert_view(context._plan, {
    _id: synthesis._view_id,
    _title: synthesis._view_title,
    _purpose: `Add, review, edit, and update ${synthesis._object_plural}.`,
  }, context._changed_sections);
  upsert_flow(context._plan, {
    _id: synthesis._add_flow_id,
    _title: synthesis._add_flow_title,
    _purpose: `Create a ${synthesis._object_lower} with minimal details.`,
  }, context._changed_sections);
  upsert_flow(context._plan, {
    _id: synthesis._edit_flow_id,
    _title: synthesis._edit_flow_title,
    _purpose: `Update ${synthesis._object_lower} details.`,
  }, context._changed_sections);
  if (synthesis._delete_flow_id && synthesis._delete_flow_title) {
    upsert_flow(context._plan, {
      _id: synthesis._delete_flow_id,
      _title: synthesis._delete_flow_title,
      _purpose: `Remove a ${synthesis._object_lower} that is no longer needed.`,
    }, context._changed_sections);
  }
  if (synthesis._lifecycle_flow_id && synthesis._lifecycle_flow_title) {
    upsert_flow(context._plan, {
      _id: synthesis._lifecycle_flow_id,
      _title: synthesis._lifecycle_flow_title,
      _purpose: `Apply the main ${synthesis._object_lower} behavior.`,
    }, context._changed_sections);
  }
  if (synthesis._reverse_lifecycle_flow_id && synthesis._reverse_lifecycle_flow_title) {
    upsert_flow(context._plan, {
      _id: synthesis._reverse_lifecycle_flow_id,
      _title: synthesis._reverse_lifecycle_flow_title,
      _purpose: `Reverse the main ${synthesis._object_lower} lifecycle transition.`,
    }, context._changed_sections);
  }
  upsert_milestone(context._plan, {
    _id: synthesis._baseline_milestone_id,
    _title: synthesis._baseline_milestone_title,
    _items: [
      `${synthesis._entity_title} model`,
      `${synthesis._view_title} view`,
      `${synthesis._add_flow_title} flow`,
      ...(synthesis._delete_flow_id ? ["Edit and delete behavior"] : ["Edit behavior"]),
      ...(synthesis._lifecycle_flow_title ? [`${synthesis._lifecycle_flow_title} flow`] : []),
      `Finish and verify the ${synthesis._view_title.toLocaleLowerCase().replace(/\s+/gu, "-")} experience`,
    ],
  }, context._changed_sections);
}

function apply_personal_utility_baseline(context: EffectContext): void {
  if (context._plan._inferred_archetype !== "personal_utility") return;
  if (supports_list_tracker_synthesis(context._plan)) {
    apply_personal_list_baseline(context);
    return;
  }
  upsert_entity(context._plan, {
    _id: "personal_entry",
    _title: "Personal Entry",
    _fields: ["name", "status", "updated_at"],
    _purpose: "Main record for the personal utility.",
  }, context._changed_sections);
  upsert_view(context._plan, {
    _id: "personal_tracker",
    _title: "Personal Tracker",
    _purpose: "Review and update personal progress.",
  }, context._changed_sections);
  upsert_flow(context._plan, {
    _id: "add_personal_entry",
    _title: "Add Personal Entry",
    _purpose: "Create a new personal tracking entry.",
  }, context._changed_sections);
}

function apply_business_baseline(context: EffectContext): void {
  if (!is_profile(context._plan._inferred_archetype, ["business_app", "record_management"])) return;
  upsert_entity(context._plan, {
    _id: "business_record",
    _title: "Business Record",
    _fields: ["title", "status", "owner", "updated_at"],
    _purpose: "Generic operational record until core records are confirmed.",
  }, context._changed_sections);
  upsert_flow(context._plan, {
    _id: "create_record",
    _title: "Create Record",
    _purpose: "Create a new operational record.",
  }, context._changed_sections);
}

function apply_game_baseline(context: EffectContext): void {
  if (context._plan._inferred_archetype !== "game") return;
  upsert_entity(context._plan, {
    _id: "player",
    _title: "Player",
    _fields: ["name", "score"],
    _purpose: "Represents a game participant.",
  }, context._changed_sections);
  upsert_view(context._plan, {
    _id: "game_play",
    _title: "Game Play",
    _purpose: "Primary playable screen.",
  }, context._changed_sections);
  upsert_flow(context._plan, {
    _id: "start_game",
    _title: "Start Game",
    _purpose: "Begin the first playable loop.",
  }, context._changed_sections);
}

function apply_api_baseline(context: EffectContext): void {
  if (context._plan._inferred_archetype !== "api") return;
  upsert_entity(context._plan, {
    _id: "api_request",
    _title: "API Request",
    _fields: ["received_at", "status", "payload_reference"],
    _purpose: "Tracks incoming work handled by the backend.",
  }, context._changed_sections);
  upsert_flow(context._plan, {
    _id: "handle_request",
    _title: "Handle Request",
    _purpose: "Receive, validate, process, and respond to incoming API work.",
  }, context._changed_sections);
  upsert_module(context._plan, {
    _id: "api_runtime",
    _title: "API Runtime",
    _required: true,
    _reason: "Required by the selected API/backend archetype.",
  }, context._changed_sections);
}

function apply_agent_baseline(context: EffectContext): void {
  if (context._plan._inferred_archetype !== "agent") return;
  upsert_entity(context._plan, {
    _id: "conversation",
    _title: "Conversation",
    _fields: ["user_message", "agent_response", "status"],
    _purpose: "Tracks assistant interactions.",
  }, context._changed_sections);
  upsert_flow(context._plan, {
    _id: "handle_user_request",
    _title: "Handle User Request",
    _purpose: "Receive a user request and prepare an assistant response.",
  }, context._changed_sections);
  upsert_capability(context._plan, {
    _id: "ai_assistant",
    _title: "AI assistant",
    _category: "ai",
    _state: "inferred",
    _reason: "Required by the selected assistant or agent archetype.",
  }, context._changed_sections);
}

function apply_list_structure(context: EffectContext): void {
  const value = context._answer_value;
  apply_personal_list_baseline(context);
  const synthesis = list_tracker_context(context._plan);
  if (!synthesis) return;
  if (value_has(value, "multiple_named")) {
    upsert_entity(context._plan, {
      _id: synthesis._collection_entity_id,
      _title: synthesis._collection_title,
      _fields: ["name", "created_at", "status"],
      _purpose: `Represents a named ${synthesis._collection_title.toLocaleLowerCase()}.`,
    }, context._changed_sections);
    add_entity_fields(context._plan, synthesis._entity_id, [synthesis._collection_relation_field], context._changed_sections);
    upsert_view(context._plan, {
      _id: synthesis._overview_view_id,
      _title: `${synthesis._collection_title} Overview`,
      _purpose: `Select, create, rename, or delete named ${pluralize_label(synthesis._collection_title)}.`,
    }, context._changed_sections);
    upsert_flow(context._plan, {
      _id: `create_${synthesis._collection_entity_id}`,
      _title: `Create ${synthesis._collection_title}`,
      _purpose: `Create a named ${synthesis._collection_title.toLocaleLowerCase()}.`,
    }, context._changed_sections);
    upsert_flow(context._plan, {
      _id: `rename_${synthesis._collection_entity_id}`,
      _title: `Rename ${synthesis._collection_title}`,
      _purpose: `Rename an existing ${synthesis._collection_title.toLocaleLowerCase()}.`,
    }, context._changed_sections);
    upsert_flow(context._plan, {
      _id: `delete_${synthesis._collection_entity_id}`,
      _title: `Delete ${synthesis._collection_title}`,
      _purpose: `Delete a named ${synthesis._collection_title.toLocaleLowerCase()} and handle its ${synthesis._object_plural}.`,
    }, context._changed_sections);
    upsert_flow(context._plan, {
      _id: `select_${synthesis._collection_entity_id}`,
      _title: `Select ${synthesis._collection_title}`,
      _purpose: `Navigate between named ${pluralize_label(synthesis._collection_title)}.`,
    }, context._changed_sections);
    upsert_milestone(context._plan, {
      _id: synthesis._multi_milestone_id,
      _title: `Multi-${synthesis._collection_title.toLocaleLowerCase()} Support`,
      _items: [
        `${synthesis._collection_title} entity`,
        `${synthesis._object_plural} linked to a collection`,
        `${synthesis._collection_title} overview`,
        `Create, rename, delete, and select ${synthesis._collection_title.toLocaleLowerCase()} flows`,
      ],
    }, context._changed_sections);
    return;
  }

  remove_plan_items(context._plan, context._changed_sections, {
    _entities: ["shopping_list", "task_list", "packing_list", "reading_list", "habit_group", "expense_group"],
    _views: ["list_overview", "task_list_overview", "packing_list_overview", "reading_list_overview", "habit_group_overview", "expense_group_overview", "nutrition_log_overview"],
    _flows: [
      "create_shopping_list",
      "rename_shopping_list",
      "delete_shopping_list",
      "select_shopping_list",
      "create_task_list",
      "rename_task_list",
      "delete_task_list",
      "select_task_list",
      "create_packing_list",
      "rename_packing_list",
      "delete_packing_list",
      "select_packing_list",
      "create_reading_list",
      "rename_reading_list",
      "delete_reading_list",
      "select_reading_list",
      "create_habit_group",
      "rename_habit_group",
      "delete_habit_group",
      "select_habit_group",
      "create_expense_group",
      "rename_expense_group",
      "delete_expense_group",
      "select_expense_group",
      "create_nutrition_log",
      "rename_nutrition_log",
      "delete_nutrition_log",
      "select_nutrition_log",
    ],
    _milestones: [
      "multi_list_support",
      "multi_task_list_support",
      "multi_packing_list_support",
      "multi_reading_list_support",
      "multi_habit_group_support",
      "multi_expense_group_support",
      "multi_nutrition_log_support",
    ],
  });
  for (const entity_id of ["shopping_item", "task", "packing_item", "reading_item", "habit", "expense", "calorie_entry", "meal"]) {
    remove_entity_fields(context._plan, entity_id, [
      "shopping_list_id",
      "task_list_id",
      "packing_list_id",
      "reading_list_id",
      "habit_group_id",
      "expense_group_id",
      "nutrition_log_id",
    ], context._changed_sections);
  }
  add_assumption(context._plan, {
    _id: "list_structure",
    _label: "List structure",
    _value: `One main ${synthesis._view_title.toLocaleLowerCase()}`,
    _state: "confirmed",
    _source: "planning_answer_application",
    _question_id: "list_structure",
  }, context._changed_sections);
  upsert_milestone(context._plan, {
    _id: synthesis._baseline_milestone_id,
    _title: synthesis._baseline_milestone_title,
    _items: [
      `${synthesis._entity_title} model`,
      `One main ${synthesis._view_title.toLocaleLowerCase()} view`,
      `${synthesis._add_flow_title} flow`,
      ...(synthesis._lifecycle_flow_title ? [`${synthesis._lifecycle_flow_title} flow`] : []),
    ],
  }, context._changed_sections);
}

function apply_list_item_fields(context: EffectContext): void {
  const fields = value_list(context._answer_value).map((item) => normalize_id(item));
  const synthesis = list_tracker_context(context._plan);
  if (!synthesis) return;
  const selectable_fields = [
    "name",
    "title",
    "quantity",
    "category",
    "notes",
    "store",
    "priority",
    "due_date",
    "recurrence",
    "amount",
    "date",
  ];
  const removable = selectable_fields.filter((field) =>
    !fields.includes(field) && !synthesis._entity_fields.includes(field)
  );
  remove_entity_fields(context._plan, synthesis._entity_id, removable, context._changed_sections);
  add_entity_fields(context._plan, synthesis._entity_id, fields, context._changed_sections);
  upsert_flow(context._plan, {
    _id: `${synthesis._edit_flow_id}_details`,
    _title: `${synthesis._edit_flow_title} Details`,
    _purpose: `Edit selected ${synthesis._object_lower} details: ${fields.join(", ")}.`,
  }, context._changed_sections);
}

function apply_completed_item_behavior(context: EffectContext): void {
  const synthesis = list_tracker_context(context._plan);
  if (!synthesis) return;
  if (!synthesis._lifecycle_flow_id || !synthesis._lifecycle_flow_title) return;
  const completed_label = synthesis._lifecycle_states[1]
    ? normalize_id(synthesis._lifecycle_states[1])
    : "completed";
  const hide_flow_id = synthesis._object_id === "shopping_item"
    ? "hide_completed_items"
    : `hide_${completed_label}_${pluralize_label(synthesis._entity_id)}`;
  const show_flow_id = synthesis._object_id === "shopping_item"
    ? "show_completed_items"
    : `show_${completed_label}_${pluralize_label(synthesis._entity_id)}`;
  const archive_flow_id = synthesis._object_id === "shopping_item"
    ? "archive_completed_item"
    : `archive_${completed_label}_${synthesis._entity_id}`;
  remove_plan_items(context._plan, context._changed_sections, {
    _views: [
      "completed_items_history",
      "packing_history",
      "reading_history",
      "habit_history",
      "expense_history",
      "nutrition_history",
    ],
    _flows: [
      "archive_completed_item",
      "show_completed_items",
      "hide_completed_items",
      "hide_packed_packing_items",
      "show_packed_packing_items",
      "archive_packed_packing_item",
      "hide_finished_reading_items",
      "show_finished_reading_items",
      "archive_finished_reading_item",
      "hide_logged_habits",
      "show_logged_habits",
      "archive_logged_habit",
      "hide_categorized_expenses",
      "show_categorized_expenses",
      "archive_categorized_expense",
      "hide_reviewed_calorie_entries",
      "show_reviewed_calorie_entries",
      "archive_reviewed_calorie_entry",
      "hide_logged_meals",
      "show_logged_meals",
      "archive_logged_meal",
    ],
  });
  if (value_has(context._answer_value, "hide_completed")) {
    upsert_flow(context._plan, {
      _id: hide_flow_id,
      _title: `Hide ${title_from_id(completed_label)} ${title_from_id(synthesis._entity_id)}s`,
      _purpose: `Hide ${completed_label.replace(/_/gu, " ")} ${synthesis._object_plural} from the active list.`,
    }, context._changed_sections);
    return;
  }
  if (value_has(context._answer_value, "separate_completed")) {
    upsert_view(context._plan, {
      _id: synthesis._history_view_id,
      _title: synthesis._history_view_title,
      _purpose: `Review ${completed_label.replace(/_/gu, " ")} ${synthesis._object_plural} separately from the active list.`,
    }, context._changed_sections);
    upsert_flow(context._plan, {
      _id: archive_flow_id,
      _title: `Archive ${title_from_id(completed_label)} ${synthesis._entity_title}`,
      _purpose: `Move ${completed_label.replace(/_/gu, " ")} ${synthesis._object_plural} into history.`,
    }, context._changed_sections);
    return;
  }
  upsert_flow(context._plan, {
    _id: show_flow_id,
    _title: `Show ${title_from_id(completed_label)} ${title_from_id(synthesis._entity_id)}s`,
    _purpose: `Keep ${completed_label.replace(/_/gu, " ")} ${synthesis._object_plural} visible in the main list.`,
  }, context._changed_sections);
}

function apply_history_behavior(context: EffectContext): void {
  const synthesis = list_tracker_context(context._plan);
  if (!synthesis) return;
  if (value_has(context._answer_value, "none")) {
    remove_plan_items(context._plan, context._changed_sections, {
      _views: [synthesis._history_view_id],
      _milestones: [`${synthesis._entity_id}_history`],
    });
    return;
  }
  upsert_view(context._plan, {
    _id: synthesis._history_view_id,
    _title: synthesis._history_view_title,
    _purpose: `Review ${synthesis._object_lower} history and previous status changes.`,
  }, context._changed_sections);
  upsert_milestone(context._plan, {
    _id: `${synthesis._entity_id}_history`,
    _title: `${synthesis._entity_title} History`,
    _items: [
      `${synthesis._history_view_title} view`,
      `${synthesis._entity_title} status history`,
    ],
  }, context._changed_sections);
}

function apply_sync_behavior(context: EffectContext): void {
  if (value_has(context._answer_value, "local_only")) {
    remove_plan_items(context._plan, context._changed_sections, {
      _modules: ["server_persistence", "sync"],
      _capabilities: ["synchronization", "shared_lists"],
    });
    add_assumption(context._plan, {
      _id: "sync_behavior",
      _label: "Sync behavior",
      _value: "Local only first version",
      _state: "confirmed",
      _source: "planning_answer_application",
      _question_id: "sync_behavior",
    }, context._changed_sections);
    return;
  }
  upsert_capability(context._plan, {
    _id: "synchronization",
    _title: "Synchronization",
    _category: "runtime",
    _state: "confirmed",
    _reason: `Required by sync behavior: ${value_label(context._answer_value)}.`,
  }, context._changed_sections);
  upsert_module(context._plan, {
    _id: "server_persistence",
    _title: "Server Persistence",
    _required: true,
    _reason: "Required for cross-device or shared list synchronization.",
  }, context._changed_sections);
  upsert_module(context._plan, {
    _id: "sync",
    _title: "Sync",
    _required: true,
    _reason: "Required for cross-device or shared list synchronization.",
  }, context._changed_sections);
  if (value_has(context._answer_value, "shared")) {
    upsert_capability(context._plan, {
      _id: "shared_lists",
      _title: "Shared lists",
      _category: "collaboration",
      _state: "confirmed",
      _reason: "The user selected sharing with others.",
    }, context._changed_sections);
  }
}

function apply_roles(context: EffectContext): void {
  const scope = normalize_scope_from_answer(context._answer_value);
  const may_refine_scope = context._plan._scope === "unknown";
  if (scope && may_refine_scope) {
    context._plan._scope = scope;
    context._changed_sections.add("facts");
  }
  upsert_view(context._plan, {
    _id: "role_workspace",
    _title: "Role Workspace",
    _purpose: `Organize the first version around these roles: ${value_label(context._answer_value)}.`,
  }, context._changed_sections);
}

function apply_core_records(context: EffectContext): void {
  add_business_records(context._plan, value_list(context._answer_value), context._changed_sections);
  upsert_milestone(context._plan, {
    _id: "core_records",
    _title: "Core Records",
    _items: value_list(context._answer_value).map((value) => `${record_title(normalize_id(value))} record`),
  }, context._changed_sections);
}

function apply_first_workflow(context: EffectContext): void {
  const workflow = normalize_id(value_list(context._answer_value)[0] ?? "first_workflow");
  upsert_flow(context._plan, {
    _id: workflow,
    _title: record_title(workflow),
    _purpose: "First workflow selected during initial planning.",
  }, context._changed_sections);
  upsert_milestone(context._plan, {
    _id: "first_workflow",
    _title: "First Workflow",
    _items: [`Implement ${record_title(workflow).toLocaleLowerCase()}`],
  }, context._changed_sections);
}

function apply_record_lifecycle(context: EffectContext): void {
  const statuses = value_list(context._answer_value).map((item) => normalize_id(item));
  for (const entity of context._plan._proposed_entities) {
    if (["record", "business_record", "support_ticket", "request", "case", "task"].includes(entity._id)) {
      entity._fields = unique_strings([...(entity._fields ?? []), "status"]);
    }
  }
  upsert_view(context._plan, {
    _id: "record_queue",
    _title: "Record Queue",
    _purpose: `Review records by status: ${statuses.join(", ")}.`,
  }, context._changed_sections);
  upsert_flow(context._plan, {
    _id: "update_record_status",
    _title: "Update Record Status",
    _purpose: "Move a record through the selected lifecycle.",
  }, context._changed_sections);
}

function apply_assignment_model(context: EffectContext): void {
  if (value_has(context._answer_value, "no_assignment")) {
    remove_plan_items(context._plan, context._changed_sections, {
      _flows: ["assign_record_owner"],
    });
    for (const entity of context._plan._proposed_entities) {
      remove_entity_fields(context._plan, entity._id, ["owner", "team_id"], context._changed_sections);
    }
    return;
  }
  const field = value_has(context._answer_value, "team_queue") ? "team_id" : "owner";
  for (const entity of context._plan._proposed_entities) {
    if (["record", "business_record", "support_ticket", "request", "case", "task"].includes(entity._id)) {
      add_entity_fields(context._plan, entity._id, [field], context._changed_sections);
    }
  }
  upsert_flow(context._plan, {
    _id: "assign_record_owner",
    _title: "Assign Record Owner",
    _purpose: "Assign records according to the selected ownership model.",
  }, context._changed_sections);
}

function apply_game_mode(context: EffectContext): void {
  if (value_has(context._answer_value, "multiplayer")) {
    upsert_entity(context._plan, {
      _id: "game_session",
      _title: "Game Session",
      _fields: ["status", "players", "current_round"],
      _purpose: "Tracks a multiplayer game session.",
    }, context._changed_sections);
    upsert_view(context._plan, {
      _id: "lobby",
      _title: "Lobby",
      _purpose: "Let players join before the game starts.",
    }, context._changed_sections);
    upsert_flow(context._plan, {
      _id: "invite_players",
      _title: "Invite Players",
      _purpose: "Invite or add players to a session.",
    }, context._changed_sections);
    upsert_capability(context._plan, {
      _id: "multiplayer_sessions",
      _title: "Multiplayer sessions",
      _category: "networking",
      _state: "confirmed",
      _reason: "Required by multiplayer game mode.",
    }, context._changed_sections);
    upsert_module(context._plan, {
      _id: "realtime_sessions",
      _title: "Realtime Sessions",
      _required: true,
      _reason: "Required for multiplayer session state.",
    }, context._changed_sections);
    return;
  }
  remove_plan_items(context._plan, context._changed_sections, {
    _entities: ["game_session"],
    _views: ["lobby"],
    _flows: ["invite_players"],
    _modules: ["realtime_sessions"],
    _capabilities: ["multiplayer_sessions"],
  });
  upsert_flow(context._plan, {
    _id: "single_player_loop",
    _title: "Single-player Loop",
    _purpose: "Play the first game loop without multiplayer session state.",
  }, context._changed_sections);
}

function apply_game_objective(context: EffectContext): void {
  upsert_flow(context._plan, {
    _id: "game_objective_loop",
    _title: "Game Objective Loop",
    _purpose: value_label(context._answer_value),
  }, context._changed_sections);
}

function apply_scoring_model(context: EffectContext): void {
  if (value_has(context._answer_value, "no_score")) {
    remove_plan_items(context._plan, context._changed_sections, {
      _capabilities: ["scoring"],
      _flows: ["update_score"],
    });
    return;
  }
  add_entity_fields(context._plan, "player", ["score"], context._changed_sections);
  upsert_flow(context._plan, {
    _id: "update_score",
    _title: "Update Score",
    _purpose: `Track progress using ${value_label(context._answer_value)}.`,
  }, context._changed_sections);
  upsert_capability(context._plan, {
    _id: "scoring",
    _title: "Scoring",
    _category: "gameplay",
    _state: "confirmed",
    _reason: `Required by the selected scoring model: ${value_label(context._answer_value)}.`,
  }, context._changed_sections);
}

function apply_api_workflow(context: EffectContext): void {
  if (value_has(context._answer_value, "receive_webhook")) {
    upsert_flow(context._plan, {
      _id: "receive_webhook",
      _title: "Receive Webhook",
      _purpose: "Receive and validate webhook events.",
    }, context._changed_sections);
  }
  if (value_has(context._answer_value, "process_uploaded_files")) {
    upsert_entity(context._plan, {
      _id: "uploaded_file",
      _title: "Uploaded File",
      _fields: ["filename", "status", "uploaded_at"],
      _purpose: "Tracks files submitted to the backend.",
    }, context._changed_sections);
    upsert_flow(context._plan, {
      _id: "process_uploaded_file",
      _title: "Process Uploaded File",
      _purpose: "Receive and process an uploaded file.",
    }, context._changed_sections);
  }
}

function apply_payload_format(context: EffectContext): void {
  if (value_has(context._answer_value, "multipart")) {
    upsert_capability(context._plan, {
      _id: "file_upload",
      _title: "File upload",
      _category: "api",
      _state: "confirmed",
      _reason: "Required by the selected API payload format.",
    }, context._changed_sections);
    upsert_module(context._plan, {
      _id: "file_upload",
      _title: "File Upload",
      _required: true,
      _reason: "Required by multipart file-upload payloads.",
    }, context._changed_sections);
    return;
  }
  remove_plan_items(context._plan, context._changed_sections, {
    _modules: ["file_upload"],
    _capabilities: ["file_upload"],
  });
  upsert_capability(context._plan, {
    _id: "request_validation",
    _title: "Request validation",
    _category: "api",
    _state: "confirmed",
    _reason: `Required by the selected payload format: ${value_label(context._answer_value)}.`,
  }, context._changed_sections);
}

function apply_response_behavior(context: EffectContext): void {
  if (value_has(context._answer_value, "queued_job")) {
    upsert_entity(context._plan, {
      _id: "processing_job",
      _title: "Processing Job",
      _fields: ["status", "created_at", "completed_at"],
      _purpose: "Tracks asynchronous backend work.",
    }, context._changed_sections);
    upsert_module(context._plan, {
      _id: "job_queue",
      _title: "Job Queue",
      _required: true,
      _reason: "Required for queued API work.",
    }, context._changed_sections);
    upsert_flow(context._plan, {
      _id: "return_job_status",
      _title: "Return Job Status",
      _purpose: "Return a queued job identifier and status.",
    }, context._changed_sections);
    return;
  }
  remove_plan_items(context._plan, context._changed_sections, {
    _entities: ["processing_job"],
    _modules: ["job_queue"],
    _flows: ["return_job_status"],
  });
  upsert_flow(context._plan, {
    _id: "return_immediate_result",
    _title: "Return Immediate Result",
    _purpose: "Return the processing result in the API response.",
  }, context._changed_sections);
}

function apply_agent_target_user(context: EffectContext): void {
  apply_roles(context);
}

function apply_agent_task(context: EffectContext): void {
  upsert_flow(context._plan, {
    _id: "agent_primary_task",
    _title: "Agent Primary Task",
    _purpose: value_label(context._answer_value),
  }, context._changed_sections);
}

function apply_allowed_actions(context: EffectContext): void {
  if (value_has(context._answer_value, "answer_questions")) {
    upsert_flow(context._plan, {
      _id: "answer_question",
      _title: "Answer Question",
      _purpose: "Answer user questions within the assistant's scope.",
    }, context._changed_sections);
  }
  const action_values = value_list(context._answer_value).filter((value) =>
    normalize_id(value) !== "answer_questions"
  );
  if (action_values.length > 0) {
    upsert_capability(context._plan, {
      _id: "tool_permissions",
      _title: "Tool permissions",
      _category: "agent_safety",
      _state: "confirmed",
      _reason: `Required by selected agent actions: ${action_values.join(", ")}.`,
    }, context._changed_sections);
  }
}

function apply_autonomy(context: EffectContext): void {
  if (value_has(context._answer_value, "always_ask") || value_has(context._answer_value, "important_actions")) {
    upsert_capability(context._plan, {
      _id: "approval_boundary",
      _title: "Approval boundary",
      _category: "agent_safety",
      _state: "confirmed",
      _reason: `Required by the selected autonomy boundary: ${value_label(context._answer_value)}.`,
    }, context._changed_sections);
    return;
  }
  upsert_capability(context._plan, {
    _id: "agent_audit",
    _title: "Agent audit trail",
    _category: "agent_safety",
    _state: "confirmed",
    _reason: "Required when the agent can act without approval.",
  }, context._changed_sections);
  upsert_capability(context._plan, {
    _id: "tool_permissions",
    _title: "Tool permissions",
    _category: "agent_safety",
    _state: "confirmed",
    _reason: "Required when the agent can act without approval.",
  }, context._changed_sections);
}

const BASELINE_HANDLERS: readonly AnswerEffectHandler[] = [
  {
    _id: "personal_list_baseline",
    _profiles: ["personal_list", "ambiguous_custom"],
    _question_keys: ["__baseline"],
    _apply: apply_personal_list_baseline,
  },
  {
    _id: "personal_utility_baseline",
    _profiles: ["personal_utility"],
    _question_keys: ["__baseline"],
    _apply: apply_personal_utility_baseline,
  },
  {
    _id: "business_baseline",
    _profiles: ["business_app", "record_management"],
    _question_keys: ["__baseline"],
    _apply: apply_business_baseline,
  },
  {
    _id: "game_baseline",
    _profiles: ["game"],
    _question_keys: ["__baseline"],
    _apply: apply_game_baseline,
  },
  {
    _id: "api_baseline",
    _profiles: ["api"],
    _question_keys: ["__baseline"],
    _apply: apply_api_baseline,
  },
  {
    _id: "agent_baseline",
    _profiles: ["agent"],
    _question_keys: ["__baseline"],
    _apply: apply_agent_baseline,
  },
];

const ANSWER_EFFECT_HANDLERS: readonly AnswerEffectHandler[] = [
  {
    _id: "semantic_core_object_answer",
    _profiles: ["personal_list", "personal_utility", "ambiguous_custom"],
    _question_keys: ["purpose_clarification"],
    _apply: apply_core_object_answer,
  },
  {
    _id: "semantic_scope_answer",
    _profiles: ["personal_list", "personal_utility", "ambiguous_custom"],
    _question_keys: ["scope", "primary_user"],
    _apply: apply_scope_answer,
  },
  {
    _id: "personal_list_structure",
    _profiles: ["personal_list", "personal_utility", "ambiguous_custom"],
    _question_keys: ["list_structure"],
    _apply: apply_list_structure,
  },
  {
    _id: "personal_list_item_fields",
    _profiles: ["personal_list", "personal_utility", "ambiguous_custom"],
    _question_keys: ["list_item_fields"],
    _apply: apply_list_item_fields,
  },
  {
    _id: "personal_list_completed_items",
    _profiles: ["personal_list", "personal_utility", "ambiguous_custom"],
    _question_keys: ["completed_item_behavior"],
    _apply: apply_completed_item_behavior,
  },
  {
    _id: "personal_list_history",
    _profiles: ["personal_list", "personal_utility", "ambiguous_custom"],
    _question_keys: ["history_behavior"],
    _apply: apply_history_behavior,
  },
  {
    _id: "personal_list_sync",
    _profiles: ["personal_list", "personal_utility", "ambiguous_custom"],
    _question_keys: ["sync_behavior", "sync_requirement"],
    _apply: apply_sync_behavior,
  },
  {
    _id: "business_roles",
    _profiles: ["business_app", "record_management", "agent"],
    _question_keys: ["primary_user"],
    _apply: apply_roles,
  },
  {
    _id: "business_core_records",
    _profiles: ["business_app", "record_management"],
    _question_keys: ["core_entities"],
    _apply: apply_core_records,
  },
  {
    _id: "business_first_workflow",
    _profiles: ["business_app", "record_management"],
    _question_keys: ["first_workflow"],
    _apply: apply_first_workflow,
  },
  {
    _id: "business_authentication",
    _profiles: ["business_app", "record_management"],
    _question_keys: ["authentication"],
    _apply: (context) => add_authentication(context._plan, context._answer_value, context._changed_sections),
  },
  {
    _id: "record_lifecycle",
    _profiles: ["record_management"],
    _question_keys: ["record_lifecycle"],
    _apply: apply_record_lifecycle,
  },
  {
    _id: "record_assignment",
    _profiles: ["record_management"],
    _question_keys: ["assignment_model"],
    _apply: apply_assignment_model,
  },
  {
    _id: "game_mode",
    _profiles: ["game"],
    _question_keys: ["game_mode"],
    _apply: apply_game_mode,
  },
  {
    _id: "game_objective",
    _profiles: ["game"],
    _question_keys: ["game_objective"],
    _apply: apply_game_objective,
  },
  {
    _id: "game_scoring",
    _profiles: ["game"],
    _question_keys: ["scoring_model"],
    _apply: apply_scoring_model,
  },
  {
    _id: "api_incoming_work",
    _profiles: ["api"],
    _question_keys: ["workflow_concepts"],
    _apply: apply_api_workflow,
  },
  {
    _id: "api_payload_format",
    _profiles: ["api"],
    _question_keys: ["payload_format"],
    _apply: apply_payload_format,
  },
  {
    _id: "api_authentication",
    _profiles: ["api"],
    _question_keys: ["authentication"],
    _apply: (context) => add_authentication(context._plan, context._answer_value, context._changed_sections, true),
  },
  {
    _id: "api_response",
    _profiles: ["api"],
    _question_keys: ["response_behavior"],
    _apply: apply_response_behavior,
  },
  {
    _id: "agent_target_user",
    _profiles: ["agent"],
    _question_keys: ["primary_user"],
    _apply: apply_agent_target_user,
  },
  {
    _id: "agent_primary_task",
    _profiles: ["agent"],
    _question_keys: ["agent_primary_task", "workflow_concepts"],
    _apply: apply_agent_task,
  },
  {
    _id: "agent_allowed_actions",
    _profiles: ["agent"],
    _question_keys: ["allowed_actions"],
    _apply: apply_allowed_actions,
  },
  {
    _id: "agent_autonomy",
    _profiles: ["agent"],
    _question_keys: ["autonomy_boundaries"],
    _apply: apply_autonomy,
  },
];

function effect_context(
  plan: MutablePlan,
  changed: Set<PlanSection>,
  question_key: string,
  question?: XVibeInitialPlanningQuestion,
  answer_value?: XVibeInitialPlanningValue,
): EffectContext {
  return {
    _plan: plan,
    _question: question,
    _question_key: question_key,
    _answer_value: answer_value,
    _answers: plan._answers,
    _changed_sections: changed,
  };
}

function apply_handlers(
  plan: MutablePlan,
  handlers: readonly AnswerEffectHandler[],
  question_key: string,
  changed: Set<PlanSection>,
  question?: XVibeInitialPlanningQuestion,
  answer_value?: XVibeInitialPlanningValue,
): void {
  const context = effect_context(plan, changed, question_key, question, answer_value);
  for (const handler of handlers) {
    if (!is_profile(plan._inferred_archetype, handler._profiles)) continue;
    if (!handler._question_keys.includes(question_key)) continue;
    handler._apply(context);
  }
}

function apply_all_answer_effects(plan: MutablePlan, changed: Set<PlanSection>): void {
  for (const [question_id, answer] of Object.entries(plan._answers)) {
    const question = plan._questions.find((candidate) => candidate._id === question_id);
    const question_key = question?._semantic_key ?? question_id;
    apply_handlers(plan, ANSWER_EFFECT_HANDLERS, question_id, changed, question, answer._value);
    if (question_key !== question_id) {
      apply_handlers(plan, ANSWER_EFFECT_HANDLERS, question_key, changed, question, answer._value);
    }
  }
}

function should_reclassify_purpose_answer(
  plan: MutablePlan,
  question: XVibeInitialPlanningQuestion,
): boolean {
  if (
    question._id !== "purpose_clarification" &&
    question._semantic_key !== "purpose_clarification"
  ) {
    return false;
  }
  if (plan._inferred_archetype === "ambiguous_custom") return true;
  return supports_list_tracker_synthesis(plan) && !selected_list_tracker_object(plan);
}

function clear_semantic_scaffold(plan: MutablePlan, changed: Set<PlanSection>): void {
  plan._proposed_entities = [];
  plan._proposed_views = [];
  plan._proposed_flows = [];
  plan._proposed_modules = [];
  plan._capabilities = [];
  plan._milestones = [];
  plan._assumptions = [];
  changed.add("entities");
  changed.add("views");
  changed.add("flows");
  changed.add("modules");
  changed.add("capabilities");
  changed.add("milestones");
  changed.add("assumptions");
}

function apply_reclassified_goal_summary(plan: MutablePlan, changed: Set<PlanSection>): void {
  if (plan._inferred_archetype === "personal_list" && has_task_list_signal(plan)) {
    plan._goal = "Build a task list app";
    plan._summary = "Plan a to-do list app for managing tasks and completion workflows.";
    changed.add("goal");
    changed.add("summary");
    return;
  }
  if (plan._inferred_archetype === "personal_list" && has_shopping_list_signal(plan)) {
    plan._goal = "Build a personal shopping list app";
    plan._summary = "Plan a personal list app for tracking shopping items.";
    changed.add("goal");
    changed.add("summary");
    return;
  }
  if (plan._inferred_archetype === "personal_list") {
    plan._goal = "Build a personal list app";
    plan._summary = "Plan a personal list app for tracking items and simple completion workflows.";
    changed.add("goal");
    changed.add("summary");
  }
}

function reclassify_ambiguous_purpose_answer(
  plan: MutablePlan,
  question: XVibeInitialPlanningQuestion,
  answer_value: XVibeInitialPlanningValue,
  changed: Set<PlanSection>,
): void {
  if (!should_reclassify_purpose_answer(plan, question)) return;
  const purpose = value_label(answer_value);
  if (!purpose) return;

  const combined_vision = `${plan._initial_vision} ${purpose}`.trim();
  const inference = infer_xvibe_initial_archetype({
    _initial_vision: combined_vision,
    _selected_app_type: plan._selected_app_type,
  });
  if (
    inference._inferred_archetype === "ambiguous_custom" ||
    inference._inferred_archetype === "unknown"
  ) {
    return;
  }

  const extraction = extract_xvibe_initial_vision_facts({
    _initial_vision: combined_vision,
    _selected_app_type: inference._selected_app_type,
    _inferred_archetype: inference._inferred_archetype,
    _inferred_scope: inference._scope,
  });
  const explicit_scope = extraction._facts.find((fact) =>
    fact._id === "scope" &&
    fact._state === "explicit" &&
    typeof fact._value === "string"
  );

  plan._selected_app_type = inference._selected_app_type;
  plan._inferred_archetype = inference._inferred_archetype;
  plan._scope = explicit_scope
    ? explicit_scope._value as XVibeInitialPlanningScope
    : inference._scope;
  plan._domain = xvibe_archetype_domain(inference._inferred_archetype);
  plan._facts = merge_xvibe_initial_planning_facts(
    plan._facts,
    inference._facts,
    extraction._facts,
  );
  plan._answers = merge_xvibe_initial_planning_answers(
    plan._answers,
    inference._answers,
    extraction._answers,
  );
  plan._warnings = unique_strings([
    ...inference._warnings,
    ...extraction._warnings,
  ]).filter((warning) => warning !== "ambiguous_custom_requires_clarification");
  clear_semantic_scaffold(plan, changed);
  for (const capability of extraction._capabilities) {
    upsert_capability(plan, capability, changed);
  }
  apply_reclassified_goal_summary(plan, changed);
  changed.add("facts");
  changed.add("answers");
  changed.add("warnings");
}

function finalize_plan(plan: MutablePlan, changed: Set<PlanSection>): XVibeInitialPlanningOutput {
  apply_handlers(plan, BASELINE_HANDLERS, "__baseline", changed);
  apply_all_answer_effects(plan, changed);
  sync_legacy_fields(plan);
  refresh_questions_and_lifecycle(plan, changed);
  sync_legacy_fields(plan);
  return plan;
}

export function synthesize_xvibe_initial_planning_output(
  plan: XVibeInitialPlanningOutput,
): XVibeInitialPlanningOutput {
  const next = clone_json(plan);
  const changed = new Set<PlanSection>();
  return finalize_plan(next, changed);
}

export function apply_xvibe_initial_planning_answer(
  input: XVibeInitialPlanningAnswerApplicationInput,
): XVibeInitialPlanningAnswerApplicationResult {
  const plan = clone_json(input._plan);
  const question = input._question ?? plan._current_question;
  if (!question) {
    return {
      _ok: false,
      _errors: ["current_question_missing"],
      _warnings: [...plan._warnings],
    };
  }

  const normalized = normalize_answer_value(question, input._answer);
  if (!normalized._ok) {
    return {
      _ok: false,
      _errors: [normalized._error],
      _warnings: [...plan._warnings],
    };
  }

  const changed = new Set<PlanSection>(["answers"]);
  const previous = plan._answers[question._id];
  const state = input._state ??
    (previous && !values_equal(previous._value, normalized._value) ? "revised" : "confirmed");
  const source = input._source ?? "planning_answer_application";

  plan._answers[question._id] = {
    _question_id: question._id,
    _value: clone_json(normalized._value),
    _state: state,
    _source: source,
    ...(input._updated_at ? { _updated_at: input._updated_at } : {}),
  };

  const question_key = question._semantic_key ?? question._id;
  upsert_fact(plan, {
    _id: question_key,
    _label: question._label ?? question._question,
    _value: clone_json(normalized._value),
    _state: state,
    _source: source,
    _confidence: 1,
    _question_id: question._id,
  }, changed);
  remove_assumptions_for_answer(plan, [question._id, question_key], changed);
  reclassify_ambiguous_purpose_answer(plan, question, normalized._value, changed);
  apply_handlers(plan, ANSWER_EFFECT_HANDLERS, question._id, changed, question, normalized._value);
  if (question_key !== question._id) {
    apply_handlers(plan, ANSWER_EFFECT_HANDLERS, question_key, changed, question, normalized._value);
  }

  const output = finalize_plan(plan, changed);
  const validation = validate_xvibe_initial_planning_output(output);
  if (!validation._ok) {
    return {
      _ok: false,
      _errors: validation._errors,
      _warnings: [...output._warnings, ...validation._warnings],
    };
  }

  return {
    _ok: true,
    _output: validation._output,
    _applied_question_id: question._id,
    _changed_sections: Array.from(changed).sort(),
    ...(validation._output._current_question
      ? { _next_question_id: validation._output._current_question._id }
      : {}),
    _warnings: [...output._warnings, ...validation._warnings],
  };
}
