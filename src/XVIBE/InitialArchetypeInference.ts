import { _xu } from "@xpell/core";
import type {
  XVibeInitialPlanningAnswer,
  XVibeInitialPlanningArchetype,
  XVibeInitialPlanningFact,
  XVibeInitialPlanningScope,
  XVibeInitialPlanningSelectedAppType,
  XVibeInitialPlanningState,
  XVibeInitialPlanningValue,
} from "./InitialPlanningContract.js";

export type XVibeInitialArchetypeInferenceSource =
  | "initial_vision"
  | "selected_app_type"
  | "deterministic_signals"
  | "ambiguous_fallback";

export type XVibeInitialArchetypeInference = {
  _selected_app_type: XVibeInitialPlanningSelectedAppType;
  _inferred_archetype: XVibeInitialPlanningArchetype;
  _scope: XVibeInitialPlanningScope;
  _confidence: number;
  _source: XVibeInitialArchetypeInferenceSource;
  _signals: string[];
  _facts: XVibeInitialPlanningFact[];
  _answers: Record<string, XVibeInitialPlanningAnswer>;
  _warnings: string[];
};

type ArchetypeProfile = {
  _id: XVibeInitialPlanningArchetype;
  _domain: string;
  _selected_app_type: XVibeInitialPlanningSelectedAppType;
  _default_scope: XVibeInitialPlanningScope;
  _signals: readonly SignalRule[];
};

type SignalRule = {
  _id: string;
  _pattern: RegExp;
  _weight: number;
};

type ScoredProfile = {
  _profile: ArchetypeProfile;
  _score: number;
  _signals: string[];
};

const SELECTED_APP_TYPES = new Set<XVibeInitialPlanningSelectedAppType>([
  "custom",
  "personal_utility",
  "business_app",
  "game",
  "api",
  "agent",
]);

const SELECTED_TYPE_PROFILE: Partial<Record<XVibeInitialPlanningSelectedAppType, XVibeInitialPlanningArchetype>> = {
  personal_utility: "personal_utility",
  business_app: "business_app",
  game: "game",
  api: "api",
  agent: "agent",
};

const PROFILES: readonly ArchetypeProfile[] = [
  {
    _id: "agent",
    _domain: "agent",
    _selected_app_type: "agent",
    _default_scope: "unknown",
    _signals: [
      signal("ai_assistant", /\b(?:ai\s+assistant|assistant|copilot|chatbot)\b/u, 3.2),
      signal("agent", /\b(?:autonomous\s+agent|support\s+agent|agent)\b/u, 4.0),
      signal("ai_actions", /\b(?:summari[sz]e|plan\s+trips?|answer\s+questions?|help\s+users?|automate)\b/u, 1.1),
    ],
  },
  {
    _id: "api",
    _domain: "api",
    _selected_app_type: "api",
    _default_scope: "backend",
    _signals: [
      signal("api", /\b(?:api|rest|graphql|endpoint|endpoints)\b/u, 3.0),
      signal("backend", /\bbackend\b/u, 1.2),
      signal("backend_service", /\b(?:backend\s+service|server\s+service|worker\s+service)\b/u, 2.5),
      signal("webhook", /\b(?:webhook|webhooks|stripe\s+events?)\b/u, 2.4),
      signal("file_processing", /\b(?:process(?:es|ing)?\s+uploaded\s+files?|file\s+processing|uploaded\s+files?)\b/u, 2.0),
    ],
  },
  {
    _id: "game",
    _domain: "game",
    _selected_app_type: "game",
    _default_scope: "public",
    _signals: [
      signal("game", /\b(?:game|playable|gameplay)\b/u, 3.0),
      signal("players", /\b(?:player|players|multiplayer|single-player|score|scores|levels?)\b/u, 1.8),
      signal("genre", /\b(?:trivia|matching|puzzle|arcade|quiz)\b/u, 1.6),
      signal("children_game", /\b(?:children|kids|family)\b/u, 0.8),
    ],
  },
  {
    _id: "dashboard",
    _domain: "dashboard",
    _selected_app_type: "business_app",
    _default_scope: "business",
    _signals: [
      signal("dashboard", /\b(?:dashboard|dashboards)\b/u, 3.0),
      signal("monitoring", /\b(?:monitor|monitoring|health|uptime|server\s+health|status\s+page)\b/u, 1.8),
      signal("metrics", /\b(?:metrics|analytics|kpi|reporting|reports?)\b/u, 1.5),
    ],
  },
  {
    _id: "nutrition",
    _domain: "nutrition",
    _selected_app_type: "personal_utility",
    _default_scope: "personal",
    _signals: [
      signal("nutrition", /\b(?:nutrition|calories|protein|macros?|meal|meals|food|diet)\b/u, 2.8),
      signal("nutrition_tracking", /\b(?:track|tracker|log|daily)\b[\s\S]{0,60}\b(?:food|meals?|nutrition|calories|macros?)\b/u, 1.7),
    ],
  },
  {
    _id: "crm",
    _domain: "crm",
    _selected_app_type: "business_app",
    _default_scope: "business",
    _signals: [
      signal("crm", /\b(?:crm|customer\s+relationship)\b/u, 3.4),
      signal("sales", /\b(?:sales\s+representatives?|sales\s+reps?|sales\s+team|pipeline|leads?)\b/u, 1.8),
      signal("customer_management", /\b(?:customer\s+management|contacts?|accounts?)\b/u, 1.2),
    ],
  },
  {
    _id: "inventory",
    _domain: "inventory",
    _selected_app_type: "business_app",
    _default_scope: "business",
    _signals: [
      signal("inventory", /\b(?:inventory|stock|warehouse|product\s+management)\b/u, 2.8),
      signal("stock_workflow", /\b(?:products?|suppliers?|sku|low-stock|stock\s+levels?)\b/u, 1.5),
    ],
  },
  {
    _id: "playlist",
    _domain: "hospital-music",
    _selected_app_type: "business_app",
    _default_scope: "business",
    _signals: [
      signal("playlist", /\b(?:playlist|playlists|music|songs?|audio\s+tracks?)\b/u, 2.4),
      signal("hospital_music", /\b(?:hospital|department|schedule|scheduling)\b[\s\S]{0,60}\b(?:music|playlist|playback)\b/u, 1.8),
    ],
  },
  {
    _id: "record_management",
    _domain: "record-management",
    _selected_app_type: "business_app",
    _default_scope: "business",
    _signals: [
      signal("manage_records", /\b(?:manage|track|organize|review)\b[\s\S]{0,80}\b(?:records?|tickets?|requests?|orders?|cases?)\b/u, 2.8),
      signal("support_tickets", /\b(?:support\s+tickets?|tickets?|helpdesk|customer\s+support)\b/u, 2.4),
      signal("record_nouns", /\b(?:records?|requests?|orders?|cases?|issues?)\b/u, 1.1),
    ],
  },
  {
    _id: "business_app",
    _domain: "business-app",
    _selected_app_type: "business_app",
    _default_scope: "business",
    _signals: [
      signal("business_language", /\b(?:business|company|organization|enterprise|internal|operations?)\b/u, 2.0),
      signal("business_users", /\b(?:staff|employees?|representatives?|managers?|customers?|clients?)\b/u, 1.3),
      signal("workflow_language", /\b(?:workflow|approval|assign|owner|process)\b/u, 1.0),
    ],
  },
  {
    _id: "personal_list",
    _domain: "personal-list",
    _selected_app_type: "custom",
    _default_scope: "personal",
    _signals: [
      signal("list_nouns", /\b(?:list|checklist|todo|to-do|to\s+do|groceries|grocery|shopping|items?)\b/u, 2.6),
      signal("personal_list_domains", /\b(?:shopping|grocery|groceries|packing|wishlist|chores?)\b/u, 1.5),
      signal("task_list_domains", /\b(?:task\s+list|task\s+tracker|task\s+manager|task\s+management|manage\s+tasks?|track\s+tasks?|tasks?)\b/u, 2.8),
      signal("list_actions", /\b(?:add|mark|check\s+off|complete|uncomplete|manage|track|buy|bought|reuse)\b/u, 0.9),
    ],
  },
  {
    _id: "personal_utility",
    _domain: "personal-utility",
    _selected_app_type: "personal_utility",
    _default_scope: "personal",
    _signals: [
      signal("personal_tool", /\b(?:personal|private|privately|for\s+me|for\s+myself|my\s+own)\b/u, 1.8),
      signal("tracker", /\b(?:track|tracker|tracking|habit|habits|routine|routines|journal|notes?|planner|progress|reminders?|goals?)\b/u, 2.1),
      signal("utility", /\b(?:tool|utility|organizer)\b/u, 1.2),
    ],
  },
];

function signal(_id: string, _pattern: RegExp, _weight: number): SignalRule {
  return { _id, _pattern, _weight };
}

function normalize_text(value: string): string {
  return _xu.normalize_prompt(value).toLocaleLowerCase();
}

function selected_app_type_from_raw(value: unknown): XVibeInitialPlanningSelectedAppType | undefined {
  if (typeof value !== "string") return undefined;
  const normalized = value.trim().toLocaleLowerCase().replace(/[-\s]+/gu, "_");
  if (SELECTED_APP_TYPES.has(normalized as XVibeInitialPlanningSelectedAppType)) {
    return normalized as XVibeInitialPlanningSelectedAppType;
  }
  if (normalized === "empty" || normalized === "custom_app") return "custom";
  if (normalized === "backend" || normalized === "service") return "api";
  if (normalized === "assistant" || normalized === "ai_assistant") return "agent";
  if (normalized === "business" || normalized === "crm" || normalized === "dashboard") {
    return "business_app";
  }
  return undefined;
}

export function read_xvibe_selected_app_type(
  value: Record<string, unknown> | undefined,
): XVibeInitialPlanningSelectedAppType {
  if (!value) return "custom";
  return selected_app_type_from_raw(value._selected_app_type) ??
    selected_app_type_from_raw(value._app_type) ??
    selected_app_type_from_raw(value._starter_id) ??
    "custom";
}

function score_profile(
  profile: ArchetypeProfile,
  text: string,
  selected_app_type: XVibeInitialPlanningSelectedAppType,
): ScoredProfile {
  let score = 0;
  const signals: string[] = [];
  for (const rule of profile._signals) {
    if (!rule._pattern.test(text)) continue;
    score += rule._weight;
    signals.push(rule._id);
  }

  const selected_profile = SELECTED_TYPE_PROFILE[selected_app_type];
  if (selected_profile === profile._id) {
    score += signals.length > 0 ? 1.1 : 2.2;
    signals.push(`selected_${selected_app_type}`);
  }

  return {
    _profile: profile,
    _score: score,
    _signals: signals,
  };
}

function explicit_scope_scores(text: string): Record<XVibeInitialPlanningScope, number> {
  return {
    personal:
      score_regex(text, /\b(?:for\s+me|for\s+myself|myself|personal|private|privately|my\s+own|my\s+family|household|family|children|kids)\b/u, 2.5) +
      score_regex(text, /\bmy\s+(?!(?:team|company|organization|business|customers?|clients?|users?|staff|employees?|family|children|kids|home|household)\b)[a-z][a-z0-9_-]*\b/u, 1.6),
    team:
      score_regex(text, /\b(?:our\s+team|team|shared|collaborative|roommates)\b/u, 2.1),
    business:
      score_regex(text, /\b(?:our\s+company|company|business|organization|sales|support|customers?|clients?|staff|employees?)\b/u, 2.5),
    public:
      score_regex(text, /\b(?:public|users?|customers?|multiplayer|community)\b/u, 1.4),
    backend:
      score_regex(text, /\b(?:api|backend|webhook|endpoint|service|server-side|uploaded\s+files?)\b/u, 2.6),
    unknown: 0,
  };
}

function score_regex(text: string, pattern: RegExp, weight: number): number {
  return pattern.test(text) ? weight : 0;
}

function infer_scope(
  text: string,
  profile: ArchetypeProfile,
): { _scope: XVibeInitialPlanningScope; _source: XVibeInitialPlanningState; _confidence: number } {
  const scores = explicit_scope_scores(text);
  const ordered = Object.entries(scores)
    .filter(([scope]) => scope !== "unknown")
    .sort((a, b) => b[1] - a[1]);
  const top = ordered[0] as [XVibeInitialPlanningScope, number] | undefined;
  if (top && top[1] > 0) {
    return {
      _scope: top[0],
      _source: "explicit",
      _confidence: Math.min(0.95, 0.55 + top[1] / 6),
    };
  }

  return {
    _scope: profile._default_scope,
    _source: profile._default_scope === "unknown" ? "unknown" : "inferred",
    _confidence: profile._default_scope === "unknown" ? 0.2 : 0.62,
  };
}

function primary_user_value(text: string, scope: XVibeInitialPlanningScope): string | undefined {
  if (/\b(?:for\s+me|for\s+myself|myself|private|privately|personal|my\s+own)\b/u.test(text)) {
    return "Self";
  }
  if (/\b(?:household|my\s+family|family)\b/u.test(text)) return "Family";
  if (/\b(?:children|kids)\b/u.test(text)) return "Family";
  if (/\b(?:roommates)\b/u.test(text)) return "Roommates";
  if (/\b(?:our\s+team|team)\b/u.test(text)) return "Team";
  if (/\b(?:sales\s+representatives?|sales\s+reps?|sales\s+team)\b/u.test(text)) return "Sales";
  if (/\b(?:support)\b/u.test(text)) return "Support";
  if (/\b(?:customers?|users?)\b/u.test(text)) return "Users";
  if (scope === "personal") return "Self";
  if (scope === "team") return "Team";
  if (scope === "business") return "Organization";
  return undefined;
}

function core_entity_values(
  text: string,
  archetype: XVibeInitialPlanningArchetype,
): string[] {
  if (archetype === "personal_list") {
    if (/\b(?:shopping|grocery|groceries)\b/u.test(text)) return ["Shopping items"];
    if (/\b(?:todo|to-do|to\s+do|task\s+list|task\s+tracker|task\s+manager|task\s+management|manage\s+tasks?|track\s+tasks?|tasks?|checklist|chores?)\b/u.test(text)) return ["Tasks"];
    return ["List items"];
  }
  if (archetype === "personal_utility") {
    if (/\b(?:habit|habits)\b/u.test(text)) return ["Habits"];
    if (/\b(?:notes?|journal)\b/u.test(text)) return ["Notes"];
    return ["Personal records"];
  }
  if (archetype === "crm") return ["Customers"];
  if (archetype === "inventory") return ["Products"];
  if (archetype === "playlist") return ["Playlists"];
  if (archetype === "nutrition") return ["Meals"];
  if (archetype === "business_app") return ["Business records"];
  if (archetype === "record_management") {
    if (/\b(?:support\s+tickets?|tickets?)\b/u.test(text)) return ["Support tickets"];
    if (/\b(?:requests?)\b/u.test(text)) return ["Requests"];
    return ["Records"];
  }
  if (archetype === "dashboard") return ["Metrics"];
  if (archetype === "api") {
    if (/\b(?:webhooks?|stripe\s+events?)\b/u.test(text)) return ["Webhooks"];
    if (/\b(?:uploaded\s+files?|files?)\b/u.test(text)) return ["Files"];
    return ["Endpoints"];
  }
  if (archetype === "agent") return ["Conversations"];
  if (archetype === "game") return ["Players"];
  return [];
}

function fact(input: {
  _id: string;
  _label: string;
  _value: XVibeInitialPlanningValue;
  _state: XVibeInitialPlanningState;
  _confidence: number;
  _question_id?: string;
}): XVibeInitialPlanningFact {
  return {
    ...input,
    _source: "deterministic_archetype_inference",
  };
}

function answer(
  _question_id: string,
  _value: XVibeInitialPlanningValue,
  _state: XVibeInitialPlanningState,
): XVibeInitialPlanningAnswer {
  return {
    _question_id,
    _value,
    _state,
    _source: "deterministic_archetype_inference",
  };
}

function confidence_from_score(score: number, margin: number): number {
  return Math.min(0.95, Math.max(0.35, 0.38 + score / 8 + margin / 12));
}

export function infer_xvibe_initial_archetype(input: {
  _initial_vision: string;
  _selected_app_type?: XVibeInitialPlanningSelectedAppType;
}): XVibeInitialArchetypeInference {
  const selected_app_type = input._selected_app_type ?? "custom";
  const text = normalize_text(input._initial_vision);
  const scored = PROFILES
    .map((profile) => score_profile(profile, text, selected_app_type))
    .sort((a, b) => b._score - a._score);
  const top = scored[0];
  const second = scored[1];
  const score = top?._score ?? 0;
  const margin = score - (second?._score ?? 0);
  const selected_profile = SELECTED_TYPE_PROFILE[selected_app_type];
  const has_initial_vision_signal =
    top?._signals.some((signal_id) => !signal_id.startsWith("selected_")) === true;
  const has_strong_signal = score >= 2.4 && (margin >= 0.45 || has_initial_vision_signal);

  let profile = top?._profile;
  let source: XVibeInitialArchetypeInferenceSource = has_initial_vision_signal
    ? "initial_vision"
    : "deterministic_signals";
  let confidence = confidence_from_score(score, margin);
  const warnings: string[] = [];

  if (!profile || !has_strong_signal) {
    if (selected_app_type !== "custom" && selected_profile) {
      const selected_type_profile =
        PROFILES.find((candidate) => candidate._id === selected_profile);
      if (selected_type_profile) {
        profile = selected_type_profile;
        source = "selected_app_type";
        confidence = 0.62;
      }
    } else {
      profile = {
        _id: "ambiguous_custom",
        _domain: "ambiguous-custom",
        _selected_app_type: "custom",
        _default_scope: "unknown",
        _signals: [],
      };
      source = "ambiguous_fallback";
      confidence = 0.25;
      warnings.push("ambiguous_custom_requires_clarification");
    }
  } else if (margin < 0.8) {
    warnings.push("archetype_inference_low_margin");
  }

  if (!profile) {
    profile = {
      _id: "ambiguous_custom",
      _domain: "ambiguous-custom",
      _selected_app_type: "custom",
      _default_scope: "unknown",
      _signals: [],
    };
    source = "ambiguous_fallback";
    confidence = 0.25;
    warnings.push("ambiguous_custom_requires_clarification");
  }

  const scope = infer_scope(text, profile);
  const facts: XVibeInitialPlanningFact[] = [
    fact({
      _id: "selected_app_type",
      _label: "Selected app type",
      _value: selected_app_type,
      _state: selected_app_type === "custom" ? "default" : "explicit",
      _confidence: selected_app_type === "custom" ? 0.5 : 1,
    }),
    fact({
      _id: "inferred_archetype",
      _label: "Inferred archetype",
      _value: profile._id,
      _state: source === "ambiguous_fallback" ? "unknown" : "inferred",
      _confidence: confidence,
    }),
    fact({
      _id: "scope",
      _label: "Scope",
      _value: scope._scope,
      _state: scope._source,
      _confidence: scope._confidence,
    }),
  ];
  const answers: Record<string, XVibeInitialPlanningAnswer> = {};
  const primary_user = primary_user_value(text, scope._scope);
  if (primary_user) {
    facts.push(fact({
      _id: "primary_user",
      _label: "Primary user",
      _value: primary_user,
      _state: /\b(?:for\s+me|for\s+myself|myself|private|privately|personal|my\s+family|family|household|our\s+team|sales|support|customers?|users?)\b/u.test(text)
        ? "explicit"
        : "inferred",
      _confidence: scope._confidence,
      _question_id: "primary_user",
    }));
    answers.primary_user = answer("primary_user", [primary_user], "inferred");
  }

  const core_entities = core_entity_values(text, profile._id);
  if (core_entities.length > 0) {
    facts.push(fact({
      _id: "core_entities",
      _label: "Core records",
      _value: core_entities,
      _state: "inferred",
      _confidence: confidence,
      _question_id: "core_entities",
    }));
    answers.core_entities = answer("core_entities", core_entities, "inferred");
  }

  return {
    _selected_app_type: selected_app_type,
    _inferred_archetype: profile._id,
    _scope: scope._scope,
    _confidence: confidence,
    _source: source,
    _signals: top?._signals ?? [],
    _facts: facts,
    _answers: answers,
    _warnings: warnings,
  };
}

export function xvibe_archetype_domain(
  archetype: XVibeInitialPlanningArchetype,
): string {
  if (archetype === "personal_list") return "personal-list";
  if (archetype === "personal_utility") return "personal-utility";
  if (archetype === "business_app") return "business-app";
  if (archetype === "record_management") return "record-management";
  if (archetype === "ambiguous_custom" || archetype === "unknown") return "ambiguous-custom";
  return archetype;
}
