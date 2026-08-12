import { _xu } from "@xpell/core";
import type {
  XVibeInitialPlanningAnswer,
  XVibeInitialPlanningCapability,
  XVibeInitialPlanningArchetype,
  XVibeInitialPlanningFact,
  XVibeInitialPlanningQuestion,
  XVibeInitialPlanningScope,
  XVibeInitialPlanningSelectedAppType,
  XVibeInitialPlanningState,
  XVibeInitialPlanningValue,
} from "./InitialPlanningContract.js";

export type XVibeInitialVisionFactExtraction = {
  _facts: XVibeInitialPlanningFact[];
  _answers: Record<string, XVibeInitialPlanningAnswer>;
  _capabilities: XVibeInitialPlanningCapability[];
  _warnings: string[];
};

export type XVibeInitialPlanningQuestionAnswerReason =
  | "explicit_answer"
  | "confirmed_answer"
  | "revised_answer"
  | "sufficient_inferred_answer"
  | "weak_inferred_answer"
  | "unknown_or_missing_answer";

export type XVibeInitialPlanningQuestionAnswerStatus = {
  _question_id: string;
  _answered: boolean;
  _reason: XVibeInitialPlanningQuestionAnswerReason;
  _state: XVibeInitialPlanningState | "missing";
  _value: XVibeInitialPlanningValue;
  _confidence?: number;
  _source?: string;
};

type FactDraft = {
  _id: string;
  _label: string;
  _value: XVibeInitialPlanningValue;
  _state: XVibeInitialPlanningState;
  _source?: string;
  _confidence?: number;
  _question_id?: string;
};

type PatternValue = {
  _id: string;
  _label: string;
  _pattern: RegExp;
  _value: string;
};

const STRONG_INFERRED_CONFIDENCE = 0.68;

const PRIMARY_USER_PATTERNS: readonly PatternValue[] = [
  pattern_value("self", "Self", /\b(?:for\s+myself|for\s+me|just\s+for\s+me|private|privately|personal|my\s+own)\b/u, "Self"),
  pattern_value("household", "Household", /\b(?:household|home|my\s+home)\b/u, "Household"),
  pattern_value("family", "Family", /\b(?:my\s+family|family|children|kids)\b/u, "Family"),
  pattern_value("sales_representatives", "Sales representatives", /\b(?:sales\s+representatives?|sales\s+reps?|sales\s+team)\b/u, "Sales"),
  pattern_value("customer_service_team", "Customer-service team", /\b(?:customer[-\s]+service\s+team|support\s+team|helpdesk\s+team)\b/u, "Support"),
  pattern_value("staff", "Staff", /\b(?:staff|employees?)\b/u, "Team"),
  pattern_value("team", "Team", /\b(?:our\s+team|team|shared\s+team)\b/u, "Team"),
  pattern_value("registered_users", "Registered users", /\b(?:registered\s+users?|signed[-\s]+in\s+users?)\b/u, "Public users"),
  pattern_value("customers", "Customers", /\b(?:customers?|clients?)\b/u, "Customers"),
  pattern_value("users", "Users", /\b(?:public\s+users?|end\s+users?)\b/u, "Public users"),
];

const SCOPE_PATTERNS: readonly PatternValue[] = [
  pattern_value("personal", "Personal", /\b(?:for\s+myself|for\s+me|just\s+for\s+me|private|privately|personal|my\s+own)\b/u, "personal"),
  pattern_value("personal_possessive", "Personal", /\bmy\s+(?!(?:team|company|organization|business|customers?|clients?|users?|staff|employees?|family|children|kids|home|household)\b)[a-z][a-z0-9_-]*\b/u, "personal"),
  pattern_value("personal_household", "Personal household", /\b(?:household|home|my\s+family|family|children|kids)\b/u, "personal"),
  pattern_value("team", "Team", /\b(?:our\s+team|team|shared|collaborative|roommates|customer[-\s]+service\s+team|support\s+team)\b/u, "team"),
  pattern_value("business", "Business", /\b(?:our\s+company|company|business|organization|enterprise|internal|staff|employees?|sales\s+representatives?|sales\s+reps?)\b/u, "business"),
  pattern_value("public", "Public", /\b(?:public|registered\s+users?|community|multiplayer)\b/u, "public"),
  pattern_value("backend", "Backend", /\b(?:api|backend|webhook|webhooks|endpoint|endpoints|server[-\s]+side|uploaded\s+files?)\b/u, "backend"),
];

const CORE_CONCEPT_PATTERNS: readonly PatternValue[] = [
  pattern_value("crm", "CRM", /\b(?:crm|customer\s+relationship)\b/u, "CRM"),
  pattern_value("support_ticket_management", "Support ticket management", /\b(?:support\s+tickets?|ticket\s+management|helpdesk|customer[-\s]+service)\b/u, "support_ticket_management"),
  pattern_value("shopping_list", "Shopping list", /\b(?:shopping\s+list|grocery\s+list|groceries|grocery)\b/u, "shopping_list"),
  pattern_value("habit_tracker", "Habit tracker", /\b(?:habit\s+tracker|habit|habits|routine|routines)\b/u, "habit_tracker"),
  pattern_value("task_manager", "Task manager", /\b(?:task\s+manager|task\s+management|task\s+list|task\s+tracker|manage\s+tasks?|track\s+tasks?|tasks?|todo|to-do|to\s+do|checklist)\b/u, "task_manager"),
  pattern_value("trivia_game", "Trivia game", /\b(?:trivia|quiz)\b/u, "trivia_game"),
  pattern_value("game", "Game", /\b(?:game|playable|gameplay)\b/u, "game"),
  pattern_value("api", "API", /\b(?:api|rest|graphql|endpoint|endpoints)\b/u, "api"),
  pattern_value("backend_service", "Backend service", /\b(?:backend\s+service|server\s+service|worker\s+service)\b/u, "backend_service"),
  pattern_value("ai_assistant", "AI assistant", /\b(?:ai\s+assistant|assistant|chatbot|copilot)\b/u, "ai_assistant"),
  pattern_value("agent", "Agent", /\b(?:autonomous\s+agent|support\s+agent|agent)\b/u, "agent"),
];

const CORE_ENTITY_PATTERNS: readonly PatternValue[] = [
  pattern_value("shopping_items", "Shopping items", /\b(?:shopping|grocery|groceries)\b/u, "Shopping items"),
  pattern_value("habits", "Habits", /\b(?:habit|habits|routine|routines)\b/u, "Habits"),
  pattern_value("tasks", "Tasks", /\b(?:task\s+manager|task\s+management|task\s+list|task\s+tracker|manage\s+tasks?|track\s+tasks?|tasks?|todo|to-do|to\s+do|checklist)\b/u, "Tasks"),
  pattern_value("customers", "Customers", /\b(?:crm|clients?|customers?\b(?![-\s]+(?:service|support)))\b/u, "Customers"),
  pattern_value("support_tickets", "Support tickets", /\b(?:support\s+tickets?|ticket\s+management|helpdesk|customer[-\s]+service)\b/u, "Support tickets"),
  pattern_value("players", "Players", /\b(?:game|players?|multiplayer)\b/u, "Players"),
  pattern_value("questions", "Questions", /\b(?:trivia|quiz|questions?)\b/u, "Questions"),
  pattern_value("webhooks", "Webhooks", /\b(?:webhook|webhooks|stripe\s+events?)\b/u, "Webhooks"),
  pattern_value("files", "Files", /\b(?:uploaded\s+files?|file\s+uploads?|files?)\b/u, "Files"),
  pattern_value("conversations", "Conversations", /\b(?:ai\s+assistant|assistant|chatbot|agent)\b/u, "Conversations"),
];

const INTEGRATION_PATTERNS: readonly PatternValue[] = [
  pattern_value("stripe", "Stripe", /\bstripe\b/u, "Stripe"),
  pattern_value("google", "Google", /\bgoogle\b/u, "Google"),
  pattern_value("slack", "Slack", /\bslack\b/u, "Slack"),
  pattern_value("github", "GitHub", /\bgithub\b/u, "GitHub"),
  pattern_value("shopify", "Shopify", /\bshopify\b/u, "Shopify"),
  pattern_value("salesforce", "Salesforce", /\bsalesforce\b/u, "Salesforce"),
  pattern_value("hubspot", "HubSpot", /\bhubspot\b/u, "HubSpot"),
  pattern_value("twilio", "Twilio", /\btwilio\b/u, "Twilio"),
  pattern_value("sendgrid", "SendGrid", /\bsendgrid\b/u, "SendGrid"),
];

function pattern_value(
  _id: string,
  _label: string,
  _pattern: RegExp,
  _value: string,
): PatternValue {
  return { _id, _label, _pattern, _value };
}

function normalize_text(value: string): string {
  return _xu.normalize_prompt(value).toLocaleLowerCase();
}

function fact(input: FactDraft): XVibeInitialPlanningFact {
  return {
    ...input,
    _source: input._source ?? "initial_vision_fact_extraction",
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
    _source: "initial_vision_fact_extraction",
  };
}

function first_match(
  text: string,
  patterns: readonly PatternValue[],
): PatternValue | undefined {
  return patterns.find((pattern) => pattern._pattern.test(text));
}

function all_matches(text: string, patterns: readonly PatternValue[]): PatternValue[] {
  return patterns.filter((pattern) => pattern._pattern.test(text));
}

function unique_values(values: readonly string[]): string[] {
  const result: string[] = [];
  for (const value of values) {
    if (!result.includes(value)) result.push(value);
  }
  return result;
}

function has_auth_exclusion(text: string): boolean {
  return /\b(?:no|without|do\s+not\s+need|don't\s+need|skip)\b[\s\S]{0,32}\b(?:login|auth|authentication|sign[-\s]+in|oauth)\b/u
    .test(text);
}

function has_notification_exclusion(text: string): boolean {
  return /\b(?:no|without|do\s+not\s+need|don't\s+need|skip)\b[\s\S]{0,32}\b(?:notifications?|email|push|sms)\b/u
    .test(text);
}

function authentication_values(text: string): string[] {
  if (has_auth_exclusion(text)) return ["No"];
  if (/\bgoogle\b[\s\S]{0,24}\b(?:login|auth|sign[-\s]+in|oauth)\b/u.test(text) ||
    /\b(?:login|auth|sign[-\s]+in|oauth)\b[\s\S]{0,24}\bgoogle\b/u.test(text)) {
    return ["Google login"];
  }
  if (/\bapi\s+key\b/u.test(text)) return ["API key"];
  if (/\bservice\s+token\b/u.test(text)) return ["Service token"];
  if (/\boauth\b/u.test(text)) return ["OAuth"];
  if (/\b(?:registered\s+users?|signed[-\s]+in\s+users?|login|sign[-\s]+in|authentication|auth)\b/u.test(text)) {
    return ["Personal login"];
  }
  return [];
}

function notification_values(text: string): string[] {
  if (has_notification_exclusion(text)) return ["None"];
  const values: string[] = [];
  if (/\bemail\b[\s\S]{0,32}\bnotifications?\b/u.test(text) ||
    /\bnotifications?\b[\s\S]{0,32}\bemail\b/u.test(text)) {
    values.push("Email");
  }
  if (/\bpush\b[\s\S]{0,32}\bnotifications?\b/u.test(text) ||
    /\bnotifications?\b[\s\S]{0,32}\bpush\b/u.test(text)) {
    values.push("Push");
  }
  if (/\bsms\b[\s\S]{0,32}\bnotifications?\b/u.test(text) ||
    /\bnotifications?\b[\s\S]{0,32}\bsms\b/u.test(text)) {
    values.push("SMS");
  }
  return values;
}

function integration_capability_values(text: string): string[] {
  const values: string[] = [];
  if (/\brest\b/u.test(text)) values.push("REST API");
  if (/\bwebhooks?\b/u.test(text)) values.push("Webhooks");
  if (/\boauth\b/u.test(text)) values.push("OAuth");
  if (all_matches(text, INTEGRATION_PATTERNS).length > 0) {
    values.push("Third-party APIs");
  }
  return unique_values(values);
}

function workflow_concepts(text: string): string[] {
  const values: string[] = [];
  if (/\breceiv(?:e|es|ing)?\b[\s\S]{0,40}\bwebhooks?\b/u.test(text)) {
    values.push("receive_webhook");
  }
  if (/\bprocess(?:es|ing)?\b[\s\S]{0,40}\b(?:uploaded\s+)?files?\b/u.test(text)) {
    values.push("process_uploaded_files");
  }
  if (/\bplan(?:s|ning)?\b[\s\S]{0,40}\btrips?\b/u.test(text)) {
    values.push("plan_trips");
  }
  if (/\bmanage(?:s|ment)?\b[\s\S]{0,40}\b(?:support\s+)?tickets?\b/u.test(text)) {
    values.push("manage_support_tickets");
  }
  return values;
}

function interface_type_value(
  text: string,
  archetype: XVibeInitialPlanningArchetype | undefined,
): string | undefined {
  if (/\bapi\b/u.test(text)) return "API";
  if (/\bbackend\s+service\b/u.test(text)) return "Backend service";
  if (archetype === "api" && /\b(?:webhook|endpoint)\b/u.test(text)) {
    return "API";
  }
  return undefined;
}

function core_entities_for_archetype(
  values: readonly string[],
  archetype: XVibeInitialPlanningArchetype | undefined,
): string[] {
  const allowed_by_archetype: Partial<Record<XVibeInitialPlanningArchetype, readonly string[]>> = {
    personal_list: ["Shopping items", "Tasks", "List items"],
    personal_utility: ["Habits", "Notes", "Goals", "Reminders", "Personal records"],
    crm: ["Customers", "Tasks"],
    record_management: ["Support tickets", "Requests", "Tasks", "Records", "Cases"],
    business_app: ["Customers", "Tasks", "Business records", "Orders", "Requests"],
    game: ["Players", "Questions"],
    api: ["Webhooks", "Files", "Endpoints"],
    agent: ["Conversations", "Tasks", "Knowledge sources", "Users", "Escalations"],
  };
  const allowed = archetype ? allowed_by_archetype[archetype] : undefined;
  if (!allowed) return unique_values(values);
  return unique_values(values.filter((value) => allowed.includes(value)));
}

function usage_model_value(text: string): string | undefined {
  if (/\b(?:for\s+myself|for\s+me|just\s+for\s+me|private|privately|my\s+own)\b/u.test(text)) {
    return "single_user";
  }
  if (/\b(?:family|household|roommates)\b/u.test(text)) return "household";
  if (/\b(?:team|staff|employees?|collaborative|shared)\b/u.test(text)) return "team";
  if (/\b(?:company|organization|enterprise|business)\b/u.test(text)) return "organization";
  if (/\b(?:public|registered\s+users?|community|customers?)\b/u.test(text)) return "public_users";
  return undefined;
}

function scope_match(text: string): PatternValue | undefined {
  const matches = all_matches(text, SCOPE_PATTERNS);
  if (matches.length === 0) return undefined;
  const customer_service_team = matches.find((match) => match._id === "team");
  if (customer_service_team && /\b(?:customer[-\s]+service\s+team|support\s+team|our\s+team)\b/u.test(text)) {
    return customer_service_team;
  }
  const backend = matches.find((match) => match._id === "backend");
  if (backend && /\b(?:api|backend|webhook|endpoint)\b/u.test(text)) return backend;
  return matches[0];
}

function fact_state_for_inferred_archetype(
  archetype: XVibeInitialPlanningArchetype | undefined,
): XVibeInitialPlanningState {
  return archetype === "ambiguous_custom" || archetype === "unknown"
    ? "unknown"
    : "inferred";
}

function capability(
  _id: string,
  _title: string,
  _category: string,
  _reason: string,
): XVibeInitialPlanningCapability {
  return {
    _id,
    _title,
    _category,
    _state: "explicit",
    _reason,
  };
}

function state_rank(state: XVibeInitialPlanningState): number {
  if (state === "confirmed") return 6;
  if (state === "explicit" || state === "revised") return 5;
  if (state === "inferred") return 4;
  if (state === "default") return 3;
  if (state === "skipped") return 2;
  return 1;
}

function values_equal(
  left: XVibeInitialPlanningValue,
  right: XVibeInitialPlanningValue,
): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function has_value(value: XVibeInitialPlanningValue): boolean {
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "string") return value.trim().length > 0;
  return typeof value === "boolean" || typeof value === "number";
}

function merge_fact(existing: XVibeInitialPlanningFact, next: XVibeInitialPlanningFact): XVibeInitialPlanningFact {
  const existing_rank = state_rank(existing._state);
  const next_rank = state_rank(next._state);
  if (next_rank > existing_rank) return next;
  if (next_rank < existing_rank) return existing;
  if ((next._confidence ?? 0) > (existing._confidence ?? 0)) return next;
  if (!values_equal(existing._value, next._value) && next._state === "explicit") return next;
  return existing;
}

export function merge_xvibe_initial_planning_facts(
  ...fact_groups: readonly XVibeInitialPlanningFact[][]
): XVibeInitialPlanningFact[] {
  const facts_by_id = new Map<string, XVibeInitialPlanningFact>();
  for (const group of fact_groups) {
    for (const item of group) {
      const existing = facts_by_id.get(item._id);
      facts_by_id.set(item._id, existing ? merge_fact(existing, item) : item);
    }
  }
  return Array.from(facts_by_id.values());
}

export function merge_xvibe_initial_planning_answers(
  ...answer_groups: readonly Record<string, XVibeInitialPlanningAnswer>[]
): Record<string, XVibeInitialPlanningAnswer> {
  const answers: Record<string, XVibeInitialPlanningAnswer> = {};
  for (const group of answer_groups) {
    for (const [question_id, next] of Object.entries(group)) {
      const existing = answers[question_id];
      if (!existing || state_rank(next._state) > state_rank(existing._state)) {
        answers[question_id] = next;
        continue;
      }
      if (
        state_rank(next._state) === state_rank(existing._state) &&
        next._source === "initial_vision_fact_extraction" &&
        has_value(next._value)
      ) {
        answers[question_id] = next;
        continue;
      }
      if (
        state_rank(next._state) === state_rank(existing._state) &&
        !has_value(existing._value) &&
        has_value(next._value)
      ) {
        answers[question_id] = next;
      }
    }
  }
  return answers;
}

export function extract_xvibe_initial_vision_facts(input: {
  _initial_vision: string;
  _selected_app_type?: XVibeInitialPlanningSelectedAppType;
  _inferred_archetype?: XVibeInitialPlanningArchetype;
  _inferred_scope?: XVibeInitialPlanningScope;
}): XVibeInitialVisionFactExtraction {
  const text = normalize_text(input._initial_vision);
  const facts: XVibeInitialPlanningFact[] = [];
  const answers: Record<string, XVibeInitialPlanningAnswer> = {};
  const capabilities: XVibeInitialPlanningCapability[] = [];
  const warnings: string[] = [];

  const primary_user = first_match(text, PRIMARY_USER_PATTERNS);
  if (primary_user) {
    facts.push(fact({
      _id: "primary_user",
      _label: "Primary user",
      _value: primary_user._id,
      _state: "explicit",
      _confidence: 0.95,
      _question_id: "primary_user",
    }));
    answers.primary_user = answer("primary_user", [primary_user._value], "explicit");

    facts.push(fact({
      _id: "intended_audience",
      _label: "Intended audience",
      _value: primary_user._id,
      _state: "explicit",
      _confidence: 0.92,
    }));
  }

  const scope = scope_match(text);
  if (scope) {
    facts.push(fact({
      _id: "scope",
      _label: "Scope",
      _value: scope._value,
      _state: "explicit",
      _confidence: 0.92,
    }));
  } else if (input._inferred_scope && input._inferred_scope !== "unknown") {
    facts.push(fact({
      _id: "scope",
      _label: "Scope",
      _value: input._inferred_scope,
      _state: fact_state_for_inferred_archetype(input._inferred_archetype),
      _confidence: 0.68,
    }));
  }

  const usage_model = usage_model_value(text);
  if (usage_model) {
    facts.push(fact({
      _id: "usage_model",
      _label: "Usage model",
      _value: usage_model,
      _state: "explicit",
      _confidence: 0.9,
    }));
  }

  const core_concept = first_match(text, CORE_CONCEPT_PATTERNS);
  if (core_concept) {
    facts.push(fact({
      _id: "core_concept",
      _label: "Core concept",
      _value: core_concept._value,
      _state: "explicit",
      _confidence: 0.9,
    }));
  }

  const core_entities = core_entities_for_archetype(
    all_matches(text, CORE_ENTITY_PATTERNS).map((match) => match._value),
    input._inferred_archetype,
  );
  if (core_entities.length > 0) {
    facts.push(fact({
      _id: "core_entities",
      _label: "Core records",
      _value: core_entities,
      _state: "inferred",
      _confidence: 0.82,
      _question_id: "core_entities",
    }));
    answers.core_entities = answer("core_entities", core_entities, "inferred");
  }

  const interface_type = interface_type_value(text, input._inferred_archetype);
  if (interface_type) {
    facts.push(fact({
      _id: "interface_type",
      _label: "Interface type",
      _value: interface_type,
      _state: "explicit",
      _confidence: 0.94,
    }));
  }

  const workflows = workflow_concepts(text);
  if (workflows.length > 0) {
    facts.push(fact({
      _id: "workflow_concepts",
      _label: "Workflow concepts",
      _value: workflows,
      _state: "explicit",
      _confidence: 0.88,
    }));
  }

  if (/\bmultiplayer\b/u.test(text)) {
    facts.push(fact({
      _id: "game_mode",
      _label: "Game mode",
      _value: "multiplayer",
      _state: "explicit",
      _confidence: 0.95,
      _question_id: "game_mode",
    }));
  } else if (/\bsingle[-\s]+player\b/u.test(text)) {
    facts.push(fact({
      _id: "game_mode",
      _label: "Game mode",
      _value: "single_player",
      _state: "explicit",
      _confidence: 0.95,
      _question_id: "game_mode",
    }));
  }

  const integrations = unique_values(all_matches(text, INTEGRATION_PATTERNS).map((match) => match._value));
  if (integrations.length > 0) {
    facts.push(fact({
      _id: "integration_names",
      _label: "Integration names",
      _value: integrations,
      _state: "explicit",
      _confidence: 0.96,
    }));
  }

  if (/\boffline\b/u.test(text)) {
    facts.push(fact({
      _id: "offline_requirement",
      _label: "Offline requirement",
      _value: true,
      _state: "explicit",
      _confidence: 0.95,
    }));
    capabilities.push(capability(
      "offline",
      "Offline support",
      "runtime",
      "The initial vision explicitly asks for offline behavior.",
    ));
  }

  if (/\b(?:sync|synchroni[sz]e|real[-\s]*time|across\s+devices)\b/u.test(text)) {
    facts.push(fact({
      _id: "sync_requirement",
      _label: "Synchronization requirement",
      _value: true,
      _state: "explicit",
      _confidence: 0.9,
    }));
    capabilities.push(capability(
      "sync",
      "Synchronization",
      "runtime",
      "The initial vision explicitly asks for synchronization behavior.",
    ));
  }

  const auth = authentication_values(text);
  if (auth.length > 0) {
    facts.push(fact({
      _id: "authentication",
      _label: "Authentication",
      _value: auth,
      _state: "explicit",
      _confidence: 0.92,
      _question_id: "authentication",
    }));
    answers.authentication = answer("authentication", auth, "explicit");
  }

  const notifications = notification_values(text);
  if (notifications.length > 0) {
    facts.push(fact({
      _id: "notification_capabilities",
      _label: "Notification capabilities",
      _value: notifications,
      _state: "explicit",
      _confidence: 0.92,
      _question_id: "notification_capabilities",
    }));
    answers.notification_capabilities = answer("notification_capabilities", notifications, "explicit");
    for (const notification of notifications) {
      if (notification === "None") continue;
      capabilities.push(capability(
        `notification-${_xu.normalize_id(notification)}`,
        `${notification} notifications`,
        "notifications",
        "The initial vision explicitly requests this notification channel.",
      ));
    }
  }

  const integrations_as_capabilities = integration_capability_values(text);
  if (integrations_as_capabilities.length > 0) {
    facts.push(fact({
      _id: "integration_capabilities",
      _label: "Integration capabilities",
      _value: integrations_as_capabilities,
      _state: "explicit",
      _confidence: 0.9,
      _question_id: "integration_capabilities",
    }));
    answers.integration_capabilities = answer("integration_capabilities", integrations_as_capabilities, "explicit");
  }

  const requested_capabilities = [
    ...notifications.filter((item) => item !== "None"),
    ...integrations_as_capabilities,
    ...auth.filter((item) => item !== "No"),
    ...(/\boffline\b/u.test(text) ? ["Offline"] : []),
    ...(/\b(?:sync|synchroni[sz]e|real[-\s]*time|across\s+devices)\b/u.test(text) ? ["Sync"] : []),
  ];
  if (requested_capabilities.length > 0) {
    facts.push(fact({
      _id: "requested_capabilities",
      _label: "Requested capabilities",
      _value: unique_values(requested_capabilities),
      _state: "explicit",
      _confidence: 0.9,
    }));
  }

  const excluded_capabilities = [
    ...(has_auth_exclusion(text) ? ["Authentication"] : []),
    ...(has_notification_exclusion(text) ? ["Notifications"] : []),
  ];
  if (excluded_capabilities.length > 0) {
    facts.push(fact({
      _id: "excluded_capabilities",
      _label: "Excluded capabilities",
      _value: excluded_capabilities,
      _state: "explicit",
      _confidence: 0.9,
    }));
  }

  if (/\b(?:crm|sales|support|customer[-\s]+service|company|business|organization|staff|employees?)\b/u.test(text)) {
    facts.push(fact({
      _id: "business_domain_evidence",
      _label: "Business domain evidence",
      _value: true,
      _state: "explicit",
      _confidence: 0.84,
    }));
  }

  if (
    input._inferred_archetype === "ambiguous_custom" &&
    facts.length === 0
  ) {
    warnings.push("initial_vision_contains_no_extractable_facts");
  }

  return {
    _facts: merge_xvibe_initial_planning_facts(facts),
    _answers: answers,
    _capabilities: capabilities,
    _warnings: warnings,
  };
}

export function get_xvibe_initial_planning_question_answer_status(input: {
  _question_id: string;
  _answers?: Record<string, XVibeInitialPlanningAnswer>;
  _facts?: XVibeInitialPlanningFact[];
  _min_inferred_confidence?: number;
}): XVibeInitialPlanningQuestionAnswerStatus {
  const min_inferred_confidence =
    input._min_inferred_confidence ?? STRONG_INFERRED_CONFIDENCE;
  const answer_value = input._answers?.[input._question_id];
  const answer_fact = (input._facts ?? []).find((candidate) =>
    candidate._question_id === input._question_id ||
    candidate._id === input._question_id
  );
  const state = answer_value?._state ?? answer_fact?._state ?? "missing";
  const value = answer_value?._value ?? answer_fact?._value ?? null;
  const confidence = answer_fact?._confidence;
  const source = answer_value?._source ?? answer_fact?._source;

  if (!has_value(value)) {
    return {
      _question_id: input._question_id,
      _answered: false,
      _reason: "unknown_or_missing_answer",
      _state: state,
      _value: value,
      ...(confidence !== undefined ? { _confidence: confidence } : {}),
      ...(source ? { _source: source } : {}),
    };
  }

  if (state === "confirmed") {
    return {
      _question_id: input._question_id,
      _answered: true,
      _reason: "confirmed_answer",
      _state: state,
      _value: value,
      ...(confidence !== undefined ? { _confidence: confidence } : {}),
      ...(source ? { _source: source } : {}),
    };
  }

  if (state === "explicit") {
    return {
      _question_id: input._question_id,
      _answered: true,
      _reason: "explicit_answer",
      _state: state,
      _value: value,
      ...(confidence !== undefined ? { _confidence: confidence } : {}),
      ...(source ? { _source: source } : {}),
    };
  }

  if (state === "revised") {
    return {
      _question_id: input._question_id,
      _answered: true,
      _reason: "revised_answer",
      _state: state,
      _value: value,
      ...(confidence !== undefined ? { _confidence: confidence } : {}),
      ...(source ? { _source: source } : {}),
    };
  }

  if (state === "inferred" && confidence !== undefined && confidence >= min_inferred_confidence) {
    return {
      _question_id: input._question_id,
      _answered: true,
      _reason: "sufficient_inferred_answer",
      _state: state,
      _value: value,
      ...(confidence !== undefined ? { _confidence: confidence } : {}),
      ...(source ? { _source: source } : {}),
    };
  }

  return {
    _question_id: input._question_id,
    _answered: false,
    _reason: state === "inferred" ? "weak_inferred_answer" : "unknown_or_missing_answer",
    _state: state,
    _value: value,
    ...(confidence !== undefined ? { _confidence: confidence } : {}),
    ...(source ? { _source: source } : {}),
  };
}

export function is_xvibe_initial_planning_question_answered(input: {
  _question: Pick<XVibeInitialPlanningQuestion, "_id"> | string;
  _answers?: Record<string, XVibeInitialPlanningAnswer>;
  _facts?: XVibeInitialPlanningFact[];
  _min_inferred_confidence?: number;
}): boolean {
  const question_id = typeof input._question === "string"
    ? input._question
    : input._question._id;
  return get_xvibe_initial_planning_question_answer_status({
    _question_id: question_id,
    _answers: input._answers,
    _facts: input._facts,
    _min_inferred_confidence: input._min_inferred_confidence,
  })._answered;
}
