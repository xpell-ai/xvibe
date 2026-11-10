import { _xu } from "@xpell/core";
import {
  extract_balanced_json,
  VibeOutputParserError,
  type XVibeParserDiagnostic,
} from "./VibeOutputParser.js";
import {
  normalize_xvibe_initial_semantic_traits,
  validate_xvibe_initial_semantic_traits,
  type XVibeInitialSemanticTraits,
} from "./InitialSemanticGrammar.js";
import {
  read_xvibe_explicit_planner_version,
  type XVibePlannerVersion,
} from "./InitialPlanningVersion.js";
import type {
  XVibePlannerV2CanonicalApplicationPlan,
  XVibePlannerV2StarterCapabilityContract,
} from "./PlannerV2Contracts.js";

export const XVIBE_INITIAL_PLANNING_CONTRACT_VERSION = 1;

export type XVibeInitialPlanningSelectedAppType =
  | "custom"
  | "personal_utility"
  | "business_app"
  | "game"
  | "api"
  | "agent";

export type XVibeInitialPlanningArchetype =
  | "ambiguous_custom"
  | "personal_utility"
  | "personal_list"
  | "business_app"
  | "record_management"
  | "crm"
  | "inventory"
  | "dashboard"
  | "playlist"
  | "nutrition"
  | "game"
  | "api"
  | "agent"
  | "unknown";

export type XVibeInitialPlanningScope =
  | "personal"
  | "team"
  | "business"
  | "public"
  | "backend"
  | "unknown";

export type XVibeInitialPlanningStatus =
  | "draft"
  | "awaiting_answer"
  | "complete"
  | "blocked";

export type XVibeInitialPlanningState =
  | "explicit"
  | "inferred"
  | "default"
  | "confirmed"
  | "revised"
  | "skipped"
  | "unknown";

export type XVibeInitialPlanningQuestionType =
  | "single_choice"
  | "multiple_choice"
  | "boolean"
  | "short_text"
  | "long_text"
  | "number"
  | "confirmation";

export type XVibeInitialPlanningValue =
  | string
  | string[]
  | boolean
  | number
  | null;

export type XVibeInitialPlanningFact = {
  _id: string;
  _label: string;
  _value: XVibeInitialPlanningValue;
  _state: XVibeInitialPlanningState;
  _source?: string;
  _confidence?: number;
  _question_id?: string;
};

export type XVibeInitialPlanningAnswer = {
  _question_id: string;
  _value: XVibeInitialPlanningValue;
  _state: XVibeInitialPlanningState;
  _source?: string;
  _updated_at?: string;
};

export type XVibeInitialPlanningQuestionOption = {
  _id: string;
  _label: string;
};

export type XVibeInitialPlanningQuestion = {
  _id: string;
  _semantic_key?: string;
  _label?: string;
  _description?: string;
  _type: XVibeInitialPlanningQuestionType;
  _question: string;
  _required: boolean;
  _options?: XVibeInitialPlanningQuestionOption[];
  _recommended_value?: XVibeInitialPlanningValue;
  _recommendation_reason?: string;
  _priority?: number;
  _reason?: string;
  _affected_plan_sections?: string[];
  _skippable?: boolean;
  _answer?: XVibeInitialPlanningValue;
  _answer_state?: XVibeInitialPlanningState;
};

export type XVibeInitialPlanningEntity = {
  _id: string;
  _title: string;
  _fields?: string[];
  _purpose?: string;
};

export type XVibeInitialPlanningView = {
  _id: string;
  _title: string;
  _purpose?: string;
};

export type XVibeInitialPlanningFlow = {
  _id: string;
  _title: string;
  _purpose?: string;
};

export type XVibeInitialPlanningModule = {
  _id: string;
  _title: string;
  _required?: boolean;
  _reason?: string;
};

export type XVibeInitialPlanningCapability = {
  _id: string;
  _title: string;
  _category?: string;
  _state?: XVibeInitialPlanningState;
  _reason?: string;
};

export type XVibeInitialPlanningMilestone = {
  _id: string;
  _title: string;
  _items: string[];
};

export type XVibeInitialPlanningOutput = {
  _type: "project-plan";
  _contract_version: typeof XVIBE_INITIAL_PLANNING_CONTRACT_VERSION;
  _planner_version?: XVibePlannerVersion;
  _selected_app_type: XVibeInitialPlanningSelectedAppType;
  _inferred_archetype: XVibeInitialPlanningArchetype;
  _scope: XVibeInitialPlanningScope;
  _goal: string;
  _summary: string;
  _initial_vision: string;
  _planning_status: XVibeInitialPlanningStatus;
  _facts: XVibeInitialPlanningFact[];
  _assumptions: XVibeInitialPlanningFact[];
  _answers: Record<string, XVibeInitialPlanningAnswer>;
  _questions: XVibeInitialPlanningQuestion[];
  _current_question: XVibeInitialPlanningQuestion | null;
  _proposed_entities: XVibeInitialPlanningEntity[];
  _proposed_views: XVibeInitialPlanningView[];
  _proposed_flows: XVibeInitialPlanningFlow[];
  _proposed_modules: XVibeInitialPlanningModule[];
  _capabilities: XVibeInitialPlanningCapability[];
  _milestones: XVibeInitialPlanningMilestone[];
  _warnings: string[];
  _semantic_traits?: XVibeInitialSemanticTraits;
  _canonical_application_plan?: XVibePlannerV2CanonicalApplicationPlan;
  _starter_capability_contract?: XVibePlannerV2StarterCapabilityContract;
  _unanswered_required_question_ids?: string[];
  _stage?: "planning";
  _domain?: string;
  _status?: string;
  _status_label?: string;
  _proposed?: {
    _entities?: XVibeInitialPlanningEntity[];
    _views?: XVibeInitialPlanningView[];
    _flows?: XVibeInitialPlanningFlow[];
    _server_modules?: XVibeInitialPlanningModule[];
  };
  _next_step?: {
    _title: string;
    _prompt: string;
    _question_id?: string;
  };
};

export type XVibeInitialPlanningValidationResult =
  | {
    _ok: true;
    _output: XVibeInitialPlanningOutput;
    _warnings: string[];
  }
  | {
    _ok: false;
    _errors: string[];
    _warnings: string[];
  };

export type XVibeInitialPlanningParsedOutput = {
  _output: XVibeInitialPlanningOutput;
  _diagnostics: XVibeParserDiagnostic[];
};

const SELECTED_APP_TYPES = new Set<XVibeInitialPlanningSelectedAppType>([
  "custom",
  "personal_utility",
  "business_app",
  "game",
  "api",
  "agent",
]);
const ARCHETYPES = new Set<XVibeInitialPlanningArchetype>([
  "ambiguous_custom",
  "personal_utility",
  "personal_list",
  "business_app",
  "record_management",
  "crm",
  "inventory",
  "dashboard",
  "playlist",
  "nutrition",
  "game",
  "api",
  "agent",
  "unknown",
]);
const SCOPES = new Set<XVibeInitialPlanningScope>([
  "personal",
  "team",
  "business",
  "public",
  "backend",
  "unknown",
]);
const STATUSES = new Set<XVibeInitialPlanningStatus>([
  "draft",
  "awaiting_answer",
  "complete",
  "blocked",
]);
const STATES = new Set<XVibeInitialPlanningState>([
  "explicit",
  "inferred",
  "default",
  "confirmed",
  "revised",
  "skipped",
  "unknown",
]);
const QUESTION_TYPES = new Set<XVibeInitialPlanningQuestionType>([
  "single_choice",
  "multiple_choice",
  "boolean",
  "short_text",
  "long_text",
  "number",
  "confirmation",
]);
const ANSWER_COMPLETE_STATES = new Set<XVibeInitialPlanningState>([
  "explicit",
  "inferred",
  "default",
  "confirmed",
  "revised",
]);
const FORBIDDEN_QUESTION_PATTERN =
  /<[^>]+>|\b(?:html|css|xui|json|react|vue|svelte|component|lucide|heroicons|fontawesome|material\s+icons?|tailwind|className|_children|_type)\b/iu;

function clone_json<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function non_empty_string(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function normalize_id(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .trim()
    .toLocaleLowerCase()
    .replace(/\s+/gu, "_")
    .replace(/[^a-z0-9_-]+/gu, "_")
    .replace(/_+/gu, "_")
    .replace(/^[^a-z0-9]+|[^a-z0-9]+$/gu, "");
}

function option_id_from_label(value: string): string {
  return normalize_id(value) || value.trim().toLocaleLowerCase();
}

function to_string_array(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const result: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const normalized = item.trim().replace(/\s+/gu, " ");
    if (normalized && !result.includes(normalized)) result.push(normalized);
  }
  return result;
}

function normalize_legacy_question_type(value: unknown): XVibeInitialPlanningQuestionType {
  if (value === "single") return "single_choice";
  if (value === "multi") return "multiple_choice";
  if (value === "text") return "short_text";
  return QUESTION_TYPES.has(value as XVibeInitialPlanningQuestionType)
    ? value as XVibeInitialPlanningQuestionType
    : "short_text";
}

function normalize_options(value: unknown): XVibeInitialPlanningQuestionOption[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const options: XVibeInitialPlanningQuestionOption[] = [];
  for (const raw_option of value) {
    if (typeof raw_option === "string") {
      const label = raw_option.trim().replace(/\s+/gu, " ");
      const id = option_id_from_label(label);
      if (label && id && !options.some((option) => option._id === id)) {
        options.push({ _id: id, _label: label });
      }
      continue;
    }
    if (!_xu.is_plain_object(raw_option)) continue;
    const label = typeof raw_option._label === "string"
      ? raw_option._label.trim().replace(/\s+/gu, " ")
      : "";
    const id = normalize_id(raw_option._id) || option_id_from_label(label);
    if (label && id && !options.some((option) => option._id === id)) {
      options.push({ _id: id, _label: label });
    }
  }
  return options.length > 0 ? options : undefined;
}

function normalize_question(raw_question: unknown): XVibeInitialPlanningQuestion | undefined {
  if (
    !_xu.is_plain_object(raw_question) ||
    !non_empty_string(raw_question._id) ||
    !non_empty_string(raw_question._question)
  ) {
    return undefined;
  }

  const options = normalize_options(raw_question._options);
  const answer_state = STATES.has(raw_question._answer_state as XVibeInitialPlanningState)
    ? raw_question._answer_state as XVibeInitialPlanningState
    : undefined;

  return {
    _id: normalize_id(raw_question._id),
    ...(non_empty_string(raw_question._semantic_key)
      ? { _semantic_key: normalize_id(raw_question._semantic_key) }
      : {}),
    ...(non_empty_string(raw_question._label)
      ? { _label: raw_question._label.trim().replace(/\s+/gu, " ") }
      : {}),
    ...(non_empty_string(raw_question._description)
      ? { _description: raw_question._description.trim().replace(/\s+/gu, " ") }
      : {}),
    _type: normalize_legacy_question_type(raw_question._type),
    _question: raw_question._question.trim().replace(/\s+/gu, " "),
    _required: typeof raw_question._required === "boolean"
      ? raw_question._required
      : true,
    ...(options ? { _options: options } : {}),
    ...(raw_question._recommended_value !== undefined
      ? { _recommended_value: clone_json(raw_question._recommended_value) as XVibeInitialPlanningValue }
      : {}),
    ...(non_empty_string(raw_question._recommendation_reason)
      ? { _recommendation_reason: raw_question._recommendation_reason.trim().replace(/\s+/gu, " ") }
      : {}),
    ...(typeof raw_question._priority === "number"
      ? { _priority: raw_question._priority }
      : {}),
    ...(non_empty_string(raw_question._reason)
      ? { _reason: raw_question._reason.trim().replace(/\s+/gu, " ") }
      : {}),
    ...(Array.isArray(raw_question._affected_plan_sections)
      ? { _affected_plan_sections: to_string_array(raw_question._affected_plan_sections) }
      : {}),
    ...(typeof raw_question._skippable === "boolean"
      ? { _skippable: raw_question._skippable }
      : {}),
    ...(raw_question._answer !== undefined
      ? { _answer: clone_json(raw_question._answer) as XVibeInitialPlanningValue }
      : {}),
    ...(answer_state ? { _answer_state: answer_state } : {}),
  };
}

function semantic_answer_value(value: unknown): XVibeInitialPlanningValue {
  if (_xu.is_plain_object(value) && "_value" in value) {
    return semantic_answer_value(value._value);
  }
  if (Array.isArray(value)) return to_string_array(value);
  if (typeof value === "string") return value.trim().replace(/\s+/gu, " ");
  if (typeof value === "boolean" || typeof value === "number") return value;
  return null;
}

function has_answer_value(value: XVibeInitialPlanningValue): boolean {
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "string") return value.trim().length > 0;
  return typeof value === "boolean" || typeof value === "number";
}

function normalize_answers(
  raw_answers: unknown,
  questions: XVibeInitialPlanningQuestion[],
): Record<string, XVibeInitialPlanningAnswer> {
  const result: Record<string, XVibeInitialPlanningAnswer> = {};
  if (!_xu.is_plain_object(raw_answers)) return result;

  for (const [raw_id, raw_answer] of Object.entries(raw_answers)) {
    const question_id = normalize_id(raw_id);

    const raw_state = _xu.is_plain_object(raw_answer)
      ? raw_answer._state
      : undefined;
    const state = STATES.has(raw_state as XVibeInitialPlanningState)
      ? raw_state as XVibeInitialPlanningState
      : "explicit";
    const value = semantic_answer_value(raw_answer);
    if (!has_answer_value(value) && state !== "skipped" && state !== "unknown") {
      continue;
    }

    result[question_id] = {
      _question_id: question_id,
      _value: value,
      _state: state,
      ...(_xu.is_plain_object(raw_answer) && typeof raw_answer._source === "string"
        ? { _source: raw_answer._source }
        : {}),
      ...(_xu.is_plain_object(raw_answer) && typeof raw_answer._updated_at === "string"
        ? { _updated_at: raw_answer._updated_at }
        : {}),
    };
  }

  return result;
}

function normalize_named_items<T extends { _id: string; _title: string }>(
  value: unknown,
  map_item: (item: Record<string, unknown>, id: string, title: string) => T,
): T[] {
  if (!Array.isArray(value)) return [];
  const result: T[] = [];
  for (const raw_item of value) {
    if (!_xu.is_plain_object(raw_item)) continue;
    const title = non_empty_string(raw_item._title)
      ? raw_item._title.trim().replace(/\s+/gu, " ")
      : non_empty_string(raw_item._id)
        ? raw_item._id.trim().replace(/\s+/gu, " ")
        : "";
    const id = normalize_id(raw_item._id) || normalize_id(title);
    if (!id || !title || result.some((item) => item._id === id)) continue;
    result.push(map_item(raw_item, id, title));
  }
  return result;
}

function normalize_facts(value: unknown): XVibeInitialPlanningFact[] {
  if (!Array.isArray(value)) return [];
  const result: XVibeInitialPlanningFact[] = [];
  for (const raw_item of value) {
    if (!_xu.is_plain_object(raw_item)) continue;
    const label = non_empty_string(raw_item._label)
      ? raw_item._label.trim().replace(/\s+/gu, " ")
      : non_empty_string(raw_item._id)
        ? raw_item._id.trim().replace(/\s+/gu, " ")
        : "";
    const id = normalize_id(raw_item._id) || normalize_id(label);
    if (!id || !label || result.some((item) => item._id === id)) continue;
    const state = STATES.has(raw_item._state as XVibeInitialPlanningState)
      ? raw_item._state as XVibeInitialPlanningState
      : "unknown";
    result.push({
      _id: id,
      _label: label,
      _value: semantic_answer_value(raw_item._value),
      _state: state,
      ...(typeof raw_item._source === "string" ? { _source: raw_item._source } : {}),
      ...(typeof raw_item._confidence === "number" ? { _confidence: raw_item._confidence } : {}),
      ...(typeof raw_item._question_id === "string" ? { _question_id: normalize_id(raw_item._question_id) } : {}),
    });
  }
  return result;
}

function domain_selected_app_type(domain: string): XVibeInitialPlanningSelectedAppType {
  if (domain === "personal-list") return "custom";
  if (domain === "nutrition") return "personal_utility";
  if (domain === "personal-utility") return "personal_utility";
  if (domain === "game") return "game";
  if (domain === "api") return "api";
  if (domain === "agent") return "agent";
  if (
    domain === "crm" ||
    domain === "inventory" ||
    domain === "dashboard" ||
    domain === "hospital-music" ||
    domain === "record-management" ||
    domain === "business-app"
  ) {
    return "business_app";
  }
  return "custom";
}

function domain_archetype(domain: string): XVibeInitialPlanningArchetype {
  if (domain === "personal-list") return "personal_list";
  if (domain === "personal-utility") return "personal_utility";
  if (domain === "business-app") return "business_app";
  if (domain === "record-management") return "record_management";
  if (domain === "crm") return "crm";
  if (domain === "inventory") return "inventory";
  if (domain === "dashboard") return "dashboard";
  if (domain === "hospital-music") return "playlist";
  if (domain === "nutrition") return "nutrition";
  if (domain === "game") return "game";
  if (domain === "api") return "api";
  if (domain === "agent") return "agent";
  if (domain === "generic-business" || domain === "ambiguous-custom") return "ambiguous_custom";
  return "unknown";
}

function domain_scope(domain: string): XVibeInitialPlanningScope {
  if (domain === "personal-list" || domain === "nutrition") return "personal";
  if (domain === "personal-utility") return "personal";
  if (domain === "api") return "backend";
  if (
    domain === "crm" ||
    domain === "inventory" ||
    domain === "dashboard" ||
    domain === "hospital-music" ||
    domain === "record-management" ||
    domain === "business-app"
  ) {
    return "business";
  }
  return "unknown";
}

function planning_status_from_legacy(value: unknown): XVibeInitialPlanningStatus {
  if (value === "ready-for-confirmation" || value === "ready_for_confirmation") {
    return "complete";
  }
  if (value === "collecting-information" || value === "collecting_information") {
    return "awaiting_answer";
  }
  return STATUSES.has(value as XVibeInitialPlanningStatus)
    ? value as XVibeInitialPlanningStatus
    : "draft";
}

function current_question_from_raw(
  raw_current_question: unknown,
  questions: XVibeInitialPlanningQuestion[],
): XVibeInitialPlanningQuestion | null {
  if (raw_current_question === null) return null;
  const raw_id = _xu.is_plain_object(raw_current_question)
    ? raw_current_question._id
    : raw_current_question;
  const id = normalize_id(raw_id);
  if (!id) return null;
  return questions.find((question) => question._id === id) ?? null;
}

function unresolved_required_question_ids(
  questions: XVibeInitialPlanningQuestion[],
  answers: Record<string, XVibeInitialPlanningAnswer>,
): string[] {
  const unresolved: string[] = [];
  for (const question of questions) {
    if (!question._required) continue;
    const answer = answers[question._id];
    if (
      answer &&
      ANSWER_COMPLETE_STATES.has(answer._state) &&
      has_answer_value(answer._value)
    ) {
      continue;
    }
    if (!unresolved.includes(question._id)) unresolved.push(question._id);
  }
  return unresolved;
}

export function create_xvibe_initial_planning_from_project_plan(input: {
  _project_plan: Record<string, unknown>;
  _initial_vision?: string;
  _selected_app_type?: XVibeInitialPlanningSelectedAppType;
}): XVibeInitialPlanningOutput {
  const draft = input._project_plan;
  const domain = typeof draft._domain === "string" ? draft._domain : "";
  const proposed = _xu.is_plain_object(draft._proposed) ? draft._proposed : {};
  const questions = Array.isArray(draft._questions)
    ? draft._questions
      .map((question) => normalize_question(question))
      .filter((question): question is XVibeInitialPlanningQuestion => question !== undefined)
    : [];
  const answers = normalize_answers(draft._answers, questions);
  for (const question of questions) {
    if (answers[question._id]) continue;
    const value = semantic_answer_value(question._answer);
    if (has_answer_value(value)) {
      answers[question._id] = {
        _question_id: question._id,
        _value: value,
        _state: question._answer_state ?? "explicit",
        _source: "question",
      };
    }
  }

  const current_question = current_question_from_raw(draft._current_question, questions);
  const planning_status = planning_status_from_legacy(draft._planning_status ?? draft._status);
  const proposed_entities = normalize_named_items(
    draft._proposed_entities ?? proposed._entities,
    (item, id, title): XVibeInitialPlanningEntity => ({
      _id: id,
      _title: title,
      _fields: to_string_array(item._fields),
      ...(typeof item._purpose === "string" ? { _purpose: item._purpose } : {}),
    }),
  );
  const proposed_views = normalize_named_items(
    draft._proposed_views ?? proposed._views,
    (item, id, title): XVibeInitialPlanningView => ({
      _id: id,
      _title: title,
      ...(typeof item._purpose === "string" ? { _purpose: item._purpose } : {}),
    }),
  );
  const proposed_flows = normalize_named_items(
    draft._proposed_flows ?? proposed._flows,
    (item, id, title): XVibeInitialPlanningFlow => ({
      _id: id,
      _title: title,
      ...(typeof item._purpose === "string" ? { _purpose: item._purpose } : {}),
    }),
  );
  const proposed_modules = normalize_named_items(
    draft._proposed_modules ?? proposed._server_modules,
    (item, id, title): XVibeInitialPlanningModule => ({
      _id: id,
      _title: title,
      ...(typeof item._required === "boolean" ? { _required: item._required } : {}),
      ...(typeof item._reason === "string" ? { _reason: item._reason } : {}),
    }),
  );
  const milestones = normalize_named_items(
    draft._milestones,
    (item, id, title): XVibeInitialPlanningMilestone => ({
      _id: id,
      _title: title,
      _items: to_string_array(item._items),
    }),
  );
  const selected_app_type = input._selected_app_type ??
    (SELECTED_APP_TYPES.has(draft._selected_app_type as XVibeInitialPlanningSelectedAppType)
      ? draft._selected_app_type as XVibeInitialPlanningSelectedAppType
      : domain_selected_app_type(domain));
  const inferred_archetype =
    ARCHETYPES.has(draft._inferred_archetype as XVibeInitialPlanningArchetype)
      ? draft._inferred_archetype as XVibeInitialPlanningArchetype
      : domain_archetype(domain);
  const scope = SCOPES.has(draft._scope as XVibeInitialPlanningScope)
    ? draft._scope as XVibeInitialPlanningScope
    : domain_scope(domain);
  const facts = normalize_facts(draft._facts);
  const assumptions = normalize_facts(draft._assumptions);
  const unanswered = unresolved_required_question_ids(questions, answers);
  const warnings = to_string_array(draft._warnings);
  const semantic_traits =
    normalize_xvibe_initial_semantic_traits(draft._semantic_traits);
  const planner_version = read_xvibe_explicit_planner_version(
    draft._planner_version,
  );

  return {
    ...clone_json(draft),
    _type: "project-plan",
    _contract_version: XVIBE_INITIAL_PLANNING_CONTRACT_VERSION,
    ...(planner_version ? { _planner_version: planner_version } : {}),
    _selected_app_type: selected_app_type,
    _inferred_archetype: inferred_archetype,
    _scope: scope,
    _goal: typeof draft._goal === "string" ? draft._goal : "",
    _summary: typeof draft._summary === "string" ? draft._summary : "",
    _initial_vision: typeof draft._initial_vision === "string"
      ? draft._initial_vision
      : input._initial_vision ?? "",
    _planning_status: planning_status,
    _facts: facts,
    _assumptions: assumptions,
    _answers: answers,
    _questions: questions,
    _current_question: current_question,
    _proposed_entities: proposed_entities,
    _proposed_views: proposed_views,
    _proposed_flows: proposed_flows,
    _proposed_modules: proposed_modules,
    _capabilities: normalize_named_items(
      draft._capabilities,
      (item, id, title): XVibeInitialPlanningCapability => ({
        _id: id,
        _title: title,
        ...(typeof item._category === "string" ? { _category: item._category } : {}),
        ...(STATES.has(item._state as XVibeInitialPlanningState)
          ? { _state: item._state as XVibeInitialPlanningState }
          : {}),
        ...(typeof item._reason === "string" ? { _reason: item._reason } : {}),
      }),
    ),
    _milestones: milestones,
    _warnings: warnings,
    ...(semantic_traits ? { _semantic_traits: semantic_traits } : {}),
    _unanswered_required_question_ids: unanswered,
    _stage: "planning",
    _domain: domain,
    _status: planning_status === "complete"
      ? "ready-for-confirmation"
      : planning_status === "awaiting_answer"
        ? "collecting-information"
        : typeof draft._status === "string"
          ? draft._status
          : "draft",
    _proposed: {
      _entities: proposed_entities,
      _views: proposed_views,
      _flows: proposed_flows,
      _server_modules: proposed_modules,
    },
  };
}

function value_matches_options(
  value: XVibeInitialPlanningValue,
  options: XVibeInitialPlanningQuestionOption[] | undefined,
): boolean {
  if (!options || options.length === 0) return false;
  const allowed = new Set<string>();
  for (const option of options) {
    allowed.add(option._id.toLocaleLowerCase());
    allowed.add(option._label.toLocaleLowerCase());
  }
  const values = Array.isArray(value) ? value : [value];
  return values.every((item) =>
    typeof item === "string" &&
    allowed.has(item.trim().toLocaleLowerCase())
  );
}

function push_duplicate_id_errors(
  errors: string[],
  collection_name: string,
  items: readonly { _id: string }[],
): void {
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item._id)) {
      errors.push(`duplicate_id:${collection_name}:${item._id}`);
    }
    seen.add(item._id);
  }
}

function validate_question_text(
  errors: string[],
  question: XVibeInitialPlanningQuestion,
): void {
  if (FORBIDDEN_QUESTION_PATTERN.test(question._question)) {
    errors.push(`question_contains_client_or_ui_contract:${question._id}`);
  }
  for (const option of question._options ?? []) {
    if (
      FORBIDDEN_QUESTION_PATTERN.test(option._id) ||
      FORBIDDEN_QUESTION_PATTERN.test(option._label)
    ) {
      errors.push(`question_option_contains_client_or_ui_contract:${question._id}:${option._id}`);
    }
  }
}

function validate_required_string(
  errors: string[],
  value: unknown,
  field: string,
): void {
  if (!non_empty_string(value)) errors.push(`${field}_missing`);
}

export function validate_xvibe_initial_planning_output(
  raw_output: unknown,
): XVibeInitialPlanningValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!_xu.is_plain_object(raw_output)) {
    return {
      _ok: false,
      _errors: ["planning_output_missing"],
      _warnings: [],
    };
  }

  const required_fields = [
    "_type",
    "_contract_version",
    "_selected_app_type",
    "_inferred_archetype",
    "_scope",
    "_goal",
    "_summary",
    "_initial_vision",
    "_planning_status",
    "_facts",
    "_assumptions",
    "_answers",
    "_questions",
    "_current_question",
    "_proposed_entities",
    "_proposed_views",
    "_proposed_flows",
    "_proposed_modules",
    "_capabilities",
    "_milestones",
    "_warnings",
  ] as const;
  for (const field of required_fields) {
    if (!Object.prototype.hasOwnProperty.call(raw_output, field)) {
      errors.push(`${field.slice(1)}_missing`);
    }
  }
  if (raw_output._contract_version !== XVIBE_INITIAL_PLANNING_CONTRACT_VERSION) {
    errors.push("contract_version_invalid");
  }
  errors.push(...validate_xvibe_initial_semantic_traits(raw_output._semantic_traits));

  const output = create_xvibe_initial_planning_from_project_plan({
    _project_plan: raw_output,
  });

  if (!SELECTED_APP_TYPES.has(output._selected_app_type)) {
    errors.push("selected_app_type_invalid");
  }
  if (!ARCHETYPES.has(output._inferred_archetype)) {
    errors.push("inferred_archetype_invalid");
  }
  if (!SCOPES.has(output._scope)) {
    errors.push("scope_invalid");
  }
  if (!STATUSES.has(output._planning_status)) {
    errors.push("planning_status_invalid");
  }
  validate_required_string(errors, output._goal, "goal");
  validate_required_string(errors, output._summary, "summary");
  if (!Array.isArray(output._questions)) errors.push("questions_missing");
  if (!Array.isArray(output._facts)) errors.push("facts_missing");
  if (!Array.isArray(output._assumptions)) errors.push("assumptions_missing");
  if (!_xu.is_plain_object(output._answers)) errors.push("answers_missing");
  if (!Array.isArray(output._proposed_entities)) errors.push("proposed_entities_missing");
  if (!Array.isArray(output._proposed_views)) errors.push("proposed_views_missing");
  if (!Array.isArray(output._proposed_flows)) errors.push("proposed_flows_missing");
  if (!Array.isArray(output._proposed_modules)) errors.push("proposed_modules_missing");
  if (!Array.isArray(output._capabilities)) errors.push("capabilities_missing");
  if (!Array.isArray(output._milestones)) errors.push("milestones_missing");
  if (!Array.isArray(output._warnings)) errors.push("warnings_missing");
  if (
    output._semantic_traits !== undefined &&
    !_xu.is_plain_object(output._semantic_traits)
  ) {
    errors.push("semantic_traits_invalid");
  }

  push_duplicate_id_errors(errors, "questions", output._questions);
  push_duplicate_id_errors(errors, "facts", output._facts);
  push_duplicate_id_errors(errors, "assumptions", output._assumptions);
  push_duplicate_id_errors(errors, "entities", output._proposed_entities);
  push_duplicate_id_errors(errors, "views", output._proposed_views);
  push_duplicate_id_errors(errors, "flows", output._proposed_flows);
  push_duplicate_id_errors(errors, "modules", output._proposed_modules);
  push_duplicate_id_errors(errors, "capabilities", output._capabilities);
  push_duplicate_id_errors(errors, "milestones", output._milestones);

  const questions_by_id = new Map(output._questions.map((question) => [question._id, question]));
  const answerable_fact_ids = new Set<string>();
  for (const fact of output._facts) {
    answerable_fact_ids.add(fact._id);
    if (fact._question_id) answerable_fact_ids.add(fact._question_id);
  }
  for (const question of output._questions) {
    if (!QUESTION_TYPES.has(question._type)) {
      errors.push(`question_type_invalid:${question._id}`);
    }
    validate_question_text(errors, question);
    if (
      (question._type === "single_choice" || question._type === "multiple_choice") &&
      (!question._options || question._options.length === 0)
    ) {
      errors.push(`question_options_missing:${question._id}`);
    }
    push_duplicate_id_errors(errors, `question_options:${question._id}`, question._options ?? []);
  }

  for (const [question_id, answer] of Object.entries(output._answers)) {
    const question = questions_by_id.get(question_id);
    if (!question) {
      if (!answerable_fact_ids.has(question_id)) {
        errors.push(`answer_question_missing:${question_id}`);
      }
      if (answer._question_id !== question_id) {
        errors.push(`answer_question_id_mismatch:${question_id}`);
      }
      if (!STATES.has(answer._state)) {
        errors.push(`answer_state_invalid:${question_id}`);
      }
      continue;
    }
    if (answer._question_id !== question_id) {
      errors.push(`answer_question_id_mismatch:${question_id}`);
    }
    if (!STATES.has(answer._state)) {
      errors.push(`answer_state_invalid:${question_id}`);
    }
    if (
      (question._type === "single_choice" || question._type === "confirmation") &&
      Array.isArray(answer._value)
    ) {
      errors.push(`answer_shape_invalid:${question_id}`);
    }
    if (question._type === "multiple_choice" && !Array.isArray(answer._value)) {
      errors.push(`answer_shape_invalid:${question_id}`);
    }
    if (
      (question._type === "single_choice" || question._type === "multiple_choice") &&
      ANSWER_COMPLETE_STATES.has(answer._state) &&
      !value_matches_options(answer._value, question._options)
    ) {
      errors.push(`answer_option_invalid:${question_id}`);
    }
    if (question._type === "boolean" && typeof answer._value !== "boolean") {
      errors.push(`answer_boolean_invalid:${question_id}`);
    }
    if (question._type === "number" && typeof answer._value !== "number") {
      errors.push(`answer_number_invalid:${question_id}`);
    }
  }

  if (output._current_question !== null) {
    const current_question = questions_by_id.get(output._current_question._id);
    if (!current_question) {
      errors.push("current_question_missing_from_questions");
    } else if (current_question._id !== output._current_question._id) {
      errors.push("current_question_id_mismatch");
    }
  }

  const unresolved = unresolved_required_question_ids(output._questions, output._answers);
  if (output._planning_status === "awaiting_answer" && output._current_question === null) {
    errors.push("awaiting_answer_current_question_missing");
  }
  if (output._planning_status === "complete") {
    if (output._current_question !== null) {
      errors.push("complete_current_question_not_cleared");
    }
    if (unresolved.length > 0) {
      errors.push("complete_required_questions_unresolved");
    }
  }
  if (
    output._selected_app_type === "custom" &&
    output._inferred_archetype === "business_app"
  ) {
    warnings.push("custom_selected_with_business_archetype_requires_explicit_confirmation");
  }

  return errors.length === 0
    ? {
      _ok: true,
      _output: output,
      _warnings: warnings,
    }
    : {
      _ok: false,
      _errors: [...new Set(errors)],
      _warnings: warnings,
    };
}

export function parse_xvibe_initial_planning_output(
  raw: string,
): XVibeInitialPlanningParsedOutput {
  const extracted = extract_balanced_json(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(extracted);
  } catch (error) {
    throw new VibeOutputParserError({
      _code: "E_XVIBE_INITIAL_PLANNING_JSON_PARSE",
      _phase: "parser",
      _message: error instanceof Error ? error.message : String(error),
      _snippet: extracted.slice(0, 160),
    });
  }

  const validation = validate_xvibe_initial_planning_output(parsed);
  if (!validation._ok) {
    throw new VibeOutputParserError({
      _code: "E_XVIBE_INITIAL_PLANNING_VALIDATION",
      _phase: "validation",
      _message: validation._errors.join(", "),
      _snippet: extracted.slice(0, 160),
    });
  }

  return {
    _output: validation._output,
    _diagnostics: [
      {
        _code: "XVIBE_INITIAL_PLANNING_VALIDATED",
        _phase: "validation",
        _message: "Initial planning output validated",
        _snippet: extracted.slice(0, 160),
      },
    ],
  };
}
