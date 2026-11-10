import { _xlog, _xu } from "@xpell/core";
import type {
  XVibeIntentEngineRequest,
  XVibeIntentResult,
  XVibeProjectMemory,
} from "../XVibeTypes.js";
import { ConversationManager } from "../Conversation/ConversationManager.js";
import {
  create_xvibe_initial_planning_from_project_plan,
  type XVibeInitialPlanningAnswer,
  type XVibeInitialPlanningArchetype,
  type XVibeInitialPlanningFact,
  type XVibeInitialPlanningScope,
  type XVibeInitialPlanningSelectedAppType,
} from "../InitialPlanningContract.js";
import {
  infer_xvibe_initial_archetype,
  read_xvibe_selected_app_type,
  type XVibeInitialArchetypeInference,
} from "../InitialArchetypeInference.js";
import {
  extract_xvibe_initial_vision_facts,
  merge_xvibe_initial_planning_answers,
  merge_xvibe_initial_planning_facts,
} from "../InitialVisionFactExtraction.js";
import {
  extract_xvibe_initial_semantic_traits,
  xvibe_initial_semantic_trait_facts,
  type XVibeInitialSemanticTraits,
} from "../InitialSemanticGrammar.js";
import {
  resolve_xvibe_planner_version,
} from "../InitialPlanningVersion.js";
import {
  select_xvibe_adaptive_initial_planning_questions,
} from "../InitialPlanningQuestionSelection.js";
import {
  synthesize_xvibe_initial_planning_output,
} from "../InitialPlanningAnswerApplication.js";
import type { XVibeIntentProcessor } from "./XVibeIntentProcessor.js";

type ProjectPlanTemplate = {
  _domain: string;
  _selected_app_type: XVibeInitialPlanningSelectedAppType;
  _inferred_archetype?: XVibeInitialPlanningArchetype;
  _scope: XVibeInitialPlanningScope;
  _confidence?: number;
  _goal: string;
  _summary: string;
  _entities: {
    _id: string;
    _title: string;
    _fields: string[];
  }[];
  _views: {
    _id: string;
    _title: string;
    _purpose: string;
  }[];
  _flows: {
    _id: string;
    _title: string;
    _purpose: string;
  }[];
  _server_modules: {
    _id: string;
    _title: string;
    _required: boolean;
    _reason: string;
  }[];
  _capabilities?: {
    _id: string;
    _title: string;
    _category?: string;
    _state?: "explicit" | "inferred" | "default" | "confirmed" | "revised" | "skipped" | "unknown";
    _reason?: string;
  }[];
  _milestones: {
    _id: string;
    _title: string;
    _items: string[];
  }[];
  _facts?: XVibeInitialPlanningFact[];
  _semantic_traits?: XVibeInitialSemanticTraits;
  _assumptions?: XVibeInitialPlanningFact[];
  _answers?: Record<string, XVibeInitialPlanningAnswer>;
  _warnings?: string[];
};

const EXPLICIT_PLANNING_PATTERN =
  /\b(?:plan|design|outline|scope|blueprint)\b[\s\S]*\b(?:app|application|system|project|crm|inventory|dashboard|playlist|hospital|business)\b/iu;
const APP_INTENT_PATTERN =
  /\b(?:i\s+want\s+to\s+(?:build|create)|want\s+to\s+(?:build|create)|build\s+(?:me\s+)?(?:an?\s+)?(?:app|application|system)|create\s+(?:something\s+)?custom|app|application|system|project)\b/iu;
const PLANNING_VISION_PATTERN =
  /\b(?:crm|dashboard|game|api|backend|service|endpoint|endpoints|uploads?|files?|webhook|assistant|agent|track|tracker|tracking|habit|routine|routines|private|privately|progress|shopping|grocery|groceries|list|checklist|todo|to-do|to\s+do|tasks?|manager|notifications?|login|offline|google|public|registered|tickets?|records?|business|custom)\b/iu;
const DIRECT_BUILD_PATTERNS: readonly RegExp[] = [
  /^\s*(?:create|add|make)\s+(?:an?\s+)?(?:xdb\s+)?entity\b/iu,
  /^\s*(?:create|add)\s+(?:a\s+)?flow\b/iu,
  /^\s*(?:create|make|add)\s+(?:a\s+)?form(?:\s+view)?\s+for\b/iu,
  /^\s*(?:create|make|add)\s+[\s\S]+?\s+form(?:\s+view)?\b/iu,
  /^\s*(?:create|make|add)\s+(?:a\s+)?(?:table|list)(?:\s+view)?\s+for\b/iu,
  /^\s*(?:create|make|add)\s+[\s\S]+?\s+(?:table|list)(?:\s+view)?\b/iu,
  /^\s*(?:create|make|add)\s+[\s\S]+?\s+crud\b/iu,
  /^\s*(?:create|make|add)\s+crud\s+for\b/iu,
  /^\s*add\s+(?:field\s+)?[a-zA-Z0-9_-]+(?:\s+field)?\s+to\b/iu,
  /^\s*(?:rename|delete|deprecate|restore)\s+[\s\S]+?\s+(?:field|from|to)\b/iu,
];

function has_list_app_planning_signal(message: string): boolean {
  return /\b(?:todo|to-do|to\s+do|task\s+list|task\s+tracker|checklist|shopping\s+list|grocery\s+list)\b/iu
    .test(message);
}

function is_direct_build_command(message: string): boolean {
  if (has_list_app_planning_signal(message)) return false;
  return DIRECT_BUILD_PATTERNS.some((pattern) => pattern.test(message));
}

function read_memory(
  request: XVibeIntentEngineRequest,
): Partial<XVibeProjectMemory> {
  const memory = request._runtime_context._project_memory;
  return _xu.is_plain_object(memory) ? memory : {};
}

function read_stage(request: XVibeIntentEngineRequest): string {
  const memory = read_memory(request);
  if (typeof memory._stage === "string") return memory._stage;
  if (typeof request._runtime_context._stage === "string") {
    return request._runtime_context._stage;
  }

  return "";
}

function read_conversation_id(request: XVibeIntentEngineRequest): string | undefined {
  if (
    typeof request._conversation_id === "string" &&
    request._conversation_id.trim().length > 0
  ) {
    return request._conversation_id.trim();
  }

  const context_conversation_id =
    request._runtime_context._conversation_id;
  return typeof context_conversation_id === "string" &&
    context_conversation_id.trim().length > 0
    ? context_conversation_id.trim()
    : undefined;
}

function clean_goal_from_message(message: string): string {
  const cleaned = message
    .trim()
    .replace(/[.!?]+$/u, "")
    .replace(/\s+/gu, " ");
  if (!cleaned) return "Plan a business app";

  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function primary_user_question(domain: string): string {
  if (domain === "personal-list") return "Who is this list for?";
  if (domain === "personal-utility") return "Who is this utility for?";
  if (domain === "game") return "Who will play this game?";
  if (domain === "api") return "Who or what will use this API?";
  if (domain === "agent") return "Who will the assistant or agent help?";
  if (domain === "crm") return "Who will primarily use this CRM?";
  if (domain === "inventory") return "Who will primarily use this inventory app?";
  if (domain === "dashboard") return "Who will primarily use this dashboard?";
  if (domain === "nutrition") return "Who will primarily use this nutrition app?";
  if (domain === "hospital-music") {
    return "Who will primarily use this playlist app?";
  }

  return "Who will primarily use this app?";
}

function primary_user_options(domain: string): string[] {
  if (domain === "personal-list") {
    return ["Self", "Household", "Family", "Roommates", "Other"];
  }
  if (domain === "personal-utility") {
    return ["Self", "Family", "Team", "Public users", "Other"];
  }
  if (domain === "game") {
    return ["Self", "Family", "Players", "Public users", "Other"];
  }
  if (domain === "api") {
    return ["Backend systems", "Internal services", "Developers", "Public users", "Other"];
  }
  if (domain === "agent") {
    return ["Self", "Team", "Support", "Users", "Customers"];
  }
  if (domain === "nutrition") {
    return ["Personal user", "Friend/Family", "Coach", "Nutritionist", "Other"];
  }
  if (domain === "crm") {
    return ["Sales", "Managers", "Support", "Customers", "Users", "Other"];
  }
  if (domain === "inventory" || domain === "dashboard" || domain === "hospital-music" || domain === "business-app" || domain === "record-management") {
    return ["Team", "Managers", "Support", "Customers", "Organization", "Other"];
  }

  return ["Self", "Team", "Organization", "Public users", "Other"];
}

function core_entity_options(domain: string): string[] {
  if (domain === "personal-list") {
    return [
      "List items",
      "Shopping items",
      "Stores",
      "Categories",
      "Quantities",
      "Recurring items",
    ];
  }
  if (domain === "personal-utility") {
    return ["Personal records", "Habits", "Notes", "Goals", "Reminders", "Other"];
  }
  if (domain === "game") {
    return ["Players", "Scores", "Rounds", "Questions", "Levels", "Other"];
  }
  if (domain === "api") {
    return ["Endpoints", "Webhooks", "Files", "Jobs", "Events", "Other"];
  }
  if (domain === "agent") {
    return ["Conversations", "Tasks", "Knowledge sources", "Users", "Escalations", "Other"];
  }
  if (domain === "record-management") {
    return ["Records", "Support tickets", "Requests", "Tasks", "Cases", "Other"];
  }
  if (domain === "dashboard") {
    return ["Metrics", "Reports", "Alerts", "Services", "Events", "Other"];
  }
  if (domain === "business-app") {
    return ["Business records", "Customers", "Tasks", "Orders", "Requests", "Other"];
  }
  if (domain === "nutrition") {
    return [
      "Foods",
      "Meals",
      "Daily logs",
      "Nutrition goals",
      "Recipes",
      "Weight entries",
    ];
  }
  if (domain === "crm" || domain === "inventory" || domain === "dashboard" || domain === "hospital-music") {
    return ["Customers", "Products", "Orders", "Tasks", "Other"];
  }

  return ["People", "Items", "Tasks", "Content", "Other"];
}

function first_workflow_options(domain: string): string[] {
  if (domain === "personal-list") {
    return [
      "Add list item",
      "Mark item complete",
      "Group items",
      "Reuse frequent items",
    ];
  }
  if (domain === "personal-utility") {
    return ["Add entry", "Review progress", "Set reminder", "Update status", "Other"];
  }
  if (domain === "game") {
    return ["Start game", "Answer prompt", "Track score", "Invite players", "Other"];
  }
  if (domain === "api") {
    return ["Receive request", "Validate payload", "Process job", "Return response", "Other"];
  }
  if (domain === "agent") {
    return ["Receive message", "Plan response", "Use knowledge", "Escalate request", "Other"];
  }
  if (domain === "record-management") {
    return ["Create record", "Review queue", "Assign owner", "Update status", "Other"];
  }
  if (domain === "nutrition") {
    return [
      "Log meal",
      "Search foods",
      "Set daily goals",
      "View daily dashboard",
    ];
  }
  if (domain === "crm" || domain === "inventory" || domain === "dashboard" || domain === "hospital-music") {
    return ["Create record", "Review dashboard", "Approve request", "Assign owner", "Other"];
  }

  return ["Add item", "Review list", "Search or filter", "Update status", "Other"];
}

function authentication_options(domain: string): string[] {
  if (domain === "api") {
    return ["No", "API key", "OAuth", "Service token", "Google login", "Other"];
  }
  if (domain === "crm" || domain === "inventory" || domain === "dashboard" || domain === "hospital-music" || domain === "business-app" || domain === "record-management") {
    return ["No", "Staff login", "Role-based access", "Customer login", "Google login", "Other"];
  }

  return ["No", "Personal login", "Team login", "Role-based access", "Google login", "Other"];
}

function planning_questions(domain = "generic-business") {
  return [
    {
      _id: "primary_user",
      _type: "multiple_choice",
      _question: primary_user_question(domain),
      _options: primary_user_options(domain),
      _required: true,
      _answer: null,
    },
    {
      _id: "core_entities",
      _type: "multiple_choice",
      _question: "Which core records should the first version manage?",
      _options: core_entity_options(domain),
      _required: true,
      _answer: null,
    },
    {
      _id: "ai_capabilities",
      _type: "multiple_choice",
      _question: "Which AI capabilities should the app include?",
      _options: [
        "None",
        "Chat assistant",
        "Smart suggestions",
        "Image understanding",
        "Document/PDF understanding",
        "Text generation",
        "Automation agent",
      ],
      _required: true,
      _answer: null,
    },
    {
      _id: "notification_capabilities",
      _type: "multiple_choice",
      _question: "Which notification capabilities should the app include?",
      _options: ["None", "Email", "Push", "SMS"],
      _required: true,
      _answer: null,
    },
    {
      _id: "reporting_capabilities",
      _type: "multiple_choice",
      _question: "Which reporting capabilities should the app include?",
      _options: ["None", "Dashboard", "Charts", "Export PDF", "Export Excel"],
      _required: true,
      _answer: null,
    },
    {
      _id: "integration_capabilities",
      _type: "multiple_choice",
      _question: "Which integration capabilities should the app include?",
      _options: ["None", "REST API", "Webhooks", "OAuth", "Third-party APIs"],
      _required: true,
      _answer: null,
    },
    {
      _id: "first_workflow",
      _type: "single_choice",
      _question: "What is the first workflow to build?",
      _options: first_workflow_options(domain),
      _required: true,
      _answer: null,
    },
    {
      _id: "authentication",
      _type: "multiple_choice",
      _question: "Is authentication required for the first version?",
      _options: authentication_options(domain),
      _required: true,
      _answer: null,
    },
  ];
}

function crm_template(): ProjectPlanTemplate {
  return {
    _domain: "crm",
    _selected_app_type: "business_app",
    _scope: "business",
    _goal: "Build a CRM app",
    _summary: "Plan a CRM app for customer tracking and follow-up workflows.",
    _entities: [
      {
        _id: "customer",
        _title: "Customer",
        _fields: ["name", "email", "phone", "status"],
      },
      {
        _id: "contact",
        _title: "Contact",
        _fields: ["name", "email", "phone", "customer_id"],
      },
    ],
    _views: [
      {
        _id: "dashboard",
        _title: "Dashboard",
        _purpose: "Overview and quick actions",
      },
      {
        _id: "customer-list",
        _title: "Customer List",
        _purpose: "Browse and search customers",
      },
    ],
    _flows: [
      {
        _id: "create-customer",
        _title: "Create Customer",
        _purpose: "Create new customer record",
      },
    ],
    _server_modules: [
      {
        _id: "notifications",
        _title: "Notifications",
        _required: false,
        _reason: "Only needed if reminders are required",
      },
    ],
    _milestones: [
      {
        _id: "customer-management",
        _title: "Customer Management",
        _items: ["Customer CRUD", "Search & Filters", "Customer Details"],
      },
    ],
  };
}

function inventory_template(): ProjectPlanTemplate {
  return {
    _domain: "inventory",
    _selected_app_type: "business_app",
    _scope: "business",
    _goal: "Build an inventory app",
    _summary: "Plan an inventory app for products, stock levels, and movement tracking.",
    _entities: [
      {
        _id: "product",
        _title: "Product",
        _fields: ["name", "sku", "quantity", "status"],
      },
      {
        _id: "supplier",
        _title: "Supplier",
        _fields: ["name", "email", "phone", "status"],
      },
    ],
    _views: [
      {
        _id: "dashboard",
        _title: "Dashboard",
        _purpose: "Inventory overview and low-stock signals",
      },
      {
        _id: "product-list",
        _title: "Product List",
        _purpose: "Browse and update products",
      },
    ],
    _flows: [
      {
        _id: "create-product",
        _title: "Create Product",
        _purpose: "Create new product record",
      },
    ],
    _server_modules: [
      {
        _id: "notifications",
        _title: "Notifications",
        _required: false,
        _reason: "Only needed for low-stock alerts",
      },
    ],
    _milestones: [
      {
        _id: "product-management",
        _title: "Product Management",
        _items: ["Product CRUD", "Search & Filters", "Stock Updates"],
      },
    ],
  };
}

function dashboard_template(): ProjectPlanTemplate {
  return {
    _domain: "dashboard",
    _selected_app_type: "business_app",
    _scope: "business",
    _goal: "Build a dashboard app",
    _summary: "Plan a dashboard app for metrics, reports, and operational review.",
    _entities: [
      {
        _id: "metric",
        _title: "Metric",
        _fields: ["name", "value", "category", "updated_at"],
      },
    ],
    _views: [
      {
        _id: "dashboard",
        _title: "Dashboard",
        _purpose: "Show key metrics and quick filters",
      },
    ],
    _flows: [
      {
        _id: "refresh-metrics",
        _title: "Refresh Metrics",
        _purpose: "Update displayed metrics",
      },
    ],
    _server_modules: [],
    _milestones: [
      {
        _id: "dashboard-management",
        _title: "Dashboard Management",
        _items: ["Metric CRUD", "Dashboard View", "Filters"],
      },
    ],
  };
}

function music_playlist_template(): ProjectPlanTemplate {
  return {
    _domain: "hospital-music",
    _selected_app_type: "business_app",
    _scope: "business",
    _goal: "Build a hospital music playlist app",
    _summary: "Plan a playlist app for hospital music scheduling and playlist management.",
    _entities: [
      {
        _id: "playlist",
        _title: "Playlist",
        _fields: ["name", "mood", "department", "status"],
      },
      {
        _id: "track",
        _title: "Track",
        _fields: ["title", "artist", "duration", "status"],
      },
    ],
    _views: [
      {
        _id: "dashboard",
        _title: "Dashboard",
        _purpose: "Overview of playlists and active schedules",
      },
      {
        _id: "playlist-list",
        _title: "Playlist List",
        _purpose: "Browse and manage playlists",
      },
    ],
    _flows: [
      {
        _id: "create-playlist",
        _title: "Create Playlist",
        _purpose: "Create new playlist record",
      },
    ],
    _server_modules: [
      {
        _id: "scheduler",
        _title: "Scheduler",
        _required: false,
        _reason: "Only needed if playback schedules are required",
      },
    ],
    _milestones: [
      {
        _id: "playlist-management",
        _title: "Playlist Management",
        _items: ["Playlist CRUD", "Track Management", "Scheduling"],
      },
    ],
  };
}

function nutrition_template(): ProjectPlanTemplate {
  return {
    _domain: "nutrition",
    _selected_app_type: "personal_utility",
    _scope: "personal",
    _goal: "Build a nutrition app",
    _summary: "Plan a nutrition app for meals, food photos, and nutrition tracking.",
    _entities: [
      {
        _id: "meal",
        _title: "Meal",
        _fields: ["name", "meal_time", "calories", "status"],
      },
      {
        _id: "food-photo",
        _title: "Food Photo",
        _fields: ["image", "meal_id", "recognized_items", "status"],
      },
    ],
    _views: [
      {
        _id: "dashboard",
        _title: "Dashboard",
        _purpose: "Nutrition overview and daily progress",
      },
      {
        _id: "meal-log",
        _title: "Meal Log",
        _purpose: "Capture and review meals",
      },
    ],
    _flows: [
      {
        _id: "log-meal",
        _title: "Log Meal",
        _purpose: "Create a meal record",
      },
    ],
    _server_modules: [],
    _milestones: [
      {
        _id: "meal-tracking",
        _title: "Meal Tracking",
        _items: ["Meal CRUD", "Food Photo Capture", "Nutrition Review"],
      },
    ],
  };
}

function generic_template(): ProjectPlanTemplate {
  return {
    _domain: "ambiguous-custom",
    _selected_app_type: "custom",
    _scope: "unknown",
    _goal: "Clarify the custom app plan",
    _summary: "Plan a custom app by clarifying its audience, core data, and first workflow.",
    _entities: [
      {
        _id: "item",
        _title: "Item",
        _fields: ["name", "status", "updated_at"],
      },
    ],
    _views: [
      {
        _id: "main",
        _title: "Main",
        _purpose: "Primary app workspace",
      },
      {
        _id: "item-list",
        _title: "Item List",
        _purpose: "Browse and manage items",
      },
    ],
    _flows: [
      {
        _id: "add-item",
        _title: "Add Item",
        _purpose: "Add a new item",
      },
    ],
    _server_modules: [],
    _milestones: [
      {
        _id: "custom-app-direction",
        _title: "Custom App Direction",
        _items: ["Clarify audience", "Clarify core data", "Define first workflow"],
      },
    ],
  };
}

function personal_list_template(): ProjectPlanTemplate {
  return {
    _domain: "personal-list",
    _selected_app_type: "custom",
    _scope: "personal",
    _goal: "Build a personal list app",
    _summary: "Plan a personal list app for tracking items and simple completion workflows.",
    _assumptions: [
      {
        _id: "sharing",
        _label: "Sharing",
        _value: "Single-user first version",
        _state: "default",
        _source: "personal_list_profile",
        _confidence: 0.6,
      },
    ],
    _entities: [
      {
        _id: "list-item",
        _title: "List Item",
        _fields: ["name", "category", "status"],
      },
    ],
    _views: [
      {
        _id: "list",
        _title: "List",
        _purpose: "Add, review, and complete list items",
      },
      {
        _id: "frequent-items",
        _title: "Frequent Items",
        _purpose: "Reuse common items",
      },
    ],
    _flows: [
      {
        _id: "add-list-item",
        _title: "Add List Item",
        _purpose: "Add an item to the list",
      },
      {
        _id: "mark-item-complete",
        _title: "Mark Item Complete",
        _purpose: "Mark an item as complete",
      },
    ],
    _server_modules: [],
    _milestones: [
      {
        _id: "list-basics",
        _title: "List Basics",
        _items: ["List item model", "List view", "Add and complete item flow"],
      },
    ],
  };
}

function personal_utility_template(): ProjectPlanTemplate {
  return {
    _domain: "personal-utility",
    _selected_app_type: "personal_utility",
    _scope: "personal",
    _goal: "Build a personal utility",
    _summary: "Plan a focused personal utility around simple records, progress, and reminders.",
    _entities: [
      {
        _id: "personal-record",
        _title: "Personal Record",
        _fields: ["name", "status", "updated_at"],
      },
    ],
    _views: [
      {
        _id: "main",
        _title: "Main",
        _purpose: "Review and update personal records",
      },
    ],
    _flows: [
      {
        _id: "add-entry",
        _title: "Add Entry",
        _purpose: "Create a new personal entry",
      },
    ],
    _server_modules: [],
    _milestones: [
      {
        _id: "personal-utility-basics",
        _title: "Personal Utility Basics",
        _items: ["Define records", "Create main view", "Add first workflow"],
      },
    ],
  };
}

function business_app_template(): ProjectPlanTemplate {
  return {
    _domain: "business-app",
    _selected_app_type: "business_app",
    _scope: "business",
    _goal: "Build a business app",
    _summary: "Plan a business app around users, operational records, and workflows.",
    _entities: [
      {
        _id: "business-record",
        _title: "Business Record",
        _fields: ["name", "status", "owner", "updated_at"],
      },
    ],
    _views: [
      {
        _id: "workspace",
        _title: "Workspace",
        _purpose: "Review and manage business work",
      },
    ],
    _flows: [
      {
        _id: "create-record",
        _title: "Create Record",
        _purpose: "Create a business record",
      },
    ],
    _server_modules: [],
    _milestones: [
      {
        _id: "business-app-basics",
        _title: "Business App Basics",
        _items: ["Clarify users", "Clarify records", "Define first workflow"],
      },
    ],
  };
}

function record_management_template(): ProjectPlanTemplate {
  return {
    _domain: "record-management",
    _selected_app_type: "business_app",
    _scope: "business",
    _goal: "Build a record management app",
    _summary: "Plan a record management app around queues, ownership, and status tracking.",
    _entities: [
      {
        _id: "record",
        _title: "Record",
        _fields: ["title", "status", "owner", "updated_at"],
      },
    ],
    _views: [
      {
        _id: "queue",
        _title: "Queue",
        _purpose: "Review and prioritize records",
      },
    ],
    _flows: [
      {
        _id: "update-record-status",
        _title: "Update Record Status",
        _purpose: "Move a record through its workflow",
      },
    ],
    _server_modules: [],
    _milestones: [
      {
        _id: "record-management-basics",
        _title: "Record Management Basics",
        _items: ["Record schema", "Queue view", "Status workflow"],
      },
    ],
  };
}

function game_template(): ProjectPlanTemplate {
  return {
    _domain: "game",
    _selected_app_type: "game",
    _scope: "public",
    _goal: "Build a game",
    _summary: "Plan a game around players, rules, scoring, and the first playable loop.",
    _entities: [],
    _views: [],
    _flows: [],
    _server_modules: [],
    _milestones: [
      {
        _id: "game-loop",
        _title: "Game Loop",
        _items: ["Clarify players", "Clarify rules", "Define scoring"],
      },
    ],
  };
}

function api_template(): ProjectPlanTemplate {
  return {
    _domain: "api",
    _selected_app_type: "api",
    _scope: "backend",
    _goal: "Build an API or backend service",
    _summary: "Plan a backend service around inputs, processing, security, and responses.",
    _entities: [],
    _views: [],
    _flows: [],
    _server_modules: [],
    _milestones: [
      {
        _id: "api-contract",
        _title: "API Contract",
        _items: ["Clarify inputs", "Clarify processing", "Clarify authentication"],
      },
    ],
  };
}

function agent_template(): ProjectPlanTemplate {
  return {
    _domain: "agent",
    _selected_app_type: "agent",
    _scope: "unknown",
    _goal: "Build an AI assistant or agent",
    _summary: "Plan an assistant or agent around users, tasks, knowledge, and action boundaries.",
    _entities: [],
    _views: [],
    _flows: [],
    _server_modules: [],
    _milestones: [
      {
        _id: "agent-behavior",
        _title: "Agent Behavior",
        _items: ["Clarify users", "Clarify tasks", "Clarify allowed actions"],
      },
    ],
  };
}

function merge_inference(
  template: ProjectPlanTemplate,
  inference: XVibeInitialArchetypeInference,
  initial_vision: string,
): ProjectPlanTemplate {
  const extraction = extract_xvibe_initial_vision_facts({
    _initial_vision: initial_vision,
    _selected_app_type: inference._selected_app_type,
    _inferred_archetype: inference._inferred_archetype,
    _inferred_scope: inference._scope,
  });
  const semantic_traits = extract_xvibe_initial_semantic_traits({
    _initial_vision: initial_vision,
    _selected_app_type: inference._selected_app_type,
    _inferred_archetype: inference._inferred_archetype,
    _scope: inference._scope,
  });
  const facts = merge_xvibe_initial_planning_facts(
    template._facts ?? [],
    inference._facts,
    extraction._facts,
    xvibe_initial_semantic_trait_facts(semantic_traits),
  );
  const explicit_scope = facts.find((fact) =>
    fact._id === "scope" &&
    fact._state === "explicit" &&
    typeof fact._value === "string"
  );
  const scope = explicit_scope &&
    ["personal", "team", "business", "public", "backend", "unknown"].includes(explicit_scope._value as string)
    ? explicit_scope._value as XVibeInitialPlanningScope
    : inference._scope;

  return {
    ...template,
    _selected_app_type: inference._selected_app_type,
    _inferred_archetype: inference._inferred_archetype,
    _scope: scope,
    _confidence: inference._confidence,
    _facts: facts,
    _semantic_traits: semantic_traits,
    _answers: merge_xvibe_initial_planning_answers(
      template._answers ?? {},
      inference._answers,
      extraction._answers,
    ),
    _capabilities: [
      ...(template._capabilities ?? []),
      ...extraction._capabilities.filter((capability) =>
        !(template._capabilities ?? []).some((candidate) =>
          candidate._id === capability._id
        )
      ),
    ],
    _warnings: [
      ...(template._warnings ?? []),
      ...inference._warnings,
      ...extraction._warnings,
    ],
  };
}

function template_for_inference(
  inference: XVibeInitialArchetypeInference,
): ProjectPlanTemplate {
  if (inference._inferred_archetype === "crm") return crm_template();
  if (inference._inferred_archetype === "inventory") return inventory_template();
  if (inference._inferred_archetype === "dashboard") return dashboard_template();
  if (inference._inferred_archetype === "playlist") return music_playlist_template();
  if (inference._inferred_archetype === "nutrition") return nutrition_template();
  if (inference._inferred_archetype === "personal_list") return personal_list_template();
  if (inference._inferred_archetype === "personal_utility") return personal_utility_template();
  if (inference._inferred_archetype === "record_management") return record_management_template();
  if (inference._inferred_archetype === "business_app") return business_app_template();
  if (inference._inferred_archetype === "game") return game_template();
  if (inference._inferred_archetype === "api") return api_template();
  if (inference._inferred_archetype === "agent") return agent_template();
  return generic_template();
}

function select_template(
  message: string,
  memory: Partial<XVibeProjectMemory>,
  selected_app_type: XVibeInitialPlanningSelectedAppType,
) {
  const focus = typeof memory._current_focus === "string"
    ? memory._current_focus
    : "";
  const goal = typeof memory._goal === "string" ? memory._goal : "";
  const inference = infer_xvibe_initial_archetype({
    _initial_vision: `${message} ${goal} ${focus}`,
    _selected_app_type: selected_app_type,
  });
  return merge_inference(template_for_inference(inference), inference, `${message} ${goal} ${focus}`);
}

function should_plan(
  message: string,
  stage: string,
): boolean {
  if (is_direct_build_command(message)) return false;
  if (EXPLICIT_PLANNING_PATTERN.test(message)) return true;
  if (stage === "planning" && APP_INTENT_PATTERN.test(message)) return true;
  if (stage === "planning" && PLANNING_VISION_PATTERN.test(message)) return true;

  return false;
}

export class PlanningProcessor implements XVibeIntentProcessor {
  private diagnostic_reason = "planning_processor_no_match";

  async analyze(
    request: XVibeIntentEngineRequest,
  ): Promise<XVibeIntentResult | null> {
    const message = request._message.trim();
    if (!message) {
      return this.skip("empty_message", request._message);
    }

    const stage = read_stage(request);
    if (!should_plan(message, stage)) {
      return this.skip(
        is_direct_build_command(message)
          ? "direct_build_command"
          : "planning_intent_no_match",
        request._message,
      );
    }

    const memory = read_memory(request);
    const selected_app_type = read_xvibe_selected_app_type({
      ...(request._runtime_context as unknown as Record<string, unknown>),
      ...(request._metadata ?? {}),
    });
    const template = select_template(message, memory, selected_app_type);
    const memory_goal =
      typeof memory._goal === "string" && memory._goal.trim().length > 0
        ? memory._goal.trim()
        : "";
    const goal = memory_goal || template._goal || clean_goal_from_message(message);
    const focus =
      typeof memory._current_focus === "string" &&
      memory._current_focus.trim().length > 0
        ? memory._current_focus.trim()
        : "";

    const answers = template._answers ?? {};
    const facts = template._facts ?? [];
    const question_selection = select_xvibe_adaptive_initial_planning_questions({
      _inferred_archetype: template._inferred_archetype ?? "unknown",
      _scope: template._scope,
      _facts: facts,
      _answers: answers,
      _semantic_traits: template._semantic_traits,
    });
    const questions = question_selection._questions;
    const unanswered = question_selection._unanswered_required_question_ids;
    const first_question = question_selection._current_question;
    const planner_version = resolve_xvibe_planner_version({
      _runtime_context: request._runtime_context,
      _metadata: request._metadata,
    });
    const legacy_plan = {
      _type: "project-plan",
      ...(planner_version._explicit
        ? { _planner_version: planner_version._planner_version }
        : {}),
      _stage: "planning",
      _domain: template._domain,
      _selected_app_type: template._selected_app_type,
      _inferred_archetype: template._inferred_archetype,
      _scope: template._scope,
      _goal: goal,
      _summary: focus
        ? `${template._summary} Current focus: ${focus}.`
        : template._summary,
      _initial_vision: message,
      _facts: template._facts ?? [],
      _semantic_traits: template._semantic_traits,
      _assumptions: template._assumptions ?? [],
      _warnings: template._warnings ?? [],
      _capabilities: template._capabilities ?? [],
      _questions: questions,
      _answers: answers,
      _unanswered: unanswered,
      _current_question: first_question,
      _planning_status: first_question ? "awaiting_answer" : "complete",
      _status: first_question ? "collecting-information" : "ready-for-confirmation",
      _proposed: {
        _entities: template._entities,
        _views: template._views,
        _flows: template._flows,
        _server_modules: template._server_modules,
      },
      _milestones: template._milestones,
      _next_step: {
        _title: first_question ? "Answer planning question" : "Ready for confirmation",
        _prompt: first_question ? first_question._question : "Planning complete.",
        ...(first_question ? { _question_id: first_question._id } : {}),
      },
    };
    const plan = synthesize_xvibe_initial_planning_output(create_xvibe_initial_planning_from_project_plan({
      _project_plan: legacy_plan,
      _initial_vision: message,
      _selected_app_type: template._selected_app_type,
    }));

    this.diagnostic_reason = "planning_processor_matched";
    _xlog.log("[xvibe] planning processor matched", {
      _stage: stage || undefined,
      _domain: template._domain,
      _selected_app_type: plan._selected_app_type,
      _inferred_archetype: plan._inferred_archetype,
      _scope: plan._scope,
      _confidence: template._confidence,
      _goal: goal,
    });

    ConversationManager.writePlanningDraft({
      _app_id: request._runtime_context._app_id,
      _env: request._runtime_context._env,
      _conversation_id: read_conversation_id(request),
      _draft: plan,
    });

    return {
      _message_type: "planning",
      _execution_level: "planning",
      _should_mutate: false,
      _confidence: 1,
      _reason: "project_planning_intent",
      _artifact_type: "project-plan",
      _artifact_request: plan,
      _actions: [],
    };
  }

  _diagnostic_reason(): string | undefined {
    return this.diagnostic_reason;
  }

  private skip(reason: string, prompt: string): null {
    this.diagnostic_reason = reason;
    _xlog.log("[xvibe] planning processor skipped", {
      _reason: reason,
      _prompt: _xu.normalize_prompt(prompt),
    });
    return null;
  }
}
