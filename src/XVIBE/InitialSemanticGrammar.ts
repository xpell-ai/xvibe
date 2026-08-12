import { _xu } from "@xpell/core";
import type {
  XVibeInitialPlanningArchetype,
  XVibeInitialPlanningFact,
  XVibeInitialPlanningScope,
  XVibeInitialPlanningSelectedAppType,
  XVibeInitialPlanningState,
} from "./InitialPlanningContract.js";

export const XVIBE_INITIAL_SEMANTIC_TRAITS_VERSION = 1;

export type XVibeInitialSemanticPattern =
  | "list_or_tracker"
  | "crud_or_record_management"
  | "workflow"
  | "scheduling"
  | "catalog_or_content"
  | "dashboard_or_monitoring"
  | "messaging_or_collaboration"
  | "game"
  | "api_or_service"
  | "agent_or_assistant"
  | "commerce"
  | "unknown";

export type XVibeInitialSemanticTraitState = Extract<
  XVibeInitialPlanningState,
  "explicit" | "inferred" | "default" | "unknown"
>;

export type XVibeInitialSemanticTrait<TValue extends string = string> = {
  _value: TValue;
  _state: XVibeInitialSemanticTraitState;
  _source: string;
  _confidence: number;
  _evidence?: string[];
  _rationale?: string;
};

export type XVibeInitialSemanticObjectTrait = XVibeInitialSemanticTrait & {
  _id: string;
  _label: string;
};

export type XVibeInitialSemanticLifecycleTrait = XVibeInitialSemanticTrait & {
  _object_id: string;
  _states: string[];
  _transitions?: string[];
};

export type XVibeInitialSemanticTraits = {
  _version: typeof XVIBE_INITIAL_SEMANTIC_TRAITS_VERSION;
  _patterns: XVibeInitialSemanticTrait<XVibeInitialSemanticPattern>[];
  _domain: XVibeInitialSemanticTrait;
  _core_objects: XVibeInitialSemanticObjectTrait[];
  _object_lifecycle: XVibeInitialSemanticLifecycleTrait[];
  _user_actions: XVibeInitialSemanticTrait[];
  _usage_pattern: XVibeInitialSemanticTrait;
  _audience_scope: XVibeInitialSemanticTrait;
  _collaboration_model: XVibeInitialSemanticTrait;
  _interface_type: XVibeInitialSemanticTrait;
  _persistence_needs: XVibeInitialSemanticTrait[];
  _automation_ai_requirements: XVibeInitialSemanticTrait[];
  _compatibility: {
    _inferred_archetype: XVibeInitialPlanningArchetype;
    _relationship: "alias" | "compatible" | "unresolved";
    _confidence: number;
    _rationale: string;
  };
};

type TraitDraft<TValue extends string = string> = {
  _value: TValue;
  _state?: XVibeInitialSemanticTraitState;
  _source?: string;
  _confidence?: number;
  _evidence?: string[];
  _rationale?: string;
};

type ObjectRule = {
  _id: string;
  _label: string;
  _pattern: RegExp;
  _domain: string;
  _lifecycle: string[];
  _actions: string[];
  _confidence: number;
};

type PatternRule = {
  _value: XVibeInitialSemanticPattern;
  _pattern: RegExp;
  _confidence: number;
  _evidence: string;
};

const PATTERN_VALUES = new Set<XVibeInitialSemanticPattern>([
  "list_or_tracker",
  "crud_or_record_management",
  "workflow",
  "scheduling",
  "catalog_or_content",
  "dashboard_or_monitoring",
  "messaging_or_collaboration",
  "game",
  "api_or_service",
  "agent_or_assistant",
  "commerce",
  "unknown",
]);

const TRAIT_STATES = new Set<XVibeInitialSemanticTraitState>([
  "explicit",
  "inferred",
  "default",
  "unknown",
]);

const PATTERN_RULES: readonly PatternRule[] = [
  {
    _value: "list_or_tracker",
    _pattern: /\b(?:list|checklist|tracker|tracking|track|todo|to-do|to\s+do)\b/u,
    _confidence: 0.88,
    _evidence: "list_or_tracker_signal",
  },
  {
    _value: "crud_or_record_management",
    _pattern: /\b(?:crm|crud|records?|manage|management|customers?|expenses?|issues?|bugs?|tickets?|orders?)\b/u,
    _confidence: 0.78,
    _evidence: "record_management_signal",
  },
  {
    _value: "workflow",
    _pattern: /\b(?:workflow|approval|status|pipeline|open|in[-\s]*progress|resolved|assigned?|process)\b/u,
    _confidence: 0.82,
    _evidence: "workflow_signal",
  },
  {
    _value: "scheduling",
    _pattern: /\b(?:schedule|scheduler|appointment|appointments?|calendar|booking|bookings?|availability)\b/u,
    _confidence: 0.9,
    _evidence: "scheduling_signal",
  },
  {
    _value: "catalog_or_content",
    _pattern: /\b(?:catalog|library|recipes?|reading\s+list|books?|articles?|content|browse|search|favorite|favourite)\b/u,
    _confidence: 0.84,
    _evidence: "catalog_content_signal",
  },
  {
    _value: "dashboard_or_monitoring",
    _pattern: /\b(?:dashboard|monitor|monitoring|metrics|analytics|kpi|reports?|health)\b/u,
    _confidence: 0.88,
    _evidence: "dashboard_monitoring_signal",
  },
  {
    _value: "messaging_or_collaboration",
    _pattern: /\b(?:message|messaging|chat|collaborat|shared|comments?|mentions?)\b/u,
    _confidence: 0.78,
    _evidence: "collaboration_signal",
  },
  {
    _value: "game",
    _pattern: /\b(?:game|playable|gameplay|players?|score|levels?|trivia|quiz)\b/u,
    _confidence: 0.9,
    _evidence: "game_signal",
  },
  {
    _value: "api_or_service",
    _pattern: /\b(?:api|rest|graphql|endpoint|webhook|backend|service|worker)\b/u,
    _confidence: 0.9,
    _evidence: "api_service_signal",
  },
  {
    _value: "agent_or_assistant",
    _pattern: /\b(?:ai\s+assistant|assistant|agent|chatbot|copilot)\b/u,
    _confidence: 0.9,
    _evidence: "agent_assistant_signal",
  },
  {
    _value: "commerce",
    _pattern: /\b(?:shopping|grocery|groceries|cart|checkout|orders?|products?|commerce|shop|store)\b/u,
    _confidence: 0.72,
    _evidence: "commerce_signal",
  },
];

const OBJECT_RULES: readonly ObjectRule[] = [
  object_rule("calorie_entry", "Calorie entry", /\b(?:calorie|calories|macros?|protein)\b/u, "nutrition", ["logged", "reviewed"], ["log", "review"], 0.91),
  object_rule("meal", "Meal", /\b(?:meals?|food|diet)\b/u, "nutrition", ["planned", "logged"], ["log", "review"], 0.88),
  object_rule("shopping_item", "Shopping item", /\b(?:shopping|grocery|groceries|buy|bought)\b/u, "shopping", ["needed", "purchased"], ["add", "mark_purchased"], 0.92),
  object_rule("task", "Task", /\b(?:todo|to-do|to\s+do|tasks?)\b/u, "task", ["active", "completed"], ["add", "complete"], 0.9),
  object_rule("packing_item", "Packing item", /\b(?:packing|pack\s+for|travel|trip)\b/u, "travel", ["needed", "packed"], ["add", "mark_packed"], 0.9),
  object_rule("reading_item", "Reading item", /\b(?:reading\s+list|books?|articles?|read)\b/u, "reading", ["unread", "finished"], ["add", "mark_finished"], 0.84),
  object_rule("habit", "Habit", /\b(?:habit|habits|routine|routines)\b/u, "habit", ["recurring", "logged"], ["log", "track"], 0.88),
  object_rule("check_in", "Check-in", /\b(?:check[-\s]*in|log|daily)\b/u, "habit", ["due", "logged"], ["log"], 0.72),
  object_rule("expense", "Expense", /\b(?:expense|expenses|spending|budget|receipt|receipts)\b/u, "expense", ["recorded", "categorized"], ["record", "categorize"], 0.9),
  object_rule("issue", "Issue", /\b(?:bug|bugs|issue|issues|ticket|tickets)\b/u, "issue", ["open", "in_progress", "resolved"], ["create", "assign", "resolve"], 0.9),
  object_rule("appointment", "Appointment", /\b(?:appointment|appointments|booking|bookings)\b/u, "appointment", ["scheduled", "cancelled"], ["schedule", "cancel"], 0.92),
  object_rule("recipe", "Recipe", /\b(?:recipe|recipes|cookbook|meal\s+ideas?)\b/u, "recipe", ["available", "favorited"], ["browse", "search", "favorite"], 0.9),
  object_rule("customer", "Customer", /\b(?:crm|customers?|clients?)\b/u, "crm", ["active", "archived"], ["create", "update", "review"], 0.82),
  object_rule("player", "Player", /\b(?:game|players?|multiplayer)\b/u, "game", ["active", "scored"], ["play", "score"], 0.78),
  object_rule("endpoint", "Endpoint", /\b(?:api|endpoint|endpoints|webhook|webhooks)\b/u, "api", ["available", "handled"], ["receive", "respond"], 0.82),
  object_rule("conversation", "Conversation", /\b(?:assistant|agent|chatbot|conversation|conversations)\b/u, "assistant", ["open", "answered"], ["ask", "answer"], 0.82),
];

function object_rule(
  _id: string,
  _label: string,
  _pattern: RegExp,
  _domain: string,
  _lifecycle: string[],
  _actions: string[],
  _confidence: number,
): ObjectRule {
  return { _id, _label, _pattern, _domain, _lifecycle, _actions, _confidence };
}

function normalize_text(value: unknown): string {
  return _xu.normalize_prompt(value).toLocaleLowerCase();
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

function clamp_confidence(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.min(1, value))
    : 0.5;
}

function trait<TValue extends string>(
  draft: TraitDraft<TValue>,
): XVibeInitialSemanticTrait<TValue> {
  const state =
    draft._state && TRAIT_STATES.has(draft._state)
      ? draft._state
      : "inferred";
  const evidence =
    Array.isArray(draft._evidence)
      ? [...new Set(draft._evidence.map(String).filter(Boolean))]
      : undefined;
  return {
    _value: draft._value,
    _state: state,
    _source: draft._source ?? "deterministic_semantic_grammar",
    _confidence: clamp_confidence(draft._confidence),
    ...(evidence && evidence.length > 0 ? { _evidence: evidence } : {}),
    ...(draft._rationale ? { _rationale: draft._rationale } : {}),
  };
}

function unknown_trait(value = "unknown"): XVibeInitialSemanticTrait {
  return trait({
    _value: value,
    _state: "unknown",
    _confidence: 0.25,
    _evidence: ["no_deterministic_signal"],
  });
}

function pattern_traits(text: string): XVibeInitialSemanticTrait<XVibeInitialSemanticPattern>[] {
  const values = new Map<XVibeInitialSemanticPattern, XVibeInitialSemanticTrait<XVibeInitialSemanticPattern>>();
  for (const rule of PATTERN_RULES) {
    if (!rule._pattern.test(text)) continue;
    values.set(rule._value, trait({
      _value: rule._value,
      _state: "inferred",
      _confidence: rule._confidence,
      _evidence: [rule._evidence],
    }));
  }
  if (values.size === 0) {
    values.set("unknown", trait({
      _value: "unknown",
      _state: "unknown",
      _confidence: 0.2,
      _evidence: ["no_pattern_signal"],
    }));
  }
  return [...values.values()];
}

function object_traits(text: string): XVibeInitialSemanticObjectTrait[] {
  return OBJECT_RULES
    .filter((rule) => rule._pattern.test(text))
    .map((rule) => ({
      ...trait({
        _value: rule._id,
        _state: "inferred",
        _confidence: rule._confidence,
        _evidence: [`${rule._id}_signal`],
        _rationale: `Detected ${rule._label.toLocaleLowerCase()} from structural language.`,
      }),
      _id: rule._id,
      _label: rule._label,
    }));
}

function lifecycle_traits(objects: XVibeInitialSemanticObjectTrait[]): XVibeInitialSemanticLifecycleTrait[] {
  const result: XVibeInitialSemanticLifecycleTrait[] = [];
  for (const object of objects) {
    const rule = OBJECT_RULES.find((candidate) => candidate._id === object._id);
    if (!rule) continue;
    result.push({
      ...trait({
        _value: `${object._id}_lifecycle`,
        _state: "inferred",
        _confidence: Math.max(0.5, object._confidence - 0.04),
        _evidence: object._evidence,
      }),
      _object_id: object._id,
      _states: rule._lifecycle,
    });
  }
  return result;
}

function action_traits(objects: XVibeInitialSemanticObjectTrait[], text: string): XVibeInitialSemanticTrait[] {
  const values = new Map<string, XVibeInitialSemanticTrait>();
  for (const object of objects) {
    const rule = OBJECT_RULES.find((candidate) => candidate._id === object._id);
    for (const action of rule?._actions ?? []) {
      values.set(action, trait({
        _value: action,
        _state: "inferred",
        _confidence: 0.76,
        _evidence: [`${object._id}_action_signal`],
      }));
    }
  }
  const direct_actions: Array<[string, RegExp]> = [
    ["add", /\badd\b/u],
    ["mark", /\bmark\b/u],
    ["complete", /\bcomplete|check\s+off\b/u],
    ["browse", /\bbrowse\b/u],
    ["search", /\bsearch\b/u],
    ["favorite", /\bfavo[u]?rite\b/u],
    ["schedule", /\bschedule|book\b/u],
    ["cancel", /\bcancel\b/u],
  ];
  for (const [value, pattern] of direct_actions) {
    if (!pattern.test(text)) continue;
    values.set(value, trait({
      _value: value,
      _state: "explicit",
      _confidence: 0.88,
      _evidence: [`${value}_verb`],
    }));
  }
  return [...values.values()];
}

function first_concrete_pattern(
  patterns: XVibeInitialSemanticTrait<XVibeInitialSemanticPattern>[],
): XVibeInitialSemanticPattern | undefined {
  return patterns.find((item) => item._value !== "unknown")?._value;
}

function domain_trait(objects: XVibeInitialSemanticObjectTrait[], patterns: XVibeInitialSemanticTrait<XVibeInitialSemanticPattern>[]): XVibeInitialSemanticTrait {
  const object = objects[0];
  const rule = object ? OBJECT_RULES.find((candidate) => candidate._id === object._id) : undefined;
  if (rule) {
    return trait({
      _value: rule._domain,
      _state: "inferred",
      _confidence: object._confidence,
      _evidence: object._evidence,
    });
  }
  const pattern = first_concrete_pattern(patterns);
  if (pattern) {
    return trait({
      _value: pattern,
      _state: "inferred",
      _confidence: 0.52,
      _evidence: [`${pattern}_domain_fallback`],
    });
  }
  return unknown_trait();
}

function usage_trait(text: string, scope?: XVibeInitialPlanningScope): XVibeInitialSemanticTrait {
  if (/\b(?:for\s+myself|for\s+me|just\s+for\s+me|private|privately|my\s+own)\b/u.test(text)) {
    return trait({ _value: "single_user", _state: "explicit", _confidence: 0.94, _evidence: ["single_user_language"] });
  }
  if (/\b(?:family|household|roommates)\b/u.test(text)) {
    return trait({ _value: "household", _state: "explicit", _confidence: 0.9, _evidence: ["household_language"] });
  }
  if (/\b(?:team|staff|employees?|collaborative|shared)\b/u.test(text)) {
    return trait({ _value: "team", _state: "explicit", _confidence: 0.88, _evidence: ["team_language"] });
  }
  if (scope && scope !== "unknown") {
    return trait({ _value: scope, _state: "inferred", _confidence: 0.62, _evidence: ["scope_fallback"] });
  }
  return unknown_trait();
}

function collaboration_trait(text: string): XVibeInitialSemanticTrait {
  if (/\b(?:shared|collaborative|team|comments?|mentions?)\b/u.test(text)) {
    return trait({ _value: "collaborative", _state: "explicit", _confidence: 0.86, _evidence: ["collaboration_language"] });
  }
  if (/\b(?:for\s+myself|for\s+me|private|privately|my\s+own)\b/u.test(text)) {
    return trait({ _value: "single_user", _state: "explicit", _confidence: 0.88, _evidence: ["single_user_language"] });
  }
  return unknown_trait("not_specified");
}

function interface_trait(
  patterns: XVibeInitialSemanticTrait<XVibeInitialSemanticPattern>[],
  selected_app_type?: XVibeInitialPlanningSelectedAppType,
): XVibeInitialSemanticTrait {
  const pattern_values = new Set(patterns.map((item) => item._value));
  if (pattern_values.has("api_or_service") || selected_app_type === "api") {
    return trait({ _value: "api", _state: "inferred", _confidence: 0.88, _evidence: ["api_pattern"] });
  }
  if (pattern_values.has("game") || selected_app_type === "game") {
    return trait({ _value: "game", _state: "inferred", _confidence: 0.86, _evidence: ["game_pattern"] });
  }
  if (pattern_values.has("agent_or_assistant") || selected_app_type === "agent") {
    return trait({ _value: "conversational", _state: "inferred", _confidence: 0.84, _evidence: ["agent_pattern"] });
  }
  if (pattern_values.has("dashboard_or_monitoring")) {
    return trait({ _value: "dashboard", _state: "inferred", _confidence: 0.82, _evidence: ["dashboard_pattern"] });
  }
  if (pattern_values.has("unknown")) return unknown_trait();
  return trait({ _value: "app_ui", _state: "inferred", _confidence: 0.66, _evidence: ["interactive_app_pattern"] });
}

function persistence_traits(text: string, patterns: XVibeInitialSemanticTrait<XVibeInitialSemanticPattern>[]): XVibeInitialSemanticTrait[] {
  const values = new Map<string, XVibeInitialSemanticTrait>();
  const has_structured_records = patterns.some((item) =>
    item._value === "list_or_tracker" ||
    item._value === "crud_or_record_management" ||
    item._value === "workflow" ||
    item._value === "scheduling" ||
    item._value === "catalog_or_content"
  );
  if (has_structured_records) {
    values.set("structured_records", trait({
      _value: "structured_records",
      _state: "inferred",
      _confidence: 0.76,
      _evidence: ["structured_pattern"],
    }));
  }
  if (/\b(?:offline|local)\b/u.test(text)) {
    values.set("offline_or_local", trait({ _value: "offline_or_local", _state: "explicit", _confidence: 0.9, _evidence: ["offline_language"] }));
  }
  if (/\b(?:sync|synchroni[sz]e|real[-\s]*time|across\s+devices)\b/u.test(text)) {
    values.set("sync", trait({ _value: "sync", _state: "explicit", _confidence: 0.9, _evidence: ["sync_language"] }));
  }
  return [...values.values()];
}

function automation_traits(text: string, selected_app_type?: XVibeInitialPlanningSelectedAppType): XVibeInitialSemanticTrait[] {
  const values = new Map<string, XVibeInitialSemanticTrait>();
  if (selected_app_type === "agent" || /\b(?:ai|assistant|agent|chatbot|copilot)\b/u.test(text)) {
    values.set("ai_assistance", trait({ _value: "ai_assistance", _state: "inferred", _confidence: 0.88, _evidence: ["ai_language"] }));
  }
  if (/\b(?:automate|automation|auto)\b/u.test(text)) {
    values.set("automation", trait({ _value: "automation", _state: "explicit", _confidence: 0.9, _evidence: ["automation_language"] }));
  }
  return [...values.values()];
}

function compatibility(input: {
  _inferred_archetype?: XVibeInitialPlanningArchetype;
  _patterns: XVibeInitialSemanticTrait<XVibeInitialSemanticPattern>[];
}): XVibeInitialSemanticTraits["_compatibility"] {
  const archetype = input._inferred_archetype ?? "unknown";
  const patterns = new Set(input._patterns.map((item) => item._value));
  const alias =
    (archetype === "personal_list" && patterns.has("list_or_tracker")) ||
    (archetype === "record_management" && patterns.has("crud_or_record_management")) ||
    (archetype === "crm" && patterns.has("crud_or_record_management")) ||
    (archetype === "dashboard" && patterns.has("dashboard_or_monitoring")) ||
    (archetype === "game" && patterns.has("game")) ||
    (archetype === "api" && patterns.has("api_or_service")) ||
    (archetype === "agent" && patterns.has("agent_or_assistant"));
  if (alias) {
    return {
      _inferred_archetype: archetype,
      _relationship: "alias",
      _confidence: 0.86,
      _rationale: "Semantic traits are compatible with the legacy inferred archetype.",
    };
  }
  if (archetype === "ambiguous_custom" || archetype === "unknown") {
    return {
      _inferred_archetype: archetype,
      _relationship: "unresolved",
      _confidence: 0.35,
      _rationale: "Legacy archetype remains unresolved; traits are advisory only.",
    };
  }
  return {
    _inferred_archetype: archetype,
    _relationship: "compatible",
    _confidence: 0.62,
    _rationale: "Semantic traits are additive and do not replace the legacy archetype.",
  };
}

export function extract_xvibe_initial_semantic_traits(input: {
  _initial_vision: string;
  _selected_app_type?: XVibeInitialPlanningSelectedAppType;
  _inferred_archetype?: XVibeInitialPlanningArchetype;
  _scope?: XVibeInitialPlanningScope;
}): XVibeInitialSemanticTraits {
  const text = normalize_text(input._initial_vision);
  const patterns = pattern_traits(text);
  const objects = object_traits(text);
  const domain = domain_trait(objects, patterns);

  return {
    _version: XVIBE_INITIAL_SEMANTIC_TRAITS_VERSION,
    _patterns: patterns,
    _domain: domain,
    _core_objects: objects,
    _object_lifecycle: lifecycle_traits(objects),
    _user_actions: action_traits(objects, text),
    _usage_pattern: usage_trait(text, input._scope),
    _audience_scope: trait({
      _value: input._scope ?? "unknown",
      _state: input._scope && input._scope !== "unknown" ? "inferred" : "unknown",
      _confidence: input._scope && input._scope !== "unknown" ? 0.68 : 0.25,
      _evidence: input._scope && input._scope !== "unknown" ? ["inferred_scope"] : ["missing_scope"],
    }),
    _collaboration_model: collaboration_trait(text),
    _interface_type: interface_trait(patterns, input._selected_app_type),
    _persistence_needs: persistence_traits(text, patterns),
    _automation_ai_requirements: automation_traits(text, input._selected_app_type),
    _compatibility: compatibility({
      _inferred_archetype: input._inferred_archetype,
      _patterns: patterns,
    }),
  };
}

function read_trait(raw: unknown, fallback_value: string): XVibeInitialSemanticTrait {
  if (!_xu.is_plain_object(raw)) return unknown_trait(fallback_value);
  return trait({
    _value: typeof raw._value === "string" && raw._value.trim()
      ? normalize_id(raw._value)
      : fallback_value,
    _state: TRAIT_STATES.has(raw._state as XVibeInitialSemanticTraitState)
      ? raw._state as XVibeInitialSemanticTraitState
      : "unknown",
    _source: typeof raw._source === "string" && raw._source.trim()
      ? raw._source.trim()
      : "normalized_semantic_traits",
    _confidence: raw._confidence,
    _evidence: Array.isArray(raw._evidence) ? raw._evidence.map(String) : undefined,
    _rationale: typeof raw._rationale === "string" ? raw._rationale.trim() : undefined,
  });
}

function read_trait_array(raw: unknown): XVibeInitialSemanticTrait[] {
  if (!Array.isArray(raw)) return [];
  const result: XVibeInitialSemanticTrait[] = [];
  for (const item of raw) {
    const normalized = read_trait(item, "unknown");
    if (result.some((candidate) => candidate._value === normalized._value)) continue;
    result.push(normalized);
  }
  return result;
}

export function normalize_xvibe_initial_semantic_traits(
  raw: unknown,
): XVibeInitialSemanticTraits | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (!_xu.is_plain_object(raw)) {
    return extract_xvibe_initial_semantic_traits({ _initial_vision: "" });
  }

  const patterns =
    Array.isArray(raw._patterns)
      ? raw._patterns
        .map((item): XVibeInitialSemanticTrait<XVibeInitialSemanticPattern> => {
          const normalized = read_trait(item, "unknown");
          const value = PATTERN_VALUES.has(normalized._value as XVibeInitialSemanticPattern)
            ? normalized._value as XVibeInitialSemanticPattern
            : "unknown";
          return {
            ...normalized,
            _value: value,
            _state: value === "unknown" ? "unknown" : normalized._state,
          };
        })
        .filter((item, index, values) =>
          values.findIndex((candidate) => candidate._value === item._value) === index
        )
      : [];
  const normalized_patterns =
    patterns.length > 0
      ? patterns.filter((item) => item._value !== "unknown" || patterns.length === 1)
      : pattern_traits("");

  const core_objects =
    Array.isArray(raw._core_objects)
      ? raw._core_objects
        .filter((item): item is Record<string, unknown> => _xu.is_plain_object(item))
        .map((item): XVibeInitialSemanticObjectTrait => {
          const id = normalize_id(item._id) || normalize_id(item._value) || "unknown";
          return {
            ...read_trait(item, id),
            _id: id,
            _label: typeof item._label === "string" && item._label.trim()
              ? item._label.trim().replace(/\s+/gu, " ")
              : id,
          };
        })
        .filter((item, index, values) =>
          item._id !== "unknown" &&
          values.findIndex((candidate) => candidate._id === item._id) === index
        )
      : [];

  const object_lifecycle =
    Array.isArray(raw._object_lifecycle)
      ? raw._object_lifecycle
        .filter((item): item is Record<string, unknown> => _xu.is_plain_object(item))
        .map((item): XVibeInitialSemanticLifecycleTrait => ({
          ...read_trait(item, "unknown_lifecycle"),
          _object_id: normalize_id(item._object_id) || "unknown",
          _states: Array.isArray(item._states)
            ? [...new Set(item._states.map((state) => normalize_id(state)).filter(Boolean))]
            : [],
          ...(Array.isArray(item._transitions)
            ? { _transitions: [...new Set(item._transitions.map((state) => normalize_id(state)).filter(Boolean))] }
            : {}),
        }))
        .filter((item) => item._object_id !== "unknown" && item._states.length > 0)
      : [];

  return {
    _version: XVIBE_INITIAL_SEMANTIC_TRAITS_VERSION,
    _patterns: normalized_patterns,
    _domain: read_trait(raw._domain, "unknown"),
    _core_objects: core_objects,
    _object_lifecycle: object_lifecycle,
    _user_actions: read_trait_array(raw._user_actions),
    _usage_pattern: read_trait(raw._usage_pattern, "unknown"),
    _audience_scope: read_trait(raw._audience_scope, "unknown"),
    _collaboration_model: read_trait(raw._collaboration_model, "not_specified"),
    _interface_type: read_trait(raw._interface_type, "unknown"),
    _persistence_needs: read_trait_array(raw._persistence_needs),
    _automation_ai_requirements: read_trait_array(raw._automation_ai_requirements),
    _compatibility: _xu.is_plain_object(raw._compatibility)
      ? {
        _inferred_archetype:
          typeof raw._compatibility._inferred_archetype === "string"
            ? raw._compatibility._inferred_archetype as XVibeInitialPlanningArchetype
            : "unknown",
        _relationship:
          raw._compatibility._relationship === "alias" ||
          raw._compatibility._relationship === "compatible" ||
          raw._compatibility._relationship === "unresolved"
            ? raw._compatibility._relationship
            : "unresolved",
        _confidence: clamp_confidence(raw._compatibility._confidence),
        _rationale:
          typeof raw._compatibility._rationale === "string" &&
          raw._compatibility._rationale.trim()
            ? raw._compatibility._rationale.trim()
            : "Semantic traits are advisory.",
      }
      : compatibility({ _inferred_archetype: "unknown", _patterns: normalized_patterns }),
  };
}

function validate_trait(
  errors: string[],
  path: string,
  raw: unknown,
): void {
  if (!_xu.is_plain_object(raw)) {
    errors.push(`${path}_invalid`);
    return;
  }
  if (typeof raw._value !== "string" || raw._value.trim().length === 0) {
    errors.push(`${path}_value_missing`);
  }
  if (
    typeof raw._confidence !== "number" ||
    !Number.isFinite(raw._confidence) ||
    raw._confidence < 0 ||
    raw._confidence > 1
  ) {
    errors.push(`${path}_confidence_invalid`);
  }
  if (!TRAIT_STATES.has(raw._state as XVibeInitialSemanticTraitState)) {
    errors.push(`${path}_state_invalid`);
  }
}

function validate_trait_array(
  errors: string[],
  path: string,
  raw: unknown,
): void {
  if (!Array.isArray(raw)) {
    errors.push(`${path}_missing`);
    return;
  }
  const seen = new Set<string>();
  raw.forEach((item, index) => {
    validate_trait(errors, `${path}:${index}`, item);
    if (!_xu.is_plain_object(item) || typeof item._value !== "string") return;
    const value = normalize_id(item._value);
    if (seen.has(value)) errors.push(`duplicate_trait_value:${path}:${value}`);
    seen.add(value);
  });
}

export function validate_xvibe_initial_semantic_traits(raw: unknown): string[] {
  const errors: string[] = [];
  if (raw === undefined || raw === null) return errors;
  if (!_xu.is_plain_object(raw)) return ["semantic_traits_invalid"];
  if (raw._version !== XVIBE_INITIAL_SEMANTIC_TRAITS_VERSION) {
    errors.push("semantic_traits_version_invalid");
  }

  validate_trait_array(errors, "semantic_patterns", raw._patterns);
  if (Array.isArray(raw._patterns)) {
    const values = raw._patterns
      .filter((item): item is Record<string, unknown> => _xu.is_plain_object(item))
      .map((item) => item._value);
    for (const value of values) {
      if (!PATTERN_VALUES.has(value as XVibeInitialSemanticPattern)) {
        errors.push(`semantic_pattern_invalid:${String(value)}`);
      }
    }
    if (values.includes("unknown") && values.some((value) => value !== "unknown")) {
      errors.push("semantic_patterns_contradict_unknown");
    }
  }

  validate_trait(errors, "semantic_domain", raw._domain);
  validate_trait_array(errors, "semantic_user_actions", raw._user_actions);
  validate_trait(errors, "semantic_usage_pattern", raw._usage_pattern);
  validate_trait(errors, "semantic_audience_scope", raw._audience_scope);
  validate_trait(errors, "semantic_collaboration_model", raw._collaboration_model);
  validate_trait(errors, "semantic_interface_type", raw._interface_type);
  validate_trait_array(errors, "semantic_persistence_needs", raw._persistence_needs);
  validate_trait_array(errors, "semantic_automation_ai_requirements", raw._automation_ai_requirements);

  if (!Array.isArray(raw._core_objects)) {
    errors.push("semantic_core_objects_missing");
  } else {
    const object_ids = new Set<string>();
    raw._core_objects.forEach((item, index) => {
      validate_trait(errors, `semantic_core_objects:${index}`, item);
      if (!_xu.is_plain_object(item)) return;
      const id = normalize_id(item._id);
      if (!id) errors.push(`semantic_core_object_id_missing:${index}`);
      if (object_ids.has(id)) errors.push(`duplicate_trait_value:semantic_core_objects:${id}`);
      object_ids.add(id);
    });
  }

  if (!Array.isArray(raw._object_lifecycle)) {
    errors.push("semantic_object_lifecycle_missing");
  } else {
    raw._object_lifecycle.forEach((item, index) => {
      validate_trait(errors, `semantic_object_lifecycle:${index}`, item);
      if (!_xu.is_plain_object(item)) return;
      if (!normalize_id(item._object_id)) {
        errors.push(`semantic_lifecycle_object_id_missing:${index}`);
      }
      if (!Array.isArray(item._states) || item._states.length === 0) {
        errors.push(`semantic_lifecycle_states_missing:${index}`);
      } else {
        for (const state of item._states) {
          if (typeof state !== "string" || !normalize_id(state)) {
            errors.push(`semantic_lifecycle_state_invalid:${index}`);
          }
        }
      }
    });
  }

  return [...new Set(errors)];
}

export function xvibe_initial_semantic_trait_facts(
  traits: XVibeInitialSemanticTraits | undefined,
): XVibeInitialPlanningFact[] {
  if (!traits) return [];
  return [
    {
      _id: "semantic_patterns",
      _label: "Semantic patterns",
      _value: traits._patterns.map((item) => item._value),
      _state: traits._patterns.some((item) => item._value !== "unknown")
        ? "inferred"
        : "unknown",
      _source: "deterministic_semantic_grammar",
      _confidence: Math.max(...traits._patterns.map((item) => item._confidence), 0.2),
    },
    {
      _id: "semantic_domain",
      _label: "Semantic domain",
      _value: traits._domain._value,
      _state: traits._domain._state,
      _source: "deterministic_semantic_grammar",
      _confidence: traits._domain._confidence,
    },
    {
      _id: "semantic_core_objects",
      _label: "Semantic core objects",
      _value: traits._core_objects.map((item) => item._id),
      _state: traits._core_objects.length > 0 ? "inferred" : "unknown",
      _source: "deterministic_semantic_grammar",
      _confidence: Math.max(...traits._core_objects.map((item) => item._confidence), 0.2),
    },
  ];
}
