import type {
  XVibeInitialPlanningAnswer,
  XVibeInitialPlanningArchetype,
  XVibeInitialPlanningFact,
  XVibeInitialPlanningQuestion,
  XVibeInitialPlanningQuestionOption,
  XVibeInitialPlanningScope,
  XVibeInitialPlanningValue,
} from "./InitialPlanningContract.js";
import {
  get_xvibe_initial_planning_question_answer_status,
} from "./InitialVisionFactExtraction.js";
import type {
  XVibeInitialSemanticPattern,
  XVibeInitialSemanticTraits,
} from "./InitialSemanticGrammar.js";

export type XVibeAdaptivePlanningQuestionProfile =
  | "ambiguous_custom"
  | "personal_list"
  | "personal_utility"
  | "business_app"
  | "record_management"
  | "game"
  | "api"
  | "agent";

export type XVibeAdaptivePlanningQuestionCandidate = XVibeInitialPlanningQuestion & {
  _semantic_key: string;
  _label: string;
  _description: string;
  _recommended_value?: XVibeInitialPlanningValue;
  _recommendation_reason?: string;
  _priority: number;
  _reason: string;
  _affected_plan_sections: string[];
  _skippable: boolean;
};

export type XVibeAdaptivePlanningQuestionSelection = {
  _profile: XVibeAdaptivePlanningQuestionProfile;
  _questions: XVibeAdaptivePlanningQuestionCandidate[];
  _current_question: XVibeAdaptivePlanningQuestionCandidate | null;
  _unanswered_required_question_ids: string[];
  _omitted_question_ids: string[];
};

type QuestionInput = {
  _inferred_archetype: XVibeInitialPlanningArchetype;
  _scope: XVibeInitialPlanningScope;
  _facts: XVibeInitialPlanningFact[];
  _answers: Record<string, XVibeInitialPlanningAnswer>;
  _semantic_traits?: XVibeInitialSemanticTraits;
};

type QuestionDraft = {
  _id: string;
  _semantic_key?: string;
  _label: string;
  _description: string;
  _type: XVibeInitialPlanningQuestion["_type"];
  _question: string;
  _required?: boolean;
  _options?: XVibeInitialPlanningQuestionOption[];
  _recommended_value?: XVibeInitialPlanningValue;
  _recommendation_reason?: string;
  _priority: number;
  _reason: string;
  _affected_plan_sections: string[];
  _skippable?: boolean;
  _min_inferred_confidence?: number;
};

function option(_id: string, _label: string): XVibeInitialPlanningQuestionOption {
  return { _id, _label };
}

function question(input: QuestionDraft): XVibeAdaptivePlanningQuestionCandidate {
  return {
    _id: input._id,
    _semantic_key: input._semantic_key ?? input._id,
    _label: input._label,
    _description: input._description,
    _type: input._type,
    _question: input._question,
    _required: input._required ?? true,
    ...(input._options ? { _options: input._options } : {}),
    ...(input._recommended_value !== undefined
      ? { _recommended_value: input._recommended_value }
      : {}),
    ...(input._recommendation_reason ? { _recommendation_reason: input._recommendation_reason } : {}),
    _priority: input._priority,
    _reason: input._reason,
    _affected_plan_sections: input._affected_plan_sections,
    _skippable: input._skippable ?? false,
  };
}

function fact_value(input: QuestionInput, id: string): XVibeInitialPlanningValue | undefined {
  return input._facts.find((fact) => fact._id === id)?._value;
}

function has_fact_value(input: QuestionInput, id: string, value: string | boolean): boolean {
  const raw = fact_value(input, id);
  if (Array.isArray(raw)) return raw.includes(String(value));
  return raw === value;
}

function title_case(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  return trimmed.charAt(0).toLocaleUpperCase() + trimmed.slice(1);
}

function lower_label(value: string): string {
  return value.trim().toLocaleLowerCase();
}

function plural_label(value: string): string {
  const lower = lower_label(value);
  if (!lower) return "items";
  if (lower.endsWith("s")) return lower;
  if (lower.endsWith("y")) return `${lower.slice(0, -1)}ies`;
  return `${lower}s`;
}

function has_trait_pattern(
  traits: XVibeInitialSemanticTraits | undefined,
  pattern: XVibeInitialSemanticPattern,
  min_confidence = 0.7,
): boolean {
  return !!traits?._patterns.some((item) =>
    item._value === pattern &&
    item._confidence >= min_confidence &&
    item._state !== "unknown"
  );
}

function concrete_trait_patterns(
  traits: XVibeInitialSemanticTraits | undefined,
): XVibeInitialSemanticPattern[] {
  return (traits?._patterns ?? [])
    .filter((item) => item._value !== "unknown" && item._confidence >= 0.7 && item._state !== "unknown")
    .map((item) => item._value);
}

function primary_trait_object(traits: XVibeInitialSemanticTraits | undefined) {
  return traits?._core_objects
    .filter((item) => item._confidence >= 0.7 && item._state !== "unknown")
    .sort((a, b) => b._confidence - a._confidence || a._id.localeCompare(b._id))[0];
}

function lifecycle_states_for_object(
  traits: XVibeInitialSemanticTraits | undefined,
  object_id: string | undefined,
): string[] {
  if (!traits || !object_id) return [];
  return traits._object_lifecycle.find((item) =>
    item._object_id === object_id &&
    item._confidence >= 0.6 &&
    item._state !== "unknown"
  )?._states ?? [];
}

function lifecycle_phrase(states: string[]): string {
  if (states.length >= 2) return `${states[0].replace(/_/gu, " ")} to ${states[1].replace(/_/gu, " ")}`;
  if (states.length === 1) return states[0].replace(/_/gu, " ");
  return "status";
}

function uses_team_or_shared_scope(input: QuestionInput): boolean {
  const traits = input._semantic_traits;
  return input._scope === "team" ||
    input._scope === "business" ||
    input._scope === "public" ||
    traits?._audience_scope._value === "team" ||
    traits?._audience_scope._value === "business" ||
    traits?._audience_scope._value === "public" ||
    traits?._collaboration_model._value === "collaborative";
}

function has_notification_relevance(input: QuestionInput): boolean {
  const traits = input._semantic_traits;
  return uses_team_or_shared_scope(input) ||
    !!traits?._automation_ai_requirements.some((item) =>
      item._value === "automation" &&
      item._confidence >= 0.7
    );
}

function trait_context(input: QuestionInput): {
  object_id?: string;
  object_label: string;
  object_lower: string;
  object_plural: string;
  lifecycle_states: string[];
  lifecycle: string;
} {
  const object = primary_trait_object(input._semantic_traits);
  const object_label = object?._label ?? "Item";
  const lifecycle_states = lifecycle_states_for_object(input._semantic_traits, object?._id);
  return {
    object_id: object?._id,
    object_label,
    object_lower: lower_label(object_label),
    object_plural: plural_label(object_label),
    lifecycle_states,
    lifecycle: lifecycle_phrase(lifecycle_states),
  };
}

function list_tracker_object_missing(input: QuestionInput): boolean {
  return has_trait_pattern(input._semantic_traits, "list_or_tracker") &&
    !primary_trait_object(input._semantic_traits) &&
    !has_fact_value(input, "core_concept", "shopping_list") &&
    !has_fact_value(input, "core_concept", "task_manager") &&
    !has_fact_value(input, "core_entities", "Shopping items") &&
    !has_fact_value(input, "core_entities", "Tasks") &&
    !has_fact_value(input, "core_entities", "Meals") &&
    !has_fact_value(input, "core_entities", "Habits");
}

function list_tracker_core_object_questions(): XVibeAdaptivePlanningQuestionCandidate[] {
  return [
    question({
      _id: "purpose_clarification",
      _semantic_key: "purpose_clarification",
      _label: "Core item",
      _description: "Clarifies the primary thing the list or tracker manages.",
      _type: "short_text",
      _question: "What should this list or tracker manage?",
      _priority: 96,
      _reason: "A list or tracker needs a concrete core object before it can be confirmed.",
      _affected_plan_sections: ["goal", "summary", "entities", "views", "flows"],
    }),
  ];
}

function normalize_profile(
  archetype: XVibeInitialPlanningArchetype,
): XVibeAdaptivePlanningQuestionProfile {
  if (archetype === "personal_list" || archetype === "nutrition") return "personal_list";
  if (archetype === "personal_utility") return "personal_utility";
  if (archetype === "game") return "game";
  if (archetype === "api") return "api";
  if (archetype === "agent") return "agent";
  if (archetype === "record_management") return "record_management";
  if (
    archetype === "business_app" ||
    archetype === "crm" ||
    archetype === "inventory" ||
    archetype === "dashboard" ||
    archetype === "playlist"
  ) {
    return "business_app";
  }
  return "ambiguous_custom";
}

function ambiguous_questions(): XVibeAdaptivePlanningQuestionCandidate[] {
  return [
    question({
      _id: "purpose_clarification",
      _label: "Purpose",
      _description: "Clarifies the app's main job before selecting a more specific plan.",
      _type: "short_text",
      _question: "What would you like this app to help you do?",
      _priority: 100,
      _reason: "The selected Custom app has no clear semantic archetype yet.",
      _affected_plan_sections: ["goal", "summary", "archetype", "scope"],
    }),
  ];
}

function personal_list_questions(input: QuestionInput): XVibeAdaptivePlanningQuestionCandidate[] {
  const shopping = has_fact_value(input, "core_concept", "shopping_list");
  const task_list = has_fact_value(input, "core_concept", "task_manager") ||
    has_fact_value(input, "core_entities", "Tasks");
  return [
    question({
      _id: "list_structure",
      _label: "List structure",
      _description: "Decides whether the first version manages one list or several named lists.",
      _type: "single_choice",
      _question: shopping
        ? "Do you want one shopping list or multiple named lists?"
        : task_list
          ? "Do you want one to-do list or multiple named lists?"
          : "Do you want one list or multiple named lists?",
      _options: [
        option("single", "One list"),
        option("multiple_named", "Multiple named lists"),
      ],
      _recommended_value: "single",
      _recommendation_reason: shopping
        ? "A single list is the simplest useful version for a personal shopping-list app."
        : task_list
          ? "A single list is the simplest useful version for a task-list app."
          : "A single list is the simplest useful first version.",
      _priority: 90,
      _reason: "List structure changes the core data model and navigation.",
      _affected_plan_sections: ["entities", "views", "flows"],
    }),
    question({
      _id: "list_item_fields",
      _label: task_list ? "Task details" : "Item details",
      _description: task_list
        ? "Selects which fields tasks need in the first version."
        : "Selects which fields list items need in the first version.",
      _type: "multiple_choice",
      _question: task_list
        ? "Which task details should the first version track?"
        : "Which item details should the first version track?",
      _options: [
        option("quantity", "Quantity"),
        option("category", "Category"),
        option("notes", "Notes"),
        option("store", "Store"),
        option("priority", "Priority"),
        option("due_date", "Due date"),
      ],
      _recommended_value: shopping ? ["Quantity", "Category"] : task_list ? ["Priority"] : ["Category"],
      _recommendation_reason: shopping
        ? "Quantity and category are useful without making the list complex."
        : task_list
          ? "Priority is useful for a to-do list without making the task model complex."
          : "Category is useful for organizing list items.",
      _priority: 82,
      _reason: "Item fields affect the first entity schema and input flow.",
      _affected_plan_sections: ["entities", "views", "flows"],
    }),
    question({
      _id: "completed_item_behavior",
      _label: "Completed items",
      _description: "Controls what happens after a list item is completed.",
      _type: "single_choice",
      _question: task_list
        ? "What should happen to completed tasks?"
        : "What should happen to completed items?",
      _options: [
        option("retain_completed", "Keep them visible"),
        option("hide_completed", "Hide them"),
        option("separate_completed", "Move them to a separate history view"),
      ],
      _recommended_value: "hide_completed",
      _recommendation_reason: "Hiding completed items keeps the active list focused.",
      _priority: 70,
      _reason: "Completion behavior affects the core list workflow.",
      _affected_plan_sections: ["views", "flows"],
    }),
    question({
      _id: "sync_behavior",
      _semantic_key: "sync_requirement",
      _label: "Sync behavior",
      _description: "Decides whether this starts local-only or needs cross-device/shared synchronization.",
      _type: "single_choice",
      _question: "Should this start local-only or sync across devices?",
      _options: [
        option("local_only", "Local only"),
        option("cross_device", "Sync across my devices"),
        option("shared", "Shared with others"),
      ],
      _recommended_value: "local_only",
      _recommendation_reason: "Local-only is lower-risk unless sharing or sync was explicitly requested.",
      _priority: 55,
      _reason: "Synchronization affects implementation complexity, but can usually follow the first product decisions.",
      _affected_plan_sections: ["capabilities", "flows"],
      _required: false,
      _skippable: true,
    }),
  ];
}

function personal_utility_questions(): XVibeAdaptivePlanningQuestionCandidate[] {
  return [
    question({
      _id: "tracking_unit",
      _semantic_key: "core_entities",
      _label: "Tracking unit",
      _description: "Defines the main thing the utility records.",
      _type: "short_text",
      _question: "What should each entry track?",
      _priority: 92,
      _reason: "The tracked entry shape drives the first entity and input flow.",
      _affected_plan_sections: ["entities", "flows"],
    }),
    question({
      _id: "review_cycle",
      _label: "Review cycle",
      _description: "Defines how the user reviews progress.",
      _type: "single_choice",
      _question: "How often should progress be reviewed?",
      _options: [
        option("daily", "Daily"),
        option("weekly", "Weekly"),
        option("monthly", "Monthly"),
        option("as_needed", "Only when opened"),
      ],
      _recommended_value: "daily",
      _recommendation_reason: "Daily review fits most habit and personal tracking utilities.",
      _priority: 72,
      _reason: "Review cadence affects views and reminders.",
      _affected_plan_sections: ["views", "flows"],
    }),
    question({
      _id: "reminder_behavior",
      _label: "Reminders",
      _description: "Decides whether reminders are part of the first version.",
      _type: "single_choice",
      _question: "Should the first version include reminders?",
      _options: [
        option("none", "No reminders"),
        option("optional", "Optional reminders"),
        option("required", "Required reminders"),
      ],
      _recommended_value: "optional",
      _recommendation_reason: "Optional reminders support habit tracking without requiring notification setup immediately.",
      _priority: 58,
      _reason: "Reminders affect notification capability and the entry workflow.",
      _affected_plan_sections: ["capabilities", "flows"],
    }),
  ];
}

function business_questions(): XVibeAdaptivePlanningQuestionCandidate[] {
  return [
    question({
      _id: "primary_user",
      _label: "Primary roles",
      _description: "Identifies who uses the app most often.",
      _type: "multiple_choice",
      _question: "Which roles need the first version most?",
      _options: [
        option("sales", "Sales"),
        option("managers", "Managers"),
        option("support", "Support"),
        option("customers", "Customers"),
        option("operations", "Operations"),
        option("organization", "Organization"),
      ],
      _priority: 92,
      _reason: "Primary roles drive permissions, navigation, and workflows.",
      _affected_plan_sections: ["scope", "views", "authentication"],
    }),
    question({
      _id: "core_entities",
      _label: "Core records",
      _description: "Chooses the business records managed in V1.",
      _type: "multiple_choice",
      _question: "Which core records should the first version manage?",
      _options: [
        option("customers", "Customers"),
        option("contacts", "Contacts"),
        option("tasks", "Tasks"),
        option("orders", "Orders"),
        option("requests", "Requests"),
      ],
      _priority: 88,
      _reason: "Core records drive the data model and main views.",
      _affected_plan_sections: ["entities", "views", "flows"],
    }),
    question({
      _id: "first_workflow",
      _label: "First workflow",
      _description: "Identifies the first operational workflow to build.",
      _type: "single_choice",
      _question: "What is the first workflow this app must support?",
      _options: [
        option("create_record", "Create record"),
        option("review_queue", "Review queue"),
        option("assign_owner", "Assign owner"),
        option("update_status", "Update status"),
        option("follow_up", "Follow up"),
      ],
      _priority: 82,
      _reason: "The first workflow defines the minimum useful application path.",
      _affected_plan_sections: ["flows", "views"],
    }),
    question({
      _id: "authentication",
      _label: "Authentication",
      _description: "Decides whether the first version needs login or role-based access.",
      _type: "multiple_choice",
      _question: "What access control does the first version need?",
      _options: [
        option("no", "No"),
        option("staff_login", "Staff login"),
        option("role_based_access", "Role-based access"),
        option("customer_login", "Customer login"),
        option("google_login", "Google login"),
      ],
      _recommended_value: "staff_login",
      _recommendation_reason: "Business apps usually need staff login once shared across a team.",
      _priority: 68,
      _reason: "Authentication materially affects implementation when multiple roles are involved.",
      _affected_plan_sections: ["capabilities", "modules"],
    }),
    question({
      _id: "reporting_capabilities",
      _label: "Reporting",
      _description: "Optional V1 reporting capability.",
      _type: "multiple_choice",
      _question: "Which reporting output matters for V1?",
      _options: [
        option("none", "None"),
        option("dashboard", "Dashboard"),
        option("charts", "Charts"),
        option("export_pdf", "Export PDF"),
        option("export_excel", "Export Excel"),
      ],
      _required: false,
      _priority: 38,
      _reason: "Reporting is useful but usually lower priority than records and workflows.",
      _affected_plan_sections: ["views", "capabilities"],
      _skippable: true,
    }),
  ];
}

function record_management_questions(): XVibeAdaptivePlanningQuestionCandidate[] {
  return [
    question({
      _id: "core_entities",
      _label: "Managed records",
      _description: "Chooses the queue records managed by the first version.",
      _type: "multiple_choice",
      _question: "Which records should this app manage first?",
      _options: [
        option("support_tickets", "Support tickets"),
        option("requests", "Requests"),
        option("tasks", "Tasks"),
        option("cases", "Cases"),
        option("records", "Records"),
      ],
      _priority: 90,
      _reason: "The managed record type drives the schema and queue view.",
      _affected_plan_sections: ["entities", "views"],
    }),
    question({
      _id: "record_lifecycle",
      _label: "Record lifecycle",
      _description: "Defines the main statuses records move through.",
      _type: "multiple_choice",
      _question: "Which statuses should records move through?",
      _options: [
        option("new", "New"),
        option("in_progress", "In progress"),
        option("waiting", "Waiting"),
        option("resolved", "Resolved"),
        option("closed", "Closed"),
      ],
      _priority: 84,
      _reason: "Status lifecycle affects schema, filters, and workflow logic.",
      _affected_plan_sections: ["entities", "views", "flows"],
    }),
    question({
      _id: "assignment_model",
      _label: "Assignment",
      _description: "Determines whether records need owners.",
      _type: "single_choice",
      _question: "Should records be assigned to owners?",
      _options: [
        option("no_assignment", "No assignment"),
        option("single_owner", "Single owner"),
        option("team_queue", "Team queue"),
      ],
      _recommended_value: "team_queue",
      _recommendation_reason: "A team queue fits support-ticket management while keeping ownership flexible.",
      _priority: 76,
      _reason: "Assignment changes the data model and queue workflow.",
      _affected_plan_sections: ["entities", "flows"],
    }),
  ];
}

function game_questions(): XVibeAdaptivePlanningQuestionCandidate[] {
  return [
    question({
      _id: "game_mode",
      _label: "Game mode",
      _description: "Chooses whether the first game loop is solo or multiplayer.",
      _type: "single_choice",
      _question: "Should the first version be single-player or multiplayer?",
      _options: [
        option("single_player", "Single-player"),
        option("multiplayer", "Multiplayer"),
      ],
      _priority: 90,
      _reason: "Player mode changes state, turn flow, and scoring.",
      _affected_plan_sections: ["flows", "entities"],
    }),
    question({
      _id: "game_objective",
      _label: "Objective",
      _description: "Defines the player's core objective.",
      _type: "short_text",
      _question: "What is the main objective of the game?",
      _priority: 84,
      _reason: "The objective defines the first playable loop.",
      _affected_plan_sections: ["flows", "views"],
    }),
    question({
      _id: "scoring_model",
      _label: "Scoring",
      _description: "Determines how progress or winning is measured.",
      _type: "single_choice",
      _question: "How should scoring work?",
      _options: [
        option("points", "Points"),
        option("round_winner", "Round winner"),
        option("levels", "Levels"),
        option("no_score", "No score"),
      ],
      _recommended_value: "points",
      _recommendation_reason: "Points are simple and work for most trivia or quiz games.",
      _priority: 74,
      _reason: "Scoring affects gameplay state and feedback.",
      _affected_plan_sections: ["entities", "flows", "views"],
    }),
  ];
}

function api_questions(): XVibeAdaptivePlanningQuestionCandidate[] {
  return [
    question({
      _id: "workflow_concepts",
      _label: "Incoming work",
      _description: "Identifies the event or operation the backend handles.",
      _type: "multiple_choice",
      _question: "What incoming work should the service handle first?",
      _options: [
        option("receive_webhook", "Receive webhooks"),
        option("process_uploaded_files", "Process uploaded files"),
        option("create_records", "Create records"),
        option("return_status", "Return status"),
      ],
      _priority: 92,
      _reason: "Incoming work defines the API contract and first flow.",
      _affected_plan_sections: ["flows", "modules"],
    }),
    question({
      _id: "payload_format",
      _label: "Data format",
      _description: "Selects the primary input format.",
      _type: "single_choice",
      _question: "What data format should the first endpoint accept?",
      _options: [
        option("structured_data", "Structured data"),
        option("multipart", "File upload"),
        option("form_data", "Form data"),
      ],
      _recommended_value: "structured_data",
      _recommendation_reason: "Structured data is the simplest default for API payloads unless file upload is required.",
      _priority: 78,
      _reason: "Payload format affects request validation and processing.",
      _affected_plan_sections: ["flows", "modules"],
    }),
    question({
      _id: "authentication",
      _label: "API security",
      _description: "Chooses the API authentication model.",
      _type: "multiple_choice",
      _question: "How should the API be protected?",
      _options: [
        option("no", "No"),
        option("api_key", "API key"),
        option("oauth", "OAuth"),
        option("service_token", "Service token"),
        option("google_login", "Google login"),
      ],
      _recommended_value: "api_key",
      _recommendation_reason: "API keys are a simple first security layer for backend services.",
      _priority: 66,
      _reason: "Authentication affects API access and request validation.",
      _affected_plan_sections: ["capabilities", "modules"],
    }),
    question({
      _id: "response_behavior",
      _label: "Response behavior",
      _description: "Determines whether work is synchronous or queued.",
      _type: "single_choice",
      _question: "Should the API return the result immediately or queue the work?",
      _options: [
        option("immediate_result", "Return result immediately"),
        option("queued_job", "Queue work and return job status"),
      ],
      _priority: 62,
      _reason: "Response behavior affects flow design and persistence needs.",
      _affected_plan_sections: ["flows", "modules"],
    }),
  ];
}

function agent_questions(): XVibeAdaptivePlanningQuestionCandidate[] {
  return [
    question({
      _id: "primary_user",
      _label: "Target user",
      _description: "Identifies who the assistant or agent helps.",
      _type: "multiple_choice",
      _question: "Who should the assistant help first?",
      _options: [
        option("self", "Self"),
        option("team", "Team"),
        option("support", "Support"),
        option("users", "Users"),
        option("customers", "Customers"),
      ],
      _priority: 90,
      _reason: "Target users drive the assistant's tone, tools, and escalation path.",
      _affected_plan_sections: ["scope", "flows"],
    }),
    question({
      _id: "agent_primary_task",
      _semantic_key: "workflow_concepts",
      _label: "Primary task",
      _description: "Defines the assistant's first job.",
      _type: "short_text",
      _question: "What primary task should the assistant handle first?",
      _priority: 88,
      _reason: "The primary task defines prompt behavior and first workflow.",
      _affected_plan_sections: ["flows", "capabilities"],
    }),
    question({
      _id: "allowed_actions",
      _label: "Allowed actions",
      _description: "Sets boundaries for what the agent may do.",
      _type: "multiple_choice",
      _question: "What actions should the agent be allowed to take?",
      _options: [
        option("answer_questions", "Answer questions"),
        option("create_tasks", "Create tasks"),
        option("send_messages", "Send messages"),
        option("escalate", "Escalate to a person"),
      ],
      _priority: 80,
      _reason: "Allowed actions define autonomy and safety boundaries.",
      _affected_plan_sections: ["flows", "capabilities"],
    }),
    question({
      _id: "autonomy_boundaries",
      _label: "Autonomy",
      _description: "Determines whether the agent needs approval before actions.",
      _type: "single_choice",
      _question: "Should the agent ask for approval before taking actions?",
      _options: [
        option("always_ask", "Always ask"),
        option("important_actions", "Only important actions"),
        option("never_ask", "No approval needed"),
      ],
      _recommended_value: "important_actions",
      _recommendation_reason: "Approval for important actions keeps early agents useful without being risky.",
      _priority: 76,
      _reason: "Autonomy affects execution boundaries and user trust.",
      _affected_plan_sections: ["flows", "capabilities"],
    }),
  ];
}

function trait_list_or_tracker_questions(
  input: QuestionInput,
): XVibeAdaptivePlanningQuestionCandidate[] {
  const context = trait_context(input);
  const questions = [
    ...(input._scope === "unknown"
      ? [
        question({
          _id: "primary_user",
          _semantic_key: "scope",
          _label: "Scope",
          _description: `Identifies who will use the ${context.object_lower} tracker first.`,
          _type: "single_choice",
          _question: `Who is this ${context.object_lower} tracker for?`,
          _options: [
            option("personal", "Just me"),
            option("team", "My team"),
            option("business", "My organization"),
            option("public", "Public users"),
          ],
          _recommended_value: "personal",
          _recommendation_reason: "A personal scope is the simplest useful first version unless sharing is required.",
          _priority: 91,
          _reason: "Scope affects persistence, sharing, and authentication expectations.",
          _affected_plan_sections: ["scope", "facts"],
        }),
      ]
      : []),
    question({
      _id: "list_structure",
      _label: "List structure",
      _description: "Decides whether the first version manages one collection or several named collections.",
      _type: "single_choice",
      _question: `Do you want one ${context.object_lower.replace(/\s+item$/u, "") || "list"} list or multiple named lists?`,
      _options: [
        option("single", "One list"),
        option("multiple_named", "Multiple named lists"),
      ],
      _recommended_value: "single",
      _recommendation_reason: "A single collection is the simplest useful first version.",
      _priority: 88,
      _reason: "Collection structure changes the core data model and navigation.",
      _affected_plan_sections: ["entities", "views", "flows"],
    }),
    question({
      _id: "list_item_fields",
      _label: `${title_case(context.object_lower)} details`,
      _description: `Selects which fields ${context.object_plural} need in the first version.`,
      _type: "multiple_choice",
      _question: `Which ${context.object_lower} details should the first version track?`,
      _options: [
        option("name", "Name"),
        option("category", "Category"),
        option("notes", "Notes"),
        option("quantity", "Quantity"),
        option("priority", "Priority"),
        option("due_date", "Due date"),
        option("date", "Date"),
        option("amount", "Amount"),
        option("recurrence", "Recurrence"),
      ],
      _recommended_value: ["Category"],
      _recommendation_reason: `${title_case(context.object_lower)} category is useful without making the first version complex.`,
      _priority: 83,
      _reason: "Item fields affect the first entity schema and input flow.",
      _affected_plan_sections: ["entities", "views", "flows"],
    }),
    ...(context.lifecycle_states.length >= 2
      ? [
        question({
          _id: "completed_item_behavior",
          _label: `${title_case(context.object_lower)} lifecycle`,
          _description: `Controls ${context.lifecycle} behavior for ${context.object_plural}.`,
          _type: "single_choice",
          _question: `What should happen when a ${context.object_lower} moves from ${context.lifecycle}?`,
          _options: [
            option("retain_completed", "Keep it visible"),
            option("hide_completed", "Hide it from the active list"),
            option("separate_completed", "Move it to a separate history view"),
          ],
          _recommended_value: "hide_completed",
          _recommendation_reason: "Keeping finished items out of the active list keeps the first workflow focused.",
          _priority: 76,
          _reason: "Lifecycle behavior affects the core list workflow.",
          _affected_plan_sections: ["views", "flows"],
        }),
      ]
      : []),
    question({
      _id: "history_behavior",
      _label: "History",
      _description: `Decides whether completed ${context.object_plural} need history in V1.`,
      _type: "single_choice",
      _question: `Should the first version keep ${context.object_lower} history?`,
      _options: [
        option("none", "No history"),
        option("recent", "Recent history"),
        option("full", "Full history"),
      ],
      _recommended_value: "recent",
      _recommendation_reason: "Recent history supports review without making history the first screen.",
      _priority: 52,
      _reason: "History changes persistence and secondary views.",
      _affected_plan_sections: ["views", "entities"],
      _required: false,
      _skippable: true,
    }),
  ];

  if (uses_team_or_shared_scope(input)) {
    questions.push(question({
      _id: "sync_behavior",
      _semantic_key: "sync_requirement",
      _label: "Sync behavior",
      _description: "Decides whether the app needs cross-device or shared synchronization.",
      _type: "single_choice",
      _question: "Should this start local-only, sync across devices, or be shared with others?",
      _options: [
        option("local_only", "Local only"),
        option("cross_device", "Sync across my devices"),
        option("shared", "Shared with others"),
      ],
      _recommended_value: "shared",
      _recommendation_reason: "Shared scope usually needs synchronization, but the first version can still be scoped deliberately.",
      _priority: 56,
      _reason: "Synchronization affects implementation complexity when sharing is part of the product.",
      _affected_plan_sections: ["capabilities", "flows"],
      _required: false,
      _skippable: true,
    }));
  }

  return questions;
}

function trait_crud_or_record_management_questions(
  input: QuestionInput,
): XVibeAdaptivePlanningQuestionCandidate[] {
  const context = trait_context(input);
  const questions = [
    question({
      _id: "record_fields",
      _label: `${title_case(context.object_lower)} fields`,
      _description: `Defines the core fields for ${context.object_plural}.`,
      _type: "multiple_choice",
      _question: `Which ${context.object_lower} details should the first version store?`,
      _options: [
        option("name", "Name"),
        option("status", "Status"),
        option("category", "Category"),
        option("owner", "Owner"),
        option("notes", "Notes"),
        option("date", "Date"),
        option("amount", "Amount"),
      ],
      _recommended_value: ["Status", "Category"],
      _recommendation_reason: "Status and category make records useful without over-scoping V1.",
      _priority: 86,
      _reason: "Record fields drive the entity schema and create/update forms.",
      _affected_plan_sections: ["entities", "views", "flows"],
    }),
    question({
      _id: "record_lifecycle",
      _label: `${title_case(context.object_lower)} lifecycle`,
      _description: `Defines the main ${context.object_lower} lifecycle states.`,
      _type: "multiple_choice",
      _question: context.lifecycle_states.length >= 2
        ? `Which ${context.object_lower} statuses should the first version support after ${context.lifecycle}?`
        : `Which statuses should ${context.object_plural} move through?`,
      _options: [
        option("new", "New"),
        option("active", "Active"),
        option("in_progress", "In progress"),
        option("waiting", "Waiting"),
        option("resolved", "Resolved"),
        option("archived", "Archived"),
      ],
      _priority: 83,
      _reason: "Lifecycle affects schema, filters, and workflow logic.",
      _affected_plan_sections: ["entities", "views", "flows"],
    }),
    question({
      _id: "first_workflow",
      _label: "Create/update workflow",
      _description: `Identifies the first create or update path for ${context.object_plural}.`,
      _type: "single_choice",
      _question: `What is the main ${context.object_lower} create/update workflow?`,
      _options: [
        option("create_record", "Create record"),
        option("quick_add", "Quick add"),
        option("edit_details", "Edit details"),
        option("update_status", "Update status"),
        option("review_history", "Review history"),
      ],
      _priority: 80,
      _reason: "The first workflow defines the minimum useful record-management path.",
      _affected_plan_sections: ["flows", "views"],
    }),
  ];

  if (uses_team_or_shared_scope(input)) {
    questions.push(
      question({
        _id: "assignment_model",
        _label: "Assignment",
        _description: `Determines whether ${context.object_plural} need owners.`,
        _type: "single_choice",
        _question: `Should ${context.object_plural} be assigned to owners?`,
        _options: [
          option("no_assignment", "No assignment"),
          option("single_owner", "Single owner"),
          option("team_queue", "Team queue"),
        ],
        _recommended_value: "single_owner",
        _recommendation_reason: "Ownership is useful for shared record management.",
        _priority: 78,
        _reason: "Assignment changes the data model and workflow.",
        _affected_plan_sections: ["entities", "flows"],
      }),
      question({
        _id: "authentication",
        _label: "Authentication",
        _description: "Decides whether shared record management needs login or roles.",
        _type: "multiple_choice",
        _question: "What access control does the first version need?",
        _options: [
          option("no", "No"),
          option("personal_login", "Personal login"),
          option("team_login", "Team login"),
          option("role_based_access", "Role-based access"),
          option("google_login", "Google login"),
        ],
        _recommended_value: "team_login",
        _recommendation_reason: "Team login is the smallest useful shared access model.",
        _priority: 58,
        _reason: "Authentication matters when records are shared across users.",
        _affected_plan_sections: ["capabilities", "modules"],
      }),
    );
  }

  return questions;
}

function trait_workflow_questions(input: QuestionInput): XVibeAdaptivePlanningQuestionCandidate[] {
  const context = trait_context(input);
  const questions = [
    question({
      _id: "record_lifecycle",
      _label: `${title_case(context.object_lower)} status`,
      _description: `Defines lifecycle states for ${context.object_plural}.`,
      _type: "multiple_choice",
      _question: context.lifecycle_states.length >= 2
        ? `Which ${context.object_lower} statuses should the workflow include after ${context.lifecycle}?`
        : `Which lifecycle states should this workflow include?`,
      _options: [
        option("open", "Open"),
        option("in_progress", "In progress"),
        option("blocked", "Blocked"),
        option("approved", "Approved"),
        option("resolved", "Resolved"),
        option("closed", "Closed"),
      ],
      _priority: 91,
      _reason: "Workflow states define schema, filters, and transitions.",
      _affected_plan_sections: ["entities", "views", "flows"],
    }),
    question({
      _id: "workflow_transitions",
      _label: "Transitions",
      _description: "Defines allowed status changes.",
      _type: "multiple_choice",
      _question: `Which ${context.object_lower} transitions should be allowed?`,
      _options: [
        option("create_open", "Create as open"),
        option("start_progress", "Start progress"),
        option("assign_owner", "Assign owner"),
        option("approve", "Approve"),
        option("resolve", "Resolve"),
        option("reopen", "Reopen"),
      ],
      _priority: 79,
      _reason: "Transitions define workflow behavior beyond static statuses.",
      _affected_plan_sections: ["flows"],
    }),
  ];

  if (uses_team_or_shared_scope(input)) {
    questions.push(question({
      _id: "assignment_model",
      _label: "Assignment",
      _description: `Determines whether ${context.object_plural} need assignees.`,
      _type: "single_choice",
      _question: `Should ${context.object_plural} be assigned to a person or team?`,
      _options: [
        option("no_assignment", "No assignment"),
        option("single_owner", "Single owner"),
        option("team_queue", "Team queue"),
      ],
      _recommended_value: "team_queue",
      _recommendation_reason: "A team queue supports triage without forcing one owner immediately.",
      _priority: 82,
      _reason: "Assignment affects workflow ownership and filters.",
      _affected_plan_sections: ["entities", "flows"],
    }));
  }

  questions.push(question({
    _id: "approval_behavior",
    _label: "Approvals",
    _description: "Optional approval behavior for workflows.",
    _type: "single_choice",
    _question: "Does this workflow need approval steps in the first version?",
    _options: [
      option("none", "No approvals"),
      option("simple_approval", "Simple approval"),
      option("multi_step", "Multi-step approval"),
    ],
    _recommended_value: "none",
    _recommendation_reason: "Skipping approvals keeps the first workflow focused unless approval was explicit.",
    _priority: 48,
    _reason: "Approvals add workflow complexity and permissions.",
    _affected_plan_sections: ["flows", "capabilities"],
    _required: false,
    _skippable: true,
  }));

  if (has_notification_relevance(input)) {
    questions.push(question({
      _id: "notification_capabilities",
      _label: "Notifications",
      _description: "Decides whether workflow changes notify users.",
      _type: "multiple_choice",
      _question: "Which workflow notifications matter in V1?",
      _options: [
        option("none", "None"),
        option("assignment", "Assignment"),
        option("status_change", "Status changes"),
        option("approval_needed", "Approval needed"),
      ],
      _priority: 50,
      _reason: "Notifications are relevant when workflow ownership or automation is part of the product.",
      _affected_plan_sections: ["capabilities", "flows"],
      _required: false,
      _skippable: true,
    }));
  }

  return questions;
}

function trait_scheduling_questions(input: QuestionInput): XVibeAdaptivePlanningQuestionCandidate[] {
  const context = trait_context(input);
  return [
    question({
      _id: "scheduled_object",
      _label: "Scheduled object",
      _description: "Defines what is being scheduled.",
      _type: "short_text",
      _question: `What ${context.object_lower} or event should users schedule?`,
      _priority: 92,
      _reason: "The scheduled object drives the schema and main calendar workflow.",
      _affected_plan_sections: ["entities", "views", "flows"],
    }),
    question({
      _id: "time_model",
      _label: "Time model",
      _description: "Selects how date and time are represented.",
      _type: "single_choice",
      _question: "How should scheduling time work?",
      _options: [
        option("fixed_start", "Fixed start time"),
        option("start_end", "Start and end time"),
        option("all_day", "All-day item"),
        option("recurring", "Recurring schedule"),
      ],
      _priority: 88,
      _reason: "Time model affects validation, calendar views, and conflict checks.",
      _affected_plan_sections: ["entities", "views", "flows"],
    }),
    question({
      _id: "participants",
      _label: "Participants",
      _description: "Defines who takes part in scheduled items.",
      _type: "multiple_choice",
      _question: `Who participates in each ${context.object_lower}?`,
      _options: [
        option("owner", "Owner"),
        option("customer", "Customer"),
        option("staff", "Staff"),
        option("team", "Team"),
        option("guest", "Guest"),
      ],
      _priority: 84,
      _reason: "Participants affect fields, access, and notifications.",
      _affected_plan_sections: ["entities", "views", "authentication"],
    }),
    question({
      _id: "availability_conflicts",
      _label: "Availability",
      _description: "Decides whether V1 checks availability or conflicts.",
      _type: "single_choice",
      _question: "Should the first version check availability or scheduling conflicts?",
      _options: [
        option("none", "No conflict checks"),
        option("basic_conflicts", "Basic conflict checks"),
        option("availability_slots", "Availability slots"),
      ],
      _priority: 76,
      _reason: "Conflict handling materially changes scheduling behavior.",
      _affected_plan_sections: ["flows", "entities"],
    }),
    question({
      _id: "cancellation_rescheduling",
      _label: "Cancellation",
      _description: `Controls ${context.object_lower} cancellation and rescheduling behavior.`,
      _type: "single_choice",
      _question: `Should users be able to cancel or reschedule an ${context.object_lower}?`,
      _options: [
        option("cancel_only", "Cancel only"),
        option("reschedule_only", "Reschedule only"),
        option("cancel_and_reschedule", "Cancel and reschedule"),
      ],
      _priority: 68,
      _reason: "Cancellation and rescheduling define important scheduling transitions.",
      _affected_plan_sections: ["flows"],
    }),
    question({
      _id: "reminder_behavior",
      _label: "Reminders",
      _description: "Optional reminders for scheduled items.",
      _type: "single_choice",
      _question: "Should scheduled items include reminders?",
      _options: [
        option("none", "No reminders"),
        option("optional", "Optional reminders"),
        option("required", "Required reminders"),
      ],
      _recommended_value: "optional",
      _recommendation_reason: "Optional reminders support scheduling without requiring notification setup immediately.",
      _priority: 54,
      _reason: "Reminders affect notification capability and timing logic.",
      _affected_plan_sections: ["capabilities", "flows"],
      _required: false,
      _skippable: true,
    }),
  ];
}

function trait_catalog_or_content_questions(input: QuestionInput): XVibeAdaptivePlanningQuestionCandidate[] {
  const context = trait_context(input);
  return [
    question({
      _id: "content_metadata",
      _label: `${title_case(context.object_lower)} metadata`,
      _description: `Defines metadata for ${context.object_plural}.`,
      _type: "multiple_choice",
      _question: `Which ${context.object_lower} metadata should the first version store?`,
      _options: [
        option("title", "Title"),
        option("description", "Description"),
        option("category", "Category"),
        option("tags", "Tags"),
        option("status", "Status"),
        option("source", "Source"),
      ],
      _recommended_value: ["Category", "Status"],
      _recommendation_reason: "Category and status support browsing without making content entry heavy.",
      _priority: 88,
      _reason: "Content metadata drives the schema, list view, and detail view.",
      _affected_plan_sections: ["entities", "views"],
    }),
    question({
      _id: "browse_detail_behavior",
      _label: "Browse and detail",
      _description: "Defines list browsing and detail behavior.",
      _type: "single_choice",
      _question: `How should users browse and open ${context.object_plural}?`,
      _options: [
        option("list_only", "List only"),
        option("list_and_detail", "List and detail view"),
        option("grouped_browse", "Grouped browse"),
      ],
      _recommended_value: "list_and_detail",
      _recommendation_reason: "A list plus detail view is the smallest useful catalog shape.",
      _priority: 82,
      _reason: "Browse/detail behavior determines the first views.",
      _affected_plan_sections: ["views"],
    }),
    question({
      _id: "categorization",
      _label: "Categories",
      _description: `Decides how ${context.object_plural} are categorized.`,
      _type: "multiple_choice",
      _question: `Which categories or grouping should ${context.object_plural} use?`,
      _options: [
        option("manual_categories", "Manual categories"),
        option("tags", "Tags"),
        option("status", "Status"),
        option("favorites", "Favorites"),
      ],
      _priority: 76,
      _reason: "Categories affect schema, filters, and navigation.",
      _affected_plan_sections: ["entities", "views"],
    }),
    question({
      _id: "search_filter",
      _label: "Search and filter",
      _description: "Chooses search and filtering behavior.",
      _type: "multiple_choice",
      _question: `How should users search or filter ${context.object_plural}?`,
      _options: [
        option("none", "No search"),
        option("text_search", "Text search"),
        option("category_filter", "Category filter"),
        option("status_filter", "Status filter"),
      ],
      _priority: 72,
      _reason: "Search and filters affect list behavior and indexes.",
      _affected_plan_sections: ["views", "entities"],
      _required: false,
      _skippable: true,
    }),
    question({
      _id: "favorites_or_status",
      _label: "Favorites or status",
      _description: `Decides whether ${context.object_plural} need favorites or status tracking.`,
      _type: "single_choice",
      _question: `Should ${context.object_plural} have favorites or status in V1?`,
      _options: [
        option("none", "No"),
        option("favorites", "Favorites"),
        option("status", "Status"),
        option("both", "Favorites and status"),
      ],
      _recommended_value: "status",
      _recommendation_reason: "Status is often enough for early catalog workflows unless favorites are explicit.",
      _priority: 64,
      _reason: "Favorites and status add useful secondary behavior without implying list completion.",
      _affected_plan_sections: ["entities", "views", "flows"],
    }),
  ];
}

function trait_dashboard_or_monitoring_questions(input: QuestionInput): XVibeAdaptivePlanningQuestionCandidate[] {
  const context = trait_context(input);
  return [
    question({
      _id: "monitored_data",
      _label: "Monitored data",
      _description: "Defines the data shown in the dashboard.",
      _type: "short_text",
      _question: `What ${context.object_lower === "item" ? "data" : context.object_plural} should the dashboard monitor?`,
      _priority: 90,
      _reason: "Monitored data defines the dashboard schema and integrations.",
      _affected_plan_sections: ["entities", "views"],
    }),
    question({
      _id: "key_indicators",
      _label: "Key indicators",
      _description: "Selects the primary dashboard indicators.",
      _type: "multiple_choice",
      _question: "Which indicators matter most in V1?",
      _options: [
        option("counts", "Counts"),
        option("status", "Status"),
        option("trend", "Trend"),
        option("exceptions", "Exceptions"),
        option("health", "Health"),
      ],
      _priority: 84,
      _reason: "Key indicators determine the first dashboard layout.",
      _affected_plan_sections: ["views", "entities"],
    }),
    question({
      _id: "refresh_behavior",
      _label: "Refresh behavior",
      _description: "Defines how dashboard data refreshes.",
      _type: "single_choice",
      _question: "How should dashboard data refresh?",
      _options: [
        option("manual", "Manual refresh"),
        option("on_open", "Refresh when opened"),
        option("scheduled", "Scheduled refresh"),
        option("realtime", "Real time"),
      ],
      _recommended_value: "on_open",
      _recommendation_reason: "Refreshing when opened is simple and reliable for V1.",
      _priority: 72,
      _reason: "Refresh behavior affects runtime operations and persistence.",
      _affected_plan_sections: ["views", "modules", "flows"],
    }),
    question({
      _id: "alert_behavior",
      _label: "Alerts",
      _description: "Optional alert behavior for monitored data.",
      _type: "single_choice",
      _question: "Should the first version include alerts?",
      _options: [
        option("none", "No alerts"),
        option("threshold", "Threshold alerts"),
        option("status_change", "Status-change alerts"),
      ],
      _recommended_value: "none",
      _recommendation_reason: "Alerts can follow once monitored data and indicators are stable.",
      _priority: 58,
      _reason: "Alerts add notification and rule complexity.",
      _affected_plan_sections: ["capabilities", "flows"],
      _required: false,
      _skippable: true,
    }),
    question({
      _id: "drill_down_behavior",
      _label: "Drill-down",
      _description: "Defines whether dashboard indicators open detail views.",
      _type: "single_choice",
      _question: "Should dashboard indicators open detail or drill-down views?",
      _options: [
        option("none", "No drill-down"),
        option("detail_view", "Detail view"),
        option("filtered_list", "Filtered list"),
      ],
      _priority: 54,
      _reason: "Drill-down behavior affects navigation and secondary views.",
      _affected_plan_sections: ["views"],
      _required: false,
      _skippable: true,
    }),
  ];
}

function can_use_trait_questions(input: QuestionInput): boolean {
  const traits = input._semantic_traits;
  if (!traits) return false;
  const patterns = concrete_trait_patterns(traits);
  if (patterns.length === 0) return false;
  if (traits._compatibility._relationship === "unresolved") {
    return patterns.length > 0 &&
      (traits._domain._confidence >= 0.5 || (traits._core_objects ?? []).length > 0);
  }
  return true;
}

function should_preserve_dedicated_profile(input: QuestionInput, profile: XVibeAdaptivePlanningQuestionProfile): boolean {
  const object_id = primary_trait_object(input._semantic_traits)?._id;
  if (profile === "game" || profile === "api" || profile === "agent") return true;
  if (profile === "business_app") return true;
  return profile === "personal_list" && (object_id === "shopping_item" || object_id === "task");
}

function trait_questions_for_pattern(
  pattern: XVibeInitialSemanticPattern,
  input: QuestionInput,
): XVibeAdaptivePlanningQuestionCandidate[] {
  if (pattern === "list_or_tracker") {
    return list_tracker_object_missing(input)
      ? list_tracker_core_object_questions()
      : trait_list_or_tracker_questions(input);
  }
  if (pattern === "crud_or_record_management") return trait_crud_or_record_management_questions(input);
  if (pattern === "workflow") return trait_workflow_questions(input);
  if (pattern === "scheduling") return trait_scheduling_questions(input);
  if (pattern === "catalog_or_content") return trait_catalog_or_content_questions(input);
  if (pattern === "dashboard_or_monitoring") return trait_dashboard_or_monitoring_questions(input);
  return [];
}

function trait_questions(
  input: QuestionInput,
  profile: XVibeAdaptivePlanningQuestionProfile,
): XVibeAdaptivePlanningQuestionCandidate[] {
  if (!can_use_trait_questions(input)) return [];
  if (should_preserve_dedicated_profile(input, profile)) return [];
  const object_id = primary_trait_object(input._semantic_traits)?._id;
  let patterns = concrete_trait_patterns(input._semantic_traits);
  if (profile === "record_management" && object_id === "issue" && !patterns.includes("workflow")) {
    patterns = patterns.filter((pattern) => pattern !== "crud_or_record_management");
  }
  const candidates = patterns.flatMap((pattern) => trait_questions_for_pattern(pattern, input));
  if (profile !== "personal_utility") return candidates;
  return candidates.map((candidate) => ({
    ...candidate,
    _priority: Math.min(candidate._priority, 66),
  }));
}

function profile_questions(
  profile: XVibeAdaptivePlanningQuestionProfile,
  input: QuestionInput,
): XVibeAdaptivePlanningQuestionCandidate[] {
  if (profile === "ambiguous_custom") return ambiguous_questions();
  if (profile === "personal_list") {
    return list_tracker_object_missing(input)
      ? list_tracker_core_object_questions()
      : personal_list_questions(input);
  }
  if (profile === "personal_utility") return personal_utility_questions();
  if (profile === "record_management") return record_management_questions();
  if (profile === "game") return game_questions();
  if (profile === "api") return api_questions();
  if (profile === "agent") return agent_questions();
  return business_questions();
}

function question_is_answered(
  input: QuestionInput,
  question: XVibeAdaptivePlanningQuestionCandidate,
): boolean {
  const status = get_xvibe_initial_planning_question_answer_status({
    _question_id: question._semantic_key,
    _answers: input._answers,
    _facts: input._facts,
    _min_inferred_confidence: 0.68,
  });
  if (status._answered) return true;
  if (
    question._skippable &&
    status._state === "default" &&
    status._value !== null
  ) {
    return true;
  }
  return false;
}

function dedupe_questions(
  questions: XVibeAdaptivePlanningQuestionCandidate[],
): XVibeAdaptivePlanningQuestionCandidate[] {
  const by_semantic_key = new Map<string, XVibeAdaptivePlanningQuestionCandidate>();
  for (const candidate of questions) {
    const existing = by_semantic_key.get(candidate._semantic_key);
    if (!existing || candidate._priority > existing._priority) {
      by_semantic_key.set(candidate._semantic_key, candidate);
    }
  }
  const by_id = new Map<string, XVibeAdaptivePlanningQuestionCandidate>();
  for (const candidate of by_semantic_key.values()) {
    const existing = by_id.get(candidate._id);
    if (!existing || candidate._priority > existing._priority) {
      by_id.set(candidate._id, candidate);
    }
  }
  return Array.from(by_id.values());
}

export function select_xvibe_adaptive_initial_planning_questions(
  input: QuestionInput,
): XVibeAdaptivePlanningQuestionSelection {
  const profile = normalize_profile(input._inferred_archetype);
  const profile_candidates = profile_questions(profile, input);
  const trait_candidates = trait_questions(input, profile);
  const base_candidates =
    profile === "ambiguous_custom" && trait_candidates.length > 0
      ? trait_candidates
      : [...profile_candidates, ...trait_candidates];
  const all_candidates = dedupe_questions(base_candidates);
  const candidates = all_candidates
    .filter((candidate) => !question_is_answered(input, candidate))
    .sort((a, b) => b._priority - a._priority || a._id.localeCompare(b._id));
  const unanswered_required_question_ids = candidates
    .filter((question) => question._required)
    .map((question) => question._id);

  return {
    _profile: profile,
    _questions: candidates,
    _current_question:
      candidates.find((question) => question._required) ?? null,
    _unanswered_required_question_ids: unanswered_required_question_ids,
    _omitted_question_ids: all_candidates
      .filter((candidate) => !candidates.some((question) => question._id === candidate._id))
      .map((candidate) => candidate._id),
  };
}
