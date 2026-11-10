import assert from "assert";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { register } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { _x } from "@xpell/core";
import { _xem } from "@xpell/node-core";
import {
  XVIBE_INITIAL_PLANNING_CONTRACT_VERSION,
  get_xvibe_initial_planning_question_answer_status,
  is_xvibe_initial_planning_question_answered,
  apply_xvibe_initial_planning_answer,
  evaluate_xvibe_initial_planning_confirmation_readiness,
  normalize_xvibe_confirmed_initial_plan_for_generation,
  normalize_xvibe_confirmed_v2_plan_for_generation,
  normalize_xvibe_project_memory_semantic_generation_plan,
  read_xvibe_planner_v2_generation_handoff_from_project_memory,
  semantic_generation_plan_prompt_lines,
  create_xvibe_planner_v2_confirmed_application_plan_snapshot,
  validate_xvibe_planner_v2_confirmation_project_plan,
  select_xvibe_adaptive_initial_planning_questions,
  extract_xvibe_initial_semantic_traits,
  normalize_xvibe_initial_semantic_traits,
  validate_xvibe_initial_semantic_traits,
  validate_xvibe_initial_planning_output,
  create_xvibe_planner_v2_empty_canonical_application_plan,
  create_xvibe_planner_v2_starter_capability_contract,
  normalize_xvibe_planner_version,
  resolve_xvibe_planner_version,
  validate_xvibe_planner_v2_semantic_interpretation,
  validate_xvibe_planner_v2_canonical_application_plan,
  validate_xvibe_planner_v2_starter_capability_contract,
  runtime_repair_refresh_step,
  XVIBE_SEMANTIC_GENERATION_PLAN_VERSION,
  type XVibeInitialSemanticPattern,
  type XVibeInitialSemanticTraits,
  type XVibePlannerV2CanonicalApplicationPlan,
  type XVibeInitialPlanningAnswer,
  type XVibeInitialPlanningArchetype,
  type XVibeInitialPlanningFact,
  type XVibeInitialPlanningOutput,
  type XVibeInitialPlanningQuestion,
  type XVibeInitialPlanningScope,
  type XVibeInitialPlanningSelectedAppType,
  type XVibeInitialPlanningValue,
  type XVibePlannerV2SemanticGenerateJson,
  type XVibePlannerV2SemanticGenerateJsonInput,
  type XVibePlannerV2SemanticInterpretation,
  type XVibeRuntimeRepairArtifact,
} from "./XVIBE/index.js";
import { GuideRecommendationEngine } from "./XVIBE/Guide/GuideRecommendationEngine.js";
import {
  match_guide_runtime_artifact,
  resolve_guide_action,
} from "./XVIBE/Guide/GuideActionResolver.js";
import { resolve_xvibe_guide_execution_state } from "./XVIBE/Guide/GuideActivation.js";
import { resolve_semantic_flow_artifact_request } from "./XVIBE/Artifact/SemanticFlowActionResolver.js";
import { ConversationManager } from "./XVIBE/Conversation/ConversationManager.js";
import {
  IntentConversationBridge,
  normalize_json_compatible_intent_value,
} from "./XVIBE/Intent/IntentConversationBridge.js";
import {
  IntentMemoryStore,
  LEARNED_SELECTED_OBJECT_PLACEHOLDERS,
  normalize_learned_intent_prompt,
} from "./XVIBE/IntentMemory/IntentMemoryStore.js";
import { XVibeIntentEngine } from "./XVIBE/XVibeIntentEngine.js";
import { XVibeModule } from "./XVIBE/XVibeModule.js";
import { PlannerV2GenerationAdapter } from "./XVIBE/PlannerV2GenerationAdapter.js";
import { PlannerStrategyRouter } from "./XVIBE/Processors/PlannerStrategyRouter.js";
import { MutationPlanningProcessor } from "./XVIBE/Processors/MutationPlanningProcessor.js";
import { PrimaryExperienceCompositionProcessor } from "./XVIBE/Processors/PrimaryExperienceCompositionProcessor.js";
import { LearnedIntentProcessor } from "./XVIBE/Processors/LearnedIntentProcessor.js";
import { RuntimeContextManager } from "./XVIBE/Runtime/RuntimeContextManager.js";
import {
  build_primary_experience_composition_plan,
  build_starter_adaptation_execution_plan,
  evaluate_starter_to_plan_delta,
  primary_experience_required_transition_flow_ids,
  primary_experience_requires_runtime_lifecycle_smoke,
  starter_metadata_for_id,
  validate_primary_experience_renderability,
  verify_primary_experience_operational_completion,
  verify_starter_adaptation_completion,
} from "./XVIBE/Starter/StarterAdaptation.js";
import {
  collectXuiTypeRegistry,
  repairKnownUnsupportedXuiCompositions,
  validateXuiObjectTreeTypes,
  XVIBE_UNSUPPORTED_XUI_TYPE,
} from "./XVIBE/StructuredEditing/XUITypeRegistry.js";
import type { XVibeGuideRecommendation } from "./XVIBE/XVibeTypes.js";

function find_json_object_by_id(value: unknown, id: string): any {
  if (!value || typeof value !== "object") return null;
  if ((value as any)._id === id) return value;
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = find_json_object_by_id(item, id);
      if (found) return found;
    }
    return null;
  }
  for (const item of Object.values(value as Record<string, unknown>)) {
    const found = find_json_object_by_id(item, id);
    if (found) return found;
  }
  return null;
}

function find_json_objects_by_id(value: unknown, id: string, found: any[] = []): any[] {
  if (!value || typeof value !== "object") return found;
  if ((value as any)._id === id) found.push(value);
  if (Array.isArray(value)) {
    for (const item of value) {
      find_json_objects_by_id(item, id, found);
    }
    return found;
  }
  for (const item of Object.values(value as Record<string, unknown>)) {
    find_json_objects_by_id(item, id, found);
  }
  return found;
}

function find_json_object(value: unknown, predicate: (item: any) => boolean): any {
  if (!value || typeof value !== "object") return null;
  if (predicate(value)) return value;
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = find_json_object(item, predicate);
      if (found) return found;
    }
    return null;
  }
  for (const item of Object.values(value as Record<string, unknown>)) {
    const found = find_json_object(item, predicate);
    if (found) return found;
  }
  return null;
}

function collect_xui_type_values(value: unknown, found: string[] = []): string[] {
  if (!value || typeof value !== "object") return found;
  if (typeof (value as any)._type === "string") found.push((value as any)._type);
  if (Array.isArray(value)) {
    for (const item of value) collect_xui_type_values(item, found);
    return found;
  }
  for (const item of Object.values(value as Record<string, unknown>)) {
    collect_xui_type_values(item, found);
  }
  return found;
}

function first_duplicate_xui_object_id(
  value: unknown,
  view_id = "",
  path_name = "$",
  object_ids = new Map<string, string>(),
): { _view_id: string; _id: string; _first_path: string; _duplicate_path: string } | null {
  if (!value || typeof value !== "object") return null;
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) {
      const duplicate = first_duplicate_xui_object_id(
        value[index],
        view_id,
        `${path_name}[${index}]`,
        object_ids,
      );
      if (duplicate) return duplicate;
    }
    return null;
  }

  const record = value as Record<string, unknown>;
  const is_xui_object = typeof record._type === "string" && record._type.trim().length > 0;
  if (is_xui_object && typeof record._id === "string" && record._id.trim()) {
    const object_id = record._id.trim();
    const object_path = `${path_name}._id`;
    const first_path = object_ids.get(object_id);
    if (first_path) {
      return {
        _view_id: view_id,
        _id: object_id,
        _first_path: first_path,
        _duplicate_path: object_path,
      };
    }
    object_ids.set(object_id, object_path);
  }

  for (const [key, child] of Object.entries(record)) {
    if (child && typeof child === "object") {
      const duplicate = first_duplicate_xui_object_id(
        child,
        view_id,
        `${path_name}.${key}`,
        object_ids,
      );
      if (duplicate) return duplicate;
    }
  }
  return null;
}

function assert_unique_xui_object_ids(view: any): void {
  const duplicate = first_duplicate_xui_object_id(view, String(view?._id ?? ""));
  assert.equal(
    duplicate,
    null,
    duplicate
      ? `View ${duplicate._view_id} contains duplicate _id ${duplicate._id}: ${duplicate._first_path} and ${duplicate._duplicate_path}`
      : "",
  );
}

function xui_table_action_column(table: any): any {
  return Array.isArray(table?._columns)
    ? table._columns.find((column: any) => column?._type === "actions")
    : null;
}

function collect_xui_visible_text_values(value: unknown, found: string[] = []): string[] {
  if (!value || typeof value !== "object") return found;
  for (const key of ["_title", "_subtitle", "_meta", "_text", "_label", "_empty_text"]) {
    const text = (value as any)[key];
    if (typeof text === "string" && text.trim()) found.push(text.trim());
  }
  if (Array.isArray(value)) {
    for (const item of value) collect_xui_visible_text_values(item, found);
    return found;
  }
  for (const item of Object.values(value as Record<string, unknown>)) {
    collect_xui_visible_text_values(item, found);
  }
  return found;
}

function assert_tracker_view_runtime_type_contract(view: any): void {
  const allowed_types = new Set([
    "view",
    "xpage",
    "xpage-header",
    "xsection",
    "label",
    "toolbar",
    "button",
    "grid",
    "card",
    "kpi-card",
    "xstats",
    "xlist",
    "field",
    "input",
    "select",
    "table",
    "actions",
  ]);
  for (const type of collect_xui_type_values(view)) {
    assert.equal(
      allowed_types.has(type),
      true,
      `Planner V2 tracker view emitted unsupported runtime _type '${type}'`,
    );
  }
}

let css_loader_registered_for_xui_runtime_test = false;

async function register_css_loader_for_xui_runtime_test(): Promise<void> {
  if (css_loader_registered_for_xui_runtime_test) return;
  const loader_source = `
    export async function resolve(specifier, context, nextResolve) {
      if (specifier.endsWith(".css")) {
        return { url: new URL(specifier, context.parentURL).href, shortCircuit: true };
      }
      return nextResolve(specifier, context);
    }
    export async function load(url, context, nextLoad) {
      if (url.endsWith(".css")) {
        return { format: "module", source: "export default {};", shortCircuit: true };
      }
      return nextLoad(url, context);
    }
  `;
  register(`data:text/javascript,${encodeURIComponent(loader_source)}`, import.meta.url);
  css_loader_registered_for_xui_runtime_test = true;
}

function install_minimal_dom_for_xui_runtime_test(): void {
  if ((globalThis as any).document && (globalThis as any).window) return;

  class TestElement {
    tagName: string;
    children: any[] = [];
    style: Record<string, unknown> = {};
    attributes: Record<string, string> = {};
    className = "";
    textContent = "";
    innerHTML = "";
    value = "";
    type = "";
    multiple = false;
    parentNode?: TestElement;
    classList = {
      add: (...classes: string[]) => {
        this.className = Array.from(new Set([
          ...this.className.split(/\s+/u).filter(Boolean),
          ...classes,
        ])).join(" ");
      },
      remove: (...classes: string[]) => {
        const remove = new Set(classes);
        this.className = this.className
          .split(/\s+/u)
          .filter((item) => item && !remove.has(item))
          .join(" ");
      },
      contains: (class_name: string) =>
        this.className.split(/\s+/u).includes(class_name),
      toggle: (class_name: string, force?: boolean) => {
        const contains = this.classList.contains(class_name);
        const should_add = force ?? !contains;
        if (should_add) this.classList.add(class_name);
        else this.classList.remove(class_name);
        return should_add;
      },
    };

    constructor(tag: string) {
      this.tagName = tag.toUpperCase();
    }

    appendChild(child: any) {
      child.parentNode = this;
      this.children.push(child);
      return child;
    }

    removeChild(child: any) {
      this.children = this.children.filter((item) => item !== child);
      child.parentNode = undefined;
      return child;
    }

    replaceChildren(...children: any[]) {
      this.children = [];
      children.forEach((child) => this.appendChild(child));
    }

    setAttribute(key: string, value: unknown) {
      this.attributes[key] = String(value);
      if (key === "type") this.type = String(value);
      if (key === "class") this.className = String(value);
    }

    getAttribute(key: string) {
      return this.attributes[key] ?? null;
    }

    hasAttribute(key: string) {
      return Object.prototype.hasOwnProperty.call(this.attributes, key);
    }

    addEventListener() {}
    removeEventListener() {}
    dispatchEvent() { return true; }
    querySelector() { return null; }
    querySelectorAll() { return []; }
    focus() {}
    blur() {}

    get options() {
      return this.children;
    }

    get selectedOptions() {
      return this.children.filter((child) => child.selected === true);
    }

    get childNodes() {
      return this.children;
    }
  }

  const document = {
    body: new TestElement("body"),
    head: new TestElement("head"),
    documentElement: new TestElement("html"),
    createElement: (tag: string) => new TestElement(tag),
    createElementNS: (_namespace: string, tag: string) => new TestElement(tag),
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  };
  (globalThis as any).document = document;
  (globalThis as any).window = {
    document,
    localStorage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined },
    sessionStorage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined },
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => true,
    location: { href: "" },
    matchMedia: () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }),
  };
  (globalThis as any).HTMLElement = TestElement;
  (globalThis as any).CustomEvent = class {
    type: string;
    detail: unknown;
    constructor(type: string, init?: { detail?: unknown }) {
      this.type = type;
      this.detail = init?.detail;
    }
  };
}

async function assert_tracker_views_xui_runtime_creatable(views: Record<string, any>): Promise<void> {
  await register_css_loader_for_xui_runtime_test();
  install_minimal_dom_for_xui_runtime_test();
  const ui_module: any =
    await import(new URL("../../xpell-ui/dist/xpell-ui.es.js", import.meta.url).href);
  const dashboard_module: any =
    await import(new URL("../../../xdashboard/dist/index.js", import.meta.url).href);
  ui_module.XUI.importObjectPack(ui_module.XUIObjectPack);
  ui_module.XUI.importObjectPack(dashboard_module.XDashboardPack);

  for (const view_id of ["tracker_main", "tracker_history"]) {
    const created = ui_module.XUI.create(clone_test_json(views[view_id]));
    assert.ok(created, `${view_id} should be created by XUI`);
    assert.equal(created._id, view_id);
    assert.ok(
      Array.isArray(created._children) && created._children.length > 0,
      `${view_id} should instantiate nested children`,
    );
  }
}

function collect_json_xui_types(value: unknown, found = new Set<string>()): Set<string> {
  if (!value || typeof value !== "object") return found;
  if (typeof (value as any)._type === "string") found.add((value as any)._type);
  if (Array.isArray(value)) {
    for (const item of value) collect_json_xui_types(item, found);
    return found;
  }
  for (const item of Object.values(value as Record<string, unknown>)) {
    collect_json_xui_types(item, found);
  }
  return found;
}

function collect_flow_refs(value: unknown, found: string[] = []): string[] {
  if (!value || typeof value !== "object") return found;
  if (Array.isArray(value)) {
    for (const item of value) collect_flow_refs(item, found);
    return found;
  }
  const record = value as any;
  if (record._flow && typeof record._flow._id === "string") {
    found.push(record._flow._id);
  }
  if (typeof record._flow_id === "string") {
    found.push(record._flow_id);
  }
  for (const item of Object.values(record)) {
    collect_flow_refs(item, found);
  }
  return found;
}

function find_json_object_with_flow(value: unknown, flow_id: string): any {
  if (!value || typeof value !== "object") return null;
  const record = value as any;
  if (record._flow && record._flow._id === flow_id) return record;
  if (record._flow_id === flow_id) return record;
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = find_json_object_with_flow(item, flow_id);
      if (found) return found;
    }
    return null;
  }
  for (const item of Object.values(record)) {
    const found = find_json_object_with_flow(item, flow_id);
    if (found) return found;
  }
  return null;
}

function assert_no_starter_planning_text(value: unknown): void {
  const text = JSON.stringify(value);
  assert.equal(/Confirmed .* structure/iu.test(text), false);
  assert.equal(/Planned behaviors/iu.test(text), false);
  assert.equal(/raw action/iu.test(text), false);
}

async function assert_operations_starter_creation_image_contract(): Promise<void> {
  const app_id = "operations-starter-test";
  const env = "test";
  const work_folder = await mkdtemp(path.join(tmpdir(), "xvibe-operations-starter-"));
  const system_xapps_path = path.resolve(process.cwd(), "../xnode/system-xapps");
  const original_get_module = (_x as any).getModule;
  const original_execute = (_x as any).execute;
  const execute_calls: any[] = [];

  try {
    (_x as any).getModule = (name: string) => {
      if (name === "server-xvm") {
        return {
          _system_xapps_path: system_xapps_path,
          _work_folder: work_folder,
        };
      }
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };
    (_x as any).execute = async (cmd: any) => {
      execute_calls.push(cmd);
      if (cmd?._module === "server-xvm" && cmd?._op === "load_app_from_disk") {
        assert.equal(cmd._params._app_id, app_id);
        assert.equal(cmd._params._env, env);
        return { _ok: true, _result: {} };
      }
      throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
    };

    const module = new XVibeModule();
    const result = await (module as any)._create_app_from_starter({
      _params: {
        _starter_id: "dashboard",
        _app_id: app_id,
        _env: env,
      },
    });

    assert.equal(result._ok, true);
    assert.equal(result._result._entry_view_id, "main");
    assert.equal(
      execute_calls.some((cmd) =>
        cmd?._module === "server-xvm" && cmd?._op === "load_app_from_disk"
      ),
      true,
    );

    const view_path = path.join(work_folder, "xvm", "apps", env, app_id, "views", "main.json");
    const copied_view = JSON.parse(await readFile(view_path, "utf-8"));
    const sidebar = find_json_object_by_id(copied_view, "dashboard-sidebar");
    const settings_card = find_json_object_by_id(copied_view, "dashboard-settings-card");

    assert.equal(sidebar?._logo?._type, "image");
    assert.equal(sidebar?._logo?._id, "dashboard-sidebar-logo");
    assert.equal(sidebar?._logo?.src, `/public/${app_id}/assets/logo.svg`);
    assert.equal(sidebar?._logo?.alt, "Xpell Dashboard Starter logo");
    assert.equal(settings_card?._image?._type, "image");
    assert.equal(settings_card?._image?._id, "dashboard-settings-card-image");
    assert.equal(settings_card?._image?.src, `/public/${app_id}/assets/placeholder-record.svg`);
    assert.equal(settings_card?._image?.alt, "Dashboard placeholder");
    assert.equal(
      (await stat(path.join(work_folder, "public", app_id, "assets", "logo.svg"))).isFile(),
      true,
    );
    assert.equal(
      (await stat(path.join(work_folder, "public", app_id, "assets", "placeholder-record.svg"))).isFile(),
      true,
    );
  } finally {
    (_x as any).getModule = original_get_module;
    (_x as any).execute = original_execute;
    await rm(work_folder, { recursive: true, force: true });
  }
}

async function assert_xvibe_image_prompt_contract(): Promise<void> {
  const prompt_builder_source = await readFile(
    path.resolve(process.cwd(), "src", "XVIBE", "VibePromptBuilder.ts"),
    "utf-8",
  );

  assert.match(
    prompt_builder_source,
    /Images use _type:\\?"image\\?" with src and alt/u,
  );
  assert.match(
    prompt_builder_source,
    /Sidebar _logo may be a URL shorthand, but generated views should prefer \{ _type:\\?"image\\?", src, alt \}/u,
  );
  assert.match(
    prompt_builder_source,
    /Card _image may be a URL shorthand, but generated views should prefer \{ _type:\\?"image\\?", src, alt \}/u,
  );
}

function valid_shopping_list_contract(): XVibeInitialPlanningOutput {
  return {
    _type: "project-plan",
    _contract_version: XVIBE_INITIAL_PLANNING_CONTRACT_VERSION,
    _selected_app_type: "custom",
    _inferred_archetype: "personal_list",
    _scope: "personal",
    _goal: "Build a personal shopping list app",
    _summary: "Plan a personal list app for tracking shopping items.",
    _initial_vision: "I want to build shopping list for myself",
    _planning_status: "awaiting_answer",
    _facts: [
      {
        _id: "primary_user",
        _label: "Primary user",
        _value: "self",
        _state: "explicit",
        _source: "initial_vision",
        _question_id: "primary_user",
      },
      {
        _id: "scope",
        _label: "Scope",
        _value: "personal",
        _state: "inferred",
        _source: "initial_vision",
      },
    ],
    _assumptions: [
      {
        _id: "sharing",
        _label: "Sharing",
        _value: "Single-user first version",
        _state: "default",
      },
    ],
    _answers: {
      primary_user: {
        _question_id: "primary_user",
        _value: ["self"],
        _state: "explicit",
        _source: "initial_vision",
      },
      core_entities: {
        _question_id: "core_entities",
        _value: ["Shopping items"],
        _state: "inferred",
        _source: "initial_vision",
      },
    },
    _questions: [
      {
        _id: "primary_user",
        _type: "multiple_choice",
        _question: "Who is this list for?",
        _required: true,
        _options: [
          { _id: "self", _label: "Self" },
          { _id: "household", _label: "Household" },
        ],
        _answer: ["self"],
        _answer_state: "explicit",
      },
      {
        _id: "core_entities",
        _type: "multiple_choice",
        _question: "What should the list track?",
        _required: true,
        _options: [
          { _id: "shopping_items", _label: "Shopping items" },
          { _id: "stores", _label: "Stores" },
        ],
        _answer: ["Shopping items"],
        _answer_state: "inferred",
      },
      {
        _id: "first_workflow",
        _type: "single_choice",
        _question: "What is the first workflow to build?",
        _required: true,
        _options: [
          { _id: "add_item", _label: "Add item" },
          { _id: "mark_bought", _label: "Mark bought" },
        ],
      },
    ],
    _current_question: {
      _id: "first_workflow",
      _type: "single_choice",
      _question: "What is the first workflow to build?",
      _required: true,
      _options: [
        { _id: "add_item", _label: "Add item" },
        { _id: "mark_bought", _label: "Mark bought" },
      ],
    },
    _proposed_entities: [
      {
        _id: "shopping_item",
        _title: "Shopping Item",
        _fields: ["name", "quantity", "status"],
      },
    ],
    _proposed_views: [
      {
        _id: "shopping_list",
        _title: "Shopping List",
        _purpose: "Review and complete shopping items",
      },
    ],
    _proposed_flows: [
      {
        _id: "add_shopping_item",
        _title: "Add Shopping Item",
        _purpose: "Add an item to the list",
      },
    ],
    _proposed_modules: [],
    _capabilities: [],
    _milestones: [
      {
        _id: "shopping_list_basics",
        _title: "Shopping List Basics",
        _items: ["Shopping item model", "List view", "Add item flow"],
      },
    ],
    _warnings: [],
    _unanswered_required_question_ids: ["first_workflow"],
  };
}

function assert_valid_manual_shopping_list_contract(): void {
  const validation = validate_xvibe_initial_planning_output(
    valid_shopping_list_contract(),
  );
  assert.equal(
    validation._ok,
    true,
    validation._ok ? "" : validation._errors.join(","),
  );
  if (validation._ok) {
    assert.equal(validation._output._selected_app_type, "custom");
    assert.equal(validation._output._inferred_archetype, "personal_list");
    assert.equal(validation._output._scope, "personal");
  }
}

function guide_memory_for_item(input: {
  _milestone_title: string;
  _item_title: string;
}) {
  const milestone_id = input._milestone_title
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-+|-+$/gu, "");
  const item_id = input._item_title
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-+|-+$/gu, "");

  return {
    _current_focus: input._milestone_title,
    _milestones: [
      {
        _id: milestone_id,
        _title: input._milestone_title,
        _items: [
          {
            _id: item_id,
            _title: input._item_title,
            _completed: false,
          },
        ],
      },
    ],
    _completed: [],
    _parking_lot: [],
    _updated_at: "2026-07-27T00:00:00.000Z",
  };
}

function assert_guide_action_resolution_matrix(): void {
  const cases = [
    {
      _item_title: "Shopping item model",
      _type: "entity",
      _prompt: "Create the Shopping Item data model and its required item operations.",
      _source: "execution-capability-registry",
    },
    {
      _item_title: "Customer CRUD",
      _type: "crud",
      _prompt: "Create Customer CRUD.",
      _source: "fallback",
    },
    {
      _item_title: "Set up Customer management",
      _type: "crud",
      _prompt: "Create Customer CRUD.",
      _source: "fallback",
    },
    {
      _item_title: "Customer model with add/edit/delete operations",
      _type: "crud",
      _prompt: "Create Customer CRUD.",
      _source: "fallback",
    },
    {
      _item_title: "Create Customer entity",
      _type: "entity",
      _prompt: "Create the Customer data model and its required record operations.",
      _source: "execution-capability-registry",
    },
    {
      _item_title: "List view",
      _type: "view",
      _prompt: "Create the list view for the current application.",
      _source: "fallback",
    },
    {
      _item_title: "Add item flow",
      _type: "flow",
      _prompt: "Create the Add Item flow.",
      _source: "execution-capability-registry",
    },
    {
      _item_title: "Add item behavior",
      _type: "flow",
      _prompt: "Create the Add Item flow.",
      _source: "execution-capability-registry",
    },
    {
      _item_title: "Authentication",
      _type: "authentication",
      _prompt: "Add the authentication capability required by this application.",
      _source: "fallback",
    },
    {
      _item_title: "Server Persistence",
      _type: "persistence",
      _prompt: "Add the server persistence capability required by this application.",
      _source: "fallback",
    },
    {
      _item_title: "Deployment",
      _type: "deployment",
      _prompt: "Add the deployment capability required by this application.",
      _source: "fallback",
    },
    {
      _item_title: "Fix validation failure",
      _type: "validation",
      _prompt: "Investigate and fix the current validation failure.",
      _source: "fallback",
    },
    {
      _item_title: "Polish launch details",
      _type: "unknown",
      _prompt: "Continue with Polish launch details.",
      _source: "fallback",
    },
  ] as const;

  const engine = new GuideRecommendationEngine();

  for (const item of cases) {
    const direct = resolve_guide_action({
      _item_id: item._item_title
        .toLowerCase()
        .replace(/[^a-z0-9]+/gu, "-")
        .replace(/^-+|-+$/gu, ""),
      _item_title: item._item_title,
      _milestone_title: "Guide Test Milestone",
      _current_focus: "Guide Test Milestone",
      _runtime_assets: {
        _entities: [],
        _flows: [],
        _views: [],
        _modules: [],
      },
    });
    const repeated = resolve_guide_action({
      _item_id: direct._requirement._id,
      _item_title: item._item_title,
      _milestone_title: "Guide Test Milestone",
      _current_focus: "Guide Test Milestone",
      _runtime_assets: {
        _entities: [],
        _flows: [],
        _views: [],
        _modules: [],
      },
    });

    assert.deepEqual(repeated, direct);
    assert.equal(direct._type, item._type);
    assert.equal(direct._prompt, item._prompt);
    assert.equal(direct._resolution._source, item._source);

    const recommendation = engine.recommend({
      _project_memory: guide_memory_for_item({
        _milestone_title: "Guide Test Milestone",
        _item_title: item._item_title,
      }),
      _runtime_assets: {
        _entities: [],
        _flows: [],
        _views: [],
        _modules: [],
      },
    });

    if (item._type === "unknown" && item._source === "fallback") {
      assert.equal(recommendation, null);
    } else {
      assert.ok(recommendation);
      assert.equal(recommendation?._type, item._type);
      assert.equal(recommendation?._action._prompt, item._prompt);
      assert.equal(recommendation?._action._requirement?._type, item._type);
      assert.equal(recommendation?._action._resolution?._source, item._source);
      assert.equal(
        recommendation?._action._prompt.includes("Create flow shopping-item-model"),
        false,
      );
    }
  }

  const shopping = resolve_guide_action({
    _item_id: "shopping-item-model",
    _item_title: "Shopping item model",
  });
  assert.equal(shopping._type, "entity");
  assert.equal(shopping._resolution._module, undefined);
  assert.equal(shopping._resolution._op, undefined);
  assert.equal(shopping._resolution._source, "execution-capability-registry");
  assert.equal(shopping._resolution._capability_id, "entity");
  assert.equal(shopping._artifact_type, "entity");
  assert.equal(shopping._artifact_request?._operation, "create");
  assert.equal(shopping._artifact_request?._entity_name, "shopping_item");

  const toolbar = resolve_guide_action({
    _item_id: "top-toolbar-view",
    _item_title: "Top toolbar view",
  });
  assert.equal(toolbar._resolution._source, "xvibe-capability-registry");
  assert.equal(toolbar._resolution._capability_id, "create-toolbar");

  const runtime_crud = resolve_guide_action({
    _item_id: "customer-crud",
    _item_title: "Customer CRUD",
    _runtime_skills: {
      _modules: [
        {
          _name: "xvibe",
          _ops: [
            {
              _name: "execute-execution-graph",
              _description: "Execute a planned execution graph.",
            },
          ],
        },
      ],
    },
  });
  assert.equal(runtime_crud._resolution._source, "runtime-skill-registry");
  assert.equal(runtime_crud._resolution._module, "xvibe");
  assert.equal(runtime_crud._resolution._op, "execute-execution-graph");

  const legacy: XVibeGuideRecommendation = {
    _title: "Legacy recommendation",
    _reason: "Legacy prompt-only action remains valid.",
    _type: "flow",
    _priority: 1,
    _action: {
      _prompt: "Create flow legacy.",
    },
  };
  assert.equal(legacy._action._prompt, "Create flow legacy.");
}

function project_memory_milestones_from_plan(plan: XVibeInitialPlanningOutput): any[] {
  return plan._milestones.map((milestone) => ({
    _id: milestone._id,
    _title: milestone._title,
    _items: milestone._items.map((item: any) =>
      typeof item === "string"
        ? {
          _id: item
            .toLowerCase()
            .replace(/[^a-z0-9]+/gu, "-")
            .replace(/^-+|-+$/gu, ""),
          _title: item,
          _completed: false,
        }
        : {
          _id: item._id,
          _title: item._title,
          _completed: item._completed === true,
        }
    ),
  }));
}

function shopping_list_guide_memory(
  confirmed_plan: XVibeInitialPlanningOutput,
): any {
  const semantic_generation_plan = semantic_generation_for_test(confirmed_plan);
  return {
    _version: 1,
    _stage: "building",
    _vision: "I want to build shopping list for myself",
    _goal: "Build a personal shopping list app",
    _summary: "A personal shopping list app.",
    _current_focus: "Working Shopping List",
    _completed: [],
    _parking_lot: [],
    _decisions: [],
    _notes: [],
    _updated_at: "2026-07-27T00:00:00.000Z",
    _confirmed_initial_plan: confirmed_plan,
    _semantic_generation_plan: semantic_generation_plan,
    _proposed: {
      _entities: semantic_generation_plan._entities,
      _views: semantic_generation_plan._views,
      _flows: semantic_generation_plan._flows,
      _server_modules: [],
    },
    _milestones: [
      {
        _id: "working-shopping-list",
        _title: "Working Shopping List",
        _items: [
          {
            _id: "shopping-item-model",
            _title: "Shopping item model",
            _completed: false,
          },
          {
            _id: "shopping-list-view",
            _title: "One main shopping-list view",
            _completed: false,
          },
          {
            _id: "add-item-behavior",
            _title: "Add-item behavior",
            _completed: false,
          },
          {
            _id: "mark-purchased-behavior",
            _title: "Mark-purchased behavior",
            _completed: false,
            _flow_id: "mark_purchased",
          },
          {
            _id: "finish-and-verify-app",
            _title: "Finish and verify the shopping-list experience",
            _description: "Add the generated experience to the main screen and verify that its core actions work.",
            _completed: false,
            _semantic_type: "compose-and-verify-primary-experience",
            _artifact_type: "primary-experience",
          },
        ],
      },
    ],
  };
}

function semantic_flow_memory(input: {
  _entity_id: string;
  _entity_title?: string;
  _fields: string[];
  _states?: string[];
  _flows: Array<{ _id: string; _title: string; _purpose?: string }>;
}): any {
  const lifecycle = input._states
    ? [
      {
        _object_id: input._entity_id,
        _value: "lifecycle",
        _state: "explicit",
        _confidence: 0.9,
        _states: input._states,
        _transitions: input._states.length >= 2
          ? [`${input._states[0]}_to_${input._states[input._states.length - 1]}`]
          : [],
      },
    ]
    : [];
  const semantic_traits = {
    _patterns: [],
    _domain: { _value: "list_tracker", _state: "inferred", _confidence: 0.8 },
    _core_objects: [
      {
        _id: input._entity_id,
        _label: input._entity_title ?? input._entity_id,
        _value: input._entity_id,
        _state: "explicit",
        _confidence: 0.9,
      },
    ],
    _object_lifecycle: lifecycle,
    _user_actions: [],
    _usage_pattern: { _value: "single_user", _state: "inferred", _confidence: 0.8 },
    _audience_scope: { _value: "self", _state: "inferred", _confidence: 0.8 },
    _collaboration_model: { _value: "single_user", _state: "inferred", _confidence: 0.8 },
    _interface_type: { _value: "list", _state: "inferred", _confidence: 0.8 },
    _persistence_needs: [],
    _automation_ai_requirements: [],
    _confirmed_decision_ids: [],
    _optional_decision_ids: [],
    _interface_expectations: [],
    _persistence_constraints: [],
    _capability_constraints: [],
  };
  const entity = {
    _id: input._entity_id,
    _title: input._entity_title ?? input._entity_id,
    _fields: input._fields,
  };
  return {
    _version: 1,
    _stage: "building",
    _vision: `Build ${input._entity_id}.`,
    _goal: `Build ${input._entity_id}.`,
    _summary: `Build ${input._entity_id}.`,
    _semantic_generation_plan: {
      _type: "xvibe-semantic-generation-plan",
      _version: XVIBE_SEMANTIC_GENERATION_PLAN_VERSION,
      _source: "confirmed_initial_plan",
      _entities: [entity],
      _views: [],
      _flows: input._flows,
      _modules: [],
      _semantic_context: semantic_traits,
      _semantic_traits: semantic_traits,
    },
    _confirmed_initial_plan: {
      _proposed_entities: [entity],
      _proposed_flows: input._flows,
      _semantic_traits: semantic_traits,
    },
    _proposed: {
      _entities: [entity],
      _views: [],
      _flows: input._flows,
      _server_modules: [],
    },
    _current_focus: "Semantic Flow Test",
    _completed: [],
    _achievements: [],
    _milestones: [
      {
        _id: "semantic-flow-test",
        _title: "Semantic Flow Test",
        _items: input._flows.map((flow) => ({
          _id: `${flow._id}-flow`,
          _title: `${flow._title} flow`,
          _completed: false,
        })),
      },
    ],
    _parking_lot: [],
    _decisions: [],
    _notes: [],
    _updated_at: new Date(0).toISOString(),
  };
}

function confirmed_semantic_crud_memory(input: {
  _entities: any[];
  _views?: any[];
  _flows?: any[];
  _current_focus?: string;
  _milestones?: any[];
}): any {
  return {
    _version: 1,
    _stage: "building",
    _vision: "Confirmed CRUD recommendation test.",
    _goal: "Confirmed CRUD recommendation test.",
    _summary: "Confirmed CRUD recommendation test.",
    _semantic_generation_plan: {
      _type: "xvibe-semantic-generation-plan",
      _version: XVIBE_SEMANTIC_GENERATION_PLAN_VERSION,
      _source: "confirmed_initial_plan",
      _selected_app_type: "custom",
      _inferred_archetype: "record_management",
      _scope: "business",
      _goal: "Confirmed CRUD recommendation test.",
      _summary: "Confirmed CRUD recommendation test.",
      _initial_vision: "Confirmed CRUD recommendation test.",
      _entities: input._entities,
      _views: input._views ?? [],
      _flows: input._flows ?? [],
      _modules: [],
      _capabilities: [],
      _milestones: [],
      _answers: {},
      _facts: [],
      _assumptions: [],
      _confirmed_decisions: [],
      _inferred_assumptions: [],
      _readiness_summary: {
        _proposed_entities: input._entities.map((entity) => entity._id),
        _proposed_views: (input._views ?? []).map((view) => view._id),
        _proposed_flows: (input._flows ?? []).map((flow) => flow._id),
        _milestones: [],
      },
      _warnings: [],
    },
    _confirmed_initial_plan: {
      _type: "project-plan",
      _status: "confirmed",
    },
    _proposed: {
      _entities: input._entities,
      _views: input._views ?? [],
      _flows: input._flows ?? [],
      _server_modules: [],
    },
    _current_focus: input._current_focus ?? "CRUD Recommendations",
    _completed: [],
    _achievements: [],
    _milestones: input._milestones ?? [],
    _parking_lot: [],
    _decisions: [],
    _notes: [],
    _updated_at: new Date(0).toISOString(),
  };
}

async function assert_plan_aware_crud_recommendation_matrix(): Promise<void> {
  const original_get_module = (_x as any).getModule;
  const original_execute = (_x as any).execute;
  const memory_by_app: Record<string, any> = {};
  try {
    (_x as any).getModule = (name: string) => {
      if (name === "server-xvm") {
        return { _work_folder: "/tmp/xvibe-plan-aware-crud-test" };
      }
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };
    (_x as any).execute = async (cmd: any) => {
      if (cmd?._module === "server-xvm" && cmd?._op === "get-project-memory") {
        const memory = memory_by_app[cmd._params?._app_id];
        return memory
          ? { _ok: true, _result: { _memory: memory } }
          : { _ok: false, _error: "not_found" };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "get_app") {
        if (cmd._params?._app_id === "crud-recommend-server-refresh") {
          return {
            _ok: true,
            _result: {
              _entity_ids: ["shopping_item"],
              _view_ids: ["create-shopping_item", "shopping_item-list"],
              _flow_ids: ["create-shopping_item", "update-shopping_item", "delete-shopping_item"],
            },
          };
        }
        return {
          _ok: true,
          _result: {
            _entity_ids: [],
            _view_ids: [],
            _flow_ids: [],
          },
        };
      }
      throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
    };

  const single_plan = await ready_personal_shopping_list_plan();
  const single_memory = shopping_list_guide_memory(single_plan);
  memory_by_app["crud-recommend-single"] = single_memory;
  const single = await new XVibeIntentEngine().analyze({
    _message: "Suggest CRUD",
    _runtime_context: {
      _app_id: "crud-recommend-single",
      _env: "test",
      _project_memory: single_memory,
      _available_artifacts: {
        _entities: [],
        _views: [],
        _flows: [],
      },
    },
  });
  assert.equal(single._ok, true);
  assert.equal(single._processor, "CrudProcessor");
  assert.equal(single._intent?._artifact_type, "execution-graph");
  assert.equal(single._intent?._artifact_request?._status, "recommended");
  assert.equal(single._intent?._artifact_request?._primary?._entity_id, "shopping_item");
  assert.equal(single._intent?._artifact_request?._primary?._title, "Set up shopping item management");
  assert.equal(
    single._intent?._artifact_request?._recommendations?.some((item: any) =>
      item._entity_id === "shopping_list"
    ),
    false,
  );
  assert.equal(single._intent?._actions[0]?._execution_payload?._op, "execute-execution-graph");
  assert.equal(single._intent?._actions[0]?._execution_payload?._params?._entity_name, "shopping_item");
  assert.equal(single._intent?._actions[0]?._expected_artifacts?.length, 7);

  let multiple_plan = await analyze_prompt("I want to build shopping list for myself");
  const list_structure_question = find_question(multiple_plan, "list_structure");
  multiple_plan = apply_answer_with_question(multiple_plan, list_structure_question, "Multiple named lists");
  multiple_plan = apply_answer_direct(multiple_plan, "list_item_fields", ["Quantity", "Store"]);
  multiple_plan = apply_answer_direct(multiple_plan, "completed_item_behavior", "Move them to a separate history view");
  memory_by_app["crud-recommend-multiple"] = shopping_list_guide_memory(multiple_plan);
  const multiple = await new XVibeIntentEngine().analyze({
    _message: "Which CRUD should I add?",
    _runtime_context: {
      _app_id: "crud-recommend-multiple",
      _env: "test",
      _project_memory: shopping_list_guide_memory(multiple_plan),
      _available_artifacts: {
        _entities: [],
        _views: [],
        _flows: [],
      },
    },
  });
  const multiple_recommendations = multiple._intent?._artifact_request?._recommendations ?? [];
  assert.equal(multiple._processor, "CrudProcessor");
  assert.equal(multiple_recommendations[0]?._entity_id, "shopping_list");
  assert.equal(multiple_recommendations[1]?._entity_id, "shopping_item");
  assert.match(multiple_recommendations[1]?._dependency_reason ?? "", /shopping_list|Shopping List/u);

  const business_memory = confirmed_semantic_crud_memory({
    _entities: [
      { _id: "customer", _title: "Customer", _fields: ["name", "email"] },
      { _id: "deal", _title: "Deal", _fields: ["name", "customer_id", "stage"] },
    ],
    _views: [
      { _id: "customers", _title: "Customers" },
      { _id: "deals", _title: "Deals" },
    ],
    _flows: [
      { _id: "create_customer", _title: "Create Customer" },
      { _id: "edit_customer", _title: "Edit Customer" },
      { _id: "delete_customer", _title: "Delete Customer" },
      { _id: "create_deal", _title: "Create Deal" },
      { _id: "edit_deal", _title: "Edit Deal" },
      { _id: "delete_deal", _title: "Delete Deal" },
      { _id: "archive_deal", _title: "Archive Deal" },
    ],
  });
  memory_by_app["crud-recommend-business"] = business_memory;
  const business = await new XVibeIntentEngine().analyze({
    _message: "Suggest the next CRUD capability",
    _runtime_context: {
      _app_id: "crud-recommend-business",
      _env: "test",
      _project_memory: business_memory,
    },
  });
  const business_recommendations = business._intent?._artifact_request?._recommendations ?? [];
  assert.equal(business._processor, "CrudProcessor");
  assert.equal(business_recommendations.length, 2);
  assert.equal(business_recommendations[0]?._entity_id, "customer");
  assert.equal(business_recommendations[1]?._entity_id, "deal");
  assert.equal(JSON.stringify(business_recommendations).includes("archive_deal"), false);

  memory_by_app["crud-recommend-read-only"] = confirmed_semantic_crud_memory({
    _entities: [{ _id: "catalog_item", _title: "Catalog Item", _fields: ["name"] }],
    _views: [{ _id: "catalog", _title: "Catalog" }],
    _flows: [{ _id: "list_catalog_item", _title: "List Catalog Item" }],
  });
  const read_only = await new XVibeIntentEngine().analyze({
    _message: "Recommend CRUD",
    _runtime_context: {
      _app_id: "crud-recommend-read-only",
      _env: "test",
    },
  });
  assert.equal(read_only._processor, "CrudProcessor");
  assert.equal(read_only._intent?._artifact_request?._status, "foundation-exists");
  assert.equal(read_only._intent?._artifact_request?._recommendations?.length, 0);

  memory_by_app["crud-recommend-existing"] = single_memory;
  const duplicate = await new XVibeIntentEngine().analyze({
    _message: "Suggest CRUD",
    _runtime_context: {
      _app_id: "crud-recommend-existing",
      _env: "test",
      _project_memory: single_memory,
      _available_artifacts: {
        _entities: ["shopping_item"],
        _views: ["create-shopping_item", "shopping_item-list"],
        _flows: ["create-shopping_item", "update-shopping_item", "delete-shopping_item"],
      },
    },
  });
  assert.equal(duplicate._intent?._artifact_request?._status, "foundation-exists");
  assert.equal(duplicate._intent?._artifact_request?._existing_entities?.includes("shopping_item"), true);

  memory_by_app["crud-recommend-server-refresh"] = single_memory;
  const refreshed_duplicate = await new XVibeIntentEngine().analyze({
    _message: "Suggest CRUD",
    _runtime_context: {
      _app_id: "crud-recommend-server-refresh",
      _env: "test",
      _available_artifacts: {
        _views: ["create-shopping_item", "shopping_item-list"],
        _flows: ["create-shopping_item", "update-shopping_item", "delete-shopping_item"],
      },
    },
  });
  assert.equal(refreshed_duplicate._intent?._artifact_request?._status, "foundation-exists");
  assert.equal(
    refreshed_duplicate._intent?._artifact_request?._existing_entities?.includes("shopping_item"),
    true,
  );

  memory_by_app["crud-recommend-unconfirmed"] = {
    ...single_memory,
    _stage: "planning",
    _confirmed_initial_plan: undefined,
  };
  const unconfirmed = await new XVibeIntentEngine().analyze({
    _message: "Suggest CRUD",
    _runtime_context: {
      _app_id: "crud-recommend-unconfirmed",
      _env: "test",
    },
  });
  assert.equal(unconfirmed._processor, "PlanningSessionProcessor");
  assert.equal(unconfirmed._intent?._artifact_type, "project-plan");
  assert.equal(unconfirmed._intent?._artifact_request?._status, "planning-required");

  const guide_memory = confirmed_semantic_crud_memory({
    _entities: [{ _id: "customer", _title: "Customer", _fields: ["name", "email"] }],
    _views: [{ _id: "customers", _title: "Customers" }],
    _flows: [
      { _id: "create_customer", _title: "Create Customer" },
      { _id: "edit_customer", _title: "Edit Customer" },
      { _id: "delete_customer", _title: "Delete Customer" },
    ],
    _current_focus: "Customer Management",
    _milestones: [
      {
        _id: "customer-management",
        _title: "Customer Management",
        _items: [
          {
            _id: "customer-crud",
            _title: "Customer CRUD",
            _completed: false,
          },
        ],
      },
    ],
  });
  memory_by_app["crud-guide"] = guide_memory;
  const guide = new GuideRecommendationEngine().recommend({
    _app_id: "crud-guide",
    _env: "test",
    _project_memory: guide_memory,
    _runtime_assets: {
      _entities: [],
      _views: [],
      _flows: [],
      _modules: [],
    },
    _runtime_skills: {
      _modules: [
        {
          _name: "xvibe",
          _ops: [{ _name: "execute-execution-graph" }],
        },
      ],
    },
  });
  assert.equal(guide?._type, "crud");
  assert.equal(guide?._title, "Set up customer management");
  assert.equal(
    guide?._reason,
    "Create the customer data, screens, and actions needed to add, view, edit, and remove customers.",
  );
  assert.equal(guide?._title.includes("CRUD"), false);
  assert.equal(guide?._reason.includes("CRUD"), false);
  assert.equal(guide?._action._prompt, "Create Customer CRUD with fields: name, email.");
  assert.equal(guide?._action._artifact_type, "execution-graph");
  assert.equal(guide?._action._artifact_request?._entity_name, "customer");
  assert.equal(guide?._action._execution_payload?._op, "execute-execution-graph");
  const guide_route = await new XVibeIntentEngine().analyze({
    _message: guide?._action._prompt ?? "",
    _runtime_context: {
      _app_id: "crud-guide",
      _env: "test",
      _guide_active_recommendation: guide ?? undefined,
      _project_memory: guide_memory,
    },
  });
  assert.equal(guide_route._processor, "CrudProcessor");
  assert.equal(guide_route._intent?._artifact_type, "execution-graph");
  assert.equal(guide_route._intent?._artifact_request?._entity_name, "customer");
  assert.equal(guide_route._intent?._actions[0]?._execution_payload?._op, "execute-execution-graph");

  const product_memory = confirmed_semantic_crud_memory({
    _entities: [{ _id: "product", _title: "Product", _fields: ["name", "price", "category", "status"] }],
    _views: [{ _id: "products", _title: "Products" }],
    _flows: [
      { _id: "create_product", _title: "Create Product" },
      { _id: "edit_product", _title: "Edit Product" },
      { _id: "delete_product", _title: "Delete Product" },
    ],
    _current_focus: "Product Management",
    _milestones: [
      {
        _id: "product-management",
        _title: "Product Management",
        _items: [
          {
            _id: "product-management",
            _title: "Product management",
            _completed: false,
          },
        ],
      },
    ],
  });
  const product_guide = new GuideRecommendationEngine().recommend({
    _app_id: "crud-product-guide",
    _env: "test",
    _project_memory: product_memory,
    _runtime_assets: {
      _entities: [{ _id: "product" }],
      _views: [],
      _flows: [],
      _modules: [],
    },
  });
  assert.equal(product_guide?._type, "crud");
  assert.equal(product_guide?._title, "Set up product management");
  assert.equal(product_guide?._reason.includes("CRUD"), false);
  assert.equal(
    product_guide?._action._prompt,
    "Create Product CRUD with fields: name, price, category, status.",
  );
  assert.equal(product_guide?._action._artifact_request?._entity_name, "product");
  assert.equal(
    product_guide?._action._artifact_request?._existing_artifacts?.includes("entity:product"),
    true,
  );
  assert.equal(
    product_guide?._action._artifact_request?._missing_artifacts?.includes("entity:product"),
    false,
  );
  assert.equal(product_guide?._action._execution_payload?._params?._entity_name, "product");
  } finally {
    (_x as any).execute = original_execute;
    (_x as any).getModule = original_get_module;
  }
}

function semantic_routing_test_view(): any {
  return {
    _id: "main",
    _type: "view",
    _children: [
      {
        _id: "main-heading",
        _type: "label",
        _text: "Dashboard",
      },
      {
        _id: "records-table",
        _type: "table",
        _columns: [],
      },
      {
        _id: "primary-content",
        _type: "xsection",
        _children: [],
      },
      {
        _id: "empty-state",
        _type: "label",
        _text: "No records yet.",
      },
    ],
  };
}

function semantic_view_edit_response(params: Record<string, unknown>): any {
  return {
    _message_type: "edit",
    _execution_level: "deterministic",
    _should_mutate: true,
    _confidence: 0.91,
    _reason: "Route visual edit through structured view editing.",
    _actions: [
      {
        _id: "semantic-view-edit",
        _title: "Apply view edit",
        _description: "Apply the requested visual change.",
        _action_type: "apply-view-edit",
        _status: "suggested",
        _requires_approval: true,
        _params: params,
      },
    ],
  };
}

function semantic_reply_response(message: string): any {
  return {
    _message_type: "conversation",
    _execution_level: "none",
    _should_mutate: false,
    _confidence: 0.82,
    _reason: "Conversational response.",
    _actions: [
      {
        _id: "semantic-reply",
        _title: "Reply",
        _description: message,
        _action_type: "reply",
        _status: "suggested",
        _requires_approval: false,
        _params: {
          _message: message,
        },
      },
    ],
  };
}

async function assert_conversation_intent_routing_arbitration(): Promise<void> {
  const original_execute = (_x as any).execute;
  const original_get_module = (_x as any).getModule;
  const original_semantic_enabled = process.env.XVIBE_SEMANTIC_INTENT_ENABLED;
  const original_semantic_max_prompt = process.env.XVIBE_SEMANTIC_INTENT_MAX_PROMPT_CHARS;
  const semantic_messages: string[] = [];
  const semantic_payload_sizes: number[] = [];
  const semantic_payloads: any[] = [];
  const view = semantic_routing_test_view();
  let server_view = view;
  const dashboard_xui_types = [
    "stack",
    "toolbar",
    "igroup",
    "xselect",
    "search",
    "scroll",
    "toast",
    "xsection",
  ];
  const runtime_context = {
    _app_id: "intent-routing-test",
    _env: "test",
    _active_view_id: "main",
    _current_view: view,
    _allowed_xui_objects: dashboard_xui_types,
    _runtime_skills: {
      _objects: dashboard_xui_types.map((type) => ({
        _id: type,
        _xui_objects: [type],
      })),
    },
    _runtime_assets: {
      _views: [{ _id: "main" }, { _id: "settings" }],
      _entities: [{ _id: "customer" }, { _id: "main_view" }],
      _flows: [{ _id: "archive_customer" }],
      _modules: [],
      _app: {
        _view_ids: ["main", "settings"],
        _entity_ids: ["customer", "main_view"],
        _flow_ids: ["archive_customer"],
      },
    },
    _available_artifacts: {
      _views: ["main", "settings"],
      _entities: ["customer", "main_view"],
      _flows: ["archive_customer"],
    },
  };

  try {
    process.env.XVIBE_SEMANTIC_INTENT_ENABLED = "true";
    process.env.XVIBE_SEMANTIC_INTENT_MAX_PROMPT_CHARS = "6000";
    (_x as any).getModule = () => undefined;
    (_x as any).execute = async (cmd: any) => {
      if (cmd?._module === "server-xvm" && cmd?._op === "list_views") {
        return { _ok: true, _result: { _views: ["main", "settings"] } };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "get_view") {
        return { _ok: true, _result: { _view: server_view } };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "list_entities") {
        return { _ok: true, _result: { _entities: [] } };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "get_entity") {
        return { _ok: false, _error: "not_found" };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "list_flows") {
        return { _ok: true, _result: { _flows: [] } };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "get_flow") {
        return { _ok: false, _error: "not_found" };
      }
      throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
    };

    const engine = new XVibeIntentEngine({
      _semantic_generate_json: async (input) => {
        const message = String((input.context as any)?._request?._message ?? "");
        semantic_messages.push(message);
        semantic_payloads.push(input);
        semantic_payload_sizes.push(
          input.prompt.length +
            input.system.length +
            JSON.stringify(input.context).length,
        );
        if (message === "make the heading bigger") {
          return semantic_view_edit_response({
            _view_id: "main",
            _target_id: "main-heading",
            _target_type: "label",
            _edit_action: "set-style",
            _style_property: "fontSize",
            _style_value: "32px",
          });
        }
        if (message === "change the empty-state text") {
          return semantic_view_edit_response({
            _view_id: "main",
            _target_id: "empty-state",
            _target_type: "label",
            _edit_action: "set-property",
            _property_name: "_text",
            _property_value: "Nothing to show yet.",
          });
        }
        if (message === "add title to main view") {
          return semantic_view_edit_response({
            _view_id: "main",
            _target_id: "main",
            _target_type: "view",
            _edit_action: "add-child-component",
            _component_type: "label",
            _text: "Title",
            _semantic_non_executable_reason: "unsupported_edit_action",
          });
        }
        if (message === "add title label to main view") {
          return semantic_view_edit_response({
            _view_id: "main",
            _target_id: "main",
            _target_type: "view",
            _edit_action: "set-property",
            _property_name: "_text",
            _property_value: "Title",
          });
        }
        if (message === "add button to main view") {
          return semantic_view_edit_response({
            _view_id: "main",
            _target_id: "main",
            _target_type: "view",
            _edit_action: "set-property",
            _property_name: "_text",
            _property_value: "Add",
          });
        }
        if (message === "change main view") {
          return semantic_view_edit_response({
            _view_id: "main",
            _target_id: "main",
            _target_type: "view",
            _edit_action: "set-property",
            _property_name: "class",
            _property_value: "updated",
          });
        }
        if (message === "put a button under the table") {
          return semantic_view_edit_response({
            _view_id: "main",
            _target_id: "records-table",
            _target_type: "table",
            _edit_action: "add-child",
            _child: {
              _id: "records-table-action",
              _type: "button",
              _text: "Add record",
            },
          });
        }
        if (message === "add a search bar") {
          return semantic_view_edit_response({
            _view_id: "main",
            _target_id: "main",
            _target_type: "view",
            _edit_action: "add-child",
            _child: {
              _id: "main-search",
              _type: "input",
              placeholder: "Search",
            },
          });
        }
        if (message === "add search bar to main") {
          return semantic_view_edit_response({
            _view_id: "main",
            _target_id: "main",
            _target_type: "view",
            _edit_action: "add-child",
            _child: {
              _id: "main-search",
              _type: "input",
              placeholder: "Search",
            },
          });
        }
        if (message === "add status summary to main") {
          return semantic_view_edit_response({
            _view_id: "main",
            _target_id: "main",
            _target_type: "view",
            _edit_action: "add-child",
            _child: {
              _id: "status-summary-test",
              _type: "status-summary",
              _title: "Lifecycle",
              _states: ["active", "completed"],
            },
          });
        }
        if (message === "add unsupported nested panel") {
          return semantic_view_edit_response({
            _view_id: "main",
            _target_id: "main",
            _target_type: "view",
            _edit_action: "add-child",
            _child: {
              _id: "supported-wrapper",
              _type: "xsection",
              _children: [
                {
                  _id: "unsupported-nested-panel",
                  _type: "made-up-panel",
                },
              ],
            },
          });
        }
        if (message === "add supported nested labels") {
          return semantic_view_edit_response({
            _view_id: "main",
            _target_id: "main",
            _target_type: "view",
            _edit_action: "add-child",
            _child: {
              _id: "supported-nested-section",
              _type: "xsection",
              _children: [
                {
                  _id: "supported-nested-label",
                  _type: "label",
                  _text: "Ready",
                },
                {
                  _id: "supported-nested-button",
                  _type: "button",
                  _text: "Open",
                },
              ],
            },
          });
        }
        if (message === "do imaginary view thing") {
          return semantic_view_edit_response({
            _view_id: "main",
            _target_id: "main-heading",
            _target_type: "label",
            _edit_action: "teleport-object",
          });
        }
        if (message === "move this section to the top") {
          return semantic_reply_response("Which section should I move?");
        }
        if (message === "What is the purpose of this screen?") {
          return semantic_reply_response("This screen shows the current dashboard.");
        }
        return semantic_view_edit_response({
          _view_id: "main",
          _target_id: "main",
          _target_type: "view",
          _edit_action: "add-child",
          _child: {
            _id: "main-title",
            _type: "label",
            _text: "Title",
          },
        });
      },
    });

    const title_route = await engine.analyze({
      _message: "add title to main view",
      _runtime_context: runtime_context,
    });
    assert.equal(title_route._ok, true);
    assert.equal(title_route._processor, "SemanticIntentProcessor");
    assert.equal(title_route._intent?._artifact_type, undefined);
    assert.equal(title_route._intent?._message_type, "edit");
    assert.equal(title_route._intent?._execution_level, "deterministic");
    assert.equal(title_route._intent?._actions[0]?._action_type, "apply-view-edit");
    assert.equal(title_route._intent?._actions[0]?._executable, true);
    assert.equal(title_route._intent?._actions[0]?._non_executable_reason, undefined);
    assert.equal(title_route._intent?._actions[0]?._execution_payload?._op, "apply-view-edit");
    assert.equal(title_route._intent?._actions[0]?._execution_payload?._params?._view_id, "main");
    assert.equal(title_route._intent?._actions[0]?._execution_payload?._params?._edit_action, "add-child");
    assert.equal(title_route._intent?._actions[0]?._execution_payload?._params?._target_id, "main");
    assert.equal(title_route._intent?._actions[0]?._execution_payload?._params?._child?._type, "label");
    assert.equal(title_route._intent?._actions[0]?._execution_payload?._params?._child?._id, "main-title");
    assert.equal(
      JSON.stringify(title_route._intent?._actions[0]).includes("unsupported_edit_action"),
      false,
    );

    const title_label_route = await engine.analyze({
      _message: "add title label to main view",
      _runtime_context: runtime_context,
    });
    assert.equal(title_label_route._ok, true);
    assert.equal(title_label_route._processor, "SemanticIntentProcessor");
    assert.equal(title_label_route._intent?._actions[0]?._execution_payload?._op, "apply-view-edit");
    assert.equal(title_label_route._intent?._actions[0]?._execution_payload?._params?._edit_action, "add-child");

    const button_route = await engine.analyze({
      _message: "add button to main view",
      _runtime_context: runtime_context,
    });
    assert.equal(button_route._ok, true);
    assert.equal(button_route._processor, "SemanticIntentProcessor");
    assert.equal(button_route._intent?._actions[0]?._executable, true);
    assert.equal(button_route._intent?._actions[0]?._execution_payload?._params?._edit_action, "add-child");
    assert.equal(button_route._intent?._actions[0]?._execution_payload?._params?._child?._type, "button");

    const search_route = await engine.analyze({
      _message: "add search bar to main",
      _runtime_context: runtime_context,
    });
    assert.equal(search_route._ok, true);
    assert.equal(search_route._processor, "SemanticIntentProcessor");
    assert.equal(search_route._intent?._actions[0]?._executable, true);
    assert.equal(search_route._intent?._actions[0]?._execution_payload?._params?._edit_action, "add-child");
    assert.equal(search_route._intent?._actions[0]?._execution_payload?._params?._child?._type, "input");

    const status_summary_route = await engine.analyze({
      _message: "add status summary to main",
      _runtime_context: runtime_context,
    });
    assert.equal(status_summary_route._ok, true);
    assert.equal(status_summary_route._processor, "SemanticIntentProcessor");
    assert.equal(status_summary_route._intent?._actions[0]?._executable, true);
    assert.equal(
      status_summary_route._intent?._actions[0]?._execution_payload?._params?._child?._type,
      "section",
    );
    assert.equal(
      JSON.stringify(status_summary_route._intent?._actions[0]?._execution_payload?._params?._child)
        .includes("\"_type\":\"status-summary\""),
      false,
    );

    const unsupported_nested_route = await engine.analyze({
      _message: "add unsupported nested panel",
      _runtime_context: runtime_context,
    });
    assert.equal(unsupported_nested_route._ok, true);
    assert.equal(unsupported_nested_route._processor, "SemanticIntentProcessor");
    assert.equal(unsupported_nested_route._intent?._actions[0]?._executable, false);
    assert.equal(
      unsupported_nested_route._intent?._actions[0]?._non_executable_reason,
      XVIBE_UNSUPPORTED_XUI_TYPE,
    );
    assert.equal(unsupported_nested_route._intent?._actions[0]?._execution_payload, undefined);
    assert.equal(
      JSON.stringify(unsupported_nested_route._intent?._actions[0]?._params?._semantic_non_executable_details)
        .includes("unsupported-nested-panel"),
      true,
    );

    const supported_nested_route = await engine.analyze({
      _message: "add supported nested labels",
      _runtime_context: runtime_context,
    });
    assert.equal(supported_nested_route._ok, true);
    assert.equal(supported_nested_route._processor, "SemanticIntentProcessor");
    assert.equal(supported_nested_route._intent?._actions[0]?._executable, true);
    assert.equal(
      supported_nested_route._intent?._actions[0]?._execution_payload?._params?._child?._children?.[0]?._type,
      "label",
    );

    const unknown_action_route = await engine.analyze({
      _message: "do imaginary view thing",
      _runtime_context: runtime_context,
    });
    assert.equal(unknown_action_route._ok, true);
    assert.equal(unknown_action_route._processor, "SemanticIntentProcessor");
    assert.equal(unknown_action_route._intent?._actions[0]?._executable, false);
    assert.equal(
      unknown_action_route._intent?._actions[0]?._non_executable_reason,
      "unsupported_edit_action",
    );
    assert.equal(unknown_action_route._intent?._actions[0]?._execution_payload, undefined);

    server_view = {
      ...view,
      _children: [
        ...view._children,
        {
          _id: "bad-existing-summary",
          _type: "status-summary",
        },
      ],
    };
    const corrupted_view_route = await engine.analyze({
      _message: "add title to main view",
      _runtime_context: {
        ...runtime_context,
        _current_view: server_view,
      },
    });
    assert.equal(corrupted_view_route._ok, true);
    assert.equal(corrupted_view_route._processor, "SemanticIntentProcessor");
    assert.equal(corrupted_view_route._intent?._actions[0]?._executable, false);
    assert.equal(
      corrupted_view_route._intent?._actions[0]?._non_executable_reason,
      XVIBE_UNSUPPORTED_XUI_TYPE,
    );
    const corrupted_details =
      JSON.stringify(corrupted_view_route._intent?._actions[0]?._params?._semantic_non_executable_details);
    assert.equal(corrupted_details.includes("bad-existing-summary"), true);
    assert.equal(corrupted_details.includes("status-summary"), true);
    server_view = view;

    const heading_route = await engine.analyze({
      _message: "make the heading bigger",
      _runtime_context: runtime_context,
    });
    assert.equal(heading_route._ok, true);
    assert.equal(heading_route._processor, "SemanticIntentProcessor");
    assert.equal(heading_route._intent?._actions[0]?._executable, true);
    assert.equal(heading_route._intent?._actions[0]?._execution_payload?._params?._target_id, "main-heading");
    assert.equal(heading_route._intent?._actions[0]?._execution_payload?._params?._edit_action, "set-style");

    const visual_prompts = [
      "put a button under the table",
      "make the heading bigger",
      "add a search bar",
      "add search bar to main",
      "add button to main view",
      "move this section to the top",
      "change the empty-state text",
    ];
    for (const prompt of visual_prompts) {
      const result = await engine.analyze({
        _message: prompt,
        _runtime_context: runtime_context,
      });
      assert.equal(result._ok, true, prompt);
      assert.equal(result._processor, "SemanticIntentProcessor", prompt);
      assert.notEqual(result._intent?._artifact_type, "crud-evolution", prompt);
      assert.notEqual(result._intent?._artifact_type, "execution-graph", prompt);
    }

    const clarify_route = await engine.analyze({
      _message: "move this section to the top",
      _runtime_context: runtime_context,
    });
    assert.equal(clarify_route._intent?._message_type, "conversation");
    assert.equal(clarify_route._intent?._should_mutate, false);
    assert.equal(clarify_route._intent?._artifact_type, undefined);
    assert.equal(JSON.stringify(clarify_route._intent).includes("missing executable payload"), false);
    assert.equal(JSON.stringify(clarify_route._intent).includes("missing_executable_payload"), false);

    const question_route = await engine.analyze({
      _message: "What is the purpose of this screen?",
      _runtime_context: runtime_context,
    });
    assert.equal(question_route._processor, "SemanticIntentProcessor");
    assert.equal(question_route._intent?._message_type, "conversation");
    assert.equal(question_route._intent?._actions[0]?._action_type, "reply");

    const ambiguous_root_route = await engine.analyze({
      _message: "change main view",
      _runtime_context: runtime_context,
    });
    assert.equal(ambiguous_root_route._processor, "SemanticIntentProcessor");
    assert.equal(ambiguous_root_route._intent?._message_type, "conversation");
    assert.equal(ambiguous_root_route._intent?._should_mutate, false);
    assert.equal(ambiguous_root_route._intent?._actions[0]?._action_type, "ask-user");
    assert.equal(ambiguous_root_route._intent?._artifact_type, undefined);

    const add_field_route = await engine.analyze({
      _message: "Add field email to customer",
      _runtime_context: runtime_context,
    });
    assert.equal(add_field_route._processor, "AddFieldProcessor");
    assert.equal(add_field_route._intent?._artifact_type, "crud-evolution");
    assert.equal(add_field_route._intent?._artifact_request?._operation, "add-field");
    assert.equal(add_field_route._intent?._artifact_request?._entity_name, "customer");

    const crud_route = await engine.analyze({
      _message: "Create Customer CRUD with fields: name, email.",
      _runtime_context: runtime_context,
    });
    assert.equal(crud_route._processor, "CrudProcessor");
    assert.equal(crud_route._intent?._artifact_type, "execution-graph");
    assert.equal(crud_route._intent?._artifact_request?._entity_name, "customer");

    const table_route = await engine.analyze({
      _message: "Create table for customer",
      _runtime_context: runtime_context,
    });
    assert.equal(table_route._processor, "TableProcessor");
    assert.equal(table_route._intent?._artifact_type, "table");
    assert.equal(table_route._intent?._artifact_request?._entity_name, "customer");

    const view_crud_route = await engine.analyze({
      _message: "Create main view CRUD with fields: title",
      _runtime_context: runtime_context,
    });
    assert.equal(view_crud_route._processor, "SemanticIntentProcessor");
    assert.notEqual(view_crud_route._intent?._artifact_type, "execution-graph");

    const large_runtime_context = {
      ...runtime_context,
      _project_memory: {
        _version: 1,
        _stage: "building" as const,
        _vision: "Large semantic routing test",
        _goal: `Keep this compact. ${"RAW_PROJECT_MEMORY_BLOAT ".repeat(500)}`,
        _summary: "RAW_PROJECT_MEMORY_SUMMARY_BLOAT ".repeat(500),
        _current_focus: "Main screen refinement",
        _completed: Array.from({ length: 200 }, (_, index) => ({
          _id: `completed-${index}`,
          _details: "RAW_COMPLETED_BLOAT ".repeat(20),
        })),
        _parking_lot: [],
        _decisions: [],
        _notes: [],
        _updated_at: new Date(0).toISOString(),
      },
      _current_view: {
        _id: "main",
        _type: "view",
        _children: Array.from({ length: 300 }, (_, index) => ({
          _id: `large-target-${index}`,
          _type: index % 2 === 0 ? "label" : "button",
          _text: `Target ${index}`,
          _large_payload: "RAW_VIEW_JSON_BLOAT ".repeat(50),
        })),
      },
      _runtime_assets: {
        _views: Array.from({ length: 500 }, (_, index) => ({
          _id: index === 0 ? "main" : `view-${index}`,
          _full_view: "RAW_RUNTIME_VIEW_BLOAT ".repeat(40),
        })),
        _entities: Array.from({ length: 500 }, (_, index) => ({
          _id: index === 0 ? "customer" : `entity-${index}`,
          _schema: { notes: "RAW_ENTITY_SCHEMA_BLOAT ".repeat(40) },
        })),
        _flows: Array.from({ length: 500 }, (_, index) => ({
          _id: index === 0 ? "archive_customer" : `flow-${index}`,
          _steps: ["RAW_FLOW_JSON_BLOAT ".repeat(40)],
        })),
        _modules: [],
        _app: {
          _view_ids: Array.from({ length: 500 }, (_, index) =>
            index === 0 ? "main" : `view-${index}`
          ),
          _entity_ids: Array.from({ length: 500 }, (_, index) =>
            index === 0 ? "customer" : `entity-${index}`
          ),
          _flow_ids: Array.from({ length: 500 }, (_, index) =>
            index === 0 ? "archive_customer" : `flow-${index}`
          ),
        },
        _starter: {
          _starter_id: "dashboard",
          _entry_view_id: "main",
          _raw: "RAW_STARTER_BLOAT ".repeat(200),
        },
      },
      _available_artifacts: {
        _views: Array.from({ length: 500 }, (_, index) =>
          index === 0 ? "main" : `view-${index}`
        ),
        _entities: Array.from({ length: 500 }, (_, index) =>
          index === 0 ? "customer" : `entity-${index}`
        ),
        _flows: Array.from({ length: 500 }, (_, index) =>
          index === 0 ? "archive_customer" : `flow-${index}`
        ),
      },
    };
    const before_large_payload_count = semantic_payloads.length;
    const large_route = await engine.analyze({
      _message: "add title label to main view",
      _runtime_context: large_runtime_context,
    });
    assert.equal(large_route._ok, true);
    assert.equal(large_route._processor, "SemanticIntentProcessor");
    const large_payload = semantic_payloads[before_large_payload_count];
    const large_payload_text =
      `${large_payload.prompt}\n${JSON.stringify(large_payload.context)}`;
    assert.equal(large_payload_text.includes("RAW_PROJECT_MEMORY_BLOAT"), false);
    assert.equal(large_payload_text.includes("RAW_VIEW_JSON_BLOAT"), false);
    assert.equal(large_payload_text.includes("RAW_RUNTIME_VIEW_BLOAT"), false);
    assert.equal(large_payload_text.includes("RAW_ENTITY_SCHEMA_BLOAT"), false);
    assert.equal(large_payload_text.includes("RAW_FLOW_JSON_BLOAT"), false);
    assert.equal(large_payload_text.includes("\"_runtime_context\""), false);
    assert.equal(large_payload_text.includes("\"_current_view\""), false);
    assert.equal(large_payload_text.includes("\"_project_memory\""), false);
    assert.ok(
      semantic_payload_sizes[before_large_payload_count] <= 6000,
      `semantic prompt should stay below configured size limit; actual=${semantic_payload_sizes[before_large_payload_count]}`,
    );
    assert.equal(large_payload_text.includes("main"), true);
    assert.equal(large_payload_text.includes("large-target-0"), true);

    const starter_primary_route = await engine.analyze({
      _message: "add title to main view",
      _runtime_context: {
        ...runtime_context,
        _runtime_assets: {
          ...runtime_context._runtime_assets,
          _starter: {
            _starter_id: "list",
            _entry_view_id: "main",
            _adaptation_targets: {
              _content_container_id: "primary-content",
            },
          },
        },
      },
    });
    assert.equal(starter_primary_route._processor, "SemanticIntentProcessor");
    assert.equal(starter_primary_route._intent?._actions[0]?._executable, true);
    assert.equal(
      starter_primary_route._intent?._actions[0]?._execution_payload?._params?._target_id,
      "primary-content",
    );
    assert.equal(
      starter_primary_route._intent?._actions[0]?._execution_payload?._params?._parent_id,
      "primary-content",
    );

    const repair_fixture = {
      _id: "main",
      _type: "view",
      _children: [
        {
          _id: "valid-sibling",
          _type: "label",
          _text: "Keep me",
        },
        {
          _id: "fixture-status-summary",
          _type: "status-summary",
          _title: "Status",
          _states: ["active", "completed"],
        },
        {
          _id: "main-title",
          _type: "label",
          _text: "Title",
        },
      ],
    };
    assert.equal(repairKnownUnsupportedXuiCompositions(repair_fixture), 1);
    assert.equal(find_json_object_by_id(repair_fixture, "valid-sibling")?._type, "label");
    assert.equal(find_json_object_by_id(repair_fixture, "main-title")?._type, "label");
    assert.equal(find_json_object_by_id(repair_fixture, "fixture-status-summary")?._type, "section");
    assert.equal(JSON.stringify(repair_fixture).includes("\"_type\":\"status-summary\""), false);

    const runtime_type_registry =
      collectXuiTypeRegistry({
        _extra_types: [
          "badge",
          "card",
          "xsection",
          "xgallery",
        ],
      });
    const preserved_runtime_type_fixture = {
      _id: "dashboard-badge",
      _type: "badge",
      _text: "Active",
    };
    assert.equal(
      repairKnownUnsupportedXuiCompositions(
        preserved_runtime_type_fixture,
        runtime_type_registry,
      ),
      0,
    );
    assert.equal(preserved_runtime_type_fixture._type, "badge");

    const runtime_registry =
	      collectXuiTypeRegistry({
        _runtime_context: {
          _allowed_xui_objects: ["runtime-custom-card"],
        },
      });
    assert.equal(runtime_registry._types.has("runtime-custom-card"), true);
    assert.equal(
      validateXuiObjectTreeTypes({
        _value: { _id: "runtime-card", _type: "runtime-custom-card" },
        _registry: runtime_registry,
      }).length,
      0,
    );
    assert.equal(
      validateXuiObjectTreeTypes({
        _value: { _id: "not-supported", _type: "not-supported-type" },
        _registry: runtime_registry,
      })[0]?._code,
      XVIBE_UNSUPPORTED_XUI_TYPE,
    );
    assert.equal(runtime_registry._types.has("status-summary"), false);

    const learned_work_folder =
      await mkdtemp(path.join(tmpdir(), "xvibe-learned-root-view-"));
    try {
      const learned_store =
        new IntentMemoryStore({
          _work_folder: learned_work_folder,
        });
      const root_learned_intent: any = {
        _message_type: "edit",
        _execution_level: "deterministic",
        _should_mutate: true,
        _confidence: 0.93,
        _reason: "verified root view title add",
        _actions: [
          {
            _id: "learned-add-title",
            _title: "Add title",
            _action_type: "apply-view-edit",
            _status: "suggested",
            _requires_approval: true,
            _params: {
              _view_id: "main",
              _target_id: "main",
              _target_type: "view",
              _parent_id: "main",
              _edit_action: "add-child",
              _child: {
                _id: "main-title",
                _type: "label",
                _text: "Title",
              },
            },
          },
        ],
      };
      const learn_root =
        await learned_store.learn({
          _app_id: "learned-root-view",
          _env: "test",
          _normalized_prompt: normalize_learned_intent_prompt("add title to main view"),
          _intent: root_learned_intent,
          _source: "semantic",
          _verified: true,
        });
      assert.equal(learn_root._ok, true, JSON.stringify(learn_root));
      if (!learn_root._ok) throw new Error("expected learned root intent");
      const learned_root_entries =
        JSON.parse(await readFile(learn_root._path, "utf8"));
      const learned_root_params =
        learned_root_entries[0]?._intent?._actions?.[0]?._params;
      assert.equal(learned_root_params?._target_id, "main");
      assert.equal(learned_root_params?._target_type, "view");

      const learned_root_engine =
        new XVibeIntentEngine({
          _intent_memory_store: learned_store,
        });
      const learned_root_route =
        await learned_root_engine.analyze({
          _message: "add title to main view",
          _runtime_context: {
            ...runtime_context,
            _app_id: "learned-root-view",
          },
        });
      assert.equal(learned_root_route._ok, true);
      assert.equal(learned_root_route._processor, "LearnedIntentProcessor");
      assert.equal(
        learned_root_route._intent?._actions[0]?._params?._target_id,
        "main",
      );
      assert.equal(
        learned_root_route._intent?._actions[0]?._params?._target_type,
        "view",
      );

      const old_placeholder_path =
        path.join(
          learned_work_folder,
          "xvm",
          "apps",
          "test",
          "learned-placeholder-root",
          "intent-memory",
          "learned-intents.json",
        );
      await mkdir(path.dirname(old_placeholder_path), { recursive: true });
      await writeFile(
        old_placeholder_path,
        JSON.stringify([
          {
            _version: 1,
            _normalized_prompt: normalize_learned_intent_prompt("add title to main view"),
            _intent: {
              ...root_learned_intent,
              _actions: [
                {
                  ...root_learned_intent._actions[0],
                  _params: {
                    ...root_learned_intent._actions[0]._params,
                    _target_id: LEARNED_SELECTED_OBJECT_PLACEHOLDERS._target_id,
                    _target_type: LEARNED_SELECTED_OBJECT_PLACEHOLDERS._target_type,
                  },
                },
              ],
            },
            _source: "semantic",
            _hits: 0,
            _created_at: new Date(0).toISOString(),
            _updated_at: new Date(0).toISOString(),
          },
        ], null, 2),
      );
      const recovered_root =
        await new LearnedIntentProcessor({
          _store: learned_store,
        }).analyze({
          _message: "add title to main view",
          _runtime_context: {
            ...runtime_context,
            _app_id: "learned-placeholder-root",
            _selected_object: undefined,
          },
        });
      assert.ok(recovered_root);
      assert.equal(recovered_root?._actions[0]?._params?._target_id, "main");
      assert.equal(recovered_root?._actions[0]?._params?._target_type, "view");

      const selection_store =
        new IntentMemoryStore({
          _work_folder: learned_work_folder,
        });
      const selection_dependent_intent: any = {
        _message_type: "edit",
        _execution_level: "deterministic",
        _should_mutate: true,
        _confidence: 0.91,
        _reason: "verified selected object edit",
        _actions: [
          {
            _id: "learned-selected-bigger",
            _title: "Make selected bigger",
            _action_type: "apply-view-edit",
            _status: "suggested",
            _requires_approval: true,
            _params: {
              _view_id: "main",
              _target_id: "main-heading",
              _target_type: "label",
              _edit_action: "set-style",
              _style_property: "fontSize",
              _style_value: "32px",
            },
          },
        ],
      };
      const learn_selected =
        await selection_store.learn({
          _app_id: "learned-selected-view",
          _env: "test",
          _normalized_prompt: normalize_learned_intent_prompt("make selected bigger"),
          _intent: selection_dependent_intent,
          _source: "semantic",
          _verified: true,
        });
      assert.equal(learn_selected._ok, true, JSON.stringify(learn_selected));
      const selected_processor =
        new LearnedIntentProcessor({
          _store: selection_store,
        });
      const missing_selection =
        await selected_processor.analyze({
          _message: "make selected bigger",
          _runtime_context: {
            ...runtime_context,
            _app_id: "learned-selected-view",
            _selected_object: undefined,
          },
        });
      assert.equal(missing_selection, null);
      assert.equal(
        selected_processor._diagnostic_reason?.(),
        "learned_intent_placeholder_missing",
      );
      const with_selection =
        await selected_processor.analyze({
          _message: "make selected bigger",
          _runtime_context: {
            ...runtime_context,
            _app_id: "learned-selected-view",
            _selected_object: {
              _json_id: "main-heading",
              _type: "label",
            },
          },
        });
      assert.ok(with_selection);
      assert.equal(with_selection?._actions[0]?._params?._target_id, "main-heading");
    } finally {
      await rm(learned_work_folder, { recursive: true, force: true });
    }

    assert.equal(semantic_messages.includes("add title to main view"), true);
    assert.equal(semantic_messages.includes("add title label to main view"), true);
    assert.equal(semantic_messages.includes("add button to main view"), true);
    assert.equal(semantic_messages.includes("add search bar to main"), true);
    assert.equal(semantic_messages.includes("Create Customer CRUD with fields: name, email."), false);
    assert.equal(semantic_messages.includes("Add field email to customer"), false);
    assert.ok(semantic_payload_sizes.every((size) => size <= 6000));
  } finally {
    (_x as any).execute = original_execute;
    (_x as any).getModule = original_get_module;
    if (original_semantic_enabled === undefined) {
      delete process.env.XVIBE_SEMANTIC_INTENT_ENABLED;
    } else {
      process.env.XVIBE_SEMANTIC_INTENT_ENABLED = original_semantic_enabled;
    }
    if (original_semantic_max_prompt === undefined) {
      delete process.env.XVIBE_SEMANTIC_INTENT_MAX_PROMPT_CHARS;
    } else {
      process.env.XVIBE_SEMANTIC_INTENT_MAX_PROMPT_CHARS =
        original_semantic_max_prompt;
    }
  }
}

function data_feature_field_by_id(draft: any, field_id: string): any {
  return draft._fields.find((field: any) => field._field_id === field_id);
}

async function assert_suggest_data_feature_operation_contract(): Promise<void> {
  const original_execute = (_x as any).execute;
  const original_get_module = (_x as any).getModule;
  const module = new XVibeModule();
  let provider_output: unknown = null;
  let provider_error: unknown = null;
  const xai_calls: any[] = [];
  const forbidden_calls: any[] = [];
  const module_lookup_calls: string[] = [];
  let artifact_calls = 0;
  let graph_calls = 0;

  (module as any).artifact_executor = {
    apply: async () => {
      artifact_calls += 1;
      throw new Error("suggest-data-feature must not create artifacts");
    },
  };
  (module as any).execution_graph_executor = {
    apply: async () => {
      graph_calls += 1;
      throw new Error("suggest-data-feature must not execute graphs");
    },
  };

  try {
    assert.ok((XVibeModule as any)._ops["suggest-data-feature"]);

    (_x as any).getModule = (name: string) => {
      module_lookup_calls.push(name);
      if (name === "xai-client") {
        throw new Error("suggest-data-feature must not inspect xai-client");
      }
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };

    (_x as any).execute = async (cmd: any) => {
      if (cmd?._module === "xai-client") {
        forbidden_calls.push(cmd);
        throw new Error("suggest-data-feature must not call xai-client");
      }
      if (cmd?._module === "xai" && cmd?._op === "generate") {
        xai_calls.push(cmd);
        if (provider_error) throw provider_error;
        return provider_output;
      }
      if (cmd?._module === "xai") {
        forbidden_calls.push(cmd);
        throw new Error(`suggest-data-feature must not require extra xai configuration via ${cmd?._op}`);
      }
      forbidden_calls.push(cmd);
      throw new Error(`Forbidden suggestion side effect ${cmd?._module}.${cmd?._op}`);
    };

    const run_suggestion = async (
      prompt: string,
      output: unknown,
      existing_draft?: any,
      error?: unknown,
    ): Promise<any> => {
      provider_output = output;
      provider_error = error ?? null;
      return (module as any)._suggest_data_feature({
        _params: {
          _app_id: "suggestion-test-app",
          _env: "test",
          _prompt: prompt,
          ...(existing_draft ? { _existing_draft: existing_draft } : {}),
        },
      });
    };

    const shopping = await run_suggestion(
      "Suggest a shopping-item manager with name, quantity, priority and purchased status.",
      {
        _ok: true,
        _result: {
          _text: JSON.stringify({
            _feature_name: "Shopping Item Manager",
            _entity_id: "Shopping Item",
            _fields: [
              { _name: "Name", _field_id: "item_name", _type: "text", _required: true },
              { _name: "Quantity", _field_id: "quantity", _type: "integer", _default: "1" },
              {
                _name: "Priority",
                _field_id: "priority",
                _type: "select",
                _options: ["Low", "Medium", "High", ""],
              },
              {
                _name: "Purchased status",
                _field_id: "purchased",
                _type: "bool",
                _default: "false",
              },
            ],
            _generation_options: {
              _entity: true,
              _list_view: true,
              _create_form: true,
              _create_flow: true,
              _update_flow: true,
              _delete_flow: false,
            },
            _assumptions: ["Single-user shopping list."],
          }),
        },
      },
    );
    assert.equal(shopping._ok, true);
    assert.equal(shopping._draft._entity_id, "shopping_item");
    assert.equal(data_feature_field_by_id(shopping._draft, "item_name")._type, "String");
    assert.equal(data_feature_field_by_id(shopping._draft, "item_name")._required, true);
    assert.equal(data_feature_field_by_id(shopping._draft, "quantity")._type, "Number");
    assert.equal(data_feature_field_by_id(shopping._draft, "quantity")._default, 1);
    assert.deepEqual(data_feature_field_by_id(shopping._draft, "priority")._options, ["Low", "Medium", "High"]);
    assert.equal(data_feature_field_by_id(shopping._draft, "purchased")._type, "Boolean");
    assert.equal(data_feature_field_by_id(shopping._draft, "purchased")._default, false);
    assert.equal(shopping._draft._generation_options._create_form, true);
    assert.equal(shopping._draft._generation_options._delete_flow, false);
    assert.equal(xai_calls[0]._params.response_format.type, "json_object");
    assert.equal(xai_calls[0]._module, "xai");
    assert.equal(xai_calls[0]._op, "generate");
    assert.match(xai_calls[0]._params._prompt, /Return one JSON object only/u);
    assert.match(xai_calls[0]._params._prompt, /Do not include .* mutation plans/u);
    assert.equal(
      xai_calls.some((cmd) => ["set_api_key", "get_provider_status", "list_providers", "set_default", "set_default_provider"].includes(cmd._op)),
      false,
    );
    assert.deepEqual(module_lookup_calls, []);

    const customer = await run_suggestion(
      "Suggest a customer tracker.",
      {
        _ok: true,
        _result: {
          _object: {
            _feature_name: "Customer Tracker",
            _entity_id: "customer",
            _fields: [
              { _name: "Customer Name", _field_id: "customer_name", _type: "String", _required: true },
              { _name: "Email", _field_id: "email", _type: "email" },
              { _name: "Status", _field_id: "status", _type: "enum", _options: ["Lead", "Active", "Inactive"] },
            ],
            _generation_options: {
              _entity: true,
              _list_view: true,
              _create_form: true,
              _create_flow: true,
              _update_flow: true,
              _delete_flow: true,
            },
          },
        },
      },
    );
    assert.equal(customer._ok, true);
    assert.equal(customer._draft._feature_name, "Customer Tracker");
    assert.equal(data_feature_field_by_id(customer._draft, "email")._type, "String");
    assert.deepEqual(data_feature_field_by_id(customer._draft, "status")._options, ["Lead", "Active", "Inactive"]);

    const todo = await run_suggestion(
      "Suggest a to-do item manager with due date and done flag.",
      {
        _ok: true,
        _result: {
          _text: JSON.stringify({
            _feature_name: "To-do Item Manager",
            _entity_id: "todo item",
            _fields: [
              { _name: "Task", _field_id: "task", _type: "String", _required: true },
              { _name: "Due Date", _field_id: "due_date", _type: "datetime" },
              { _name: "Done", _field_id: "done", _type: "checkbox", _default: false },
            ],
            _generation_options: {
              _entity: true,
              _list_view: true,
              _create_form: true,
              _create_flow: true,
              _update_flow: true,
              _delete_flow: true,
            },
          }),
        },
      },
    );
    assert.equal(todo._ok, true);
    assert.equal(todo._draft._entity_id, "todo_item");
    assert.equal(data_feature_field_by_id(todo._draft, "due_date")._type, "Date");
    assert.equal(data_feature_field_by_id(todo._draft, "done")._type, "Boolean");

    const provider_unavailable = await run_suggestion(
      "Provider unavailable.",
      null,
      undefined,
      new Error("No default XAI provider set"),
    );
    assert.equal(provider_unavailable._ok, false);
    assert.equal(
      provider_unavailable._error._code,
      "E_XVIBE_DATA_FEATURE_SUGGESTION_XAI_UNAVAILABLE",
    );
    assert.equal(provider_unavailable._error._recoverable, true);

    const invalid_api_key = await run_suggestion(
      "Invalid key.",
      null,
      undefined,
      new Error("[xai] provider 'aime' rejected API key"),
    );
    assert.equal(invalid_api_key._ok, false);
    assert.equal(
      invalid_api_key._error._code,
      "E_XVIBE_DATA_FEATURE_SUGGESTION_XAI_AUTH_INVALID",
    );
    assert.equal(invalid_api_key._error._recoverable, true);

    const xai_module_unavailable = await run_suggestion(
      "XAI module missing.",
      null,
      undefined,
      new Error("Xpell module xai not loaded"),
    );
    assert.equal(xai_module_unavailable._ok, false);
    assert.equal(
      xai_module_unavailable._error._code,
      "E_XVIBE_DATA_FEATURE_SUGGESTION_XAI_UNAVAILABLE",
    );

    const malformed_provider_response = await run_suggestion("Malformed provider response.", {
      _ok: true,
      _provider: "default",
    });
    assert.equal(malformed_provider_response._ok, false);
    assert.equal(
      malformed_provider_response._error._code,
      "E_XVIBE_DATA_FEATURE_SUGGESTION_MODEL_OUTPUT_INVALID",
    );

    const invalid_json = await run_suggestion("Broken model JSON.", {
      _ok: true,
      _result: { _text: "{not-json" },
    });
    assert.equal(invalid_json._ok, false);
    assert.equal(
      invalid_json._error._code,
      "E_XVIBE_DATA_FEATURE_SUGGESTION_MODEL_OUTPUT_INVALID",
    );

    const repaired = await run_suggestion(
      "Repair unsupported and duplicate fields.",
      {
        _ok: true,
        _result: {
          _text: JSON.stringify({
            _feature_name: "Repair Draft",
            _entity_id: "repair_draft",
            _fields: [
              { _name: "Details", _field_id: "details", _type: "Object", _default: { nested: true } },
              { _name: "Details", _field_id: "details", _type: "String" },
              { _name: "ID", _field_id: "id", _type: "String" },
              { _name: "Empty Options", _field_id: "empty_options", _type: "select", _options: ["", " "] },
            ],
            _generation_options: { _entity: false },
          }),
        },
      },
    );
    assert.equal(repaired._ok, true);
    assert.equal(data_feature_field_by_id(repaired._draft, "details")._type, "String");
    assert.ok(data_feature_field_by_id(repaired._draft, "details_2"));
    assert.equal(Boolean(data_feature_field_by_id(repaired._draft, "id")), false);
    assert.equal(data_feature_field_by_id(repaired._draft, "empty_options")._options, undefined);
    assert.equal(repaired._draft._generation_options._entity, true);
    assert.ok(repaired._draft._warnings.some((warning: string) => warning.includes("Unsupported field type")));
    assert.ok(repaired._draft._warnings.some((warning: string) => warning.includes("Duplicate field id")));

    const empty = await run_suggestion("Empty result.", {
      _ok: true,
      _result: {
        _object: {
          _feature_name: "Empty",
          _entity_id: "empty",
          _fields: [],
        },
      },
    });
    assert.equal(empty._ok, false);
    assert.equal(empty._error._code, "E_XVIBE_DATA_FEATURE_SUGGESTION_DRAFT_INVALID");

    const existing = await run_suggestion(
      "Add contacts but keep my current draft.",
      {
        _ok: true,
        _result: {
          _text: JSON.stringify({
            _feature_name: "Model Contact Manager",
            _entity_id: "model_contact",
            _fields: [
              { _name: "Name", _field_id: "name", _type: "String", _required: true },
            ],
            _generation_options: {
              _entity: true,
              _list_view: true,
              _create_form: true,
              _create_flow: true,
              _update_flow: true,
              _delete_flow: true,
            },
          }),
        },
      },
      {
        _feature_name: "Existing Contact Draft",
        _entity_id: "existing_contact",
        _fields: [
          { _name: "Internal Code", _field_id: "internal_code", _type: "String", _required: true },
        ],
      },
    );
    assert.equal(existing._ok, true);
    assert.equal(existing._draft._feature_name, "Existing Contact Draft");
    assert.equal(existing._draft._entity_id, "existing_contact");
    assert.ok(data_feature_field_by_id(existing._draft, "internal_code"));
    assert.ok(data_feature_field_by_id(existing._draft, "name"));
    assert.ok(existing._draft._warnings.some((warning: string) => warning.includes("Existing feature name")));
    assert.ok(existing._draft._warnings.some((warning: string) => warning.includes("Existing entity id")));

    assert.equal(forbidden_calls.length, 0);
    assert.equal(artifact_calls, 0);
    assert.equal(graph_calls, 0);
    assert.ok(xai_calls.every((cmd) => cmd._module === "xai" && cmd._op === "generate"));
    assert.equal(xai_calls.some((cmd) => cmd._module === "xai-client"), false);
    assert.equal(module_lookup_calls.includes("xai-client"), false);
  } finally {
    (_x as any).execute = original_execute;
    (_x as any).getModule = original_get_module;
  }
}

async function assert_crud_execution_persists_requested_schema_fields(): Promise<void> {
  const original_execute = (_x as any).execute;
  const original_get_module = (_x as any).getModule;
  const work_folder = await mkdtemp(path.join(tmpdir(), "xvibe-crud-schema-"));
  const apps_root = path.join(work_folder, "xvm", "apps");
  const app_id = "crud-schema-test";
  const env = "test";
  const requested_fields = [
    { _name: "name" },
    { _name: "quantity" },
    { _name: "category" },
    { _name: "status" },
  ];
  const system_schema = {
    _id: { _type: "ObjectId" },
    _created_at: { _type: "Date" },
    _updated_at: { _type: "Date" },
  };

  function create_state(options?: {
    _entity?: Record<string, any>;
    _drop_entity_fields_on_write?: boolean;
    _fail_view_once?: string;
    _throw_view_once?: string;
  }) {
    return {
      _entities: options?._entity
        ? { [options._entity._id]: options._entity }
        : {} as Record<string, any>,
      _views: {} as Record<string, any>,
      _flows: {} as Record<string, any>,
      _set_entity_calls: [] as any[],
      _set_flow_calls: [] as any[],
      _push_update_calls: [] as any[],
      _drop_entity_fields_on_write: options?._drop_entity_fields_on_write === true,
      _fail_view_once: options?._fail_view_once,
      _throw_view_once: options?._throw_view_once,
      _failed_view_ids: new Set<string>(),
      _thrown_view_ids: new Set<string>(),
    };
  }

  async function run_case(
    state: ReturnType<typeof create_state>,
    fields = requested_fields,
  ) {
    (_x as any).getModule = (name: string) => {
      if (name === "server-xvm") {
        return {
          _work_folder: work_folder,
          _apps_root: apps_root,
        };
      }
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };
    (_x as any).execute = async (cmd: any) => {
      if (cmd?._module !== "server-xvm") {
        throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
      }

      if (cmd._op === "list_entities") {
        return {
          _ok: true,
          _result: {
            _entities: Object.keys(state._entities).map((_id) => ({ _id })),
          },
        };
      }
      if (cmd._op === "get_entity") {
        const entity_id = cmd._params?._entity_id;
        return state._entities[entity_id]
          ? { _ok: true, _result: { _entity: state._entities[entity_id] } }
          : { _ok: false, _error: "not_found" };
      }
      if (cmd._op === "set_entity") {
        state._set_entity_calls.push(cmd);
        const entity = cmd._params?._entity;
        if (typeof entity?._id === "string") {
          state._entities[entity._id] = state._drop_entity_fields_on_write
            ? { ...entity, _schema: { ...system_schema } }
            : entity;
        }
        return { _ok: true, _result: { _entity: state._entities[entity?._id] } };
      }
      if (cmd._op === "delete_entity") {
        const entity_id = cmd._params?._entity_id;
        if (typeof entity_id === "string") delete state._entities[entity_id];
        return { _ok: true, _result: { _entity_id: entity_id } };
      }
      if (cmd._op === "list_flows") {
        return {
          _ok: true,
          _result: {
            _flows: Object.keys(state._flows).map((_id) => ({ _id })),
          },
        };
      }
      if (cmd._op === "get_flow") {
        const flow_id = cmd._params?._flow_id;
        return state._flows[flow_id]
          ? { _ok: true, _result: { _flow: state._flows[flow_id] } }
          : { _ok: false, _error: "not_found" };
      }
      if (cmd._op === "set_flow") {
        const flow = cmd._params?._flow;
        state._set_flow_calls.push(cmd);
        if (typeof flow?._id === "string") state._flows[flow._id] = flow;
        return { _ok: true, _result: { _flow: flow } };
      }
      if (cmd._op === "list_views") {
        return {
          _ok: true,
          _result: {
            _views: Object.keys(state._views).map((_id) => ({ _id })),
          },
        };
      }
      if (cmd._op === "get_view") {
        const view_id = cmd._params?._view_id;
        return state._views[view_id]
          ? { _ok: true, _result: { _view: state._views[view_id] } }
          : { _ok: false, _error: "not_found" };
      }
      if (cmd._op === "push_update") {
        const view = cmd._params?._view;
        state._push_update_calls.push(cmd);
        if (
          typeof view?._id === "string" &&
          state._throw_view_once === view._id &&
          !state._thrown_view_ids.has(view._id)
        ) {
          state._thrown_view_ids.add(view._id);
          throw new Error(`Thrown persistence failure for ${view._id}`);
        }
        if (
          typeof view?._id === "string" &&
          state._fail_view_once === view._id &&
          !state._failed_view_ids.has(view._id)
        ) {
          state._failed_view_ids.add(view._id);
          return {
            _ok: false,
            _error: {
              _code: "E_TEST_LIST_WRITE_FAILED",
              _stage: "server-xvm.push_update",
              _message: `Failed to persist ${view._id}`,
            },
          };
        }
        if (typeof view?._id === "string") state._views[view._id] = view;
        return { _ok: true, _result: { _view: view } };
      }
      throw new Error(`Unexpected server-xvm op ${cmd._op}`);
    };

    return (new XVibeModule() as any)._execute_execution_graph({
      _params: {
        _app_id: app_id,
        _env: env,
        _graph_type: "crud",
        _entity_name: "shopping_item",
        _fields: fields,
      },
    });
  }

  try {
    let state = create_state();
    let result = await run_case(state);
    assert.equal(result._ok, true, JSON.stringify(result));
    assert.equal(result._summary._failed, 0, JSON.stringify(result));
    assert.equal(state._entities.shopping_item._id, "shopping_item");
    assert.deepEqual(state._entities.shopping_item._schema.name, { _type: "String" });
    assert.deepEqual(state._entities.shopping_item._schema.quantity, { _type: "Number" });
    assert.deepEqual(state._entities.shopping_item._schema.category, { _type: "String" });
    assert.deepEqual(state._entities.shopping_item._schema.status, { _type: "String" });
    assert.ok(state._flows["create-shopping_item"]);
    assert.equal(
      state._flows["create-shopping_item"]._steps[0]._command._params._data.quantity,
      "$event.quantity",
    );
    assert.equal(
      state._flows["update-shopping_item"]._steps[0]._command._op,
      "update",
    );
    assert.equal(
      state._flows["update-shopping_item"]._steps[0]._command._params._filter._id,
      "$event._id",
    );
    assert.deepEqual(
      state._flows["update-shopping_item"]._steps[0]._command._params._updates,
      {
        name: "$event._patch.name",
        quantity: "$event._patch.quantity",
        category: "$event._patch.category",
        status: "$event._patch.status",
      },
    );
    assert.deepEqual(
      state._flows["update-shopping_item"]._steps[0]._command._params._mapped_fields,
      ["name", "quantity", "category", "status"],
    );
    assert.equal(
      state._flows["delete-shopping_item"]._steps[0]._command._op,
      "delete",
    );
    assert.equal(
      state._flows["delete-shopping_item"]._steps[0]._command._params._id,
      "$event._id",
    );

    const set_entity_count = state._set_entity_calls.length;
    result = await run_case(state);
    assert.equal(result._ok, true, JSON.stringify(result));
    assert.equal(result._summary._failed, 0, JSON.stringify(result));
    assert.equal(state._set_entity_calls.length, set_entity_count);

    state = create_state({
      _entity: {
        _id: "shopping_item",
        _schema: { ...system_schema },
      },
    });
    result = await run_case(state);
    assert.equal(result._ok, true, JSON.stringify(result));
    assert.equal(result._summary._failed, 0, JSON.stringify(result));
    assert.deepEqual(state._entities.shopping_item._schema._id, system_schema._id);
    assert.deepEqual(state._entities.shopping_item._schema.quantity, { _type: "Number" });

    state = create_state({
      _entity: {
        _id: "shopping_item",
        _schema: {
          ...system_schema,
          name: { _type: "String", _required: true },
          quantity: {},
        },
      },
    });
    result = await run_case(state);
    assert.equal(result._ok, true, JSON.stringify(result));
    assert.equal(result._summary._failed, 0, JSON.stringify(result));
    assert.deepEqual(state._entities.shopping_item._schema.name, { _type: "String", _required: true });
    assert.deepEqual(state._entities.shopping_item._schema.quantity, { _type: "Number" });
    assert.equal(Object.keys(state._entities).filter((id) => id === "shopping_item").length, 1);

    state = create_state({ _drop_entity_fields_on_write: true });
    result = await run_case(state);
    assert.equal(result._ok, true, JSON.stringify(result));
    assert.ok(result._summary._failed > 0, JSON.stringify(result));
    assert.ok(JSON.stringify(result).includes("schema_verification_failed"));
    assert.ok(JSON.stringify(result).includes("quantity"));

    state = create_state({ _fail_view_once: "shopping_item-list" });
    result = await run_case(state);
    assert.equal(result._ok, true, JSON.stringify(result));
    assert.equal(result._status, "partial_failed", JSON.stringify(result));
    assert.ok(result._summary._failed > 0, JSON.stringify(result));
    assert.equal(result._failed_node?._id, "table:shopping_item-list");
    assert.equal(result._failed_node?._artifact_type, "table");
    assert.equal(result._failed_node?._artifact_id, "shopping_item-list");
    assert.equal(result._failed_node?._error?._code, "E_XVIBE_SERVER_XVM_ERROR");
    assert.equal(result._failed_node?._error?._stage, "persistence");
    assert.ok(JSON.stringify(result._failed_node?._error).includes("E_TEST_LIST_WRITE_FAILED"));
    assert.ok(
      result._missing_artifacts.some((node: any) =>
        node._artifact_type === "table" && node._artifact_id === "shopping_item-list"
      ),
      JSON.stringify(result),
    );
    assert.ok(result._completed_nodes.some((node: any) => node._id === "entity:shopping_item"));
    assert.ok(result._completed_nodes.some((node: any) => node._id === "flow:create-shopping_item"));
    assert.ok(result._completed_nodes.some((node: any) => node._id === "flow:update-shopping_item"));
    assert.ok(result._completed_nodes.some((node: any) => node._id === "flow:delete-shopping_item"));
    assert.ok(result._completed_nodes.some((node: any) => node._id === "form:create-shopping_item"));
    assert.equal(Boolean(state._entities.shopping_item), true);
    assert.equal(Boolean(state._flows["create-shopping_item"]), true);
    assert.equal(Boolean(state._flows["update-shopping_item"]), true);
    assert.equal(Boolean(state._flows["delete-shopping_item"]), true);
    assert.equal(Boolean(state._views["create-shopping_item"]), true);
    assert.equal(Boolean(state._views["shopping_item-list"]), false);
    const set_entity_calls_before_retry = state._set_entity_calls.length;
    const set_flow_calls_before_retry = state._set_flow_calls.length;
    const create_form_writes_before_retry =
      state._push_update_calls.filter((cmd) => cmd._params?._view?._id === "create-shopping_item").length;

    result = await run_case(state);
    assert.equal(result._ok, true, JSON.stringify(result));
    assert.equal(result._status, "completed", JSON.stringify(result));
    assert.equal(result._summary._failed, 0, JSON.stringify(result));
    assert.ok(result._skipped_existing_nodes.some((node: any) => node._id === "entity:shopping_item"));
    assert.ok(result._skipped_existing_nodes.some((node: any) => node._id === "flow:create-shopping_item"));
    assert.ok(result._skipped_existing_nodes.some((node: any) => node._id === "flow:update-shopping_item"));
    assert.ok(result._skipped_existing_nodes.some((node: any) => node._id === "flow:delete-shopping_item"));
    assert.ok(
      result._skipped_existing_nodes.some((node: any) => node._id === "form:create-shopping_item") ||
        result._completed_nodes.some((node: any) => node._id === "form:create-shopping_item"),
      JSON.stringify(result),
    );
    assert.ok(result._completed_nodes.some((node: any) => node._id === "table:shopping_item-list"));
    assert.equal(state._set_entity_calls.length, set_entity_calls_before_retry);
    assert.equal(state._set_flow_calls.length, set_flow_calls_before_retry);
    assert.equal(
      state._push_update_calls.filter((cmd) => cmd._params?._view?._id === "create-shopping_item").length,
      create_form_writes_before_retry,
    );
    assert.equal(Object.keys(state._entities).filter((id) => id === "shopping_item").length, 1);
    assert.equal(Object.keys(state._views).filter((id) => id === "create-shopping_item").length, 1);
    assert.equal(Object.keys(state._views).filter((id) => id === "shopping_item-list").length, 1);
    const list_writes_before_idempotent =
      state._push_update_calls.filter((cmd) => cmd._params?._view?._id === "shopping_item-list").length;
    result = await run_case(state);
    assert.equal(result._ok, true, JSON.stringify(result));
    assert.equal(result._status, "completed", JSON.stringify(result));
    assert.equal(result._summary._failed, 0, JSON.stringify(result));
    assert.ok(result._skipped_existing_nodes.some((node: any) => node._id === "view:shopping_item-list"));
    assert.ok(
      result._skipped_existing_nodes.some((node: any) => node._id === "table:shopping_item-list") ||
        result._completed_nodes.some((node: any) => node._id === "table:shopping_item-list"),
      JSON.stringify(result),
    );
    assert.equal(
      state._push_update_calls.filter((cmd) => cmd._params?._view?._id === "shopping_item-list").length,
      list_writes_before_idempotent,
    );

    state = create_state({ _throw_view_once: "shopping_item-list" });
    result = await run_case(state);
    assert.equal(result._ok, true, JSON.stringify(result));
    assert.equal(result._status, "partial_failed", JSON.stringify(result));
    assert.ok(result._summary._failed > 0, JSON.stringify(result));
    assert.equal(result._failed_node?._id, "table:shopping_item-list");
    assert.equal(result._failed_node?._artifact_type, "table");
    assert.equal(result._failed_node?._artifact_id, "shopping_item-list");
    assert.equal(result._failed_node?._error?._code, "E_XVIBE_SERVER_XVM_ERROR");
    assert.equal(result._failed_node?._error?._stage, "persistence");
    assert.ok(JSON.stringify(result._failed_node?._error).includes("Thrown persistence failure"));
    assert.ok(JSON.stringify(result._nodes).includes("\"table:shopping_item-list\""));
    assert.equal(Boolean(state._views["shopping_item-list"]), false);

    const visual_fields = [
      {
        _name: "Item Title",
        _field_id: "item_title",
        _type: "String",
        _required: true,
      },
      {
        _name: "Unit Price",
        _field_id: "unit_price",
        _type: "Number",
        _default: 0,
      },
      {
        _name: "Published",
        _field_id: "is_published",
        _type: "Boolean",
        _required: true,
        _default_value: false,
      },
      {
        _name: "Publish Date",
        _field_id: "publish_date",
        _type: "Date",
      },
      {
        _name: "Status Label",
        _field_id: "status_code",
        _type: "String",
        _options: ["draft", "published"],
        _default: "draft",
      },
    ];
    state = create_state();
    result = await run_case(state, visual_fields);
    assert.equal(result._ok, true, JSON.stringify(result));
    assert.equal(result._summary._failed, 0, JSON.stringify(result));
    assert.deepEqual(state._entities.shopping_item._schema.item_title, {
      _type: "String",
      _name: "Item Title",
      _field_id: "item_title",
      _required: true,
    });
    assert.deepEqual(state._entities.shopping_item._schema.unit_price, {
      _type: "Number",
      _name: "Unit Price",
      _field_id: "unit_price",
      _default: 0,
    });
    assert.deepEqual(state._entities.shopping_item._schema.is_published, {
      _type: "Boolean",
      _name: "Published",
      _field_id: "is_published",
      _required: true,
      _default: false,
    });
    assert.deepEqual(state._entities.shopping_item._schema.publish_date, {
      _type: "Date",
      _name: "Publish Date",
      _field_id: "publish_date",
    });
    assert.deepEqual(state._entities.shopping_item._schema.status_code, {
      _type: "String",
      _name: "Status Label",
      _field_id: "status_code",
      _default: "draft",
      _options: ["draft", "published"],
    });

    const visual_form = state._views["create-shopping_item"];
    const title_field = find_json_object_by_id(visual_form, "create-shopping_item-field-item_title");
    const price_field = find_json_object_by_id(visual_form, "create-shopping_item-field-unit_price");
    const published_field = find_json_object_by_id(visual_form, "create-shopping_item-field-is_published");
    const publish_date_field = find_json_object_by_id(visual_form, "create-shopping_item-field-publish_date");
    const status_field = find_json_object_by_id(visual_form, "create-shopping_item-field-status_code");
    assert.equal(title_field?._label, "Item Title");
    assert.equal(title_field?._field, "item_title");
    assert.equal(title_field?._required, true);
    assert.equal(title_field?._control?._name, "item_title");
    assert.equal(title_field?._control?._required, true);
    assert.equal(price_field?._control?._input_type, "number");
    assert.equal(price_field?._control?._value_type, "Number");
    assert.equal(price_field?._control?._value, 0);
    assert.equal(published_field?._control?._input_type, "checkbox");
    assert.equal(published_field?._control?._value_type, "Boolean");
    assert.equal(published_field?._control?._required, true);
    assert.equal(published_field?._control?._value, false);
    assert.equal(publish_date_field?._control?._input_type, "date");
    assert.equal(publish_date_field?._control?._value_type, "Date");
    assert.equal(status_field?._control?._type, "select");
    assert.deepEqual(status_field?._control?._options, [
      { _label: "Draft", _value: "draft" },
      { _label: "Published", _value: "published" },
    ]);
    assert.equal(status_field?._control?._value, "draft");

    const visual_table = find_json_object_by_id(
      state._views["shopping_item-list"],
      "shopping_item-list-table",
    );
    assert.deepEqual(
      visual_table?._columns
        .filter((column: any) => column._key !== "_actions")
        .map((column: any) => column._key),
      ["item_title", "unit_price", "is_published", "publish_date", "status_code"],
    );
    assert.deepEqual(
      visual_table?._columns
        .filter((column: any) => column._key !== "_actions")
        .map((column: any) => column._label),
      ["Item Title", "Unit Price", "Published", "Publish Date", "Status Label"],
    );
    assert.deepEqual(
      state._flows["create-shopping_item"]._steps[0]._command._params._data,
      {
        item_title: "$event.item_title",
        unit_price: "$event.unit_price",
        is_published: "$event.is_published",
        publish_date: "$event.publish_date",
        status_code: "$event.status_code",
      },
    );
    assert.deepEqual(
      state._flows["create-shopping_item"]._steps[0]._command._params._mapped_fields,
      ["item_title", "unit_price", "is_published", "publish_date", "status_code"],
    );
    assert.deepEqual(
      state._flows["update-shopping_item"]._steps[0]._command._params._updates,
      {
        item_title: "$event._patch.item_title",
        unit_price: "$event._patch.unit_price",
        is_published: "$event._patch.is_published",
        publish_date: "$event._patch.publish_date",
        status_code: "$event._patch.status_code",
      },
    );
    assert.deepEqual(
      state._flows["update-shopping_item"]._steps[0]._command._params._mapped_fields,
      ["item_title", "unit_price", "is_published", "publish_date", "status_code"],
    );
  } finally {
    (_x as any).execute = original_execute;
    (_x as any).getModule = original_get_module;
    await rm(work_folder, { recursive: true, force: true });
  }
}

async function assert_data_feature_operation_contract(): Promise<void> {
  const original_execute = (_x as any).execute;
  const original_get_module = (_x as any).getModule;
  const work_folder = await mkdtemp(path.join(tmpdir(), "xvibe-data-feature-"));
  const apps_root = path.join(work_folder, "xvm", "apps");
  const app_id = "data-feature-test";
  const env = "test";
  const fields = [
    { _field_id: "name", _type: "String", _required: true },
    { _field_id: "email", _type: "String", _required: true },
    { _field_id: "status", _type: "String", _required: false },
  ];
  const system_schema = {
    _id: { _type: "ObjectId" },
    _created_at: { _type: "Date" },
    _updated_at: { _type: "Date" },
  };

  function create_state(options?: {
    _entity?: Record<string, any>;
    _flows?: Record<string, any>;
    _views?: Record<string, any>;
    _fail_view_once?: string;
  }) {
    return {
      _entities: options?._entity
        ? { [options._entity._id]: options._entity }
        : {} as Record<string, any>,
      _flows: options?._flows ?? {} as Record<string, any>,
      _views: options?._views ?? {} as Record<string, any>,
      _commands: [] as any[],
      _set_entity_calls: [] as any[],
      _set_flow_calls: [] as any[],
      _push_update_calls: [] as any[],
      _fail_view_once: options?._fail_view_once,
      _failed_view_ids: new Set<string>(),
    };
  }

  function install_state(state: ReturnType<typeof create_state>) {
    (_x as any).getModule = (name: string) => {
      if (name === "server-xvm") {
        return {
          _work_folder: work_folder,
          _apps_root: apps_root,
        };
      }
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };
    (_x as any).execute = async (cmd: any) => {
      state._commands.push(cmd);
      if (cmd?._module !== "server-xvm") {
        throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
      }
      if (cmd._op === "list_entities") {
        return {
          _ok: true,
          _result: {
            _entities: Object.keys(state._entities).map((_id) => ({ _id })),
          },
        };
      }
      if (cmd._op === "get_entity") {
        const entity_id = cmd._params?._entity_id;
        return state._entities[entity_id]
          ? { _ok: true, _result: { _entity: state._entities[entity_id] } }
          : { _ok: false, _error: "not_found" };
      }
      if (cmd._op === "set_entity") {
        state._set_entity_calls.push(cmd);
        const entity = cmd._params?._entity;
        if (typeof entity?._id === "string") state._entities[entity._id] = entity;
        return { _ok: true, _result: { _entity: entity } };
      }
      if (cmd._op === "delete_entity") {
        const entity_id = cmd._params?._entity_id;
        if (typeof entity_id === "string") delete state._entities[entity_id];
        return { _ok: true, _result: { _entity_id: entity_id } };
      }
      if (cmd._op === "list_flows") {
        return {
          _ok: true,
          _result: {
            _flows: Object.keys(state._flows).map((_id) => ({ _id })),
          },
        };
      }
      if (cmd._op === "get_flow") {
        const flow_id = cmd._params?._flow_id;
        return state._flows[flow_id]
          ? { _ok: true, _result: { _flow: state._flows[flow_id] } }
          : { _ok: false, _error: "not_found" };
      }
      if (cmd._op === "set_flow") {
        state._set_flow_calls.push(cmd);
        const flow = cmd._params?._flow;
        if (typeof flow?._id === "string") state._flows[flow._id] = flow;
        return { _ok: true, _result: { _flow: flow } };
      }
      if (cmd._op === "list_views") {
        return {
          _ok: true,
          _result: {
            _views: Object.keys(state._views).map((_id) => ({ _id })),
          },
        };
      }
      if (cmd._op === "get_view") {
        const view_id = cmd._params?._view_id;
        return state._views[view_id]
          ? { _ok: true, _result: { _view: state._views[view_id] } }
          : { _ok: false, _error: "not_found" };
      }
      if (cmd._op === "push_update") {
        state._push_update_calls.push(cmd);
        const view = cmd._params?._view;
        if (
          typeof view?._id === "string" &&
          state._fail_view_once === view._id &&
          !state._failed_view_ids.has(view._id)
        ) {
          state._failed_view_ids.add(view._id);
          return {
            _ok: false,
            _error: {
              _code: "E_TEST_DATA_FEATURE_VIEW_FAILED",
              _stage: "server-xvm.push_update",
              _message: `Failed to persist ${view._id}`,
            },
          };
        }
        if (typeof view?._id === "string") state._views[view._id] = view;
        return { _ok: true, _result: { _view: view } };
      }
      throw new Error(`Unexpected server-xvm op ${cmd._op}`);
    };
  }

  async function run_data_feature(
    state: ReturnType<typeof create_state>,
    params: Record<string, any> = {},
  ) {
    install_state(state);
    return (new XVibeModule() as any)._data_feature({
      _params: {
        _app_id: app_id,
        _env: env,
        _feature_name: "Customer",
        _entity_id: "customer",
        _fields: fields,
        ...params,
      },
    });
  }

  try {
    assert.ok((XVibeModule as any)._ops["data-feature"]);

    let state = create_state();
    let result = await run_data_feature(state);
    assert.equal(result._ok, true, JSON.stringify(result));
    assert.equal(result._apply, false);
    assert.equal(result._can_apply, true, JSON.stringify(result));
    assert.equal(result._entity_id, "customer");
    assert.deepEqual(
      result._artifacts.map((artifact: any) => artifact._artifact_id),
      [
        "customer",
        "create-customer",
        "update-customer",
        "delete-customer",
        "create-customer",
        "customer-list",
      ],
    );
    assert.equal(result._artifacts.every((artifact: any) => artifact._status === "created"), true);
    assert.equal(result._graph._summary._total >= 6, true);
    assert.equal(state._set_entity_calls.length, 0);
    assert.equal(state._set_flow_calls.length, 0);
    assert.equal(state._push_update_calls.length, 0);

    result = await run_data_feature(state, { _apply: true });
    assert.equal(result._ok, true, JSON.stringify(result));
    assert.equal(result._apply, true);
    assert.equal(result._execution_status, "completed", JSON.stringify(result));
    assert.deepEqual(state._entities.customer._schema.name, {
      _type: "String",
      _required: true,
    });
    assert.deepEqual(state._entities.customer._schema.email, {
      _type: "String",
      _required: true,
    });
    assert.deepEqual(state._entities.customer._schema.status, {
      _type: "String",
      _required: false,
    });
    assert.ok(state._flows["create-customer"]);
    assert.ok(state._flows["update-customer"]);
    assert.ok(state._flows["delete-customer"]);
    assert.ok(state._views["create-customer"]);
    assert.ok(state._views["customer-list"]);

    const write_counts = {
      _entities: state._set_entity_calls.length,
      _flows: state._set_flow_calls.length,
      _views: state._push_update_calls.length,
    };
    result = await run_data_feature(state);
    assert.equal(result._ok, true, JSON.stringify(result));
    assert.equal(result._can_apply, true, JSON.stringify(result));
    assert.equal(result._artifacts.every((artifact: any) => artifact._status === "reused"), true);
    assert.equal(state._set_entity_calls.length, write_counts._entities);
    assert.equal(state._set_flow_calls.length, write_counts._flows);
    assert.equal(state._push_update_calls.length, write_counts._views);

    result = await run_data_feature(state, { _apply: true });
    assert.equal(result._ok, true, JSON.stringify(result));
    assert.equal(result._execution_status, "completed", JSON.stringify(result));
    assert.equal(result._skipped_existing_nodes.some((node: any) => node._id === "entity:customer"), true);
    assert.equal(state._set_entity_calls.length, write_counts._entities);
    assert.equal(state._set_flow_calls.length, write_counts._flows);
    assert.equal(state._push_update_calls.length, write_counts._views);

    state = create_state({
      _entity: {
        _id: "customer",
        _schema: {
          ...system_schema,
          name: { _type: "Number", _required: true },
        },
      },
    });
    result = await run_data_feature(state, { _apply: true });
    assert.equal(result._ok, false, JSON.stringify(result));
    assert.equal(result._reason, "artifact_conflict");
    assert.equal(result._error._details._conflicts[0]._artifact_type, "entity");
    assert.equal(state._set_entity_calls.length, 0);
    assert.equal(state._set_flow_calls.length, 0);
    assert.equal(state._push_update_calls.length, 0);

    state = create_state({
      _flows: {
        "create-customer": {
          _id: "create-customer",
          _steps: [
            {
              _id: "unexpected",
              _command: {
                _module: "entity-manager",
                _op: "add",
                _params: { _entity: "customer", _data: { other: "$event.other" } },
              },
            },
          ],
        },
      },
    });
    result = await run_data_feature(state, { _apply: true });
    assert.equal(result._ok, false, JSON.stringify(result));
    assert.equal(result._reason, "artifact_conflict");
    assert.equal(result._error._details._conflicts[0]._artifact_type, "flow");
    assert.equal(state._set_entity_calls.length, 0);
    assert.equal(state._set_flow_calls.length, 0);
    assert.equal(state._push_update_calls.length, 0);

    state = create_state({
      _views: {
        "create-customer": { _id: "create-customer", _type: "view", _children: [] },
      },
    });
    result = await run_data_feature(state, { _apply: true });
    assert.equal(result._ok, false, JSON.stringify(result));
    assert.equal(result._reason, "artifact_conflict");
    assert.equal(result._error._details._conflicts[0]._artifact_type, "view");
    assert.equal(result._error._details._conflicts[0]._artifact_id, "create-customer");
    assert.equal(state._set_entity_calls.length, 0);
    assert.equal(state._set_flow_calls.length, 0);
    assert.equal(state._push_update_calls.length, 0);

    state = create_state({
      _views: {
        "customer-list": { _id: "customer-list", _type: "view", _children: [] },
      },
    });
    result = await run_data_feature(state, { _apply: true });
    assert.equal(result._ok, false, JSON.stringify(result));
    assert.equal(result._reason, "artifact_conflict");
    assert.equal(result._error._details._conflicts[0]._artifact_type, "view");
    assert.equal(result._error._details._conflicts[0]._artifact_id, "customer-list");
    assert.equal(state._set_entity_calls.length, 0);
    assert.equal(state._set_flow_calls.length, 0);
    assert.equal(state._push_update_calls.length, 0);

    state = create_state();
    result = await run_data_feature(state, {
      _fields: [
        { _field_id: "name", _type: "String" },
        { _field_id: "score", _type: "Object" },
      ],
    });
    assert.equal(result._ok, false);
    assert.equal(result._reason, "unsupported_field_type");

    result = await run_data_feature(state, {
      _fields: [
        { _field_id: "name", _type: "String" },
        { _field_id: "name", _type: "String" },
      ],
    });
    assert.equal(result._ok, false);
    assert.equal(result._reason, "duplicate_field_id");

    result = await run_data_feature(state, { _entity_id: "Customer" });
    assert.equal(result._ok, false);
    assert.equal(result._reason, "invalid_entity_id");

    result = await run_data_feature(state, {
      _fields: [{ _field_id: "bad-name", _type: "String" }],
    });
    assert.equal(result._ok, false);
    assert.equal(result._reason, "invalid_field");

    state = create_state({ _fail_view_once: "customer-list" });
    result = await run_data_feature(state, { _apply: true });
    assert.equal(result._ok, true, JSON.stringify(result));
    assert.equal(result._execution_status, "partial_failed", JSON.stringify(result));
    assert.equal(result._reason, "partial_failed");
    assert.equal(result._failed_node?._id, "table:customer-list");
    assert.ok(state._entities.customer);
    assert.ok(state._flows["create-customer"]);
    assert.ok(state._flows["update-customer"]);
    assert.ok(state._flows["delete-customer"]);
    assert.ok(state._views["create-customer"]);
    assert.equal(Boolean(state._views["customer-list"]), false);

    const partial_counts = {
      _entities: state._set_entity_calls.length,
      _flows: state._set_flow_calls.length,
      _views: state._push_update_calls.length,
    };
    result = await run_data_feature(state, { _apply: true });
    assert.equal(result._ok, true, JSON.stringify(result));
    assert.equal(result._execution_status, "completed", JSON.stringify(result));
    assert.equal(state._set_entity_calls.length, partial_counts._entities);
    assert.equal(state._set_flow_calls.length, partial_counts._flows);
    assert.equal(
      state._push_update_calls.filter((cmd: any) => cmd._params?._view?._id === "create-customer").length,
      state._push_update_calls
        .slice(0, partial_counts._views)
        .filter((cmd: any) => cmd._params?._view?._id === "create-customer").length,
    );
    assert.ok(state._views["customer-list"]);
    assert.equal(
      state._commands.some((cmd: any) => cmd?._module === "xai"),
      false,
    );
  } finally {
    (_x as any).execute = original_execute;
    (_x as any).getModule = original_get_module;
  }
}

async function assert_partial_crud_execution_refreshes_guide_progress(): Promise<void> {
  const original_execute = (_x as any).execute;
  const original_get_module = (_x as any).getModule;
  const work_folder = await mkdtemp(path.join(tmpdir(), "xvibe-crud-partial-"));
  const apps_root = path.join(work_folder, "xvm", "apps");
  const app_id = "crud-partial-guide-test";
  const env = "test";
  const conversation_id = "crud-partial-guide";
  const message_id = "crud-graph-card";
  const confirmed_plan = await ready_personal_shopping_list_plan();
  const memory = shopping_list_guide_memory(confirmed_plan);
  memory._completed.push({
    _id: "starter-adaptation",
    _title: "Starter adaptation",
    _completed_at: new Date(0).toISOString(),
  });
  const module = new XVibeModule();
  const graph_request = {
    _graph_type: "crud",
    _entity_name: "shopping_item",
    _fields: [
      { _name: "name" },
      { _name: "quantity" },
      { _name: "status" },
    ],
  };
  const state = {
    _entities: {} as Record<string, any>,
    _views: {} as Record<string, any>,
    _flows: {} as Record<string, any>,
    _patches: [] as any[],
    _set_entity_calls: [] as any[],
    _set_flow_calls: [] as any[],
    _push_update_calls: [] as any[],
    _fail_list_once: true,
  };

  function completed_item(id: string): boolean {
    return Boolean(memory._milestones[0]._items.find((item: any) => item._id === id)?._completed);
  }

  function app_result() {
    return {
      _view_ids: ["main", ...Object.keys(state._views)],
      _flow_ids: Object.keys(state._flows),
      _entity_ids: Object.keys(state._entities),
      _meta: {
        _entry_view_id: "main",
        _starter_id: "dashboard",
        _starter: starter_metadata_for_id("dashboard"),
      },
    };
  }

  async function execute_graph() {
    return (module as any)._execute_execution_graph({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
        _message_id: message_id,
        _artifact_request: graph_request,
        ...graph_request,
      },
    });
  }

  try {
    (_x as any).getModule = (name: string) => {
      if (name === "server-xvm") {
        return {
          _work_folder: work_folder,
          _apps_root: apps_root,
        };
      }
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };
    (_x as any).execute = async (cmd: any) => {
      if (cmd?._module !== "server-xvm") {
        throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
      }
      if (cmd._op === "get-project-memory") {
        return { _ok: true, _result: { _memory: memory } };
      }
      if (cmd._op === "patch-project-memory") {
        state._patches.push(cmd);
        Object.assign(memory, cmd._params?._patch ?? {});
        return { _ok: true, _result: { _memory: memory } };
      }
      if (cmd._op === "get_app") {
        return { _ok: true, _result: app_result() };
      }
      if (cmd._op === "list_entities") {
        return {
          _ok: true,
          _result: { _entities: Object.keys(state._entities).map((_id) => ({ _id })) },
        };
      }
      if (cmd._op === "get_entity") {
        const entity_id = cmd._params?._entity_id;
        return state._entities[entity_id]
          ? { _ok: true, _result: { _entity: state._entities[entity_id] } }
          : { _ok: false, _error: "not_found" };
      }
      if (cmd._op === "set_entity") {
        state._set_entity_calls.push(cmd);
        const entity = cmd._params?._entity;
        if (typeof entity?._id === "string") state._entities[entity._id] = entity;
        return { _ok: true, _result: { _entity: entity } };
      }
      if (cmd._op === "delete_entity") {
        const entity_id = cmd._params?._entity_id;
        if (typeof entity_id === "string") delete state._entities[entity_id];
        return { _ok: true, _result: { _entity_id: entity_id } };
      }
      if (cmd._op === "list_flows") {
        return {
          _ok: true,
          _result: { _flows: Object.keys(state._flows).map((_id) => ({ _id })) },
        };
      }
      if (cmd._op === "get_flow") {
        const flow_id = cmd._params?._flow_id;
        return state._flows[flow_id]
          ? { _ok: true, _result: { _flow: state._flows[flow_id] } }
          : { _ok: false, _error: "not_found" };
      }
      if (cmd._op === "set_flow") {
        state._set_flow_calls.push(cmd);
        const flow = cmd._params?._flow;
        if (typeof flow?._id === "string") state._flows[flow._id] = flow;
        return { _ok: true, _result: { _flow: flow } };
      }
      if (cmd._op === "list_views") {
        return {
          _ok: true,
          _result: { _views: Object.keys(state._views).map((_id) => ({ _id })) },
        };
      }
      if (cmd._op === "get_view") {
        const view_id = cmd._params?._view_id;
        return state._views[view_id]
          ? { _ok: true, _result: { _view: state._views[view_id] } }
          : { _ok: false, _error: "not_found" };
      }
      if (cmd._op === "push_update") {
        state._push_update_calls.push(cmd);
        const view = cmd._params?._view;
        if (view?._id === "shopping_item-list" && state._fail_list_once) {
          state._fail_list_once = false;
          return {
            _ok: false,
            _error: {
              _code: "E_TEST_LIST_WRITE_FAILED",
              _stage: "server-xvm.push_update",
              _message: "Failed to persist canonical shopping item list.",
            },
          };
        }
        if (typeof view?._id === "string") state._views[view._id] = view;
        return { _ok: true, _result: { _view: view } };
      }
      throw new Error(`Unexpected server-xvm op ${cmd._op}`);
    };

    await (module as any)._create_conversation({
      _params: { _app_id: app_id, _env: env, _conversation_id: conversation_id },
    });
    const appended = await (module as any)._append_message({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
        _message: {
          _id: message_id,
          _role: "tool",
          _text: "Create Shopping Item CRUD.",
          _created_at: new Date(0).toISOString(),
          _intent: {
            _message_type: "artifact",
            _artifact_type: "execution-graph",
            _artifact_request: graph_request,
          },
        },
      },
    });
    assert.equal(appended._ok, true);

    const first = await execute_graph();
    assert.equal(first._ok, true, JSON.stringify(first));
    assert.equal(first._status, "partial_failed", JSON.stringify(first));
    assert.equal(first._failed_node?._id, "table:shopping_item-list");
    assert.equal(first._failed_node?._artifact_id, "shopping_item-list");
    assert.equal(first._failed_node?._error?._code, "E_XVIBE_SERVER_XVM_ERROR");
    assert.equal(first._failed_node?._error?._stage, "persistence");
    assert.ok(JSON.stringify(first._failed_node?._error).includes("E_TEST_LIST_WRITE_FAILED"));
    assert.ok(first._missing_artifacts.some((node: any) => node._artifact_id === "shopping_item-list"));
    assert.equal(Boolean(state._entities.shopping_item), true);
    assert.equal(Boolean(state._flows["create-shopping_item"]), true);
    assert.equal(Boolean(state._flows["update-shopping_item"]), true);
    assert.equal(Boolean(state._flows["delete-shopping_item"]), true);
    assert.equal(Boolean(state._views["create-shopping_item"]), true);
    assert.equal(Boolean(state._views["shopping_item-list"]), false);
    assert.equal(completed_item("shopping-item-model"), true);
    assert.equal(completed_item("add-item-behavior"), true);
    assert.equal(completed_item("shopping-list-view"), false);
    assert.equal(completed_item("mark-purchased-behavior"), false);

    const failed_conversation = await (module as any)._get_conversation({
      _params: { _app_id: app_id, _env: env, _conversation_id: conversation_id },
    });
    const failed_message = failed_conversation._result._messages.find((message: any) =>
      message._id === message_id
    );
    assert.equal(failed_message._intent._artifact_status, "failed");
    assert.equal(failed_message._intent._artifact_error._code, "E_XVIBE_SERVER_XVM_ERROR");
    assert.equal(failed_message._intent._artifact_error._stage, "persistence");
    assert.ok(JSON.stringify(failed_message._intent._artifact_error).includes("E_TEST_LIST_WRITE_FAILED"));
    assert.equal(failed_message._intent._artifact_result._failed_node._id, "table:shopping_item-list");

    const set_entity_calls_before_retry = state._set_entity_calls.length;
    const set_flow_calls_before_retry = state._set_flow_calls.length;
    const create_form_writes_before_retry =
      state._push_update_calls.filter((cmd) => cmd._params?._view?._id === "create-shopping_item").length;
    const retry = await execute_graph();
    assert.equal(retry._ok, true, JSON.stringify(retry));
    assert.equal(retry._status, "completed", JSON.stringify(retry));
    assert.equal(retry._summary._failed, 0, JSON.stringify(retry));
    assert.ok(retry._skipped_existing_nodes.some((node: any) => node._id === "entity:shopping_item"));
    assert.ok(retry._skipped_existing_nodes.some((node: any) => node._id === "flow:create-shopping_item"));
    assert.ok(retry._completed_nodes.some((node: any) => node._id === "table:shopping_item-list"));
    assert.equal(state._set_entity_calls.length, set_entity_calls_before_retry);
    assert.equal(state._set_flow_calls.length, set_flow_calls_before_retry);
    assert.equal(
      state._push_update_calls.filter((cmd) => cmd._params?._view?._id === "create-shopping_item").length,
      create_form_writes_before_retry,
    );
    assert.equal(Object.keys(state._entities).filter((id) => id === "shopping_item").length, 1);
    assert.equal(Object.keys(state._views).filter((id) => id === "create-shopping_item").length, 1);
    assert.equal(Object.keys(state._views).filter((id) => id === "shopping_item-list").length, 1);
    assert.equal(completed_item("shopping-list-view"), true);
    assert.equal(completed_item("mark-purchased-behavior"), false);

    const successful_conversation = await (module as any)._get_conversation({
      _params: { _app_id: app_id, _env: env, _conversation_id: conversation_id },
    });
    const successful_message = successful_conversation._result._messages.find((message: any) =>
      message._id === message_id
    );
    assert.equal(successful_message._intent._artifact_status, "done");
    assert.equal(successful_message._intent._artifact_error, undefined);
    assert.equal(successful_message._intent._artifact_result._status, "completed");

    const next = await (module as any)._get_guide_recommendation({
      _params: { _app_id: app_id, _env: env },
    });
    assert.match(next._recommendation?._title ?? "", /mark.*purchased/iu);
    assert.equal(next._recommendation?._type, "flow");
  } finally {
    (_x as any).execute = original_execute;
    (_x as any).getModule = original_get_module;
    await rm(work_folder, { recursive: true, force: true });
  }
}

async function assert_generated_crud_artifacts_follow_semantic_plan(): Promise<void> {
  const original_execute = (_x as any).execute;
  const original_get_module = (_x as any).getModule;
  const work_folder = await mkdtemp(path.join(tmpdir(), "xvibe-crud-artifacts-"));
  const apps_root = path.join(work_folder, "xvm", "apps");
  const app_id = "crud-artifacts-test";
  const env = "test";
  const module = new XVibeModule();
  const executor = (module as any).artifact_executor;
  const memory = confirmed_semantic_crud_memory({
    _entities: [
      {
        _id: "shopping_item",
        _title: "Shopping Item",
        _fields: [
          { _name: "name", _label: "Item" },
          { _name: "quantity", _label: "Quantity" },
          { _name: "status", _label: "Status" },
        ],
      },
    ],
    _views: [{ _id: "shopping_list", _title: "Shopping List" }],
    _flows: [
      { _id: "create-shopping_item", _title: "Add Item" },
      { _id: "update-shopping_item", _title: "Edit Item" },
      { _id: "delete-shopping_item", _title: "Delete Item" },
      { _id: "mark_purchased", _title: "Mark Purchased" },
    ],
  });
  memory._semantic_generation_plan._semantic_traits = [
    {
      _type: "object_lifecycle",
      _entity_id: "shopping_item",
      _field_id: "status",
      _states: ["needed", "purchased"],
      _default_value: "needed",
    },
  ];
  const state = {
    _entities: {
      shopping_item: {
        _id: "shopping_item",
        _schema: {
          name: { _type: "String" },
          quantity: { _type: "Number" },
          priority: { _type: "String" },
          status: { _type: "String" },
        },
      },
    } as Record<string, any>,
    _views: {} as Record<string, any>,
    _flows: {
      "create-shopping_item": { _id: "create-shopping_item" },
      "update-shopping_item": { _id: "update-shopping_item" },
      "delete-shopping_item": { _id: "delete-shopping_item" },
      mark_purchased: { _id: "mark_purchased" },
    } as Record<string, any>,
  };

  try {
    (_x as any).getModule = (name: string) => {
      if (name === "server-xvm") {
        return {
          _work_folder: work_folder,
          _apps_root: apps_root,
        };
      }
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };
    (_x as any).execute = async (cmd: any) => {
      if (cmd?._module !== "server-xvm") {
        throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
      }
      if (cmd._op === "get-project-memory") {
        return { _ok: true, _result: { _memory: memory } };
      }
      if (cmd._op === "list_entities") {
        return { _ok: true, _result: { _entities: Object.keys(state._entities).map((_id) => ({ _id })) } };
      }
      if (cmd._op === "get_entity") {
        const entity_id = cmd._params?._entity_id;
        return state._entities[entity_id]
          ? { _ok: true, _result: { _entity: state._entities[entity_id] } }
          : { _ok: false, _error: "not_found" };
      }
      if (cmd._op === "list_flows") {
        return { _ok: true, _result: { _flows: Object.keys(state._flows).map((_id) => ({ _id })) } };
      }
      if (cmd._op === "get_flow") {
        const flow_id = cmd._params?._flow_id;
        return state._flows[flow_id]
          ? { _ok: true, _result: { _flow: state._flows[flow_id] } }
          : { _ok: false, _error: "not_found" };
      }
      if (cmd._op === "list_views") {
        return { _ok: true, _result: { _views: Object.keys(state._views).map((_id) => ({ _id })) } };
      }
      if (cmd._op === "get_view") {
        const view_id = cmd._params?._view_id;
        return state._views[view_id]
          ? { _ok: true, _result: { _view: state._views[view_id] } }
          : { _ok: false, _error: "not_found" };
      }
      if (cmd._op === "push_update") {
        const view = cmd._params?._view;
        if (typeof view?._id === "string") state._views[view._id] = view;
        return { _ok: true, _result: { _view: view } };
      }
      throw new Error(`Unexpected server-xvm op ${cmd._op}`);
    };

    const form_result = await executor.apply({
      _params: {
        _app_id: app_id,
        _env: env,
        _artifact_type: "form",
        _artifact_request: {
          _operation: "create",
          _entity_name: "shopping_item",
          _view_id: "create-shopping_item",
        },
      },
    });
    assert.equal(form_result._ok, true, JSON.stringify(form_result));
    const form_view = state._views["create-shopping_item"];
    const quantity = find_json_object_by_id(form_view, "create-shopping_item-field-quantity");
    const status = find_json_object_by_id(form_view, "create-shopping_item-field-status");
    const priority = find_json_object_by_id(form_view, "create-shopping_item-field-priority");
    const submit = find_json_object_by_id(form_view, "create-shopping_item-submit");
    assert.equal(find_json_object_by_id(form_view, "create-shopping_item-title")._text, "Add Item");
    assert.equal(quantity._control._input_type, "number");
    assert.equal(quantity._control._value_type, "Number");
    assert.equal(status._hidden, true);
    assert.equal(status._default_value, "needed");
    assert.equal(status._control._input_type, "hidden");
    assert.equal(status._control._value, "needed");
    assert.equal(priority, null);
    assert.equal(submit._flow._id, "create-shopping_item");
    assert.equal(submit._flow._payload.quantity, "$xdata.form.create-shopping_item.quantity");
    assert.equal(submit._flow._payload.status, "needed");
    assert.equal(submit._flow._payload_types.quantity, "Number");
    assert.ok(JSON.stringify(submit._on_success).includes("entity-client"));

    const table_result = await executor.apply({
      _params: {
        _app_id: app_id,
        _env: env,
        _artifact_type: "table",
        _artifact_request: {
          _operation: "create",
          _entity_name: "shopping_item",
          _view_id: "shopping_item-list",
        },
      },
    });
    assert.equal(table_result._ok, true, JSON.stringify(table_result));
    const table_view = state._views["shopping_item-list"];
    const table = find_json_object_by_id(table_view, "shopping_item-list-table");
    assert.equal(find_json_object_by_id(table_view, "shopping_item-list-title")._text, "Shopping List");
    assert.equal(find_json_object_by_id(table_view, "shopping_item-list-new")._text, "Add Item");
    assert.equal(JSON.stringify(table_view).includes("\"type\":\"button\""), false);
    assert.equal(table._empty_text, "No items yet.");
    assert.equal(table_view._on_mount._module, "entity-client");
    assert.equal(table_view._on_mount._op, "find");
    assert.equal(table_view._on_mount._params._entity, "shopping_item");
    assert.equal(table_view._on_mount._params._output, "shopping_item.records");
    assert.equal(find_json_object_by_id(table_view, "shopping_item-list-new")._on.click._module, "xvm");
    assert.equal(find_json_object_by_id(table_view, "shopping_item-list-new")._on.click._params._to, "create-shopping_item");
    assert.deepEqual(table._columns.map((column: any) => column._key), [
      "name",
      "quantity",
      "status",
      "_actions",
    ]);
    assert.equal(JSON.stringify(table).includes("priority"), false);
    const row_action_labels = table._row_actions.map((action: any) => action._label);
    assert.ok(row_action_labels.includes("Edit Item"));
    assert.ok(row_action_labels.includes("Delete Item"));
    assert.ok(row_action_labels.includes("Mark Purchased"));
    const mark_action = table._row_actions.find((action: any) => action._flow._id === "mark_purchased");
    assert.equal(mark_action._flow._payload._id, "$row._id");
    assert.ok(JSON.stringify(mark_action._refresh_after_success).includes("shopping_item.records"));
    const canonical_view_match = match_guide_runtime_artifact({
      _runtime_assets: {
        _entities: [{ _id: "shopping_item" }],
        _views: [{ _id: "shopping_item-list" }],
        _flows: [],
        _modules: [],
      },
      _project_memory: memory,
      _type: "view",
      _id: "shopping_list",
    });
    assert.equal(canonical_view_match._exists, true);
    assert.equal(canonical_view_match._canonical_id, "shopping_item-list");

    const retry_result = await executor.apply({
      _params: {
        _app_id: app_id,
        _env: env,
        _artifact_type: "table",
        _artifact_request: {
          _operation: "create",
          _entity_name: "shopping_item",
          _view_id: "shopping_item-list",
        },
      },
    });
    assert.equal(retry_result._ok, true, JSON.stringify(retry_result));
    assert.equal(retry_result._already_exists, true);

    state._entities.empty_item = {
      _id: "empty_item",
      _schema: {
        _id: { _type: "ObjectId" },
        _created_at: { _type: "Date" },
        _updated_at: { _type: "Date" },
      },
    };
    memory._semantic_generation_plan._entities = [
      { _id: "empty_item", _title: "Empty Item", _fields: [] },
    ];
    memory._semantic_generation_plan._views = [
      { _id: "empty_item_list", _title: "Empty Items" },
    ];
    memory._semantic_generation_plan._flows = [
      { _id: "create-empty_item", _title: "Add Empty Item" },
    ];
    const invalid_table_result = await executor.apply({
      _params: {
        _app_id: app_id,
        _env: env,
        _artifact_type: "table",
        _artifact_request: {
          _operation: "create",
          _entity_name: "empty_item",
          _view_id: "empty_item-list",
        },
      },
    });
    assert.equal(invalid_table_result._ok, false);
    assert.equal(invalid_table_result._error._code, "E_XVIBE_TABLE_ARTIFACT_INVALID");
    assert.equal(invalid_table_result._error._stage, "verification");
    assert.ok(JSON.stringify(invalid_table_result).includes("table_requires_confirmed_schema_fields"));
    assert.equal(state._views["empty_item-list"], undefined);

    for (const variant of [
      {
        _entity: "task",
        _title: "Task",
        _view_id: "task-list",
        _list_title: "To-do List",
        _fields: [{ _name: "title", _label: "Task" }, { _name: "status", _label: "Status" }],
        _schema: { title: { _type: "String" }, status: { _type: "String" } },
        _states: ["active", "completed"],
        _lifecycle_flow: "complete_task",
        _lifecycle_label: "Complete Task",
      },
      {
        _entity: "packing_item",
        _title: "Packing Item",
        _view_id: "packing_item-list",
        _list_title: "Packing List",
        _fields: [{ _name: "name", _label: "Item" }, { _name: "status", _label: "Status" }],
        _schema: { name: { _type: "String" }, status: { _type: "String" } },
        _states: ["needed", "packed"],
        _lifecycle_flow: "mark_packed",
        _lifecycle_label: "Mark Packed",
      },
      {
        _entity: "customer",
        _title: "Customer",
        _view_id: "customer-list",
        _list_title: "Customer Management",
        _fields: [{ _name: "name", _label: "Name" }, { _name: "email", _label: "Email" }],
        _schema: { name: { _type: "String" }, email: { _type: "String" } },
      },
      {
        _entity: "product",
        _title: "Product",
        _view_id: "product-list",
        _list_title: "Product Catalog",
        _fields: [{ _name: "name", _label: "Product" }, { _name: "price", _label: "Price" }],
        _schema: { name: { _type: "String" }, price: { _type: "Number" } },
      },
    ]) {
      memory._semantic_generation_plan._entities = [
        {
          _id: variant._entity,
          _title: variant._title,
          _fields: variant._fields,
        },
      ];
      memory._semantic_generation_plan._views = [
        { _id: variant._view_id.replace(/-/gu, "_"), _title: variant._list_title },
      ];
      memory._semantic_generation_plan._flows = [
        { _id: `create-${variant._entity}`, _title: `Add ${variant._title}` },
        { _id: `update-${variant._entity}`, _title: `Edit ${variant._title}` },
        { _id: `delete-${variant._entity}`, _title: `Delete ${variant._title}` },
        ...(variant._lifecycle_flow
          ? [{ _id: variant._lifecycle_flow, _title: variant._lifecycle_label }]
          : []),
      ];
      memory._semantic_generation_plan._semantic_traits = variant._states
        ? [
          {
            _type: "object_lifecycle",
            _entity_id: variant._entity,
            _field_id: "status",
            _states: variant._states,
            _default_value: variant._states[0],
          },
        ]
        : [];
      state._entities[variant._entity] = {
        _id: variant._entity,
        _schema: variant._schema,
      };
      state._flows[`create-${variant._entity}`] = { _id: `create-${variant._entity}` };
      state._flows[`update-${variant._entity}`] = { _id: `update-${variant._entity}` };
      state._flows[`delete-${variant._entity}`] = { _id: `delete-${variant._entity}` };
      if (variant._lifecycle_flow) {
        state._flows[variant._lifecycle_flow] = { _id: variant._lifecycle_flow };
      }
      const variant_result = await executor.apply({
        _params: {
          _app_id: app_id,
          _env: env,
          _artifact_type: "table",
          _artifact_request: {
            _operation: "create",
            _entity_name: variant._entity,
            _view_id: variant._view_id,
          },
        },
      });
      assert.equal(variant_result._ok, true, JSON.stringify(variant_result));
      const variant_table = find_json_object_by_id(
        state._views[variant._view_id],
        `${variant._view_id}-table`,
      );
      assert.ok(variant_table);
      assert.equal(variant_table._entity, variant._entity);
      assert.equal(variant_table._data_source, `${variant._entity}.records`);
      assert.equal(
        state._views[variant._view_id]._on_mount._params._entity,
        variant._entity,
      );
      assert.ok(variant_table._row_actions.some((action: any) => action._flow._id === `update-${variant._entity}`));
      assert.ok(variant_table._row_actions.some((action: any) => action._flow._id === `delete-${variant._entity}`));
      if (variant._lifecycle_flow) {
        const variant_action = variant_table._row_actions.find(
          (action: any) => action._flow._id === variant._lifecycle_flow,
        );
        assert.equal(variant_action._label, variant._lifecycle_label);
        assert.equal(variant_action._flow._payload._id, "$row._id");
      }
    }
  } finally {
    (_x as any).execute = original_execute;
    (_x as any).getModule = original_get_module;
    await rm(work_folder, { recursive: true, force: true });
  }
}

function assert_semantic_flow_action_resolution_matrix(): void {
  const task_memory = semantic_flow_memory({
    _entity_id: "task",
    _entity_title: "Task",
    _fields: ["title", "status", "priority"],
    _states: ["active", "completed"],
    _flows: [
      { _id: "add_task", _title: "Add Task" },
      { _id: "edit_task", _title: "Edit Task" },
      { _id: "delete_task", _title: "Delete Task" },
      { _id: "complete_task", _title: "Complete Task", _purpose: "Apply the main task lifecycle transition." },
      { _id: "uncomplete_task", _title: "Uncomplete Task", _purpose: "Reverse the main task lifecycle transition." },
    ],
  });
  const add_task = resolve_semantic_flow_artifact_request({
    _project_memory: task_memory,
    _flow_id: "add_task",
  });
  assert.equal(add_task._ok, true);
  assert.equal(add_task._ok ? add_task._artifact_request._action : "", "entity-add");
  assert.equal(add_task._ok ? add_task._artifact_request._entity_name : "", "task");

  const edit_task = resolve_semantic_flow_artifact_request({
    _project_memory: task_memory,
    _flow_id: "edit_task",
  });
  assert.equal(edit_task._ok, true);
  assert.equal(edit_task._ok ? edit_task._artifact_request._action : "", "entity-update");

  const delete_task = resolve_semantic_flow_artifact_request({
    _project_memory: task_memory,
    _flow_id: "delete_task",
  });
  assert.equal(delete_task._ok, true);
  assert.equal(delete_task._ok ? delete_task._artifact_request._action : "", "entity-delete");

  const complete_task = resolve_semantic_flow_artifact_request({
    _project_memory: task_memory,
    _flow_id: "complete_task",
  });
  assert.equal(complete_task._ok, true);
  assert.equal(complete_task._ok ? complete_task._artifact_request._action : "", "entity-lifecycle-transition");
  assert.equal(complete_task._ok ? complete_task._artifact_request._target_field : "", "status");
  assert.equal(complete_task._ok ? complete_task._artifact_request._target_value : "", "completed");

  const uncomplete_task = resolve_semantic_flow_artifact_request({
    _project_memory: task_memory,
    _flow_id: "uncomplete_task",
  });
  assert.equal(uncomplete_task._ok, true);
  assert.equal(uncomplete_task._ok ? uncomplete_task._artifact_request._target_value : "", "active");
  assert.equal(uncomplete_task._ok ? uncomplete_task._artifact_request._lifecycle_direction : "", "reverse");

  const purchased_memory = semantic_flow_memory({
    _entity_id: "shopping_item",
    _entity_title: "Shopping Item",
    _fields: ["name", "purchased"],
    _states: ["needed", "purchased"],
    _flows: [
      { _id: "mark_purchased", _title: "Mark Purchased" },
      { _id: "mark_unpurchased", _title: "Mark Unpurchased" },
    ],
  });
  const mark_purchased = resolve_semantic_flow_artifact_request({
    _project_memory: purchased_memory,
    _flow_id: "mark_purchased",
  });
  assert.equal(mark_purchased._ok, true);
  assert.equal(mark_purchased._ok ? mark_purchased._artifact_request._target_field : "", "purchased");
  assert.equal(mark_purchased._ok ? mark_purchased._artifact_request._target_value : "", "purchased");

  const mark_unpurchased = resolve_semantic_flow_artifact_request({
    _project_memory: purchased_memory,
    _flow_id: "mark_unpurchased",
  });
  assert.equal(mark_unpurchased._ok, true);
  assert.equal(mark_unpurchased._ok ? mark_unpurchased._artifact_request._target_field : "", "purchased");
  assert.equal(mark_unpurchased._ok ? mark_unpurchased._artifact_request._target_value : "", "needed");

  const packed = resolve_semantic_flow_artifact_request({
    _project_memory: semantic_flow_memory({
      _entity_id: "packing_item",
      _fields: ["name", "packed"],
      _states: ["needed", "packed"],
      _flows: [{ _id: "mark_packed", _title: "Mark Packed" }],
    }),
    _flow_id: "mark_packed",
  });
  assert.equal(packed._ok, true);
  assert.equal(packed._ok ? packed._artifact_request._target_field : "", "packed");

  const issue = resolve_semantic_flow_artifact_request({
    _project_memory: semantic_flow_memory({
      _entity_id: "issue",
      _fields: ["title", "status", "owner"],
      _states: ["open", "in_progress", "resolved"],
      _flows: [{ _id: "update_issue_status", _title: "Update Issue Status" }],
    }),
    _flow_id: "update_issue_status",
  });
  assert.equal(issue._ok, true);
  assert.equal(issue._ok ? issue._artifact_request._target_value : "", "resolved");

  const appointment = resolve_semantic_flow_artifact_request({
    _project_memory: semantic_flow_memory({
      _entity_id: "appointment",
      _fields: ["title", "start_time", "end_time", "status"],
      _states: ["scheduled", "cancelled"],
      _flows: [{ _id: "cancel_appointment", _title: "Cancel Appointment" }],
    }),
    _flow_id: "cancel_appointment",
  });
  assert.equal(appointment._ok, true);
  assert.equal(appointment._ok ? appointment._artifact_request._target_value : "", "cancelled");

  const insufficient = resolve_semantic_flow_artifact_request({
    _project_memory: semantic_flow_memory({
      _entity_id: "thing",
      _fields: ["title", "status"],
      _flows: [{ _id: "complete_thing", _title: "Complete Thing" }],
    }),
    _flow_id: "complete_thing",
  });
  assert.equal(insufficient._ok, false);
  assert.equal(insufficient._ok ? "" : insufficient._error._code, "E_XVIBE_ARTIFACT_REQUEST_INVALID");
  assert.equal(insufficient._ok ? false : insufficient._error._recoverable, true);
  assert.match(insufficient._ok ? "" : insufficient._error._message, /lifecycle state information/u);
}

async function assert_semantic_flow_artifact_execution_and_retry(): Promise<void> {
  const app_id = "semantic-flow-retry-test";
  const env = "default";
  const conversation_id = "semantic-flow-chat";
  const work_folder = await mkdtemp(path.join(tmpdir(), "xvibe-semantic-flow-"));
  const apps_root = path.join(work_folder, "xvm", "apps");
  const module = new XVibeModule();
  const memory = semantic_flow_memory({
    _entity_id: "task",
    _entity_title: "Task",
    _fields: ["title", "status", "priority"],
    _states: ["active", "completed"],
    _flows: [
      { _id: "add_task", _title: "Add Task" },
      { _id: "complete_task", _title: "Complete Task", _purpose: "Apply the main task lifecycle transition." },
    ],
  });
  const state = {
    _entities: {
      task: {
        _id: "task",
        _schema: {
          title: { _type: "String" },
          priority: { _type: "String" },
        },
      },
    } as Record<string, any>,
    _flows: {} as Record<string, any>,
    _set_flow_calls: [] as any[],
  };
  const original_execute = (_x as any).execute;
  const original_get_module = (_x as any).getModule;
  const add_task_milestone_item = memory._milestones[0]._items.find((item: any) =>
    item._id === "add_task-flow" || item._id === "add-task-flow"
  );
  if (add_task_milestone_item) add_task_milestone_item._completed = true;

  function milestone_completed(): boolean {
    return memory._milestones[0]._items.some((item: any) =>
      (item._id === "complete_task-flow" || item._id === "complete-task-flow") &&
        item._completed === true
    );
  }

  try {
    (_x as any).getModule = (name: string) => {
      if (name === "server-xvm") {
        return {
          _work_folder: work_folder,
          _apps_root: apps_root,
        };
      }
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };
    (_x as any).execute = async (cmd: any) => {
      if (cmd?._module !== "server-xvm") {
        throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
      }
      if (cmd._op === "get-project-memory") {
        return { _ok: true, _result: { _memory: memory } };
      }
      if (cmd._op === "patch-project-memory") {
        Object.assign(memory, cmd._params._patch);
        return { _ok: true, _result: { _memory: memory } };
      }
      if (cmd._op === "get_app") {
        return {
          _ok: true,
          _result: {
            _entity_ids: Object.keys(state._entities),
            _view_ids: [],
            _flow_ids: Object.keys(state._flows),
          },
        };
      }
      if (cmd._op === "list_entities") {
        return {
          _ok: true,
          _result: {
            _entities: Object.keys(state._entities).map((_id) => ({ _id })),
          },
        };
      }
      if (cmd._op === "get_entity") {
        const entity_id = cmd._params?._entity_id;
        return state._entities[entity_id]
          ? { _ok: true, _result: { _entity: state._entities[entity_id] } }
          : { _ok: false, _error: "not_found" };
      }
      if (cmd._op === "list_flows") {
        return {
          _ok: true,
          _result: {
            _flows: Object.keys(state._flows).map((_id) => ({ _id })),
          },
        };
      }
      if (cmd._op === "get_flow") {
        const flow_id = cmd._params?._flow_id;
        return state._flows[flow_id]
          ? { _ok: true, _result: { _flow: state._flows[flow_id] } }
          : { _ok: false, _error: "not_found" };
      }
      if (cmd._op === "set_flow") {
        const flow = cmd._params?._flow;
        state._set_flow_calls.push(cmd);
        if (flow?._id) state._flows[flow._id] = flow;
        return { _ok: true, _result: { _flow: flow } };
      }
      return { _ok: true, _result: {} };
    };

    await (module as any)._create_conversation({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
      },
    });

    const recommendation = {
      _type: "flow",
      _title: "Complete Task flow",
      _action: {
        _prompt: "Create the Complete Task flow.",
        _requirement: {
          _id: "complete_task-flow",
          _title: "Complete Task flow",
        },
      },
    };
    const analyze_result = await (module as any)._analyze_message({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
        _message: "Create the Complete Task flow.",
        _runtime_context: {
          _guide_active_recommendation: recommendation,
          _project_memory: memory,
        },
      },
    });
    assert.equal(analyze_result._ok, true);
    assert.equal(analyze_result._result._message._metadata._intent_processor, "FlowProcessor");
    assert.equal(analyze_result._intent._artifact_request._flow_id, "complete_task");
    assert.equal(analyze_result._intent._artifact_request._action, "entity-lifecycle-transition");
    assert.equal(analyze_result._intent._artifact_request._target_value, "completed");
    assert.equal(analyze_result._intent._artifact_request._target_field, "status");
    assert.equal(analyze_result._intent._artifact_request._source_value, "active");
    assert.equal(analyze_result._intent._artifact_request._lifecycle_direction, "forward");
    assert.deepEqual(
      analyze_result._intent._actions[0]?._execution_payload?._params?._artifact_request,
      analyze_result._intent._artifact_request,
    );

    const artifact_message_id = analyze_result._result._message._id;
    const artifact_action_id = analyze_result._intent._actions[0]._id;
    const stale_request = {
      _operation: "create",
      _flow_id: "complete_task",
      _entity_name: "task",
      _action: "entity-lifecycle-transition",
    };
    const before_retry = await (module as any)._get_conversation({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
      },
    });
    const failed_retry = await (module as any)._apply_artifact_request({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
        _message_id: artifact_message_id,
        _action_id: artifact_action_id,
        _artifact_type: "flow",
        _artifact_request: {
          ...stale_request,
          _action_id: artifact_action_id,
        },
      },
    });
    assert.equal(failed_retry._ok, false);
    assert.equal(failed_retry._error._code, "E_XVIBE_ARTIFACT_REQUEST_INVALID");
    assert.equal(failed_retry._error._stage, "validation");
    assert.equal(failed_retry._error._recoverable, true);
    assert.match(failed_retry._error._message, /entity schema/u);
    assert.equal(Object.keys(state._flows).includes("complete_task"), false);
    assert.equal(milestone_completed(), false);

    const failed_conversation = await (module as any)._get_conversation({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
      },
    });
    assert.equal(
      failed_conversation._result._messages.length,
      before_retry._result._messages.length,
    );
    const failed_message = failed_conversation._result._messages.find((message: any) =>
      message._id === artifact_message_id
    );
    assert.equal(failed_message._intent._artifact_status, "failed");
    assert.equal(failed_message._intent._artifact_error._code, "E_XVIBE_ARTIFACT_REQUEST_INVALID");
    assert.equal(failed_message._intent._artifact_request._action, "entity-lifecycle-transition");
    assert.equal(failed_message._intent._artifact_request._target_field, "status");
    assert.equal(failed_message._intent._artifact_request._target_value, "completed");
    assert.equal(failed_message._intent._artifact_request._source_value, "active");
    assert.equal(failed_message._intent._artifact_request._lifecycle_direction, "forward");
    assert.equal(failed_message._intent._artifact_request._action_id, undefined);
    const failed_action = failed_message._intent._actions.find((action: any) =>
      action._id === artifact_action_id
    );
    assert.equal(failed_action._status, "failed");
    assert.equal(failed_action._error.includes("E_XVIBE_ARTIFACT_REQUEST_INVALID"), true);

    state._entities.task._schema.status = { _type: "String" };
    const successful_retry = await (module as any)._apply_artifact_request({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
        _message_id: artifact_message_id,
        _action_id: artifact_action_id,
        _artifact_type: "flow",
        _artifact_request: {
          ...stale_request,
          _action_id: artifact_action_id,
        },
      },
    });
    assert.equal(successful_retry._ok, true, JSON.stringify(successful_retry));
    assert.equal(successful_retry._flow_id, "complete_task");
    assert.equal(successful_retry._action, "entity-lifecycle-transition");
    assert.equal(state._set_flow_calls.length, 1);
    assert.deepEqual(
      state._flows.complete_task._steps[0]._command._params._updates,
      { status: "completed" },
    );
    assert.equal(milestone_completed(), true);

    const successful_conversation = await (module as any)._get_conversation({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
      },
    });
    assert.equal(
      successful_conversation._result._messages.length,
      before_retry._result._messages.length,
    );
    const successful_message = successful_conversation._result._messages.find((message: any) =>
      message._id === artifact_message_id
    );
    assert.equal(successful_message._intent._artifact_status, "done");
    assert.equal(successful_message._intent._artifact_error, undefined);
    assert.deepEqual(
      successful_message._intent._artifact_request,
      failed_message._intent._artifact_request,
    );
    assert.equal(successful_message._intent._artifact_request._action_id, undefined);
    const successful_action = successful_message._intent._actions.find((action: any) =>
      action._id === artifact_action_id
    );
    assert.equal(successful_action._status, "done");
    assert.equal(successful_action._result._flow_id, "complete_task");

    const idempotent_retry = await (module as any)._apply_artifact_request({
      _params: {
        _app_id: app_id,
        _env: env,
        _action_id: artifact_action_id,
        _artifact_type: "flow",
        _artifact_request: {
          ...stale_request,
          _action_id: artifact_action_id,
        },
      },
    });
    assert.equal(idempotent_retry._ok, true);
    assert.equal(idempotent_retry._already_exists, true);
    assert.equal(state._set_flow_calls.length, 1);
  } finally {
    (_x as any).execute = original_execute;
    (_x as any).getModule = original_get_module;
    await rm(work_folder, { recursive: true, force: true });
  }
}

async function assert_lifecycle_flow_request_normalization_matrix(): Promise<void> {
  const cases = [
    {
      _flow_id: "mark_purchased",
      _title: "Mark Purchased",
      _entity_id: "shopping_item",
      _entity_title: "Shopping Item",
      _fields: ["name", "purchased"],
      _schema: { name: { _type: "String" }, purchased: { _type: "Boolean" } },
      _states: ["needed", "purchased"],
      _expected_field: "purchased",
      _expected_value: "purchased",
      _expected_source: "needed",
      _expected_direction: "forward",
      _expected_patch: { purchased: true },
    },
    {
      _flow_id: "mark_unpurchased",
      _title: "Mark Unpurchased",
      _entity_id: "shopping_item",
      _entity_title: "Shopping Item",
      _fields: ["name", "purchased"],
      _schema: { name: { _type: "String" }, purchased: { _type: "Boolean" } },
      _states: ["needed", "purchased"],
      _expected_field: "purchased",
      _expected_value: "needed",
      _expected_source: "purchased",
      _expected_direction: "reverse",
      _expected_patch: { purchased: false },
    },
    {
      _flow_id: "complete_task",
      _title: "Complete Task",
      _entity_id: "task",
      _entity_title: "Task",
      _fields: ["title", "status"],
      _schema: { title: { _type: "String" }, status: { _type: "String" } },
      _states: ["active", "completed"],
      _expected_field: "status",
      _expected_value: "completed",
      _expected_source: "active",
      _expected_direction: "forward",
      _expected_patch: { status: "completed" },
    },
    {
      _flow_id: "uncomplete_task",
      _title: "Uncomplete Task",
      _entity_id: "task",
      _entity_title: "Task",
      _fields: ["title", "status"],
      _schema: { title: { _type: "String" }, status: { _type: "String" } },
      _states: ["active", "completed"],
      _expected_field: "status",
      _expected_value: "active",
      _expected_source: "completed",
      _expected_direction: "reverse",
      _expected_patch: { status: "active" },
    },
    {
      _flow_id: "mark_packed",
      _title: "Mark Packed",
      _entity_id: "packing_item",
      _entity_title: "Packing Item",
      _fields: ["name", "packed"],
      _schema: { name: { _type: "String" }, packed: { _type: "Boolean" } },
      _states: ["needed", "packed"],
      _expected_field: "packed",
      _expected_value: "packed",
      _expected_source: "needed",
      _expected_direction: "forward",
      _expected_patch: { packed: true },
    },
    {
      _flow_id: "mark_unpacked",
      _title: "Mark Unpacked",
      _entity_id: "packing_item",
      _entity_title: "Packing Item",
      _fields: ["name", "packed"],
      _schema: { name: { _type: "String" }, packed: { _type: "Boolean" } },
      _states: ["needed", "packed"],
      _expected_field: "packed",
      _expected_value: "needed",
      _expected_source: "packed",
      _expected_direction: "reverse",
      _expected_patch: { packed: false },
    },
    {
      _flow_id: "resolve_issue",
      _title: "Resolve Issue",
      _entity_id: "issue",
      _entity_title: "Issue",
      _fields: ["title", "status"],
      _schema: { title: { _type: "String" }, status: { _type: "String" } },
      _states: ["open", "resolved"],
      _expected_field: "status",
      _expected_value: "resolved",
      _expected_source: "open",
      _expected_direction: "forward",
      _expected_patch: { status: "resolved" },
    },
    {
      _flow_id: "cancel_appointment",
      _title: "Cancel Appointment",
      _entity_id: "appointment",
      _entity_title: "Appointment",
      _fields: ["title", "status"],
      _schema: { title: { _type: "String" }, status: { _type: "String" } },
      _states: ["scheduled", "cancelled"],
      _expected_field: "status",
      _expected_value: "cancelled",
      _expected_source: "scheduled",
      _expected_direction: "forward",
      _expected_patch: { status: "cancelled" },
    },
  ];

  const original_execute = (_x as any).execute;
  const original_get_module = (_x as any).getModule;

  try {
    for (const test_case of cases) {
      const work_folder = await mkdtemp(path.join(tmpdir(), "xvibe-lifecycle-flow-"));
      const apps_root = path.join(work_folder, "xvm", "apps");
      const module = new XVibeModule();
      const memory = semantic_flow_memory({
        _entity_id: test_case._entity_id,
        _entity_title: test_case._entity_title,
        _fields: test_case._fields,
        _states: test_case._states,
        _flows: [
          {
            _id: test_case._flow_id,
            _title: test_case._title,
            _purpose: `Apply the ${test_case._entity_title} lifecycle transition.`,
          },
        ],
      });
      const state = {
        _entities: {
          [test_case._entity_id]: {
            _id: test_case._entity_id,
            _schema: test_case._schema,
          },
        } as Record<string, any>,
        _flows: {} as Record<string, any>,
        _set_flow_calls: [] as any[],
      };
      const captured_requests: any[] = [];
      const executor = (module as any).artifact_executor;
      const original_apply = executor.apply.bind(executor);
      executor.apply = async (cmd: any) => {
        captured_requests.push(clone_test_json(cmd?._params?._artifact_request));
        return original_apply(cmd);
      };

      (_x as any).getModule = (name: string) => {
        if (name === "server-xvm") {
          return {
            _work_folder: work_folder,
            _apps_root: apps_root,
          };
        }
        return typeof original_get_module === "function"
          ? original_get_module.call(_x, name)
          : undefined;
      };
      (_x as any).execute = async (cmd: any) => {
        if (cmd?._module !== "server-xvm") {
          throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
        }
        if (cmd._op === "get-project-memory") {
          return { _ok: true, _result: { _memory: memory } };
        }
        if (cmd._op === "patch-project-memory") {
          Object.assign(memory, cmd._params._patch);
          return { _ok: true, _result: { _memory: memory } };
        }
        if (cmd._op === "get_app") {
          return {
            _ok: true,
            _result: {
              _entity_ids: Object.keys(state._entities),
              _view_ids: [],
              _flow_ids: Object.keys(state._flows),
            },
          };
        }
        if (cmd._op === "list_entities") {
          return {
            _ok: true,
            _result: {
              _entities: Object.keys(state._entities).map((_id) => ({ _id })),
            },
          };
        }
        if (cmd._op === "get_entity") {
          const entity_id = cmd._params?._entity_id;
          return state._entities[entity_id]
            ? { _ok: true, _result: { _entity: state._entities[entity_id] } }
            : { _ok: false, _error: "not_found" };
        }
        if (cmd._op === "list_flows") {
          return {
            _ok: true,
            _result: {
              _flows: Object.keys(state._flows).map((_id) => ({ _id })),
            },
          };
        }
        if (cmd._op === "get_flow") {
          const flow_id = cmd._params?._flow_id;
          return state._flows[flow_id]
            ? { _ok: true, _result: { _flow: state._flows[flow_id] } }
            : { _ok: false, _error: "not_found" };
        }
        if (cmd._op === "set_flow") {
          const flow = cmd._params?._flow;
          state._set_flow_calls.push(cmd);
          if (flow?._id) state._flows[flow._id] = flow;
          return { _ok: true, _result: { _flow: flow } };
        }
        return { _ok: true, _result: {} };
      };

      const canonical = resolve_semantic_flow_artifact_request({
        _project_memory: memory,
        _flow_id: test_case._flow_id,
      });
      assert.equal(canonical._ok, true);
      if (!canonical._ok) throw new Error(canonical._error._message);

      const executable = await (module as any)._apply_artifact_request({
        _params: {
          _app_id: `lifecycle-${test_case._flow_id}`,
          _env: "test",
          _action_id: `${test_case._flow_id}-action`,
          _artifact_type: "flow",
          _artifact_request: {
            _operation: "create",
            _flow_id: test_case._flow_id,
            _entity_name: test_case._entity_id,
            _action: "entity-lifecycle-transition",
            _action_id: `${test_case._flow_id}-action`,
          },
        },
      });
      assert.equal(executable._ok, true, JSON.stringify(executable));
      assert.equal(captured_requests.length, 1);
      assert.deepEqual(captured_requests[0], canonical._artifact_request);
      assert.equal(captured_requests[0]._target_field, test_case._expected_field);
      assert.equal(captured_requests[0]._target_value, test_case._expected_value);
      assert.equal(captured_requests[0]._source_value, test_case._expected_source);
      assert.equal(captured_requests[0]._lifecycle_direction, test_case._expected_direction);
      assert.equal(captured_requests[0]._action_id, undefined);
      assert.deepEqual(
        state._flows[test_case._flow_id]._steps[0]._command._params._updates,
        test_case._expected_patch,
      );

      const retry = await (module as any)._apply_artifact_request({
        _params: {
          _app_id: `lifecycle-${test_case._flow_id}`,
          _env: "test",
          _action_id: `${test_case._flow_id}-action`,
          _artifact_type: "flow",
          _artifact_request: {
            _operation: "create",
            _flow_id: test_case._flow_id,
            _entity_name: test_case._entity_id,
            _action: "entity-lifecycle-transition",
            _action_id: `${test_case._flow_id}-action`,
          },
        },
      });
      assert.equal(retry._ok, true);
      assert.equal(retry._already_exists, true);
      assert.equal(state._set_flow_calls.length, 1);
      assert.equal(captured_requests.length, 2);
      assert.deepEqual(captured_requests[1], canonical._artifact_request);
      assert.equal(captured_requests[1]._action_id, undefined);
      await rm(work_folder, { recursive: true, force: true });
    }

    const missing_work_folder = await mkdtemp(path.join(tmpdir(), "xvibe-lifecycle-missing-"));
    const missing_module = new XVibeModule();
    (_x as any).getModule = (name: string) => {
      if (name === "server-xvm") {
        return {
          _work_folder: missing_work_folder,
          _apps_root: path.join(missing_work_folder, "xvm", "apps"),
        };
      }
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };
    (_x as any).execute = async (cmd: any) => {
      if (cmd?._module !== "server-xvm") {
        throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
      }
      if (cmd._op === "get-project-memory") {
        return {
          _ok: true,
          _result: {
            _memory: semantic_flow_memory({
              _entity_id: "thing",
              _fields: ["title", "status"],
              _flows: [{ _id: "custom_lifecycle", _title: "Custom Lifecycle" }],
            }),
          },
        };
      }
      if (cmd._op === "get_app") {
        return { _ok: true, _result: { _entity_ids: ["thing"], _view_ids: [], _flow_ids: [] } };
      }
      if (cmd._op === "get_entity") {
        return {
          _ok: true,
          _result: {
            _entity: {
              _id: "thing",
              _schema: { title: { _type: "String" }, status: { _type: "String" } },
            },
          },
        };
      }
      if (cmd._op === "list_flows") {
        return { _ok: true, _result: { _flows: [] } };
      }
      if (cmd._op === "get_flow") {
        return { _ok: false, _error: "not_found" };
      }
      return { _ok: true, _result: {} };
    };
    const missing_target = await (missing_module as any)._apply_artifact_request({
      _params: {
        _app_id: "lifecycle-missing-target",
        _env: "test",
        _artifact_type: "flow",
        _artifact_request: {
          _operation: "create",
          _flow_id: "custom_lifecycle",
          _entity_name: "thing",
          _action: "entity-lifecycle-transition",
        },
      },
    });
    assert.equal(missing_target._ok, false);
    assert.equal(missing_target._error._code, "E_XVIBE_ARTIFACT_REQUEST_INVALID");
    assert.match(missing_target._error._message, /_target_value is required/u);
    await rm(missing_work_folder, { recursive: true, force: true });
  } finally {
    (_x as any).execute = original_execute;
    (_x as any).getModule = original_get_module;
  }
}

function planning_memory_from_plan(input: {
  _plan: XVibeInitialPlanningOutput;
  _stage: "planning" | "building";
  _confirmed: boolean;
  _include_semantic_generation_plan: boolean;
}): any {
  const semantic_generation_plan =
    input._include_semantic_generation_plan
      ? semantic_generation_for_test(input._plan)
      : undefined;
  return {
    _version: 1,
    _stage: input._stage,
    _vision: input._plan._initial_vision,
    _goal: input._plan._goal,
    _summary: input._plan._summary,
    _current_focus: input._plan._milestones[0]?._title ?? "",
    _completed: [],
    _parking_lot: [],
    _decisions: [],
    _notes: [],
    _updated_at: new Date(0).toISOString(),
    _proposed: {
      _entities: input._plan._proposed_entities,
      _views: input._plan._proposed_views,
      _flows: input._plan._proposed_flows,
      _server_modules: input._plan._proposed_modules,
    },
    _milestones: project_memory_milestones_from_plan(input._plan),
    ...(input._confirmed ? { _confirmed_initial_plan: input._plan } : {}),
    ...(semantic_generation_plan
      ? { _semantic_generation_plan: semantic_generation_plan }
      : {}),
  };
}

async function assert_guide_activation_lifecycle_boundary(): Promise<void> {
  const module = new XVibeModule();
  const runtime_assets = {
    _entities: [],
    _flows: [],
    _views: [],
    _modules: [],
  };
  const initial_plan = await analyze_prompt("I want to build a personal shopping list app.");
  const initial_memory = planning_memory_from_plan({
    _plan: initial_plan,
    _stage: "planning",
    _confirmed: false,
    _include_semantic_generation_plan: false,
  });
  const initial_guide = await (module as any)._get_guide_recommendation({
    _params: {
      _app_id: "guide-lifecycle-test",
      _env: "test",
      _project_memory: initial_memory,
      _runtime_assets: runtime_assets,
    },
  });
  assert.equal(initial_guide._ok, true);
  assert.equal(initial_guide._recommendation, null);
  assert.equal(initial_guide._guide_state._available, false);
  assert.equal(initial_guide._guide_state._reason, "project_planning_not_confirmed");
  assert.equal(
    initial_guide._guide_state._message,
    "Complete and confirm the project plan to begin building.",
  );

  const ready_plan = await ready_personal_shopping_list_plan();
  const ready_unconfirmed_memory = planning_memory_from_plan({
    _plan: ready_plan,
    _stage: "planning",
    _confirmed: false,
    _include_semantic_generation_plan: true,
  });
  const ready_unconfirmed_guide = await (module as any)._get_guide_recommendation({
    _params: {
      _app_id: "guide-lifecycle-test",
      _env: "test",
      _project_memory: ready_unconfirmed_memory,
      _runtime_assets: runtime_assets,
    },
  });
  assert.equal(ready_unconfirmed_guide._ok, true);
  assert.equal(ready_unconfirmed_guide._recommendation, null);
  assert.equal(ready_unconfirmed_guide._guide_state._available, false);
  assert.equal(
    ready_unconfirmed_guide._guide_state._reason,
    "project_planning_not_confirmed",
  );

  const confirmed_memory = shopping_list_guide_memory(ready_plan);
  const confirmed_guide = await (module as any)._get_guide_recommendation({
    _params: {
      _app_id: "guide-lifecycle-test",
      _env: "test",
      _project_memory: confirmed_memory,
      _runtime_assets: runtime_assets,
    },
  });
  assert.equal(confirmed_guide._ok, true);
  assert.equal(confirmed_guide._guide_state._available, true);
  assert.equal(confirmed_guide._guide_state._reason, "ready");
  assert.equal(confirmed_guide._recommendation?._title, "Set up shopping item management");
  assert.equal(confirmed_guide._recommendation?._type, "crud");
  assert.match(
    confirmed_guide._recommendation?._action?._prompt ?? "",
    /^Create Shopping Item CRUD with fields:/u,
  );
  assert.equal((confirmed_guide._recommendation?._reason ?? "").includes("CRUD"), false);

  const confirmed_v2_tracker =
    await confirmed_v2_tracker_memory_for_test({
      _message: "I want to track how many grams of protein I eat every day.",
    });
  const confirmed_v2_guide_state =
    resolve_xvibe_guide_execution_state(confirmed_v2_tracker._memory);
  assert.equal(confirmed_v2_guide_state._available, true);
  assert.equal(confirmed_v2_guide_state._reason, "ready");
  const confirmed_v2_missing_handoff =
    clone_test_json(confirmed_v2_tracker._memory);
  delete confirmed_v2_missing_handoff._planner_v2_generation_handoff;
  const confirmed_v2_missing_handoff_state =
    resolve_xvibe_guide_execution_state(confirmed_v2_missing_handoff);
  assert.equal(confirmed_v2_missing_handoff_state._available, true);
  assert.equal(confirmed_v2_missing_handoff_state._reason, "ready");
  delete confirmed_v2_missing_handoff._confirmed_application_plan_v2;
  const confirmed_v2_missing_plan_state =
    resolve_xvibe_guide_execution_state(confirmed_v2_missing_handoff);
  assert.equal(confirmed_v2_missing_plan_state._available, false);
  assert.equal(
    confirmed_v2_missing_plan_state._reason,
    "semantic_generation_plan_unavailable",
  );
  assert.equal(
    confirmed_v2_missing_plan_state._blockers?.includes("planner_v2_confirmed_plan_missing"),
    true,
  );

  const original_execute = (_x as any).execute;
  const original_get_module = (_x as any).getModule;
  try {
    (_x as any).getModule = (name: string) => {
      if (name === "server-xvm") return { _work_folder: "/tmp/xvibe-guide-lifecycle" };
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };
    (_x as any).execute = async (cmd: any) => {
      if (cmd?._module === "server-xvm" && cmd?._op === "get-project-memory") {
        return { _ok: true, _result: { _memory: ready_unconfirmed_memory } };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "get_app") {
        return {
          _ok: true,
          _result: {
            _entity_ids: [],
            _view_ids: [],
            _flow_ids: [],
          },
        };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "list_entities") {
        return { _ok: true, _result: { _entities: [] } };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "list_views") {
        return { _ok: true, _result: { _views: [] } };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "list_flows") {
        return { _ok: true, _result: { _flows: [] } };
      }
      throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
    };
    const stale_handoff = await new XVibeIntentEngine().analyze({
      _message: confirmed_guide._recommendation._action._prompt,
      _runtime_context: {
        _app_id: "guide-lifecycle-test",
        _env: "test",
        _guide_active_recommendation: confirmed_guide._recommendation,
      },
    });
    assert.equal(stale_handoff._ok, true);
    assert.equal(stale_handoff._processor, "CrudProcessor");
    assert.notEqual(stale_handoff._processor, "EntityProcessor");
    assert.notEqual(stale_handoff._intent?._artifact_type, "entity");
  } finally {
    (_x as any).execute = original_execute;
    (_x as any).getModule = original_get_module;
  }
}

function starter_adaptation_memory(input: {
  app_label: string;
  entities: any[];
  views?: any[];
  flows?: any[];
  patterns?: XVibeInitialSemanticPattern[];
  lifecycle_states?: string[];
  completed?: any[];
  core_object_id?: string;
}): any {
  const primary_entity =
    input.entities.find((entity) => entity?._id === input.core_object_id) ??
    input.entities[0] ??
    { _id: "primary", _title: "Primary" };
  const semantic_traits = {
    _version: 1,
    _patterns: (input.patterns ?? ["list_or_tracker"] as XVibeInitialSemanticPattern[]).map((pattern) => ({
      _value: pattern,
      _state: "explicit",
      _source: "test",
      _confidence: 0.9,
    })),
    _domain: { _value: "starter_test", _state: "explicit", _source: "test", _confidence: 0.9 },
    _core_objects: [
      {
        _id: primary_entity._id,
        _label: primary_entity._title ?? primary_entity._id,
        _value: primary_entity._id,
        _state: "explicit",
        _source: "test",
        _confidence: 0.9,
      },
    ],
    _object_lifecycle: input.lifecycle_states
      ? [
        {
          _object_id: primary_entity._id,
          _value: "lifecycle",
          _state: "explicit",
          _source: "test",
          _confidence: 0.9,
          _states: input.lifecycle_states,
          _transitions: input.lifecycle_states.length >= 2
            ? [`${input.lifecycle_states[0]}_to_${input.lifecycle_states[input.lifecycle_states.length - 1]}`]
            : [],
        },
      ]
      : [],
    _user_actions: [],
    _usage_pattern: { _value: "single_user", _state: "explicit", _source: "test", _confidence: 0.9 },
    _audience_scope: { _value: "self", _state: "explicit", _source: "test", _confidence: 0.9 },
    _collaboration_model: { _value: "single_user", _state: "explicit", _source: "test", _confidence: 0.9 },
    _interface_type: { _value: "app", _state: "explicit", _source: "test", _confidence: 0.9 },
    _persistence_needs: [],
    _automation_ai_requirements: [],
    _compatibility: {
      _inferred_archetype: "personal_app",
      _relationship: "compatible",
      _confidence: 0.9,
      _rationale: "Test fixture.",
    },
  };
  return {
    _version: 1,
    _stage: "building",
    _vision: `Build a ${input.app_label}.`,
    _goal: `Build a ${input.app_label}.`,
    _summary: `Build a ${input.app_label}.`,
    _semantic_generation_plan: {
      _type: "xvibe-semantic-generation-plan",
      _version: XVIBE_SEMANTIC_GENERATION_PLAN_VERSION,
      _source: "confirmed_initial_plan",
      _goal: `Build a ${input.app_label}.`,
      _summary: `Build a ${input.app_label}.`,
      _initial_vision: `Build a ${input.app_label}.`,
      _entities: input.entities,
      _views: input.views ?? [],
      _flows: input.flows ?? [],
      _modules: [],
      _capabilities: [],
      _milestones: [],
      _semantic_context: semantic_traits,
      _semantic_traits: semantic_traits,
    },
    _confirmed_initial_plan: {
      _type: "project-plan",
      _status: "confirmed",
      _semantic_traits: semantic_traits,
    },
    _proposed: {
      _entities: input.entities,
      _views: input.views ?? [],
      _flows: input.flows ?? [],
      _server_modules: [],
    },
    _current_focus: "Starter App Build",
    _completed: input.completed ?? [],
    _achievements: [],
    _milestones: [
      {
        _id: "starter-app-build",
        _title: "Starter App Build",
        _items: [
          {
            _id: `${input.entities[0]?._id ?? "primary"}-model`,
            _title: `${input.entities[0]?._title ?? "Primary"} model`,
            _completed: false,
            _semantic_type: "entity",
            _artifact_type: "entity",
            _entity_id: input.entities[0]?._id,
          },
          {
            _id: `${input.views?.[0]?._id ?? "main"}-view`,
            _title: `${input.views?.[0]?._title ?? "Main"} view`,
            _completed: false,
            _semantic_type: "view",
            _artifact_type: "view",
            _view_id: input.views?.[0]?._id ?? "main",
          },
        ],
      },
    ],
    _parking_lot: [],
    _decisions: [],
    _notes: [],
    _updated_at: new Date(0).toISOString(),
  };
}

function starter_runtime_assets(starter_id: "dashboard" | "empty" = "dashboard"): any {
  const starter = starter_metadata_for_id(starter_id);
  return {
    _views: [{ _id: "main" }],
    _flows: [],
    _entities: [],
    _modules: [],
    _app: {
      _id: "starter-guide-test",
      _view_ids: ["main"],
      _flow_ids: [],
      _entity_ids: [],
      _meta: {
        _entry_view_id: "main",
        _starter_id: starter_id,
        ...(starter ? { _starter: starter } : {}),
      },
    },
    ...(starter ? { _starter: starter } : {}),
  };
}

function starter_runtime_app_result(starter_id: "dashboard" | "empty" = "dashboard"): any {
  const starter = starter_metadata_for_id(starter_id);
  return {
    _view_ids: ["main"],
    _flow_ids: [
      "add_shopping_item",
      "edit_shopping_item",
      "delete_shopping_item",
      "mark_purchased",
    ],
    _entity_ids: ["shopping_item"],
    _meta: {
      _starter_id: starter_id,
      ...(starter ? { _starter: starter } : {}),
    },
  };
}

function starter_dashboard_view(input: {
  adapted?: boolean;
  missing_preserved?: string[];
} = {}): any {
  const missing = new Set(input.missing_preserved ?? []);
  const include = (id: string, node: any) => missing.has(id) ? undefined : node;
  const adapted = input.adapted === true;
  const maybe = (node: any) => node === undefined ? [] : [node];

  return {
    _id: "main",
    _type: "view",
    _children: [
      ...maybe(include("dashboard-style-sheet", {
        _id: "dashboard-style-sheet",
        _type: "style-sheet",
      })),
      ...maybe(include("dashboard-shell", {
        _id: "dashboard-shell",
        _type: "view",
        _children: [
          ...maybe(include("dashboard-sidebar", {
            _id: "dashboard-sidebar",
            _type: "sidebar",
            _title: adapted ? "Shopping List" : "Xpell Dashboard Starter",
            _logo: include("dashboard-sidebar-logo", {
              _id: "dashboard-sidebar-logo",
              _type: "image",
            }),
            _nav: include("dashboard-primary-nav", {
              _id: "dashboard-primary-nav",
              _type: "navlist",
              _items: adapted
                ? [{ _id: "shopping-items-nav", _label: "Items" }]
                : [{ _id: "dashboard-nav-records", _label: "Records" }],
            }),
          })),
          ...maybe(include("dashboard-main-scroll", {
            _id: "dashboard-main-scroll",
            _type: "scroll",
            _children: [
              ...maybe(include("dashboard-toolbar", {
                _id: "dashboard-toolbar",
                _type: "toolbar",
                _children: [
                  ...maybe(include("dashboard-toolbar-title-group", {
                    _id: "dashboard-toolbar-title-group",
                    _type: "stack",
                    _children: [
                      {
                        _id: "dashboard-page-title",
                        _type: "label",
                        _text: adapted ? "Shopping List" : "Dashboard",
                      },
                    ],
                  })),
                  ...maybe(include("dashboard-toolbar-actions", {
                    _id: "dashboard-toolbar-actions",
                    _type: "igroup",
                    _children: [
                      ...maybe(include("dashboard-theme-select", {
                        _id: "dashboard-theme-select",
                        _type: "select",
                      })),
                    ],
                  })),
                ],
              })),
              adapted
                ? {
                  _id: "dashboard-overview-section",
                  _type: "xsection",
                  _title: "Shopping items",
                  _children: [
                    {
                      _id: "shopping-item-list",
                      _type: "table",
                      _title: "Shopping Item list",
                    },
                  ],
                }
                : {
                  _id: "dashboard-overview-section",
                  _type: "xsection",
                  _title: "Overview",
                  _subtitle: "Business-neutral starter for generic dashboard records.",
                  _children: [
                    {
                      _id: "dashboard-kpi-grid",
                      _type: "grid",
                      _children: [
                        {
                          _id: "dashboard-records-kpi",
                          _type: "kpi-card",
                          _label: "Dashboard records",
                        },
                        {
                          _id: "dashboard-completion-kpi",
                          _type: "kpi-card",
                          _label: "Completion rate",
                        },
                      ],
                    },
                  ],
                },
              adapted
                ? {
                  _id: "dashboard-records-section",
                  _type: "xsection",
                  _title: "Purchased item history",
                }
                : {
                  _id: "dashboard-records-section",
                  _type: "xsection",
                  _title: "Records",
                  _children: [
                    {
                      _id: "dashboard-records-table",
                      _type: "table",
                      _rows: [{ record_name: "Record intake" }],
                    },
                  ],
                },
              adapted
                ? {
                  _id: "shopping-add-item-panel",
                  _type: "xsection",
                  _title: "Add Shopping Item",
                }
                : {
                  _id: "dashboard-secondary-grid",
                  _type: "grid",
                  _children: [
                    {
                      _id: "dashboard-activity-section",
                      _type: "xsection",
                      _title: "Recent activity",
                    },
                    {
                      _id: "dashboard-settings-section",
                      _type: "xsection",
                      _title: "Settings",
                      _children: [
                        {
                          _id: "dashboard-settings-card",
                          _type: "card",
                          _title: "Workspace preferences",
                        },
                      ],
                    },
                  ],
                },
            ],
          })),
        ],
      })),
      ...(adapted
        ? []
        : [
          {
            _id: "dashboard-create-record-modal",
            _type: "modal",
            _title: "Create record",
          },
          {
            _id: "dashboard-feedback-toast",
            _type: "toast",
            _text: "Dashboard settings saved",
          },
        ]),
    ],
  };
}

function starter_list_view(): any {
  return {
    _id: "main",
    _type: "view",
    _children: [
      { _id: "list-starter-style-sheet", _type: "style-sheet" },
      {
        _id: "list-starter-shell",
        _type: "view",
        _children: [
          {
            _id: "list-starter-header",
            _type: "header",
            _children: [
              { _id: "list-starter-page-title", _type: "label", _text: "List" },
              { _id: "list-starter-page-subtitle", _type: "label", _text: "Track records" },
              {
                _id: "list-starter-toolbar",
                _type: "toolbar",
                _children: [
                  { _id: "list-starter-search", _type: "search" },
                  { _id: "list-starter-status-filter", _type: "select" },
                  {
                    _id: "list-starter-toolbar-actions",
                    _type: "igroup",
                    _children: [
                      { _id: "list-starter-theme-select", _type: "xselect" },
                      { _id: "list-starter-primary-action", _type: "button", _text: "Add" },
                    ],
                  },
                ],
              },
            ],
          },
          {
            _id: "list-starter-main-scroll",
            _type: "scroll",
            _children: [
              {
                _id: "list-starter-primary-content",
                _type: "xsection",
                _children: [
                  {
                    _id: "list-starter-list-region",
                    _type: "xsection",
                    _children: [{ _id: "list-starter-list-table", _type: "table" }],
                  },
                  {
                    _id: "list-starter-history-region",
                    _type: "xsection",
                    _children: [{ _id: "list-starter-history-table", _type: "table" }],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  };
}

function starter_empty_view(): any {
  return {
    _id: "main",
    _type: "view",
    _children: [
      { _id: "empty-starter-style-sheet", _type: "style-sheet" },
    ],
  };
}

function materialize_memory(input: {
  app_label: string;
  entity_id: string;
  entity_title: string;
  fields?: unknown;
  entity_extra?: Record<string, any>;
  view_id: string;
  view_title: string;
  flows: any[];
  patterns?: XVibeInitialSemanticPattern[];
  lifecycle_states?: string[];
}): any {
  return starter_adaptation_memory({
    app_label: input.app_label,
    entities: [
      {
        _id: input.entity_id,
        _title: input.entity_title,
        _fields: input.fields ?? [
          { _id: "name", _name: "name", _label: "Name", _type: "string" },
          { _id: "status", _name: "status", _label: "Status", _type: "string" },
        ],
        ...(input.entity_extra ?? {}),
      },
    ],
    views: [{ _id: input.view_id, _title: input.view_title }],
    flows: input.flows,
    patterns: input.patterns ?? ["list_or_tracker"],
    lifecycle_states: input.lifecycle_states ?? ["active", "completed"],
  });
}

function materialize_user_schema_fields(entity: any): string[] {
  const schema = entity?._schema && typeof entity._schema === "object" ? entity._schema : {};
  return Object.keys(schema).filter((field) => !field.startsWith("_"));
}

function assert_materialized_schema_fields(entity: any, expected: string[]): void {
  assert.deepEqual(materialize_user_schema_fields(entity), expected);
  for (const field of expected) {
    assert.equal(typeof entity._schema[field]?._type, "string", `schema field ${field} should have a type`);
  }
}

function assert_materialized_form_fields(view: any, view_id: string, expected: string[]): void {
  const actual = new Set<string>();
  find_json_object(view, (node) => {
    if (typeof node?._field === "string") actual.add(node._field);
    return false;
  });
  for (const field of expected) {
    const field_node = find_json_object(view, (node) =>
      node?._field === field ||
      node?._id === `${view_id}-field-${field}` ||
      node?._control?._name === field
    );
    assert.equal(
      field_node?._field,
      field,
      `form should include field ${field}; actual=${JSON.stringify(Array.from(actual))}`,
    );
  }
}

function assert_materialized_table_fields(view: any, view_id: string, expected: string[]): void {
  const table = find_json_object_by_id(view, `${view_id}-table`);
  assert.ok(table, `table ${view_id}-table should exist`);
  const columns = Array.isArray(table._columns) ? table._columns : [];
  const data_columns = columns
    .filter((column: any) => column && column._key !== "_actions" && column.key !== "_actions")
    .map((column: any) => column._key ?? column.key);
  assert.deepEqual(data_columns, expected);
}

function materialize_empty_ledger(resume_token: string): any {
  return {
    _status: "partial_failed",
    _resume_token: resume_token,
    _stages: [
      "load-runtime-truth",
      "normalize-plan",
      "prepare-starter",
      "ensure-entities",
      "ensure-crud",
      "ensure-lifecycle-flows",
      "ensure-views",
      "compose-primary-experience",
      "validate-bindings",
      "operational-smoke",
      "record-completion",
    ].map((_id) => ({
      _id,
      _status:
        _id === "ensure-crud"
          ? "failed"
          : ["load-runtime-truth", "normalize-plan", "prepare-starter", "ensure-entities"].includes(_id)
            ? "completed"
            : "pending",
      _changed: false,
      _attempts: _id === "ensure-crud" ? 1 : 0,
      ...(_id === "ensure-crud"
        ? {
            _error: {
              _code: "E_TEST_PREVIOUS_CRUD_FAILED",
              _message: "Previous CRUD failed.",
              _recoverable: true,
            },
          }
        : {}),
    })),
    _created: { _entities: ["shopping_item"], _views: [], _flows: [] },
    _existing: { _entities: [], _views: [], _flows: [] },
    _verified: { _bindings: false, _operational: false },
    _next_action: {
      _stage_id: "ensure-crud",
      _reason: "Previous CRUD failed.",
      _recoverable: true,
    },
  };
}

async function assert_materialize_confirmed_plan_acceptance(): Promise<void> {
  const module = new XVibeModule();
  const original_execute = (_x as any).execute;
  const original_get_module = (_x as any).getModule;
  const original_planner_plan_app = (module as any).planner.plan_app;
  const original_update_conversation_action = (ConversationManager as any).updateConversationAction;
  const original_update_conversation_artifact = (ConversationManager as any).updateConversationArtifact;
  const work_folder = await mkdtemp(path.join(tmpdir(), "xvibe-materialize-"));
  const apps_root = path.join(work_folder, "xvm", "apps");
  let materialize_action_updates = 0;
  let materialize_artifact_updates = 0;
  type MaterializeState = {
    memory: any;
    initial_memory: any;
    starter: any;
    views: Record<string, any>;
    entities: Record<string, any>;
    flows: Record<string, any>;
    entry_view_id: string;
    patches: any[];
    pushed_views: string[];
    generated_view_operations: string[];
    set_entities: string[];
    set_flows: string[];
    get_entity_calls: string[];
    extra_runtime_entity_ids?: string[];
    get_entity_failures?: Record<string, any>;
    fail_compose_once?: boolean;
    failed_compose?: boolean;
    fail_generated_view_once?: string;
    failed_generated_view?: boolean;
  };
  const states = new Map<string, MaterializeState>();
  const state_key = (app_id: string, env: string) => `${env}\u0000${app_id}`;
  const add_state = (input: {
    app_id: string;
    env: string;
    starter_id: "list" | "dashboard" | "empty";
    memory: any;
    view: any;
    existing?: Partial<Pick<MaterializeState, "entities" | "views" | "flows">>;
    extra_runtime_entity_ids?: string[];
    get_entity_failures?: Record<string, any>;
    fail_compose_once?: boolean;
    fail_generated_view_once?: string;
  }) => {
    const starter = starter_metadata_for_id(input.starter_id)!;
    states.set(state_key(input.app_id, input.env), {
      memory: input.memory,
      initial_memory: JSON.parse(JSON.stringify(input.memory)),
      starter,
      views: {
        main: input.view,
        ...(input.existing?.views ?? {}),
      },
      entities: { ...(input.existing?.entities ?? {}) },
      flows: { ...(input.existing?.flows ?? {}) },
      entry_view_id: "main",
      patches: [],
      pushed_views: [],
      generated_view_operations: [],
      set_entities: [],
      set_flows: [],
      get_entity_calls: [],
      extra_runtime_entity_ids: input.extra_runtime_entity_ids,
      get_entity_failures: input.get_entity_failures,
      fail_compose_once: input.fail_compose_once,
      fail_generated_view_once: input.fail_generated_view_once,
    });
  };
  const get_state = (cmd: any): MaterializeState => {
    const app_id = cmd?._params?._app_id;
    const env = cmd?._params?._env ?? "default";
    const state = states.get(state_key(app_id, env));
    if (!state) throw new Error(`Missing materialize test state for ${env}/${app_id}`);
    return state;
  };
  const list_refs = (records: Record<string, any>) =>
    Object.keys(records).map((_id) => ({ _id }));

  try {
    (ConversationManager as any).updateConversationAction = async () => {
      materialize_action_updates += 1;
      return { _ok: true, _result: { _action: { _status: "done" } } };
    };
    (ConversationManager as any).updateConversationArtifact = async () => {
      materialize_artifact_updates += 1;
      return { _ok: true, _result: {} };
    };
    (_x as any).getModule = (name: string) => {
      if (name === "server-xvm") return { _work_folder: work_folder, _apps_root: apps_root };
      if (name === "entity-manager") return undefined;
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };
    (_x as any).execute = async (cmd: any) => {
      if (cmd?._module === "xvibe" && cmd?._op === "apply-view-edit") {
        return (module as any)._apply_view_edit(cmd);
      }
      if (cmd?._module !== "server-xvm") {
        throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
      }
      const state = get_state(cmd);
      if (cmd._op === "get-project-memory") {
        if (!state.memory._semantic_generation_plan && state.initial_memory._semantic_generation_plan) {
          state.memory._semantic_generation_plan = state.initial_memory._semantic_generation_plan;
        }
        if (!state.memory._confirmed_initial_plan && state.initial_memory._confirmed_initial_plan) {
          state.memory._confirmed_initial_plan = state.initial_memory._confirmed_initial_plan;
        }
        return { _ok: true, _result: { _memory: JSON.parse(JSON.stringify(state.memory)) } };
      }
      if (cmd._op === "patch-project-memory") {
        const patch = cmd._params?._patch ?? {};
        const previous_semantic_plan = state.memory._semantic_generation_plan;
        const previous_confirmed_plan = state.memory._confirmed_initial_plan;
        state.memory = { ...state.memory, ...JSON.parse(JSON.stringify(patch)) };
        if (previous_semantic_plan && !state.memory._semantic_generation_plan) {
          state.memory._semantic_generation_plan = previous_semantic_plan;
        }
        if (previous_confirmed_plan && !state.memory._confirmed_initial_plan) {
          state.memory._confirmed_initial_plan = previous_confirmed_plan;
        }
        state.patches.push(patch);
        return { _ok: true, _result: { _memory: state.memory } };
      }
      if (cmd._op === "get_app") {
        const entity_ids =
          Array.from(new Set([
            ...Object.keys(state.entities),
            ...(state.extra_runtime_entity_ids ?? []),
          ]));
        return {
          _ok: true,
          _result: {
            _app: {
              _id: cmd._params?._app_id,
              _meta: {
                _starter: state.starter,
                _entry_view_id: state.entry_view_id,
              },
              _config: {
                _start: {
                  _view_id: state.entry_view_id,
                },
              },
              _entity_ids: entity_ids,
              _view_ids: Object.keys(state.views),
              _flow_ids: Object.keys(state.flows),
            },
          },
        };
      }
      if (cmd._op === "list_entities") {
        const entity_ids =
          Array.from(new Set([
            ...Object.keys(state.entities),
            ...(state.extra_runtime_entity_ids ?? []),
          ]));
        return { _ok: true, _result: { _entities: entity_ids.map((_id) => ({ _id })) } };
      }
      if (cmd._op === "list_views") return { _ok: true, _result: { _views: list_refs(state.views) } };
      if (cmd._op === "list_flows") return { _ok: true, _result: { _flows: list_refs(state.flows) } };
      if (cmd._op === "get_entity") {
        const entity_id = cmd._params?._entity_id;
        if (typeof entity_id === "string") state.get_entity_calls.push(entity_id);
        const injected_failure =
          typeof entity_id === "string"
            ? state.get_entity_failures?.[entity_id]
            : undefined;
        if (injected_failure) {
          if (typeof entity_id === "string") {
            delete state.get_entity_failures?.[entity_id];
            if (injected_failure?._code === "E_XVM_ENTITY_NOT_FOUND") {
              state.extra_runtime_entity_ids =
                (state.extra_runtime_entity_ids ?? []).filter((id) => id !== entity_id);
            }
          }
          throw injected_failure;
        }
        return state.entities[entity_id]
          ? { _ok: true, _result: { _entity: state.entities[entity_id] } }
          : { _ok: false, _error: "not_found" };
      }
      if (cmd._op === "set_entity") {
        const entity = cmd._params?._entity;
        if (typeof entity?._id === "string") {
          state.entities[entity._id] = entity;
          state.set_entities.push(entity._id);
        }
        return { _ok: true, _result: { _entity: entity } };
      }
      if (cmd._op === "delete_entity") {
        delete state.entities[cmd._params?._entity_id];
        return { _ok: true, _result: {} };
      }
      if (cmd._op === "get_flow") {
        const flow_id = cmd._params?._flow_id;
        return state.flows[flow_id]
          ? { _ok: true, _result: { _flow: state.flows[flow_id] } }
          : { _ok: false, _error: "not_found" };
      }
      if (cmd._op === "set_flow") {
        const flow = cmd._params?._flow;
        if (typeof flow?._id === "string") {
          state.flows[flow._id] = flow;
          state.set_flows.push(flow._id);
        }
        return { _ok: true, _result: { _flow: flow } };
      }
      if (cmd._op === "get_view") {
        const view_id = cmd._params?._view_id;
        return state.views[view_id]
          ? { _ok: true, _result: { _view: state.views[view_id] } }
          : { _ok: false, _result: { _code: "E_XVM_VIEW_NOT_FOUND" } };
      }
      if (cmd._op === "push_update") {
        const view = cmd._params?._view;
        if (typeof view?._id !== "string") return { _ok: false, _error: "missing_view_id" };
        if (
          state.fail_compose_once === true &&
          state.failed_compose !== true &&
          find_json_object_by_id(view, "starter-adaptation-primary-experience")
        ) {
          state.failed_compose = true;
          return {
            _ok: false,
            _error: {
              _code: "E_TEST_COMPOSE_PERSIST_FAILED",
              _message: "Injected composition persistence failure.",
            },
          };
        }
        state.views[view._id] = view;
        state.pushed_views.push(view._id);
        return { _ok: true, _result: { _view: view } };
      }
      if (cmd._op === "apply_generated_operation") {
        const operation = cmd._params?._operation;
        const view = operation?._artifact?._view;
        if (operation?._type !== "xvibe-generated-operation") {
          return { _ok: false, _result: { _code: "E_TEST_INVALID_GENERATED_OPERATION" } };
        }
        if (typeof view?._id !== "string") {
          return { _ok: false, _result: { _code: "E_TEST_MISSING_VIEW_ID" } };
        }
        const duplicate = first_duplicate_xui_object_id(view, view._id);
        if (duplicate) {
          return {
            _ok: false,
            _error: {
              _code: "E_XVM_DUPLICATE_OBJECT_ID",
              _message: "View contains duplicate object _id values",
              _meta: duplicate,
            },
          };
        }
        if (
          state.fail_generated_view_once === view._id &&
          state.failed_generated_view !== true
        ) {
          state.failed_generated_view = true;
          return {
            _ok: false,
            _error: {
              _code: "E_TEST_GENERATED_VIEW_PERSIST_FAILED",
              _message: `Injected generated view persistence failure: ${view._id}.`,
            },
          };
        }
        state.views[view._id] = view;
        state.pushed_views.push(view._id);
        state.generated_view_operations.push(operation._id);
        if (operation._set_default_view === true || cmd._params?._set_default_view === true) {
          state.entry_view_id = view._id;
        }
        return {
          _ok: true,
          _result: {
            _operation_id: operation._id,
            _view_id: view._id,
            _changed: true,
            _refresh: {
              _default_view_id: state.entry_view_id,
              _app: {
                _meta: {
                  _entry_view_id: state.entry_view_id,
                },
                _config: {
                  _start: {
                    _view_id: state.entry_view_id,
                  },
                },
              },
            },
          },
        };
      }
      throw new Error(`Unexpected server-xvm op ${cmd._op}`);
    };

    const scenarios = [
      {
        app_id: "materialize-shopping-list",
        env: "test",
        starter_id: "list" as const,
        memory: materialize_memory({
          app_label: "shopping list",
          entity_id: "shopping_item",
          entity_title: "Shopping Item",
          fields: ["name", "quantity", "status", "priority"],
          view_id: "shopping_item-list",
          view_title: "Shopping List",
          flows: [
            { _id: "create-shopping_item", _title: "Create Shopping Item" },
            { _id: "mark_purchased", _title: "Mark Purchased" },
          ],
          lifecycle_states: ["needed", "purchased"],
        }),
        view: starter_list_view(),
        expected_fields: ["name", "quantity", "status", "priority"],
      },
      {
        app_id: "materialize-todo-list",
        env: "test",
        starter_id: "list" as const,
        memory: materialize_memory({
          app_label: "to-do list",
          entity_id: "task",
          entity_title: "Task",
          fields: [
            { _id: "title", _type: "string", _required: true },
            { _id: "due_date", _type: "date" },
            { _id: "status", _type: "string" },
          ],
          view_id: "task-list",
          view_title: "To-do List",
          flows: [
            { _id: "create-task", _title: "Create Task" },
            { _id: "complete_task", _title: "Complete Task" },
          ],
        }),
        view: starter_list_view(),
        expected_fields: ["title", "due-date", "status"],
      },
      {
        app_id: "materialize-crm",
        env: "test",
        starter_id: "dashboard" as const,
        memory: materialize_memory({
          app_label: "CRM",
          entity_id: "customer",
          entity_title: "Customer",
          view_id: "customer-list",
          view_title: "Customers",
          flows: [{ _id: "create-customer", _title: "Create Customer" }],
          patterns: ["crud_or_record_management"],
        }),
        view: starter_dashboard_view(),
        expected_fields: ["name", "status"],
      },
      {
        app_id: "materialize-appointments",
        env: "test",
        starter_id: "dashboard" as const,
        memory: materialize_memory({
          app_label: "appointment scheduler",
          entity_id: "appointment",
          entity_title: "Appointment",
          view_id: "appointment-list",
          view_title: "Appointments",
          flows: [
            { _id: "create-appointment", _title: "Create Appointment" },
            { _id: "confirm_appointment", _title: "Confirm Appointment" },
          ],
          patterns: ["scheduling"],
          lifecycle_states: ["scheduled", "confirmed"],
        }),
        view: starter_dashboard_view(),
        expected_fields: ["name", "status"],
      },
      {
        app_id: "materialize-empty-shopping",
        env: "test",
        starter_id: "empty" as const,
        memory: materialize_memory({
          app_label: "shopping list",
          entity_id: "shopping_item",
          entity_title: "Shopping Item",
          view_id: "shopping_item-list",
          view_title: "Shopping List",
          flows: [
            { _id: "create-shopping_item", _title: "Create Shopping Item" },
            { _id: "mark_purchased", _title: "Mark Purchased" },
          ],
          lifecycle_states: ["needed", "purchased"],
        }),
        view: starter_empty_view(),
        expected_fields: ["name", "status"],
      },
    ];

    for (const scenario of scenarios) {
      add_state(scenario);
      const result = await (module as any)._materialize_confirmed_plan({
        _params: {
          _app_id: scenario.app_id,
          _env: scenario.env,
        },
      });
      const state = states.get(state_key(scenario.app_id, scenario.env))!;
      assert.equal(result._ok, true, `${scenario.app_id} should complete: ${JSON.stringify(result._next_action ?? result._stages)}`);
      assert.equal(result._status, "completed");
      assert.equal(result._stages.length, 11);
      assert.equal(result._verified._bindings, true);
      assert.equal(result._verified._operational, true);
      assert.equal(find_json_objects_by_id(state.views.main, "starter-adaptation-primary-experience").length, 1);
      assert.equal(state.set_entities.length > 0, true);
      assert.equal(state.set_flows.length > 0, true);
      const entity_name = scenario.memory._semantic_generation_plan._entities[0]._id;
      assert_materialized_schema_fields(state.entities[entity_name], scenario.expected_fields);
      assert_materialized_form_fields(state.views[`create-${entity_name}`], `create-${entity_name}`, scenario.expected_fields);
      assert_materialized_table_fields(state.views[`${entity_name}-list`], `${entity_name}-list`, scenario.expected_fields);
      assert.equal(
        state.patches.some((patch) =>
          patch?._materialized_confirmed_plan?._stages?.some((stage: any) =>
            stage?._id === "ensure-entities" && stage?._status === "completed"
          )
        ),
        true,
        `${scenario.app_id} should persist an ensure-entities stage`,
      );
      if (scenario.starter_id === "empty") {
        assert.equal(state.pushed_views.length > 0, true);
        assert.equal(state.views.main._id, "main");
      }
    }

    const v2_protein =
      await confirmed_v2_tracker_memory_for_test({
        _message:
          "I want to track how many grams of protein I eat each day. For each entry, I want to record what I ate, how many grams of protein it had, and when I ate it.",
      });
    const v2_memory_without_handoff =
      JSON.parse(JSON.stringify(v2_protein._memory));
    delete v2_memory_without_handoff._planner_v2_generation_handoff;
    delete v2_memory_without_handoff._semantic_generation_plan;
    add_state({
      app_id: "materialize-v2-protein-no-handoff",
      env: "test",
      starter_id: "list",
      memory: v2_memory_without_handoff,
      view: starter_list_view(),
    });
    (module as any).planner.plan_app = () => {
      throw new Error("V1 planner must not run for confirmed V2 materialization.");
    };
    const v2_materialized = await (module as any)._materialize_confirmed_plan({
      _params: {
        _app_id: "materialize-v2-protein-no-handoff",
        _env: "test",
      },
    });
    const v2_state =
      states.get(state_key("materialize-v2-protein-no-handoff", "test"))!;
    const v2_entity_id =
      v2_protein._confirmed_plan._compiled_application._entities[0]._id;
    assert.equal(
      v2_materialized._ok,
      true,
      `confirmed Planner V2 materialization should complete: ${JSON.stringify(v2_materialized._next_action ?? v2_materialized._stages)}`,
    );
    assert.equal(v2_materialized._status, "completed");
    assert.equal(v2_materialized._primary_view_id, "tracker_main");
    assert.equal(v2_materialized._default_view_id, "tracker_main");
    assert.equal(v2_materialized._verified._bindings, true);
    assert.equal(v2_materialized._verified._operational, true);
    assert.equal(v2_state.initial_memory._stage, "building");
    assert.equal(v2_state.memory._stage, "completed");
    assert.equal(v2_state.memory._confirmed_planner_version, "v2");
    assert.equal(v2_state.memory._confirmed_application_plan_v2?._planner_version, "v2");
    assert.equal(v2_state.set_entities.includes(v2_entity_id), true);
    assert.equal(v2_entity_id, "food");
    assert.ok(v2_state.entities[v2_entity_id]);
    assert.ok(v2_state.entities[v2_entity_id]._schema.protein_grams);
    assert.equal(v2_state.entities[v2_entity_id]._schema.total_daily_protein_grams, undefined);
    assert.ok(v2_state.set_flows.includes(`add_${v2_entity_id}`));
    assert.ok(v2_state.set_flows.includes(`edit_${v2_entity_id}`));
    assert.ok(v2_state.set_flows.includes(`delete_${v2_entity_id}`));
    assert.equal(v2_state.pushed_views.includes("tracker_main"), true);
    assert.equal(v2_state.pushed_views.includes("tracker_history"), true);
    assert.equal(v2_state.generated_view_operations.length, 2);
    assert.equal(v2_state.entry_view_id, "tracker_main");
    assert.equal(v2_state.views.tracker_main._title, "Protein Tracker");
    assert.equal(
      find_json_object_by_id(v2_state.views.tracker_main, "tracker_main-header")?._subtitle,
      "Today",
    );
    const current_total =
      find_json_object_by_id(v2_state.views.tracker_main, "tracker_main-current-total");
    assert.equal(current_total?._type, "xstats");
    assert.equal(current_total?._data_source, `${v2_entity_id}:records`);
    assert.equal(current_total?._items?.[0]?._aggregate, "sum");
    assert.equal(current_total?._items?.[0]?._field, "protein_grams");
    assert.equal(current_total?._items?.[0]?._title, "Protein today");
    assert.equal(current_total?._items?.[0]?._value_suffix, "g");
    assert.equal(current_total?._items?.[0]?._filter?._field, "occurred_at");
    assert.equal(current_total?._items?.[0]?._filter?._operator, "current_day");
    assert.equal(
      JSON.stringify(v2_state.views.tracker_main).includes("{sum_"),
      false,
      "Planner V2 tracker view should not emit fake aggregate template labels",
    );
    assert_tracker_view_runtime_type_contract(v2_state.views.tracker_main);
    assert_tracker_view_runtime_type_contract(v2_state.views.tracker_history);
    assert_unique_xui_object_ids(v2_state.views.tracker_main);
    assert_unique_xui_object_ids(v2_state.views.tracker_history);
    assert.equal(
      find_json_object_by_id(v2_state.views.tracker_main, `tracker-field-${v2_entity_id}-protein_grams`)?._control?._type,
      "input",
    );
    assert.equal(
      find_json_object_by_id(v2_state.views.tracker_main, `tracker-field-${v2_entity_id}-total_daily_protein_grams`),
      null,
    );
    assert.equal(
      find_json_object_by_id(v2_state.views.tracker_main, `tracker-field-${v2_entity_id}-protein_grams`)?._control?._input_type,
      "number",
    );
    assert.equal(
      find_json_object_by_id(v2_state.views.tracker_main, `tracker-field-${v2_entity_id}-occurred_at`)?._control?._type,
      "input",
    );
    assert.equal(
      find_json_object_by_id(v2_state.views.tracker_main, `tracker-field-${v2_entity_id}-occurred_at`)?._control?._input_type,
      "datetime-local",
    );
    assert.equal(
      find_json_object_by_id(v2_state.views.tracker_main, "tracker_main-recent-list")?._data_source,
      `${v2_entity_id}:records`,
    );
    assert.equal(
      find_json_object_by_id(v2_state.views.tracker_history, "tracker_history-table")?._data_source,
      `${v2_entity_id}:records`,
    );
    const history_table =
      find_json_object_by_id(v2_state.views.tracker_history, "tracker_history-table");
    const history_action_column = xui_table_action_column(history_table);
    assert.equal(history_table?._rows, `${v2_entity_id}:records`);
    assert.equal(history_table?._row_actions, undefined);
    assert.equal(history_action_column?._key, "actions");
    const history_edit_action = history_action_column?._actions?.find((action: any) =>
      action?._on?.click?._params?._flow_id === `edit_${v2_entity_id}`
    );
    const history_delete_action = history_action_column?._actions?.find((action: any) =>
      action?._on?.click?._params?._flow_id === `delete_${v2_entity_id}`
    );
    assert.equal(history_edit_action?._id, undefined);
    assert.equal(history_delete_action?._id, undefined);
    assert.equal(
      find_json_object(v2_state.views.tracker_main, (item: any) => item?._key === "_actions"),
      null,
    );
    const recent_list =
      find_json_object_by_id(v2_state.views.tracker_main, "tracker_main-recent-list");
    assert.equal(recent_list?._type, "xlist");
    assert.equal(recent_list?._item?._title?._field, "description");
    assert.equal(recent_list?._item?._trailing?._suffix, " g");
    const delete_action =
      recent_list?._item?._actions?.find((action: any) =>
        action?._on?.click?._params?._flow_id === `delete_${v2_entity_id}`
      );
    assert.equal(delete_action?._id, undefined);
    assert.equal(delete_action?._on?.click?._module, "flow-client");
    assert.equal(delete_action?._on?.click?._op, "trigger");
    assert.equal(delete_action?._on?.click?._params?._event_payload?._id, "$row._id");
    assert.equal(delete_action?._on?.click?._params?._object_id, "$event.currentTarget.id");
    assert.equal(delete_action?._flow, undefined);
    const edit_action =
      recent_list?._item?._actions?.find((action: any) =>
        action?._on?.click?._params?._flow_id === `edit_${v2_entity_id}`
      );
    assert.equal(edit_action?._id, undefined);
    assert.equal(edit_action?._on?.click?._params?._event_payload?._patch, "$row");
    const add_flow = v2_state.flows[`add_${v2_entity_id}`];
    const edit_flow = v2_state.flows[`edit_${v2_entity_id}`];
    const delete_flow = v2_state.flows[`delete_${v2_entity_id}`];
    for (const flow of [add_flow, edit_flow, delete_flow]) {
      const refresh_step = flow?._steps?.find((step: any) =>
        step?._id === `refresh-${v2_entity_id}-records`
      );
      assert.equal(refresh_step?._command?._module, "entity-manager");
      assert.equal(refresh_step?._command?._op, "find");
      assert.equal(refresh_step?._output?._to?._type, "xdata");
      assert.equal(refresh_step?._output?._to?._key, `${v2_entity_id}:records`);
      assert.equal(refresh_step?._output?._value, `$step.refresh-${v2_entity_id}-records._result._records`);
    }
    assert.equal(
      JSON.stringify({
        _entities: v2_state.entities,
        _views: v2_state.views,
        _flows: v2_state.flows,
      }).toLocaleLowerCase().includes("calorie"),
      false,
    );
    (module as any).planner.plan_app = original_planner_plan_app;

    const v2_retry_memory =
      JSON.parse(JSON.stringify(v2_memory_without_handoff));
    add_state({
      app_id: "materialize-v2-protein-retry-after-tracker-main",
      env: "test",
      starter_id: "list",
      memory: v2_retry_memory,
      view: starter_list_view(),
      fail_generated_view_once: "tracker_history",
    });
    (module as any).planner.plan_app = () => {
      throw new Error("V1 planner must not run for confirmed V2 materialization retry.");
    };
    const first_retry_attempt = await (module as any)._materialize_confirmed_plan({
      _params: {
        _app_id: "materialize-v2-protein-retry-after-tracker-main",
        _env: "test",
      },
    });
    const retry_state =
      states.get(state_key("materialize-v2-protein-retry-after-tracker-main", "test"))!;
    assert.equal(first_retry_attempt._ok, false);
    assert.equal(first_retry_attempt._status, "partial_failed");
    assert.equal(
      first_retry_attempt._next_action?._stage_id,
      "ensure-views",
      JSON.stringify(first_retry_attempt._next_action),
    );
    assert.equal(first_retry_attempt._next_action?._recoverable, true);
    assert.equal(retry_state.pushed_views.includes("tracker_main"), true);
    assert.ok(retry_state.entities[v2_entity_id]._schema.protein_grams);
    assert.equal(retry_state.entities[v2_entity_id]._schema.total_daily_protein_grams, undefined);
    assert.equal(
      find_json_object_by_id(retry_state.views.tracker_main, `tracker-field-${v2_entity_id}-total_daily_protein_grams`),
      null,
    );
    assert.equal(
      find_json_object_by_id(retry_state.views.tracker_main, "tracker_main-current-total")?._items?.[0]?._field,
      "protein_grams",
    );
    assert.equal(retry_state.views.tracker_history, undefined);
    assert.equal(retry_state.generated_view_operations.length, 1);
    const retry_entities_after_failure = retry_state.set_entities.length;
    const retry_flows_after_failure = retry_state.set_flows.length;

    const second_retry_attempt = await (module as any)._materialize_confirmed_plan({
      _params: {
        _app_id: "materialize-v2-protein-retry-after-tracker-main",
        _env: "test",
      },
    });
    assert.equal(second_retry_attempt._ok, true, JSON.stringify(second_retry_attempt._next_action ?? second_retry_attempt._stages));
    assert.equal(second_retry_attempt._status, "completed");
    assert.equal(retry_state.set_entities.length, retry_entities_after_failure);
    assert.equal(retry_state.set_flows.length, retry_flows_after_failure);
    assert.equal(retry_state.pushed_views.filter((view_id: string) => view_id === "tracker_main").length, 2);
    assert.equal(retry_state.pushed_views.includes("tracker_history"), true);
    assert_unique_xui_object_ids(retry_state.views.tracker_main);
    assert_unique_xui_object_ids(retry_state.views.tracker_history);
    assert.equal(retry_state.entry_view_id, "tracker_main");
    (module as any).planner.plan_app = original_planner_plan_app;

    add_state({
      app_id: "materialize-stale-runtime-entity-not-found",
      env: "test",
      starter_id: "list",
      memory: materialize_memory({
        app_label: "to-do list",
        entity_id: "task",
        entity_title: "Task",
        fields: ["title", "status"],
        view_id: "task-list",
        view_title: "To-do List",
        flows: [
          { _id: "create-task", _title: "Create Task" },
          { _id: "complete_task", _title: "Complete Task" },
        ],
      }),
      view: starter_list_view(),
      extra_runtime_entity_ids: ["task"],
      get_entity_failures: {
        task: {
          _code: "E_XVM_ENTITY_NOT_FOUND",
          message: "Entity not found: task",
        },
      },
    });
    const stale_not_found = await (module as any)._materialize_confirmed_plan({
      _params: {
        _app_id: "materialize-stale-runtime-entity-not-found",
        _env: "test",
      },
    });
    const stale_not_found_state =
      states.get(state_key("materialize-stale-runtime-entity-not-found", "test"))!;
    assert.equal(stale_not_found._status, "completed", JSON.stringify(stale_not_found));
    assert.equal(stale_not_found_state.get_entity_calls.includes("task"), true);
    assert.equal(stale_not_found_state.set_entities.includes("task"), true);
    assert_materialized_schema_fields(stale_not_found_state.entities.task, ["title", "status"]);

    add_state({
      app_id: "materialize-get-entity-failure",
      env: "test",
      starter_id: "list",
      memory: materialize_memory({
        app_label: "to-do list",
        entity_id: "task",
        entity_title: "Task",
        fields: ["title", "status"],
        view_id: "task-list",
        view_title: "To-do List",
        flows: [{ _id: "create-task", _title: "Create Task" }],
      }),
      view: starter_list_view(),
      extra_runtime_entity_ids: ["task"],
      get_entity_failures: {
        task: {
          _code: "E_TEST_ENTITY_READ_FAILED",
          message: "Injected entity read failure.",
        },
      },
    });
    let precise_failure: any;
    try {
      await (module as any)._materialize_confirmed_plan({
        _params: {
          _app_id: "materialize-get-entity-failure",
          _env: "test",
        },
      });
    } catch (error) {
      precise_failure = error;
    }
    assert.equal(
      precise_failure?._payload?._error?._code,
      "E_TEST_ENTITY_READ_FAILED",
      JSON.stringify(precise_failure?._payload ?? precise_failure),
    );
    assert.equal(
      precise_failure?._payload?._error?._message,
      "Injected entity read failure.",
    );

    const standalone_artifact_updates_before = materialize_artifact_updates;
    const standalone_plan_result = await (module as any)._apply_mutation_plan({
      _params: {
        _app_id: "standalone-mutation-persistence",
        _env: "test",
        _conversation_id: "conv-standalone",
        _message_id: "msg-standalone",
        _plan: {
          _type: "mutation-plan",
          _can_apply: true,
          _unsupported_steps: 1,
          _steps: [
            {
              _id: "unsupported-step",
              _status: "unsupported",
            },
          ],
        },
      },
    });
    assert.equal(standalone_plan_result._ok, false);
    assert.equal(materialize_artifact_updates, standalone_artifact_updates_before + 1);

    add_state({
      app_id: "materialize-conversation-persistence",
      env: "test",
      starter_id: "list",
      memory: materialize_memory({
        app_label: "shopping list",
        entity_id: "shopping_item",
        entity_title: "Shopping Item",
        fields: ["name", "quantity", "status", "priority"],
        view_id: "shopping_item-list",
        view_title: "Shopping List",
        flows: [
          { _id: "add_shopping_item", _title: "Add Shopping Item" },
          { _id: "edit_shopping_item", _title: "Edit Shopping Item" },
          { _id: "delete_shopping_item", _title: "Delete Shopping Item" },
          { _id: "mark_purchased", _title: "Mark Purchased" },
        ],
        lifecycle_states: ["needed", "purchased"],
      }),
      view: starter_list_view(),
    });
    const action_updates_before_materializer = materialize_action_updates;
    const artifact_updates_before_materializer = materialize_artifact_updates;
    const conversation_materialize_result = await (module as any)._materialize_confirmed_plan({
      _params: {
        _app_id: "materialize-conversation-persistence",
        _env: "test",
        _conversation_id: "conv-materialize",
        _message_id: "msg-materialize",
        _action_id: "compose-and-verify-primary-experience",
      },
    });
    assert.equal(
      conversation_materialize_result._status,
      "completed",
      JSON.stringify(conversation_materialize_result),
    );
    assert.equal(materialize_action_updates, action_updates_before_materializer + 1);
    assert.equal(materialize_artifact_updates, artifact_updates_before_materializer);
    assert.equal(
      find_json_objects_by_id(
        states.get(state_key("materialize-conversation-persistence", "test"))!.views.main,
        "starter-adaptation-primary-experience",
      ).length,
      1,
    );

    const repeated = states.get(state_key("materialize-shopping-list", "test"))!;
    const set_entity_count = repeated.set_entities.length;
    const set_flow_count = repeated.set_flows.length;
    const push_count = repeated.pushed_views.length;
    const attempts_before = repeated.memory._materialized_confirmed_plan._stages.map((stage: any) => [
      stage._id,
      stage._attempts,
    ]);
    const retry_result = await (module as any)._materialize_confirmed_plan({
      _params: {
        _app_id: "materialize-shopping-list",
        _env: "test",
        _resume_token: repeated.memory._materialized_confirmed_plan._resume_token,
      },
    });
    assert.equal(retry_result._status, "completed");
    assert.equal(repeated.set_entities.length, set_entity_count);
    assert.equal(repeated.set_flows.length, set_flow_count);
    assert.equal(repeated.pushed_views.length, push_count);
    assert.deepEqual(
      repeated.memory._materialized_confirmed_plan._stages.map((stage: any) => [
        stage._id,
        stage._attempts,
      ]),
      attempts_before,
    );
    assert.equal(find_json_objects_by_id(repeated.views.main, "starter-adaptation-primary-experience").length, 1);

    const alternative_memory = materialize_memory({
      app_label: "field representation tracker",
      entity_id: "tracked_record",
      entity_title: "Tracked Record",
      fields: [],
      entity_extra: {
        fields: {
          title: { _type: "string", _required: true },
          due_date: { type: "date", _default: "2026-01-01" },
          completed: { _field_type: "boolean" },
        },
      },
      view_id: "tracked_record-list",
      view_title: "Tracked Records",
      flows: [{ _id: "create-tracked_record", _title: "Create Tracked Record" }],
    });
    add_state({
      app_id: "materialize-alt-fields",
      env: "test",
      starter_id: "list",
      memory: alternative_memory,
      view: starter_list_view(),
    });
    const alternative_result = await (module as any)._materialize_confirmed_plan({
      _params: { _app_id: "materialize-alt-fields", _env: "test" },
    });
    const alternative_state = states.get(state_key("materialize-alt-fields", "test"))!;
    assert.equal(alternative_result._status, "completed");
    assert_materialized_schema_fields(
      alternative_state.entities.tracked_record,
      ["title", "due-date", "completed", "status"],
    );
    assert.equal(alternative_state.entities.tracked_record._schema.title._required, true);
    assert.equal(alternative_state.entities.tracked_record._schema["due-date"]._type, "Date");
    assert.equal(alternative_state.entities.tracked_record._schema["due-date"]._default, "2026-01-01");
    assert.equal(alternative_state.entities.tracked_record._schema.completed._type, "Boolean");

    add_state({
      app_id: "materialize-empty-entity",
      env: "test",
      starter_id: "list",
      memory: materialize_memory({
        app_label: "empty record app",
        entity_id: "empty_record",
        entity_title: "Empty Record",
        fields: [],
        view_id: "empty_record-list",
        view_title: "Empty Records",
        flows: [{ _id: "create-empty_record", _title: "Create Empty Record" }],
      }),
      view: starter_list_view(),
    });
    const empty_entity_result = await (module as any)._materialize_confirmed_plan({
      _params: { _app_id: "materialize-empty-entity", _env: "test" },
    });
    const empty_entity_state = states.get(state_key("materialize-empty-entity", "test"))!;
    assert.equal(empty_entity_result._status, "partial_failed");
    assert.equal(empty_entity_result._next_action._stage_id, "normalize-plan");
    assert.equal(
      empty_entity_result._stages.find((stage: any) => stage._id === "normalize-plan")._error._code,
      "E_XVIBE_MATERIALIZE_CONFIRMED_ENTITY_FIELDS_MISSING",
    );
    assert.equal(Object.keys(empty_entity_state.entities).length, 0);
    assert.equal(empty_entity_state.set_entities.length, 0);
    assert.equal(empty_entity_state.pushed_views.includes("empty_record-list"), false);

    const repair_memory = materialize_memory({
      app_label: "shopping list",
      entity_id: "shopping_item",
      entity_title: "Shopping Item",
      fields: ["name", "quantity", "status", "priority"],
      view_id: "shopping_item-list",
      view_title: "Shopping List",
      flows: [
        { _id: "add_shopping_item", _title: "Add Shopping Item" },
        { _id: "edit_shopping_item", _title: "Edit Shopping Item" },
        { _id: "delete_shopping_item", _title: "Delete Shopping Item" },
        { _id: "mark_purchased", _title: "Mark Purchased" },
      ],
      lifecycle_states: ["needed", "purchased"],
    });
    repair_memory._materialized_confirmed_plan = materialize_empty_ledger("repair-token");
    add_state({
      app_id: "materialize-repair-system-only",
      env: "test",
      starter_id: "list",
      memory: repair_memory,
      view: starter_list_view(),
      existing: {
        entities: {
          shopping_item: {
            _id: "shopping_item",
            _title: "Shopping Item",
            _schema: {
              _id: { _type: "String" },
              _created_at: { _type: "Date" },
              _updated_at: { _type: "Date" },
            },
            _records: [{ _id: "existing-record", name: "Milk" }],
          },
        },
        views: {
          "create-shopping_item": {
            _id: "create-shopping_item",
            _type: "view",
            _children: [
              {
                _id: "create-shopping_item-form",
                _type: "form",
                _children: [],
              },
            ],
          },
          "shopping_item-list": {
            _id: "shopping_item-list",
            _type: "view",
            _children: [
              {
                _id: "shopping_item-list-table",
                _type: "table",
                _columns: [],
              },
            ],
          },
        },
      },
    });
    const repair_result = await (module as any)._materialize_confirmed_plan({
      _params: {
        _app_id: "materialize-repair-system-only",
        _env: "test",
        _resume_token: "repair-token",
      },
    });
    const repair_state = states.get(state_key("materialize-repair-system-only", "test"))!;
    assert.equal(repair_result._status, "completed", JSON.stringify(repair_result));
    assert.deepEqual(repair_state.set_entities.filter((id) => id === "shopping_item"), ["shopping_item"]);
    assert_materialized_schema_fields(
      repair_state.entities.shopping_item,
      ["name", "quantity", "status", "priority"],
    );
    assert.deepEqual(repair_state.entities.shopping_item._records, [{ _id: "existing-record", name: "Milk" }]);
    assert_materialized_form_fields(
      repair_state.views["create-shopping_item"],
      "create-shopping_item",
      ["name", "quantity", "status", "priority"],
    );
    assert_materialized_table_fields(
      repair_state.views["shopping_item-list"],
      "shopping_item-list",
      ["name", "quantity", "status", "priority"],
    );
    const repair_primary = find_json_object_by_id(
      repair_state.views.main,
      "starter-adaptation-primary-experience",
    );
    assert.ok(repair_primary);
    assert.ok(collect_flow_refs(repair_primary).includes("create-shopping_item"));
    assert.equal(collect_flow_refs(repair_primary).includes("add_shopping_item"), false);
    assert.equal(new Set(Object.keys(repair_state.entities)).size, Object.keys(repair_state.entities).length);

    add_state({
      app_id: "materialize-existing",
      env: "test",
      starter_id: "list",
      memory: materialize_memory({
        app_label: "shopping list",
        entity_id: "shopping_item",
        entity_title: "Shopping Item",
        view_id: "shopping_item-list",
        view_title: "Shopping List",
        flows: [{ _id: "create-shopping_item", _title: "Create Shopping Item" }],
      }),
      view: starter_list_view(),
      existing: {
        entities: {
          shopping_item: {
            _id: "shopping_item",
            _title: "Shopping Item",
            _schema: { name: { _type: "String" }, status: { _type: "String" } },
          },
        },
      },
    });
    const existing_result = await (module as any)._materialize_confirmed_plan({
      _params: { _app_id: "materialize-existing", _env: "test" },
    });
    assert.equal(existing_result._status, "completed");
    assert.equal(
      states.get(state_key("materialize-existing", "test"))!.set_entities.filter((id) => id === "shopping_item").length,
      0,
    );

    add_state({
      app_id: "materialize-resume",
      env: "test",
      starter_id: "list",
      memory: materialize_memory({
        app_label: "shopping list",
        entity_id: "shopping_item",
        entity_title: "Shopping Item",
        view_id: "shopping_item-list",
        view_title: "Shopping List",
        flows: [{ _id: "create-shopping_item", _title: "Create Shopping Item" }],
      }),
      view: starter_list_view(),
      fail_compose_once: true,
    });
    const failed = await (module as any)._materialize_confirmed_plan({
      _params: { _app_id: "materialize-resume", _env: "test" },
    });
    assert.equal(failed._status, "partial_failed");
    assert.equal(failed._next_action._stage_id, "compose-primary-experience");
    const resumed = await (module as any)._materialize_confirmed_plan({
      _params: {
        _app_id: "materialize-resume",
        _env: "test",
        _resume_token: failed._resume_token,
      },
    });
    assert.equal(resumed._status, "completed");
    assert.equal(
      find_json_objects_by_id(states.get(state_key("materialize-resume", "test"))!.views.main, "starter-adaptation-primary-experience").length,
      1,
    );

    add_state({
      app_id: "materialize-isolated",
      env: "one",
      starter_id: "empty",
      memory: materialize_memory({
        app_label: "shopping list",
        entity_id: "one_item",
        entity_title: "One Item",
        view_id: "one_item-list",
        view_title: "One Items",
        flows: [{ _id: "create-one_item", _title: "Create One Item" }],
      }),
      view: starter_empty_view(),
    });
    add_state({
      app_id: "materialize-isolated",
      env: "two",
      starter_id: "empty",
      memory: materialize_memory({
        app_label: "shopping list",
        entity_id: "two_item",
        entity_title: "Two Item",
        view_id: "two_item-list",
        view_title: "Two Items",
        flows: [{ _id: "create-two_item", _title: "Create Two Item" }],
      }),
      view: starter_empty_view(),
    });
    await (module as any)._materialize_confirmed_plan({
      _params: { _app_id: "materialize-isolated", _env: "one" },
    });
    await (module as any)._materialize_confirmed_plan({
      _params: { _app_id: "materialize-isolated", _env: "two" },
    });
    assert.ok(states.get(state_key("materialize-isolated", "one"))!.entities.one_item);
    assert.ok(states.get(state_key("materialize-isolated", "two"))!.entities.two_item);
    assert.equal(states.get(state_key("materialize-isolated", "one"))!.entities.two_item, undefined);
    assert.equal(states.get(state_key("materialize-isolated", "two"))!.entities.one_item, undefined);
  } finally {
    (_x as any).execute = original_execute;
    (_x as any).getModule = original_get_module;
    (ConversationManager as any).updateConversationAction = original_update_conversation_action;
    (ConversationManager as any).updateConversationArtifact = original_update_conversation_artifact;
    await rm(work_folder, { recursive: true, force: true });
  }
}

async function assert_starter_aware_guide_recommendation_matrix(): Promise<void> {
  const shopping_memory = starter_adaptation_memory({
    app_label: "personal shopping list",
    entities: [{ _id: "shopping_item", _title: "Shopping Item", _fields: ["name", "quantity", "notes"] }],
    views: [{ _id: "shopping_list", _title: "Shopping List" }],
    flows: [
      { _id: "add_shopping_item", _title: "Add Shopping Item" },
      { _id: "edit_shopping_item", _title: "Edit Shopping Item" },
      { _id: "delete_shopping_item", _title: "Delete Shopping Item" },
      { _id: "mark_purchased", _title: "Mark Purchased" },
    ],
    patterns: ["list_or_tracker"],
    lifecycle_states: ["needed", "purchased"],
  });
  const dashboard_assets = starter_runtime_assets("dashboard");
  const shopping = new GuideRecommendationEngine().recommend({
    _app_id: "starter-guide-test",
    _env: "test",
    _project_memory: shopping_memory,
    _runtime_assets: dashboard_assets,
  });
  assert.equal(shopping?._type, "starter-adaptation");
  assert.equal(shopping?._title, "Adapt the dashboard for your shopping list");
  assert.match(shopping?._action._prompt ?? "", /Update the existing main dashboard starter shell/iu);
  assert.match(shopping?._action._prompt ?? "", /Preserve the reusable shell, theme selector, navigation, and responsive layout/iu);
  assert.match(shopping?._action._prompt ?? "", /Remove generic dashboard metrics, records, activity, and settings content/iu);
  assert.equal(shopping?._action._starter_adaptation?._starter_id, "dashboard");
  assert.equal(shopping?._action._starter_adaptation?._target_view_id, "main");
  assert.ok(shopping?._action._starter_adaptation?._preserve_object_ids.includes("dashboard-shell"));
  assert.ok(shopping?._action._starter_adaptation?._replaceable_object_ids.includes("dashboard-records-section"));
  assert.equal(shopping?._action._artifact_request, undefined);
  assert.equal(shopping?._action._execution_payload, undefined);

  const crm = new GuideRecommendationEngine().recommend({
    _app_id: "starter-guide-test",
    _env: "test",
    _project_memory: starter_adaptation_memory({
      app_label: "CRM",
      entities: [{ _id: "customer", _title: "Customer" }],
      views: [{ _id: "customers", _title: "Customers" }],
    }),
    _runtime_assets: dashboard_assets,
  });
  assert.equal(crm?._type, "starter-adaptation");
  assert.equal(crm?._title, "Adapt the dashboard for your CRM");

  const scheduler = new GuideRecommendationEngine().recommend({
    _app_id: "starter-guide-test",
    _env: "test",
    _project_memory: starter_adaptation_memory({
      app_label: "appointment scheduler",
      entities: [{ _id: "appointment", _title: "Appointment" }],
      views: [{ _id: "appointments", _title: "Appointments" }],
    }),
    _runtime_assets: dashboard_assets,
  });
  assert.equal(scheduler?._type, "starter-adaptation");
  assert.equal(scheduler?._title, "Adapt the dashboard for your appointment scheduler");

  const empty = new GuideRecommendationEngine().recommend({
    _app_id: "starter-guide-test",
    _env: "test",
    _project_memory: shopping_memory,
    _runtime_assets: starter_runtime_assets("empty"),
  });
  assert.notEqual(empty?._type, "starter-adaptation");
  assert.match(empty?._title ?? "", /shopping item|model/iu);

  const delta = evaluate_starter_to_plan_delta({
    _project_memory: shopping_memory,
    _runtime_assets: dashboard_assets,
  });
  assert.ok(delta);
  assert.ok(delta?._reusable_object_ids.includes("dashboard-theme-select"));
  assert.ok(delta?._mismatched_generic_object_ids.includes("dashboard-create-record-modal"));
  assert.ok(delta?._missing_artifacts._entities.includes("shopping-item"));
  assert.equal(delta?._target_view_id, "main");
}

async function assert_starter_adaptation_completion_matrix(): Promise<void> {
  const memory = starter_adaptation_memory({
    app_label: "personal shopping list",
    entities: [{ _id: "shopping_item", _title: "Shopping Item" }],
    views: [{ _id: "shopping_list", _title: "Shopping List" }],
    flows: [{ _id: "mark_purchased", _title: "Mark Purchased" }],
  });
  const assets = starter_runtime_assets("dashboard");

  const generic = verify_starter_adaptation_completion({
    _project_memory: memory,
    _runtime_assets: assets,
    _current_view: starter_dashboard_view(),
  });
  assert.equal(generic._complete, false);
  assert.equal(generic._reason, "generic_content_still_present");

  const missing_preserved = verify_starter_adaptation_completion({
    _project_memory: memory,
    _runtime_assets: assets,
    _current_view: starter_dashboard_view({ adapted: true, missing_preserved: ["dashboard-shell"] }),
  });
  assert.equal(missing_preserved._complete, false);
  assert.equal(missing_preserved._reason, "preserved_object_missing");

  const adapted = verify_starter_adaptation_completion({
    _project_memory: memory,
    _runtime_assets: assets,
    _current_view: starter_dashboard_view({ adapted: true }),
  });
  assert.equal(adapted._complete, true);
  if (!adapted._complete) throw new Error("expected adapted starter completion");
  assert.equal(adapted._target_view_id, "main");
  assert.ok(adapted._preserved_object_ids.includes("dashboard-shell"));
  assert.ok(adapted._repurposed_or_removed_object_ids.includes("dashboard-create-record-modal"));
}

async function assert_starter_adaptation_guide_runtime_verification(): Promise<void> {
  const app_id = "starter-adaptation-runtime";
  const env = "test";
  const module = new XVibeModule();
  const original_execute = (_x as any).execute;
  const original_get_module = (_x as any).getModule;
  const work_folder = await mkdtemp(path.join(tmpdir(), "xvibe-starter-guide-"));
  const memory = starter_adaptation_memory({
    app_label: "personal shopping list",
    entities: [{ _id: "shopping_item", _title: "Shopping Item" }],
    views: [{ _id: "shopping_list", _title: "Shopping List" }],
    flows: [{ _id: "mark_purchased", _title: "Mark Purchased" }],
  });
  let current_view = starter_dashboard_view();
  let patch_count = 0;

  try {
    (_x as any).getModule = (name: string) => {
      if (name === "server-xvm") return { _work_folder: work_folder };
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };
    (_x as any).execute = async (cmd: any) => {
      if (cmd?._module !== "server-xvm") {
        throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
      }
      if (cmd._op === "get-project-memory") {
        return { _ok: true, _result: { _memory: memory } };
      }
      if (cmd._op === "get_app") {
        return {
          _ok: true,
          _result: {
            _id: app_id,
            _view_ids: ["main"],
            _flow_ids: [],
            _entity_ids: [],
            _meta: {
              _entry_view_id: "main",
              _starter_id: "dashboard",
              _starter: starter_metadata_for_id("dashboard"),
            },
          },
        };
      }
      if (cmd._op === "get_view") {
        assert.equal(cmd._params._view_id, "main");
        return { _ok: true, _result: { _view: clone_test_json(current_view) } };
      }
      if (cmd._op === "patch-project-memory") {
        patch_count += 1;
        Object.assign(memory, cmd._params._patch);
        return { _ok: true, _result: { _memory: memory } };
      }
      throw new Error(`Unexpected server-xvm op ${cmd._op}`);
    };

    const first = await (module as any)._get_guide_recommendation({
      _params: {
        _app_id: app_id,
        _env: env,
      },
    });
    assert.equal(first._recommendation?._type, "starter-adaptation");
    assert.ok(patch_count >= 1);
    assert.equal(
      memory._achievements?.some((item: any) => item._id === "first-guide-recommendation"),
      true,
    );
    assert.equal(
      memory._completed?.some((item: any) => item._id === "starter-adaptation"),
      false,
    );

    const failed_retry = await (module as any)._get_guide_recommendation({
      _params: {
        _app_id: app_id,
        _env: env,
      },
    });
    assert.equal(failed_retry._recommendation?._type, "starter-adaptation");

    current_view = starter_dashboard_view({ adapted: true });
    const after_adapt = await (module as any)._get_guide_recommendation({
      _params: {
        _app_id: app_id,
        _env: env,
      },
    });
    assert.equal(
      memory._completed?.some((item: any) => item._id === "starter-adaptation"),
      true,
    );
    assert.notEqual(after_adapt._recommendation?._type, "starter-adaptation");
    assert.equal(after_adapt._recommendation?._type, "entity");
    assert.match(after_adapt._recommendation?._title ?? "", /shopping item|model/iu);
    assert.equal(
      after_adapt._recommendation?._action?._starter_adaptation,
      undefined,
    );

    const patch_count_after_completion = patch_count;
    const idempotent = await (module as any)._get_guide_recommendation({
      _params: {
        _app_id: app_id,
        _env: env,
      },
    });
    assert.equal(idempotent._recommendation?._type, "entity");
    assert.equal(patch_count, patch_count_after_completion);
  } finally {
    (_x as any).execute = original_execute;
    (_x as any).getModule = original_get_module;
    await rm(work_folder, { recursive: true, force: true });
  }
}

async function assert_starter_runtime_metadata_nested_get_app(): Promise<void> {
  const original_execute = (_x as any).execute;
  try {
    (_x as any).execute = async (cmd: any) => {
      if (cmd?._module === "server-xvm" && cmd?._op === "get_app") {
        return {
          _ok: true,
          _result: {
            _app: {
              _id: "nested-starter-app",
              _view_ids: ["main"],
              _flow_ids: [],
              _entity_ids: [],
              _meta: {
                _entry_view_id: "main",
                _starter_id: "dashboard",
              },
            },
          },
        };
      }
      throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
    };

    const assets = await RuntimeContextManager.collectRuntimeAssets({
      _app_id: "nested-starter-app",
      _env: "test",
    });
    assert.equal(assets._app?._id, "nested-starter-app");
    assert.equal(assets._starter?._starter_id, "dashboard");
    assert.equal(assets._starter?._adaptation_strategy, "adapt-entry-dashboard");
    assert.equal(assets._starter?._entry_view_id, "main");
    assert.ok(assets._starter?._preserve_object_ids.includes("dashboard-shell"));
    assert.ok(assets._starter?._replaceable_object_ids.includes("dashboard-records-section"));
    assert.deepEqual(assets._views, [{ _id: "main" }]);
  } finally {
    (_x as any).execute = original_execute;
  }
}

async function assert_runtime_assets_on_disk_discovered_after_refresh(): Promise<void> {
  const original_execute = (_x as any).execute;
  const original_get_module = (_x as any).getModule;
  const work_folder = await mkdtemp(path.join(tmpdir(), "xvibe-runtime-discovery-"));
  const app_id = "runtime-discovery-app";
  const env = "test";
  const app_dir = path.join(work_folder, "xvm", "apps", env, app_id);
  const other_app_dir = path.join(work_folder, "xvm", "apps", env, "other-app");
  try {
    await mkdir(path.join(app_dir, "entities"), { recursive: true });
    await mkdir(path.join(app_dir, "views"), { recursive: true });
    await mkdir(path.join(app_dir, "flows"), { recursive: true });
    await mkdir(path.join(other_app_dir, "entities"), { recursive: true });
    await writeFile(path.join(app_dir, "entities", "shopping_item.json"), "{}");
    await writeFile(path.join(app_dir, "views", "shopping_item-list.json"), "{}");
    await writeFile(path.join(app_dir, "views", "create-shopping_item.json"), "{}");
    await writeFile(path.join(app_dir, "flows", "create-shopping_item.json"), "{}");
    await writeFile(path.join(other_app_dir, "entities", "customer.json"), "{}");

    (_x as any).getModule = (name: string) => {
      if (name === "server-xvm") {
        return {
          _work_folder: work_folder,
          _apps_root: path.join(work_folder, "xvm", "apps"),
        };
      }
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };
    (_x as any).execute = async (cmd: any) => {
      if (cmd?._module === "server-xvm" && cmd?._op === "get_app") {
        return {
          _ok: true,
          _result: {
            _app: {
              _id: app_id,
              _view_ids: [],
              _flow_ids: [],
              _entity_ids: [],
              _meta: {
                _entry_view_id: "main",
                _starter_id: "dashboard",
              },
            },
          },
        };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "list_entities") {
        return { _ok: true, _result: { _entities: [] } };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "list_views") {
        return { _ok: true, _result: { _views: [{ _id: "main" }] } };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "list_flows") {
        return { _ok: true, _result: { _flows: [] } };
      }
      throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
    };

    const assets = await RuntimeContextManager.collectRuntimeAssets({
      _app_id: app_id,
      _env: env,
    });
    assert.ok(assets._entities.some((item) => item._id === "shopping_item"));
    assert.ok(assets._views.some((item) => item._id === "shopping_item-list"));
    assert.ok(assets._views.some((item) => item._id === "create-shopping_item"));
    assert.ok(assets._flows.some((item) => item._id === "create-shopping_item"));
    assert.equal(assets._entities.some((item) => item._id === "customer"), false);
  } finally {
    (_x as any).execute = original_execute;
    (_x as any).getModule = original_get_module;
    await rm(work_folder, { recursive: true, force: true });
  }
}

async function assert_dashboard_starter_get_guide_nested_metadata_ordering(): Promise<void> {
  const app_id = "dashboard-shopping-guide-ordering";
  const env = "test";
  const module = new XVibeModule();
  const original_execute = (_x as any).execute;
  const original_get_module = (_x as any).getModule;
  const work_folder = await mkdtemp(path.join(tmpdir(), "xvibe-dashboard-guide-ordering-"));
  const memory = starter_adaptation_memory({
    app_label: "personal shopping list",
    entities: [{ _id: "shopping_item", _title: "Shopping Item" }],
    views: [{ _id: "shopping_list", _title: "Shopping List" }],
    flows: [{ _id: "mark_purchased", _title: "Mark Purchased" }],
  });
  const calls: any[] = [];

  try {
    (_x as any).getModule = (name: string) => {
      if (name === "server-xvm") return { _work_folder: work_folder };
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };
    (_x as any).execute = async (cmd: any) => {
      calls.push(cmd);
      if (cmd?._module !== "server-xvm") {
        throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
      }
      if (cmd._op === "get-project-memory") {
        return { _ok: true, _result: { _memory: memory } };
      }
      if (cmd._op === "get_app") {
        return {
          _ok: true,
          _result: {
            _app: {
              _id: app_id,
              _view_ids: ["main"],
              _flow_ids: [],
              _entity_ids: [],
              _meta: {
                _entry_view_id: "main",
                _starter_id: "dashboard",
              },
            },
          },
        };
      }
      if (cmd._op === "get_view") {
        assert.equal(cmd._params._view_id, "main");
        return { _ok: true, _result: { _view: starter_dashboard_view() } };
      }
      if (cmd._op === "patch-project-memory") {
        Object.assign(memory, cmd._params._patch);
        return { _ok: true, _result: { _memory: memory } };
      }
      throw new Error(`Unexpected server-xvm op ${cmd._op}`);
    };

    const result = await (module as any)._get_guide_recommendation({
      _params: {
        _app_id: app_id,
        _env: env,
      },
    });
    const recommendation = result._recommendation;
    assert.equal(recommendation?._type, "starter-adaptation");
    assert.equal(recommendation?._title, "Adapt the dashboard for your shopping list");
    assert.equal(recommendation?._action?._requirement?._view_id, "main");
    assert.equal(recommendation?._action?._starter_adaptation?._starter_id, "dashboard");
    assert.equal(
      recommendation?._action?._starter_adaptation?._selection_reason,
      "generic_content_still_present",
    );
    assert.ok(
      recommendation?._action?._starter_adaptation?._preserve_object_ids.includes("dashboard-shell"),
    );
    assert.ok(
      recommendation?._action?._starter_adaptation?._replaceable_object_ids.includes("dashboard-records-section"),
    );
    assert.equal(recommendation?._action?._artifact_request, undefined);
    assert.equal(recommendation?._action?._execution_payload, undefined);
    assert.equal(
      memory._completed?.some((item: any) => item._id === "starter-adaptation"),
      false,
    );
    assert.equal(
      calls.some((cmd) =>
        cmd?._module === "server-xvm" &&
        ["create_view", "push_update"].includes(cmd?._op) &&
        cmd?._params?._view_id === "main"
      ),
      false,
    );
  } finally {
    (_x as any).execute = original_execute;
    (_x as any).getModule = original_get_module;
    await rm(work_folder, { recursive: true, force: true });
  }
}

function replace_json_object_by_id(value: unknown, id: string, replacement: any): any {
  if (Array.isArray(value)) {
    return value.map((item) => replace_json_object_by_id(item, id, replacement));
  }
  if (!value || typeof value !== "object") return value;
  const record = value as Record<string, any>;
  if (record._id === id) return clone_test_json(replacement);
  const next: Record<string, any> = { ...record };
  for (const [key, child] of Object.entries(record)) {
    next[key] = replace_json_object_by_id(child, id, replacement);
  }
  return next;
}

function remove_json_object_by_id(value: unknown, id: string): any {
  if (Array.isArray(value)) {
    return value
      .filter((item) =>
        !item ||
        typeof item !== "object" ||
        Array.isArray(item) ||
        (item as Record<string, any>)._id !== id
      )
      .map((item) => remove_json_object_by_id(item, id));
  }
  if (!value || typeof value !== "object") return value;
  const record = value as Record<string, any>;
  if (record._id === id) return undefined;
  const next: Record<string, any> = { ...record };
  for (const [key, child] of Object.entries(record)) {
    const next_child = remove_json_object_by_id(child, id);
    if (next_child === undefined) {
      delete next[key];
    } else {
      next[key] = next_child;
    }
  }
  return next;
}

function set_json_object_property_by_id(value: unknown, id: string, property_name: string, property_value: any): any {
  if (Array.isArray(value)) {
    return value.map((item) => set_json_object_property_by_id(item, id, property_name, property_value));
  }
  if (!value || typeof value !== "object") return value;
  const record = value as Record<string, any>;
  if (record._id === id) {
    return {
      ...record,
      [property_name]: clone_test_json(property_value),
    };
  }
  const next: Record<string, any> = { ...record };
  for (const [key, child] of Object.entries(record)) {
    next[key] = set_json_object_property_by_id(child, id, property_name, property_value);
  }
  return next;
}

function add_json_child_by_id(value: unknown, id: string, child: any): any {
  if (Array.isArray(value)) {
    return value.map((item) => add_json_child_by_id(item, id, child));
  }
  if (!value || typeof value !== "object") return value;
  const record = value as Record<string, any>;
  if (record._id === id) {
    const children = Array.isArray(record._children) ? record._children : [];
    const child_id =
      child && typeof child === "object" && typeof child._id === "string"
        ? child._id
        : undefined;
    return {
      ...record,
      _children: child_id && children.some((item: any) => item?._id === child_id)
        ? children
        : [...children, clone_test_json(child)],
    };
  }
  const next: Record<string, any> = { ...record };
  for (const [key, current_child] of Object.entries(record)) {
    next[key] = add_json_child_by_id(current_child, id, child);
  }
  return next;
}

function stale_root_starter_mutation_plan(app_id: string, env: string): any {
  return {
    _type: "mutation-plan",
    _title: "Adapt Dashboard Starter",
    _goal: "Adapt stale starter plan",
    _summary: "Stale failed plan that must not be replayed.",
    _starter_adaptation: {
      _status: "adapting",
      _starter_id: "dashboard",
      _target_view_id: "main",
      _content_container_id: "dashboard-main-scroll",
      _starter_metadata: starter_metadata_for_id("dashboard"),
    },
    _steps: [
      {
        _id: "adapt-starter-content-container",
        _title: "Replace generic dashboard content",
        _status: "planned",
        _resolution_state: "deterministic",
        _primitive: {
          _module: "xvibe",
          _op: "apply-view-edit",
          _params: {
            _app_id: app_id,
            _env: env,
            _view_id: "main",
            _target_id: "main",
            _target_type: "view",
            _edit_action: "replace-object",
            _object_value: starter_dashboard_view({ adapted: true }),
          },
        },
      },
    ],
    _estimated_mutations: 1,
    _executable_steps: 1,
    _unsupported_steps: 0,
    _can_apply: true,
    _status: "planned",
  };
}

function shopping_starter_recommendation(memory: any, view: any = starter_dashboard_view()): XVibeGuideRecommendation {
  const recommendation = new GuideRecommendationEngine().recommend({
    _app_id: "starter-execution-test",
    _env: "test",
    _project_memory: memory,
    _runtime_assets: {
      ...starter_runtime_assets("dashboard"),
      _current_view: view,
    },
  });
  assert.equal(recommendation?._type, "starter-adaptation");
  return recommendation as XVibeGuideRecommendation;
}

async function assert_starter_adaptation_execution_planning_matrix(): Promise<void> {
  const shopping_memory = starter_adaptation_memory({
    app_label: "personal shopping list",
    entities: [{ _id: "shopping_item", _title: "Shopping Item", _fields: ["name", "quantity", "notes"] }],
    views: [{ _id: "shopping_list", _title: "Shopping List" }],
    flows: [
      { _id: "add_shopping_item", _title: "Add Shopping Item" },
      { _id: "edit_shopping_item", _title: "Edit Shopping Item" },
      { _id: "delete_shopping_item", _title: "Delete Shopping Item" },
      { _id: "mark_purchased", _title: "Mark Purchased" },
    ],
    patterns: ["list_or_tracker"],
    lifecycle_states: ["needed", "purchased"],
  });
  const shopping_recommendation = shopping_starter_recommendation(shopping_memory);
  const shopping_plan = build_starter_adaptation_execution_plan({
    _app_id: "starter-execution-test",
    _env: "test",
    _project_memory: shopping_memory,
    _runtime_assets: starter_runtime_assets("dashboard"),
    _current_view: starter_dashboard_view(),
    _starter_adaptation: shopping_recommendation._action._starter_adaptation,
  });
  assert.equal(shopping_plan._ok, true);
  assert.equal(shopping_plan._status, "adapting");
  if (!shopping_plan._ok || shopping_plan._status !== "adapting") {
    throw new Error("expected adapting starter plan");
  }
  assert.notEqual(shopping_plan._operation._params._edit_action, "add-child");
  assert.ok(shopping_plan._mutation_plan._steps.length >= 4);
  assert.equal(shopping_plan._mutation_plan._can_apply, true);
  assert.equal(
    shopping_plan._mutation_plan._steps.some((step: any) =>
      step?._primitive?._params?._target_id === "main" ||
      (
        step?._primitive?._params?._target_type === "view" &&
        step?._primitive?._params?._target_id === "main"
      )
    ),
    false,
  );
  assert.equal(
    shopping_plan._mutation_plan._steps.some((step: any) =>
      step?._primitive?._params?._edit_action === "add-child"
    ),
    false,
  );
  assert.equal(
    shopping_plan._mutation_plan._steps.some((step: any) =>
      step?._primitive?._params?._edit_action === "replace-object"
    ),
    false,
  );
  assert.ok(
    shopping_plan._mutation_plan._steps.some((step: any) =>
      step?._primitive?._params?._edit_action === "remove-object" &&
      step?._primitive?._params?._target_id === "dashboard-overview-section"
    ),
  );
  assert.ok(
    shopping_plan._mutation_plan._steps.some((step: any) =>
      step?._primitive?._params?._edit_action === "remove-object" &&
      step?._primitive?._params?._target_id === "dashboard-create-record-modal"
    ),
  );
  assert.ok(shopping_plan._preserved_object_ids.includes("dashboard-shell"));
  assert.ok(shopping_plan._removed_object_ids.includes("dashboard-records-section"));
  assert.ok(shopping_plan._removed_object_ids.includes("dashboard-create-record-modal"));
  assert.equal(
    shopping_plan._mutation_plan._steps.some((step: any) =>
      shopping_plan._preserved_object_ids.includes(String(step?._primitive?._params?._target_id)) &&
      step?._primitive?._params?._edit_action === "remove-object"
    ),
    false,
  );
  assert.equal(shopping_plan._added_object_ids.length, 0);
  assert.equal(shopping_plan._recommended_additions.length, 0);
  assert_no_starter_planning_text(shopping_plan._mutation_plan);
  assert.equal(
    find_json_objects_by_id(shopping_plan._mutation_plan, "starter-adaptation-primary-experience").length,
    0,
  );
  const missing_runtime_binding_plan = build_starter_adaptation_execution_plan({
    _app_id: "starter-execution-missing-bindings-test",
    _env: "test",
    _project_memory: shopping_memory,
    _runtime_assets: starter_runtime_assets("dashboard"),
    _current_view: starter_dashboard_view(),
    _starter_adaptation: {
      ...shopping_recommendation._action._starter_adaptation,
      _require_runtime_bindings: true,
    },
  });
  assert.equal(missing_runtime_binding_plan._ok, true);
  const strict_runtime_binding_plan = build_starter_adaptation_execution_plan({
    _app_id: "starter-execution-bindings-test",
    _env: "test",
    _project_memory: shopping_memory,
    _runtime_assets: {
      ...starter_runtime_assets("dashboard"),
      _entities: [{ _id: "shopping_item" }],
      _flows: [
        { _id: "add_shopping_item" },
        { _id: "edit_shopping_item" },
        { _id: "delete_shopping_item" },
        { _id: "mark_purchased" },
      ],
    },
    _current_view: starter_dashboard_view(),
    _starter_adaptation: {
      ...shopping_recommendation._action._starter_adaptation,
      _require_runtime_bindings: true,
    },
  });
  assert.equal(strict_runtime_binding_plan._ok, true);
  if (!strict_runtime_binding_plan._ok || strict_runtime_binding_plan._status !== "adapting") {
    throw new Error("expected strict runtime binding starter plan");
  }
  assert.equal(
    strict_runtime_binding_plan._mutation_plan._steps.some((step: any) =>
      step?._primitive?._params?._edit_action === "add-child"
    ),
    false,
  );

  const crm_memory = starter_adaptation_memory({
    app_label: "CRM",
    entities: [{ _id: "customer", _title: "Customer", _fields: ["name", "email", "status"] }],
    views: [{ _id: "customers", _title: "Customers" }],
    flows: [
      { _id: "add_customer", _title: "Add Customer" },
      { _id: "edit_customer", _title: "Edit Customer" },
      { _id: "delete_customer", _title: "Delete Customer" },
      { _id: "archive_customer", _title: "Archive Customer" },
    ],
    patterns: ["crud_or_record_management"],
    lifecycle_states: ["active", "archived"],
  });
  const crm_plan = build_starter_adaptation_execution_plan({
    _app_id: "starter-crm-test",
    _env: "test",
    _project_memory: crm_memory,
    _runtime_assets: starter_runtime_assets("dashboard"),
    _current_view: starter_dashboard_view(),
    _starter_adaptation: shopping_starter_recommendation(crm_memory)._action._starter_adaptation,
  });
  assert.equal(crm_plan._ok, true);
  assert.equal(
    (crm_plan as any)._mutation_plan?._steps?.some((step: any) =>
      step?._primitive?._params?._edit_action === "add-child"
    ),
    false,
  );

  const scheduler_memory = starter_adaptation_memory({
    app_label: "appointment scheduler",
    entities: [{ _id: "appointment", _title: "Appointment", _fields: ["title", "start_time", "status"] }],
    views: [{ _id: "appointments", _title: "Appointments" }],
    flows: [
      { _id: "add_appointment", _title: "Add Appointment" },
      { _id: "edit_appointment", _title: "Edit Appointment" },
      { _id: "delete_appointment", _title: "Delete Appointment" },
      { _id: "cancel_appointment", _title: "Cancel Appointment" },
    ],
    patterns: ["scheduling"],
    lifecycle_states: ["scheduled", "cancelled"],
  });
  const scheduler_plan = build_starter_adaptation_execution_plan({
    _app_id: "starter-scheduler-test",
    _env: "test",
    _project_memory: scheduler_memory,
    _runtime_assets: starter_runtime_assets("dashboard"),
    _current_view: starter_dashboard_view(),
    _starter_adaptation: shopping_starter_recommendation(scheduler_memory)._action._starter_adaptation,
  });
  assert.equal(scheduler_plan._ok, true);
  assert.equal(
    (scheduler_plan as any)._mutation_plan?._steps?.some((step: any) =>
      step?._primitive?._params?._edit_action === "add-child"
    ),
    false,
  );

  const missing_optional_view =
    remove_json_object_by_id(starter_dashboard_view(), "dashboard-feedback-toast");
  const missing_optional_plan = build_starter_adaptation_execution_plan({
    _app_id: "starter-missing-optional-test",
    _env: "test",
    _project_memory: shopping_memory,
    _runtime_assets: starter_runtime_assets("dashboard"),
    _current_view: missing_optional_view,
    _starter_adaptation: shopping_recommendation._action._starter_adaptation,
  });
  assert.equal(missing_optional_plan._ok, true);
  assert.equal(
    (missing_optional_plan as any)._mutation_plan?._steps?.some((step: any) =>
      step?._primitive?._params?._target_id === "dashboard-feedback-toast"
    ),
    false,
  );
  const missing_nav_view =
    remove_json_object_by_id(starter_dashboard_view(), "dashboard-primary-nav");
  const missing_nav_plan = build_starter_adaptation_execution_plan({
    _app_id: "starter-missing-nav-test",
    _env: "test",
    _project_memory: shopping_memory,
    _runtime_assets: starter_runtime_assets("dashboard"),
    _current_view: missing_nav_view,
    _starter_adaptation: shopping_recommendation._action._starter_adaptation,
  });
  assert.equal(missing_nav_plan._ok, true);
  assert.equal(
    (missing_nav_plan as any)._mutation_plan?._steps?.some((step: any) =>
      step?._primitive?._params?._target_id === "dashboard-primary-nav"
    ),
    false,
  );
  assert.notEqual((missing_nav_plan as any)._operation?._params?._edit_action, "add-child");

  const missing_container_plan = build_starter_adaptation_execution_plan({
    _app_id: "starter-missing-container-test",
    _env: "test",
    _project_memory: shopping_memory,
    _runtime_assets: starter_runtime_assets("dashboard"),
    _current_view: starter_dashboard_view({ missing_preserved: ["dashboard-main-scroll"] }),
    _starter_adaptation: shopping_recommendation._action._starter_adaptation,
  });
  assert.equal(missing_container_plan._ok, false);
  if (missing_container_plan._ok) throw new Error("expected missing content container failure");
  assert.equal(missing_container_plan._code, "E_XVIBE_STARTER_ADAPTATION_CONTAINER_MISSING");

  const root_fallback_plan = build_starter_adaptation_execution_plan({
    _app_id: "starter-root-fallback-test",
    _env: "test",
    _project_memory: shopping_memory,
    _runtime_assets: starter_runtime_assets("dashboard"),
    _current_view: starter_dashboard_view(),
    _starter_adaptation: {
      ...shopping_recommendation._action._starter_adaptation,
      _starter_metadata: {
        ...starter_metadata_for_id("dashboard"),
        _replaceable_object_ids: ["main"],
      },
    },
  });
  assert.equal(root_fallback_plan._ok, false);
  if (root_fallback_plan._ok) throw new Error("expected root target compiler rejection");
  assert.equal(root_fallback_plan._code, "E_XVIBE_STARTER_ADAPTATION_ROOT_TARGET");

  const empty_plan = build_starter_adaptation_execution_plan({
    _app_id: "starter-empty-test",
    _env: "test",
    _project_memory: shopping_memory,
    _runtime_assets: starter_runtime_assets("empty"),
    _current_view: { _id: "main", _type: "view", _children: [] },
    _starter_adaptation: {
      _starter_metadata: starter_metadata_for_id("empty"),
      _target_view_id: "main",
    },
  });
  assert.equal(empty_plan._ok, false);
  if (empty_plan._ok) throw new Error("expected empty starter adaptation to be not required");
  assert.equal(empty_plan._code, "E_XVIBE_STARTER_ADAPTATION_NOT_REQUIRED");
}

function runtime_assets_for_primary_composition(input: {
  entity_id: string;
  view_id: string;
  create_view_id?: string;
  flow_ids: string[];
  fields?: string[];
  extra_entity_ids?: string[];
  extra_view_ids?: string[];
}): any {
  const field_ids = input.fields ?? ["name", "status"];
  const unique_ids = (values: string[]) => Array.from(new Set(values.filter((value) => value.trim().length > 0)));
  const view_ids = unique_ids([
    "main",
    input.view_id,
    input.create_view_id ?? `create-${input.entity_id}`,
    ...(input.extra_view_ids ?? []),
  ]);
  const entity_ids = unique_ids([input.entity_id, ...(input.extra_entity_ids ?? [])]);
  return {
    ...starter_runtime_assets("dashboard"),
    _views: view_ids.map((_id) => ({ _id })),
    _entities: entity_ids.map((_id) => ({ _id })),
    _flows: input.flow_ids.map((id) => ({ _id: id })),
    _referenced_views: [
      {
        _view_id: input.view_id,
        _view: {
          _id: input.view_id,
          _type: "view",
          _on_mount: {
            _module: "entity-client",
            _op: "find",
            _params: {
              _entity: input.entity_id,
              _filter: {},
              _output: `${input.entity_id}.records`,
            },
          },
          _children: [
            {
              _id: `${input.view_id}-title`,
              _type: "label",
              _text: input.view_id,
            },
            {
              _id: `${input.view_id}-table`,
              _type: "table",
              _data_source: `${input.entity_id}.records`,
              _entity: input.entity_id,
              _empty_text: `No ${input.entity_id.replace(/[_-]+/gu, " ")} records yet.`,
              _columns: field_ids.map((field) => ({
                _key: field,
                _label: field,
              })),
            },
          ],
        },
      },
    ],
  };
}

function assert_primary_composition_surface(input: {
  plan: any;
  entity_id: string;
  view_id: string;
  pattern: string;
  lifecycle_completed: string;
  flow_ids: string[];
  empty_text: RegExp;
  primary_action_text: RegExp;
}): any {
  assert.equal(input.plan._ok, true);
  assert.equal(input.plan._status, "composing");
  const composed_container = input.plan._operation._params._object_value;
  const inserted = find_json_object_by_id(composed_container, "starter-adaptation-primary-experience");
  assert.equal(input.plan._operation._params._edit_action, "replace-object");
  assert.equal(
    ["main", "dashboard-shell"].includes(input.plan._operation._params._target_id),
    true,
  );
  assert.equal(input.plan._operation._params._target_type, "view");
  assert.equal(input.plan._operation._params._primary_experience_composition, true);
  assert.ok(inserted);
  assert_no_starter_planning_text(inserted);
  assert.equal(inserted._entity_id, input.entity_id);
  assert.equal(inserted._view_id, input.view_id);
  assert.equal(inserted._xvibe_primary_experience?._pattern, input.pattern);
  assert.equal(inserted._xvibe_primary_experience?._lifecycle?._completed_state, input.lifecycle_completed);
  assert.equal(find_json_objects_by_id(inserted, "starter-adaptation-primary-experience").length, 1);
  assert.equal(find_json_objects_by_id(composed_container, "starter-adaptation-primary-experience").length, 1);
  const persisted_types = collect_json_xui_types(composed_container);
  for (const unsupported_type of ["status-summary", "xselect", "search", "xsection", "scroll", "toolbar", "stack", "igroup", "grid", "kpi-card", "card", "empty"]) {
    assert.equal(persisted_types.has(unsupported_type), false, `primary composition persisted unsupported type ${unsupported_type}`);
  }
  assert.equal(find_json_object_by_id(composed_container, "dashboard-overview-section"), null);
  assert.equal(find_json_object_by_id(composed_container, "dashboard-records-section"), null);
  assert.equal(JSON.stringify(composed_container).includes("Dashboard records"), false);
  const title = find_json_object_by_id(composed_container, "dashboard-page-title");
  assert.ok(title);
  assert.notEqual(title._text, "Dashboard");
  const runtime_view = find_json_object_by_id(inserted, "starter-adaptation-primary-runtime-view");
  assert.ok(runtime_view);
  assert.equal(runtime_view._type, "section");
  assert.equal(runtime_view._view_id, input.view_id);
  assert.equal(runtime_view._entity_id, input.entity_id);
  assert.equal(runtime_view._xvibe_reuses_view_id, input.view_id);
  const primary_table = find_json_object_by_id(inserted, "starter-adaptation-primary-table");
  assert.ok(primary_table);
  assert.equal(primary_table._type, "table");
  assert.equal(primary_table._entity, input.entity_id);
  assert.equal(primary_table._data_source, `${input.entity_id}.records`);
  assert.equal(primary_table._xvibe_source_view_id, input.view_id);
  assert.equal(runtime_view._on_mount?._module, "entity-client");
  assert.equal(runtime_view._on_mount?._op, "find");
  assert.equal(runtime_view._on_mount?._params?._entity, input.entity_id);
  assert.equal(runtime_view._on_mount?._params?._output, `${input.entity_id}.records`);
  const create_view = find_json_object_by_id(inserted, "starter-adaptation-primary-create-view");
  assert.ok(create_view);
  assert.equal(create_view._type, "section");
  assert.equal(create_view._view_id, `create-${input.entity_id}`);
  assert.match(JSON.stringify(inserted), input.empty_text);
  assert.match(JSON.stringify(inserted), input.primary_action_text);
  assert.match(JSON.stringify(inserted), new RegExp(`"_to":"create-${input.entity_id}"`, "u"));
  for (const flow_id of input.flow_ids) {
    assert.ok(collect_flow_refs(inserted).includes(flow_id), `missing flow reference ${flow_id}`);
  }
  return inserted;
}

async function assert_primary_experience_composition_planning_matrix(): Promise<void> {
  const shopping_memory = starter_adaptation_memory({
    app_label: "personal shopping list",
    entities: [{ _id: "shopping_item", _title: "Shopping Item", _fields: ["name", "quantity", "notes"] }],
    views: [{ _id: "shopping_list", _title: "Shopping List" }],
    flows: [
      { _id: "add_shopping_item", _title: "Add Shopping Item" },
      { _id: "edit_shopping_item", _title: "Edit Shopping Item" },
      { _id: "delete_shopping_item", _title: "Delete Shopping Item" },
      { _id: "mark_purchased", _title: "Mark Purchased" },
    ],
    patterns: ["list_or_tracker"],
    lifecycle_states: ["needed", "purchased"],
  });
  const recommendation = shopping_starter_recommendation(shopping_memory);
  const missing = build_primary_experience_composition_plan({
    _app_id: "primary-composition-missing-test",
    _env: "test",
    _project_memory: shopping_memory,
    _runtime_assets: starter_runtime_assets("dashboard"),
    _current_view: starter_dashboard_view({ adapted: true }),
    _starter_adaptation: recommendation._action._starter_adaptation,
  });
  assert.equal(missing._ok, false);
  if (missing._ok) throw new Error("expected missing primary runtime binding");
  assert.equal(missing._status, "waiting");
  assert.equal(missing._code, "E_XVIBE_RUNTIME_ARTIFACTS_MISSING");
  assert.equal(missing._recoverable, true);
  assert.equal(missing._details?._missing_entity_id, "shopping_item");
  assert.equal(missing._details?._missing_view_id, "shopping_list");
  assert.ok(Array.isArray(missing._details?._missing_flow_ids));
  assert.match(missing._details?._recommended_next_guide_action, /Guide action/u);

  const missing_route = await new PrimaryExperienceCompositionProcessor().analyze({
    _message: "Do it",
    _runtime_context: {
      _app_id: "primary-composition-missing-route-test",
      _env: "test",
      _guide_active_recommendation: {
        _title: "Finish the shopping-list experience",
        _reason: "Current focus is Working Shopping List.",
        _type: "primary-experience",
        _priority: 100,
        _action: {
          _prompt: "Finish the shopping-list experience.",
          _role: "compose-and-verify-primary-experience",
          _primary_experience_composition: {
            _role: "compose-and-verify-primary-experience",
            _target_entry_view_id: "main",
            _target_container_id: "dashboard-main-scroll",
            _canonical_entity_id: "shopping_item",
            _canonical_list_view_id: "shopping_list",
          },
          _execution_payload: {
            _module: "xvibe",
            _op: "compose-primary-experience",
            _params: {
              _app_id: "primary-composition-missing-route-test",
              _env: "test",
              _role: "compose-and-verify-primary-experience",
            },
          },
        },
      },
      _project_memory: shopping_memory,
      _runtime_assets: starter_runtime_assets("dashboard"),
      _current_view: starter_dashboard_view({ adapted: true }),
    } as any,
  });
  assert.equal(missing_route?._reason, "E_XVIBE_RUNTIME_ARTIFACTS_MISSING");
  assert.equal(missing_route?._artifact_request?._status, "waiting");
  assert.equal(missing_route?._actions[0]?._executable, false);
  assert.equal(Array.isArray(missing_route?._artifact_request?._steps), false);

  const shopping_plan = build_primary_experience_composition_plan({
    _app_id: "primary-composition-shopping-test",
    _env: "test",
    _project_memory: shopping_memory,
    _runtime_assets: runtime_assets_for_primary_composition({
      entity_id: "shopping_item",
      view_id: "shopping_list",
      flow_ids: ["add_shopping_item", "edit_shopping_item", "delete_shopping_item", "mark_purchased"],
    }),
    _current_view: starter_dashboard_view({ adapted: true }),
    _starter_adaptation: recommendation._action._starter_adaptation,
  });
  const inserted = assert_primary_composition_surface({
    plan: shopping_plan,
    entity_id: "shopping_item",
    view_id: "shopping_list",
    pattern: "list_or_tracker",
    lifecycle_completed: "purchased",
    flow_ids: ["add_shopping_item", "edit_shopping_item", "delete_shopping_item", "mark_purchased"],
    empty_text: /No shopping items yet/iu,
    primary_action_text: /Add Item/iu,
  });
  assert.equal(inserted._entity_id, "shopping_item");
  assert.deepEqual(primary_experience_required_transition_flow_ids({
    _project_memory: shopping_memory,
    _entity_id: "shopping_item",
  }), ["mark-purchased"]);
  assert.equal(primary_experience_requires_runtime_lifecycle_smoke({
    _project_memory: shopping_memory,
    _entity_id: "shopping_item",
  }), true);

  const pot_memory = starter_adaptation_memory({
    app_label: "pot tracker",
    entities: [{ _id: "pot", _title: "Pot", _fields: ["name", "last-watered-at", "date", "amount", "priority"] }],
    views: [{ _id: "pot-list", _title: "Pot List" }],
    flows: [
      { _id: "create-pot", _title: "Create Pot" },
      { _id: "update-pot", _title: "Update Pot" },
      { _id: "delete-pot", _title: "Delete Pot" },
    ],
    patterns: ["list_or_tracker"],
    core_object_id: "pot",
  });
  const pot_plan = build_primary_experience_composition_plan({
    _app_id: "primary-composition-pot-crud-only-test",
    _env: "test",
    _project_memory: pot_memory,
    _runtime_assets: runtime_assets_for_primary_composition({
      entity_id: "pot",
      view_id: "pot-list",
      flow_ids: ["create-pot", "update-pot", "delete-pot"],
      fields: ["name", "date", "amount", "priority"],
    }),
    _current_view: starter_dashboard_view({ adapted: true }),
    _starter_adaptation: shopping_starter_recommendation(pot_memory)._action._starter_adaptation,
  });
  const pot_inserted = assert_primary_composition_surface({
    plan: pot_plan,
    entity_id: "pot",
    view_id: "pot-list",
    pattern: "list_or_tracker",
    lifecycle_completed: "completed",
    flow_ids: ["create-pot", "update-pot", "delete-pot"],
    empty_text: /No pots yet/iu,
    primary_action_text: /Add Pot/iu,
  });
  assert.equal(collect_flow_refs(pot_inserted).includes("mark_pot_complete"), false);
  const pot_source_view = runtime_assets_for_primary_composition({
    entity_id: "pot",
    view_id: "pot-list",
    flow_ids: ["create-pot", "update-pot", "delete-pot"],
    fields: ["name", "date", "amount", "priority"],
  })._referenced_views?.[0]?._view;
  const pot_source_table = find_json_object_by_id(pot_source_view, "pot-list-table");
  const pot_primary_table = find_json_object_by_id(pot_inserted, "starter-adaptation-primary-table");
  assert.equal(pot_source_table?._data_source, "pot.records");
  assert.equal(pot_primary_table?._data_source, pot_source_table?._data_source);
  assert.deepEqual(
    pot_primary_table?._columns?.map((column: any) => column._key),
    ["name", "date", "amount", "priority"],
  );
  assert.deepEqual(
    { [pot_source_table?._data_source]: [{ _id: "pot-1", name: "Blue Pot" }] }[pot_primary_table?._data_source],
    [{ _id: "pot-1", name: "Blue Pot" }],
  );
  assert.deepEqual(primary_experience_required_transition_flow_ids({
    _project_memory: pot_memory,
    _entity_id: "pot",
  }), []);
  assert.equal(primary_experience_requires_runtime_lifecycle_smoke({
    _project_memory: pot_memory,
    _entity_id: "pot",
  }), false);

  const plant_memory = starter_adaptation_memory({
    app_label: "plant watering tracker",
    entities: [{ _id: "plant", _title: "Plant", _fields: ["name", "last_watered_at", "notes"] }],
    views: [{ _id: "plant-list", _title: "Plant List" }],
    flows: [
      { _id: "create-plant", _title: "Create Plant" },
      { _id: "update-plant", _title: "Update Plant" },
      { _id: "delete-plant", _title: "Delete Plant" },
      { _id: "water_plant", _title: "Water Plant", _purpose: "Record when a plant is watered.", _entity_id: "plant" },
    ],
    patterns: ["list_or_tracker"],
    core_object_id: "plant",
  });
  const plant_plan = build_primary_experience_composition_plan({
    _app_id: "primary-composition-plant-domain-action-test",
    _env: "test",
    _project_memory: plant_memory,
    _runtime_assets: runtime_assets_for_primary_composition({
      entity_id: "plant",
      view_id: "plant-list",
      flow_ids: ["create-plant", "update-plant", "delete-plant", "water_plant"],
      fields: ["name", "last_watered_at", "notes"],
    }),
    _current_view: starter_dashboard_view({ adapted: true }),
    _starter_adaptation: shopping_starter_recommendation(plant_memory)._action._starter_adaptation,
  });
  const plant_inserted = assert_primary_composition_surface({
    plan: plant_plan,
    entity_id: "plant",
    view_id: "plant-list",
    pattern: "list_or_tracker",
    lifecycle_completed: "completed",
    flow_ids: ["create-plant", "update-plant", "delete-plant", "water_plant"],
    empty_text: /No plants yet/iu,
    primary_action_text: /Add Plant/iu,
  });
  assert.ok(find_json_object_with_flow(plant_inserted, "water_plant"));
  assert.deepEqual(primary_experience_required_transition_flow_ids({
    _project_memory: plant_memory,
    _entity_id: "plant",
  }), ["water-plant"]);
  assert.equal(primary_experience_requires_runtime_lifecycle_smoke({
    _project_memory: plant_memory,
    _entity_id: "plant",
  }), false);

  const shopping_composed_missing_lifecycle_view = (() => {
    if (!shopping_plan._ok || shopping_plan._status !== "composing") {
      throw new Error("expected shopping primary composition plan");
    }
    const view = starter_dashboard_view({ adapted: true });
    const target = find_json_object_by_id(view, shopping_plan._operation._params._target_id);
    for (const key of Object.keys(target)) delete target[key];
    Object.assign(target, clone_test_json(shopping_plan._operation._params._object_value));
    return view;
  })();
  const missing_required_lifecycle = verify_primary_experience_operational_completion({
    _project_memory: shopping_memory,
    _runtime_assets: {
      ...runtime_assets_for_primary_composition({
        entity_id: "shopping_item",
        view_id: "shopping_list",
        flow_ids: ["add_shopping_item", "edit_shopping_item", "delete_shopping_item"],
      }),
      _current_view: shopping_composed_missing_lifecycle_view,
    },
    _current_view: shopping_composed_missing_lifecycle_view,
  });
  assert.equal(missing_required_lifecycle._complete, false);
  assert.match(
    missing_required_lifecycle._reason,
    /primary_experience_not_renderable|flow_reference_missing|required_lifecycle_flow_missing/u,
  );

  const stale_binding_view = (() => {
    if (!pot_plan._ok || pot_plan._status !== "composing") {
      throw new Error("expected pot primary composition plan");
    }
    const view = starter_dashboard_view({ adapted: true });
    const target = find_json_object_by_id(view, pot_plan._operation._params._target_id);
    for (const key of Object.keys(target)) delete target[key];
    Object.assign(target, clone_test_json(pot_plan._operation._params._object_value));
    find_json_object_by_id(view, "starter-adaptation-primary-table")._data_source = "pot:records";
    return view;
  })();
  const stale_binding_completion = verify_primary_experience_operational_completion({
    _project_memory: pot_memory,
    _runtime_assets: {
      ...runtime_assets_for_primary_composition({
        entity_id: "pot",
        view_id: "pot-list",
        flow_ids: ["create-pot", "update-pot", "delete-pot"],
      }),
      _current_view: stale_binding_view,
    },
    _current_view: stale_binding_view,
  });
  assert.equal(stale_binding_completion._complete, false);
  if (stale_binding_completion._complete) {
    throw new Error("expected stale primary table binding to fail");
  }
  assert.equal(stale_binding_completion._reason, "primary_table_binding_invalid");
  assert.equal(stale_binding_completion._missing_binding, "primary_table_data_source_mismatch");

  const pot_main_view = (() => {
    if (!pot_plan._ok || pot_plan._status !== "composing") {
      throw new Error("expected pot primary composition plan");
    }
    const view = starter_dashboard_view({ adapted: true });
    const target = find_json_object_by_id(view, pot_plan._operation._params._target_id);
    for (const key of Object.keys(target)) delete target[key];
    Object.assign(target, clone_test_json(pot_plan._operation._params._object_value));
    find_json_object_by_id(view, "starter-adaptation-primary-actions")._children.push({
      _id: "water-pot-action",
      _type: "button",
      _text: "Water Pot",
      _flow: { _id: "water_pot" },
    });
    return view;
  })();
  const presentation_runtime_context = {
    _app_id: "primary-presentation-change-test",
    _env: "test",
    _project_memory: pot_memory,
    _runtime_assets: {
      ...runtime_assets_for_primary_composition({
        entity_id: "pot",
        view_id: "pot-list",
        flow_ids: ["create-pot", "update-pot", "delete-pot", "water_pot"],
        fields: ["name", "last-watered-at", "date", "amount", "priority"],
      }),
      _current_view: pot_main_view,
    },
    _runtime_skills: xvibe_presentation_runtime_skills(),
    _current_view: pot_main_view,
  };
  const gallery_intent = await new PrimaryExperienceCompositionProcessor().analyze({
    _message: "Show the pot list in the main view as a gallery instead of a table. Keep the existing main layout and actions.",
    _runtime_context: presentation_runtime_context,
  });
  assert.ok(gallery_intent);
  assert.equal(gallery_intent?._reason, "deterministic_primary_presentation_change");
  assert.equal(gallery_intent?._should_mutate, true);
  assert.equal(gallery_intent?._artifact_request?._type, "mutation-plan");
  assert.equal(gallery_intent?._artifact_request?._steps?.length, 1);
  const gallery_primitive = gallery_intent?._artifact_request?._steps?.[0]?._primitive;
  assert.equal(gallery_primitive?._module, "xvibe");
  assert.equal(gallery_primitive?._op, "apply-view-edit");
  assert.equal(gallery_primitive?._params?._edit_action, "replace-object");
  assert.equal(gallery_primitive?._params?._target_id, "starter-adaptation-primary-table");
  assert.equal(gallery_primitive?._params?._object_value?._type, "xgallery");
  assert.equal(gallery_primitive?._params?._object_value?._data_source, "pot.records");
  assert.equal(gallery_primitive?._params?._object_value?._items, "pot.records");
  assert.equal(gallery_primitive?._params?._object_value?._entity, "pot");
  assert.equal(gallery_primitive?._params?._object_value?._item?._title, "$row.name");
  assert.ok(JSON.stringify(gallery_primitive?._params?._runtime_xui_types).includes("xgallery"));
  assert.equal(
    gallery_intent?._artifact_request?._primary_experience_presentation_change?._requested,
    "gallery",
  );
  assert.equal(
    gallery_intent?._artifact_request?._primary_experience_presentation_change?._matched_alias,
    "gallery",
  );
  assert.equal(
    gallery_intent?._artifact_request?._primary_experience_presentation_change?._source,
    "runtime-skill",
  );
  assert.ok(JSON.stringify(pot_main_view).includes("Add Pot"));
  assert.ok(JSON.stringify(pot_main_view).includes("Delete Pot"));
  assert.ok(JSON.stringify(pot_main_view).includes("Water Pot"));
  assert.equal(find_json_object_by_id(pot_main_view, "starter-adaptation-primary-table")._type, "table");

  const embed_engine_result = await new XVibeIntentEngine().analyze({
    _message: "show the pot list in main view",
    _runtime_context: {
      ...presentation_runtime_context,
      _runtime_assets: {
        ...presentation_runtime_context._runtime_assets,
        _current_view: pot_main_view,
      },
      _current_view: pot_main_view,
    } as any,
  });
  assert.equal(embed_engine_result._ok, true, JSON.stringify(embed_engine_result));
  assert.equal(embed_engine_result._processor, "PrimaryExperienceCompositionProcessor");
  assert.equal(embed_engine_result._intent?._reason, "deterministic_view_reference_embed");
  const embed_primitive =
    embed_engine_result._intent?._artifact_request?._steps?.[0]?._primitive;
  assert.equal(embed_primitive?._module, "xvibe");
  assert.equal(embed_primitive?._op, "apply-view-edit");
  assert.equal(embed_primitive?._params?._view_id, "main");
  assert.equal(embed_primitive?._params?._edit_action, "add-child");
  assert.equal(embed_primitive?._params?._child?._type, "xvm-view");
  assert.equal(embed_primitive?._params?._child?._view_id, "pot-list");
  assert.notEqual(JSON.stringify(embed_engine_result), "target_not_found");

  const cards_intent = await new PrimaryExperienceCompositionProcessor().analyze({
    _message: "Show my pots as cards.",
    _runtime_context: presentation_runtime_context,
  });
  assert.ok(cards_intent);
  assert.equal(cards_intent?._reason, "deterministic_primary_presentation_change");
  assert.equal(cards_intent?._artifact_request?._primary_experience_presentation_change?._component_type, "xgallery");
  assert.deepEqual(
    cards_intent?._artifact_request?._primary_experience_presentation_change?._matched_terms,
    ["card"],
  );
  assert.notEqual(cards_intent?._artifact_request?._primary_experience_presentation_change?._component_type, "xkanban");

  const cards_and_intent = await new PrimaryExperienceCompositionProcessor().analyze({
    _message: "Put the summary at the top, show the pots as cards, and keep the actions compact.",
    _runtime_context: presentation_runtime_context,
  });
  assert.ok(cards_and_intent);
  assert.equal(cards_and_intent?._reason, "deterministic_primary_presentation_change");
  assert.equal(cards_and_intent?._artifact_request?._primary_experience_presentation_change?._component_type, "xgallery");
  assert.equal(cards_and_intent?._artifact_request?._primary_experience_presentation_change?._requested, "cards");

  const simple_gallery_intent = await new PrimaryExperienceCompositionProcessor().analyze({
    _message: "Show my pots as a gallery.",
    _runtime_context: presentation_runtime_context,
  });
  assert.ok(simple_gallery_intent);
  assert.equal(simple_gallery_intent?._artifact_request?._primary_experience_presentation_change?._component_type, "xgallery");

  const compact_list_intent = await new PrimaryExperienceCompositionProcessor().analyze({
    _message: "Show my pots as a compact list.",
    _runtime_context: presentation_runtime_context,
  });
  assert.ok(compact_list_intent);
  assert.equal(compact_list_intent?._artifact_request?._primary_experience_presentation_change?._component_type, "xlist");

  const task_status_view = primary_presentation_round_trip_view("table");
  const task_status_surface = find_json_object_by_id(task_status_view, "starter-adaptation-primary-table");
  task_status_surface._entity = "task";
  task_status_surface._entity_id = "task";
  task_status_surface._data_source = "task.records";
  task_status_surface._rows = "task.records";
  task_status_surface._columns = [
    { _key: "name", _label: "Name" },
    { _key: "status", _label: "Status" },
  ];
  const task_runtime_context = {
    _app_id: "primary-presentation-task-test",
    _env: "test",
    _project_memory: starter_adaptation_memory({
      app_label: "task tracker",
      entities: [{ _id: "task", _title: "Task", _fields: ["name", "status"] }],
      views: [{ _id: "task-list", _title: "Task List" }],
      flows: [],
      patterns: ["list_or_tracker"],
      core_object_id: "task",
    }),
    _runtime_assets: {
      ...runtime_assets_for_primary_composition({
        entity_id: "task",
        view_id: "task-list",
        flow_ids: [],
        fields: ["name", "status"],
      }),
      _current_view: task_status_view,
    },
    _runtime_skills: xvibe_presentation_runtime_skills(),
    _current_view: task_status_view,
  };
  const task_board_intent = await new PrimaryExperienceCompositionProcessor().analyze({
    _message: "Show my tasks as a kanban board.",
    _runtime_context: task_runtime_context,
  });
  assert.ok(task_board_intent);
  const task_board_value =
    task_board_intent?._artifact_request?._steps?.[0]?._primitive?._params?._object_value;
  assert.equal(task_board_value?._type, "xkanban");
  assert.equal(task_board_value?._group_by, "status");

  const grouped_tasks_intent = await new PrimaryExperienceCompositionProcessor().analyze({
    _message: "Group my tasks by status.",
    _runtime_context: task_runtime_context,
  });
  assert.ok(grouped_tasks_intent);
  const grouped_tasks_value =
    grouped_tasks_intent?._artifact_request?._steps?.[0]?._primitive?._params?._object_value;
  assert.equal(grouped_tasks_value?._type, "xkanban");
  assert.equal(grouped_tasks_value?._group_by, "status");

  const fake_deck_skill = {
    _id: "xdeck",
    _title: "XDeck",
    _xtype: "xdeck",
    _type: "view-skill",
    _category: "collection-presentation",
    _aliases: ["deck", "record deck"],
    _bindings: {
      _collection: {
        _source: "_records",
        _item: "_card",
      },
    },
    _fields: {
      _records: "XData key for record collection.",
      _card: "Maps record fields into deck cards.",
      _empty_text: "Text shown when no records exist.",
    },
    _exports: {
      _xui_objects: ["xdeck"],
    },
  };
  const fake_runtime_skills = xvibe_presentation_runtime_skills();
  fake_runtime_skills._objects.push(fake_deck_skill);
  fake_runtime_skills._skills.push(fake_deck_skill);
  const fake_component_intent = await new PrimaryExperienceCompositionProcessor().analyze({
    _message: "Show my pots as a deck.",
    _runtime_context: {
      ...presentation_runtime_context,
      _runtime_skills: fake_runtime_skills,
    } as any,
  });
  assert.ok(fake_component_intent);
  const fake_component_value =
    fake_component_intent?._artifact_request?._steps?.[0]?._primitive?._params?._object_value;
  assert.equal(fake_component_value?._type, "xdeck");
  assert.equal(fake_component_value?._records, "pot.records");
  assert.equal(fake_component_value?._data_source, undefined);
  assert.equal(fake_component_value?._items, undefined);
  assert.equal(fake_component_value?._card?._title, "$row.name");

  const unsupported_presentation = await new PrimaryExperienceCompositionProcessor().analyze({
    _message: "Show my pots as a holographic constellation.",
    _runtime_context: presentation_runtime_context,
  });
  assert.ok(unsupported_presentation);
  assert.equal(unsupported_presentation?._should_mutate, false);
  assert.equal(unsupported_presentation?._reason, "E_XVIBE_PRIMARY_PRESENTATION_UNSUPPORTED");
  assert.equal(unsupported_presentation?._artifact_request?._type, "mutation-plan");
  assert.equal(unsupported_presentation?._artifact_request?._status, "planned");
  assert.equal(unsupported_presentation?._artifact_request?._can_apply, false);
  assert.equal(unsupported_presentation?._artifact_request?._steps?.length, 1);
  assert.equal(
    unsupported_presentation?._artifact_request?._steps?.[0]?._status,
    "unsupported",
  );
  assert.equal(
    unsupported_presentation?._artifact_request?._steps?.[0]?._validation_error?._details?._requested_concept,
    "holographic constellation",
  );
  assert.ok(
    unsupported_presentation?._artifact_request?._steps?.[0]?._validation_error?._details?._available_presentation_component_types?.includes("xgallery"),
  );
  assert.equal(find_json_object_by_id(pot_main_view, "starter-adaptation-primary-table")._type, "table");

  const gallery_main_view = (() => {
    const view = clone_test_json(pot_main_view);
    const surface = find_json_object_by_id(view, "starter-adaptation-primary-table");
    for (const key of Object.keys(surface)) delete surface[key];
    Object.assign(surface, {
      _id: "starter-adaptation-primary-table",
      _type: "xgallery",
      _entity: "pot",
      _entity_id: "pot",
      _data_source: "pot.records",
      _items: "pot.records",
      _item: {
        _title: "$row.name",
        _subtitle: "$row.priority",
      },
      _empty_text: "No pots yet.",
    });
    return view;
  })();
  const table_intent = await new PrimaryExperienceCompositionProcessor().analyze({
    _message: "Show my pots as a table.",
    _runtime_context: {
      ...presentation_runtime_context,
      _runtime_assets: {
        ...presentation_runtime_context._runtime_assets,
        _current_view: gallery_main_view,
      },
      _current_view: gallery_main_view,
    } as any,
  });
  assert.ok(table_intent);
  const table_value =
    table_intent?._artifact_request?._steps?.[0]?._primitive?._params?._object_value;
  assert.equal(table_value?._type, "table");
  assert.equal(table_value?._data_source, "pot.records");
  assert.equal(table_value?._rows, "pot.records");
  assert.equal(table_value?._items, undefined);
  assert.deepEqual(
    table_value?._columns?.map((column: any) => column._key),
    ["name", "priority"],
  );
  assert.ok(JSON.stringify(gallery_main_view).includes("Water Pot"));

  const summary_intent = await new PrimaryExperienceCompositionProcessor().analyze({
    _message: "Add a summary above my pot gallery showing total pots.",
    _runtime_context: {
      ...presentation_runtime_context,
      _runtime_assets: {
        ...presentation_runtime_context._runtime_assets,
        _current_view: gallery_main_view,
      },
      _current_view: gallery_main_view,
    } as any,
  });
  assert.ok(summary_intent);
  assert.equal(summary_intent?._reason, "deterministic_primary_complementary_component");
  assert.equal(summary_intent?._should_mutate, true);
  const summary_primitive = summary_intent?._artifact_request?._steps?.[0]?._primitive;
  const summary_child = summary_primitive?._params?._child;
  assert.equal(summary_primitive?._params?._edit_action, "add-child");
  assert.equal(summary_primitive?._params?._target_id, "starter-adaptation-primary-runtime-view");
  assert.equal(summary_primitive?._params?._location, "before");
  assert.equal(summary_primitive?._params?._anchor_id, "starter-adaptation-primary-table");
  assert.equal(summary_child?._type, "xstats");
  assert.equal(summary_child?._data_source, "pot.records");
  assert.equal(summary_child?._items?.[0]?._aggregate, "count");
  assert.equal(summary_child?._items?.[0]?._title, "Total Pots");
  assert.equal(find_json_object_by_id(gallery_main_view, "starter-adaptation-primary-table")._type, "xgallery");
  assert.ok(JSON.stringify(gallery_main_view).includes("Water Pot"));

  const gallery_with_stats_view = clone_test_json(gallery_main_view);
  find_json_object_by_id(gallery_with_stats_view, "starter-adaptation-primary-experience")._children.unshift({
    _id: "starter-adaptation-primary-xstats",
    _type: "xstats",
    _data_source: "pot.records",
    _items: [{ _id: "total-pots", _title: "Total Pots", _aggregate: "count" }],
  });
  const watering_timeline_intent = await new PrimaryExperienceCompositionProcessor().analyze({
    _message: "Add a watering timeline below the gallery.",
    _runtime_context: {
      ...presentation_runtime_context,
      _runtime_assets: {
        ...presentation_runtime_context._runtime_assets,
        _current_view: gallery_with_stats_view,
      },
      _current_view: gallery_with_stats_view,
    } as any,
  });
  assert.ok(watering_timeline_intent);
  assert.equal(watering_timeline_intent?._reason, "deterministic_primary_complementary_component");
  const timeline_primitive = watering_timeline_intent?._artifact_request?._steps?.[0]?._primitive;
  const timeline_child = timeline_primitive?._params?._child;
  assert.equal(timeline_primitive?._params?._edit_action, "add-child");
  assert.equal(timeline_primitive?._params?._location, "after");
  assert.equal(timeline_primitive?._params?._anchor_id, "starter-adaptation-primary-table");
  assert.equal(timeline_child?._type, "xtimeline");
  assert.equal(timeline_child?._data_source, "pot.records");
  assert.equal(timeline_child?._items, "pot.records");
  assert.equal(timeline_child?._date_field, "last-watered-at");
  assert.equal(find_json_object_by_id(gallery_with_stats_view, "starter-adaptation-primary-xstats")._type, "xstats");
  assert.equal(find_json_object_by_id(gallery_with_stats_view, "starter-adaptation-primary-table")._type, "xgallery");

  const replace_timeline_intent = await new PrimaryExperienceCompositionProcessor().analyze({
    _message: "Replace the gallery with a timeline.",
    _runtime_context: {
      ...presentation_runtime_context,
      _runtime_assets: {
        ...presentation_runtime_context._runtime_assets,
        _current_view: gallery_with_stats_view,
      },
      _current_view: gallery_with_stats_view,
    } as any,
  });
  assert.ok(replace_timeline_intent);
  assert.equal(replace_timeline_intent?._reason, "deterministic_primary_presentation_change");
  const replace_timeline_primitive = replace_timeline_intent?._artifact_request?._steps?.[0]?._primitive;
  assert.equal(replace_timeline_primitive?._params?._edit_action, "replace-object");
  assert.equal(replace_timeline_primitive?._params?._object_value?._type, "xtimeline");
  assert.equal(replace_timeline_primitive?._params?._object_value?._date_field, "last-watered-at");

  const task_embed_view = primary_presentation_round_trip_view("table");
  const task_embed_intent = await new PrimaryExperienceCompositionProcessor().analyze({
    _message: "put the task list in the main screen",
    _runtime_context: {
      _app_id: "view-reference-task-test",
      _env: "test",
      _runtime_assets: {
        ...runtime_assets_for_primary_composition({
          entity_id: "task",
          view_id: "task-list",
          flow_ids: [],
        }),
        _current_view: task_embed_view,
      },
      _runtime_skills: xvibe_presentation_runtime_skills(),
      _current_view: task_embed_view,
    } as any,
  });
  assert.ok(task_embed_intent);
  assert.equal(task_embed_intent?._reason, "deterministic_view_reference_embed");
  assert.equal(
    task_embed_intent?._artifact_request?._steps?.[0]?._primitive?._params?._child?._view_id,
    "task-list",
  );

  const customer_host_view = {
    _id: "dashboard",
    _type: "view",
    _children: [
      {
        _id: "primary-content",
        _type: "section",
        _children: [],
      },
    ],
  };
  const customer_embed_intent = await new PrimaryExperienceCompositionProcessor().analyze({
    _message: "embed customer-list in current view",
    _runtime_context: {
      _app_id: "view-reference-current-test",
      _env: "test",
      _active_view_id: "dashboard",
      _runtime_assets: {
        ...runtime_assets_for_primary_composition({
          entity_id: "customer",
          view_id: "customer-list",
          flow_ids: [],
        }),
        _views: [{ _id: "dashboard" }, { _id: "customer-list" }],
        _current_view: customer_host_view,
      },
      _runtime_skills: xvibe_presentation_runtime_skills(),
      _current_view: customer_host_view,
    } as any,
  });
  assert.ok(customer_embed_intent);
  assert.equal(customer_embed_intent?._reason, "deterministic_view_reference_embed");
  assert.equal(customer_embed_intent?._artifact_request?._steps?.[0]?._primitive?._params?._view_id, "dashboard");
  assert.equal(customer_embed_intent?._artifact_request?._steps?.[0]?._primitive?._params?._target_id, "primary-content");
  assert.equal(
    customer_embed_intent?._artifact_request?._steps?.[0]?._primitive?._params?._child?._view_id,
    "customer-list",
  );

  const already_embedded_view = clone_test_json(gallery_main_view);
  find_json_object_by_id(already_embedded_view, "starter-adaptation-primary-runtime-view")._children.push({
    _id: "embedded-pot-list-view",
    _type: "xvm-view",
    _view_id: "pot-list",
  });
  const already_embedded_intent = await new PrimaryExperienceCompositionProcessor().analyze({
    _message: "show the pot list in main view",
    _runtime_context: {
      ...presentation_runtime_context,
      _runtime_assets: {
        ...presentation_runtime_context._runtime_assets,
        _current_view: already_embedded_view,
      },
      _current_view: already_embedded_view,
    } as any,
  });
  assert.ok(already_embedded_intent);
  assert.equal(already_embedded_intent?._should_mutate, false);
  assert.equal(already_embedded_intent?._reason, "view_reference_already_embedded");
  assert.equal(already_embedded_intent?._artifact_request?._status, "completed");
  assert.equal(already_embedded_intent?._artifact_request?._steps?.length, 0);

  const unknown_view_embed = await new PrimaryExperienceCompositionProcessor().analyze({
    _message: "show the invoice list in main view",
    _runtime_context: {
      ...presentation_runtime_context,
      _runtime_assets: {
        ...presentation_runtime_context._runtime_assets,
        _current_view: gallery_main_view,
      },
      _current_view: gallery_main_view,
    } as any,
  });
  assert.ok(unknown_view_embed);
  assert.equal(unknown_view_embed?._should_mutate, false);
  assert.equal(unknown_view_embed?._reason, "E_XVIBE_VIEW_REFERENCE_NOT_FOUND");
  assert.equal(unknown_view_embed?._artifact_request?._steps?.[0]?._status, "unsupported");

  const partial_summary_intent = await new PrimaryExperienceCompositionProcessor().analyze({
    _message: "Add a summary above my pot gallery showing total pots and how many need watering.",
    _runtime_context: {
      ...presentation_runtime_context,
      _runtime_assets: {
        ...presentation_runtime_context._runtime_assets,
        _current_view: gallery_main_view,
      },
      _current_view: gallery_main_view,
    } as any,
  });
  assert.ok(partial_summary_intent);
  assert.equal(partial_summary_intent?._should_mutate, true);
  assert.deepEqual(partial_summary_intent?._warnings, ["E_XVIBE_COMPLEMENTARY_METRIC_PARTIAL"]);
  assert.equal(
    partial_summary_intent?._artifact_request?._steps?.[0]?._primitive?._params?._child?._items?.length,
    1,
  );

  const needs_watering_view = clone_test_json(gallery_main_view);
  const needs_watering_intent = await new PrimaryExperienceCompositionProcessor().analyze({
    _message: "Add a summary above my pot gallery showing total pots and how many need watering.",
    _runtime_context: {
      ...presentation_runtime_context,
      _project_memory: starter_adaptation_memory({
        app_label: "pot tracker",
        entities: [
          {
            _id: "pot",
            _title: "Pot",
            _fields: [
              { _field_id: "name", _name: "Name", _type: "String" },
              { _field_id: "needs_watering", _name: "Needs Watering", _type: "Boolean" },
            ],
          },
        ],
        views: [{ _id: "pot-list", _title: "Pot List" }],
        flows: [],
        patterns: ["list_or_tracker"],
        core_object_id: "pot",
      }),
      _runtime_assets: {
        ...presentation_runtime_context._runtime_assets,
        _current_view: needs_watering_view,
      },
      _current_view: needs_watering_view,
    } as any,
  });
  assert.ok(needs_watering_intent);
  assert.equal(needs_watering_intent?._should_mutate, true);
  const needs_watering_items =
    needs_watering_intent?._artifact_request?._steps?.[0]?._primitive?._params?._child?._items;
  assert.equal(needs_watering_items?.length, 2);
  assert.equal(needs_watering_items?.[1]?._filter?._field, "needs_watering");
  assert.equal(needs_watering_items?.[1]?._filter?._value, true);

  const task_kanban_view = primary_presentation_round_trip_view("xgallery");
  const task_surface = find_json_object_by_id(task_kanban_view, "starter-adaptation-primary-table");
  for (const key of Object.keys(task_surface)) delete task_surface[key];
  Object.assign(task_surface, {
    _id: "starter-adaptation-primary-table",
    _type: "xkanban",
    _entity: "task",
    _entity_id: "task",
    _data_source: "task.records",
    _items: "task.records",
    _item: { _title: "$row.name" },
  });
  const task_metrics_intent = await new PrimaryExperienceCompositionProcessor().analyze({
    _message: "Add metrics above my task kanban.",
    _runtime_context: {
      _app_id: "primary-complementary-kanban-test",
      _env: "test",
      _project_memory: starter_adaptation_memory({
        app_label: "task tracker",
        entities: [{ _id: "task", _title: "Task", _fields: ["name", "complete"] }],
        views: [{ _id: "task-list", _title: "Task List" }],
        flows: [],
        patterns: ["list_or_tracker"],
        core_object_id: "task",
      }),
      _runtime_assets: {
        ...runtime_assets_for_primary_composition({
          entity_id: "task",
          view_id: "task-list",
          flow_ids: [],
          fields: ["name", "complete"],
        }),
        _current_view: task_kanban_view,
      },
      _runtime_skills: xvibe_presentation_runtime_skills(),
      _current_view: task_kanban_view,
    } as any,
  });
  assert.ok(task_metrics_intent);
  assert.equal(task_metrics_intent?._reason, "deterministic_primary_complementary_component");
  assert.equal(task_metrics_intent?._artifact_request?._steps?.[0]?._primitive?._params?._child?._type, "xstats");
  assert.equal(find_json_object_by_id(task_kanban_view, "starter-adaptation-primary-table")._type, "xkanban");

  const below_summary_intent = await new PrimaryExperienceCompositionProcessor().analyze({
    _message: "Add a summary below the list.",
    _runtime_context: {
      ...presentation_runtime_context,
      _runtime_assets: {
        ...presentation_runtime_context._runtime_assets,
        _current_view: gallery_main_view,
      },
      _current_view: gallery_main_view,
    } as any,
  });
  assert.ok(below_summary_intent);
  assert.equal(
    below_summary_intent?._artifact_request?._steps?.[0]?._primitive?._params?._location,
    "after",
  );

  const unknown_complement = await new PrimaryExperienceCompositionProcessor().analyze({
    _message: "Add a sparkline above my pot gallery.",
    _runtime_context: {
      ...presentation_runtime_context,
      _runtime_assets: {
        ...presentation_runtime_context._runtime_assets,
        _current_view: gallery_main_view,
      },
      _current_view: gallery_main_view,
    } as any,
  });
  assert.ok(unknown_complement);
  assert.equal(unknown_complement?._should_mutate, false);
  assert.equal(unknown_complement?._reason, "E_XVIBE_COMPLEMENTARY_COMPONENT_UNSUPPORTED");
  assert.equal(unknown_complement?._artifact_request?._type, "mutation-plan");
  assert.equal(unknown_complement?._artifact_request?._steps?.[0]?._status, "unsupported");
  assert.ok(
    unknown_complement?._artifact_request?._steps?.[0]?._validation_error?._details?._available_complementary_component_types?.includes("xstats"),
  );

  const unresolved_metric = await new PrimaryExperienceCompositionProcessor().analyze({
    _message: "Add a summary above my pot gallery showing how many pots are overdue.",
    _runtime_context: {
      ...presentation_runtime_context,
      _runtime_assets: {
        ...presentation_runtime_context._runtime_assets,
        _current_view: gallery_main_view,
      },
      _current_view: gallery_main_view,
    } as any,
  });
  assert.ok(unresolved_metric);
  assert.equal(unresolved_metric?._should_mutate, false);
  assert.equal(unresolved_metric?._reason, "E_XVIBE_COMPLEMENTARY_METRIC_UNRESOLVED");
  assert.equal(
    JSON.stringify(unresolved_metric?._artifact_request).includes("overdue"),
    true,
  );

  const boundary_work_folder = await mkdtemp(path.join(tmpdir(), "xvibe-primary-presentation-boundary-"));
  const original_get_module = (_x as any).getModule;
  try {
    (_x as any).getModule = (name: string) => {
      if (name === "server-xvm") return { _work_folder: boundary_work_folder };
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };
    const module = new XVibeModule();
    const boundary_app_id = "primary-presentation-boundary-test";
    const boundary_env = "default";
    const boundary_conversation_id = "primary-presentation-boundary-chat";
    await (module as any)._sync_skills({
      _params: {
        _app_id: boundary_app_id,
        _env: boundary_env,
        _mode: "runtime",
        _skills: xvibe_presentation_runtime_skills(),
      },
    });
    const conversation = await (module as any)._create_conversation({
      _params: {
        _app_id: boundary_app_id,
        _env: boundary_env,
        _conversation_id: boundary_conversation_id,
      },
    });
    assert.equal(conversation._ok, true, JSON.stringify(conversation));
    const boundary_result = await (module as any)._analyze_message({
      _params: {
        _app_id: boundary_app_id,
        _env: boundary_env,
        _conversation_id: boundary_conversation_id,
        _message: "Show the pot list in the main view as a gallery instead of a table. Keep the existing main layout and actions.",
        _runtime_context: {
          _project_memory: pot_memory,
          _runtime_assets: {
            ...presentation_runtime_context._runtime_assets,
            _current_view: pot_main_view,
          },
          _current_view: pot_main_view,
        },
      },
    });
    assert.equal(boundary_result._ok, true, JSON.stringify(boundary_result));
    assert.equal(
      boundary_result._result._message._metadata._intent_processor,
      "PrimaryExperienceCompositionProcessor",
    );
    assert.equal(boundary_result._intent._artifact_type, "mutation-plan");
    assert.equal(boundary_result._intent._should_mutate, true);
    assert.equal(boundary_result._intent._artifact_request._type, "mutation-plan");
    assert.equal(boundary_result._intent._artifact_request._steps.length > 0, true);
    assert.equal(
      boundary_result._result._message._intent._artifact_request._steps.length,
      boundary_result._intent._artifact_request._steps.length,
    );
    assert.equal(
      boundary_result._intent._artifact_request._steps[0]._primitive._params._object_value._type,
      "xgallery",
    );

    const unsupported_boundary = await (module as any)._analyze_message({
      _params: {
        _app_id: boundary_app_id,
        _env: boundary_env,
        _conversation_id: boundary_conversation_id,
        _message: "Show my pots as a holographic constellation.",
        _runtime_context: {
          _project_memory: pot_memory,
          _runtime_assets: {
            ...presentation_runtime_context._runtime_assets,
            _current_view: pot_main_view,
          },
          _current_view: pot_main_view,
        },
      },
    });
    assert.equal(unsupported_boundary._ok, true, JSON.stringify(unsupported_boundary));
    assert.equal(
      unsupported_boundary._intent._reason,
      "E_XVIBE_PRIMARY_PRESENTATION_UNSUPPORTED",
    );
    assert.equal(
      unsupported_boundary._result._message._intent._artifact_request._steps.length,
      1,
    );
    assert.equal(
      unsupported_boundary._result._message._intent._artifact_request._steps[0]._status,
      "unsupported",
    );
  } finally {
    (_x as any).getModule = original_get_module;
    await rm(boundary_work_folder, { recursive: true, force: true });
  }

  const list_starter_plan = build_primary_experience_composition_plan({
    _app_id: "primary-composition-list-starter-type-repair",
    _env: "test",
    _project_memory: shopping_memory,
    _runtime_assets: runtime_assets_for_primary_composition({
      entity_id: "shopping_item",
      view_id: "shopping_list",
      flow_ids: ["add_shopping_item", "edit_shopping_item", "delete_shopping_item", "mark_purchased"],
    }),
    _current_view: starter_list_view(),
    _starter_adaptation: {
      _starter_metadata: starter_metadata_for_id("list"),
      _target_view_id: "main",
    },
  });
  assert.equal(list_starter_plan._ok, true, JSON.stringify(list_starter_plan));
  if (!list_starter_plan._ok || list_starter_plan._status !== "composing") {
    throw new Error("expected list starter composition plan");
  }
  assert.equal(list_starter_plan._operation._params._target_id, "list-starter-shell");
  assert.equal(find_json_object_by_id(list_starter_plan._operation._params._object_value, "list-starter-search")._type, "input");
  assert.equal(find_json_object_by_id(list_starter_plan._operation._params._object_value, "list-starter-theme-select")._type, "select");
  const list_starter_types = collect_json_xui_types(list_starter_plan._operation._params._object_value);
  assert.equal(list_starter_types.has("search"), false);
  assert.equal(list_starter_types.has("xselect"), false);

  const unsupported_list_view = starter_list_view();
  find_json_object_by_id(unsupported_list_view, "list-starter-primary-content")._children.push({
    _id: "list-starter-unknown-panel",
    _type: "unknown-primary-panel",
  });
  const unsupported_list_plan = build_primary_experience_composition_plan({
    _app_id: "primary-composition-list-starter-unknown-type",
    _env: "test",
    _project_memory: shopping_memory,
    _runtime_assets: runtime_assets_for_primary_composition({
      entity_id: "shopping_item",
      view_id: "shopping_list",
      flow_ids: ["add_shopping_item", "edit_shopping_item", "delete_shopping_item", "mark_purchased"],
    }),
    _current_view: unsupported_list_view,
    _starter_adaptation: {
      _starter_metadata: starter_metadata_for_id("list"),
      _target_view_id: "main",
    },
  });
  assert.equal(unsupported_list_plan._ok, false);
  if (unsupported_list_plan._ok) throw new Error("expected unsupported primary type failure");
  assert.equal(unsupported_list_plan._code, "E_XVIBE_PRIMARY_EXPERIENCE_UNSUPPORTED_XUI_TYPE");
  assert.equal(unsupported_list_plan._details?._unsupported_types?.[0]?._id, "list-starter-unknown-panel");
  assert.equal(unsupported_list_plan._details?._unsupported_types?.[0]?._type, "unknown-primary-panel");

  const canonical_runtime_plan = build_primary_experience_composition_plan({
    _app_id: "primary-composition-canonical-flow-test",
    _env: "test",
    _project_memory: shopping_memory,
    _runtime_assets: runtime_assets_for_primary_composition({
      entity_id: "shopping_item",
      view_id: "shopping_list",
      flow_ids: ["create-shopping_item", "update-shopping_item", "delete-shopping_item", "mark_purchased"],
    }),
    _current_view: starter_dashboard_view({ adapted: true }),
    _starter_adaptation: recommendation._action._starter_adaptation,
  });
  assert.equal(canonical_runtime_plan._ok, true);
  if (!canonical_runtime_plan._ok || canonical_runtime_plan._status !== "composing") {
    throw new Error("expected canonical runtime composition plan");
  }
  const canonical_inserted = find_json_object_by_id(
    canonical_runtime_plan._operation._params._object_value,
    "starter-adaptation-primary-experience",
  );
  assert.ok(canonical_inserted);
  assert.ok(collect_flow_refs(canonical_inserted).includes("create-shopping_item"));
  assert.equal(collect_flow_refs(canonical_inserted).includes("add_shopping_item"), false);

  const calories_memory = starter_adaptation_memory({
    app_label: "calorie tracker",
    entities: [
      { _id: "meal", _title: "Meal", _fields: ["name", "time", "status"] },
      { _id: "food_photo", _title: "Food Photo", _fields: ["image", "meal", "status"] },
      { _id: "calorie_entry", _title: "Calorie Entry", _fields: ["food", "calories", "logged_at", "status"] },
    ],
    views: [
      { _id: "dashboard", _title: "Dashboard", _purpose: "Nutrition overview" },
      { _id: "meal-log", _title: "Meal Log", _purpose: "List meals" },
      { _id: "calorie_tracker", _title: "Calorie Tracker", _purpose: "Review calorie entries" },
    ],
    flows: [
      { _id: "log_meal", _title: "Log Meal", _purpose: "Create a meal record", _entity_id: "meal" },
      { _id: "log_calorie_entry", _title: "Log Calories", _purpose: "Create a calorie entry", _entity_id: "calorie_entry" },
      { _id: "edit_calorie_entry", _title: "Edit Calories", _purpose: "Update a calorie entry", _entity_id: "calorie_entry" },
      { _id: "delete_calorie_entry", _title: "Delete Calories", _purpose: "Delete a calorie entry", _entity_id: "calorie_entry" },
      { _id: "review_calorie_entry", _title: "Review Calories", _purpose: "Mark a calorie entry reviewed", _entity_id: "calorie_entry" },
    ],
    patterns: ["list_or_tracker"],
    lifecycle_states: ["logged", "reviewed"],
    core_object_id: "calorie_entry",
  });
  const calories_assets = runtime_assets_for_primary_composition({
    entity_id: "calorie_entry",
    view_id: "calorie_tracker",
    flow_ids: [
      "create-calorie_entry",
      "update-calorie_entry",
      "delete-calorie_entry",
      "log_calorie_entry",
      "review_calorie_entry",
    ],
    fields: ["food", "calories", "logged_at", "status"],
    extra_entity_ids: ["meal", "food_photo"],
    extra_view_ids: ["dashboard", "meal-log"],
  });
  const calories_plan = build_primary_experience_composition_plan({
    _app_id: "primary-composition-calories-test",
    _env: "test",
    _project_memory: calories_memory,
    _runtime_assets: calories_assets,
    _current_view: starter_dashboard_view({ adapted: true }),
    _starter_adaptation: shopping_starter_recommendation(calories_memory)._action._starter_adaptation,
  });
  assert.equal(calories_plan._ok, true, JSON.stringify(calories_plan));
  if (!calories_plan._ok || calories_plan._status !== "composing") {
    throw new Error("expected calorie tracker primary composition plan");
  }
  assert.equal(calories_plan._runtime_dependencies._entity_id, "calorie_entry");
  assert.equal(calories_plan._runtime_dependencies._view_id, "calorie_tracker");
  assert.equal(calories_plan._runtime_dependencies._create_view_id, "create-calorie_entry");
  const calories_inserted = find_json_object_by_id(
    calories_plan._operation._params._object_value,
    "starter-adaptation-primary-experience",
  );
  assert.ok(calories_inserted);
  assert.equal(calories_inserted._entity_id, "calorie_entry");
  assert.equal(calories_inserted._view_id, "calorie_tracker");
  assert.equal(collect_flow_refs(calories_inserted).includes("log_meal"), false);
  assert.ok(collect_flow_refs(calories_inserted).includes("log_calorie_entry"));
  assert.ok(collect_flow_refs(calories_inserted).includes("update-calorie_entry"));
  assert.ok(collect_flow_refs(calories_inserted).includes("delete-calorie_entry"));
  assert.ok(collect_flow_refs(calories_inserted).includes("review_calorie_entry"));
  const calories_add = find_json_object(calories_inserted, (node) =>
    node?._xvibe_action?._kind === "add"
  );
  assert.ok(calories_add);
  assert.equal(calories_add._xvibe_action._flow_id, "log_calorie_entry");
  assert.equal(calories_add._on?.click?._params?._to, "create-calorie_entry");
  assert.ok(find_json_object(calories_inserted, (node) => node?._xvibe_action?._kind === "edit"));
  assert.ok(find_json_object(calories_inserted, (node) => node?._xvibe_action?._kind === "delete"));
  const calories_composed_view = starter_dashboard_view({ adapted: true });
  const calories_target = find_json_object_by_id(calories_composed_view, calories_plan._operation._params._target_id);
  for (const key of Object.keys(calories_target)) delete calories_target[key];
  Object.assign(calories_target, clone_test_json(calories_plan._operation._params._object_value));
  const calories_completion = verify_primary_experience_operational_completion({
    _project_memory: calories_memory,
    _runtime_assets: {
      ...calories_assets,
      _current_view: calories_composed_view,
    },
    _current_view: calories_composed_view,
  });
  assert.equal(calories_completion._complete, true, JSON.stringify(calories_completion));

  const legacy_memory = starter_adaptation_memory({
    app_label: "legacy meal list",
    entities: [
      { _id: "meal", _title: "Meal", _fields: ["name", "status"] },
      { _id: "calorie_entry", _title: "Calorie Entry", _fields: ["food", "calories", "status"] },
    ],
    views: [{ _id: "meal-list", _title: "Meal List" }],
    flows: [
      { _id: "create-meal", _title: "Create Meal" },
      { _id: "update-meal", _title: "Update Meal" },
      { _id: "delete-meal", _title: "Delete Meal" },
    ],
    patterns: ["list_or_tracker"],
  });
  delete legacy_memory._semantic_generation_plan._semantic_traits._core_objects;
  delete legacy_memory._semantic_generation_plan._semantic_context._core_objects;
  delete legacy_memory._confirmed_initial_plan._semantic_traits._core_objects;
  const legacy_plan = build_primary_experience_composition_plan({
    _app_id: "primary-composition-legacy-core-fallback",
    _env: "test",
    _project_memory: legacy_memory,
    _runtime_assets: runtime_assets_for_primary_composition({
      entity_id: "meal",
      view_id: "meal-list",
      flow_ids: ["create-meal", "update-meal", "delete-meal"],
    }),
    _current_view: starter_dashboard_view({ adapted: true }),
    _starter_adaptation: shopping_starter_recommendation(legacy_memory)._action._starter_adaptation,
  });
  assert.equal(legacy_plan._ok, true, JSON.stringify(legacy_plan));
  if (!legacy_plan._ok || legacy_plan._status !== "composing") {
    throw new Error("expected legacy primary composition plan");
  }
  assert.equal(legacy_plan._runtime_dependencies._entity_id, "meal");

  const composed_view = starter_dashboard_view({ adapted: true });
  const applied_shopping_plan = shopping_plan as any;
  const composed_target = find_json_object_by_id(composed_view, applied_shopping_plan._operation._params._target_id);
  for (const key of Object.keys(composed_target)) delete composed_target[key];
  Object.assign(composed_target, clone_test_json(applied_shopping_plan._operation._params._object_value));
  const retry = build_primary_experience_composition_plan({
    _app_id: "primary-composition-retry-test",
    _env: "test",
    _project_memory: shopping_memory,
    _runtime_assets: runtime_assets_for_primary_composition({
      entity_id: "shopping_item",
      view_id: "shopping_list",
      flow_ids: ["add_shopping_item", "edit_shopping_item", "delete_shopping_item", "mark_purchased"],
    }),
    _current_view: composed_view,
    _starter_adaptation: recommendation._action._starter_adaptation,
  });
  assert.equal(retry._ok, true);
  assert.equal(retry._status, "completed");
  assert.equal(find_json_objects_by_id(composed_view, "starter-adaptation-primary-experience").length, 1);

  const crm_memory = starter_adaptation_memory({
    app_label: "CRM",
    entities: [{ _id: "customer", _title: "Customer", _fields: ["name", "email", "status"] }],
    views: [{ _id: "customers", _title: "Customers" }],
    flows: [
      { _id: "add_customer", _title: "Add Customer" },
      { _id: "edit_customer", _title: "Edit Customer" },
      { _id: "delete_customer", _title: "Delete Customer" },
      { _id: "archive_customer", _title: "Archive Customer" },
    ],
    patterns: ["crud_or_record_management"],
    lifecycle_states: ["active", "archived"],
  });
  assert_primary_composition_surface({
    plan: build_primary_experience_composition_plan({
      _app_id: "primary-composition-crm-test",
      _env: "test",
      _project_memory: crm_memory,
      _runtime_assets: runtime_assets_for_primary_composition({
        entity_id: "customer",
        view_id: "customers",
        flow_ids: ["add_customer", "edit_customer", "delete_customer", "archive_customer"],
      }),
      _current_view: starter_dashboard_view({ adapted: true }),
      _starter_adaptation: shopping_starter_recommendation(crm_memory)._action._starter_adaptation,
    }),
    entity_id: "customer",
    view_id: "customers",
    pattern: "crud_or_record_management",
    lifecycle_completed: "archived",
    flow_ids: ["add_customer", "edit_customer", "delete_customer", "archive_customer"],
    empty_text: /No customers yet/iu,
    primary_action_text: /Add Customer/iu,
  });

  const scheduler_memory = starter_adaptation_memory({
    app_label: "appointment scheduler",
    entities: [{ _id: "appointment", _title: "Appointment", _fields: ["title", "start_time", "status"] }],
    views: [{ _id: "appointments", _title: "Appointments" }],
    flows: [
      { _id: "add_appointment", _title: "Add Appointment" },
      { _id: "edit_appointment", _title: "Edit Appointment" },
      { _id: "delete_appointment", _title: "Delete Appointment" },
      { _id: "cancel_appointment", _title: "Cancel Appointment" },
    ],
    patterns: ["scheduling"],
    lifecycle_states: ["scheduled", "cancelled"],
  });
  assert_primary_composition_surface({
    plan: build_primary_experience_composition_plan({
      _app_id: "primary-composition-scheduler-test",
      _env: "test",
      _project_memory: scheduler_memory,
      _runtime_assets: runtime_assets_for_primary_composition({
        entity_id: "appointment",
        view_id: "appointments",
        flow_ids: ["add_appointment", "edit_appointment", "delete_appointment", "cancel_appointment"],
      }),
      _current_view: starter_dashboard_view({ adapted: true }),
      _starter_adaptation: shopping_starter_recommendation(scheduler_memory)._action._starter_adaptation,
    }),
    entity_id: "appointment",
    view_id: "appointments",
    pattern: "scheduling",
    lifecycle_completed: "cancelled",
    flow_ids: ["add_appointment", "edit_appointment", "delete_appointment", "cancel_appointment"],
    empty_text: /No appointments yet/iu,
    primary_action_text: /Add Appointment/iu,
  });

  const task_memory = starter_adaptation_memory({
    app_label: "to-do list",
    entities: [{ _id: "task", _title: "Task", _fields: ["title", "status"] }],
    views: [{ _id: "task-list", _title: "To-do List" }],
    flows: [
      { _id: "add_task", _title: "Add Task" },
      { _id: "edit_task", _title: "Edit Task" },
      { _id: "delete_task", _title: "Delete Task" },
      { _id: "complete_task", _title: "Complete Task" },
      { _id: "uncomplete_task", _title: "Uncomplete Task" },
    ],
    patterns: ["list_or_tracker"],
    lifecycle_states: ["active", "completed"],
  });
  assert_primary_composition_surface({
    plan: build_primary_experience_composition_plan({
      _app_id: "primary-composition-task-test",
      _env: "test",
      _project_memory: task_memory,
      _runtime_assets: runtime_assets_for_primary_composition({
        entity_id: "task",
        view_id: "task-list",
        flow_ids: ["add_task", "edit_task", "delete_task", "complete_task", "uncomplete_task"],
      }),
      _current_view: starter_dashboard_view({ adapted: true }),
      _starter_adaptation: shopping_starter_recommendation(task_memory)._action._starter_adaptation,
    }),
    entity_id: "task",
    view_id: "task-list",
    pattern: "list_or_tracker",
    lifecycle_completed: "completed",
    flow_ids: ["add_task", "edit_task", "delete_task", "complete_task", "uncomplete_task"],
    empty_text: /No tasks yet/iu,
    primary_action_text: /Add Task/iu,
  });

  const packing_memory = starter_adaptation_memory({
    app_label: "packing list",
    entities: [{ _id: "packing_item", _title: "Packing Item", _fields: ["name", "status"] }],
    views: [{ _id: "packing_item-list", _title: "Packing List" }],
    flows: [
      { _id: "create-packing_item", _title: "Create Packing Item" },
      { _id: "mark_packed", _title: "Mark Packed" },
    ],
    patterns: ["list_or_tracker"],
    lifecycle_states: ["needed", "packed"],
  });
  assert_primary_composition_surface({
    plan: build_primary_experience_composition_plan({
      _app_id: "primary-composition-packing-test",
      _env: "test",
      _project_memory: packing_memory,
      _runtime_assets: runtime_assets_for_primary_composition({
        entity_id: "packing_item",
        view_id: "packing_item-list",
        flow_ids: ["create-packing_item", "mark_packed"],
      }),
      _current_view: starter_dashboard_view({ adapted: true }),
      _starter_adaptation: shopping_starter_recommendation(packing_memory)._action._starter_adaptation,
    }),
    entity_id: "packing_item",
    view_id: "packing_item-list",
    pattern: "list_or_tracker",
    lifecycle_completed: "packed",
    flow_ids: ["create-packing_item", "mark_packed"],
    empty_text: /No packing items yet/iu,
    primary_action_text: /Add Item/iu,
  });

  const history_starter = {
    ...starter_metadata_for_id("dashboard"),
    _adaptation_targets: {
      ...starter_metadata_for_id("dashboard")!._adaptation_targets,
      _history_region_object_ids: ["dashboard-secondary-grid"],
    },
  };
  const separate_history_memory = starter_adaptation_memory({
    app_label: "packing list",
    entities: [{ _id: "packing_item", _title: "Packing Item", _fields: ["name", "status"] }],
    views: [
      { _id: "packing_item-list", _title: "Packing List" },
      { _id: "packing_history", _title: "Packing History" },
    ],
    flows: [{ _id: "create-packing_item", _title: "Create Packing Item" }],
    patterns: ["list_or_tracker"],
    lifecycle_states: ["needed", "packed"],
  });
  const separate_history_plan = build_primary_experience_composition_plan({
    _app_id: "primary-composition-history-test",
    _env: "test",
    _project_memory: separate_history_memory,
    _runtime_assets: runtime_assets_for_primary_composition({
      entity_id: "packing_item",
      view_id: "packing_item-list",
      flow_ids: ["create-packing_item"],
    }),
    _current_view: starter_dashboard_view(),
    _starter_adaptation: {
      _starter_metadata: history_starter,
      _target_view_id: "main",
    },
  });
  assert.equal(separate_history_plan._ok, true);
  if (!separate_history_plan._ok || separate_history_plan._status !== "composing") {
    throw new Error("expected separate history composition plan");
  }
  assert.ok(find_json_object_by_id(separate_history_plan._operation._params._object_value, "dashboard-secondary-grid"));

  const alias_plan = build_primary_experience_composition_plan({
    _app_id: "primary-composition-alias-test",
    _env: "test",
    _project_memory: starter_adaptation_memory({
      app_label: "personal shopping list",
      entities: [{ _id: "shopping_items", _title: "Shopping Items", _fields: ["name", "status"] }],
      views: [{ _id: "shopping item management", _title: "Shopping Item Management" }],
      flows: [
        { _id: "create_shopping_items", _title: "Create Shopping Item" },
        { _id: "delete_shopping_items", _title: "Delete Shopping Item" },
      ],
      patterns: ["crud_or_record_management"],
      lifecycle_states: ["needed", "purchased"],
    }),
    _runtime_assets: {
      ...starter_runtime_assets("dashboard"),
      _views: [{ _id: "main" }, { _id: "shopping_item-list" }, { _id: "create-shopping_item" }],
      _entities: [{ _id: "shopping-item" }],
      _flows: [{ _id: "create-shopping_item" }, { _id: "delete-shopping_item" }],
      _referenced_views: [
        {
          _view_id: "shopping_item-list",
          _view: {
            _id: "shopping_item-list",
            _type: "view",
            _on_mount: {
              _module: "entity-client",
              _op: "find",
              _params: {
                _entity: "shopping_item",
                _filter: {},
                _output: "shopping_item.records",
              },
            },
            _children: [
              {
                _id: "shopping_item-list-table",
                _type: "table",
                _entity: "shopping_item",
                _data_source: "shopping_item.records",
                _columns: [
                  { _key: "name", _label: "Name" },
                  { _key: "status", _label: "Status" },
                ],
              },
            ],
          },
        },
      ],
    },
    _current_view: starter_dashboard_view({ adapted: true }),
    _starter_adaptation: shopping_starter_recommendation(shopping_memory)._action._starter_adaptation,
  });
  assert.equal(alias_plan._ok, true);
  if (!alias_plan._ok || alias_plan._status !== "composing") {
    throw new Error("expected alias primary composition plan");
  }
  assert.equal(alias_plan._runtime_dependencies._entity_id, "shopping_item");
  assert.equal(alias_plan._runtime_dependencies._view_id, "shopping_item-list");
  assert.ok(alias_plan._runtime_dependencies._flow_ids.includes("create-shopping_item"));
  assert.ok(alias_plan._runtime_dependencies._flow_ids.includes("delete-shopping_item"));
  assert.equal(alias_plan._primary_experience._entity_id, "shopping_item");
  assert.equal(alias_plan._primary_experience._xvibe_primary_experience?._entity_id, "shopping_item");
  assert.equal(collect_flow_refs(alias_plan._primary_experience).includes("create_shopping_items"), false);
  assert.equal(collect_flow_refs(alias_plan._primary_experience).includes("delete_shopping_items"), false);

  const unresolved_lifecycle_plan = build_primary_experience_composition_plan({
    _app_id: "primary-composition-unresolved-flow-test",
    _env: "test",
    _project_memory: shopping_memory,
    _runtime_assets: runtime_assets_for_primary_composition({
      entity_id: "shopping_item",
      view_id: "shopping_list",
      flow_ids: ["create-shopping_item", "update-shopping_item", "delete-shopping_item"],
    }),
    _current_view: starter_dashboard_view({ adapted: true }),
    _starter_adaptation: recommendation._action._starter_adaptation,
  });
  assert.equal(unresolved_lifecycle_plan._ok, false);
  if (unresolved_lifecycle_plan._ok) {
    throw new Error("expected unresolved lifecycle flow failure");
  }
  assert.equal(unresolved_lifecycle_plan._code, "E_XVIBE_PRIMARY_EXPERIENCE_REFERENCE_UNRESOLVED");
  assert.deepEqual(unresolved_lifecycle_plan._details?._unresolved_flow_ids, ["mark_purchased"]);
}

async function assert_primary_experience_renderability_regressions(): Promise<void> {
  const memory = starter_adaptation_memory({
    app_label: "personal shopping list",
    entities: [{ _id: "shopping_item", _title: "Shopping Item", _fields: ["name", "quantity", "status"] }],
    views: [{ _id: "shopping_item-list", _title: "Shopping List" }],
    flows: [
      { _id: "create-shopping_item", _title: "Create Shopping Item" },
      { _id: "update-shopping_item", _title: "Update Shopping Item" },
      { _id: "delete-shopping_item", _title: "Delete Shopping Item" },
      { _id: "mark_purchased", _title: "Mark Purchased" },
    ],
    patterns: ["list_or_tracker"],
    lifecycle_states: ["needed", "purchased"],
  });
  const assets = runtime_assets_for_primary_composition({
    entity_id: "shopping_item",
    view_id: "shopping_item-list",
    flow_ids: ["create-shopping_item", "update-shopping_item", "delete-shopping_item", "mark_purchased"],
    fields: ["name", "quantity", "status"],
  });
  const plan = build_primary_experience_composition_plan({
    _app_id: "primary-renderability-regression",
    _env: "test",
    _project_memory: memory,
    _runtime_assets: assets,
    _current_view: starter_dashboard_view({ adapted: true }),
    _starter_adaptation: shopping_starter_recommendation(memory)._action._starter_adaptation,
  });
  assert.equal(plan._ok, true, JSON.stringify(plan));
  if (!plan._ok || plan._status !== "composing") throw new Error("expected composing plan");
  const composed_view = starter_dashboard_view({ adapted: true });
  Object.assign(
    find_json_object_by_id(composed_view, plan._operation._params._target_id),
    clone_test_json(plan._operation._params._object_value),
  );
  const valid = validate_primary_experience_renderability({
    _view: composed_view,
    _runtime_assets: assets,
    _primary_experience_id: "starter-adaptation-primary-experience",
    _content_container_id: "dashboard-main-scroll",
  });
  assert.equal(valid._ok, true, JSON.stringify(valid));

  const nested_unknown_type_view = clone_test_json(composed_view);
  find_json_object_by_id(nested_unknown_type_view, "starter-adaptation-primary-experience")._children.push({
    _id: "primary-unsupported-wrapper",
    _type: "section",
    _children: [
      {
        _id: "primary-unsupported-nested",
        _type: "made-up-panel",
      },
    ],
  });
  const nested_unknown_validation = validate_primary_experience_renderability({
    _view: nested_unknown_type_view,
    _runtime_assets: assets,
    _primary_experience_id: "starter-adaptation-primary-experience",
    _content_container_id: "dashboard-main-scroll",
  });
  assert.equal(nested_unknown_validation._ok, false);
  assert.equal(nested_unknown_validation._code, "E_XVIBE_PRIMARY_EXPERIENCE_UNSUPPORTED_XUI_TYPE");
  assert.equal(nested_unknown_validation._details?._unsupported_types?.[0]?._id, "primary-unsupported-nested");
  assert.equal(nested_unknown_validation._details?._unsupported_types?.[0]?._type, "made-up-panel");

  const invalid_xvm_view = clone_test_json(composed_view);
  find_json_object_by_id(invalid_xvm_view, "starter-adaptation-primary-runtime-view")._type = "xvm-view";
  const invalid_xvm_validation = validate_primary_experience_renderability({
    _view: invalid_xvm_view,
    _runtime_assets: assets,
    _primary_experience_id: "starter-adaptation-primary-experience",
    _content_container_id: "dashboard-main-scroll",
  });
  assert.equal(invalid_xvm_validation._ok, false);
  assert.equal(invalid_xvm_validation._code, "E_XVIBE_PRIMARY_EXPERIENCE_UNSUPPORTED_XUI_TYPE");

  const duplicate_view = clone_test_json(composed_view);
  find_json_object_by_id(duplicate_view, "starter-adaptation-primary-table")._id = "starter-adaptation-primary-actions";
  const duplicate_validation = validate_primary_experience_renderability({
    _view: duplicate_view,
    _runtime_assets: assets,
    _primary_experience_id: "starter-adaptation-primary-experience",
    _content_container_id: "dashboard-main-scroll",
  });
  assert.equal(duplicate_validation._ok, false);
  assert.equal(duplicate_validation._code, "E_XVIBE_PRIMARY_EXPERIENCE_DUPLICATE_OBJECT_ID");

  const nested_root_view = clone_test_json(composed_view);
  find_json_object_by_id(nested_root_view, "starter-adaptation-primary-runtime-view")._children = [
    {
      _id: "shopping_item-list",
      _type: "view",
      _children: [],
    },
  ];
  const nested_root_validation = validate_primary_experience_renderability({
    _view: nested_root_view,
    _runtime_assets: assets,
    _primary_experience_id: "starter-adaptation-primary-experience",
    _content_container_id: "dashboard-main-scroll",
  });
  assert.equal(nested_root_validation._ok, false);
  assert.equal(nested_root_validation._code, "E_XVIBE_PRIMARY_EXPERIENCE_NESTED_ROOT_VIEW");

  const old_blank_view = clone_test_json(composed_view);
  find_json_object_by_id(old_blank_view, "starter-adaptation-primary-runtime-view")._type = "xvm-view";
  const repair_plan = build_primary_experience_composition_plan({
    _app_id: "primary-renderability-repair",
    _env: "test",
    _project_memory: memory,
    _runtime_assets: assets,
    _current_view: old_blank_view,
    _starter_adaptation: shopping_starter_recommendation(memory)._action._starter_adaptation,
  });
  assert.equal(repair_plan._ok, true, JSON.stringify(repair_plan));
  if (!repair_plan._ok || repair_plan._status !== "composing") throw new Error("expected repair composition plan");
  const repaired = repair_plan._operation._params._object_value;
  assert.equal(find_json_objects_by_id(repaired, "starter-adaptation-primary-experience").length, 1);
  assert.equal(find_json_object_by_id(repaired, "starter-adaptation-primary-runtime-view")._type, "section");
  assert.equal(find_json_object_by_id(repaired, "starter-adaptation-primary-table")._data_source, "shopping_item.records");
}

async function assert_primary_experience_post_persist_rollback(): Promise<void> {
  const original_execute = (_x as any).execute;
  const original_get_module = (_x as any).getModule;
  const app_id = "primary-post-persist-rollback";
  const env = "test";
  const memory = starter_adaptation_memory({
    app_label: "personal shopping list",
    entities: [{ _id: "shopping_item", _title: "Shopping Item", _fields: ["name", "status"] }],
    views: [{ _id: "shopping_item-list", _title: "Shopping List" }],
    flows: [
      { _id: "create-shopping_item", _title: "Create Shopping Item" },
      { _id: "update-shopping_item", _title: "Update Shopping Item" },
      { _id: "delete-shopping_item", _title: "Delete Shopping Item" },
      { _id: "mark_purchased", _title: "Mark Purchased" },
    ],
    patterns: ["list_or_tracker"],
    lifecycle_states: ["needed", "purchased"],
  });
  const starter = starter_metadata_for_id("dashboard");
  const original_main = starter_dashboard_view({ adapted: true });
  let persisted_main = clone_test_json(original_main);
  let main_push_count = 0;
  const generated_list_view = runtime_assets_for_primary_composition({
    entity_id: "shopping_item",
    view_id: "shopping_item-list",
    flow_ids: ["create-shopping_item", "update-shopping_item", "delete-shopping_item", "mark_purchased"],
  })._referenced_views[0]._view;
  try {
    (_x as any).getModule = (name: string) =>
      name === "server-xvm"
        ? { _name: "server-xvm" }
        : typeof original_get_module === "function"
          ? original_get_module.call(_x, name)
          : undefined;
    (_x as any).execute = async (cmd: any) => {
      if (cmd?._module === "xvibe" && cmd?._op === "apply-view-edit") {
        return (module as any)._apply_view_edit(cmd);
      }
      if (cmd?._module !== "server-xvm") {
        throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
      }
      if (cmd._op === "get-project-memory") return { _ok: true, _result: { _memory: memory } };
      if (cmd._op === "get_app") {
        return {
          _ok: true,
          _result: {
            _id: app_id,
            _view_ids: ["main", "shopping_item-list", "create-shopping_item"],
            _flow_ids: ["create-shopping_item", "update-shopping_item", "delete-shopping_item", "mark_purchased"],
            _entity_ids: ["shopping_item"],
            _meta: { _entry_view_id: "main", _starter_id: "dashboard", _starter: starter },
          },
        };
      }
      if (cmd._op === "list_views") {
        return { _ok: true, _result: { _views: ["main", "shopping_item-list", "create-shopping_item"].map((_id) => ({ _id })) } };
      }
      if (cmd._op === "list_entities") return { _ok: true, _result: { _entities: [{ _id: "shopping_item" }] } };
      if (cmd._op === "list_flows") {
        return {
          _ok: true,
          _result: {
            _flows: ["create-shopping_item", "update-shopping_item", "delete-shopping_item", "mark_purchased"].map((_id) => ({ _id })),
          },
        };
      }
      if (cmd._op === "get_view") {
        const view_id = cmd._params?._view_id;
        if (view_id === "main") return { _ok: true, _result: { _view: clone_test_json(persisted_main) } };
        if (view_id === "shopping_item-list") return { _ok: true, _result: { _view: clone_test_json(generated_list_view) } };
        if (view_id === "create-shopping_item") return { _ok: true, _result: { _view: { _id: "create-shopping_item", _type: "view", _children: [] } } };
      }
      if (cmd._op === "push_update") {
        if (cmd._params?._view?._id === "main") {
          main_push_count += 1;
          if (main_push_count === 1) {
            persisted_main = clone_test_json(cmd._params._view);
            find_json_object_by_id(persisted_main, "starter-adaptation-primary-runtime-view")._type = "xvm-view";
          } else {
            persisted_main = clone_test_json(cmd._params._view);
          }
        }
        return { _ok: true, _result: { _view: cmd._params?._view } };
      }
      if (cmd._op === "patch-project-memory") return { _ok: true, _result: { _memory: memory } };
      return { _ok: false, _error: "unexpected" };
    };
    const module = new XVibeModule();
    const result = await (module as any)._compose_primary_experience({
      _params: {
        _app_id: app_id,
        _env: env,
        _role: "compose-and-verify-primary-experience",
      },
    });
    assert.equal(result._ok, false, JSON.stringify(result));
    assert.equal(result._primary_experience_composition._stage, "verification", JSON.stringify(result));
    assert.equal(result._primary_experience_composition._details._rolled_back, true);
    assert.equal(
      result._primary_experience_composition._details._operational_completion._reason,
      "primary_experience_not_renderable",
    );
    assert.equal(
      result._primary_experience_composition._details._renderability._code,
      "E_XVIBE_PRIMARY_EXPERIENCE_UNSUPPORTED_XUI_TYPE",
    );
    assert.equal(main_push_count, 2);
    assert.deepEqual(persisted_main, original_main);
  } finally {
    (_x as any).execute = original_execute;
    (_x as any).getModule = original_get_module;
  }
}

async function assert_starter_adaptation_processor_deterministic_route(): Promise<void> {
  const original_execute = (_x as any).execute;
  const original_get_module = (_x as any).getModule;
  const memory = starter_adaptation_memory({
    app_label: "personal shopping list",
    entities: [{ _id: "shopping_item", _title: "Shopping Item" }],
    views: [{ _id: "shopping_list", _title: "Shopping List" }],
    flows: [{ _id: "mark_purchased", _title: "Mark Purchased" }],
  });
  const recommendation = shopping_starter_recommendation(memory);
  (recommendation._action as any)._artifact_request =
    stale_root_starter_mutation_plan("starter-execution-test", "test");
  let semantic_called = false;
  const engine = new XVibeIntentEngine({
    _semantic_generate_json: async () => {
      semantic_called = true;
      throw new Error("E_XAI_PROMPT_TOO_LARGE");
    },
  });
  try {
    (_x as any).getModule = (name: string) => {
      if (name === "server-xvm") return { _work_folder: "/tmp/xvibe-starter-processor" };
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };
    (_x as any).execute = async (cmd: any) => {
      if (cmd?._module === "server-xvm" && cmd?._op === "get-project-memory") {
        return { _ok: true, _result: { _memory: memory } };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "get_app") {
        return {
          _ok: true,
          _result: starter_runtime_app_result("dashboard"),
        };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "get_view") {
        return { _ok: true, _result: { _view: starter_dashboard_view() } };
      }
      throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
    };
    const result = await engine.analyze({
      _message: `${recommendation._action._prompt}\n${"extra context ".repeat(10000)}`,
      _runtime_context: {
        _app_id: "starter-execution-test",
        _env: "test",
        _guide_active_recommendation: recommendation,
      },
    });
    assert.equal(result._ok, true);
    assert.equal(result._processor, "StarterAdaptationProcessor");
    assert.equal(semantic_called, false);
    assert.equal(result._intent?._execution_level, "deterministic");
    assert.equal(result._intent?._artifact_type, "mutation-plan");
    assert.equal(result._intent?._artifact_request?._type, "mutation-plan");
    assert.equal(result._intent?._artifact_request?._starter_adaptation?._status, "adapting");
    assert.equal(
      result._intent?._artifact_request?._steps?.some((step: any) =>
        step?._primitive?._params?._target_id === "main" ||
        step?._primitive?._params?._edit_action === "replace-object"
      ),
      false,
    );
    assert.equal(result._intent?._actions[0]?._execution_payload?._op, "apply-starter-adaptation");
  } finally {
    (_x as any).execute = original_execute;
    (_x as any).getModule = original_get_module;
  }
}

async function assert_starter_adaptation_module_execution_contract(): Promise<void> {
  const app_id = "starter-apply-test";
  const env = "test";
  const module = new XVibeModule();
  const original_execute = (_x as any).execute;
  const original_get_module = (_x as any).getModule;
  const work_folder = await mkdtemp(path.join(tmpdir(), "xvibe-starter-apply-"));
  const memory = starter_adaptation_memory({
    app_label: "personal shopping list",
    entities: [{ _id: "shopping_item", _title: "Shopping Item" }],
    views: [{ _id: "shopping_list", _title: "Shopping List" }],
    flows: [{ _id: "mark_purchased", _title: "Mark Purchased" }],
  });
  let current_view = starter_dashboard_view();
  let push_count = 0;
  let fail_apply = false;

  try {
    (_x as any).getModule = (name: string) => {
      if (name === "server-xvm") return { _work_folder: work_folder };
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };
    (_x as any).execute = async (cmd: any) => {
      if (cmd?._module === "server-xvm" && cmd?._op === "get-project-memory") {
        return { _ok: true, _result: { _memory: memory } };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "get_view") {
        return { _ok: true, _result: { _view: clone_test_json(current_view) } };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "get_app") {
        return { _ok: true, _result: starter_runtime_app_result("dashboard") };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "patch-project-memory") {
        Object.assign(memory, cmd._params._patch);
        return { _ok: true, _result: { _memory: memory } };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "push_update") {
        if (fail_apply) {
          return { _ok: false, _error: { _code: "forced_failure" } };
        }
        current_view = clone_test_json(cmd._params._view);
        push_count += 1;
        return { _ok: true, _result: { _version: push_count } };
      }
      if (cmd?._module === "xvibe" && cmd?._op === "apply-view-edit") {
        throw new Error("Starter adaptation should execute atomically, not through per-step apply-view-edit");
      }
      throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
    };

    const recommendation = shopping_starter_recommendation(memory, current_view);
    const result = await (module as any)._apply_starter_adaptation({
      _params: {
        _app_id: app_id,
        _env: env,
        _starter_adaptation: recommendation._action._starter_adaptation,
        _plan: stale_root_starter_mutation_plan(app_id, env),
      },
    });
    assert.equal(result._ok, true);
    assert.equal(result._status, "completed");
    assert.equal(result._starter_adaptation._status, "completed");
    assert.ok(push_count >= 1);
    assert.ok(find_json_object_by_id(current_view, "dashboard-shell"));
    assert.ok(find_json_object_by_id(current_view, "dashboard-theme-select"));
    assert.ok(find_json_object_by_id(current_view, "dashboard-main-scroll"));
    assert_no_starter_planning_text(current_view);
    assert.equal(find_json_objects_by_id(current_view, "starter-adaptation-primary-experience").length, 0);
    assert.equal(find_json_object_by_id(current_view, "dashboard-records-section"), null);
    assert.equal(find_json_object_by_id(current_view, "dashboard-secondary-grid"), null);
    assert.equal(find_json_object_by_id(current_view, "dashboard-create-record-modal"), null);
    assert.equal(
      current_view._children.filter((child: any) => child?._id === "main").length,
      0,
    );
    assert.equal(
      memory._completed?.some((item: any) => item._id === "starter-adaptation"),
      true,
    );

    const retry = await (module as any)._apply_starter_adaptation({
      _params: {
        _app_id: app_id,
        _env: env,
        _starter_adaptation: recommendation._action._starter_adaptation,
      },
    });
    assert.equal(retry._ok, true);
    assert.equal(retry._status, "completed");
    assert.equal(retry._applied_changes.length, 0);
    assert_no_starter_planning_text(current_view);
    assert.equal(find_json_objects_by_id(current_view, "starter-adaptation-primary-experience").length, 0);
    assert.ok(push_count >= 1);
    const push_count_after_retry = push_count;

    const failed_memory = starter_adaptation_memory({
      app_label: "personal shopping list",
      entities: [{ _id: "shopping_item", _title: "Shopping Item" }],
      views: [{ _id: "shopping_list", _title: "Shopping List" }],
    });
    Object.assign(memory, failed_memory);
    current_view = starter_dashboard_view();
    fail_apply = true;
    const failed = await (module as any)._apply_starter_adaptation({
      _params: {
        _app_id: app_id,
        _env: env,
        _starter_adaptation: recommendation._action._starter_adaptation,
      },
    });
    assert.equal(failed._ok, false);
    assert.equal(failed._starter_adaptation._stage, "applying");
    assert.equal(
      memory._completed?.some((item: any) => item._id === "starter-adaptation"),
      false,
    );
    assert.ok(find_json_object_by_id(current_view, "dashboard-records-section"));
    assert.equal(push_count, push_count_after_retry);
  } finally {
    (_x as any).execute = original_execute;
    (_x as any).getModule = original_get_module;
    await rm(work_folder, { recursive: true, force: true });
  }
}

async function assert_stale_starter_mutation_plan_direct_apply_rebuilds(): Promise<void> {
  const app_id = "starter-direct-plan-test";
  const env = "test";
  const module = new XVibeModule();
  const original_execute = (_x as any).execute;
  const original_get_module = (_x as any).getModule;
  const work_folder = await mkdtemp(path.join(tmpdir(), "xvibe-starter-direct-"));
  const memory = starter_adaptation_memory({
    app_label: "personal shopping list",
    entities: [{ _id: "shopping_item", _title: "Shopping Item" }],
    views: [{ _id: "shopping_list", _title: "Shopping List" }],
    flows: [{ _id: "mark_purchased", _title: "Mark Purchased" }],
  });
  let current_view = starter_dashboard_view();
  let push_count = 0;

  try {
    (_x as any).getModule = (name: string) => {
      if (name === "server-xvm") return { _work_folder: work_folder };
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };
    (_x as any).execute = async (cmd: any) => {
      if (cmd?._module === "server-xvm" && cmd?._op === "get-project-memory") {
        return { _ok: true, _result: { _memory: memory } };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "get_view") {
        return { _ok: true, _result: { _view: clone_test_json(current_view) } };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "get_app") {
        return {
          _ok: true,
          _result: starter_runtime_app_result("dashboard"),
        };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "push_update") {
        current_view = clone_test_json(cmd._params._view);
        push_count += 1;
        return { _ok: true, _result: { _version: push_count } };
      }
      if (cmd?._module === "xvibe" && cmd?._op === "apply-view-edit") {
        throw new Error("Starter adaptation should execute atomically, not through per-step apply-view-edit");
      }
      throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
    };

    const result = await (module as any)._apply_mutation_plan({
      _params: {
        _app_id: app_id,
        _env: env,
        _plan: stale_root_starter_mutation_plan(app_id, env),
      },
    });
    assert.equal(result._ok, true);
    assert.equal(result._status, "done");
    assert.equal(result._starter_adaptation_rebuilt, true);
    assert.equal(push_count, 1);
    assert.ok(find_json_object_by_id(current_view, "dashboard-main-scroll"));
    assert_no_starter_planning_text(current_view);
    assert.equal(find_json_objects_by_id(current_view, "starter-adaptation-primary-experience").length, 0);
    assert.equal(find_json_object_by_id(current_view, "dashboard-records-section"), null);
    assert.equal(
      current_view._children.filter((child: any) => child?._id === "main").length,
      0,
    );
  } finally {
    (_x as any).execute = original_execute;
    (_x as any).getModule = original_get_module;
    await rm(work_folder, { recursive: true, force: true });
  }
}

async function assert_starter_adaptation_atomic_failure_contracts(): Promise<void> {
  const app_id = "starter-atomic-failure-test";
  const env = "test";
  const module = new XVibeModule();
  const original_execute = (_x as any).execute;
  const original_get_module = (_x as any).getModule;
  const work_folder = await mkdtemp(path.join(tmpdir(), "xvibe-starter-atomic-"));
  const memory = starter_adaptation_memory({
    app_label: "personal shopping list",
    entities: [{ _id: "shopping_item", _title: "Shopping Item" }],
    views: [{ _id: "shopping_list", _title: "Shopping List" }],
  });
  let current_view = starter_dashboard_view({ missing_preserved: ["dashboard-main-scroll"] });
  const missing_container_original_view = clone_test_json(current_view);
  let push_count = 0;

  try {
    (_x as any).getModule = (name: string) => {
      if (name === "server-xvm") return { _work_folder: work_folder };
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };
    (_x as any).execute = async (cmd: any) => {
      if (cmd?._module === "server-xvm" && cmd?._op === "get-project-memory") {
        return { _ok: true, _result: { _memory: memory } };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "get_view") {
        return { _ok: true, _result: { _view: clone_test_json(current_view) } };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "get_app") {
        return {
          _ok: true,
          _result: starter_runtime_app_result("dashboard"),
        };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "push_update") {
        push_count += 1;
        current_view = clone_test_json(cmd._params._view);
        return { _ok: true, _result: { _version: push_count } };
      }
      throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
    };

    const validation_failed = await (module as any)._apply_mutation_plan({
      _params: {
        _app_id: app_id,
        _env: env,
        _plan: stale_root_starter_mutation_plan(app_id, env),
      },
    });
    assert.equal(validation_failed._ok, false);
    assert.equal(validation_failed._error._code, "E_XVIBE_STARTER_ADAPTATION_CONTAINER_MISSING");
    assert.equal(push_count, 0);
    assert.deepEqual(current_view, missing_container_original_view);

    current_view = starter_dashboard_view();
    const atomic_plan = build_starter_adaptation_execution_plan({
      _app_id: app_id,
      _env: env,
      _project_memory: memory,
      _runtime_assets: starter_runtime_assets("dashboard"),
      _current_view: current_view,
      _starter_adaptation: {
        _starter_metadata: starter_metadata_for_id("dashboard"),
        _target_view_id: "main",
      },
    });
    assert.equal(atomic_plan._ok, true);
    if (!atomic_plan._ok || atomic_plan._status !== "adapting") {
      throw new Error("expected atomic starter adaptation plan");
    }
    const failing_steps = clone_test_json(atomic_plan._mutation_plan._steps);
    failing_steps.splice(1, 0, {
      _id: "unsupported-starter-mid-step",
      _title: "Unsupported starter mid step",
      _status: "planned",
      _resolution_state: "deterministic",
      _primitive: {
        _module: "xvibe",
        _op: "apply-view-edit",
        _params: {
          _app_id: app_id,
          _env: env,
          _view_id: "main",
          _target_id: "dashboard-toolbar",
          _target_type: "toolbar",
          _edit_action: "hide-object",
          _starter_adaptation: true,
        },
      },
    });
    const original_view = clone_test_json(current_view);
    const mid_failure = await (module as any).execute_atomic_starter_adaptation_mutation_plan({
      _app_id: app_id,
      _env: env,
      _plan: {
        ...atomic_plan._mutation_plan,
        _steps: failing_steps,
      },
      _steps: failing_steps,
      _rebuilt: false,
    });
    assert.equal(mid_failure._ok, false);
    assert.equal(mid_failure._rolled_back, true);
    assert.deepEqual(current_view, original_view);
    assert.equal(push_count, 0);
  } finally {
    (_x as any).execute = original_execute;
    (_x as any).getModule = original_get_module;
    await rm(work_folder, { recursive: true, force: true });
  }
}

async function assert_rebuilt_starter_plan_updates_same_conversation_card(): Promise<void> {
  const app_id = "starter-conversation-identity";
  const env = "test";
  const conversation_id = "conv-starter-identity";
  const message_id = "msg-starter-identity";
  const module = new XVibeModule();
  const original_get_module = (_x as any).getModule;
  const work_folder = await mkdtemp(path.join(tmpdir(), "xvibe-starter-conversation-"));
  const stale_plan = stale_root_starter_mutation_plan(app_id, env);
  const memory = starter_adaptation_memory({
    app_label: "personal shopping list",
    entities: [{ _id: "shopping_item", _title: "Shopping Item" }],
    views: [{ _id: "shopping_list", _title: "Shopping List" }],
  });
  const rebuilt = build_starter_adaptation_execution_plan({
    _app_id: app_id,
    _env: env,
    _project_memory: memory,
    _runtime_assets: starter_runtime_assets("dashboard"),
    _current_view: starter_dashboard_view(),
    _starter_adaptation: {
      _starter_metadata: starter_metadata_for_id("dashboard"),
      _target_view_id: "main",
    },
  });
  assert.equal(rebuilt._ok, true);
  if (!rebuilt._ok || rebuilt._status !== "adapting") {
    throw new Error("expected rebuilt starter conversation plan");
  }

  try {
    (_x as any).getModule = (name: string) => {
      if (name === "server-xvm") return { _work_folder: work_folder };
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };
    const created = await (module as any)._create_conversation({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
      },
    });
    assert.equal(created._ok, true);
    const appended = await (module as any)._append_message({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
        _message: {
          _id: message_id,
          _role: "tool",
          _text: "Starter adaptation plan.",
          _created_at: new Date(0).toISOString(),
          _intent: {
            _message_type: "edit",
            _artifact_type: "mutation-plan",
            _artifact_request: stale_plan,
          },
        },
      },
    });
    assert.equal(appended._ok, true);

    const updated = await (module as any)._update_conversation_artifact({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
        _message_id: message_id,
        _artifact_type: "mutation-plan",
        _artifact_request: rebuilt._mutation_plan,
        _artifact_status: "done",
        _artifact_result: {
          _ok: true,
          _status: "done",
          _starter_adaptation_rebuilt: true,
        },
      },
    });
    assert.equal(updated._ok, true);
    assert.equal(updated._result._message._id, message_id);
    assert.equal(updated._result._intent._artifact_request._steps.length, rebuilt._mutation_plan._steps.length);
  } finally {
    (_x as any).getModule = original_get_module;
    await rm(work_folder, { recursive: true, force: true });
  }
}

async function assert_resolved_guide_recommendation_acceptance(): Promise<void> {
  const app_id = "guide-shopping-list-e2e";
  const env = "test";
  const conversation_id = "guide-e2e";
  const work_folder = await mkdtemp(path.join(tmpdir(), "xvibe-guide-e2e-"));
  const original_get_module = (_x as any).getModule;
  const original_execute = (_x as any).execute;
  const confirmed_plan = await ready_personal_shopping_list_plan();
  const memory = shopping_list_guide_memory(confirmed_plan);
  memory._completed.push({
    _id: "starter-adaptation",
    _title: "Starter adaptation",
    _completed_at: new Date(0).toISOString(),
  });
  const state = {
    _entities: [] as string[],
    _entity_records: {} as Record<string, any>,
    _views: [] as string[],
    _view_records: {} as Record<string, any>,
    _flows: [] as string[],
    _smoke_records: {} as Record<string, any>,
    _smoke_counter: 0,
    _modules: [] as string[],
    _patches: [] as any[],
    _set_entity_calls: [] as any[],
    _delete_entity_calls: [] as any[],
    _get_app_calls: 0,
    _get_entity_calls: [] as string[],
  };
  let current_view = starter_dashboard_view();
  let module: XVibeModule;

  function completed_item(id: string): boolean {
    const normalized_id = id.replace(/[-_]+/gu, " ");
    return Boolean(
      memory._milestones[0]._items.find((item: any) =>
        String(item._id).replace(/[-_]+/gu, " ") === normalized_id
      )
        ?._completed,
    );
  }

  function app_result() {
    return {
      _view_ids: ["main", ...state._views],
      _flow_ids: state._flows,
      _entity_ids: state._entities,
      _meta: {
        _entry_view_id: "main",
        _starter_id: "dashboard",
        _starter: starter_metadata_for_id("dashboard"),
      },
    };
  }

  try {
    (_x as any).getModule = (name: string) => {
      if (name === "server-xvm") {
        return {
          _work_folder: work_folder,
          _apps_root: path.join(work_folder, "xvm", "apps"),
        };
      }
      if (name === "entity-manager") {
        return {};
      }
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };
    (_x as any).execute = async (cmd: any) => {
      if (cmd?._module === "xvibe" && cmd?._op === "apply-view-edit") {
        return (module as any)._apply_view_edit(cmd);
      }
      if (cmd?._module === "entity-manager") {
        const entity_id = cmd._params?._entity;
        const record_id = cmd._params?._id ?? cmd._params?._filter?._id;
        if (entity_id !== "shopping_item") {
          return { _ok: false, _error: "unexpected_entity" };
        }
        if (cmd._op === "add") {
          state._smoke_counter += 1;
          const created = {
            _id: `smoke-${state._smoke_counter}`,
            ...(cmd._params?._data ?? {}),
          };
          state._smoke_records[created._id] = created;
          return { _ok: true, _result: { _record: created } };
        }
        if (cmd._op === "find") {
          const records = typeof record_id === "string"
            ? [state._smoke_records[record_id]].filter(Boolean)
            : Object.values(state._smoke_records);
          return { _ok: true, _result: { _records: records } };
        }
        if (cmd._op === "update") {
          if (typeof record_id !== "string" || !state._smoke_records[record_id]) {
            return { _ok: false, _error: "record_not_found" };
          }
          Object.assign(state._smoke_records[record_id], cmd._params?._updates ?? {});
          return { _ok: true, _result: { _updated: 1 } };
        }
        if (cmd._op === "delete") {
          if (typeof record_id === "string") {
            delete state._smoke_records[record_id];
          }
          return { _ok: true, _result: { _deleted: 1 } };
        }
        throw new Error(`Unexpected entity-manager op ${cmd._op}`);
      }
      if (cmd?._module !== "server-xvm") {
        throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
      }

      if (cmd._op === "get-project-memory") {
        return { _ok: true, _result: { _memory: memory } };
      }
      if (cmd._op === "patch-project-memory") {
        state._patches.push(cmd);
        Object.assign(memory, cmd._params._patch);
        return { _ok: true, _result: { _memory: memory } };
      }
      if (cmd._op === "get_app") {
        state._get_app_calls += 1;
        return { _ok: true, _result: app_result() };
      }
      if (cmd._op === "list_entities") {
        return {
          _ok: true,
          _result: {
            _entities: state._entities.map((_id) => ({ _id })),
          },
        };
      }
      if (cmd._op === "get_entity") {
        const entity_id = cmd._params?._entity_id;
        if (typeof entity_id === "string") {
          state._get_entity_calls.push(entity_id);
        }
        return state._entity_records[entity_id]
          ? { _ok: true, _result: { _entity: state._entity_records[entity_id] } }
          : { _ok: false, _error: "not_found" };
      }
      if (cmd._op === "set_entity") {
        state._set_entity_calls.push(cmd);
        const entity_id = cmd._params?._entity?._id;
        if (typeof entity_id === "string" && !state._entities.includes(entity_id)) {
          state._entities.push(entity_id);
        }
        if (typeof entity_id === "string") {
          state._entity_records[entity_id] = cmd._params._entity;
        }
        return { _ok: true, _result: { _entity: cmd._params._entity } };
      }
      if (cmd._op === "delete_entity") {
        const entity_id = cmd._params?._entity_id;
        state._delete_entity_calls.push(cmd);
        if (typeof entity_id === "string") {
          state._entities = state._entities.filter((id) => id !== entity_id);
          delete state._entity_records[entity_id];
        }
        return { _ok: true, _result: { _entity_id: entity_id } };
      }
      if (cmd._op === "get_view") {
        const view_id = cmd._params?._view_id;
        if (view_id === "main") {
          return { _ok: true, _result: { _view: clone_test_json(current_view) } };
        }
        if (typeof view_id === "string" && state._view_records[view_id]) {
          return { _ok: true, _result: { _view: clone_test_json(state._view_records[view_id]) } };
        }
        return state._views.includes(view_id)
          ? { _ok: true, _result: { _view: { _id: view_id } } }
          : { _ok: false, _error: "not_found" };
      }
      if (cmd._op === "list_views") {
        return {
          _ok: true,
          _result: {
            _views: ["main", ...state._views].map((_id) => ({ _id })),
          },
        };
      }
      if (cmd._op === "push_update") {
        const view_id = cmd._params?._view?._id;
        if (view_id === "main") {
          current_view = clone_test_json(cmd._params._view);
          return { _ok: true, _result: { _view: cmd._params?._view } };
        }
        if (typeof view_id === "string" && !state._views.includes(view_id)) {
          state._views.push(view_id);
        }
        if (typeof view_id === "string") {
          state._view_records[view_id] = clone_test_json(cmd._params._view);
        }
        return { _ok: true, _result: { _view: cmd._params?._view } };
      }
      if (cmd._op === "list_flows") {
        return {
          _ok: true,
          _result: {
            _flows: state._flows.map((_id) => ({ _id })),
          },
        };
      }
      if (cmd._op === "get_flow") {
        const flow_id = cmd._params?._flow_id;
        return state._flows.includes(flow_id)
          ? { _ok: true, _result: { _flow: { _id: flow_id } } }
          : { _ok: false, _error: "not_found" };
      }
      if (cmd._op === "set_flow") {
        const flow_id = cmd._params?._flow?._id;
        if (typeof flow_id === "string" && !state._flows.includes(flow_id)) {
          state._flows.push(flow_id);
        }
        return { _ok: true, _result: { _flow: cmd._params?._flow } };
      }
      throw new Error(`Unexpected server-xvm op ${cmd._op}`);
    };

    module = new XVibeModule();
    await (module as any)._create_conversation({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
      },
    });

    const first_recommendation_result = await (module as any)._get_guide_recommendation({
      _params: {
        _app_id: app_id,
        _env: env,
      },
    });
    const first = first_recommendation_result._recommendation;
    assert.equal(first?._title, "Set up shopping item management");
    assert.equal(first?._reason.includes("CRUD"), false);
    assert.equal(first?._type, "crud");
    assert.match(first?._action._prompt ?? "", /^Create Shopping Item CRUD with fields:/u);
    assert.notEqual(first?._action._prompt, "Create flow shopping-item-model.");
    assert.equal(first?._action._artifact_type, "execution-graph");
    assert.equal(first?._action._artifact_request?._graph_type, "crud");
    assert.equal(first?._action._artifact_request?._entity_name, "shopping_item");
    assert.equal(first?._action._execution_payload?._module, "xvibe");
    assert.equal(first?._action._execution_payload?._op, "execute-execution-graph");
    assert.equal(first?._action._execution_payload?._params._app_id, app_id);
    assert.equal(first?._action._execution_payload?._params._env, env);
    assert.equal(first?._action._execution_payload?._params._graph_type, "crud");
    assert.equal(first?._action._execution_payload?._params._entity_name, "shopping_item");
    for (const field of first?._action._artifact_request?._fields ?? []) {
      assert.ok(first?._action._prompt.includes(field._name));
    }
    assert.equal(
      first?._action._artifact_request?._fields?.some((field: any) => field._name === "name"),
      true,
    );

    const append_result = await (module as any)._append_message({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
        _message: {
          _role: "user",
          _text: first._action._prompt,
          _metadata: {
            _source: "xstudio.guide.do-it",
            _guide_recommendation: first,
          },
        },
      },
    });
    assert.equal(append_result._ok, true);

    const analyze_result = await (module as any)._analyze_message({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
        _message: first._action._prompt,
        _runtime_context: {
          _guide_active_recommendation: first,
        },
      },
    });
    assert.equal(analyze_result._ok, true);
    assert.equal(analyze_result._result._message._metadata._intent_processor, "CrudProcessor");
    assert.equal(analyze_result._intent._artifact_type, "execution-graph");
    assert.deepEqual(analyze_result._intent._artifact_request, first._action._artifact_request);
    assert.equal(analyze_result._intent._artifact_request._entity_name, "shopping_item");
    assert.equal(analyze_result._intent._actions[0]?._execution_payload?._op, "execute-execution-graph");
    assert.equal(completed_item("shopping-item-model"), false);

    const failed_retry_recommendation = await (module as any)._get_guide_recommendation({
      _params: {
        _app_id: app_id,
        _env: env,
      },
    });
    assert.match(
      failed_retry_recommendation._recommendation._title,
      /shopping item management/iu,
    );

    state._entities.push("shopping-item");
    state._entity_records["shopping-item"] = {
      _id: "shopping-item",
      _title: "Shopping Item",
      _schema: {},
    };
    assert.equal(completed_item("shopping-item-model"), false);

    const apply_result = await (module as any)._execute_execution_graph({
      _params: analyze_result._intent._actions[0]._execution_payload._params,
    });
    assert.equal(apply_result._ok, true, JSON.stringify(apply_result));
    assert.equal(apply_result._entity_name, "shopping_item");
    assert.equal(apply_result._summary._failed, 0);
    assert.equal(state._entities.includes("shopping_item"), true);
    assert.equal(state._entities.includes("shopping-item"), false);
    assert.equal(
      state._entities.filter((entity_id) => entity_id === "shopping_item").length,
      1,
    );
    assert.equal(state._entity_records.shopping_item?._id, "shopping_item");
    assert.equal(state._entity_records["shopping-item"], undefined);
    assert.deepEqual(
      state._entity_records.shopping_item?._schema,
      Object.fromEntries(
        first._action._artifact_request._fields.map((field: any) => [
          field._name,
          { _type: field._name === "quantity" ? "Number" : "String" },
        ]),
      ),
    );
    assert.ok(state._set_entity_calls.some((cmd) =>
      cmd._params?._entity?._id === "shopping_item"
    ));
    assert.ok(state._delete_entity_calls.some((cmd) =>
      cmd._params?._entity_id === "shopping-item"
    ));
    assert.equal(state._flows.includes("create-shopping_item"), true);
    assert.equal(state._views.includes("create-shopping_item"), true);
    assert.equal(state._views.includes("shopping_item-list"), true);
    assert.ok(state._get_entity_calls.includes("shopping_item"));
    assert.ok(state._get_app_calls > 0);
    assert.equal(completed_item("shopping-item-model"), true);

    assert.equal(completed_item("shopping-list-view"), true);
    assert.equal(completed_item("add-item-behavior"), true);
    assert.equal(completed_item("mark-purchased-behavior"), false);
    assert.equal(completed_item("finish-and-verify-app"), false);

    state._views.push("shopping_list");
    const duplicate_match = match_guide_runtime_artifact({
      _runtime_assets: {
        _entities: state._entities.map((_id) => ({ _id })),
        _views: state._views.map((_id) => ({ _id })),
        _flows: state._flows.map((_id) => ({ _id })),
        _modules: [],
      },
      _project_memory: memory,
      _type: "view",
      _id: "shopping_list",
    });
    assert.equal(duplicate_match._canonical_id, "shopping_item-list");
    assert.deepEqual(duplicate_match._duplicate_ids, ["shopping_list"]);

    const next_after_crud = await (module as any)._get_guide_recommendation({
      _params: {
        _app_id: app_id,
        _env: env,
      },
    });
    assert.match(next_after_crud._recommendation._title, /mark.*purchased/iu);
    assert.equal(next_after_crud._recommendation._type, "flow");

    const mark_flow_analyze = await (module as any)._analyze_message({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
        _message: next_after_crud._recommendation._action._prompt,
        _runtime_context: {
          _guide_active_recommendation: next_after_crud._recommendation,
        },
      },
    });
    assert.equal(mark_flow_analyze._result._message._metadata._intent_processor, "FlowProcessor");
    assert.equal(mark_flow_analyze._intent._artifact_request._flow_id, "mark_purchased");
    assert.equal(completed_item("mark-purchased-behavior"), false);

    state._flows.push("mark_purchased");
    const final_recommendation = await (module as any)._get_guide_recommendation({
      _params: {
        _app_id: app_id,
        _env: env,
      },
    });
    assert.equal(completed_item("mark-purchased-behavior"), true);
    assert.equal(completed_item("finish-and-verify-app"), false);
    assert.match(final_recommendation._recommendation._title, /finish.*shopping-list.*experience/iu);
    assert.equal(final_recommendation._recommendation._type, "primary-experience");
    assert.equal(
      final_recommendation._recommendation._action._prompt,
      "Finish the shopping-list experience.",
    );
    assert.equal(
      final_recommendation._recommendation._action._role,
      "compose-and-verify-primary-experience",
    );
    assert.equal(
      final_recommendation._recommendation._action._id,
      "compose-and-verify-primary-experience",
    );
    assert.equal(final_recommendation._recommendation._action._type, "module-op");
    assert.equal(final_recommendation._recommendation._action._execution_payload?._op, "compose-primary-experience");
    assert.equal(
      final_recommendation._recommendation._action._execution_payload?._params?._role,
      "compose-and-verify-primary-experience",
    );
    const composition_metadata =
      final_recommendation._recommendation._action._primary_experience_composition;
    assert.equal(composition_metadata?._target_entry_view_id, "main");
    assert.equal(composition_metadata?._target_container_id, "dashboard-main-scroll");
    assert.equal(composition_metadata?._canonical_entity_id, "shopping_item");
    assert.equal(composition_metadata?._canonical_list_view_id, "shopping_item-list");
    assert.equal(composition_metadata?._create_view_id, "create-shopping_item");
    assert.deepEqual(
      composition_metadata?._required_flow_ids,
      [
        "create-shopping_item",
        "update-shopping_item",
        "delete-shopping_item",
        "mark_purchased",
      ],
    );
    assert.ok(final_recommendation._recommendation._action._warnings?.[0]?.includes("shopping_item-list"));
    assert.ok(final_recommendation._recommendation._action._warnings?.[0]?.includes("shopping_list"));

    const guide_task_append = await (module as any)._append_message({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
        _message: {
          _role: "tool",
          _text: final_recommendation._recommendation._title,
          _intent: {
            _message_type: "guide-action",
            _execution_level: "deterministic",
            _should_mutate: true,
            _actions: [
              {
                _id: "compose-and-verify-primary-experience",
                _type: "module-op",
                _action_type: "module-op",
                _title: final_recommendation._recommendation._title,
                _prompt: final_recommendation._recommendation._action._prompt,
                _role: "compose-and-verify-primary-experience",
                _status: "suggested",
                _execution_payload:
                  final_recommendation._recommendation._action._execution_payload,
                _requires_approval: false,
              },
            ],
          },
          _metadata: {
            _source: "xstudio.guide.structured-action",
            _guide_recommendation: final_recommendation._recommendation,
          },
        },
      },
    });
    assert.equal(guide_task_append._ok, true);
    const guide_task_message_id = guide_task_append._result._message._id;
    assert.equal(typeof guide_task_message_id, "string");

    const running_action_update = await (module as any)._update_conversation_action({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
        _message_id: guide_task_message_id,
        _action_id: "compose-and-verify-primary-experience",
        _status: "running",
      },
    });
    assert.equal(running_action_update._ok, true);
    assert.equal(running_action_update._result._action._status, "running");

    const unrelated_append = await (module as any)._append_message({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
        _message: {
          _role: "tool",
          _text: "Unrelated task",
        },
      },
    });
    assert.equal(unrelated_append._ok, true);
    const unrelated_update = await (module as any)._update_conversation_action({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
        _message_id: unrelated_append._result._message._id,
        _action_id: "compose-and-verify-primary-experience",
        _status: "failed",
      },
    });
    assert.equal(unrelated_update._ok, false);
    assert.equal(
      unrelated_update._error._code,
      "E_XVIBE_CONVERSATION_ACTION_NOT_FOUND",
    );

    const legacy_prompt_append = await (module as any)._append_message({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
        _message: {
          _role: "user",
          _text: final_recommendation._recommendation._action._prompt,
          _metadata: {
            _source: "xstudio.guide.do-it",
          },
        },
      },
    });
    assert.equal(legacy_prompt_append._ok, true);
    const legacy_repair = await (module as any)._update_conversation_action({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
        _message_id: legacy_prompt_append._result._message._id,
        _action_id: "compose-and-verify-primary-experience",
        _status: "running",
        _guide_action: final_recommendation._recommendation,
      },
    });
    assert.equal(legacy_repair._ok, true);
    assert.equal(legacy_repair._result._message._intent._actions[0]._id, "compose-and-verify-primary-experience");
    assert.equal(legacy_repair._result._message._intent._actions[0]._execution_payload._op, "compose-primary-experience");

    const metadata_routed = await new XVibeIntentEngine().analyze({
      _message: "Do it",
      _runtime_context: {
        _app_id: app_id,
        _env: env,
        _guide_active_recommendation: final_recommendation._recommendation,
        _project_memory: memory,
        _runtime_assets: {
          _entities: state._entities.map((_id) => ({ _id })),
          _views: ["main", ...state._views].map((_id) => ({ _id })),
          _flows: state._flows.map((_id) => ({ _id })),
          _modules: [],
          _app: app_result(),
          _starter: starter_metadata_for_id("dashboard"),
        } as any,
        _current_view: current_view,
      } as any,
    });
    assert.equal(metadata_routed._ok, true);
    assert.equal(metadata_routed._processor, "PrimaryExperienceCompositionProcessor");
    assert.equal(metadata_routed._intent?._reason, "deterministic_primary_experience_composition");
    assert.equal(metadata_routed._intent?._actions[0]?._execution_payload?._op, "compose-primary-experience");
    assert.equal(
      metadata_routed._intent?._actions[0]?._execution_payload?._params?._role,
      "compose-and-verify-primary-experience",
    );
    assert.equal(
      (metadata_routed._intent?._artifact_request?._steps?.length ?? 0) >= 1,
      true,
    );
    assert.equal(
      metadata_routed._intent?._artifact_request?._steps?.some((step: any) =>
        step?._primitive?._params?._edit_action === "replace-object" &&
        step?._primitive?._params?._view_id === "main" &&
        step?._primitive?._params?._target_id === "main"
      ),
      true,
    );
    assert.equal(
      metadata_routed._intent?._artifact_request?._steps?.some((step: any) =>
        step?._operation?._kind === "view.replace" && step?._target?._view_id === "main"
      ),
      false,
    );

    const artifact_only_completion = await (module as any).guide_primary_experience_completion({
      _app_id: app_id,
      _env: env,
      _runtime_assets: {
        _entities: state._entities.map((_id) => ({ _id })),
        _views: ["main", ...state._views].map((_id) => ({ _id })),
        _flows: state._flows.map((_id) => ({ _id })),
        _modules: [],
        _app: app_result(),
        _starter: starter_metadata_for_id("dashboard"),
        _current_view: current_view,
      },
      _project_memory: memory,
    });
    assert.equal(artifact_only_completion._complete, false);
    assert.equal(artifact_only_completion._reason, "primary_experience_missing");

    const compose_analyze = await new PrimaryExperienceCompositionProcessor().analyze({
      _message: final_recommendation._recommendation._action._prompt,
      _runtime_context: {
        _app_id: app_id,
        _env: env,
        _guide_active_recommendation: final_recommendation._recommendation,
        _project_memory: memory,
          _runtime_assets: {
            _entities: state._entities.map((_id) => ({ _id })),
          _views: ["main", ...state._views].map((_id) => ({ _id })),
          _flows: state._flows.map((_id) => ({ _id })),
          _modules: [],
          _app: app_result(),
          _starter: starter_metadata_for_id("dashboard"),
        } as any,
        _current_view: current_view,
      },
    });
    assert.ok(compose_analyze);
    assert.equal(compose_analyze._actions[0]?._execution_payload?._op, "compose-primary-experience");
    assert.equal(compose_analyze._artifact_request?._steps?.some((step: any) =>
      step?._operation?._kind === "view.replace" && step?._target?._view_id === "main"
    ), false);

    const compose_result = await (module as any)._compose_primary_experience({
      _params: {
        ...final_recommendation._recommendation._action._execution_payload._params,
        _conversation_id: conversation_id,
        _message_id: guide_task_message_id,
        _action_id: "compose-and-verify-primary-experience",
        _guide_action: final_recommendation._recommendation,
      },
    });
    assert.equal(compose_result._ok, true, JSON.stringify(compose_result));
    assert.equal(compose_result._status, "completed");
    const after_compose_conversation = await (module as any)._get_conversation({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
      },
    });
    const after_compose_task_message = after_compose_conversation._result._messages
      .find((message: any) => message._id === guide_task_message_id);
    const after_compose_task_action = after_compose_task_message._intent._actions
      .find((action: any) => action._id === "compose-and-verify-primary-experience");
    assert.equal(after_compose_task_action._status, "done");
    assert.equal(after_compose_task_action._result._status, "completed");
    assert.equal(find_json_objects_by_id(current_view, "starter-adaptation-primary-experience").length, 1);
    const runtime_view = find_json_object_by_id(current_view, "starter-adaptation-primary-runtime-view");
    assert.equal(runtime_view?._type, "section");
    assert.equal(runtime_view?._view_id, "shopping_item-list");
    assert.equal(runtime_view?._entity_id, "shopping_item");
    assert.equal(runtime_view?._xvibe_reuses_view_id, "shopping_item-list");
    const primary_table = find_json_object_by_id(current_view, "starter-adaptation-primary-table");
    assert.equal(primary_table?._type, "table");
    assert.equal(primary_table?._data_source, "shopping_item.records");
    assert.equal(primary_table?._xvibe_source_view_id, "shopping_item-list");
    assert.equal(runtime_view?._on_mount?._params?._output, "shopping_item.records");
    assert.equal(find_json_object_by_id(current_view, "dashboard-main-scroll") !== null, true);
    assert.equal(current_view._id, "main");

    const valid_composed_view = clone_test_json(current_view);
    const broken_flow_view = clone_test_json(current_view);
    const broken_lifecycle_action = find_json_object_with_flow(broken_flow_view, "mark_purchased");
    assert.ok(broken_lifecycle_action);
    broken_lifecycle_action._flow._id = "missing-mark-purchased";
    current_view = broken_flow_view;
    const broken_completion = await (module as any).guide_primary_experience_completion({
      _app_id: app_id,
      _env: env,
      _runtime_assets: {
        _entities: state._entities.map((_id) => ({ _id })),
        _views: ["main", ...state._views].map((_id) => ({ _id })),
        _flows: state._flows.map((_id) => ({ _id })),
        _modules: [],
        _app: app_result(),
        _starter: starter_metadata_for_id("dashboard"),
        _current_view: current_view,
      },
      _project_memory: memory,
    });
    assert.equal(broken_completion._complete, false);
    assert.match(
      broken_completion._reason,
      /primary_experience_not_renderable|flow_reference_missing|lifecycle_flow_unconnected/u,
    );
    assert.match(
      broken_completion._missing_binding ?? "",
      /E_XVIBE_PRIMARY_EXPERIENCE_REFERENCE_UNRESOLVED|renderability/u,
    );
    current_view = valid_composed_view;

    const final_completion = await (module as any).guide_primary_experience_completion({
      _app_id: app_id,
      _env: env,
      _runtime_assets: {
        _entities: state._entities.map((_id) => ({ _id })),
        _views: ["main", ...state._views].map((_id) => ({ _id })),
        _flows: state._flows.map((_id) => ({ _id })),
        _modules: [],
        _app: app_result(),
        _starter: starter_metadata_for_id("dashboard"),
        _current_view: current_view,
      },
      _project_memory: memory,
    });
    const action_group = find_json_object_by_id(current_view, "starter-adaptation-primary-actions");
    assert.equal(final_completion._complete, true, JSON.stringify({
      final_completion,
      action_group,
    }));
    assert.equal(final_completion._smoke_test?._status, "passed");
    assert.equal(Object.keys(state._smoke_records).length, 0);
    assert.ok(state._smoke_counter > 0);
    assert.equal(completed_item("finish-and-verify-app"), true);

    const compose_retry = await (module as any)._compose_primary_experience({
      _params: final_recommendation._recommendation._action._execution_payload._params,
    });
    assert.equal(compose_retry._ok, true);
    assert.equal(compose_retry._status, "completed");
    assert.equal(compose_retry._applied_changes.length, 0);
    assert.equal(find_json_objects_by_id(current_view, "starter-adaptation-primary-experience").length, 1);

    const after_all = await (module as any)._get_guide_recommendation({
      _params: {
        _app_id: app_id,
        _env: env,
      },
    });
    assert.equal(after_all._recommendation, null);
    assert.equal(after_all._guide_state._reason, "no_executable_recommendation");
    assert.equal(after_all._guide_state._blockers.includes("no_executable_recommendation"), true);

    const retry_result = await (module as any)._apply_artifact_request({
      _params: {
        _app_id: app_id,
        _env: env,
        _artifact_type: "entity",
        _artifact_request: {
          _operation: "create",
          _entity_name: "shopping_item",
        },
      },
    });
    assert.equal(retry_result._ok, true);
    assert.equal(retry_result._already_exists, true);
    assert.equal(retry_result._updated, false);
    assert.equal(completed_item("shopping-item-model"), true);

    const crud_recommendation = new GuideRecommendationEngine().recommend({
      _project_memory: guide_memory_for_item({
        _milestone_title: "Guide Test Milestone",
        _item_title: "Customer CRUD",
      }),
      _runtime_assets: {
        _entities: [],
        _flows: [],
        _views: [],
        _modules: [],
      },
    });
    const crud_route = await new XVibeIntentEngine().analyze({
      _message: crud_recommendation?._action._prompt ?? "",
      _runtime_context: {
        _app_id: app_id,
        _env: env,
        _guide_active_recommendation: crud_recommendation ?? undefined,
        _project_memory: {
          ...guide_memory_for_item({
            _milestone_title: "Guide Test Milestone",
            _item_title: "Customer CRUD",
          }),
          _semantic_generation_plan: {
            _entities: [{ _id: "customer", _title: "Customer" }],
          },
        } as any,
      },
    });
    assert.equal(crud_route._ok, true);
    assert.equal(crud_route._processor, "CrudProcessor");
    assert.equal(crud_route._intent?._artifact_type, "crud-field-suggestion");

    const explicit_flow_route = await new XVibeIntentEngine().analyze({
      _message: "Create flow add-item for shopping item.",
      _runtime_context: {
        _app_id: app_id,
        _env: env,
        _project_memory: memory,
      },
    });
    assert.equal(explicit_flow_route._processor, "FlowProcessor");

    const validation_recommendation = new GuideRecommendationEngine().recommend({
      _project_memory: guide_memory_for_item({
        _milestone_title: "Guide Test Milestone",
        _item_title: "Fix validation failure",
      }),
      _runtime_assets: {
        _entities: [],
        _flows: [],
        _views: [],
        _modules: [],
      },
      _runtime_skills: {
        _modules: [
          {
            _name: "xvibe",
            _ops: [{ _name: "fix-project-views" }],
          },
        ],
      },
    });
    const validation_route = await new XVibeIntentEngine().analyze({
      _message: validation_recommendation?._action._prompt ?? "",
      _runtime_context: {
        _app_id: app_id,
        _env: env,
        _guide_active_recommendation: validation_recommendation ?? undefined,
        _project_memory: guide_memory_for_item({
          _milestone_title: "Guide Test Milestone",
          _item_title: "Fix validation failure",
        }) as any,
      },
    });
    assert.equal(validation_route._processor, "DeterministicIntentProcessor");
    assert.equal(validation_route._intent?._actions[0]?._execution_payload?._op, "fix-project-views");
  } finally {
    (_x as any).getModule = original_get_module;
    (_x as any).execute = original_execute;
    await rm(work_folder, { recursive: true, force: true });
  }
}

async function assert_primary_experience_runtime_smoke_stage_selection(): Promise<void> {
  const module = new XVibeModule();
  const original_get_module = (_x as any).getModule;
  const original_execute = (_x as any).execute;
  const state = {
    records: {} as Record<string, any>,
    counter: 0,
    lifecycle_updates: [] as any[],
    fail_lifecycle_update: false,
  };

  function composed_view_for(input: {
    memory: any;
    entity_id: string;
    view_id: string;
    flow_ids: string[];
    fields?: string[];
  }): any {
    const plan = build_primary_experience_composition_plan({
      _app_id: `runtime-smoke-${input.entity_id}`,
      _env: "test",
      _project_memory: input.memory,
      _runtime_assets: runtime_assets_for_primary_composition({
        entity_id: input.entity_id,
        view_id: input.view_id,
        flow_ids: input.flow_ids,
        fields: input.fields,
      }),
      _current_view: starter_dashboard_view({ adapted: true }),
      _starter_adaptation: shopping_starter_recommendation(input.memory)._action._starter_adaptation,
    });
    assert.equal(plan._ok, true, JSON.stringify(plan));
    if (!plan._ok || plan._status !== "composing") {
      throw new Error("expected runtime smoke composition plan");
    }
    const view = starter_dashboard_view({ adapted: true });
    const target = find_json_object_by_id(view, plan._operation._params._target_id);
    for (const key of Object.keys(target)) delete target[key];
    Object.assign(target, clone_test_json(plan._operation._params._object_value));
    return view;
  }

  try {
    (_x as any).getModule = (name: string) => {
      if (name === "entity-manager") return {};
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };
    (_x as any).execute = async (cmd: any) => {
      if (cmd?._module !== "entity-manager") {
        return typeof original_execute === "function"
          ? original_execute.call(_x, cmd)
          : { _ok: false, _error: "unexpected_command" };
      }
      const record_id = cmd._params?._id ?? cmd._params?._filter?._id;
      if (cmd._op === "add") {
        state.counter += 1;
        const record = { _id: `runtime-smoke-${state.counter}`, ...(cmd._params?._data ?? {}) };
        state.records[record._id] = record;
        return { _ok: true, _result: { _record: record } };
      }
      if (cmd._op === "find") {
        const records = typeof record_id === "string"
          ? [state.records[record_id]].filter(Boolean)
          : Object.values(state.records);
        return { _ok: true, _result: { _records: records } };
      }
      if (cmd._op === "update") {
        if (typeof record_id !== "string" || !state.records[record_id]) {
          return { _ok: false, _error: "record_not_found" };
        }
        const updates = cmd._params?._updates ?? {};
        if (Object.prototype.hasOwnProperty.call(updates, "status")) {
          state.lifecycle_updates.push(updates);
          if (state.fail_lifecycle_update) {
            return { _ok: false, _error: "lifecycle_update_failed" };
          }
        }
        Object.assign(state.records[record_id], updates);
        return { _ok: true, _result: { _updated: 1 } };
      }
      if (cmd._op === "delete") {
        if (typeof record_id === "string") delete state.records[record_id];
        return { _ok: true, _result: { _deleted: 1 } };
      }
      return { _ok: false, _error: "unexpected_entity_manager_op" };
    };

    const pot_memory = starter_adaptation_memory({
      app_label: "pot tracker",
      entities: [{ _id: "pot", _title: "Pot", _fields: ["name", "notes"] }],
      views: [{ _id: "pot-list", _title: "Pot List" }],
      flows: [
        { _id: "create-pot", _title: "Create Pot" },
        { _id: "update-pot", _title: "Update Pot" },
        { _id: "delete-pot", _title: "Delete Pot" },
      ],
      patterns: ["list_or_tracker"],
      core_object_id: "pot",
    });
    state.fail_lifecycle_update = true;
    const pot_smoke = await (module as any).run_primary_experience_runtime_smoke({
      _app_id: "runtime-smoke-pot",
      _env: "test",
      _entity_id: "pot",
      _entity_schema: { name: { _type: "String" }, notes: { _type: "String" } },
      _current_view: composed_view_for({
        memory: pot_memory,
        entity_id: "pot",
        view_id: "pot-list",
        flow_ids: ["create-pot", "update-pot", "delete-pot"],
        fields: ["name", "notes"],
      }),
      _required_transition_flow_ids: primary_experience_required_transition_flow_ids({
        _project_memory: pot_memory,
        _entity_id: "pot",
      }),
      _runtime_lifecycle_required: primary_experience_requires_runtime_lifecycle_smoke({
        _project_memory: pot_memory,
        _entity_id: "pot",
      }),
    });
    assert.equal(pot_smoke._status, "passed", JSON.stringify(pot_smoke));
    assert.equal(state.lifecycle_updates.length, 0);

    const shopping_memory = starter_adaptation_memory({
      app_label: "shopping list",
      entities: [{ _id: "shopping_item", _title: "Shopping Item", _fields: ["name", "status"] }],
      views: [{ _id: "shopping_list", _title: "Shopping List" }],
      flows: [
        { _id: "add_shopping_item", _title: "Add Shopping Item" },
        { _id: "edit_shopping_item", _title: "Edit Shopping Item" },
        { _id: "delete_shopping_item", _title: "Delete Shopping Item" },
        { _id: "mark_purchased", _title: "Mark Purchased" },
      ],
      patterns: ["list_or_tracker"],
      lifecycle_states: ["needed", "purchased"],
    });
    state.fail_lifecycle_update = false;
    const shopping_smoke = await (module as any).run_primary_experience_runtime_smoke({
      _app_id: "runtime-smoke-shopping",
      _env: "test",
      _entity_id: "shopping_item",
      _entity_schema: { name: { _type: "String" }, status: { _type: "String" } },
      _current_view: composed_view_for({
        memory: shopping_memory,
        entity_id: "shopping_item",
        view_id: "shopping_list",
        flow_ids: ["add_shopping_item", "edit_shopping_item", "delete_shopping_item", "mark_purchased"],
      }),
      _required_transition_flow_ids: primary_experience_required_transition_flow_ids({
        _project_memory: shopping_memory,
        _entity_id: "shopping_item",
      }),
      _runtime_lifecycle_required: primary_experience_requires_runtime_lifecycle_smoke({
        _project_memory: shopping_memory,
        _entity_id: "shopping_item",
      }),
    });
    assert.equal(shopping_smoke._status, "passed", JSON.stringify(shopping_smoke));
    assert.ok(state.lifecycle_updates.some((updates) => updates.status === "purchased"));

    const task_memory = starter_adaptation_memory({
      app_label: "task list",
      entities: [{ _id: "task", _title: "Task", _fields: ["title", "status"] }],
      views: [{ _id: "todo_list", _title: "To-do List" }],
      flows: [
        { _id: "add_task", _title: "Add Task" },
        { _id: "edit_task", _title: "Edit Task" },
        { _id: "delete_task", _title: "Delete Task" },
        { _id: "complete_task", _title: "Complete Task" },
        { _id: "uncomplete_task", _title: "Uncomplete Task" },
      ],
      patterns: ["list_or_tracker"],
      lifecycle_states: ["active", "completed"],
      core_object_id: "task",
    });
    assert.deepEqual(primary_experience_required_transition_flow_ids({
      _project_memory: task_memory,
      _entity_id: "task",
    }), ["complete-task", "uncomplete-task"]);
    assert.equal(primary_experience_requires_runtime_lifecycle_smoke({
      _project_memory: task_memory,
      _entity_id: "task",
    }), true);

    const plant_memory = starter_adaptation_memory({
      app_label: "plant watering tracker",
      entities: [{ _id: "plant", _title: "Plant", _fields: ["name", "last_watered_at", "notes"] }],
      views: [{ _id: "plant-list", _title: "Plant List" }],
      flows: [
        { _id: "create-plant", _title: "Create Plant" },
        { _id: "update-plant", _title: "Update Plant" },
        { _id: "delete-plant", _title: "Delete Plant" },
        { _id: "water_plant", _title: "Water Plant", _purpose: "Record watering for a plant.", _entity_id: "plant" },
      ],
      patterns: ["list_or_tracker"],
      core_object_id: "plant",
    });
    assert.deepEqual(primary_experience_required_transition_flow_ids({
      _project_memory: plant_memory,
      _entity_id: "plant",
    }), ["water-plant"]);
    assert.equal(primary_experience_requires_runtime_lifecycle_smoke({
      _project_memory: plant_memory,
      _entity_id: "plant",
    }), false);
  } finally {
    (_x as any).getModule = original_get_module;
    (_x as any).execute = original_execute;
  }
}

async function assert_legacy_artifact_ready_guide_requires_primary_composition(): Promise<void> {
  const app_id = "guide-legacy-artifact-ready";
  const env = "test";
  const original_execute = (_x as any).execute;
  const module = new XVibeModule();
  const confirmed_plan = await ready_personal_shopping_list_plan();
  const memory = shopping_list_guide_memory(confirmed_plan);
  memory._completed.push({
    _id: "starter-adaptation",
    _title: "Starter adaptation",
    _completed_at: new Date(0).toISOString(),
  });
  memory._milestones[0]._items = memory._milestones[0]._items
    .filter((item: any) => item._semantic_type !== "compose-and-verify-primary-experience")
    .map((item: any) => ({ ...item, _completed: true }));

  const runtime_assets = {
    _entities: [{ _id: "shopping_item" }],
    _views: [
      { _id: "main" },
      { _id: "shopping_item-list" },
      { _id: "create-shopping_item" },
    ],
    _flows: [
      { _id: "create-shopping_item" },
      { _id: "update-shopping_item" },
      { _id: "delete-shopping_item" },
      { _id: "mark_purchased" },
    ],
    _modules: [],
    _app: {
      _view_ids: ["main", "shopping_item-list", "create-shopping_item"],
      _flow_ids: [
        "create-shopping_item",
        "update-shopping_item",
        "delete-shopping_item",
        "mark_purchased",
      ],
      _entity_ids: ["shopping_item"],
      _meta: {
        _entry_view_id: "main",
        _starter_id: "dashboard",
        _starter: starter_metadata_for_id("dashboard"),
      },
    },
    _starter: starter_metadata_for_id("dashboard"),
    _current_view: starter_dashboard_view(),
  } as any;
  const patches: any[] = [];

  try {
    (_x as any).execute = async (cmd: any) => {
      if (cmd?._module === "server-xvm" && cmd?._op === "patch-project-memory") {
        patches.push(cmd);
        Object.assign(memory, cmd._params._patch);
        return { _ok: true, _result: { _memory: memory } };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "get_entity") {
        assert.equal(cmd._params?._entity_id, "shopping_item");
        return {
          _ok: true,
          _result: {
            _entity: {
              _id: "shopping_item",
              _schema: {
                name: { _type: "String" },
                quantity: { _type: "Number" },
                status: { _type: "String" },
              },
            },
          },
        };
      }
      throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
    };

    const verification = await (module as any).record_verified_guide_milestone_completions({
      _app_id: app_id,
      _env: env,
      _project_memory: memory,
      _runtime_assets: runtime_assets,
    });
    assert.equal(verification._completed, 0);
    const items = memory._milestones[0]._items;
    assert.equal(items.length, 5);
    assert.equal(items.filter((item: any) => item._completed === true).length, 4);
    assert.equal(items[4]._id, "finish-and-verify-app");
    assert.equal(items[4]._title, "Finish and verify the shopping-list experience");
    assert.equal(items[4]._completed, false);
    assert.equal(items[4]._semantic_type, "compose-and-verify-primary-experience");
    assert.ok(patches.length >= 1);

    const artifact_only_completion = await (module as any).guide_primary_experience_completion({
      _app_id: app_id,
      _env: env,
      _project_memory: memory,
      _runtime_assets: runtime_assets,
    });
    assert.equal(artifact_only_completion._complete, false);
    assert.equal(artifact_only_completion._reason, "primary_experience_missing");

    const next = new GuideRecommendationEngine().recommend({
      _app_id: app_id,
      _env: env,
      _project_memory: memory,
      _runtime_assets: runtime_assets,
      _runtime_skills: {
        _modules: [
          {
            _name: "xvibe",
            _ops: [{ _name: "compose-primary-experience" }],
          },
        ],
      },
    });
    assert.equal(next?._type, "primary-experience");
    assert.equal(next?._title, "Finish the shopping-list experience");
    assert.equal(next?._action._prompt, "Finish the shopping-list experience.");
    assert.equal(next?._action._execution_payload?._op, "compose-primary-experience");
  } finally {
    (_x as any).execute = original_execute;
  }
}

async function assert_guide_semantic_role_matching_matrix(): Promise<void> {
  const original_execute = (_x as any).execute;
  const cases = [
    {
      _entity_id: "shopping_item",
      _title: "Shopping Item",
      _semantic_view_id: "shopping_list",
      _generated_view_id: "shopping_item-list",
    },
    {
      _entity_id: "customer",
      _title: "Customer",
      _semantic_view_id: "customer_list",
      _generated_view_id: "customer-list",
    },
    {
      _entity_id: "product",
      _title: "Product",
      _semantic_view_id: "product_catalog",
      _generated_view_id: "product-list",
    },
    {
      _entity_id: "task",
      _title: "Task",
      _semantic_view_id: "task_tracker",
      _generated_view_id: "task-list",
    },
  ];

  try {
    for (const test_case of cases) {
      const module = new XVibeModule();
      const memory = confirmed_semantic_crud_memory({
        _entities: [
          {
            _id: test_case._entity_id,
            _title: test_case._title,
            _fields: ["name"],
          },
        ],
        _views: [
          {
            _id: test_case._semantic_view_id,
            _title: `${test_case._title} List`,
          },
        ],
        _flows: [
          {
            _id: `add_${test_case._entity_id}`,
            _title: `Add ${test_case._title}`,
          },
          {
            _id: `complete_${test_case._entity_id}`,
            _title: `Complete ${test_case._title}`,
          },
        ],
        _current_focus: `${test_case._title} Management`,
        _milestones: [
          {
            _id: `${test_case._entity_id}-management`,
            _title: `${test_case._title} Management`,
            _items: [
              {
                _id: `${test_case._entity_id}-model`,
                _title: `${test_case._title} model`,
                _completed: false,
                _semantic_type: "entity",
                _artifact_type: "entity",
                _entity_id: test_case._entity_id,
              },
              {
                _id: `${test_case._semantic_view_id}-view`,
                _title: `${test_case._title} list view`,
                _completed: false,
                _semantic_type: "view",
                _artifact_type: "view",
                _view_id: test_case._semantic_view_id,
              },
              {
                _id: `add-${test_case._entity_id}-behavior`,
                _title: `Add ${test_case._title} behavior`,
                _completed: false,
                _semantic_type: "flow",
                _artifact_type: "flow",
                _flow_id: `add_${test_case._entity_id}`,
              },
              {
                _id: `complete-${test_case._entity_id}-behavior`,
                _title: `Complete ${test_case._title} behavior`,
                _completed: false,
                _semantic_type: "flow",
                _artifact_type: "flow",
                _flow_id: `complete_${test_case._entity_id}`,
              },
              {
                _id: `${test_case._entity_id}-finish-and-verify`,
                _title: `Finish and verify the ${test_case._title.toLowerCase()}-list experience`,
                _completed: false,
                _semantic_type: "compose-and-verify-primary-experience",
                _artifact_type: "primary-experience",
              },
            ],
          },
        ],
      });
      const runtime_assets = {
        _entities: [{ _id: test_case._entity_id }],
        _views: [{ _id: test_case._generated_view_id }],
        _flows: [{ _id: `create-${test_case._entity_id}` }],
        _modules: [],
        _current_view: starter_dashboard_view(),
      };
      const patches: any[] = [];

      (_x as any).execute = async (cmd: any) => {
        if (cmd?._module === "server-xvm" && cmd?._op === "get_entity") {
          assert.equal(cmd._params?._entity_id, test_case._entity_id);
          return {
            _ok: true,
            _result: {
              _entity: {
                _id: test_case._entity_id,
                _schema: {
                  name: { _type: "String" },
                },
              },
            },
          };
        }
        if (cmd?._module === "server-xvm" && cmd?._op === "patch-project-memory") {
          patches.push(cmd);
          Object.assign(memory, cmd._params._patch);
          return { _ok: true, _result: { _memory: memory } };
        }
        throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
      };

      const role_match = match_guide_runtime_artifact({
        _runtime_assets: runtime_assets,
        _project_memory: memory,
        _type: "view",
        _id: test_case._semantic_view_id,
      });
      assert.equal(role_match._canonical_id, test_case._generated_view_id);

      const flow_match = match_guide_runtime_artifact({
        _runtime_assets: runtime_assets,
        _project_memory: memory,
        _type: "flow",
        _id: `add_${test_case._entity_id}`,
      });
      assert.equal(flow_match._canonical_id, `create-${test_case._entity_id}`);

      await (module as any).record_verified_guide_milestone_completions({
        _app_id: `guide-role-${test_case._entity_id}`,
        _env: "test",
        _project_memory: memory,
        _runtime_assets: runtime_assets,
      });

      const items = memory._milestones[0]._items;
      assert.equal(items[0]._completed, true);
      assert.equal(items[1]._completed, true);
      assert.equal(items[2]._completed, true);
      assert.equal(items[3]._completed, false);
      assert.equal(items[4]._completed, false);
      assert.ok(patches.length >= 3);

      const next = new GuideRecommendationEngine().recommend({
        _project_memory: memory,
        _runtime_assets: runtime_assets,
        _runtime_skills: {
          _modules: [
            {
              _name: "xvibe",
              _ops: [{ _name: "compose-primary-experience" }],
            },
          ],
        },
      });
      assert.equal(next?._type, "flow");

      runtime_assets._flows.push({ _id: `complete_${test_case._entity_id}` });
      items[3]._completed = true;
      const final_next = new GuideRecommendationEngine().recommend({
        _project_memory: memory,
        _runtime_assets: runtime_assets,
        _runtime_skills: {
          _modules: [
            {
              _name: "xvibe",
              _ops: [{ _name: "compose-primary-experience" }],
            },
          ],
        },
      });
      assert.equal(final_next?._type, "primary-experience");
      assert.equal(final_next?._title.startsWith("Finish the "), true);
      assert.equal(final_next?._action._execution_payload?._op, "compose-primary-experience");
    }
  } finally {
    (_x as any).execute = original_execute;
  }
}

async function assert_confirmed_task_guide_entity_artifact_execution(): Promise<void> {
  const app_id = "guide-task-empty-app-e2e";
  const env = "test";
  const conversation_id = "task-guide-e2e";
  const work_folder = await mkdtemp(path.join(tmpdir(), "xvibe-task-guide-e2e-"));
  const apps_root = path.join(work_folder, "xvm", "apps");
  const original_get_module = (_x as any).getModule;
  const original_execute = (_x as any).execute;
  const module = new XVibeModule();
  const ready_plan = await ready_task_list_plan();
  let memory: any = {
    _version: 1,
    _stage: "planning",
    _vision: ready_plan._initial_vision,
    _goal: ready_plan._goal,
    _current_focus: "",
    _completed: [],
    _milestones: [],
    _parking_lot: [],
    _decisions: [],
    _notes: [],
    _updated_at: new Date(0).toISOString(),
  };
  const state = {
    _entities: {} as Record<string, any>,
    _views: {} as Record<string, any>,
    _flows: {} as Record<string, any>,
    _set_entity_calls: [] as any[],
    _patches: [] as any[],
    _fail_next_entity_write: false,
  };

  function task_model_completed(): boolean {
    for (const milestone of memory._milestones ?? []) {
      for (const item of milestone._items ?? []) {
        if (
          typeof item?._title === "string" &&
          /task\s+model/iu.test(item._title)
        ) {
          return item._completed === true;
        }
      }
    }
    return false;
  }

  function semantic_task_entity(): any {
    return memory._semantic_generation_plan?._entities?.find((entity: any) =>
      entity?._id === "task"
    );
  }

  function semantic_field_descriptors(): Array<{ _name: string }> {
    return (semantic_task_entity()?._fields ?? [])
      .map((field: any) =>
        typeof field === "string"
          ? { _name: field }
          : typeof field?._name === "string"
            ? { _name: field._name }
            : undefined
      )
      .filter(Boolean);
  }

  try {
    (_x as any).getModule = (name: string) => {
      if (name === "server-xvm") {
        return {
          _work_folder: work_folder,
          _apps_root: apps_root,
        };
      }
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };
    (_x as any).execute = async (cmd: any) => {
      if (cmd?._module !== "server-xvm") {
        throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
      }

      if (cmd._op === "get-project-memory") {
        return { _ok: true, _result: { _memory: memory } };
      }
      if (cmd._op === "patch-project-memory") {
        state._patches.push(cmd);
        Object.assign(memory, cmd._params._patch);
        return { _ok: true, _result: { _memory: memory } };
      }
      if (cmd._op === "get_app") {
        return {
          _ok: true,
          _result: {
            _entity_ids: Object.keys(state._entities),
            _view_ids: Object.keys(state._views),
            _flow_ids: Object.keys(state._flows),
          },
        };
      }
      if (cmd._op === "list_entities") {
        return {
          _ok: true,
          _result: {
            _entities: Object.keys(state._entities).map((_id) => ({ _id })),
          },
        };
      }
      if (cmd._op === "get_entity") {
        const entity_id = cmd._params?._entity_id;
        return state._entities[entity_id]
          ? { _ok: true, _result: { _entity: state._entities[entity_id] } }
          : { _ok: false, _error: "not_found" };
      }
      if (cmd._op === "set_entity") {
        state._set_entity_calls.push(cmd);
        if (state._fail_next_entity_write) {
          state._fail_next_entity_write = false;
          return {
            _ok: false,
            _error: {
              _code: "E_TEST_ENTITY_WRITE_FAILED",
              _message: "Test entity write failed.",
              _path: path.join(apps_root, env, app_id, "entities", "task.json"),
            },
          };
        }
        const entity = cmd._params?._entity;
        if (typeof entity?._id === "string") {
          state._entities[entity._id] = entity;
        }
        return { _ok: true, _result: { _entity: entity } };
      }
      if (cmd._op === "delete_entity") {
        const entity_id = cmd._params?._entity_id;
        if (typeof entity_id === "string") {
          delete state._entities[entity_id];
        }
        return { _ok: true, _result: { _entity_id: entity_id } };
      }
      if (cmd._op === "get_view") {
        const view_id = cmd._params?._view_id;
        return state._views[view_id]
          ? { _ok: true, _result: { _view: state._views[view_id] } }
          : { _ok: false, _error: "not_found" };
      }
      if (cmd._op === "list_flows") {
        return {
          _ok: true,
          _result: {
            _flows: Object.keys(state._flows).map((_id) => ({ _id })),
          },
        };
      }
      if (cmd._op === "get_flow") {
        const flow_id = cmd._params?._flow_id;
        return state._flows[flow_id]
          ? { _ok: true, _result: { _flow: state._flows[flow_id] } }
          : { _ok: false, _error: "not_found" };
      }
      throw new Error(`Unexpected server-xvm op ${cmd._op}`);
    };

    await (module as any)._create_conversation({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
      },
    });

    const confirm_result = await (module as any)._confirm_project_plan({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
        _project_plan: ready_plan,
      },
    });
    assert.equal(confirm_result._ok, true);
    assert.equal(memory._stage, "building");
    assert.equal(semantic_task_entity()?._title, "Task");
    assert.ok(semantic_field_descriptors().some((field) => field._name === "priority"));

    const recommendation_result = await (module as any)._get_guide_recommendation({
      _params: {
        _app_id: app_id,
        _env: env,
      },
    });
    const recommendation = recommendation_result._recommendation;
    assert.equal(recommendation?._type, "crud");
    assert.equal(recommendation?._title, "Set up task management");
    assert.match(recommendation?._action._prompt ?? "", /^Create Task CRUD with fields:/u);
    assert.equal((recommendation?._reason ?? "").includes("CRUD"), false);
    assert.notEqual(
      recommendation?._action._prompt,
      "Create flow task-model.",
    );

    const append_result = await (module as any)._append_message({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
        _message: {
          _role: "user",
          _text: recommendation._action._prompt,
          _metadata: {
            _source: "xstudio.guide.do-it",
            _guide_recommendation: recommendation,
          },
        },
      },
    });
    assert.equal(append_result._ok, true);

    const analyze_result = await (module as any)._analyze_message({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
        _message: recommendation._action._prompt,
        _runtime_context: {
          _guide_active_recommendation: recommendation,
        },
      },
    });
    assert.equal(analyze_result._ok, true);
    assert.equal(analyze_result._result._message._metadata._intent_processor, "CrudProcessor");
    assert.equal(analyze_result._intent._artifact_type, "execution-graph");
    assert.equal(analyze_result._intent._artifact_request._entity_name, "task");
    assert.equal(analyze_result._intent._actions[0]?._execution_payload?._op, "execute-execution-graph");

    const entity_artifact_request = {
      _operation: "create",
      _entity_name: "task",
      _entity_title: "Task",
      _fields: semantic_field_descriptors(),
    };
    assert.equal(task_model_completed(), false);

    const missing_context_result = await (module as any)._apply_artifact_request({
        _params: {
          _env: env,
          _artifact_type: "entity",
          _artifact_request: entity_artifact_request,
        },
      });
    assert.equal(missing_context_result._ok, false);
    assert.equal(missing_context_result._error._code, "E_XVIBE_ARTIFACT_REQUEST_INVALID");
    assert.equal(missing_context_result._error._stage, "validation");
    assert.equal(missing_context_result._error._recoverable, true);

    const artifact_message_id = analyze_result._result._message._id;
    state._fail_next_entity_write = true;
    const failed_apply = await (module as any)._apply_artifact_request({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
        _message_id: artifact_message_id,
        _artifact_type: "entity",
        _artifact_request: entity_artifact_request,
      },
    });
    assert.equal(failed_apply._ok, false);
    assert.equal(failed_apply._error._code, "E_XVIBE_SERVER_XVM_ERROR");
    assert.equal(failed_apply._error._stage, "persistence");
    assert.equal(failed_apply._error._recoverable, true);
    assert.ok(failed_apply._error._debug);
    assert.equal(JSON.stringify(failed_apply._error._details ?? {}).includes(apps_root), false);
    assert.equal(Object.keys(state._entities).includes("task"), false);
    assert.equal(task_model_completed(), false);

    const successful_apply = await (module as any)._apply_artifact_request({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
        _message_id: artifact_message_id,
        _artifact_type: "entity",
        _artifact_request: entity_artifact_request,
      },
    });
    assert.equal(successful_apply._ok, true, JSON.stringify(successful_apply));
    assert.equal(successful_apply._entity_name, "task");
    assert.equal(successful_apply._entity_title, "Task");
    assert.equal(successful_apply._path, path.join(apps_root, env, app_id, "entities", "task.json"));
    assert.equal(state._set_entity_calls[1]._params._app_id, app_id);
    assert.equal(state._set_entity_calls[1]._params._env, env);
    assert.deepEqual(
      state._set_entity_calls[1]._params._entity._schema,
      Object.fromEntries(semantic_field_descriptors().map((field) => [
        field._name,
        { _type: "String" },
      ])),
    );
    assert.equal(task_model_completed(), true);

    const set_entity_call_count = state._set_entity_calls.length;
    const idempotent_retry = await (module as any)._apply_artifact_request({
      _params: {
        _app_id: app_id,
        _env: env,
        _artifact_type: "entity",
        _artifact_request: entity_artifact_request,
      },
    });
    assert.equal(idempotent_retry._ok, true);
    assert.equal(idempotent_retry._already_exists, true);
    assert.equal(idempotent_retry._updated, false);
    assert.equal(state._set_entity_calls.length, set_entity_call_count);

    delete state._entities.task._schema.priority;
    const repair_retry = await (module as any)._apply_artifact_request({
      _params: {
        _app_id: app_id,
        _env: env,
        _artifact_type: "entity",
        _artifact_request: entity_artifact_request,
      },
    });
    assert.equal(repair_retry._ok, true);
    assert.equal(repair_retry._already_exists, true);
    assert.equal(repair_retry._updated, true);
    assert.deepEqual(state._entities.task._schema.priority, { _type: "String" });

    state._entities.task = { _id: "task" };
    const corrupt_existing = await (module as any)._apply_artifact_request({
      _params: {
        _app_id: app_id,
        _env: env,
        _artifact_type: "entity",
        _artifact_request: entity_artifact_request,
      },
    });
    assert.equal(corrupt_existing._ok, true, JSON.stringify(corrupt_existing));
    assert.equal(corrupt_existing._already_exists, true);
    assert.equal(corrupt_existing._updated, true);
    assert.deepEqual(
      state._entities.task._schema,
      Object.fromEntries(semantic_field_descriptors().map((field) => [
        field._name,
        { _type: "String" },
      ])),
    );

    state._entities.orphan = { _id: "orphan" };
    const unrepairable_existing = await (module as any)._apply_artifact_request({
      _params: {
        _app_id: app_id,
        _env: env,
        _artifact_type: "entity",
        _artifact_request: {
          _operation: "create",
          _entity_name: "orphan",
        },
      },
    });
    assert.equal(unrepairable_existing._ok, false);
    assert.equal(unrepairable_existing._error._code, "E_XVIBE_ENTITY_SCHEMA_UNAVAILABLE");
    assert.equal(unrepairable_existing._error._stage, "verification");
    assert.equal(unrepairable_existing._error._recoverable, true);
  } finally {
    (_x as any).getModule = original_get_module;
    (_x as any).execute = original_execute;
    await rm(work_folder, { recursive: true, force: true });
  }
}

function assert_structural_validation_failures(): void {
  const duplicate_question = valid_shopping_list_contract();
  duplicate_question._questions = [
    duplicate_question._questions[0],
    duplicate_question._questions[0],
  ];
  let validation = validate_xvibe_initial_planning_output(duplicate_question);
  assert.equal(validation._ok, false);
  assert.match(validation._ok ? "" : validation._errors.join(","), /duplicate_id:questions:primary_user/u);

  const invalid_lifecycle = valid_shopping_list_contract();
  invalid_lifecycle._planning_status = "complete";
  validation = validate_xvibe_initial_planning_output(invalid_lifecycle);
  assert.equal(validation._ok, false);
  assert.match(validation._ok ? "" : validation._errors.join(","), /complete_current_question_not_cleared/u);

  const invalid_option = valid_shopping_list_contract();
  invalid_option._answers.primary_user._value = ["Sales"];
  validation = validate_xvibe_initial_planning_output(invalid_option);
  assert.equal(validation._ok, false);
  assert.match(validation._ok ? "" : validation._errors.join(","), /answer_option_invalid:primary_user/u);
}

async function assert_shopping_list_pipeline_contract(): Promise<void> {
  const output = await analyze_prompt("I want to build shopping list for myself");

  assert.equal(output._selected_app_type, "custom");
  assert.equal(output._inferred_archetype, "personal_list");
  assert.equal(output._scope, "personal");
  assert_fact_includes(output, "primary_user", "self");
  const primary_user_value =
    output._answers.primary_user?._value;
  assert.ok(Array.isArray(primary_user_value));
  const primary_user_answers = primary_user_value as string[];
  assert.equal(primary_user_answers[0], "Self");
  assert.equal(has_entity(output, "shopping_item"), true);
  assert.equal(has_entity(output, "list-item"), false);
  assert.equal(has_view(output, "shopping_list"), true);
  assert.equal(has_view(output, "frequent-items"), false);
  assert.equal(has_flow(output, "add_shopping_item"), true);
  assert.equal(has_flow(output, "edit_shopping_item"), true);
  assert.equal(has_flow(output, "delete_shopping_item"), true);
  assert.equal(has_flow(output, "mark_purchased"), true);
  assert.equal(has_flow(output, "add-list-item"), false);
  assert.equal(has_flow(output, "mark-item-complete"), false);
  assert.equal(has_milestone(output, "list-basics"), false);
  assert.equal(has_milestone(output, "record_management_basics"), false);
  assert.doesNotMatch(output._goal, /business|record management/iu);

  const first_question_options =
    output._current_question?._options?.map((option) => option._label) ?? [];
  assert.deepEqual(
    first_question_options.filter((option) =>
      ["Sales", "Managers", "Support", "Customers"].includes(option)
    ),
    [],
  );
}

function assert_task_list_artifacts(output: XVibeInitialPlanningOutput): void {
  assert.equal(output._selected_app_type, "custom");
  assert.equal(output._inferred_archetype, "personal_list");
  assert.equal(has_entity(output, "task"), true);
  assert.equal(has_view(output, "todo_list"), true);
  assert.equal(has_flow(output, "add_task"), true);
  assert.equal(has_flow(output, "complete_task"), true);
  assert.equal(has_flow(output, "uncomplete_task"), true);
  assert.equal(has_flow(output, "edit_task"), true);
  assert.equal(has_flow(output, "delete_task"), true);
  assert.equal(has_milestone(output, "working_task_list"), true);
  assert.equal(has_entity(output, "item"), false);
  assert.equal(has_view(output, "main"), false);
  assert.equal(has_view(output, "item-list"), false);
  assert.equal(has_flow(output, "add-item"), false);
  assert.equal(has_milestone(output, "custom-app-direction"), false);
  assert.equal(output._warnings.includes("ambiguous_custom_requires_clarification"), false);
  assert.doesNotMatch(output._goal, /clarify|business|record management/iu);
}

async function assert_task_list_pipeline_contract(): Promise<void> {
  const prompts: Array<{
    _prompt: string;
    _scope?: XVibeInitialPlanningScope;
  }> = [
    { _prompt: "I want to build to do list", _scope: "personal" },
    { _prompt: "Create a to-do list", _scope: "personal" },
    { _prompt: "Build a todo app", _scope: "personal" },
    { _prompt: "I need a task list", _scope: "personal" },
    { _prompt: "Create a checklist", _scope: "personal" },
    { _prompt: "A task tracker for our team", _scope: "team" },
  ];

  for (const input of prompts) {
    const output = await analyze_prompt(input._prompt);
    assert_task_list_artifacts(output);
    if (input._scope) assert.equal(output._scope, input._scope, input._prompt);
    assert_fact_includes(output, "core_concept", "task_manager");
    assert_fact_includes(output, "core_entities", "Tasks");
    assert_current_question(output, "list_structure");
    assert.equal(output._current_question?._label, "List structure");
    assert.match(output._current_question?._question ?? "", /to-do list|one list/iu);
    assert.deepEqual(
      output._questions.flatMap((question) => question._options?.map((option) => option._label) ?? [])
        .filter((option) => ["Sales", "Managers", "Support", "Customers"].includes(option)),
      [],
    );
  }

  let output = await analyze_prompt("I want to build to do list");
  const single = apply_answer_direct(output, "list_structure", "One list");
  assert.equal(single._answers.list_structure._value, "single");
  assert.equal(has_entity(single, "task_list"), false);
  assert.equal(has_view(single, "task_list_overview"), false);
  assert.equal(has_flow(single, "create_task_list"), false);
  assert.equal(has_flow(single, "rename_task_list"), false);
  assert.equal(has_flow(single, "delete_task_list"), false);
  assert.equal(has_flow(single, "select_task_list"), false);
  assert.equal(entity_fields(single, "task").includes("task_list_id"), false);
  assert_current_question(single, "list_item_fields");
  assert.equal(single._current_question?._label, "Task details");
  let readiness = evaluate_xvibe_initial_planning_confirmation_readiness(single);
  assert.equal(readiness._ready, false);
  assert.ok(readiness._blockers.some((blocker) =>
    blocker._id === "current_question_active" ||
    blocker._id === "required_decision_unresolved:list_item_fields"
  ));

  const multiple = apply_answer_direct(output, "list_structure", "Multiple named lists");
  assert.equal(has_entity(multiple, "task_list"), true);
  assert.equal(has_view(multiple, "task_list_overview"), true);
  assert.equal(has_flow(multiple, "create_task_list"), true);
  assert.equal(entity_fields(multiple, "task").includes("task_list_id"), true);

  output = single;
  output = apply_answer_direct(output, "list_item_fields", ["Priority", "Due date"]);
  assert.equal(entity_fields(output, "task").includes("priority"), true);
  assert.equal(entity_fields(output, "task").includes("due_date"), true);
  output = apply_answer_direct(output, "completed_item_behavior", "Hide them");
  assert.equal(output._current_question, null);
  assert.equal(output._planning_status, "complete");
  assert.equal(output._status, "ready-for-confirmation");
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(output);
  assert.equal(readiness._ready, true);
  assert.deepEqual(readiness._blockers, []);
  assert.ok(readiness._summary._proposed_entities.includes("task"));
  assert.ok(readiness._summary._proposed_views.includes("todo_list"));
  assert.ok(readiness._summary._proposed_flows.includes("add_task"));
}

async function analyze_prompt(
  prompt: string,
  selected_app_type?: XVibeInitialPlanningSelectedAppType,
): Promise<XVibeInitialPlanningOutput> {
  const engine = new XVibeIntentEngine();
  const result = await engine.analyze({
    _message: prompt,
    _runtime_context: {
      _app_id: "planning-contract-test",
      _env: "default",
      _stage: "planning",
    },
    ...(selected_app_type ? { _metadata: { _selected_app_type: selected_app_type } } : {}),
  });

  assert.equal(result._ok, true);
  assert.equal(result._processor, "PlanningProcessor");
  const plan = result._intent?._artifact_request;
  assert.ok(plan && typeof plan === "object");

  const validation = validate_xvibe_initial_planning_output(plan);
  assert.equal(
    validation._ok,
    true,
    validation._ok ? "" : validation._errors.join(","),
  );
  if (!validation._ok) {
    throw new Error(validation._errors.join(","));
  }

  return validation._output;
}

function planner_v2_concept(input: {
  _id: string;
  _kind: XVibePlannerV2SemanticInterpretation["_concepts"][number]["_kind"];
  _label: string;
  _description?: string;
  _attributes?: Record<string, unknown>;
  _relations?: XVibePlannerV2SemanticInterpretation["_concepts"][number]["_relations"];
}): XVibePlannerV2SemanticInterpretation["_concepts"][number] {
  return {
    _concept_id: input._id,
    _kind: input._kind,
    _label: input._label,
    ...(input._description ? { _description: input._description } : {}),
    ...(input._attributes ? { _attributes: input._attributes } : {}),
    ...(input._relations ? { _relations: input._relations } : {}),
    _aliases: [],
    _provenance: {
      _source: "model",
      _confidence: {
        _score: 0.86,
      },
    },
  };
}

function planner_v2_semantic_fixture(
  purpose: string,
  concepts: XVibePlannerV2SemanticInterpretation["_concepts"],
  domain_label?: string,
): XVibePlannerV2SemanticInterpretation {
  return {
    _type: "xvibe-planner-v2-semantic-interpretation",
    _purpose: purpose,
    _summary: purpose,
    ...(domain_label ? { _domain_label: domain_label } : {}),
    _concepts: concepts,
    _unresolved_information: [],
    _confidence: {
      _score: 0.88,
      _reason: "test fixture semantic interpretation",
    },
    _provenance: {
      _source: "model",
      _confidence: {
        _score: 0.88,
      },
    },
  };
}

function planner_v2_fixture_for_message(message: string): XVibePlannerV2SemanticInterpretation {
  const normalized = message.toLocaleLowerCase();
  if (
    normalized.includes("protein") &&
    normalized.includes("for each entry") &&
    normalized.includes("when i ate")
  ) {
    return planner_v2_semantic_fixture(
      "Track daily protein intake by food entry",
      [
        planner_v2_concept({
          _id: "record_food_entry",
          _kind: "record",
          _label: "food entry",
        }),
        planner_v2_concept({
          _id: "metric_total_daily_protein_grams",
          _kind: "metric",
          _label: "total daily protein grams",
          _attributes: {
            _metric_role: "derived",
            _operation: "sum",
            _period: "daily",
          },
          _relations: [
            {
              _relation: "sum_of",
              _target_concept_id: "metric_protein_per_entry_grams",
            },
          ],
        }),
        planner_v2_concept({
          _id: "metric_protein_per_entry_grams",
          _kind: "metric",
          _label: "protein per entry grams",
          _attributes: {
            _metric_role: "source",
            _unit: "grams",
          },
        }),
        planner_v2_concept({
          _id: "unit_grams",
          _kind: "unit",
          _label: "grams",
        }),
        planner_v2_concept({
          _id: "time_daily",
          _kind: "time",
          _label: "daily",
        }),
        planner_v2_concept({
          _id: "time_when_eaten",
          _kind: "time",
          _label: "when eaten",
        }),
        planner_v2_concept({
          _id: "action_log_food_entry",
          _kind: "action",
          _label: "log food entry",
        }),
      ],
      "nutrition tracking",
    );
  }
  if (normalized.includes("protein")) {
    return planner_v2_semantic_fixture(
      "Track daily protein intake",
      [
        planner_v2_concept({
          _id: "record_protein_intake_entry",
          _kind: "record",
          _label: "protein intake entry",
        }),
        planner_v2_concept({
          _id: "metric_protein",
          _kind: "metric",
          _label: "protein",
        }),
        planner_v2_concept({
          _id: "unit_grams",
          _kind: "unit",
          _label: "grams",
        }),
        planner_v2_concept({
          _id: "time_daily",
          _kind: "time",
          _label: "daily",
        }),
        planner_v2_concept({
          _id: "action_log_intake",
          _kind: "action",
          _label: "log intake",
        }),
        planner_v2_concept({
          _id: "action_review_history",
          _kind: "action",
          _label: "review history",
        }),
        planner_v2_concept({
          _id: "goal_daily_target",
          _kind: "goal",
          _label: "daily target",
        }),
      ],
      "nutrition tracking",
    );
  }
  if (normalized.includes("calories")) {
    return planner_v2_semantic_fixture(
      "Track daily calorie intake",
      [
        planner_v2_concept({
          _id: "record_calorie_entry",
          _kind: "record",
          _label: "calorie entry",
        }),
        planner_v2_concept({
          _id: "metric_calories",
          _kind: "metric",
          _label: "calories",
        }),
        planner_v2_concept({
          _id: "time_daily",
          _kind: "time",
          _label: "daily",
        }),
      ],
      "nutrition tracking",
    );
  }
  if (normalized.includes("monthly sales")) {
    return planner_v2_semantic_fixture(
      "Show monthly sales, active customers, and revenue growth",
      [
        planner_v2_concept({
          _id: "metric_sales",
          _kind: "metric",
          _label: "sales",
        }),
        planner_v2_concept({
          _id: "metric_active_customers",
          _kind: "metric",
          _label: "active customers",
        }),
        planner_v2_concept({
          _id: "metric_revenue_growth",
          _kind: "metric",
          _label: "revenue growth",
        }),
        planner_v2_concept({
          _id: "time_monthly",
          _kind: "time",
          _label: "monthly",
        }),
      ],
      "business metrics",
    );
  }
  if (normalized.includes("deploying xpell applications")) {
    return planner_v2_semantic_fixture(
      "Manage Xpell application deployments and status checks from a CLI",
      [
        planner_v2_concept({
          _id: "domain_deployment",
          _kind: "domain",
          _label: "deployment",
        }),
        planner_v2_concept({
          _id: "entity_xpell_application",
          _kind: "entity",
          _label: "Xpell application",
        }),
        planner_v2_concept({
          _id: "action_deploy_application",
          _kind: "action",
          _label: "deploy application",
        }),
        planner_v2_concept({
          _id: "action_check_deployment_status",
          _kind: "action",
          _label: "check deployment status",
        }),
        planner_v2_concept({
          _id: "concept_cli",
          _kind: "action",
          _label: "CLI command surface",
        }),
      ],
      "deployment tooling",
    );
  }
  if (normalized.includes("bonsai")) {
    return planner_v2_semantic_fixture(
      "Track watering and pruning for bonsai trees",
      [
        planner_v2_concept({
          _id: "entity_bonsai_tree",
          _kind: "entity",
          _label: "bonsai tree",
        }),
        planner_v2_concept({
          _id: "record_care_event",
          _kind: "record",
          _label: "care event",
        }),
        planner_v2_concept({
          _id: "action_water_tree",
          _kind: "action",
          _label: "water tree",
        }),
        planner_v2_concept({
          _id: "action_prune_tree",
          _kind: "action",
          _label: "prune tree",
        }),
        planner_v2_concept({
          _id: "time_when",
          _kind: "time",
          _label: "when care happened",
        }),
      ],
      "bonsai care",
    );
  }
  if (normalized.includes("water") && normalized.includes("total")) {
    return planner_v2_semantic_fixture(
      "Track daily water intake",
      [
        planner_v2_concept({
          _id: "record_water_entry",
          _kind: "record",
          _label: "water entry",
        }),
        planner_v2_concept({
          _id: "metric_total_daily_water_milliliters",
          _kind: "metric",
          _label: "total daily water milliliters",
          _attributes: {
            _metric_role: "derived",
            _operation: "sum",
            _period: "daily",
          },
          _relations: [
            {
              _relation: "sum_of",
              _target_concept_id: "metric_water_per_entry_milliliters",
            },
          ],
        }),
        planner_v2_concept({
          _id: "metric_water_per_entry_milliliters",
          _kind: "metric",
          _label: "water per entry milliliters",
          _attributes: {
            _metric_role: "source",
            _unit: "milliliters",
          },
        }),
        planner_v2_concept({
          _id: "unit_milliliters",
          _kind: "unit",
          _label: "milliliters",
        }),
        planner_v2_concept({
          _id: "time_daily",
          _kind: "time",
          _label: "daily",
        }),
      ],
      "hydration tracking",
    );
  }
  if (normalized.includes("run") && normalized.includes("total distance")) {
    return planner_v2_semantic_fixture(
      "Track daily running distance",
      [
        planner_v2_concept({
          _id: "record_run",
          _kind: "record",
          _label: "run",
        }),
        planner_v2_concept({
          _id: "metric_total_daily_distance_kilometers",
          _kind: "metric",
          _label: "total daily distance kilometers",
          _attributes: {
            _metric_role: "derived",
            _operation: "sum",
            _period: "daily",
          },
          _relations: [
            {
              _relation: "sum_of",
              _target_concept_id: "metric_distance_per_run_kilometers",
            },
          ],
        }),
        planner_v2_concept({
          _id: "metric_distance_per_run_kilometers",
          _kind: "metric",
          _label: "distance per run kilometers",
          _attributes: {
            _metric_role: "source",
            _unit: "kilometers",
          },
        }),
        planner_v2_concept({
          _id: "unit_kilometers",
          _kind: "unit",
          _label: "kilometers",
        }),
        planner_v2_concept({
          _id: "time_daily",
          _kind: "time",
          _label: "daily",
        }),
      ],
      "activity tracking",
    );
  }
  if (normalized.includes("kilometers")) {
    return planner_v2_semantic_fixture(
      "Track daily running distance",
      [
        planner_v2_concept({
          _id: "record_distance_entry",
          _kind: "record",
          _label: "distance entry",
        }),
        planner_v2_concept({
          _id: "metric_distance",
          _kind: "metric",
          _label: "distance",
        }),
        planner_v2_concept({
          _id: "unit_kilometers",
          _kind: "unit",
          _label: "kilometers",
        }),
        planner_v2_concept({
          _id: "time_daily",
          _kind: "time",
          _label: "daily",
        }),
      ],
      "activity tracking",
    );
  }
  if (normalized.includes("ambiguous metrics")) {
    return planner_v2_semantic_fixture(
      "Track a record with ambiguous metrics",
      [
        planner_v2_concept({
          _id: "record_metric_entry",
          _kind: "record",
          _label: "metric entry",
        }),
        planner_v2_concept({
          _id: "metric_first_amount",
          _kind: "metric",
          _label: "first amount",
        }),
        planner_v2_concept({
          _id: "metric_second_amount",
          _kind: "metric",
          _label: "second amount",
        }),
      ],
      "ambiguous tracking",
    );
  }
  if (normalized.includes("insufficient semantics") || normalized.includes("make a tracker")) {
    return planner_v2_semantic_fixture(
      "Track an unspecified item",
      [],
      "unspecified tracking",
    );
  }
  return planner_v2_semantic_fixture(
    "Track a generic thing",
    [
      planner_v2_concept({
        _id: "record_generic_entry",
        _kind: "record",
        _label: "generic entry",
      }),
    ],
  );
}

function planner_v2_semantic_fixture_generate_json(input: {
  _calls?: XVibePlannerV2SemanticGenerateJsonInput[];
  _malformed?: boolean;
} = {}): XVibePlannerV2SemanticGenerateJson {
  return async (generate_input) => {
    input._calls?.push(generate_input);
    if (input._malformed) {
      return {
        _text: JSON.stringify({
          _purpose: "invalid executable semantic output",
          _module: "xvibe",
          _op: "generate-app",
          _params: {},
        }),
      };
    }
    return {
      _text: JSON.stringify(planner_v2_fixture_for_message(generate_input.prompt)),
    };
  };
}

function planner_v2_canonical_from_result(
  result: Awaited<ReturnType<XVibeIntentEngine["analyze"]>>,
): XVibePlannerV2CanonicalApplicationPlan {
  assert.equal(result._ok, true);
  assert.equal(result._processor, "PlannerStrategyRouter");
  const plan = result._intent?._artifact_request as XVibeInitialPlanningOutput | undefined;
  assert.ok(plan, "V2 plan missing");
  assert.equal(plan._planner_version, "v2");
  const canonical = plan._canonical_application_plan;
  assert.ok(canonical, "V2 canonical plan missing");
  const validation =
    validate_xvibe_planner_v2_canonical_application_plan(canonical);
  assert.equal(
    validation._ok,
    true,
    validation._ok ? "" : validation._errors.join(","),
  );
  if (!validation._ok) throw new Error(validation._errors.join(","));
  return validation._value;
}

function planner_v2_concept_text(
  canonical: XVibePlannerV2CanonicalApplicationPlan,
): string {
  return JSON.stringify(canonical._intent?._concepts ?? canonical._concepts)
    .toLocaleLowerCase();
}

function planner_v2_primary_entity(
  canonical: XVibePlannerV2CanonicalApplicationPlan,
) {
  const entity = canonical._compiled_application._entities[0];
  assert.ok(entity, "Planner V2 canonical plan missing primary entity");
  return entity;
}

function planner_v2_field_ids(
  canonical: XVibePlannerV2CanonicalApplicationPlan,
): string[] {
  return planner_v2_primary_entity(canonical)._fields ?? [];
}

function assert_planner_v2_tracker_source_metric(input: {
  _canonical: XVibePlannerV2CanonicalApplicationPlan;
  _field_id: string;
  _derived_field_pattern: RegExp;
  _aggregation_title?: string;
}): void {
  const entity = planner_v2_primary_entity(input._canonical);
  const fields = entity._fields ?? [];
  assert.ok(fields.includes(input._field_id), `${input._field_id} missing`);
  assert.equal(
    fields.some((field_id) => input._derived_field_pattern.test(field_id)),
    false,
    "derived metric was persisted as an entity field",
  );
  assert.equal(
    (entity._fields_detailed ?? []).filter((field) => field._type === "number").length,
    1,
    "tracker should persist exactly one source metric field",
  );
  const aggregation = input._canonical._compiled_application._tracker?._aggregations[0];
  assert.equal(aggregation?._operation, "sum");
  assert.equal(aggregation?._metric_field_id, input._field_id);
  assert.equal(aggregation?._period, "daily");
  if (input._aggregation_title) {
    assert.equal(aggregation?._label, input._aggregation_title);
  }
}

async function assert_planner_version_phase1_contracts(): Promise<void> {
  const default_result = await new XVibeIntentEngine().analyze({
    _message: "I want to build shopping list for myself",
    _runtime_context: {
      _app_id: "planner-version-default",
      _env: "default",
      _stage: "planning",
    },
  });
  assert.equal(default_result._ok, true);
  assert.equal(default_result._processor, "PlanningProcessor");
  const default_plan = default_result._intent?._artifact_request;
  assert.ok(default_plan && typeof default_plan === "object");
  assert.equal(default_plan._planner_version, undefined);
  assert.equal(normalize_xvibe_planner_version(default_plan._planner_version), "v1");

  const explicit_v1_result = await new XVibeIntentEngine().analyze({
    _message: "I want to build shopping list for myself",
    _runtime_context: {
      _app_id: "planner-version-explicit-v1",
      _env: "default",
      _stage: "planning",
      _planner_version: "v1",
    },
  });
  assert.equal(explicit_v1_result._ok, true);
  assert.equal(explicit_v1_result._processor, "PlanningProcessor");
  assert.equal(explicit_v1_result._intent?._artifact_request?._planner_version, "v1");
  assert.equal(
    explicit_v1_result._intent?._artifact_request?._inferred_archetype,
    default_plan._inferred_archetype,
  );
  assert.equal(
    explicit_v1_result._intent?._artifact_request?._current_question?._id,
    default_plan._current_question?._id,
  );

  const explicit_v2_result = await new XVibeIntentEngine({
    _planner_v2_generate_json: planner_v2_semantic_fixture_generate_json(),
  }).analyze({
    _message: "I want to track a thing",
    _runtime_context: {
      _app_id: "planner-version-explicit-v2",
      _env: "default",
      _stage: "planning",
      _planner_version: "v2",
      _runtime_assets: {
        _starter: {
          _id: "list",
          _title: "List / Tracker",
          _entry_view_id: "main",
        },
      },
    },
  });
  assert.equal(explicit_v2_result._ok, true);
  assert.equal(explicit_v2_result._processor, "PlannerStrategyRouter");
  assert.equal(explicit_v2_result._intent?._reason, "planner_v2_semantic_interpreted");
  const v2_plan = explicit_v2_result._intent?._artifact_request;
  assert.equal(v2_plan?._planner_version, "v2");
  assert.equal(v2_plan?._planning_status, "complete");
  assert.equal((v2_plan as any)?._metadata?._semantic_status, "interpreted");
  assert.equal((v2_plan as any)?._metadata?._readiness_status, "ready_for_confirmation");
  assert.equal(v2_plan?._canonical_application_plan?._planner_version, "v2");
  assert.equal(
    v2_plan?._canonical_application_plan?._capability_plan?._starter_shape,
    "tracker",
  );
  const v2_plan_validation =
    validate_xvibe_planner_v2_canonical_application_plan(
      v2_plan?._canonical_application_plan,
    );
  assert.equal(
    v2_plan_validation._ok,
    true,
    v2_plan_validation._ok ? "" : v2_plan_validation._errors.join(","),
  );

  const starter_contract = create_xvibe_planner_v2_starter_capability_contract({
    _starter_id: "dashboard",
    _title: "Dashboard",
    _entry_view_id: "main",
  });
  assert.equal(starter_contract._shape, "dashboard");
  assert.equal(
    starter_contract._capabilities.some((capability) =>
      capability._kind === "visualization"
    ),
    true,
  );
  const starter_validation =
    validate_xvibe_planner_v2_starter_capability_contract(starter_contract);
  assert.equal(
    starter_validation._ok,
    true,
    starter_validation._ok ? "" : starter_validation._errors.join(","),
  );

  const canonical: XVibePlannerV2CanonicalApplicationPlan =
    create_xvibe_planner_v2_empty_canonical_application_plan({
      _starter_capability_contract: starter_contract,
      _blocker_id: "phase1",
      _blocker_message: "V2 phase 1 contract validation.",
    });
  const canonical_validation =
    validate_xvibe_planner_v2_canonical_application_plan(canonical);
  assert.equal(
    canonical_validation._ok,
    true,
    canonical_validation._ok ? "" : canonical_validation._errors.join(","),
  );

  const resolution = resolve_xvibe_planner_version({
    _runtime_context: {
      _current_project_plan: {
        _planner_version: "v2",
      },
    },
  });
  assert.equal(resolution._planner_version, "v2");
  assert.equal(resolution._source, "current-project-plan");
}

async function assert_planner_version_survives_conversation_draft(): Promise<void> {
  const original_get_module = (_x as any).getModule;
  const work_folder = await mkdtemp(path.join(tmpdir(), "xvibe-planner-version-"));
  try {
    (_x as any).getModule = (name: string) => {
      if (name === "server-xvm") return { _work_folder: work_folder };
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };

    const conversation = await ConversationManager.createConversation({
      _params: {
        _app_id: "planner-version-app",
        _env: "test",
        _conversation_id: "planner-version-chat",
      },
    } as any);
    assert.equal(conversation._ok, true);

    const result = await new XVibeIntentEngine({
      _planner_v2_generate_json: planner_v2_semantic_fixture_generate_json(),
    }).analyze({
      _message: "I want to track a generic thing",
      _conversation_id: "planner-version-chat",
      _runtime_context: {
        _app_id: "planner-version-app",
        _env: "test",
        _stage: "planning",
        _planner_version: "v2",
        _conversation_id: "planner-version-chat",
      },
    });
    assert.equal(result._ok, true);
    assert.equal(result._processor, "PlannerStrategyRouter");

    const draft = ConversationManager.readPlanningDraft({
      _app_id: "planner-version-app",
      _env: "test",
      _conversation_id: "planner-version-chat",
    });
    assert.equal(draft?._planner_version, "v2");
    assert.equal(
      (draft?._canonical_application_plan as any)?._planner_version,
      "v2",
    );
  } finally {
    (_x as any).getModule = original_get_module;
    await rm(work_folder, { recursive: true, force: true });
  }
}

async function assert_end_planning_persists_manual_lifecycle_and_bypasses_planner_v2(): Promise<void> {
  const original_get_module = (_x as any).getModule;
  const original_execute = (_x as any).execute;
  const work_folder = await mkdtemp(path.join(tmpdir(), "xvibe-end-planning-"));
  const execute_calls: any[] = [];
  try {
    (_x as any).getModule = (name: string) => {
      if (name === "server-xvm") return { _work_folder: work_folder };
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };
    (_x as any).execute = async (cmd: any) => {
      execute_calls.push(cmd);
      if (cmd._module === "server-xvm" && cmd._op === "patch-project-memory") {
        return {
          _ok: true,
          _result: {
            _memory: {
              _version: 1,
              _stage: cmd._params._patch._stage,
              _vision: "",
              _goal: cmd._params._patch._goal ?? "",
              _current_focus: "",
              _completed: [],
              _achievements: [],
              _milestones: [],
              _parking_lot: [],
              _decisions: cmd._params._patch._decisions ?? [],
              _notes: [],
              _updated_at: "2026-09-12T00:00:00.000Z",
              ...cmd._params._patch,
            },
          },
        };
      }
      throw new Error(`Unexpected command ${cmd._module}.${cmd._op}`);
    };

    const conversation = await ConversationManager.createConversation({
      _params: {
        _app_id: "gator",
        _env: "test",
        _conversation_id: "manual-planning-chat",
      },
    } as any);
    assert.equal(conversation._ok, true);

    const blocked_draft = {
      _contract_version: XVIBE_INITIAL_PLANNING_CONTRACT_VERSION,
      _type: "project-plan",
      _stage: "planning",
      _planner_version: "v2",
      _planning_status: "blocked",
      _status: "blocked",
      _goal: "Build a legal case audit app",
      _summary: "Audit legal cases for risk, deadlines, and missing evidence.",
      _questions: [
        {
          _id: "case_scope",
          _label: "Case scope",
          _type: "single_choice",
          _question: "Should this audit one case or a portfolio of cases?",
          _required: true,
          _options: [
            { _id: "single_case", _label: "One case" },
            { _id: "portfolio", _label: "Portfolio" },
          ],
        },
      ],
      _answers: {},
      _unanswered: ["case_scope"],
      _unanswered_required_question_ids: ["case_scope"],
      _current_question: {
        _id: "case_scope",
        _label: "Case scope",
        _type: "single_choice",
        _question: "Should this audit one case or a portfolio of cases?",
        _required: true,
        _options: [
          { _id: "single_case", _label: "One case" },
          { _id: "portfolio", _label: "Portfolio" },
        ],
      },
      _proposed: {
        _entities: [{ _id: "case_audit", _title: "Case Audit" }],
        _views: [{ _id: "main", _title: "Legal Case Audit" }],
        _flows: [],
        _server_modules: [],
      },
      _canonical_application_plan: {
        _type: "xvibe-planner-v2-canonical-application-plan",
        _contract_version: 1,
        _planner_version: "v2",
        _intent: null,
        _concepts: [],
        _capability_plan: null,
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
              _id: "required_decision_unresolved:case_scope",
              _message: "Required decision remains unresolved: Case scope.",
            },
          ],
          _warnings: [],
        },
      },
    };

    ConversationManager.writePlanningDraft({
      _app_id: "gator",
      _env: "test",
      _conversation_id: "manual-planning-chat",
      _draft: blocked_draft,
    });

    const module = new XVibeModule();
    const end_result = await (module as any)._end_planning({
      _params: {
        _app_id: "gator",
        _env: "test",
        _conversation_id: "manual-planning-chat",
      },
    });
    assert.equal(end_result._ok, true);
    assert.equal(end_result._result._operation, "end-planning");
    assert.equal(end_result._result._confirmed, false);
    assert.equal(end_result._result._runtime_lifecycle._status, "completed");
    assert.equal(end_result._result._runtime_lifecycle._phase, "manual");
    assert.equal(end_result._result._memory._stage, "completed");
    assert.equal(end_result._result._memory._initial_planning_lifecycle._phase, "manual");
    assert.equal(end_result._result._memory._confirmed_initial_plan, undefined);

    const stored_draft = ConversationManager.readPlanningDraft({
      _app_id: "gator",
      _env: "test",
      _conversation_id: "manual-planning-chat",
    });
    assert.equal(stored_draft?._goal, blocked_draft._goal);
    assert.deepEqual(stored_draft?._unanswered, ["case_scope"]);
    assert.equal((stored_draft?._canonical_application_plan as any)?._planner_version, "v2");
    assert.equal((stored_draft?._runtime_lifecycle as any)?._status, "completed");
    assert.equal((stored_draft?._runtime_lifecycle as any)?._phase, "manual");

    assert.equal(
      execute_calls.some((cmd) =>
        String(cmd._op ?? "").includes("generate") ||
        String(cmd._op ?? "").includes("materialize") ||
        String(cmd._op ?? "").includes("build")
      ),
      false,
    );
    assert.equal(
      execute_calls.filter((cmd) =>
        cmd._module === "server-xvm" &&
        cmd._op === "patch-project-memory" &&
        cmd._params?._patch?._stage === "completed"
      ).length,
      1,
    );

    const post_end_route = await new XVibeIntentEngine({
      _planner_v2_generate_json: planner_v2_semantic_fixture_generate_json(),
    }).analyze({
      _message: "Change the main title to Legal Case Audit",
      _conversation_id: "manual-planning-chat",
      _runtime_context: {
        _app_id: "gator",
        _env: "test",
        _stage: "completed",
        _planner_version: "v2",
        _conversation_id: "manual-planning-chat",
        _project_memory: end_result._result._memory,
        _current_project_plan: stored_draft,
      },
    });
    assert.notEqual(post_end_route._processor, "PlannerStrategyRouter");
    assert.notEqual(post_end_route._processor, "PlanningSessionProcessor");
    assert.notEqual(post_end_route._intent?._artifact_type, "project-plan");

    execute_calls.length = 0;
    const resume_result = await (module as any)._resume_planning({
      _params: {
        _app_id: "gator",
        _env: "test",
        _conversation_id: "manual-planning-chat",
      },
    });
    assert.equal(resume_result._ok, true);
    assert.equal(resume_result._result._operation, "resume-planning");
    assert.equal(resume_result._result._runtime_lifecycle._status, "planning");
    assert.equal(resume_result._result._memory._stage, "planning");
  } finally {
    (_x as any).getModule = original_get_module;
    (_x as any).execute = original_execute;
    await rm(work_folder, { recursive: true, force: true });
  }
}

async function analyze_planner_v2_semantic(input: {
  _message: string;
  _starter_id: string;
  _starter_title?: string;
  _calls?: XVibePlannerV2SemanticGenerateJsonInput[];
  _malformed?: boolean;
  _current_plan?: XVibePlannerV2CanonicalApplicationPlan;
}): Promise<Awaited<ReturnType<XVibeIntentEngine["analyze"]>>> {
  return new XVibeIntentEngine({
    _planner_v2_generate_json: planner_v2_semantic_fixture_generate_json({
      _calls: input._calls,
      _malformed: input._malformed,
    }),
  }).analyze({
    _message: input._message,
    _runtime_context: {
      _app_id: `planner-v2-semantic-${input._starter_id}`,
      _env: "test",
      _stage: "planning",
      _planner_version: "v2",
      ...(input._current_plan
        ? {
          _current_project_plan: {
            _planner_version: "v2",
            _canonical_application_plan: input._current_plan,
          },
        }
        : {}),
      _runtime_assets: {
        _starter: {
          _id: input._starter_id,
          ...(input._starter_title ? { _title: input._starter_title } : {}),
          _entry_view_id: "main",
        },
      },
    },
  });
}

async function assert_planner_v2_semantic_interpreter_matrix(): Promise<void> {
  const protein_calls: XVibePlannerV2SemanticGenerateJsonInput[] = [];
  const protein_result = await analyze_planner_v2_semantic({
    _starter_id: "list",
    _starter_title: "List / Tracker",
    _message: "I want to track how many grams of protein I eat every day.",
    _calls: protein_calls,
  });
  const protein_canonical = planner_v2_canonical_from_result(protein_result);
  assert.equal(protein_canonical._intent?._purpose, "Track daily protein intake");
  assert.equal(protein_result._intent?._artifact_request?._planning_status, "complete");
  assert.equal(protein_result._intent?._artifact_request?._current_question, null);
  assert.equal(protein_canonical._questions.length, 0);
  assert.equal(protein_canonical._readiness._status, "ready_for_confirmation");
  assert.equal(protein_canonical._readiness._ready, true);
  assert.equal(protein_canonical._compiled_application._entities.length, 1);
  assert.equal(protein_canonical._compiled_application._views.length, 2);
  assert.ok(protein_canonical._compiled_application._flows.length >= 3);
  assert.equal(protein_canonical._compiled_application._modules.length, 0);
  assert.equal(protein_canonical._capability_plan?._starter_shape, "tracker");
  assert.equal(
    protein_canonical._capability_plan?._bindings.some((binding) =>
      binding._capability_id === "record_collection" &&
      binding._status === "planned"
    ),
    true,
  );
  assert.equal(
    protein_canonical._capability_plan?._bindings.some((binding) =>
      binding._capability_id === "goal_tracking" &&
      binding._status === "missing_optional"
    ),
    true,
  );
  const protein_entity = protein_canonical._compiled_application._entities[0];
  assert.equal(protein_entity._id, "protein_intake");
  assert.ok(protein_entity._fields?.includes("protein_grams"));
  assert.ok(protein_entity._fields?.includes("occurred_at"));
  assert.equal(
    protein_entity._fields_detailed?.find((field) => field._id === "protein_grams")?._type,
    "number",
  );
  assert.equal(
    protein_entity._fields_detailed?.find((field) => field._id === "protein_grams")
      ?._unit_concept_id,
    "unit_grams",
  );
  assert.equal(
    protein_entity._fields_detailed?.find((field) => field._id === "occurred_at")?._type,
    "datetime",
  );
  assert.equal(
    protein_canonical._compiled_application._tracker?._aggregations.some((aggregation) =>
      aggregation._metric_field_id === "protein_grams" &&
      aggregation._period === "daily"
    ),
    true,
  );
  assert.equal(
    protein_canonical._decisions.some((decision) =>
      decision._id === "goal" &&
      decision._state === "missing" &&
      decision._required === false &&
      decision._blocks_confirmation === false
    ),
    true,
  );
  const protein_text = planner_v2_concept_text(protein_canonical);
  for (const expected of ["protein", "grams", "daily", "log intake", "review history"]) {
    assert.ok(protein_text.includes(expected), expected);
  }
  assert.equal(JSON.stringify(protein_canonical).toLocaleLowerCase().includes("calorie"), false);
  assert.equal(protein_text.includes("calorie"), false);
  assert.equal(protein_calls.length, 1);
  assert.equal(protein_calls[0].response_format.type, "json_object");
  assert.equal(
    (protein_calls[0].context._starter as any)._capability_contract._shape,
    "tracker",
  );
  assert.equal(
    JSON.stringify((protein_calls[0].context._starter as any)._capability_contract)
      .toLocaleLowerCase()
      .includes("protein"),
    false,
  );
  assert.equal(
    JSON.stringify(protein_result._intent?._artifact_request?._questions ?? [])
      .toLocaleLowerCase()
      .includes("what should this list manage"),
    false,
  );

  const pc7_prompt =
    "I want to track how many grams of protein I eat each day. For each entry, I want to record what I ate, how many grams of protein it had, and when I ate it.";
  const pc7_result = await analyze_planner_v2_semantic({
    _starter_id: "list",
    _starter_title: "List / Tracker",
    _message: pc7_prompt,
  });
  const pc7_canonical = planner_v2_canonical_from_result(pc7_result);
  assert.equal(pc7_canonical._readiness._status, "ready_for_confirmation");
  assert.deepEqual(
    planner_v2_field_ids(pc7_canonical),
    ["description", "protein_grams", "occurred_at", "notes"],
  );
  assert_planner_v2_tracker_source_metric({
    _canonical: pc7_canonical,
    _field_id: "protein_grams",
    _derived_field_pattern: /total.*daily|daily.*total/u,
    _aggregation_title: "Total Protein Today",
  });
  assert.equal(
    pc7_canonical._compiled_application._tracker?._metric_field_ids.includes(
      "total_daily_protein_grams",
    ),
    false,
  );

  const goal_answer_calls: XVibePlannerV2SemanticGenerateJsonInput[] = [];
  const goal_answer_result = await analyze_planner_v2_semantic({
    _starter_id: "list",
    _message: "150 grams",
    _current_plan: protein_canonical,
    _calls: goal_answer_calls,
  });
  assert.equal(goal_answer_calls.length, 0);
  assert.equal(goal_answer_result._intent?._reason, "planner_v2_answer_applied");
  const goal_answer_canonical = planner_v2_canonical_from_result(goal_answer_result);
  assert.equal(goal_answer_canonical._readiness._status, "ready_for_confirmation");
  assert.equal(
    goal_answer_canonical._decisions.find((decision) => decision._id === "goal")
      ?._state,
    "answered",
  );
  assert.equal(
    goal_answer_canonical._compiled_application._tracker?._goal_tracking._enabled,
    true,
  );
  assert.equal(
    goal_answer_canonical._compiled_application._tracker?._goal_tracking._status,
    "planned",
  );

  const goal_decline_calls: XVibePlannerV2SemanticGenerateJsonInput[] = [];
  const goal_decline_result = await analyze_planner_v2_semantic({
    _starter_id: "list",
    _message: "no goal",
    _current_plan: protein_canonical,
    _calls: goal_decline_calls,
  });
  assert.equal(goal_decline_calls.length, 0);
  const goal_decline_canonical = planner_v2_canonical_from_result(goal_decline_result);
  assert.equal(goal_decline_canonical._readiness._status, "ready_for_confirmation");
  assert.equal(
    goal_decline_canonical._compiled_application._tracker?._goal_tracking._enabled,
    false,
  );
  assert.equal(
    goal_decline_canonical._compiled_application._tracker?._goal_tracking._status,
    "declined",
  );

  const calorie_result = await analyze_planner_v2_semantic({
    _starter_id: "list",
    _message: "I want to track how many calories I eat every day.",
  });
  const calorie_canonical = planner_v2_canonical_from_result(calorie_result);
  const calorie_text = planner_v2_concept_text(calorie_canonical);
  assert.ok(calorie_text.includes("calorie"));
  assert.equal(calorie_text.includes("protein"), false);
  assert.ok(
    calorie_canonical._compiled_application._entities[0]._fields?.includes("calories"),
  );

  const dashboard_result = await analyze_planner_v2_semantic({
    _starter_id: "dashboard",
    _starter_title: "Dashboard",
    _message:
      "I want a dashboard showing monthly sales, active customers and revenue growth.",
  });
  const dashboard_canonical = planner_v2_canonical_from_result(dashboard_result);
  assert.equal(dashboard_canonical._capability_plan?._starter_shape, "dashboard");
  const dashboard_text = planner_v2_concept_text(dashboard_canonical);
  for (const expected of ["sales", "active customers", "revenue growth", "monthly"]) {
    assert.ok(dashboard_text.includes(expected), expected);
  }

  const cli_result = await analyze_planner_v2_semantic({
    _starter_id: "cli",
    _starter_title: "CLI",
    _message:
      "I want a CLI for deploying Xpell applications and checking deployment status.",
  });
  const cli_canonical = planner_v2_canonical_from_result(cli_result);
  assert.equal(cli_canonical._capability_plan?._starter_shape, "cli");
  const cli_text = planner_v2_concept_text(cli_canonical);
  for (const expected of ["deployment", "deploy application", "check deployment status", "cli"]) {
    assert.ok(cli_text.includes(expected), expected);
  }

  const bonsai_result = await analyze_planner_v2_semantic({
    _starter_id: "list",
    _message: "I want to track when I water and prune my bonsai trees.",
  });
  const bonsai_canonical = planner_v2_canonical_from_result(bonsai_result);
  assert.equal(bonsai_result._intent?._artifact_request?._current_question, null);
  assert.equal(bonsai_canonical._readiness._status, "ready_for_confirmation");
  const bonsai_text = planner_v2_concept_text(bonsai_canonical);
  for (const expected of ["bonsai", "water tree", "prune tree", "care event"]) {
    assert.ok(bonsai_text.includes(expected), expected);
  }
  assert.equal(bonsai_canonical._compiled_application._entities[0]._id, "care_event");
  assert.ok(
    bonsai_canonical._compiled_application._entities[0]._fields?.includes("bonsai_tree"),
  );
  assert.ok(
    bonsai_canonical._compiled_application._entities[0]._fields?.includes("action_type"),
  );
  assert.equal(
    bonsai_canonical._compiled_application._tracker?._history_enabled,
    true,
  );
  assert.equal(
    bonsai_canonical._compiled_application._tracker?._metric_field_ids.length,
    0,
  );

  const distance_result = await analyze_planner_v2_semantic({
    _starter_id: "list",
    _message: "I want to track how many kilometers I run each day.",
  });
  const distance_canonical = planner_v2_canonical_from_result(distance_result);
  assert.equal(distance_result._intent?._artifact_request?._current_question, null);
  assert.equal(distance_canonical._readiness._status, "ready_for_confirmation");
  const distance_entity = distance_canonical._compiled_application._entities[0];
  assert.equal(distance_entity._id, "distance");
  assert.ok(distance_entity._fields?.includes("distance_kilometers"));
  assert.equal(
    distance_entity._fields_detailed?.find((field) =>
      field._id === "distance_kilometers"
    )?._type,
    "number",
  );
  assert.equal(
    distance_canonical._compiled_application._tracker?._aggregations.some((aggregation) =>
      aggregation._metric_field_id === "distance_kilometers" &&
      aggregation._period === "daily"
    ),
    true,
  );

  const running_result = await analyze_planner_v2_semantic({
    _starter_id: "list",
    _message:
      "I want to record each run distance in kilometers and see my total distance each day.",
  });
  const running_canonical = planner_v2_canonical_from_result(running_result);
  assert.equal(running_canonical._readiness._status, "ready_for_confirmation");
  assert.deepEqual(
    planner_v2_field_ids(running_canonical),
    ["description", "distance_kilometers", "occurred_at", "notes"],
  );
  assert_planner_v2_tracker_source_metric({
    _canonical: running_canonical,
    _field_id: "distance_kilometers",
    _derived_field_pattern: /total.*distance|distance.*total/u,
    _aggregation_title: "Total Distance Today",
  });

  const water_result = await analyze_planner_v2_semantic({
    _starter_id: "list",
    _message:
      "I want to record each water entry in milliliters and see my total water each day.",
  });
  const water_canonical = planner_v2_canonical_from_result(water_result);
  assert.equal(water_canonical._readiness._status, "ready_for_confirmation");
  assert.deepEqual(
    planner_v2_field_ids(water_canonical),
    ["description", "water_milliliters", "occurred_at", "notes"],
  );
  assert_planner_v2_tracker_source_metric({
    _canonical: water_canonical,
    _field_id: "water_milliliters",
    _derived_field_pattern: /total.*water|water.*total/u,
    _aggregation_title: "Total Water Today",
  });

  const ambiguous_result = await analyze_planner_v2_semantic({
    _starter_id: "list",
    _message: "I want to track ambiguous metrics.",
  });
  const ambiguous_canonical = planner_v2_canonical_from_result(ambiguous_result);
  assert.equal(ambiguous_result._intent?._artifact_request?._planning_status, "awaiting_answer");
  assert.equal(ambiguous_canonical._readiness._status, "awaiting_decisions");
  assert.equal(
    ambiguous_canonical._questions[0]?._decision_id,
    "primary_metric_source",
  );
  assert.deepEqual(
    ambiguous_canonical._compiled_application._tracker?._metric_field_ids,
    [],
  );
  assert.equal(
    ambiguous_canonical._compiled_application._tracker?._aggregations.length,
    0,
  );
  assert.equal(
    planner_v2_field_ids(ambiguous_canonical).some((field_id) =>
      field_id === "first_amount" || field_id === "second_amount"
    ),
    false,
  );

  const insufficient_result = await analyze_planner_v2_semantic({
    _starter_id: "list",
    _message: "I want to track insufficient semantics.",
  });
  const insufficient_canonical = planner_v2_canonical_from_result(insufficient_result);
  assert.equal(insufficient_result._processor, "PlannerStrategyRouter");
  assert.equal(insufficient_result._intent?._artifact_request?._planning_status, "awaiting_answer");
  assert.equal(
    insufficient_result._intent?._artifact_request?._current_question?._question,
    "What do you want to record each time you use this tracker?",
  );
  assert.equal(insufficient_canonical._compiled_application._entities.length, 0);
  assert.equal(
    insufficient_canonical._decisions.some((decision) =>
      decision._id === "primary_record" &&
      decision._state === "missing" &&
      decision._required === true
    ),
    true,
  );

  const vague_result = await analyze_planner_v2_semantic({
    _starter_id: "list",
    _message: "I want to make a tracker.",
  });
  const vague_canonical = planner_v2_canonical_from_result(vague_result);
  assert.equal(vague_canonical._questions.length, 1);
  assert.equal(vague_canonical._questions[0]._decision_id, "primary_record");
  assert.equal(vague_canonical._readiness._status, "awaiting_decisions");
  const vague_answer_calls: XVibePlannerV2SemanticGenerateJsonInput[] = [];
  const vague_answer_result = await analyze_planner_v2_semantic({
    _starter_id: "list",
    _message: "My reading sessions.",
    _current_plan: vague_canonical,
    _calls: vague_answer_calls,
  });
  assert.equal(vague_answer_calls.length, 0);
  assert.equal(vague_answer_result._intent?._reason, "planner_v2_answer_applied");
  const vague_answer_canonical = planner_v2_canonical_from_result(vague_answer_result);
  assert.equal(vague_answer_canonical._compiled_application._entities[0]._id, "reading_sessions");
  assert.equal(vague_answer_canonical._questions.length, 0);
  assert.equal(vague_answer_canonical._readiness._status, "ready_for_confirmation");
  assert.equal(
    vague_answer_canonical._decisions.find((decision) =>
      decision._id === "primary_record"
    )?._state,
    "answered",
  );
  assert.equal(
    insufficient_canonical._readiness._blockers.some((blocker) =>
      blocker._id === "decision_primary_record_unresolved"
    ),
    true,
  );

  const invalid_result = await analyze_planner_v2_semantic({
    _starter_id: "list",
    _message: "I want to track malformed model output.",
    _malformed: true,
  });
  assert.equal(invalid_result._ok, true);
  assert.equal(invalid_result._processor, "PlannerStrategyRouter");
  assert.equal(invalid_result._intent?._reason, "planner_v2_semantic_error");
  const invalid_plan = invalid_result._intent?._artifact_request as XVibeInitialPlanningOutput;
  assert.equal(invalid_plan._planner_version, "v2");
  assert.equal((invalid_plan as any)._metadata?._semantic_status, "error");
  assert.equal(invalid_plan._proposed_entities.length, 0);
  assert.equal(invalid_plan._proposed_views.length, 0);
  assert.equal(invalid_plan._proposed_flows.length, 0);
  assert.equal(
    invalid_plan._warnings.includes("planner_v2_semantic_interpretation_failed"),
    true,
  );

  const semantic_validation = validate_xvibe_planner_v2_semantic_interpretation({
    _value: planner_v2_fixture_for_message(
      "I want to track how many grams of protein I eat every day.",
    ),
    _source_context: {
      _message: "I want to track how many grams of protein I eat every day.",
      _app_id: "planner-v2-semantic-validation",
      _env: "test",
      _starter_id: "list",
      _starter_shape: "tracker",
    },
  });
  assert.equal(
    semantic_validation._ok,
    true,
    semantic_validation._ok ? "" : semantic_validation._errors.join(","),
  );
}

async function assert_planner_v2_confirmation_and_generation_handoff(): Promise<void> {
  const module = new XVibeModule();
  const original_execute = (_x as any).execute;
  const original_get_module = (_x as any).getModule;
  const patch_calls: any[] = [];
  let memory: any = {
    _stage: "planning",
  };

  try {
    (_x as any).getModule = (name: string) => {
      if (name === "server-xvm") return { _work_folder: tmpdir() };
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };
    (_x as any).execute = async (cmd: any) => {
      if (cmd._module === "server-xvm" && cmd._op === "patch-project-memory") {
        patch_calls.push(cmd);
        memory = {
          ...memory,
          ...JSON.parse(JSON.stringify(cmd._params._patch)),
          _version: 1,
          _updated_at: "2026-09-01T00:00:00.000Z",
        };
        return {
          _ok: true,
          _result: {
            _memory: memory,
          },
        };
      }
      if (cmd._module === "server-xvm" && cmd._op === "get-project-memory") {
        return {
          _ok: true,
          _result: {
            _memory: memory,
          },
        };
      }
      throw new Error(`Unexpected command ${cmd._module}.${cmd._op}`);
    };

    const protein_result = await analyze_planner_v2_semantic({
      _starter_id: "list",
      _starter_title: "List / Tracker",
      _message: "I want to track how many grams of protein I eat every day.",
    });
    const protein_plan = protein_result._intent?._artifact_request as XVibeInitialPlanningOutput;
    const protein_canonical = planner_v2_canonical_from_result(protein_result);
    assert.equal(protein_canonical._readiness._status, "ready_for_confirmation");
    assert.equal(protein_plan._current_question, null);

    const confirmation_validation =
      validate_xvibe_planner_v2_confirmation_project_plan(protein_plan);
    assert.equal(
      confirmation_validation._ok,
      true,
      confirmation_validation._ok ? "" : confirmation_validation._errors.join(","),
    );

    const confirmed = await (module as any)._confirm_project_plan({
      _params: {
        _app_id: "planner-v2-confirm-protein",
        _env: "test",
        _conversation_id: "planning-chat",
        _project_plan: protein_plan,
      },
    });
    assert.equal(confirmed._ok, true);
    assert.equal(confirmed._result._confirmed, true);
    assert.equal(patch_calls.length, 1);
    const protein_patch = patch_calls[0]._params._patch;
    assert.equal(protein_patch._confirmed_planner_version, "v2");
    assert.equal(protein_patch._confirmed_application_plan_v2._planner_version, "v2");
    assert.equal(
      protein_patch._confirmed_application_plan_v2._readiness._status,
      "confirmed",
    );
    assert.equal(protein_patch._confirmed_application_plan_v2._questions.length, 0);
    assert.equal(
      protein_patch._planner_v2_generation_handoff._type,
      "xvibe-planner-v2-generation-handoff",
    );
    assert.equal(protein_patch._semantic_generation_plan, undefined);
    const confirmed_text = JSON.stringify(protein_patch).toLocaleLowerCase();
    assert.ok(confirmed_text.includes("protein"));
    assert.ok(confirmed_text.includes("grams"));
    assert.equal(confirmed_text.includes("calorie"), false);
    assert.equal(
      confirmed._result._artifact_result._confirmed_application_plan_v2._planner_version,
      "v2",
    );
    assert.equal(
      confirmed._result._artifact_result._planner_v2_generation_handoff._planner_version,
      "v2",
    );

    const protein_handoff =
      read_xvibe_planner_v2_generation_handoff_from_project_memory(memory);
    assert.equal(
      protein_handoff?._ok,
      true,
      protein_handoff && !protein_handoff._ok ? protein_handoff._errors.join(",") : "",
    );
    if (!protein_handoff?._ok) throw new Error("missing protein handoff");
    assert.equal(protein_handoff._handoff._planner_version, "v2");
    assert.equal(protein_handoff._handoff._entities[0]._id, "protein_intake");
    assert.ok(JSON.stringify(protein_handoff._handoff).toLocaleLowerCase().includes("protein"));
    assert.equal(
      JSON.stringify(protein_handoff._handoff).toLocaleLowerCase().includes("calorie"),
      false,
    );

    protein_plan._canonical_application_plan = {
      ...protein_plan._canonical_application_plan!,
      _concepts: [],
      _compiled_application: {
        _entities: [],
        _views: [],
        _flows: [],
        _modules: [],
      },
    } as XVibePlannerV2CanonicalApplicationPlan;
    const authoritative_handoff =
      read_xvibe_planner_v2_generation_handoff_from_project_memory(memory);
    assert.equal(authoritative_handoff?._ok, true);
    if (!authoritative_handoff?._ok) throw new Error("missing authoritative handoff");
    assert.equal(authoritative_handoff._handoff._entities[0]._id, "protein_intake");

    let legacy_planner_called = false;
    (module as any).planner.plan_app = () => {
      legacy_planner_called = true;
      throw new Error("V1 planner must not run for confirmed V2 handoff");
    };
    const plan_app_result = await (module as any)._plan_app({
      _params: {
        _app_id: "planner-v2-confirm-protein",
        _env: "test",
        _prompt: "Build a calorie tracker instead",
      },
    });
    assert.equal(plan_app_result._ok, true, JSON.stringify(plan_app_result));
    assert.equal(legacy_planner_called, false);
    assert.ok(plan_app_result._result._entity_ids.includes("protein_intake"));
    assert.equal(
      JSON.stringify(plan_app_result._result).toLocaleLowerCase().includes("calorie"),
      false,
    );

    const post_confirm_calls: XVibePlannerV2SemanticGenerateJsonInput[] = [];
    const post_confirm = await new XVibeIntentEngine({
      _planner_v2_generate_json: planner_v2_semantic_fixture_generate_json({
        _calls: post_confirm_calls,
      }),
    }).analyze({
      _message: "Change it to something else.",
      _runtime_context: {
        _app_id: "planner-v2-confirm-protein",
        _env: "test",
        _stage: "planning",
        _planner_version: "v2",
        _project_memory: memory,
      },
    });
    assert.equal(post_confirm._ok, true);
    assert.notEqual(post_confirm._processor, "PlannerStrategyRouter");
    assert.notEqual(post_confirm._intent?._reason, "planning_already_confirmed");
    assert.notEqual(post_confirm._intent?._artifact_type, "project-plan");
    assert.equal(post_confirm_calls.length, 0);

    memory = {
      _stage: "planning",
    };
    const blocked_result = await analyze_planner_v2_semantic({
      _starter_id: "list",
      _message: "I want to make a tracker.",
    });
    const blocked_plan = blocked_result._intent?._artifact_request as XVibeInitialPlanningOutput;
    const blocked_confirmation = await (module as any)._confirm_project_plan({
      _params: {
        _app_id: "planner-v2-confirm-blocked",
        _env: "test",
        _conversation_id: "planning-chat",
        _project_plan: blocked_plan,
      },
    });
    assert.equal(blocked_confirmation._ok, false);
    const blocked_error =
      blocked_confirmation._result ?? blocked_confirmation._error;
    const blocked_details =
      blocked_error?._meta ?? blocked_error?._details ?? {};
    assert.equal(blocked_error?._code, "E_PLANNING_INCOMPLETE");
    assert.equal(blocked_details._planner_version, "v2");
    assert.equal(blocked_details._recoverable, true);
    assert.ok(blocked_details._errors.includes("planner_v2_not_ready_for_confirmation"));

    const goal_omitted_handoff =
      normalize_xvibe_confirmed_v2_plan_for_generation(
        protein_patch._confirmed_application_plan_v2,
      );
    assert.equal(goal_omitted_handoff._ok, true);
    if (!goal_omitted_handoff._ok) throw new Error("goal omitted handoff missing");
    assert.equal(goal_omitted_handoff._handoff._tracker?._goal_tracking._enabled, false);
    assert.equal(
      goal_omitted_handoff._handoff._tracker?._goal_tracking._status,
      "missing_optional",
    );

    memory = {
      _stage: "planning",
    };
    const goal_answer_result = await analyze_planner_v2_semantic({
      _starter_id: "list",
      _message: "150 grams",
      _current_plan: protein_canonical,
    });
    const goal_answer_plan = goal_answer_result._intent?._artifact_request as XVibeInitialPlanningOutput;
    const confirmed_goal = await (module as any)._confirm_project_plan({
      _params: {
        _app_id: "planner-v2-confirm-goal",
        _env: "test",
        _conversation_id: "planning-chat",
        _project_plan: goal_answer_plan,
      },
    });
    assert.equal(confirmed_goal._ok, true);
    const goal_patch = patch_calls[patch_calls.length - 1]._params._patch;
    assert.equal(goal_patch._confirmed_application_plan_v2
      ._compiled_application._tracker._goal_tracking._enabled, true);
    assert.equal(goal_patch._planner_v2_generation_handoff
      ._tracker._goal_tracking._value._amount, 150);
    assert.equal(goal_patch._planner_v2_generation_handoff
      ._tracker._goal_tracking._value._unit, "grams");

    memory = {
      _stage: "planning",
    };
    const goal_decline_result = await analyze_planner_v2_semantic({
      _starter_id: "list",
      _message: "no goal",
      _current_plan: protein_canonical,
    });
    const goal_decline_plan = goal_decline_result._intent?._artifact_request as XVibeInitialPlanningOutput;
    const confirmed_decline = await (module as any)._confirm_project_plan({
      _params: {
        _app_id: "planner-v2-confirm-goal-decline",
        _env: "test",
        _conversation_id: "planning-chat",
        _project_plan: goal_decline_plan,
      },
    });
    assert.equal(confirmed_decline._ok, true);
    const decline_patch = patch_calls[patch_calls.length - 1]._params._patch;
    assert.equal(
      decline_patch._planner_v2_generation_handoff._tracker._goal_tracking._status,
      "declined",
    );

    memory = {
      _stage: "planning",
    };
    const reading_result = await analyze_planner_v2_semantic({
      _starter_id: "list",
      _message: "I want to make a tracker.",
    });
    const reading_answer_result = await analyze_planner_v2_semantic({
      _starter_id: "list",
      _message: "My reading sessions.",
      _current_plan: planner_v2_canonical_from_result(reading_result),
    });
    const reading_plan =
      reading_answer_result._intent?._artifact_request as XVibeInitialPlanningOutput;
    const confirmed_reading = await (module as any)._confirm_project_plan({
      _params: {
        _app_id: "planner-v2-confirm-reading",
        _env: "test",
        _conversation_id: "planning-chat",
        _project_plan: reading_plan,
      },
    });
    assert.equal(confirmed_reading._ok, true);
    const reading_patch = patch_calls[patch_calls.length - 1]._params._patch;
    assert.equal(
      reading_patch._planner_v2_generation_handoff._entities[0]._id,
      "reading_sessions",
    );

    assert.ok(patch_calls.length >= 4);
  } finally {
    (_x as any).execute = original_execute;
    (_x as any).getModule = original_get_module;
  }
}

async function assert_planner_v2_post_build_prompt_routing(): Promise<void> {
  const confirmed =
    await confirmed_v2_tracker_memory_for_test({
      _message: "I want to track generic entries with an amount and time.",
    });
  const post_build_memory = {
    ...JSON.parse(JSON.stringify(confirmed._memory)),
    _stage: "completed" as const,
    _materialized_confirmed_plan: {
      _status: "completed",
      _verified: {
        _bindings: true,
        _operational: true,
      },
    },
  };
  const prompts = [
    "delete food entry is not working",
    "change the title to Protein Log",
  ];

  for (const prompt of prompts) {
    const router = new PlannerStrategyRouter({
      _semantic_generate_json: planner_v2_semantic_fixture_generate_json(),
    });
    const direct = await router.analyze({
      _message: prompt,
      _runtime_context: {
        _app_id: "planner-v2-post-build-routing",
        _env: "test",
        _stage: "completed",
        _planner_version: "v2",
        _project_memory: post_build_memory,
      },
    });
    assert.equal(direct, null);
    assert.equal(router._diagnostic_reason(), "planner_v2_not_in_planning_stage");

    const downstream_messages: string[] = [];
    class RuntimeRepairProbeProcessor {
      async analyze(request: any) {
        downstream_messages.push(request._message);
        return {
          _message_type: "edit",
          _execution_level: "planning",
          _should_mutate: false,
          _confidence: 1,
          _reason: "runtime_probe_processor_selected",
          _actions: [],
        };
      }
    }
    const engine = new XVibeIntentEngine({
      _planner_v2_generate_json: planner_v2_semantic_fixture_generate_json(),
    });
    (engine as any).processors = [
      new PlannerStrategyRouter({
        _semantic_generate_json: planner_v2_semantic_fixture_generate_json(),
      }),
      new RuntimeRepairProbeProcessor(),
    ];
    const routed = await engine.analyze({
      _message: prompt,
      _runtime_context: {
        _app_id: "planner-v2-post-build-routing",
        _env: "test",
        _stage: "completed",
        _planner_version: "v2",
        _project_memory: post_build_memory,
      },
    });
    assert.equal(routed._ok, true);
    assert.equal(routed._processor, "RuntimeRepairProbeProcessor");
    assert.deepEqual(downstream_messages, [prompt]);
    assert.notEqual(routed._intent?._artifact_type, "project-plan");
    assert.notEqual(routed._intent?._reason, "planning_already_confirmed");
  }
}

async function assert_runtime_debug_repair_processor_contract(): Promise<void> {
  const app_id = "runtime-debug-repair-test";
  const env = "test";
  const work_folder = await mkdtemp(path.join(tmpdir(), "xvibe-runtime-repair-"));
  const module = new XVibeModule();
  const original_execute = (_x as any).execute;
  const original_get_module = (_x as any).getModule;
  const completed_memory = {
    _version: 1,
    _stage: "completed" as const,
    _vision: "Track food entries.",
    _goal: "Track food entries.",
    _summary: "Track food entries.",
    _current_focus: "Runtime",
    _completed: [],
    _parking_lot: [],
    _decisions: [],
    _notes: [],
    _confirmed_planner_version: "v2" as const,
    _materialized_confirmed_plan: {
      _status: "completed",
      _verified: {
        _bindings: true,
        _operational: true,
      },
    },
    _updated_at: new Date(0).toISOString(),
  };
  const state: {
    _memory: any;
    _views: Record<string, any>;
    _flows: Record<string, any>;
    _push_count: number;
  } = {
    _memory: completed_memory,
    _views: {},
    _flows: {},
    _push_count: 0,
  };

  const delete_action = (input: {
    _flow_id?: string;
    _payload?: any;
    _text?: string;
  } = {}) => {
    const params: Record<string, unknown> = {
      _flow_id: input._flow_id ?? "delete_food",
      _object_id: "$event.currentTarget.id",
    };
    if (input._payload !== undefined) {
      params._event_payload = input._payload;
    }
    return {
      _type: "button",
      _text: input._text ?? "Delete Food Entry",
      _on: {
        click: {
          _module: "flow-client",
          _op: "trigger",
          _params: params,
        },
      },
    };
  };

  const list_view = (action: any = delete_action({ _payload: { _id: "$row._id" } })) => ({
    _id: "tracker_main",
    _type: "view",
    _children: [
      {
        _id: "recent-list",
        _type: "xlist",
        _data_source: "food:records",
        _row_key: "_id",
        _item: {
          _title: "$row.name",
          _actions: [action],
        },
      },
    ],
  });

  const table_view = (action: any) => ({
    _id: "tracker_main",
    _type: "view",
    _children: [
      {
        _id: "recent-table",
        _type: "xtable",
        _data_source: "food:records",
        _columns: [
          { _key: "name", _label: "Name" },
          {
            _key: "actions",
            _type: "actions",
            _actions: [action],
          },
        ],
      },
    ],
  });

  const ambiguous_view = () => ({
    _id: "tracker_main",
    _type: "view",
    _children: [
      {
        _id: "recent-list",
        _type: "xlist",
        _data_source: "food:records",
        _item: {
          _title: "$row.name",
          _actions: [delete_action({ _payload: { _id: "$row._id" } })],
        },
      },
      {
        _id: "history-table",
        _type: "xtable",
        _data_source: "food:history",
        _columns: [
          {
            _key: "actions",
            _type: "actions",
            _actions: [delete_action({ _payload: { _id: "$row._id" } })],
          },
        ],
      },
    ],
  });

  const delete_flow = (input: { _include_refresh?: boolean } = {}) => {
    const steps: any[] = [
      {
        _id: "delete-food",
        _command: {
          _module: "entity-manager",
          _op: "delete",
          _params: {
            _app_id: app_id,
            _env: env,
            _entity: "food",
            _id: "$event._id",
          },
        },
      },
    ];
    if (input._include_refresh !== false) {
      steps.push(runtime_repair_refresh_step({
        _app_id: app_id,
        _env: env,
        _entity: "food",
        _data_source: "food:records",
      }));
    }
    return {
      _id: "delete_food",
      _type: "flow",
      _title: "Delete Food Entry",
      _steps: steps,
    };
  };

  const install_state = (input: {
    _view: any;
    _flows: Record<string, any>;
    _stage?: string;
  }) => {
    state._memory = {
      ...completed_memory,
      _stage: input._stage ?? "completed",
    };
    state._views = {
      tracker_main: clone_test_json(input._view),
    };
    state._flows = Object.fromEntries(
      Object.entries(input._flows).map(([flow_id, flow]) => [flow_id, clone_test_json(flow)]),
    );
    state._push_count = 0;
  };

  const analyze = async (
    message: string,
    stage: "planning" | "building" | "completed" | "review" = "completed",
  ) =>
    new XVibeIntentEngine({
      _semantic_generate_json: async () => {
        throw new Error("Runtime debug repair should not fall through to semantic intent");
      },
      _planner_v2_generate_json: planner_v2_semantic_fixture_generate_json(),
    }).analyze({
      _message: message,
      _runtime_context: {
        _app_id: app_id,
        _env: env,
        _stage: stage,
        _planner_version: "v2",
        _active_view_id: "tracker_main",
        _project_memory: {
          ...state._memory,
          _stage: stage,
        },
      },
    });

  const repair_from = (result: Awaited<ReturnType<typeof analyze>>) =>
    result._intent?._artifact_request as XVibeRuntimeRepairArtifact;

  try {
    (_x as any).getModule = (name: string) => {
      if (name === "server-xvm") return { _work_folder: work_folder };
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };
    (_x as any).execute = async (cmd: any) => {
      if (cmd?._module !== "server-xvm") {
        throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
      }
      if (cmd._op === "get-project-memory") {
        return { _ok: true, _result: { _memory: clone_test_json(state._memory) } };
      }
      if (cmd._op === "get_view") {
        const view = state._views[cmd?._params?._view_id];
        return view
          ? { _ok: true, _result: { _view: clone_test_json(view) } }
          : { _ok: false, _error: { _code: "not_found" } };
      }
      if (cmd._op === "list_views") {
        return {
          _ok: true,
          _result: {
            _views: Object.keys(state._views).map((_id) => ({ _id })),
          },
        };
      }
      if (cmd._op === "push_update") {
        const view = cmd?._params?._view;
        if (!view?._id) throw new Error("push_update missing view id");
        state._views[view._id] = clone_test_json(view);
        state._push_count += 1;
        return { _ok: true, _result: { _version: state._push_count } };
      }
      if (cmd._op === "get_flow") {
        const flow = state._flows[cmd?._params?._flow_id];
        return flow
          ? { _ok: true, _result: { _flow: clone_test_json(flow) } }
          : { _ok: false, _error: { _code: "not_found" } };
      }
      if (cmd._op === "list_flows") {
        return {
          _ok: true,
          _result: {
            _flows: Object.values(state._flows).map((flow) => ({
              _id: flow._id,
              _title: flow._title,
            })),
          },
        };
      }
      if (cmd._op === "set_flow") {
        const flow = cmd?._params?._flow;
        if (!flow?._id) throw new Error("set_flow missing flow id");
        state._flows[flow._id] = clone_test_json(flow);
        return { _ok: true, _result: { _flow: clone_test_json(flow) } };
      }
      if (cmd._op === "get_app") {
        return {
          _ok: true,
          _result: {
            _view_ids: Object.keys(state._views),
            _flow_ids: Object.keys(state._flows),
            _entity_ids: ["food"],
          },
        };
      }
      if (cmd._op === "list_entities") {
        return { _ok: true, _result: { _entities: [{ _id: "food" }] } };
      }
      throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
    };

    install_state({
      _view: list_view(),
      _flows: { delete_food: delete_flow() },
    });
    const healthy = await analyze("delete food entry is not working");
    assert.equal(healthy._ok, true);
    assert.equal(healthy._processor, "RuntimeDebugRepairProcessor");
    assert.equal(healthy._intent?._artifact_type, "runtime-repair");
    assert.equal(healthy._intent?._should_mutate, false);
    assert.equal(healthy._intent?._actions[0]?._action_type, "inspect-runtime");
    const healthy_repair = repair_from(healthy);
    assert.equal(healthy_repair._status, "inspected");
    assert.equal(healthy_repair._diagnosis._code, "no_static_contract_defect");
    assert.equal(healthy_repair._diagnosis._message, "No static action/flow contract defect found.");
    assert.equal(healthy_repair._requires_approval, false);
    assert.deepEqual(healthy_repair._changes, []);

    install_state({
      _view: list_view(delete_action({
        _flow_id: "delete_food_missing",
        _payload: { _id: "$row._id" },
      })),
      _flows: { delete_food: delete_flow() },
    });
    const wrong_flow = await analyze("delete food entry is not working");
    assert.equal(wrong_flow._ok, true);
    assert.equal(wrong_flow._processor, "RuntimeDebugRepairProcessor");
    const wrong_flow_repair = repair_from(wrong_flow);
    assert.equal(wrong_flow_repair._status, "proposed");
    assert.equal(wrong_flow_repair._requires_approval, true);
    assert.equal(wrong_flow_repair._changes.length, 1);
    assert.equal(wrong_flow_repair._changes[0]._change_type, "view-set-property");
    assert.equal((wrong_flow_repair._changes[0] as any)._operation._params._property_path, "_item._actions[0]._on.click._params._flow_id");
    assert.equal((wrong_flow_repair._changes[0] as any)._operation._params._property_value, "delete_food");
    assert.equal(wrong_flow._intent?._actions[0]?._requires_approval, true);
    assert.equal(wrong_flow._intent?._actions[0]?._execution_payload?._op, "apply-runtime-repair");
    const wrong_flow_apply = await (module as any)._apply_runtime_repair({
      _params: wrong_flow._intent?._actions[0]?._execution_payload?._params,
    });
    assert.equal(wrong_flow_apply._ok, true);
    assert.equal(state._views.tracker_main._children[0]._item._actions[0]._on.click._params._flow_id, "delete_food");

    install_state({
      _view: list_view(delete_action({ _payload: {} })),
      _flows: { delete_food: delete_flow() },
    });
    const missing_payload = await analyze("delete food entry is not working");
    assert.equal(missing_payload._ok, true);
    const missing_payload_repair = repair_from(missing_payload);
    assert.equal(missing_payload_repair._status, "proposed");
    assert.equal(missing_payload_repair._changes.length, 1);
    assert.equal((missing_payload_repair._changes[0] as any)._operation._params._property_path, "_item._actions[0]._on.click._params._event_payload");
    assert.deepEqual((missing_payload_repair._changes[0] as any)._operation._params._property_value, { _id: "$row._id" });
    const missing_payload_apply = await (module as any)._apply_runtime_repair({
      _params: missing_payload._intent?._actions[0]?._execution_payload?._params,
    });
    assert.equal(missing_payload_apply._ok, true);
    assert.equal(
      state._views.tracker_main._children[0]._item._actions[0]._on.click._params._event_payload._id,
      "$row._id",
    );

    install_state({
      _view: list_view(),
      _flows: { delete_food: delete_flow({ _include_refresh: false }) },
    });
    const missing_refresh = await analyze("delete food entry is not working");
    assert.equal(missing_refresh._ok, true);
    const missing_refresh_repair = repair_from(missing_refresh);
    assert.equal(missing_refresh_repair._status, "proposed");
    assert.equal(missing_refresh_repair._changes.length, 1);
    assert.equal(missing_refresh_repair._changes[0]._change_type, "flow-add-refresh-step");
    const missing_refresh_apply = await (module as any)._apply_runtime_repair({
      _params: missing_refresh._intent?._actions[0]?._execution_payload?._params,
    });
    assert.equal(missing_refresh_apply._ok, true);
    assert.equal(
      state._flows.delete_food._steps.some((step: any) =>
        step?._command?._op === "find" &&
        step?._command?._params?._entity === "food" &&
        step?._output?._to?._key === "food:records"
      ),
      true,
    );

    install_state({
      _view: ambiguous_view(),
      _flows: { delete_food: delete_flow() },
    });
    const ambiguous = await analyze("delete food entry is not working");
    assert.equal(ambiguous._ok, true);
    assert.equal(ambiguous._processor, "RuntimeDebugRepairProcessor");
    const ambiguous_repair = repair_from(ambiguous);
    assert.equal(ambiguous_repair._status, "needs-selection");
    assert.equal(ambiguous_repair._diagnosis._code, "ambiguous_target");
    assert.equal(ambiguous._intent?._should_mutate, false);
    assert.equal(ambiguous._intent?._actions[0]?._action_type, "ask-user");

    install_state({
      _view: table_view(delete_action({ _payload: {} })),
      _flows: { delete_food: delete_flow() },
    });
    const table_action = await analyze("delete food entry is not working");
    assert.equal(table_action._ok, true);
    const table_action_repair = repair_from(table_action);
    assert.equal(table_action_repair._status, "proposed");
    assert.equal((table_action_repair._changes[0] as any)._operation._params._target_id, "recent-table");
    assert.equal((table_action_repair._changes[0] as any)._operation._params._property_path, "_columns[1]._actions[0]._on.click._params._event_payload");

    const runtime_probe_result = await new XVibeIntentEngine({
      _semantic_generate_json: async () => ({
        _message_type: "edit",
        _execution_level: "planning",
        _should_mutate: false,
        _confidence: 0.9,
        _reason: "semantic_probe",
        _actions: [],
      }),
      _planner_v2_generate_json: planner_v2_semantic_fixture_generate_json(),
    }).analyze({
      _message: "change the title to Protein Log",
      _runtime_context: {
        _app_id: app_id,
        _env: env,
        _stage: "completed",
        _planner_version: "v2",
        _active_view_id: "tracker_main",
        _project_memory: completed_memory,
      },
    });
    assert.equal(runtime_probe_result._ok, true);
    assert.notEqual(runtime_probe_result._processor, "RuntimeDebugRepairProcessor");
    assert.notEqual(runtime_probe_result._intent?._artifact_type, "runtime-repair");
    assert.notEqual(runtime_probe_result._intent?._artifact_type, "project-plan");

    install_state({
      _view: list_view(),
      _flows: { delete_food: delete_flow() },
      _stage: "planning",
    });
    const planning_debug = await new XVibeIntentEngine({
      _planner_v2_generate_json: planner_v2_semantic_fixture_generate_json(),
    }).analyze({
      _message: "delete food entry is not working",
      _runtime_context: {
        _app_id: app_id,
        _env: env,
        _stage: "planning",
        _planner_version: "v2",
        _active_view_id: "tracker_main",
        _project_memory: {
          ...state._memory,
          _stage: "planning",
        },
      },
    });
    assert.equal(planning_debug._ok, true);
    assert.notEqual(planning_debug._processor, "RuntimeDebugRepairProcessor");
  } finally {
    (_x as any).execute = original_execute;
    (_x as any).getModule = original_get_module;
    await rm(work_folder, { recursive: true, force: true });
  }
}

async function confirmed_v2_tracker_memory_for_test(input: {
  _message: string;
  _goal_answer?: string;
}): Promise<{
  _memory: any;
  _confirmed_plan: XVibePlannerV2CanonicalApplicationPlan;
}> {
  const initial = await analyze_planner_v2_semantic({
    _starter_id: "list",
    _starter_title: "List / Tracker",
    _message: input._message,
  });
  let project_plan =
    initial._intent?._artifact_request as XVibeInitialPlanningOutput;
  let canonical = planner_v2_canonical_from_result(initial);
  if (input._goal_answer) {
    const answered = await analyze_planner_v2_semantic({
      _starter_id: "list",
      _starter_title: "List / Tracker",
      _message: input._goal_answer,
      _current_plan: canonical,
    });
    project_plan =
      answered._intent?._artifact_request as XVibeInitialPlanningOutput;
    canonical = planner_v2_canonical_from_result(answered);
  }
  const confirmed_snapshot =
    create_xvibe_planner_v2_confirmed_application_plan_snapshot(project_plan);
  assert.equal(
    confirmed_snapshot._ok,
    true,
    confirmed_snapshot._ok ? "" : confirmed_snapshot._errors.join(","),
  );
  if (!confirmed_snapshot._ok) {
    throw new Error("Planner V2 confirmation snapshot missing");
  }
  const confirmed_plan = confirmed_snapshot._plan;
  const handoff =
    normalize_xvibe_confirmed_v2_plan_for_generation(confirmed_plan);
  assert.equal(
    handoff._ok,
    true,
    handoff._ok ? "" : handoff._errors.join(","),
  );
  if (!handoff._ok) throw new Error("Planner V2 generation handoff missing");
  return {
    _confirmed_plan: confirmed_plan,
    _memory: {
      _version: 1,
      _stage: "building",
      _confirmed_planner_version: "v2",
      _confirmed_application_plan_v2: confirmed_plan,
      _planner_v2_generation_handoff: handoff._handoff,
      _updated_at: new Date(0).toISOString(),
    },
  };
}

async function generate_app_from_confirmed_v2_tracker(input: {
  _memory: any;
  _app_id: string;
  _prompt?: string;
}): Promise<XVibeGeneratedShoppingAcceptance> {
  const module = new XVibeModule();
  const entities: Record<string, any> = {};
  const views: Record<string, any> = {};
  const flows: Record<string, any> = {};
  let entry_view_id = "main";
  const generated_view_operations: string[] = [];
  const module_specs: Record<string, any> = {};
  const module_creator_ops: string[] = [];
  const xai_prompts: string[] = [];
  const commands: string[] = [];
  const original_execute = (_x as any).execute;
  const original_get_module = (_x as any).getModule;
  const original_get_skills = (_x as any).getSkills;

  try {
    (_x as any).getModule = (name: string) => {
      if (name === "server-xvm") {
        return {
          _work_folder: "/tmp/xvibe-planner-v2-generation",
          _set_flow: async () => undefined,
          _set_entity: async () => undefined,
        };
      }
      if (name === "entity-manager") return {};
      if (name === "entity-client") return {};
      if (name === "xd") return {};
      if (name === "xvm") return {};
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };
    (_x as any).getSkills = () => xvibe_acceptance_runtime_skills();
    (_x as any).execute = async (cmd: any) => {
      commands.push(`${cmd?._module}.${cmd?._op}`);
      if (cmd?._module === "xai" && cmd?._op === "generate") {
        xai_prompts.push(String(cmd?._params?._prompt ?? ""));
        throw new Error("Planner V2 generation must not call XAI.");
      }
      if (cmd?._module === "module-creator") {
        module_creator_ops.push(cmd._op);
        throw new Error("Planner V2 tracker generation must not create modules.");
      }
      if (cmd?._module !== "server-xvm") {
        throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
      }
      if (cmd._op === "get-project-memory") {
        return {
          _ok: true,
          _result: {
            _memory: JSON.parse(JSON.stringify(input._memory)),
          },
        };
      }
      if (cmd._op === "create_app" || cmd._op === "set_active_app") {
        return { _ok: true, _result: { _created: true } };
      }
      if (cmd._op === "get_app") {
        return {
          _ok: true,
          _result: {
            _view_ids: Object.keys(views),
            _flow_ids: Object.keys(flows),
            _entity_ids: Object.keys(entities),
            _meta: {
              _entry_view_id: entry_view_id,
            },
            _config: {
              _start: {
                _view_id: entry_view_id,
              },
            },
          },
        };
      }
      if (cmd._op === "get_view") {
        const view_id = cmd._params?._view_id;
        return views[view_id]
          ? { _ok: true, _result: { _view: views[view_id] } }
          : { _ok: false, _result: { _code: "E_XVM_VIEW_NOT_FOUND" } };
      }
      if (cmd._op === "set_entity") {
        const entity = cmd._params?._entity;
        if (typeof entity?._id === "string") entities[entity._id] = entity;
        return { _ok: true, _result: { _version: 1, _entity: entity } };
      }
      if (cmd._op === "set_flow") {
        const flow = cmd._params?._flow;
        if (typeof flow?._id === "string") flows[flow._id] = flow;
        return { _ok: true, _result: { _version: 1, _flow: flow } };
      }
      if (cmd._op === "push_update") {
        const view = cmd._params?._view;
        if (typeof view?._id === "string") views[view._id] = view;
        return { _ok: true, _result: { _version: 1, _view: view } };
      }
      if (cmd._op === "apply_generated_operation") {
        const operation = cmd._params?._operation;
        const view = operation?._artifact?._view;
        if (operation?._type !== "xvibe-generated-operation") {
          return { _ok: false, _result: { _code: "E_TEST_INVALID_GENERATED_OPERATION" } };
        }
        if (typeof view?._id !== "string") {
          return { _ok: false, _result: { _code: "E_TEST_MISSING_VIEW_ID" } };
        }
        const duplicate = first_duplicate_xui_object_id(view, view._id);
        if (duplicate) {
          return {
            _ok: false,
            _error: {
              _code: "E_XVM_DUPLICATE_OBJECT_ID",
              _message: "View contains duplicate object _id values",
              _meta: duplicate,
            },
          };
        }
        views[view._id] = view;
        generated_view_operations.push(operation._id);
        if (operation._set_default_view === true || cmd._params?._set_default_view === true) {
          entry_view_id = view._id;
        }
        return {
          _ok: true,
          _result: {
            _operation_id: operation._id,
            _view_id: view._id,
            _changed: true,
            _refresh: {
              _default_view_id: entry_view_id,
            },
          },
        };
      }
      throw new Error(`Unexpected server-xvm op ${cmd._op}`);
    };
    (module as any).planner.plan_app = () => {
      throw new Error("V1 planner must not run for confirmed V2 generation.");
    };

    await (module as any)._sync_skills({
      _params: {
        _app_id: input._app_id,
        _env: "default",
        _mode: "runtime",
        _skills: xvibe_acceptance_runtime_skills(),
      },
    });
    const result = await (module as any)._generate_app({
      _params: {
        _app_id: input._app_id,
        _env: "default",
        _prompt: input._prompt ?? "Build a calorie tracker instead.",
        _generation_id: `${input._app_id}-generation`,
      },
    });
    assert.equal(result._ok, true, JSON.stringify(result));
    return {
      _result: result,
      _entities: entities,
      _views: views,
      _flows: flows,
      _entry_view_id: entry_view_id,
      _generated_view_operations: generated_view_operations,
      _module_specs: module_specs,
      _module_creator_ops: module_creator_ops,
      _xai_prompts: xai_prompts,
      _commands: commands,
    };
  } finally {
    (_x as any).execute = original_execute;
    (_x as any).getModule = original_get_module;
    (_x as any).getSkills = original_get_skills;
  }
}

function assert_planner_v2_generated_no_model_or_v1(generated: XVibeGeneratedShoppingAcceptance): void {
  assert.equal(generated._xai_prompts.length, 0);
  assert.equal(generated._module_creator_ops.length, 0);
  assert.equal(generated._commands.includes("xai.generate"), false);
}

function assert_planner_v2_tracker_runtime_payload(input: {
  generated: XVibeGeneratedShoppingAcceptance;
  entity_id: string;
  expect_metric: boolean;
}): void {
  assert.equal(input.generated._entry_view_id, "tracker_main");
  const generated_operations = input.generated._generated_view_operations ?? [];
  assert.equal(
    generated_operations.some((operation_id) =>
      operation_id.startsWith("planner-v2-tracker_main-view-")
    ),
    true,
  );
  assert.equal(
    generated_operations.some((operation_id) =>
      operation_id.startsWith("planner-v2-tracker_history-view-")
    ),
    true,
  );
  assert_tracker_view_runtime_type_contract(input.generated._views.tracker_main);
  assert_tracker_view_runtime_type_contract(input.generated._views.tracker_history);
  assert_unique_xui_object_ids(input.generated._views.tracker_main);
  assert_unique_xui_object_ids(input.generated._views.tracker_history);
  const main_page = find_json_object_by_id(input.generated._views.tracker_main, "tracker_main-page");
  assert.deepEqual(
    (main_page?._children ?? []).map((child: any) => child?._id),
    [
      "tracker_main-header",
      "tracker_main-summary",
      "tracker_main-recent",
      "tracker_main-log",
      "tracker_main-history-link",
    ],
  );
  assert.equal(
    find_json_object_by_id(input.generated._views.tracker_main, "tracker_main-recent-list")?._data_source,
    `${input.entity_id}:records`,
  );
  assert.equal(
    find_json_object_by_id(input.generated._views.tracker_history, "tracker_history-table")?._data_source,
    `${input.entity_id}:records`,
  );
  assert.equal(
    find_json_object_by_id(input.generated._views.tracker_main, "tracker_main-history-preview")?._rows,
    `${input.entity_id}:records`,
  );
  const history_table =
    find_json_object_by_id(input.generated._views.tracker_history, "tracker_history-table");
  const history_action_column = xui_table_action_column(history_table);
  assert.equal(history_table?._rows, `${input.entity_id}:records`);
  assert.equal(history_table?._row_key, "_id");
  assert.equal(history_table?._row_actions, undefined);
  assert.equal(history_action_column?._key, "actions");
  for (const action of history_action_column?._actions ?? []) {
    assert.equal(action?._id, undefined);
    assert.equal(action?._flow, undefined);
    assert.equal(action?._density, "compact");
    assert.equal(["subtle", "danger"].includes(action?._variant), true);
    assert.equal(action?._on?.click?._module, "flow-client");
    assert.equal(action?._on?.click?._op, "trigger");
    assert.equal(action?._on?.click?._params?._event_payload?._id, "$row._id");
    assert.equal(action?._on?.click?._params?._object_id, "$event.currentTarget.id");
  }
  assert.equal(
    history_action_column?._actions?.some((action: any) =>
      action?._on?.click?._params?._flow_id === `edit_${input.entity_id}`
    ),
    true,
  );
  assert.equal(
    history_action_column?._actions?.some((action: any) =>
      action?._on?.click?._params?._flow_id === `delete_${input.entity_id}`
    ),
    true,
  );
  assert.equal(
    find_json_object(input.generated._views.tracker_main, (item: any) =>
      item?._key === "_actions"
    ),
    null,
  );
  const visible_text = collect_xui_visible_text_values(input.generated._views.tracker_main);
  for (const raw_label of ["protein_grams", "protein_amount_grams", "distance_kilometers", "occurred_at", "_actions"]) {
    assert.equal(
      visible_text.includes(raw_label),
      false,
      `Planner V2 tracker emitted raw visible label '${raw_label}'`,
    );
  }
  assert.equal(
    collect_xui_type_values(input.generated._views.tracker_main).includes("number"),
    false,
  );
  assert.equal(
    collect_xui_type_values(input.generated._views.tracker_main).includes("datetime-local"),
    false,
  );
  assert.equal(
    Boolean(find_json_object_by_id(input.generated._views.tracker_main, "tracker_main-current-total")),
    input.expect_metric,
  );
  const current_total =
    find_json_object_by_id(input.generated._views.tracker_main, "tracker_main-current-total");
  if (input.expect_metric) {
    assert.equal(current_total?._type, "xstats");
    assert.equal(current_total?._data_source, `${input.entity_id}:records`);
    assert.equal(current_total?._items?.[0]?._aggregate, "sum");
    assert.equal(typeof current_total?._items?.[0]?._field, "string");
    assert.equal(typeof current_total?._items?.[0]?._title, "string");
    assert.equal(current_total?._variant, "plain");
    assert.equal(current_total?._density, "compact");
    assert.equal(JSON.stringify(input.generated._views.tracker_main).includes("{sum_"), false);
  } else {
    assert.equal(current_total, null);
    assert.equal(
      find_json_object_by_id(input.generated._views.tracker_main, "tracker_main-activity-summary")?._type,
      "xstats",
    );
  }
  const recent_list =
    find_json_object_by_id(input.generated._views.tracker_main, "tracker_main-recent-list");
  assert.equal(recent_list?._type, "xlist");
  assert.equal(recent_list?._items, `${input.entity_id}:records`);
  if (input.expect_metric) {
    assert.notEqual(recent_list?._item?._title?._field, current_total?._items?.[0]?._field);
    assert.equal(recent_list?._item?._trailing?._field, current_total?._items?.[0]?._field);
  }
  const row_actions = Array.isArray(recent_list?._item?._actions)
    ? recent_list._item._actions
    : [];
  for (const action of row_actions) {
    assert.equal(action?._id, undefined);
    assert.equal(action?._flow, undefined);
    assert.equal(action?._density, "compact");
    assert.equal(["subtle", "danger"].includes(action?._variant), true);
    assert.equal(action?._on?.click?._module, "flow-client");
    assert.equal(action?._on?.click?._op, "trigger");
    assert.equal(action?._on?.click?._params?._event_payload?._id, "$row._id");
    assert.equal(action?._on?.click?._params?._object_id, "$event.currentTarget.id");
  }
  for (const flow of Object.values(input.generated._flows)) {
    if (!["create_record", "update_record", "delete_record"].includes((flow as any)?._flow_kind)) continue;
    const refresh_step = (flow as any)._steps?.find((step: any) =>
      step?._id === `refresh-${input.entity_id}-records`
    );
    assert.equal(refresh_step?._command?._module, "entity-manager");
    assert.equal(refresh_step?._command?._op, "find");
    assert.equal(refresh_step?._output?._to?._key, `${input.entity_id}:records`);
  }
}

async function assert_planner_v2_tracker_generation_execution(): Promise<void> {
  const protein =
    await confirmed_v2_tracker_memory_for_test({
      _message: "I want to track how many grams of protein I eat every day.",
    });
  const protein_generated =
    await generate_app_from_confirmed_v2_tracker({
      _memory: protein._memory,
      _app_id: "planner-v2-generate-protein",
  });
  const protein_entity_id =
    protein._confirmed_plan._compiled_application._entities[0]._id;
  assert_planner_v2_generated_no_model_or_v1(protein_generated);
  assert_planner_v2_tracker_runtime_payload({
    generated: protein_generated,
    entity_id: protein_entity_id,
    expect_metric: true,
  });
  await assert_tracker_views_xui_runtime_creatable(protein_generated._views);
  assert.ok(protein_generated._entities[protein_entity_id]);
  assert.ok(protein_generated._entities[protein_entity_id]._schema.protein_grams);
  assert.ok(protein_generated._entities[protein_entity_id]._schema.occurred_at);
  assert.equal(protein_generated._views.tracker_main._title, "Protein Tracker");
  assert.equal(protein_generated._views.tracker_history._title, "Protein Tracker History");
  assert.equal(
    find_json_object_by_id(protein_generated._views.tracker_main, "tracker_main-header")?._subtitle,
    "Today",
  );
  assert.equal(
    find_json_object_by_id(protein_generated._views.tracker_main, "tracker_main-summary")?._title,
    undefined,
  );
  assert.equal(
    find_json_object_by_id(protein_generated._views.tracker_main, `tracker-field-${protein_entity_id}-protein_grams`)?._control?._type,
    "input",
  );
  assert.equal(
    find_json_object_by_id(protein_generated._views.tracker_main, `tracker-field-${protein_entity_id}-protein_grams`)?._label,
    "Protein",
  );
  assert.equal(
    find_json_object_by_id(protein_generated._views.tracker_main, `tracker-field-${protein_entity_id}-protein_grams`)?._hint,
    "g",
  );
  assert.equal(
    find_json_object_by_id(protein_generated._views.tracker_main, `tracker-field-${protein_entity_id}-protein_grams`)?._control?._input_type,
    "number",
  );
  assert.equal(
    find_json_object_by_id(protein_generated._views.tracker_main, `tracker-field-${protein_entity_id}-occurred_at`)?._control?._type,
    "input",
  );
  assert.equal(
    find_json_object_by_id(protein_generated._views.tracker_main, `tracker-field-${protein_entity_id}-occurred_at`)?._control?._input_type,
    "datetime-local",
  );
  assert.equal(
    find_json_object_by_id(protein_generated._views.tracker_main, `tracker-field-${protein_entity_id}-occurred_at`)?._label,
    "Time",
  );
  assert.ok(protein_generated._flows[`add_${protein_entity_id}`]);
  assert.ok(protein_generated._flows[`edit_${protein_entity_id}`]);
  assert.ok(protein_generated._flows[`delete_${protein_entity_id}`]);
  assert.ok(protein_generated._views.tracker_main);
  assert.ok(protein_generated._views.tracker_history);
  assert.equal(
    find_json_object_by_id(protein_generated._views.tracker_main, "tracker_main-current-total")?._type,
    "xstats",
  );
  assert.equal(
    find_json_object_by_id(protein_generated._views.tracker_main, "tracker_main-current-total")?._items?.[0]?._title,
    "Protein today",
  );
  assert.equal(
    find_json_object_by_id(protein_generated._views.tracker_main, "tracker_main-current-total")?._items?.[0]?._value_suffix,
    "g",
  );
  assert.equal(
    find_json_object_by_id(protein_generated._views.tracker_main, "tracker_main-recent-list")?._type,
    "xlist",
  );
  assert.ok(find_json_object_by_id(protein_generated._views.tracker_history, "tracker_history-table"));
  assert.equal(protein_generated._views.tracker_main._tracker._goal_tracking._enabled, false);
  const protein_text = stringify_artifacts(protein_generated);
  assert.ok(protein_text.includes("protein"));
  assert.ok(protein_text.includes("grams"));
  assert.equal(protein_text.includes("calorie"), false);

  const goal_omitted_view = protein_generated._views.tracker_main;
  assert.equal(find_json_object_by_id(goal_omitted_view, "tracker_main-goal"), undefined);
  assert.equal(JSON.stringify(goal_omitted_view).includes("150"), false);

  const pc7 =
    await confirmed_v2_tracker_memory_for_test({
      _message:
        "I want to track how many grams of protein I eat each day. For each entry, I want to record what I ate, how many grams of protein it had, and when I ate it.",
    });
  const pc7_generated =
    await generate_app_from_confirmed_v2_tracker({
      _memory: pc7._memory,
      _app_id: "planner-v2-generate-pc7-protein",
  });
  const pc7_entity_id =
    pc7._confirmed_plan._compiled_application._entities[0]._id;
  assert.equal(pc7_entity_id, "food");
  assert_planner_v2_generated_no_model_or_v1(pc7_generated);
  assert_planner_v2_tracker_runtime_payload({
    generated: pc7_generated,
    entity_id: pc7_entity_id,
    expect_metric: true,
  });
  await assert_tracker_views_xui_runtime_creatable(pc7_generated._views);
  assert.equal(pc7_generated._views.tracker_main._title, "Protein Tracker");
  assert.equal(
    find_json_object_by_id(pc7_generated._views.tracker_main, "tracker_main-header")?._subtitle,
    "Today",
  );
  assert.ok(pc7_generated._entities[pc7_entity_id]._schema.protein_grams);
  assert.equal(
    pc7_generated._entities[pc7_entity_id]._schema.total_daily_protein_grams,
    undefined,
  );
  assert.equal(
    find_json_object_by_id(pc7_generated._views.tracker_main, `tracker-field-${pc7_entity_id}-total_daily_protein_grams`),
    null,
  );
  assert.equal(
    find_json_object_by_id(pc7_generated._views.tracker_main, `tracker-field-${pc7_entity_id}-protein_grams`)?._control?._input_type,
    "number",
  );
  assert.equal(
    find_json_object_by_id(pc7_generated._views.tracker_main, `tracker-field-${pc7_entity_id}-description`)?._label,
    "Food",
  );
  assert.equal(
    find_json_object_by_id(pc7_generated._views.tracker_main, `tracker-field-${pc7_entity_id}-occurred_at`)?._label,
    "Time",
  );
  const pc7_total =
    find_json_object_by_id(pc7_generated._views.tracker_main, "tracker_main-current-total");
  assert.equal(pc7_total?._items?.[0]?._field, "protein_grams");
  assert.equal(pc7_total?._items?.[0]?._title, "Protein today");
  assert.equal(pc7_total?._items?.[0]?._aggregate, "sum");

  const distance =
    await confirmed_v2_tracker_memory_for_test({
      _message: "I want to track how many kilometers I run each day.",
    });
  const distance_generated =
    await generate_app_from_confirmed_v2_tracker({
      _memory: distance._memory,
      _app_id: "planner-v2-generate-distance",
    });
  const distance_entity_id =
    distance._confirmed_plan._compiled_application._entities[0]._id;
  assert_planner_v2_generated_no_model_or_v1(distance_generated);
  assert_planner_v2_tracker_runtime_payload({
    generated: distance_generated,
    entity_id: distance_entity_id,
    expect_metric: true,
  });
  assert.equal(distance_generated._views.tracker_main._title, "Running Tracker");
  const distance_total =
    find_json_object_by_id(distance_generated._views.tracker_main, "tracker_main-current-total");
  assert.equal(distance_total?._items?.[0]?._field, "distance_kilometers");
  assert.equal(distance_total?._items?.[0]?._title, "Distance today");
  assert.equal(distance_total?._items?.[0]?._value_suffix, "km");
  const distance_list =
    find_json_object_by_id(distance_generated._views.tracker_main, "tracker_main-recent-list");
  assert.equal(distance_list?._item?._trailing?._suffix, " km");
  const distance_text = stringify_artifacts(distance_generated);
  assert.ok(distance_text.includes("kilometers"));
  assert.equal(distance_text.includes("protein"), false);

  const protein_goal =
    await confirmed_v2_tracker_memory_for_test({
      _message: "I want to track how many grams of protein I eat every day.",
      _goal_answer: "150 grams",
    });
  const protein_goal_generated =
    await generate_app_from_confirmed_v2_tracker({
      _memory: protein_goal._memory,
      _app_id: "planner-v2-generate-protein-goal",
  });
  assert_planner_v2_generated_no_model_or_v1(protein_goal_generated);
  const protein_goal_entity_id =
    protein_goal._confirmed_plan._compiled_application._entities[0]._id;
  assert_planner_v2_tracker_runtime_payload({
    generated: protein_goal_generated,
    entity_id: protein_goal_entity_id,
    expect_metric: true,
  });
  assert.equal(
    protein_goal_generated._views.tracker_main._tracker._goal_tracking._value._amount,
    150,
  );
  assert.equal(
    protein_goal_generated._views.tracker_main._tracker._goal_tracking._value._unit,
    "grams",
  );
  assert.ok(find_json_object_by_id(protein_goal_generated._views.tracker_main, "tracker_main-goal"));

  const bonsai =
    await confirmed_v2_tracker_memory_for_test({
      _message: "I want to track when I water and prune my bonsai trees.",
    });
  const bonsai_generated =
    await generate_app_from_confirmed_v2_tracker({
      _memory: bonsai._memory,
      _app_id: "planner-v2-generate-bonsai",
      _prompt: "Build a protein tracker instead.",
  });
  assert_planner_v2_generated_no_model_or_v1(bonsai_generated);
  assert_planner_v2_tracker_runtime_payload({
    generated: bonsai_generated,
    entity_id: "care_event",
    expect_metric: false,
  });
  await assert_tracker_views_xui_runtime_creatable(bonsai_generated._views);
  assert.ok(bonsai_generated._entities.care_event);
  assert.ok(bonsai_generated._entities.care_event._schema.bonsai_tree);
  assert.ok(bonsai_generated._entities.care_event._schema.action_type);
  assert.ok(bonsai_generated._flows.water_tree);
  assert.ok(bonsai_generated._flows.prune_tree);
  assert.equal(
    bonsai_generated._flows.water_tree._steps[0]._command._op,
    "add",
  );
  assert.equal(find_json_object_by_id(bonsai_generated._views.tracker_main, "tracker_main-current-total"), undefined);
  const bonsai_text = stringify_artifacts(bonsai_generated);
  assert.ok(bonsai_text.includes("bonsai"));
  assert.equal(bonsai_text.includes("calorie"), false);
  assert.equal(bonsai_text.includes("protein"), false);

  assert.ok(
    protein_generated._result._result._generated_artifacts.some((artifact: any) =>
      artifact._artifact_type === "entity" && artifact._artifact_id === protein_entity_id
    ),
  );

  const unsupported =
    await confirmed_v2_tracker_memory_for_test({
      _message: "I want to track how many grams of protein I eat every day.",
    });
  const unsupported_handoff =
    clone_test_json(unsupported._memory._planner_v2_generation_handoff);
  unsupported_handoff._entities[0]._fields_detailed.push({
    _id: "unsupported_amount",
    _title: "Unsupported Amount",
    _type: "currency",
  });
  let unsupported_error: any;
  try {
    await new PlannerV2GenerationAdapter().materialize_artifact({
      _handoff: unsupported_handoff,
      _item: {
        _artifact_type: "view",
        _artifact_id: "tracker_main",
        _title: "Tracker Main",
        _status: "pending",
      } as any,
      _app_id: "planner-v2-unsupported-control",
      _env: "test",
    });
  } catch (error) {
    unsupported_error = error;
  }
  assert.equal(unsupported_error?._code, "E_XVIBE_PLANNER_V2_UNSUPPORTED_XUI_CONTROL");
  assert.equal(unsupported_error?._meta?._field_type, "currency");
}

async function assert_prompt_archetype(input: {
  _prompt: string;
  _archetype: XVibeInitialPlanningArchetype;
  _scope?: XVibeInitialPlanningScope;
  _selected_app_type?: XVibeInitialPlanningSelectedAppType;
}): Promise<XVibeInitialPlanningOutput> {
  const output = await analyze_prompt(input._prompt, input._selected_app_type);
  assert.equal(output._selected_app_type, input._selected_app_type ?? "custom");
  assert.equal(output._inferred_archetype, input._archetype, input._prompt);
  if (input._scope) {
    assert.equal(output._scope, input._scope, input._prompt);
  }
  return output;
}

function find_fact(
  output: XVibeInitialPlanningOutput,
  fact_id: string,
): XVibeInitialPlanningFact | undefined {
  return output._facts.find((fact) => fact._id === fact_id);
}

function fact_values(
  output: XVibeInitialPlanningOutput,
  fact_id: string,
): string[] {
  const value = find_fact(output, fact_id)?._value;
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string") return [value];
  if (typeof value === "boolean" || typeof value === "number") return [String(value)];
  return [];
}

function assert_fact_includes(
  output: XVibeInitialPlanningOutput,
  fact_id: string,
  expected: string,
): void {
  assert.ok(
    fact_values(output, fact_id).includes(expected),
    `${fact_id} missing ${expected}`,
  );
}

function semantic_traits(output: XVibeInitialPlanningOutput): XVibeInitialSemanticTraits {
  assert.ok(output._semantic_traits, "semantic traits missing");
  return output._semantic_traits as XVibeInitialSemanticTraits;
}

function trait_patterns(output: XVibeInitialPlanningOutput): XVibeInitialSemanticPattern[] {
  return semantic_traits(output)._patterns.map((item) => item._value);
}

function assert_pattern(
  output: XVibeInitialPlanningOutput,
  pattern: XVibeInitialSemanticPattern,
): void {
  assert.ok(
    trait_patterns(output).includes(pattern),
    `${output._initial_vision} missing pattern ${pattern}`,
  );
}

function assert_core_object(
  output: XVibeInitialPlanningOutput,
  object_id: string,
): void {
  assert.ok(
    semantic_traits(output)._core_objects.some((item) => item._id === object_id),
    `${output._initial_vision} missing object ${object_id}`,
  );
}

function assert_lifecycle_states(
  output: XVibeInitialPlanningOutput,
  object_id: string,
  states: string[],
): void {
  const lifecycle = semantic_traits(output)._object_lifecycle.find((item) =>
    item._object_id === object_id
  );
  assert.ok(lifecycle, `${output._initial_vision} missing lifecycle ${object_id}`);
  for (const state of states) {
    assert.ok(
      lifecycle?._states.includes(state),
      `${output._initial_vision} missing lifecycle state ${object_id}.${state}`,
    );
  }
}

function assert_user_action(
  output: XVibeInitialPlanningOutput,
  action: string,
): void {
  assert.ok(
    semantic_traits(output)._user_actions.some((item) => item._value === action),
    `${output._initial_vision} missing action ${action}`,
  );
}

function assert_fact_state(
  output: XVibeInitialPlanningOutput,
  fact_id: string,
  state: string,
): void {
  assert.equal(find_fact(output, fact_id)?._state, state, fact_id);
}

function assert_question_answered(
  output: XVibeInitialPlanningOutput,
  question_id: string,
): void {
  assert.equal(
    is_xvibe_initial_planning_question_answered({
      _question: question_id,
      _answers: output._answers,
      _facts: output._facts,
    }),
    true,
    question_id,
  );
}

function assert_question_unresolved(
  output: XVibeInitialPlanningOutput,
  question_id: string,
): void {
  const status = get_xvibe_initial_planning_question_answer_status({
    _question_id: question_id,
    _answers: output._answers,
    _facts: output._facts,
  });
  assert.equal(status._answered, false, question_id);
}

function question_ids(output: XVibeInitialPlanningOutput): string[] {
  return output._questions.map((question) => question._id);
}

function assert_unique_question_ids(output: XVibeInitialPlanningOutput): void {
  const ids = question_ids(output);
  assert.equal(new Set(ids).size, ids.length, "duplicate question ids emitted");
}

function assert_current_question(
  output: XVibeInitialPlanningOutput,
  question_id: string,
): void {
  assert.equal(output._current_question?._id, question_id, output._initial_vision);
  assert.ok(output._unanswered_required_question_ids?.includes(question_id));
}

function assert_question_omitted(
  output: XVibeInitialPlanningOutput,
  question_id: string,
): void {
  assert.equal(question_ids(output).includes(question_id), false, question_id);
}

function all_question_text(output: XVibeInitialPlanningOutput): string {
  return output._questions
    .map((question) => [
      question._id,
      question._label ?? "",
      question._description ?? "",
      question._question,
      ...(question._options?.map((option) => option._label) ?? []),
    ].join(" "))
    .join("\n");
}

function assert_question_text_matches(
  output: XVibeInitialPlanningOutput,
  pattern: RegExp,
): void {
  assert.match(all_question_text(output), pattern, output._initial_vision);
}

function assert_question_text_omits(
  output: XVibeInitialPlanningOutput,
  pattern: RegExp,
): void {
  assert.doesNotMatch(all_question_text(output), pattern, output._initial_vision);
}

function assert_unique_question_semantic_keys(output: XVibeInitialPlanningOutput): void {
  const keys = output._questions.map((question) => question._semantic_key ?? question._id);
  assert.equal(new Set(keys).size, keys.length, "duplicate question semantic keys emitted");
}

function assert_unique_plan_artifact_ids(output: XVibeInitialPlanningOutput): void {
  const groups = [
    ["entities", output._proposed_entities.map((item) => item._id)],
    ["views", output._proposed_views.map((item) => item._id)],
    ["flows", output._proposed_flows.map((item) => item._id)],
    ["modules", output._proposed_modules.map((item) => item._id)],
    ["capabilities", output._capabilities.map((item) => item._id)],
    ["milestones", output._milestones.map((item) => item._id)],
  ] as const;
  for (const [label, ids] of groups) {
    assert.equal(new Set(ids).size, ids.length, `duplicate ${label} ids emitted`);
  }
}

function find_question(
  output: XVibeInitialPlanningOutput,
  question_id: string,
): XVibeInitialPlanningQuestion {
  const question = output._questions.find((candidate) => candidate._id === question_id);
  assert.ok(question, `question missing: ${question_id}`);
  return question;
}

function has_entity(output: XVibeInitialPlanningOutput, entity_id: string): boolean {
  return output._proposed_entities.some((entity) => entity._id === entity_id);
}

function has_view(output: XVibeInitialPlanningOutput, view_id: string): boolean {
  return output._proposed_views.some((view) => view._id === view_id);
}

function has_flow(output: XVibeInitialPlanningOutput, flow_id: string): boolean {
  return output._proposed_flows.some((flow) => flow._id === flow_id);
}

function has_module(output: XVibeInitialPlanningOutput, module_id: string): boolean {
  return output._proposed_modules.some((module) => module._id === module_id);
}

function has_capability(output: XVibeInitialPlanningOutput, capability_id: string): boolean {
  return output._capabilities.some((capability) => capability._id === capability_id);
}

function has_milestone(output: XVibeInitialPlanningOutput, milestone_id: string): boolean {
  return output._milestones.some((milestone) => milestone._id === milestone_id);
}

function entity_fields(output: XVibeInitialPlanningOutput, entity_id: string): string[] {
  return output._proposed_entities.find((entity) => entity._id === entity_id)?._fields ?? [];
}

function assert_valid_output(output: XVibeInitialPlanningOutput): XVibeInitialPlanningOutput {
  const validation = validate_xvibe_initial_planning_output(output);
  assert.equal(
    validation._ok,
    true,
    validation._ok ? "" : validation._errors.join(","),
  );
  if (!validation._ok) throw new Error(validation._errors.join(","));
  return validation._output;
}

function apply_answer_direct(
  output: XVibeInitialPlanningOutput,
  question_id: string,
  answer: string | string[] | boolean | number,
): XVibeInitialPlanningOutput {
  return apply_answer_with_question(output, find_question(output, question_id), answer);
}

function apply_answer_with_question(
  output: XVibeInitialPlanningOutput,
  question: XVibeInitialPlanningQuestion,
  answer: string | string[] | boolean | number,
): XVibeInitialPlanningOutput {
  const result = apply_xvibe_initial_planning_answer({
    _plan: output,
    _question: question,
    _answer: answer,
  });
  assert.equal(
    result._ok,
    true,
    result._ok ? "" : result._errors.join(","),
  );
  if (!result._ok) throw new Error(result._errors.join(","));
  return assert_valid_output(result._output);
}

function clone_test_json<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function with_confirmed_answers(
  output: XVibeInitialPlanningOutput,
  answers: Record<string, XVibeInitialPlanningValue>,
): XVibeInitialPlanningOutput {
  const next = clone_test_json(output);
  const selection = select_xvibe_adaptive_initial_planning_questions({
    _inferred_archetype: next._inferred_archetype,
    _scope: next._scope,
    _facts: next._facts,
    _answers: next._answers,
    _semantic_traits: next._semantic_traits,
  });
  for (const question of selection._questions) {
    if (!next._questions.some((candidate) => candidate._id === question._id)) {
      next._questions.push(question);
    }
  }
  for (const [question_id, value] of Object.entries(answers)) {
    next._answers[question_id] = {
      _question_id: question_id,
      _value: clone_test_json(value),
      _state: "confirmed",
      _source: "test",
    };
  }
  return assert_valid_output(next);
}

function semantic_ready_plan(
  output: XVibeInitialPlanningOutput,
  answers: Record<string, XVibeInitialPlanningValue>,
): XVibeInitialPlanningOutput {
  let next = with_confirmed_answers(output, answers);
  for (let index = 0; index < 12; index += 1) {
    const selection = select_xvibe_adaptive_initial_planning_questions({
      _inferred_archetype: next._inferred_archetype,
      _scope: next._scope,
      _facts: next._facts,
      _answers: next._answers,
      _semantic_traits: next._semantic_traits,
    });
    const missing = selection._unanswered_required_question_ids.filter((id) => !next._answers[id]);
    if (missing.length === 0) {
      for (const question of selection._questions) {
        if (!next._questions.some((candidate) => candidate._id === question._id)) {
          next._questions.push(question);
        }
      }
      next._current_question = null;
      next._unanswered_required_question_ids = [];
      next._planning_status = "complete";
      next._status = "ready-for-confirmation";
      next._next_step = {
        _title: "Ready for confirmation",
        _prompt: "Planning complete.",
      };
      return assert_valid_output(next);
    }
    const added: Record<string, XVibeInitialPlanningValue> = {};
    for (const question_id of missing) {
      const question = selection._questions.find((candidate) => candidate._id === question_id);
      const value = question?._options?.[0]?._id ?? "resolved";
      added[question_id] = question?._type === "multiple_choice" ? [value] : value;
    }
    next = with_confirmed_answers(next, added);
  }
  throw new Error("semantic_ready_plan could not resolve required questions");
}

async function answer_current_question(
  plan: XVibeInitialPlanningOutput,
  answer: string | string[],
): Promise<XVibeInitialPlanningOutput> {
  const engine = new XVibeIntentEngine();
  const result = await engine.analyze({
    _message: Array.isArray(answer) ? answer.join(", ") : answer,
    _runtime_context: {
      _app_id: "planning-contract-test",
      _env: "default",
      _stage: "planning",
      _current_project_plan: plan,
    },
  });

  assert.equal(result._ok, true);
  assert.equal(result._processor, "PlanningSessionProcessor");
  const updated = result._intent?._artifact_request;
  const validation = validate_xvibe_initial_planning_output(updated);
  assert.equal(
    validation._ok,
    true,
    validation._ok ? "" : validation._errors.join(","),
  );
  if (!validation._ok) {
    throw new Error(validation._errors.join(","));
  }
  return validation._output;
}

async function assert_archetype_prompt_matrix(): Promise<void> {
  await assert_prompt_archetype({
    _prompt: "I want to build a shopping list for myself",
    _archetype: "personal_list",
    _scope: "personal",
  });
  await assert_prompt_archetype({
    _prompt: "A private habit tracker for me",
    _archetype: "personal_utility",
    _scope: "personal",
  });
  await assert_prompt_archetype({
    _prompt: "A household grocery list for my family",
    _archetype: "personal_list",
    _scope: "personal",
  });
  await assert_prompt_archetype({
    _prompt: "CRM for our sales representatives",
    _archetype: "crm",
    _scope: "business",
  });
  await assert_prompt_archetype({
    _prompt: "Manage customer support tickets for our company",
    _archetype: "record_management",
    _scope: "business",
  });
  await assert_prompt_archetype({
    _prompt: "A simple game for my children",
    _archetype: "game",
    _scope: "personal",
  });
  await assert_prompt_archetype({
    _prompt: "A multiplayer trivia game",
    _archetype: "game",
  });
  await assert_prompt_archetype({
    _prompt: "An API that receives Stripe webhooks",
    _archetype: "api",
    _scope: "backend",
  });
  await assert_prompt_archetype({
    _prompt: "A backend service for processing uploaded files",
    _archetype: "api",
    _scope: "backend",
  });
  await assert_prompt_archetype({
    _prompt: "An AI assistant that helps users plan trips",
    _archetype: "agent",
  });
  await assert_prompt_archetype({
    _prompt: "An autonomous support agent",
    _archetype: "agent",
    _scope: "business",
  });
  await assert_prompt_archetype({
    _prompt: "A dashboard for monitoring server health",
    _archetype: "dashboard",
  });

  const custom = await assert_prompt_archetype({
    _prompt: "I want to create something custom",
    _archetype: "ambiguous_custom",
    _scope: "unknown",
  });
  assert.ok(custom._warnings.includes("ambiguous_custom_requires_clarification"));
  assert.notEqual(custom._inferred_archetype, "business_app");
  assert.notEqual(custom._inferred_archetype, "dashboard");
  assert.notEqual(custom._inferred_archetype, "record_management");

  const generic = await assert_prompt_archetype({
    _prompt: "Build me an app",
    _archetype: "ambiguous_custom",
    _scope: "unknown",
  });
  assert.ok(generic._warnings.includes("ambiguous_custom_requires_clarification"));
  assert.notEqual(generic._inferred_archetype, "business_app");
  assert.notEqual(generic._inferred_archetype, "dashboard");
  assert.notEqual(generic._inferred_archetype, "record_management");

  await assert_prompt_archetype({
    _prompt: "Make a shared family checklist for groceries",
    _archetype: "personal_list",
    _scope: "personal",
  });
  await assert_prompt_archetype({
    _prompt: "Track daily routines privately",
    _archetype: "personal_utility",
    _scope: "personal",
  });
  await assert_prompt_archetype({
    _prompt: "Create a service endpoint for file uploads",
    _archetype: "api",
    _scope: "backend",
  });
  await assert_prompt_archetype({
    _prompt: "Build me an app",
    _archetype: "game",
    _selected_app_type: "game",
  });
}

async function assert_initial_vision_fact_matrix(): Promise<void> {
  let output = await analyze_prompt("I want to build a shopping list for myself");
  assert_fact_includes(output, "primary_user", "self");
  assert_fact_state(output, "primary_user", "explicit");
  assert_fact_includes(output, "scope", "personal");
  assert_fact_includes(output, "core_concept", "shopping_list");
  assert_fact_includes(output, "core_entities", "Shopping items");
  assert_question_answered(output, "primary_user");
  assert.ok(!output._unanswered_required_question_ids?.includes("primary_user"));

  output = await analyze_prompt("A private habit tracker just for me");
  assert_fact_includes(output, "primary_user", "self");
  assert_fact_includes(output, "scope", "personal");
  assert_fact_includes(output, "core_concept", "habit_tracker");
  assert_fact_includes(output, "core_entities", "Habits");

  output = await analyze_prompt("A grocery list for my family");
  assert_fact_includes(output, "primary_user", "family");
  assert_fact_includes(output, "scope", "personal");
  assert_fact_includes(output, "usage_model", "household");
  assert_fact_includes(output, "core_concept", "shopping_list");

  output = await analyze_prompt("CRM for our sales representatives");
  assert_fact_includes(output, "primary_user", "sales_representatives");
  assert_fact_includes(output, "scope", "business");
  assert_fact_includes(output, "core_concept", "CRM");
  assert_fact_includes(output, "business_domain_evidence", "true");
  assert_question_answered(output, "primary_user");

  output = await analyze_prompt("Support ticket management for our customer-service team");
  assert_fact_includes(output, "primary_user", "customer_service_team");
  assert_fact_includes(output, "scope", "team");
  assert_fact_includes(output, "core_concept", "support_ticket_management");
  assert_fact_includes(output, "core_entities", "Support tickets");

  output = await analyze_prompt("A simple game for my children");
  assert_fact_includes(output, "primary_user", "family");
  assert_fact_includes(output, "scope", "personal");
  assert_fact_includes(output, "core_concept", "game");

  output = await analyze_prompt("A multiplayer trivia game for registered users");
  assert_fact_includes(output, "primary_user", "registered_users");
  assert_fact_includes(output, "scope", "public");
  assert_fact_includes(output, "core_concept", "trivia_game");
  assert_fact_includes(output, "authentication", "Personal login");

  output = await analyze_prompt("An API that receives Stripe webhooks");
  assert_fact_includes(output, "interface_type", "API");
  assert_fact_includes(output, "integration_names", "Stripe");
  assert_fact_includes(output, "workflow_concepts", "receive_webhook");
  assert_fact_includes(output, "integration_capabilities", "Webhooks");
  assert.equal(find_fact(output, "authentication"), undefined);

  output = await analyze_prompt("A backend service that processes uploaded files");
  assert_fact_includes(output, "interface_type", "Backend service");
  assert_fact_includes(output, "workflow_concepts", "process_uploaded_files");
  assert_fact_includes(output, "core_entities", "Files");

  output = await analyze_prompt("An AI assistant for customers planning trips");
  assert_fact_includes(output, "primary_user", "customers");
  assert_fact_includes(output, "core_concept", "ai_assistant");
  assert_fact_includes(output, "workflow_concepts", "plan_trips");

  output = await analyze_prompt("An internal support agent for our staff");
  assert_fact_includes(output, "primary_user", "staff");
  assert_fact_includes(output, "scope", "business");
  assert_fact_includes(output, "core_concept", "agent");

  output = await analyze_prompt("A personal list that works offline");
  assert_fact_includes(output, "scope", "personal");
  assert_fact_includes(output, "offline_requirement", "true");
  assert.ok(output._capabilities.some((capability) => capability._id === "offline"));

  output = await analyze_prompt("A team task manager with email notifications");
  assert_fact_includes(output, "scope", "team");
  assert_fact_includes(output, "core_concept", "task_manager");
  assert_fact_includes(output, "notification_capabilities", "Email");
  assert_question_answered(output, "notification_capabilities");

  output = await analyze_prompt("A public app with Google login");
  assert_fact_includes(output, "scope", "public");
  assert_fact_includes(output, "authentication", "Google login");
  assert_question_answered(output, "authentication");

  output = await analyze_prompt("I want to build something custom");
  assert.equal(output._scope, "unknown");
  assert.equal(find_fact(output, "primary_user"), undefined);
  assert_question_unresolved(output, "primary_user");
  assert.notEqual(output._scope, "business");

  output = await analyze_prompt("Make me an app");
  assert.equal(output._scope, "unknown");
  assert.equal(find_fact(output, "primary_user"), undefined);
  assert_question_unresolved(output, "primary_user");
  assert.notEqual(output._scope, "business");
}

async function assert_initial_semantic_trait_matrix(): Promise<void> {
  const cases = [
    {
      _prompt: "I want to build a shopping list for myself",
      _patterns: ["list_or_tracker", "commerce"] as XVibeInitialSemanticPattern[],
      _object: "shopping_item",
      _lifecycle: ["needed", "purchased"],
      _domain: "shopping",
    },
    {
      _prompt: "I want to build a to-do list",
      _patterns: ["list_or_tracker"] as XVibeInitialSemanticPattern[],
      _object: "task",
      _lifecycle: ["active", "completed"],
      _domain: "task",
    },
    {
      _prompt: "I want to build a calories tracker for food",
      _patterns: ["list_or_tracker"] as XVibeInitialSemanticPattern[],
      _object: "calorie_entry",
      _lifecycle: ["logged", "reviewed"],
      _domain: "nutrition",
    },
    {
      _prompt: "I want to build a food tracker",
      _patterns: ["list_or_tracker"] as XVibeInitialSemanticPattern[],
      _object: "meal",
      _lifecycle: ["planned", "logged"],
      _domain: "nutrition",
    },
    {
      _prompt: "I want to build a packing list for travel",
      _patterns: ["list_or_tracker"] as XVibeInitialSemanticPattern[],
      _object: "packing_item",
      _lifecycle: ["needed", "packed"],
      _domain: "travel",
    },
    {
      _prompt: "I want to build a reading list for books and articles",
      _patterns: ["list_or_tracker", "catalog_or_content"] as XVibeInitialSemanticPattern[],
      _object: "reading_item",
      _lifecycle: ["unread", "finished"],
      _domain: "reading",
    },
    {
      _prompt: "I want to build a daily habit tracker with check-ins",
      _patterns: ["list_or_tracker"] as XVibeInitialSemanticPattern[],
      _object: "habit",
      _lifecycle: ["recurring", "logged"],
      _domain: "habit",
    },
    {
      _prompt: "I want to build an expense tracker for receipts",
      _patterns: ["list_or_tracker", "crud_or_record_management"] as XVibeInitialSemanticPattern[],
      _object: "expense",
      _lifecycle: ["recorded", "categorized"],
      _domain: "expense",
    },
    {
      _prompt: "I want to build a bug tracker with open, in-progress, and resolved issues",
      _patterns: ["workflow", "crud_or_record_management"] as XVibeInitialSemanticPattern[],
      _object: "issue",
      _lifecycle: ["open", "in_progress", "resolved"],
      _domain: "issue",
    },
    {
      _prompt: "I want to build an appointment scheduler",
      _patterns: ["scheduling"] as XVibeInitialSemanticPattern[],
      _object: "appointment",
      _lifecycle: ["scheduled", "cancelled"],
      _domain: "appointment",
    },
    {
      _prompt: "I want to build a recipe catalog to browse, search, and favorite recipes",
      _patterns: ["catalog_or_content"] as XVibeInitialSemanticPattern[],
      _object: "recipe",
      _lifecycle: ["available", "favorited"],
      _domain: "recipe",
      _actions: ["browse", "search", "favorite"],
    },
  ];

  for (const item of cases) {
    const output = await analyze_prompt(item._prompt);
    assert.ok(output._semantic_traits, item._prompt);
    assert_valid_output(output);
    for (const pattern of item._patterns) {
      assert_pattern(output, pattern);
    }
    assert_core_object(output, item._object);
    assert_lifecycle_states(output, item._object, item._lifecycle);
    assert.equal(semantic_traits(output)._domain._value, item._domain, item._prompt);
    assert_fact_includes(output, "semantic_core_objects", item._object);
    for (const action of item._actions ?? []) {
      assert_user_action(output, action);
    }
  }

  const shopping = await analyze_prompt("I want to build a shopping list for myself");
  assert.equal(shopping._selected_app_type, "custom");
  assert.equal(shopping._inferred_archetype, "personal_list");
  assert.equal(semantic_traits(shopping)._compatibility._relationship, "alias");
  assert_task_list_artifacts(await analyze_prompt("I want to build a to-do list"));

  const grocery = extract_xvibe_initial_semantic_traits({
    _initial_vision: "Make a grocery checklist for my home",
    _inferred_archetype: "personal_list",
    _scope: "personal",
  });
  const shopping_direct = extract_xvibe_initial_semantic_traits({
    _initial_vision: "Build a shopping list for myself",
    _inferred_archetype: "personal_list",
    _scope: "personal",
  });
  assert.deepEqual(
    grocery._core_objects.map((item) => item._id),
    shopping_direct._core_objects.map((item) => item._id),
  );
  assert.equal(grocery._domain._value, shopping_direct._domain._value);

  const ambiguous = await analyze_prompt("Build me an app");
  assert.equal(ambiguous._inferred_archetype, "ambiguous_custom");
  assert.deepEqual(trait_patterns(ambiguous), ["unknown"]);
  assert.equal(semantic_traits(ambiguous)._domain._value, "unknown");
  assert.equal(semantic_traits(ambiguous)._core_objects.length, 0);

  const crm = await analyze_prompt("CRM for our sales representatives");
  assert.equal(crm._inferred_archetype, "crm");
  assert.equal(semantic_traits(crm)._compatibility._relationship, "alias");
  assert_pattern(crm, "crud_or_record_management");
  assert_core_object(crm, "customer");

  const game = await analyze_prompt("A multiplayer trivia game");
  assert.equal(game._inferred_archetype, "game");
  assert_pattern(game, "game");

  const api = await analyze_prompt("An API that receives Stripe webhooks");
  assert.equal(api._inferred_archetype, "api");
  assert_pattern(api, "api_or_service");

  const agent = await analyze_prompt("An AI assistant that helps users plan trips");
  assert.equal(agent._inferred_archetype, "agent");
  assert_pattern(agent, "agent_or_assistant");

  const deterministic = extract_xvibe_initial_semantic_traits({
    _initial_vision: "I want to build a recipe catalog",
    _selected_app_type: "custom",
    _inferred_archetype: "ambiguous_custom",
    _scope: "unknown",
  });
  assert.deepEqual(
    extract_xvibe_initial_semantic_traits({
      _initial_vision: "I want to build a recipe catalog",
      _selected_app_type: "custom",
      _inferred_archetype: "ambiguous_custom",
      _scope: "unknown",
    }),
    deterministic,
  );
  assert.deepEqual(
    normalize_xvibe_initial_semantic_traits(deterministic),
    deterministic,
  );

  assert.deepEqual(validate_xvibe_initial_semantic_traits(undefined), []);
  const malformed = {
    ...deterministic,
    _patterns: [
      deterministic._patterns[0],
      deterministic._patterns[0],
      {
        ...deterministic._patterns[0],
        _value: "unknown",
      },
    ],
    _object_lifecycle: [
      {
        ...deterministic._object_lifecycle[0],
        _states: ["available", ""],
      },
    ],
    _domain: {
      ...deterministic._domain,
      _confidence: 1.4,
    },
  };
  const trait_errors = validate_xvibe_initial_semantic_traits(malformed);
  assert.ok(trait_errors.some((error) => error.startsWith("duplicate_trait_value:semantic_patterns")));
  assert.ok(trait_errors.includes("semantic_patterns_contradict_unknown"));
  assert.ok(trait_errors.includes("semantic_domain_confidence_invalid"));
  assert.ok(trait_errors.some((error) => error.startsWith("semantic_lifecycle_state_invalid")));

  const invalid_plan = {
    ...valid_shopping_list_contract(),
    _semantic_traits: malformed,
  };
  const invalid_validation = validate_xvibe_initial_planning_output(invalid_plan);
  assert.equal(invalid_validation._ok, false);
  if (invalid_validation._ok) {
    throw new Error("invalid semantic traits unexpectedly passed");
  }
  assert.ok(invalid_validation._errors.includes("semantic_domain_confidence_invalid"));

  const legacy = validate_xvibe_initial_planning_output(valid_shopping_list_contract());
  assert.equal(legacy._ok, true, legacy._ok ? "" : legacy._errors.join(","));
}

async function assert_trait_adaptive_question_matrix(): Promise<void> {
  let output = await analyze_prompt("I want to build a packing list for travel");
  assert_current_question(output, "list_structure");
  assert.ok(
    ["list_structure", "list_item_fields"].includes(output._current_question?._id ?? ""),
    "packing list should start with list structure or item details",
  );
  assert_question_text_matches(output, /packing item|packed/iu);
  assert_question_text_omits(output, /staff login|role-based access|sales|managers/iu);
  assert_unique_question_ids(output);
  assert_unique_question_semantic_keys(output);

  output = await analyze_prompt("I want to build a reading list for books and articles");
  assert_question_text_matches(output, /reading item|reading status|browse|catalog|status/iu);
  assert_question_text_omits(output, /purchased|shopping item/iu);
  assert_unique_question_semantic_keys(output);

  output = await analyze_prompt("I want to build a private habit tracker with daily check-ins");
  assert_current_question(output, "review_cycle");
  assert_question_text_matches(output, /habit|check-in|recurrence|recurring|logged/iu);
  assert_question_text_omits(output, /sales|managers|staff login|role-based access/iu);

  output = await analyze_prompt("I want to build an expense tracker for receipts and categories");
  assert_question_text_matches(output, /expense|categor|history|recorded/iu);
  assert_question_text_omits(output, /sales|reporting output/iu);

  output = await analyze_prompt("I want to build a bug tracker with open, in-progress, and resolved issues for our team");
  assert_question_text_matches(output, /issue|lifecycle|status|assignment|workflow|resolved/iu);
  assert_question_text_omits(output, /sales|reporting output/iu);

  output = await analyze_prompt("I want to build an appointment scheduler");
  assert.ok(
    ["scheduled_object", "time_model", "participants"].includes(output._current_question?._id ?? ""),
    `unexpected scheduling question: ${output._current_question?._id}`,
  );
  assert_question_text_matches(output, /appointment|schedule|time|participant|availability|cancel|reschedule/iu);
  assert_question_text_omits(output, /reporting output|crud/iu);

  output = await analyze_prompt("I want to build a recipe catalog to browse, search, and favorite recipes");
  assert.ok(
    ["content_metadata", "browse_detail_behavior", "categorization", "search_filter", "favorites_or_status"]
      .includes(output._current_question?._id ?? ""),
    `unexpected catalog question: ${output._current_question?._id}`,
  );
  assert_question_text_matches(output, /recipe|metadata|categor|search|favorite|browse/iu);
  assert_question_text_omits(output, /completed item|packed|purchased|hide it from the active list/iu);

  const packing_a = await analyze_prompt("I want to build a travel packing checklist");
  const packing_b = await analyze_prompt("I want to build a pack for a trip list");
  assert.equal(
    packing_a._current_question?._semantic_key ?? packing_a._current_question?._id,
    packing_b._current_question?._semantic_key ?? packing_b._current_question?._id,
  );

  const shopping = await analyze_prompt("I want to build shopping list for myself");
  assert_current_question(shopping, "list_structure");
  assert.equal(
    shopping._current_question?._question,
    "Do you want one shopping list or multiple named lists?",
  );
  const task = await analyze_prompt("I want to build to do list");
  assert_current_question(task, "list_structure");
  assert.match(task._current_question?._question ?? "", /to-do list/iu);

  const packing_traits = extract_xvibe_initial_semantic_traits({
    _initial_vision: "I want to build a packing list for travel",
    _inferred_archetype: "personal_list",
    _scope: "personal",
  });
  let selection = select_xvibe_adaptive_initial_planning_questions({
    _inferred_archetype: "personal_list",
    _scope: "personal",
    _facts: [],
    _semantic_traits: packing_traits,
    _answers: {
      list_structure: {
        _question_id: "list_structure",
        _value: "One list",
        _state: "confirmed",
      },
    },
  });
  assert.equal(selection._questions.some((question) => question._id === "list_structure"), false);
  assert.equal(selection._current_question?._id, "list_item_fields");

  selection = select_xvibe_adaptive_initial_planning_questions({
    _inferred_archetype: "personal_list",
    _scope: "personal",
    _facts: [
      {
        _id: "completed_item_behavior",
        _label: "Packed item behavior",
        _value: "Hide packed items",
        _state: "explicit",
        _confidence: 0.95,
        _question_id: "completed_item_behavior",
      },
    ],
    _semantic_traits: packing_traits,
    _answers: {
      list_structure: {
        _question_id: "list_structure",
        _value: "One list",
        _state: "confirmed",
      },
      list_item_fields: {
        _question_id: "list_item_fields",
        _value: ["Category"],
        _state: "confirmed",
      },
    },
  });
  assert.equal(selection._questions.some((question) => question._id === "completed_item_behavior"), false);

  output = await analyze_prompt("Build me an app");
  assert_current_question(output, "purpose_clarification");

  const deterministic_a = select_xvibe_adaptive_initial_planning_questions({
    _inferred_archetype: "ambiguous_custom",
    _scope: "unknown",
    _facts: [],
    _answers: {},
    _semantic_traits: extract_xvibe_initial_semantic_traits({
      _initial_vision: "I want to build a recipe catalog",
      _inferred_archetype: "ambiguous_custom",
      _scope: "unknown",
    }),
  });
  const deterministic_b = select_xvibe_adaptive_initial_planning_questions({
    _inferred_archetype: "ambiguous_custom",
    _scope: "unknown",
    _facts: [],
    _answers: {},
    _semantic_traits: extract_xvibe_initial_semantic_traits({
      _initial_vision: "I want to build a recipe catalog",
      _inferred_archetype: "ambiguous_custom",
      _scope: "unknown",
    }),
  });
  assert.deepEqual(deterministic_b, deterministic_a);
}

async function assert_trait_list_tracker_synthesis_matrix(): Promise<void> {
  let calories = await analyze_prompt("I want to build a calories tracker for food");
  assert.equal(has_entity(calories, "calorie_entry"), true);
  assert.equal(has_entity(calories, "list_item"), false);
  assert.equal(has_view(calories, "calorie_tracker"), true);
  assert.equal(has_view(calories, "list_list"), false);
  assert.equal(has_flow(calories, "log_calorie_entry"), true);
  assert.equal(has_flow(calories, "edit_calorie_entry"), true);
  assert.equal(has_flow(calories, "delete_calorie_entry"), true);
  assert.equal(has_flow(calories, "review_calorie_entry"), true);
  assert.equal(has_milestone(calories, "working_calorie_tracker"), true);
  assert.equal(calories._goal, "Build a calorie tracker");
  assert.doesNotMatch(calories._goal, /list list/iu);
  assert_current_question(calories, "list_structure");
  calories = semantic_ready_plan(calories, {
    list_structure: "single",
    list_item_fields: ["name", "date", "notes"],
    completed_item_behavior: "retain_completed",
  });
  let readiness = evaluate_xvibe_initial_planning_confirmation_readiness(calories);
  assert.equal(readiness._ready, true);
  assert.deepEqual(readiness._blockers, []);

  const todo = await analyze_prompt("I want to build a todo list for myself");
  assert_core_object(todo, "task");
  assert.equal(has_flow(todo, "complete_task"), true);
  assert.equal(has_flow(todo, "mark_task_complete"), false);
  assert_unique_plan_artifact_ids(todo);

  const shopping_baseline = await analyze_prompt("I want to build a shopping list for myself");
  assert_core_object(shopping_baseline, "shopping_item");
  assert.equal(has_flow(shopping_baseline, "mark_purchased"), true);
  assert.equal(has_flow(shopping_baseline, "mark_shopping_item_complete"), false);
  assert_unique_plan_artifact_ids(shopping_baseline);

  const unknown_tracker = await analyze_prompt("I want to build a tracker");
  assert_current_question(unknown_tracker, "purpose_clarification");
  assert.equal(has_entity(unknown_tracker, "list_item"), false);
  assert.equal(has_view(unknown_tracker, "list_list"), false);
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(unknown_tracker);
  assert.equal(readiness._ready, false);
  assert.ok(readiness._blockers.some((blocker) =>
    blocker._id === "required_decision_unresolved:purpose_clarification" ||
    blocker._id === "current_question_active" ||
    blocker._id === "required_core_object_missing"
  ));

  const widget_tracker = await answer_current_question(unknown_tracker, "widgets");
  assert_core_object(widget_tracker, "widget");
  assert.equal(has_entity(widget_tracker, "widget"), true);
  assert.equal(has_view(widget_tracker, "widget_list"), true);
  assert.equal(has_flow(widget_tracker, "add_widget"), true);
  assert.equal(has_flow(widget_tracker, "edit_widget"), true);
  assert.equal(has_flow(widget_tracker, "delete_widget"), true);
  assert.equal(has_flow(widget_tracker, "mark_widget_complete"), false);
  assert.equal(entity_fields(widget_tracker, "widget").includes("status"), false);
  assert_current_question(widget_tracker, "primary_user");
  assert.equal(widget_tracker._planning_status, "awaiting_answer");
  assert.equal(widget_tracker._status, "collecting-information");
  assert.equal((widget_tracker as any)._questions_complete, undefined);
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(widget_tracker);
  assert.equal(readiness._ready, false);
  assert.ok(readiness._blockers.some((blocker) =>
    blocker._id === "scope_unresolved" ||
    blocker._id === "current_question_active" ||
    blocker._id === "required_decision_unresolved:primary_user"
  ));
  assert.ok(!readiness._blockers.some((blocker) =>
    blocker._id === "required_core_object_missing" ||
    blocker._id === "archetype_unresolved"
  ));

  let widget_personal = await answer_current_question(widget_tracker, "Just me");
  assert.equal(widget_personal._scope, "personal");
  assert_fact_includes(widget_personal, "scope", "personal");
  assert_current_question(widget_personal, "list_structure");
  widget_personal = semantic_ready_plan(widget_personal, {
    list_structure: "single",
    list_item_fields: ["name", "category"],
    completed_item_behavior: "retain_completed",
  });
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(widget_personal);
  assert.equal(readiness._ready, true, JSON.stringify(readiness._blockers));
  assert.deepEqual(readiness._blockers, []);

  let plant_keeper = await analyze_prompt("I want to build an app to keep track of my plants and when I water them");
  assert.equal(plant_keeper._scope, "personal");
  assert_current_question(plant_keeper, "purpose_clarification");
  plant_keeper = await answer_current_question(plant_keeper, "plant (pot)");
  assert_core_object(plant_keeper, "plant");
  assert_fact_includes(plant_keeper, "semantic_core_objects", "plant");
  assert.equal(has_entity(plant_keeper, "plant"), true);
  assert.equal(has_view(plant_keeper, "plant_list"), true);
  assert.equal(has_flow(plant_keeper, "add_plant"), true);
  assert.equal(has_flow(plant_keeper, "edit_plant"), true);
  assert.equal(has_flow(plant_keeper, "delete_plant"), true);
  assert.equal(has_flow(plant_keeper, "water_plant"), true);
  assert.equal(has_flow(plant_keeper, "mark_plant_complete"), false);
  assert.equal(has_entity(plant_keeper, "plsnt"), false);
  assert.equal(entity_fields(plant_keeper, "plant").includes("last_watered_at"), true);
  assert.equal(entity_fields(plant_keeper, "plant").includes("status"), false);
  assert_current_question(plant_keeper, "list_structure");
  assert.equal(plant_keeper._planning_status, "awaiting_answer");
  assert.equal((plant_keeper as any)._questions_complete, undefined);
  plant_keeper = semantic_ready_plan(plant_keeper, {
    list_structure: "single",
    list_item_fields: ["name", "date", "notes"],
    completed_item_behavior: "retain_completed",
  });
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(plant_keeper);
  assert.equal(readiness._ready, true, JSON.stringify(readiness._blockers));
  assert.deepEqual(readiness._blockers, []);

  let packing = await analyze_prompt("I want to build a packing list for travel");
  assert.equal(has_entity(packing, "packing_item"), true);
  assert.equal(has_view(packing, "packing_list"), true);
  assert.equal(has_flow(packing, "add_packing_item"), true);
  assert.equal(has_flow(packing, "edit_packing_item"), true);
  assert.equal(has_flow(packing, "delete_packing_item"), true);
  assert.equal(has_flow(packing, "mark_packed"), true);
  assert.equal(has_flow(packing, "mark_unpacked"), true);
  assert.equal(has_milestone(packing, "working_packing_list"), true);
  assert.equal(has_entity(packing, "shopping_item"), false);
  assert.equal(has_flow(packing, "mark_purchased"), false);
  assert_unique_plan_artifact_ids(packing);

  const packed_hidden = apply_answer_direct(
    packing,
    "completed_item_behavior",
    "Hide it from the active list",
  );
  assert.equal(has_flow(packed_hidden, "hide_packed_packing_items"), true);
  assert.equal(has_view(packed_hidden, "packing_history"), false);
  const packed_history = apply_answer_direct(
    packing,
    "completed_item_behavior",
    "Move it to a separate history view",
  );
  assert.equal(has_view(packed_history, "packing_history"), true);
  assert.equal(has_flow(packed_history, "archive_packed_packing_item"), true);

  const packing_question = find_question(packing, "list_structure");
  let multiple_packing = apply_answer_with_question(packing, packing_question, "Multiple named lists");
  assert.equal(has_entity(multiple_packing, "packing_list"), true);
  assert.equal(has_view(multiple_packing, "packing_list_overview"), true);
  assert.equal(has_flow(multiple_packing, "create_packing_list"), true);
  assert.equal(entity_fields(multiple_packing, "packing_item").includes("packing_list_id"), true);
  const revised_packing = apply_answer_with_question(multiple_packing, packing_question, "One list");
  assert.equal(has_entity(revised_packing, "packing_list"), false);
  assert.equal(has_view(revised_packing, "packing_list_overview"), false);
  assert.equal(has_flow(revised_packing, "create_packing_list"), false);
  assert.equal(entity_fields(revised_packing, "packing_item").includes("packing_list_id"), false);
  const idempotent_packing = apply_answer_with_question(multiple_packing, packing_question, "Multiple named lists");
  assert_unique_plan_artifact_ids(idempotent_packing);
  assert.equal(
    idempotent_packing._proposed_entities.filter((entity) => entity._id === "packing_list").length,
    1,
  );

  const reading = await analyze_prompt("I want to build a reading list for books and articles");
  assert.equal(has_entity(reading, "reading_item"), true);
  assert.equal(has_view(reading, "reading_list"), true);
  assert.equal(has_flow(reading, "add_reading_item"), true);
  assert.equal(has_flow(reading, "edit_reading_item"), true);
  assert.equal(has_flow(reading, "remove_reading_item"), true);
  assert.equal(has_flow(reading, "update_reading_status"), true);
  assert.equal(has_milestone(reading, "working_reading_list"), true);
  const reading_visible = apply_answer_direct(reading, "completed_item_behavior", "Keep it visible");
  assert.equal(has_flow(reading_visible, "show_finished_reading_items"), true);
  assert.equal(has_flow(reading_visible, "mark_purchased"), false);
  assert_unique_plan_artifact_ids(reading);

  const habit = await analyze_prompt("I want to build a private habit tracker with daily check-ins");
  assert.equal(has_entity(habit, "habit"), true);
  assert.equal(has_view(habit, "habit_tracker"), true);
  assert.equal(has_flow(habit, "create_habit"), true);
  assert.equal(has_flow(habit, "edit_habit"), true);
  assert.equal(has_flow(habit, "record_check_in"), true);
  assert.equal(has_flow(habit, "delete_habit"), false);
  assert.equal(has_milestone(habit, "working_habit_tracker"), true);
  let habit_details = apply_answer_direct(habit, "list_item_fields", ["Recurrence", "Notes"]);
  assert.equal(entity_fields(habit_details, "habit").includes("recurrence"), true);
  assert.equal(entity_fields(habit_details, "habit").includes("notes"), true);
  habit_details = apply_answer_direct(habit_details, "history_behavior", "Recent history");
  assert.equal(has_view(habit_details, "habit_history"), true);
  assert_unique_plan_artifact_ids(habit_details);

  const expense = await analyze_prompt("I want to build an expense tracker for receipts and categories");
  assert.equal(has_entity(expense, "expense"), true);
  assert.equal(has_view(expense, "expense_tracker"), true);
  assert.equal(has_flow(expense, "add_expense"), true);
  assert.equal(has_flow(expense, "edit_expense"), true);
  assert.equal(has_flow(expense, "delete_expense"), true);
  assert.equal(has_flow(expense, "categorize_expense"), true);
  assert.equal(has_milestone(expense, "working_expense_tracker"), true);
  assert.equal(entity_fields(expense, "expense").includes("amount"), true);
  assert.equal(entity_fields(expense, "expense").includes("category"), true);
  const expense_details = apply_answer_direct(expense, "list_item_fields", ["Date", "Notes"]);
  assert.equal(entity_fields(expense_details, "expense").includes("date"), true);
  assert.equal(entity_fields(expense_details, "expense").includes("notes"), true);
  assert_unique_plan_artifact_ids(expense_details);

  const shared = await analyze_prompt("I want to build a shared packing list for my team");
  const local = apply_answer_direct(shared, "sync_behavior", "Local only");
  assert.equal(has_capability(local, "synchronization"), false);
  assert.equal(has_module(local, "server_persistence"), false);
  const synced = apply_answer_direct(shared, "sync_behavior", "Sync across my devices");
  assert.equal(has_capability(synced, "synchronization"), true);
  assert.equal(has_module(synced, "server_persistence"), true);
  assert.equal(has_module(synced, "sync"), true);

  for (const output of [packing, reading, habit, expense, shared]) {
    assert.equal(has_module(output, "authentication"), false);
    assert.equal(has_capability(output, "authentication"), false);
    assert.equal(has_milestone(output, "dashboard-management"), false);
    assert_question_omitted(output, "reporting_capabilities");
    assert_unique_plan_artifact_ids(output);
  }

  const shopping = await analyze_prompt("I want to build shopping list for myself");
  assert.equal(has_entity(shopping, "shopping_item"), true);
  assert.equal(has_view(shopping, "shopping_list"), true);
  assert.equal(has_flow(shopping, "add_shopping_item"), true);
  assert.equal(has_flow(shopping, "mark_purchased"), true);
  assert.equal(has_flow(shopping, "edit_shopping_item"), true);
  assert.equal(has_flow(shopping, "delete_shopping_item"), true);

  const task = await analyze_prompt("I want to build to do list");
  assert_task_list_artifacts(task);

  const deterministic_a = await analyze_prompt("I want to build a packing list for travel");
  const deterministic_b = await analyze_prompt("I want to build a packing list for travel");
  assert.deepEqual(
    {
      _entities: deterministic_a._proposed_entities,
      _views: deterministic_a._proposed_views,
      _flows: deterministic_a._proposed_flows,
      _milestones: deterministic_a._milestones,
    },
    {
      _entities: deterministic_b._proposed_entities,
      _views: deterministic_b._proposed_views,
      _flows: deterministic_b._proposed_flows,
      _milestones: deterministic_b._milestones,
    },
  );
}

async function assert_trait_confirmation_readiness_matrix(): Promise<void> {
  let packing = semantic_ready_plan(
    await analyze_prompt("I want to build a packing list for travel"),
    {
      list_structure: "single",
      list_item_fields: ["category"],
      completed_item_behavior: "hide_completed",
    },
  );
  let readiness = evaluate_xvibe_initial_planning_confirmation_readiness(packing);
  assert.equal(readiness._ready, true);
  assert.deepEqual(readiness._blockers, []);

  const incomplete_packing = {
    ...packing,
    _proposed_flows: packing._proposed_flows.filter((flow) =>
      flow._id !== "mark_packed" && flow._id !== "mark_unpacked"
    ),
  };
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(incomplete_packing);
  assert.equal(readiness._ready, false);
  assert.ok(readiness._blockers.some((blocker) => blocker._id === "required_lifecycle_flow_missing"));
  assert.ok(readiness._blockers.some((blocker) =>
    blocker._id === "planning_status_complete_with_readiness_blockers"
  ));
  assert.equal(
    new Set(readiness._blockers.map((blocker) => `${blocker._id}:${blocker._question_id ?? ""}`)).size,
    readiness._blockers.length,
  );

  let reading = semantic_ready_plan(
    await analyze_prompt("I want to build a reading list for books and articles"),
    {
      list_structure: "single",
      list_item_fields: ["category"],
      completed_item_behavior: "retain_completed",
    },
  );
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(reading);
  assert.equal(readiness._ready, true);
  const incomplete_reading = {
    ...reading,
    _proposed_flows: reading._proposed_flows.filter((flow) => flow._id !== "update_reading_status"),
  };
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(incomplete_reading);
  assert.equal(readiness._ready, false);
  assert.ok(readiness._blockers.some((blocker) => blocker._id === "required_lifecycle_flow_missing"));

  let habit = semantic_ready_plan(
    await analyze_prompt("I want to build a private habit tracker with daily check-ins"),
    {
      review_cycle: "daily",
      list_structure: "single",
      list_item_fields: ["recurrence"],
      completed_item_behavior: "retain_completed",
      reminder_behavior: "none",
    },
  );
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(habit);
  assert.equal(readiness._ready, true);
  const missing_check_in = {
    ...habit,
    _proposed_flows: habit._proposed_flows.filter((flow) => flow._id !== "record_check_in"),
  };
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(missing_check_in);
  assert.equal(readiness._ready, false);
  assert.ok(readiness._blockers.some((blocker) => blocker._id === "required_check_in_flow_missing"));

  let expense = semantic_ready_plan(
    await analyze_prompt("I want to build an expense tracker for receipts and categories"),
    {
      list_structure: "single",
      record_fields: ["amount", "category"],
      record_lifecycle: ["active", "archived"],
      list_item_fields: ["amount", "category"],
      first_workflow: "create_record",
      completed_item_behavior: "retain_completed",
    },
  );
  expense._scope = "personal";
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(expense);
  assert.equal(readiness._ready, true);
  const missing_expense_fields = {
    ...expense,
    _proposed_entities: expense._proposed_entities.map((entity) =>
      entity._id === "expense"
        ? { ...entity, _fields: (entity._fields ?? []).filter((field) => field !== "amount" && field !== "category") }
        : entity
    ),
  };
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(missing_expense_fields);
  assert.equal(readiness._ready, false);
  assert.ok(readiness._blockers.some((blocker) => blocker._id === "required_expense_amount_missing"));
  assert.ok(readiness._blockers.some((blocker) => blocker._id === "required_expense_category_missing"));

  let bug = semantic_ready_plan(
    await analyze_prompt("I want to build a bug tracker with open, in-progress, and resolved issues for our team"),
    {
      list_structure: "single",
      list_item_fields: ["priority"],
      record_fields: ["status", "owner"],
      record_lifecycle: ["open", "in_progress", "resolved"],
      first_workflow: "update_status",
      assignment_model: "team_queue",
      completed_item_behavior: "retain_completed",
    },
  );
  bug = assert_valid_output({
    ...bug,
    _scope: "team",
    _proposed_entities: [{ _id: "issue", _title: "Issue", _fields: ["title", "status", "owner"] }],
    _proposed_views: [{ _id: "issue_list", _title: "Issue List" }, { _id: "issue_detail", _title: "Issue Detail" }],
    _proposed_flows: [
      { _id: "create_issue", _title: "Create Issue" },
      { _id: "edit_issue", _title: "Edit Issue" },
      { _id: "update_issue_status", _title: "Update Issue Status" },
    ],
    _milestones: [{ _id: "working_issue_tracker", _title: "Working Issue Tracker", _items: ["Issue model"] }],
  });
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(bug);
  assert.equal(readiness._ready, true);
  const assignment_question = find_question(bug, "assignment_model");
  const bug_missing_assignment = assert_valid_output({
    ...bug,
    _planning_status: "awaiting_answer",
    _status: "awaiting-answer",
    _current_question: assignment_question,
    _unanswered_required_question_ids: ["assignment_model"],
    _answers: Object.fromEntries(Object.entries(bug._answers).filter(([id]) => id !== "assignment_model")),
  });
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(bug_missing_assignment);
  assert.equal(readiness._ready, false);
  assert.ok(readiness._blockers.some((blocker) => blocker._id === "required_assignment_unresolved"));

  let appointment = semantic_ready_plan(
    await analyze_prompt("I want to build an appointment scheduler"),
    {
      scheduled_object: "Appointment",
      time_model: "start_end",
      participants: ["owner", "guest"],
      availability_conflicts: "basic_conflicts",
      cancellation_rescheduling: "cancel_and_reschedule",
    },
  );
  appointment = assert_valid_output({
    ...appointment,
    _scope: "personal",
    _proposed_entities: [{ _id: "appointment", _title: "Appointment", _fields: ["title", "start_time", "end_time", "status"] }],
    _proposed_views: [{ _id: "appointment_scheduler", _title: "Appointment Scheduler" }],
    _proposed_flows: [
      { _id: "schedule_appointment", _title: "Schedule Appointment" },
      { _id: "reschedule_appointment", _title: "Reschedule Appointment" },
      { _id: "cancel_appointment", _title: "Cancel Appointment" },
    ],
    _milestones: [{ _id: "working_appointment_scheduler", _title: "Working Appointment Scheduler", _items: ["Appointment model"] }],
  });
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(appointment);
  assert.equal(readiness._ready, true);
  const time_question = find_question(appointment, "time_model");
  const appointment_missing_time = assert_valid_output({
    ...appointment,
    _planning_status: "awaiting_answer",
    _status: "awaiting-answer",
    _current_question: time_question,
    _unanswered_required_question_ids: ["time_model"],
    _answers: Object.fromEntries(Object.entries(appointment._answers).filter(([id]) => id !== "time_model")),
  });
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(appointment_missing_time);
  assert.equal(readiness._ready, false);
  assert.ok(readiness._blockers.some((blocker) =>
    blocker._id === "required_scheduling_time_model_unresolved" ||
    blocker._id === "required_decision_unresolved:time_model"
  ));

  let recipe = with_confirmed_answers(
    await analyze_prompt("I want to build a recipe catalog to browse, search, and favorite recipes"),
    {
      content_metadata: ["category", "status"],
      browse_detail_behavior: "list_and_detail",
      categorization: ["manual_categories"],
      favorites_or_status: "favorites",
    },
  );
  recipe = assert_valid_output({
    ...recipe,
    _scope: "personal",
    _current_question: null,
    _unanswered_required_question_ids: [],
    _planning_status: "complete",
    _status: "ready-for-confirmation",
    _proposed_entities: [{ _id: "recipe", _title: "Recipe", _fields: ["title", "category", "status"] }],
    _proposed_views: [{ _id: "recipe_catalog", _title: "Recipe Catalog" }, { _id: "recipe_detail", _title: "Recipe Detail" }],
    _proposed_flows: [{ _id: "add_recipe", _title: "Add Recipe" }, { _id: "favorite_recipe", _title: "Favorite Recipe" }],
    _milestones: [{ _id: "working_recipe_catalog", _title: "Working Recipe Catalog", _items: ["Recipe catalog"] }],
  });
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(recipe);
  assert.equal(readiness._ready, true);
  assert.deepEqual(readiness._blockers, []);
  assert.ok(readiness._warnings.some((warning) =>
    warning._id === "optional_decision_unresolved:search_filter"
  ));

  const shopping = await ready_personal_shopping_list_plan();
  assert.equal(evaluate_xvibe_initial_planning_confirmation_readiness(shopping)._ready, true);
  const task = await ready_task_list_plan();
  assert.equal(evaluate_xvibe_initial_planning_confirmation_readiness(task)._ready, true);
  const calorie_tracker = await ready_calorie_tracker_plan();
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(calorie_tracker);
  assert.equal(readiness._ready, true);
  assert.ok(readiness._summary._proposed_entities.includes("calorie_entry"));
  assert.ok(readiness._summary._proposed_views.includes("calorie_tracker"));
  assert.ok(readiness._summary._proposed_flows.includes("log_calorie_entry"));
  assert.equal(evaluate_xvibe_initial_planning_confirmation_readiness(await ready_api_plan())._ready, true);
  assert.equal(evaluate_xvibe_initial_planning_confirmation_readiness(await ready_multiplayer_game_plan())._ready, true);
  assert.equal(evaluate_xvibe_initial_planning_confirmation_readiness(await ready_agent_plan())._ready, true);

  const legacy_without_traits = assert_valid_output({
    ...shopping,
    _semantic_traits: undefined,
  });
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(legacy_without_traits);
  assert.equal(readiness._ready, true);

  const first = evaluate_xvibe_initial_planning_confirmation_readiness(recipe);
  const second = evaluate_xvibe_initial_planning_confirmation_readiness(recipe);
  assert.deepEqual(second, first);
}

async function assert_adaptive_question_matrix(): Promise<void> {
  let output = await analyze_prompt("I want to build shopping list for myself");
  assert_current_question(output, "list_structure");
  assert.equal(
    output._current_question?._question,
    "Do you want one shopping list or multiple named lists?",
  );
  assert.equal(output._current_question?._recommended_value, "single");
  assert_question_omitted(output, "primary_user");
  assert_question_omitted(output, "ai_capabilities");
  assert_question_omitted(output, "reporting_capabilities");
  assert_question_omitted(output, "notification_capabilities");
  assert_question_omitted(output, "integration_capabilities");
  assert_unique_question_ids(output);
  assert.deepEqual(
    output._current_question?._options?.map((option) => option._label)
      .filter((option) => ["Sales", "Managers", "Support", "Customers"].includes(option)),
    [],
  );

  const answered = await answer_current_question(output, "One list");
  assert.notEqual(answered._current_question?._id, "list_structure");
  assert_current_question(answered, "list_item_fields");

  output = await analyze_prompt("A private habit tracker for me");
  assert_current_question(output, "review_cycle");
  assert_question_omitted(output, "primary_user");
  assert_question_omitted(output, "tracking_unit");
  assert_question_omitted(output, "reporting_capabilities");

  output = await analyze_prompt("A grocery list for my family");
  assert_current_question(output, "list_structure");
  assert_question_omitted(output, "primary_user");

  output = await analyze_prompt("CRM for our sales representatives");
  assert_current_question(output, "first_workflow");
  assert_question_omitted(output, "primary_user");
  assert_question_omitted(output, "core_entities");

  output = await analyze_prompt("Support ticket management for our support team");
  assert_current_question(output, "record_lifecycle");
  assert_question_omitted(output, "primary_user");
  assert_question_omitted(output, "core_entities");

  output = await analyze_prompt("A simple game for my children");
  assert_current_question(output, "game_mode");

  output = await analyze_prompt("A multiplayer trivia game");
  assert_current_question(output, "game_objective");
  assert_question_omitted(output, "game_mode");

  output = await analyze_prompt("An API that receives Stripe webhooks");
  assert_current_question(output, "payload_format");
  assert_question_omitted(output, "workflow_concepts");
  assert_question_omitted(output, "primary_user");

  output = await analyze_prompt("A backend that processes uploaded files");
  assert_current_question(output, "payload_format");
  assert_question_omitted(output, "workflow_concepts");

  output = await analyze_prompt("An AI assistant that helps customers plan trips");
  assert_current_question(output, "allowed_actions");
  assert_question_omitted(output, "primary_user");
  assert_question_omitted(output, "agent_primary_task");

  output = await analyze_prompt("An internal support agent for our staff");
  assert_current_question(output, "agent_primary_task");
  assert_question_omitted(output, "primary_user");

  output = await analyze_prompt("I want to create something custom");
  assert_current_question(output, "purpose_clarification");
  assert.equal(
    output._current_question?._question,
    "What would you like this app to help you do?",
  );
  assert.deepEqual(
    question_ids(output).filter((id) =>
      ["primary_user", "core_entities", "reporting_capabilities", "authentication"].includes(id)
    ),
    [],
  );

  output = await analyze_prompt("Build me an app");
  assert_current_question(output, "purpose_clarification");

  const confirmed_answers: Record<string, XVibeInitialPlanningAnswer> = {
    list_structure: {
      _question_id: "list_structure",
      _value: "One list",
      _state: "confirmed",
    },
  };
  let selection = select_xvibe_adaptive_initial_planning_questions({
    _inferred_archetype: "personal_list",
    _scope: "personal",
    _facts: [],
    _answers: confirmed_answers,
  });
  assert.equal(selection._questions.some((question) => question._id === "list_structure"), false);
  assert.equal(selection._current_question?._id, "list_item_fields");

  selection = select_xvibe_adaptive_initial_planning_questions({
    _inferred_archetype: "personal_list",
    _scope: "personal",
    _facts: [
      {
        _id: "list_structure",
        _label: "List structure",
        _value: "One list",
        _state: "inferred",
        _confidence: 0.2,
        _question_id: "list_structure",
      },
    ],
    _answers: {},
  });
  assert.equal(selection._current_question?._id, "list_structure");

  selection = select_xvibe_adaptive_initial_planning_questions({
    _inferred_archetype: "ambiguous_custom",
    _scope: "unknown",
    _facts: [],
    _answers: {
      purpose_clarification: {
        _question_id: "purpose_clarification",
        _value: "Track invoices",
        _state: "confirmed",
      },
    },
  });
  assert.equal(selection._current_question, null);
  assert.deepEqual(selection._unanswered_required_question_ids, []);
}

async function assert_ambiguous_custom_reclassification_matrix(): Promise<void> {
  let output = await analyze_prompt("Build me an app");
  assert.equal(output._inferred_archetype, "ambiguous_custom");
  assert.equal(output._scope, "unknown");
  assert_current_question(output, "purpose_clarification");
  assert.equal(has_entity(output, "item"), true);
  assert.equal(has_view(output, "main"), true);
  assert.equal(has_flow(output, "add-item"), true);
  assert.equal(has_milestone(output, "custom-app-direction"), true);
  let readiness = evaluate_xvibe_initial_planning_confirmation_readiness(output);
  assert.equal(readiness._ready, false);

  output = await answer_current_question(output, "Help me manage my to-do list");
  assert_task_list_artifacts(output);
  assert.equal(output._scope, "personal");
  assert.equal(output._answers.purpose_clarification?._value, "Help me manage my to-do list");
  assert.equal(output._answers.purpose_clarification?._state, "confirmed");
  assert_fact_includes(output, "purpose_clarification", "Help me manage my to-do list");
  assert_current_question(output, "list_structure");
  assert.equal(output._planning_status, "awaiting_answer");
  assert.equal(output._status, "collecting-information");
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(output);
  assert.equal(readiness._ready, false);
  assert.ok(readiness._blockers.some((blocker) =>
    blocker._id === "current_question_active" ||
    blocker._id === "required_decision_unresolved:list_structure"
  ));

  output = await analyze_prompt("I want something custom");
  assert_current_question(output, "purpose_clarification");
  output = await answer_current_question(output, "Track tasks for my team");
  assert_task_list_artifacts(output);
  assert.equal(output._scope, "team");
  assert.equal(output._answers.purpose_clarification?._value, "Track tasks for my team");
  assert_current_question(output, "list_structure");
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(output);
  assert.equal(readiness._ready, false);
  assert.equal(readiness._summary._archetype, "personal_list");

  output = await analyze_prompt("Build me an app");
  output = apply_answer_direct(output, "purpose_clarification", "blue workspace");
  assert.equal(output._inferred_archetype, "ambiguous_custom");
  assert.equal(output._planning_status, "blocked");
  assert.notEqual(output._status, "ready-for-confirmation");
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(output);
  assert.equal(readiness._ready, false);
  assert.ok(readiness._blockers.some((blocker) => blocker._id === "archetype_unresolved"));
}

async function assert_progressive_answer_application_matrix(): Promise<void> {
  let output = await analyze_prompt("I want to build shopping list for myself");
  assert.equal(output._selected_app_type, "custom");
  assert.equal(output._inferred_archetype, "personal_list");
  assert.equal(output._scope, "personal");
  assert.ok(has_entity(output, "shopping_item"));
  assert.equal(has_entity(output, "list-item"), false);
  assert.ok(has_view(output, "shopping_list"));
  assert.equal(has_view(output, "frequent-items"), false);
  assert.ok(has_flow(output, "add_shopping_item"));
  assert.ok(has_flow(output, "mark_purchased"));
  assert.ok(has_flow(output, "edit_shopping_item"));
  assert.ok(has_flow(output, "delete_shopping_item"));
  assert.equal(has_flow(output, "add-list-item"), false);
  assert.equal(has_flow(output, "mark-item-complete"), false);
  assert.ok(has_milestone(output, "working_shopping_list"));
  assert.equal(has_milestone(output, "list-basics"), false);
  assert_current_question(output, "list_structure");

  const list_structure_question = find_question(output, "list_structure");
  const single = apply_answer_with_question(output, list_structure_question, "One list");
  assert.equal(single._answers.list_structure._value, "single");
  assert.equal(single._answers.list_structure._state, "confirmed");
  assert.ok(!has_entity(single, "shopping_list"));
  assert.ok(!has_view(single, "list_overview"));
  assert.ok(!entity_fields(single, "shopping_item").includes("shopping_list_id"));
  assert_current_question(single, "list_item_fields");
  let readiness = evaluate_xvibe_initial_planning_confirmation_readiness(single);
  assert.equal(readiness._ready, false);
  assert.ok(readiness._blockers.some((blocker) =>
    blocker._id === "current_question_active" ||
    blocker._id === "required_decision_unresolved:list_item_fields"
  ));

  let multiple = apply_answer_with_question(output, list_structure_question, "Multiple named lists");
  assert.ok(has_entity(multiple, "shopping_list"));
  assert.ok(entity_fields(multiple, "shopping_item").includes("shopping_list_id"));
  assert.ok(has_view(multiple, "list_overview"));
  assert.ok(has_flow(multiple, "create_shopping_list"));
  assert.ok(has_flow(multiple, "rename_shopping_list"));
  assert.ok(has_flow(multiple, "delete_shopping_list"));
  assert.ok(has_flow(multiple, "select_shopping_list"));
  assert.ok(has_milestone(multiple, "multi_list_support"));
  assert.deepEqual(
    multiple._questions.flatMap((question) => question._options?.map((option) => option._label) ?? [])
      .filter((option) => ["Sales", "Managers", "Support", "Customers"].includes(option)),
    [],
  );
  assert.equal(has_milestone(multiple, "record_management_basics"), false);
  assert_current_question(multiple, "list_item_fields");

  const item_details = apply_answer_direct(multiple, "list_item_fields", ["Quantity", "Store"]);
  assert.ok(entity_fields(item_details, "shopping_item").includes("quantity"));
  assert.ok(entity_fields(item_details, "shopping_item").includes("store"));

  const hidden = apply_answer_direct(multiple, "completed_item_behavior", "Hide them");
  assert.ok(has_flow(hidden, "hide_completed_items"));
  assert.equal(has_view(hidden, "completed_items_history"), false);

  const retained = apply_answer_direct(multiple, "completed_item_behavior", "Keep them visible");
  assert.ok(has_flow(retained, "show_completed_items"));
  assert.equal(has_view(retained, "completed_items_history"), false);

  const separated = apply_answer_direct(multiple, "completed_item_behavior", "Move them to a separate history view");
  assert.ok(has_view(separated, "completed_items_history"));
  assert.ok(has_flow(separated, "archive_completed_item"));

  const local = apply_answer_direct(multiple, "sync_behavior", "Local only");
  assert.equal(has_capability(local, "synchronization"), false);
  assert.equal(has_module(local, "server_persistence"), false);

  const synced = apply_answer_direct(multiple, "sync_behavior", "Sync across my devices");
  assert.ok(has_capability(synced, "synchronization"));
  assert.ok(has_module(synced, "server_persistence"));
  assert.ok(has_module(synced, "sync"));

  const custom_entity_plan: XVibeInitialPlanningOutput = {
    ...multiple,
    _proposed_entities: [
      ...multiple._proposed_entities,
      {
        _id: "favorite_store",
        _title: "Favorite Store",
        _fields: ["name"],
      },
    ],
  };
  const preserved = apply_answer_direct(custom_entity_plan, "sync_behavior", "Local only");
  assert.ok(has_entity(preserved, "favorite_store"));

  const revised = apply_answer_with_question(multiple, list_structure_question, "One list");
  assert.equal(revised._answers.list_structure._state, "revised");
  assert.equal(has_entity(revised, "shopping_list"), false);
  assert.equal(has_view(revised, "list_overview"), false);
  assert.equal(has_flow(revised, "create_shopping_list"), false);
  assert.equal(entity_fields(revised, "shopping_item").includes("shopping_list_id"), false);

  const idempotent = apply_answer_with_question(multiple, list_structure_question, "Multiple named lists");
  assert.equal(
    idempotent._proposed_entities.filter((entity) => entity._id === "shopping_list").length,
    1,
  );
  assert.equal(
    idempotent._proposed_flows.filter((flow) => flow._id === "create_shopping_list").length,
    1,
  );

  const invalid = apply_xvibe_initial_planning_answer({
    _plan: output,
    _question: find_question(output, "list_structure"),
    _answer: "Enterprise dashboard",
  });
  assert.equal(invalid._ok, false);
  assert.match(invalid._ok ? "" : invalid._errors.join(","), /answer_option_invalid:list_structure/u);
  assert.deepEqual(output, await analyze_prompt("I want to build shopping list for myself"));

  let completed = apply_answer_with_question(output, list_structure_question, "One list");
  completed = apply_answer_direct(completed, "list_item_fields", ["Quantity"]);
  completed = apply_answer_direct(completed, "completed_item_behavior", "Hide them");
  completed = apply_answer_direct(completed, "sync_behavior", "Local only");
  assert.equal(completed._current_question, null);
  assert.equal(completed._planning_status, "complete");
  assert.equal(completed._status, "ready-for-confirmation");
  assert.deepEqual(completed._unanswered_required_question_ids, []);
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(completed);
  assert.equal(readiness._ready, true);
  assert.deepEqual(readiness._blockers, []);

  output = await analyze_prompt("An API that receives Stripe webhooks");
  const file_payload = apply_answer_direct(output, "payload_format", "File upload");
  assert.ok(has_capability(file_payload, "file_upload"));
  assert.ok(has_module(file_payload, "file_upload"));
  const api_auth = apply_answer_direct(file_payload, "authentication", "API key");
  assert.ok(has_capability(api_auth, "api_authentication"));
  assert.ok(has_module(api_auth, "api_authentication"));
  const queued = apply_answer_direct(api_auth, "response_behavior", "Queue work and return job status");
  assert.ok(has_entity(queued, "processing_job"));
  assert.ok(has_module(queued, "job_queue"));

  output = await analyze_prompt("A simple game for my children");
  const multiplayer = apply_answer_direct(output, "game_mode", "Multiplayer");
  assert.ok(has_entity(multiplayer, "game_session"));
  assert.ok(has_view(multiplayer, "lobby"));
  assert.ok(has_capability(multiplayer, "multiplayer_sessions"));
  const scoring = apply_answer_direct(multiplayer, "scoring_model", "Points");
  assert.ok(has_capability(scoring, "scoring"));
  assert.ok(has_flow(scoring, "update_score"));

  output = await analyze_prompt("An autonomous support agent");
  const autonomy = apply_answer_direct(output, "autonomy_boundaries", "No approval needed");
  assert.ok(has_capability(autonomy, "agent_audit"));
  assert.ok(has_capability(autonomy, "tool_permissions"));
  const allowed_actions = apply_answer_direct(output, "allowed_actions", ["Create tasks", "Escalate to a person"]);
  assert.ok(has_capability(allowed_actions, "tool_permissions"));

  output = await analyze_prompt("CRM for our sales representatives");
  const business_auth = apply_answer_direct(output, "authentication", "Staff login");
  assert.ok(has_capability(business_auth, "authentication"));
  assert.ok(has_module(business_auth, "authentication"));
}

async function ready_personal_shopping_list_plan(): Promise<XVibeInitialPlanningOutput> {
  let output = await analyze_prompt("I want to build shopping list for myself");
  const list_structure_question = find_question(output, "list_structure");
  output = apply_answer_with_question(output, list_structure_question, "One list");
  output = apply_answer_direct(output, "list_item_fields", ["Quantity"]);
  output = apply_answer_direct(output, "completed_item_behavior", "Hide them");
  assert.equal(output._planning_status, "complete");
  return output;
}

async function ready_task_list_plan(): Promise<XVibeInitialPlanningOutput> {
  let output = await analyze_prompt("I want to build to do list");
  output = apply_answer_direct(output, "list_structure", "One list");
  output = apply_answer_direct(output, "list_item_fields", ["Priority"]);
  output = apply_answer_direct(output, "completed_item_behavior", "Hide them");
  assert.equal(output._planning_status, "complete");
  return output;
}

async function ready_calorie_tracker_plan(): Promise<XVibeInitialPlanningOutput> {
  let output = await analyze_prompt("I want to build a calories tracker for food");
  output = apply_answer_direct(output, "list_structure", "One list");
  output = apply_answer_direct(output, "list_item_fields", ["Name", "Date", "Notes"]);
  output = apply_answer_direct(output, "completed_item_behavior", "Keep it visible");
  assert.equal(output._planning_status, "complete");
  assert.equal(output._status, "ready-for-confirmation");
  return output;
}

async function ready_api_plan(): Promise<XVibeInitialPlanningOutput> {
  let output = await analyze_prompt("An API that receives Stripe webhooks");
  output = apply_answer_direct(output, "payload_format", "Structured data");
  output = apply_answer_direct(output, "authentication", "API key");
  output = apply_answer_direct(output, "response_behavior", "Return result immediately");
  return output;
}

async function ready_multiplayer_game_plan(): Promise<XVibeInitialPlanningOutput> {
  let output = await analyze_prompt("A multiplayer trivia game");
  const game_mode_question: XVibeInitialPlanningQuestion = {
    _id: "game_mode",
    _label: "Game mode",
    _type: "single_choice",
    _question: "Should the first version be single-player or multiplayer?",
    _required: true,
    _options: [
      { _id: "single_player", _label: "Single-player" },
      { _id: "multiplayer", _label: "Multiplayer" },
    ],
    _affected_plan_sections: ["flows", "entities"],
  };
  output = apply_answer_with_question(output, game_mode_question, "Multiplayer");
  output = apply_answer_direct(output, "game_objective", "Answer trivia questions correctly");
  output = apply_answer_direct(output, "scoring_model", "Points");
  return output;
}

async function ready_agent_plan(): Promise<XVibeInitialPlanningOutput> {
  let output = await analyze_prompt("An AI assistant that helps customers plan trips");
  output = apply_answer_direct(output, "allowed_actions", ["Answer questions"]);
  output = apply_answer_direct(output, "autonomy_boundaries", "Only important actions");
  return output;
}

async function assert_confirmation_readiness_matrix(): Promise<void> {
  let output = await ready_personal_shopping_list_plan();
  let readiness = evaluate_xvibe_initial_planning_confirmation_readiness(output);
  assert.equal(readiness._ready, true);
  assert.deepEqual(readiness._blockers, []);
  assert.equal(readiness._summary._archetype, "personal_list");
  assert.equal(readiness._summary._goal, output._goal);
  assert.ok(readiness._summary._proposed_entities.includes("shopping_item"));
  assert.ok(readiness._summary._proposed_views.includes("shopping_list"));
  assert.ok(readiness._summary._proposed_flows.includes("add_shopping_item"));
  assert.ok(readiness._summary._milestones.includes("working_shopping_list"));
  assert.ok(readiness._confirmed_decisions.some((decision) => decision._id === "list_structure"));
  assert.ok(readiness._inferred_assumptions.length > 0);
  assert.ok(readiness._decision_effects.some((effect) =>
    effect._decision_id === "list_structure" &&
    effect._affected_plan_sections.includes("entities")
  ));

  output = await analyze_prompt("I want to build shopping list for myself");
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(output);
  assert.equal(readiness._ready, false);
  assert.ok(readiness._blockers.some((blocker) =>
    blocker._id === "current_question_active" ||
    blocker._id === "required_decision_unresolved:list_structure"
  ));

  output = await ready_personal_shopping_list_plan();
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(output);
  assert.equal(readiness._ready, true);
  assert.ok(readiness._unresolved_optional_decisions.includes("sync_behavior"));
  assert.ok(readiness._warnings.some((warning) =>
    warning._id === "optional_decision_unresolved:sync_behavior"
  ));

  output = await analyze_prompt("An API that receives Stripe webhooks");
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(output);
  assert.equal(readiness._ready, false);
  assert.ok(readiness._blockers.some((blocker) =>
    blocker._id === "required_decision_unresolved:payload_format" ||
    blocker._id === "decision_unresolved:payload_format"
  ));

  output = await ready_api_plan();
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(output);
  assert.equal(readiness._ready, true);
  assert.ok(readiness._confirmed_decisions.some((decision) => decision._id === "authentication"));

  output = await ready_multiplayer_game_plan();
  const missing_session_capability = {
    ...output,
    _capabilities: output._capabilities.filter((capability) =>
      capability._id !== "multiplayer_sessions"
    ),
  };
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(missing_session_capability);
  assert.equal(readiness._ready, false);
  assert.ok(readiness._blockers.some((blocker) =>
    blocker._id === "multiplayer_capability_missing"
  ));

  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(output);
  assert.equal(readiness._ready, true);

  output = await analyze_prompt("An AI assistant that helps customers plan trips");
  output = apply_answer_direct(output, "allowed_actions", ["Answer questions"]);
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(output);
  assert.equal(readiness._ready, false);
  assert.ok(readiness._blockers.some((blocker) =>
    blocker._id === "required_decision_unresolved:autonomy_boundaries" ||
    blocker._id === "decision_unresolved:autonomy_boundaries"
  ));

  output = await ready_agent_plan();
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(output);
  assert.equal(readiness._ready, true);
  assert.ok(has_capability(output, "ai_assistant"));

  output = await ready_personal_shopping_list_plan();
  const contradictory = {
    ...output,
    _facts: [
      ...output._facts.filter((fact) => fact._id !== "list_structure"),
      {
        _id: "list_structure",
        _label: "List structure",
        _value: "multiple_named",
        _state: "confirmed" as const,
        _source: "test",
        _question_id: "list_structure",
      },
    ],
  };
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(contradictory);
  assert.equal(readiness._ready, false);
  assert.ok(readiness._blockers.some((blocker) =>
    blocker._id === "contradictory_confirmed_answer:list_structure"
  ));

  output = await ready_personal_shopping_list_plan();
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(output);
  assert.ok(readiness._warnings.some((warning) =>
    warning._id === "assumption_unconfirmed:sharing"
  ));

  const first = evaluate_xvibe_initial_planning_confirmation_readiness(output);
  const second = evaluate_xvibe_initial_planning_confirmation_readiness(output);
  assert.deepEqual(second, first);

  const legacy_ready = {
    ...output,
    _status: "ready-for-confirmation",
  };
  delete (legacy_ready as Partial<XVibeInitialPlanningOutput>)._planning_status;
  readiness = evaluate_xvibe_initial_planning_confirmation_readiness(legacy_ready);
  assert.equal(readiness._ready, true);
  assert.equal(readiness._normalized_plan._planning_status, "complete");
}

async function assert_semantic_generation_handoff_matrix(): Promise<void> {
  const single = await ready_personal_shopping_list_plan();
  let generation = normalize_xvibe_confirmed_initial_plan_for_generation(single);
  assert.equal(generation._ok, true);
  if (!generation._ok) throw new Error(generation._errors.join(","));
  assert.equal(generation._plan._version, XVIBE_SEMANTIC_GENERATION_PLAN_VERSION);
  assert.equal(generation._plan._selected_app_type, "custom");
  assert.equal(generation._plan._inferred_archetype, "personal_list");
  assert.equal(generation._plan._scope, "personal");
  assert.ok(generation._plan._entities.some((entity) => entity._id === "shopping_item"));
  assert.equal(generation._plan._entities.some((entity) => entity._id === "shopping_list"), false);
  assert.ok(generation._plan._views.some((view) => view._id === "shopping_list"));
  assert.equal(generation._plan._views.some((view) => view._id === "list_overview"), false);
  assert.ok(generation._plan._flows.some((flow) => flow._id === "add_shopping_item"));
  assert.ok(generation._plan._flows.some((flow) => flow._id === "hide_completed_items"));
  assert.equal(generation._plan._modules.some((module) => module._id === "server_persistence"), false);
  assert.deepEqual(generation._plan._app_plan._flow_ids?.includes("add_shopping_item"), true);
  assert.ok(generation._plan._intent_plan._entity_keywords?.includes("shopping_item"));
  assert.ok(generation._plan._confirmed_decisions.some((decision) =>
    decision._id === "list_structure" &&
    decision._value === "single"
  ));

  let multiple = await analyze_prompt("I want to build shopping list for myself");
  const multiple_list_structure_question = find_question(multiple, "list_structure");
  multiple = apply_answer_with_question(multiple, multiple_list_structure_question, "Multiple named lists");
  multiple = apply_answer_direct(multiple, "list_item_fields", ["Quantity", "Store"]);
  multiple = apply_answer_direct(multiple, "completed_item_behavior", "Move them to a separate history view");
  generation = normalize_xvibe_confirmed_initial_plan_for_generation(multiple);
  assert.equal(generation._ok, true);
  if (!generation._ok) throw new Error(generation._errors.join(","));
  assert.ok(generation._plan._entities.some((entity) => entity._id === "shopping_list"));
  assert.ok(generation._plan._views.some((view) => view._id === "list_overview"));
  assert.ok(generation._plan._views.some((view) => view._id === "completed_items_history"));
  assert.ok(generation._plan._flows.some((flow) => flow._id === "create_shopping_list"));
  assert.ok(generation._plan._flows.some((flow) => flow._id === "archive_completed_item"));

  const local = apply_answer_direct(multiple, "sync_behavior", "Local only");
  generation = normalize_xvibe_confirmed_initial_plan_for_generation(local);
  assert.equal(generation._ok, true);
  if (!generation._ok) throw new Error(generation._errors.join(","));
  assert.equal(generation._plan._capabilities.some((capability) => capability._id === "synchronization"), false);
  assert.equal(generation._plan._modules.some((module) => module._id === "server_persistence"), false);
  assert.equal(generation._plan._app_plan._requires_module, false);

  const synced = apply_answer_direct(multiple, "sync_behavior", "Sync across my devices");
  generation = normalize_xvibe_confirmed_initial_plan_for_generation(synced);
  assert.equal(generation._ok, true);
  if (!generation._ok) throw new Error(generation._errors.join(","));
  assert.ok(generation._plan._capabilities.some((capability) => capability._id === "synchronization"));
  assert.ok(generation._plan._modules.some((module) => module._id === "server_persistence"));
  assert.equal(generation._plan._app_plan._requires_module, true);
  assert.ok(generation._plan._app_plan._artifacts.includes("module-spec"));

  const revised = apply_answer_with_question(multiple, multiple_list_structure_question, "One list");
  generation = normalize_xvibe_confirmed_initial_plan_for_generation(revised);
  assert.equal(generation._ok, true);
  if (!generation._ok) throw new Error(generation._errors.join(","));
  assert.ok(generation._plan._confirmed_decisions.some((decision) =>
    decision._id === "list_structure" &&
    decision._state === "revised" &&
    decision._value === "single"
  ));
  assert.equal(generation._plan._entities.some((entity) => entity._id === "shopping_list"), false);
  assert.equal(generation._plan._views.some((view) => view._id === "list_overview"), false);

  const stale_legacy = {
    ...single,
    _proposed: {
      _entities: [
        { _id: "customer", _title: "Customer", _fields: ["name", "pipeline_stage"] },
      ],
      _views: [
        { _id: "sales_dashboard", _title: "Sales Dashboard" },
      ],
      _flows: [
        { _id: "create_customer", _title: "Create Customer" },
      ],
      _server_modules: [
        { _id: "crm", _title: "CRM", _required: true },
      ],
    },
  };
  generation = normalize_xvibe_confirmed_initial_plan_for_generation(stale_legacy);
  assert.equal(generation._ok, true);
  if (!generation._ok) throw new Error(generation._errors.join(","));
  assert.ok(generation._plan._entities.some((entity) => entity._id === "shopping_item"));
  assert.equal(generation._plan._entities.some((entity) => entity._id === "customer"), false);
  assert.equal(generation._plan._selected_app_type, "custom");
  assert.equal(generation._plan._app_plan._app_type, "tool");

  const incomplete = await analyze_prompt("I want to build shopping list for myself");
  const blocked = normalize_xvibe_confirmed_initial_plan_for_generation(incomplete);
  assert.equal(blocked._ok, false);
  assert.ok(!blocked._ok && blocked._errors.includes("semantic_initial_plan_not_ready"));

  const business: XVibeInitialPlanningOutput = {
    ...single,
    _selected_app_type: "business_app",
    _inferred_archetype: "crm",
    _scope: "business",
    _goal: "Build a CRM for sales representatives",
    _summary: "Confirmed CRM plan for tracking customers and sales workflow.",
    _initial_vision: "CRM for our sales representatives",
    _facts: [
      {
        _id: "primary_user",
        _label: "Primary user",
        _value: "sales representatives",
        _state: "explicit",
        _source: "initial_vision",
        _question_id: "primary_user",
      },
      {
        _id: "core_entities",
        _label: "Core entities",
        _value: ["customers"],
        _state: "confirmed",
        _source: "test",
        _question_id: "core_entities",
      },
    ],
    _assumptions: [],
    _answers: {
      primary_user: {
        _question_id: "primary_user",
        _value: ["sales representatives"],
        _state: "explicit",
        _source: "initial_vision",
      },
      core_entities: {
        _question_id: "core_entities",
        _value: ["customers"],
        _state: "confirmed",
        _source: "test",
      },
      first_workflow: {
        _question_id: "first_workflow",
        _value: "Create customer",
        _state: "confirmed",
        _source: "test",
      },
      authentication: {
        _question_id: "authentication",
        _value: "Staff login",
        _state: "confirmed",
        _source: "test",
      },
    },
    _questions: [
      {
        _id: "primary_user",
        _type: "multiple_choice",
        _question: "Who will use this CRM?",
        _required: true,
        _options: [
          { _id: "sales_representatives", _label: "Sales representatives" },
        ],
        _answer: ["sales representatives"],
        _answer_state: "explicit",
      },
      {
        _id: "core_entities",
        _type: "multiple_choice",
        _question: "What records should this CRM manage?",
        _required: true,
        _options: [
          { _id: "customers", _label: "Customers" },
        ],
        _answer: ["customers"],
        _answer_state: "confirmed",
      },
      {
        _id: "first_workflow",
        _type: "single_choice",
        _question: "What workflow should be built first?",
        _required: true,
        _options: [
          { _id: "create_customer", _label: "Create customer" },
        ],
        _answer: "Create customer",
        _answer_state: "confirmed",
      },
      {
        _id: "authentication",
        _type: "single_choice",
        _question: "How should staff access the CRM?",
        _required: true,
        _options: [
          { _id: "staff_login", _label: "Staff login" },
        ],
        _answer: "Staff login",
        _answer_state: "confirmed",
      },
    ],
    _current_question: null,
    _proposed_entities: [
      { _id: "customer", _title: "Customer", _fields: ["name", "email", "pipeline_stage"] },
    ],
    _proposed_views: [
      { _id: "sales_pipeline", _title: "Sales Pipeline" },
    ],
    _proposed_flows: [
      { _id: "create_customer", _title: "Create Customer" },
    ],
    _proposed_modules: [
      { _id: "authentication", _title: "Authentication", _required: true },
    ],
    _capabilities: [
      { _id: "authentication", _title: "Authentication" },
      { _id: "crm", _title: "CRM" },
    ],
    _milestones: [
      { _id: "crm_basics", _title: "CRM Basics", _items: ["Create customers"] },
    ],
    _warnings: [],
    _semantic_traits: extract_xvibe_initial_semantic_traits({
      _initial_vision: "CRM for our sales representatives",
      _selected_app_type: "business_app",
      _inferred_archetype: "crm",
      _scope: "business",
    }),
    _unanswered_required_question_ids: [],
  };
  generation = normalize_xvibe_confirmed_initial_plan_for_generation(business);
  assert.equal(generation._ok, true);
  if (!generation._ok) throw new Error(generation._errors.join(","));
  assert.equal(generation._plan._app_plan._app_type, "crud");
  assert.ok(generation._plan._entities.some((entity) => entity._id === "customer"));
  assert.ok(generation._plan._flows.some((flow) => flow._id === "create_customer"));
  assert.ok(generation._plan._modules.some((module) => module._id === "authentication"));

  const from_memory = normalize_xvibe_project_memory_semantic_generation_plan({
    _confirmed_initial_plan: stale_legacy,
  });
  assert.equal(from_memory?._ok, true);
  if (!from_memory || !from_memory._ok) throw new Error("semantic memory handoff failed");
  assert.equal(from_memory._plan._selected_app_type, "custom");
  assert.equal(from_memory._plan._entities.some((entity) => entity._id === "customer"), false);

  const assert_semantic_generation_text_omits = (
    plan: any,
    forbidden: string[],
  ): void => {
    const text = JSON.stringify({
      _semantic_context: plan._semantic_context,
      _app_plan: plan._app_plan,
      _intent_plan: plan._intent_plan,
      _entities: plan._entities,
      _views: plan._views,
      _flows: plan._flows,
    }).toLowerCase();
    for (const value of forbidden) {
      assert.equal(text.includes(value), false, `unexpected semantic generation text: ${value}`);
    }
  };

  const assert_semantic_prompt_contains = (
    plan: any,
    expected: string[],
  ): void => {
    const prompt_text = semantic_generation_plan_prompt_lines(plan).join("\n").toLowerCase();
    assert.ok(prompt_text.includes("_semantic_context"));
    assert.equal(prompt_text.includes("_facts"), false);
    for (const value of expected) {
      assert.ok(prompt_text.includes(value), `semantic prompt missing: ${value}`);
    }
  };

  let packing = semantic_ready_plan(
    await analyze_prompt("I want to build a packing list for travel"),
    {
      list_structure: "single",
      list_item_fields: ["category", "notes"],
      completed_item_behavior: "hide_completed",
    },
  );
  let trait_generation = semantic_generation_for_test(packing);
  assert.equal(trait_generation._semantic_context._primary_pattern, "list_or_tracker");
  assert.equal(trait_generation._semantic_context._domain._value, "travel");
  assert.ok(trait_generation._semantic_context._core_objects.some((object: any) => object._id === "packing_item"));
  assert.ok(trait_generation._entities.some((entity: any) => entity._id === "packing_item"));
  assert.ok(trait_generation._flows.some((flow: any) => flow._id === "mark_packed"));
  assert.ok(trait_generation._intent_plan._flow_keywords.includes("packed"));
  assert.equal(trait_generation._app_plan._app_type, "tool");
  assert_semantic_generation_text_omits(trait_generation, ["shopping", "purchased", "customer", "sales"]);
  assert_semantic_prompt_contains(trait_generation, ["packing_item", "packed", "list_or_tracker"]);

  let reading = semantic_ready_plan(
    await analyze_prompt("I want to build a reading list for books and articles"),
    {
      list_structure: "single",
      list_item_fields: ["category", "notes"],
      completed_item_behavior: "retain_completed",
    },
  );
  trait_generation = semantic_generation_for_test(reading);
  assert.ok(trait_generation._semantic_context._patterns.some((pattern: any) => pattern._value === "catalog_or_content"));
  assert.ok(trait_generation._semantic_context._core_objects.some((object: any) =>
    object._id === "reading_item" || object._id === "book"
  ));
  assert.ok(trait_generation._entities.some((entity: any) =>
    entity._id === "reading_item" || entity._id === "book"
  ));
  assert.ok(trait_generation._flows.some((flow: any) => flow._id === "update_reading_status"));
  assert.ok(trait_generation._intent_plan._flow_keywords.includes("finished"));
  assert_semantic_generation_text_omits(trait_generation, ["purchased", "shopping_item"]);
  assert_semantic_prompt_contains(trait_generation, ["reading", "reading_item", "update_reading_status"]);

  let habit = semantic_ready_plan(
    await analyze_prompt("I want to build a private habit tracker with daily check-ins"),
    {
      review_cycle: "daily",
      list_structure: "single",
      list_item_fields: ["recurrence"],
      completed_item_behavior: "retain_completed",
      reminder_behavior: "none",
    },
  );
  trait_generation = semantic_generation_for_test(habit);
  assert.ok(trait_generation._semantic_context._core_objects.some((object: any) => object._id === "habit"));
  assert.ok(trait_generation._semantic_context._core_objects.some((object: any) => object._id === "check_in"));
  assert.ok(trait_generation._entities.some((entity: any) => entity._id === "habit"));
  assert.ok(trait_generation._flows.some((flow: any) => flow._id === "record_check_in"));
  assert.ok(trait_generation._intent_plan._flow_keywords.includes("logged"));
  assert.ok(trait_generation._intent_plan._entity_keywords.includes("check_in"));
  assert_semantic_generation_text_omits(trait_generation, ["shopping_item", "purchased", "sales"]);
  assert_semantic_prompt_contains(trait_generation, ["habit", "check_in", "record_check_in"]);

  let expense = await analyze_prompt("I want to build an expense tracker for receipts and categories");
  if (expense._questions.some((question) => question._id === "primary_user")) {
    expense = apply_answer_direct(expense, "primary_user", "Just me");
  }
  expense = apply_answer_direct(expense, "record_fields", ["amount", "category", "date", "notes"]);
  expense = apply_answer_direct(expense, "record_lifecycle", ["active", "archived"]);
  expense = apply_answer_direct(expense, "first_workflow", "create_record");
  expense = apply_answer_direct(expense, "list_structure", "single");
  expense = apply_answer_direct(expense, "list_item_fields", ["amount", "category", "date", "notes"]);
  expense = apply_answer_direct(expense, "completed_item_behavior", "retain_completed");
  assert.equal(expense._planning_status, "complete");
  assert.equal(expense._status, "ready-for-confirmation");
  trait_generation = semantic_generation_for_test(expense);
  assert.ok(trait_generation._semantic_context._patterns.some((pattern: any) =>
    pattern._value === "crud_or_record_management"
  ));
  assert.ok(trait_generation._entities.some((entity: any) => entity._id === "expense"));
  for (const field of ["amount", "category", "date", "notes"]) {
    assert.ok(field_names_for_semantic_entity(trait_generation, "expense").includes(field), field);
  }
  assert.ok(trait_generation._intent_plan._entity_keywords.includes("expense"));
  assert_semantic_generation_text_omits(trait_generation, ["shopping_item", "task", "purchased"]);
  assert_semantic_prompt_contains(trait_generation, ["expense", "amount", "category"]);

  let bug = semantic_ready_plan(
    await analyze_prompt("I want to build a bug tracker with open, in-progress, and resolved issues for our team"),
    {
      list_structure: "single",
      list_item_fields: ["priority"],
      record_fields: ["status", "owner"],
      record_lifecycle: ["open", "in_progress", "resolved"],
      first_workflow: "update_status",
      assignment_model: "team_queue",
      completed_item_behavior: "retain_completed",
    },
  );
  bug = assert_valid_output({
    ...bug,
    _scope: "team",
    _proposed_entities: [{ _id: "issue", _title: "Issue", _fields: ["title", "status", "owner", "priority"] }],
    _proposed_views: [{ _id: "issue_list", _title: "Issue List" }, { _id: "issue_detail", _title: "Issue Detail" }],
    _proposed_flows: [
      { _id: "create_issue", _title: "Create Issue" },
      { _id: "edit_issue", _title: "Edit Issue" },
      { _id: "update_issue_status", _title: "Update Issue Status" },
    ],
    _milestones: [{ _id: "working_issue_tracker", _title: "Working Issue Tracker", _items: ["Issue model"] }],
  });
  trait_generation = semantic_generation_for_test(bug);
  assert.equal(trait_generation._semantic_context._primary_pattern, "workflow");
  assert.ok(trait_generation._semantic_context._patterns.some((pattern: any) => pattern._value === "workflow"));
  assert.equal(trait_generation._app_plan._app_type, "crud");
  assert.ok(trait_generation._intent_plan._ui_patterns.includes("workflow"));
  assert.ok(trait_generation._intent_plan._flow_keywords.includes("resolved"));
  assert.ok(trait_generation._intent_plan._entity_keywords.includes("issue"));
  assert_semantic_generation_text_omits(trait_generation, ["sales", "reporting", "customer"]);
  assert_semantic_prompt_contains(trait_generation, ["issue", "assignment_model", "update_issue_status"]);

  let appointment = semantic_ready_plan(
    await analyze_prompt("I want to build an appointment scheduler"),
    {
      scheduled_object: "Appointment",
      time_model: "start_end",
      participants: ["owner", "guest"],
      availability_conflicts: "basic_conflicts",
      cancellation_rescheduling: "cancel_and_reschedule",
    },
  );
  appointment = assert_valid_output({
    ...appointment,
    _scope: "personal",
    _proposed_entities: [{ _id: "appointment", _title: "Appointment", _fields: ["title", "start_time", "end_time", "status"] }],
    _proposed_views: [{ _id: "appointment_scheduler", _title: "Appointment Scheduler" }],
    _proposed_flows: [
      { _id: "schedule_appointment", _title: "Schedule Appointment" },
      { _id: "reschedule_appointment", _title: "Reschedule Appointment" },
      { _id: "cancel_appointment", _title: "Cancel Appointment" },
    ],
    _milestones: [{ _id: "working_appointment_scheduler", _title: "Working Appointment Scheduler", _items: ["Appointment model"] }],
  });
  trait_generation = semantic_generation_for_test(appointment);
  assert.equal(trait_generation._semantic_context._primary_pattern, "scheduling");
  assert.ok(trait_generation._entities.some((entity: any) => entity._id === "appointment"));
  assert.ok(trait_generation._flows.some((flow: any) => flow._id === "reschedule_appointment"));
  assert.equal(trait_generation._intent_plan._style._layout, "schedule");
  assert.ok(trait_generation._intent_plan._ui_patterns.includes("schedule_or_calendar_view"));
  assert_semantic_prompt_contains(trait_generation, ["appointment", "time_model", "cancel_appointment"]);

  let recipe = with_confirmed_answers(
    await analyze_prompt("I want to build a recipe catalog to browse, search, and favorite recipes"),
    {
      content_metadata: ["category", "status"],
      browse_detail_behavior: "list_and_detail",
      categorization: ["manual_categories"],
      favorites_or_status: "favorites",
    },
  );
  recipe = assert_valid_output({
    ...recipe,
    _scope: "personal",
    _current_question: null,
    _unanswered_required_question_ids: [],
    _planning_status: "complete",
    _status: "ready-for-confirmation",
    _proposed_entities: [{ _id: "recipe", _title: "Recipe", _fields: ["title", "category", "status"] }],
    _proposed_views: [{ _id: "recipe_catalog", _title: "Recipe Catalog" }, { _id: "recipe_detail", _title: "Recipe Detail" }],
    _proposed_flows: [{ _id: "add_recipe", _title: "Add Recipe" }, { _id: "favorite_recipe", _title: "Favorite Recipe" }],
    _milestones: [{ _id: "working_recipe_catalog", _title: "Working Recipe Catalog", _items: ["Recipe catalog"] }],
  });
  trait_generation = semantic_generation_for_test(recipe);
  assert.equal(trait_generation._semantic_context._primary_pattern, "catalog_or_content");
  assert.ok(trait_generation._semantic_context._user_actions.some((action: any) => action._value === "search"));
  assert.ok(trait_generation._semantic_context._optional_decision_ids.includes("search_filter"));
  assert.ok(trait_generation._entities.some((entity: any) => entity._id === "recipe"));
  assert.ok(trait_generation._views.some((view: any) => view._id === "recipe_detail"));
  assert.equal(trait_generation._intent_plan._style._layout, "catalog");
  assert_semantic_generation_text_omits(trait_generation, ["completed_item", "mark_purchased", "shopping_item"]);
  assert_semantic_prompt_contains(trait_generation, ["recipe", "browse_detail_behavior", "search"]);

  const stale_trait_legacy = {
    ...packing,
    _proposed: {
      _entities: [{ _id: "customer", _title: "Customer", _fields: ["name"] }],
      _views: [{ _id: "sales_dashboard", _title: "Sales Dashboard" }],
      _flows: [{ _id: "create_customer", _title: "Create Customer" }],
    },
  };
  trait_generation = semantic_generation_for_test(stale_trait_legacy);
  assert.equal(trait_generation._app_plan._app_type, "tool");
  assert.ok(trait_generation._entities.some((entity: any) => entity._id === "packing_item"));
  assert.equal(trait_generation._entities.some((entity: any) => entity._id === "customer"), false);
  assert_semantic_generation_text_omits(trait_generation, ["sales_dashboard", "create_customer"]);

  const legacy_without_traits = clone_test_json(single) as Partial<XVibeInitialPlanningOutput>;
  delete legacy_without_traits._semantic_traits;
  generation = normalize_xvibe_confirmed_initial_plan_for_generation(legacy_without_traits);
  assert.equal(generation._ok, true);
  if (!generation._ok) throw new Error(generation._errors.join(","));
  assert.equal(generation._plan._semantic_context, undefined);
  assert.equal(generation._plan._app_plan._app_type, "tool");

  const first_trait_generation = semantic_generation_for_test(recipe);
  const second_trait_generation = semantic_generation_for_test(recipe);
  assert.deepEqual(second_trait_generation, first_trait_generation);
}

type XVibeGeneratedShoppingAcceptance = {
  _result: any;
  _entities: Record<string, any>;
  _views: Record<string, any>;
  _flows: Record<string, any>;
  _entry_view_id?: string;
  _generated_view_operations?: string[];
  _module_specs: Record<string, any>;
  _module_creator_ops: string[];
  _xai_prompts: string[];
  _commands: string[];
};

function semantic_generation_for_test(plan: XVibeInitialPlanningOutput): any {
  const generation = normalize_xvibe_confirmed_initial_plan_for_generation(plan);
  assert.equal(generation._ok, true);
  if (!generation._ok) throw new Error(generation._errors.join(","));
  return generation._plan;
}

function xvibe_acceptance_runtime_skills(): any {
  const xui_objects = [
    "view",
    "style-sheet",
    "label",
    "grid",
    "button",
    "toolbar",
    "field",
    "stack",
    "card",
    "xsection",
    "table",
    "navlist",
    "badge",
  ];
  const object_skills = xui_objects.map((id) => ({
    _id: id,
    _name: id,
    _exports: {
      _xui_objects: [id],
    },
  }));
  const module = (_id: string, ops: string[]) => ({
    _id,
    _name: _id,
    _ops: ops.map((_name) => ({ _name })),
  });

  return {
    _objects: object_skills,
    _skills: object_skills,
    _modules: [
      module("xd", ["get", "set", "patch", "delete", "touch", "has"]),
      module("xem", ["fire", "on", "off"]),
      module("entity-client", ["get", "find", "add", "update", "delete", "sync_entity"]),
      module("server_persistence", ["add_shopping_item", "edit_shopping_item", "delete_shopping_item", "mark_purchased", "create_shopping_list", "rename_shopping_list", "delete_shopping_list", "select_shopping_list", "sync"]),
      module("sync", ["sync", "push", "pull"]),
    ],
  };
}

function xvibe_presentation_runtime_skills(): any {
  const base = xvibe_acceptance_runtime_skills();
  const table = {
    _id: "table",
    _name: "table",
    _title: "Table",
    _xtype: "table",
    _type: "view-skill",
    _category: "collection-presentation",
    _purpose: "Render record collections as rows and columns.",
    _aliases: ["table", "rows", "grid table", "spreadsheet"],
    _bindings: {
      _collection: ["_data_source", "_rows"],
    },
    _fields: {
      _columns: "Visible record fields.",
      _rows: "Static rows or XData key.",
      _data_source: "XData key for entity records.",
      _row_key: "Stable row field.",
      _empty_text: "Text shown when there are no rows.",
    },
    _match: {
      _keywords: ["table", "rows", "spreadsheet", "columns", "records"],
      _priority: 80,
    },
    _exports: {
      _xui_objects: ["table"],
    },
  };
  const xgallery = {
    _id: "xgallery",
    _name: "xgallery",
    _title: "XGallery",
    _xtype: "xgallery",
    _type: "view-skill",
    _category: "collection-presentation",
    _purpose: "Render record collections as cards/gallery.",
    _aliases: ["gallery", "cards", "card-grid", "grid", "tiles"],
    _bindings: {
      _collection: ["_data_source", "_items"],
    },
    _description: "Data-bound card gallery and card grid for record collections. Use for gallery, cards, grid, or tiles presentation.",
    _fields: {
      _data_source: "XData key for entity records.",
      _items: "Local items or XData key.",
      _item: "Maps record fields to card title, subtitle, meta, and actions.",
      _empty_text: "Text shown when there are no records.",
    },
    _match: {
      _keywords: ["gallery", "cards", "card", "grid", "tiles", "collection", "records"],
      _aliases: ["gallery", "cards", "card grid", "tiles"],
      _priority: 88,
    },
    _exports: {
      _xui_objects: ["xgallery"],
    },
    _design: {
      _palette: {
        _title: "Gallery",
        _category: "Data Display",
        _default_object: { _type: "xgallery", _data_source: "records" },
      },
      _inspector: {
        _fields: [
          { _key: "_data_source", _label: "Data Source", _input: "text" },
          { _key: "_items", _label: "Items", _input: "text" },
          { _key: "_item", _label: "Item Mapping", _input: "json" },
          { _key: "_empty_text", _label: "Empty Text", _input: "text" },
        ],
      },
    },
  };
  const xkanban = {
    _id: "xkanban",
    _name: "xkanban",
    _title: "XKanban",
    _xtype: "xkanban",
    _type: "view-skill",
    _category: "collection-presentation",
    _purpose: "Render record collections as kanban lanes grouped by status, workflow stage, or pipeline column.",
    _aliases: ["kanban", "board", "kanban board", "cards by status", "workflow board", "cards"],
    _bindings: {
      _collection: ["_data_source", "_items"],
      _grouping: ["_group_by"],
    },
    _fields: {
      _data_source: "XData key for entity records.",
      _items: "Local items or XData key.",
      _item: "Maps record fields to cards.",
      _group_by: "Record field used to group cards into kanban lanes.",
    },
    _match: {
      _keywords: ["kanban", "board", "workflow", "pipeline", "stages", "grouped by", "cards by status"],
      _priority: 70,
    },
    _exports: {
      _xui_objects: ["xkanban"],
    },
  };
  const xlist = {
    _id: "xlist",
    _name: "xlist",
    _title: "XList",
    _xtype: "xlist",
    _type: "view-skill",
    _category: "collection-presentation",
    _purpose: "Render record collections as a compact list.",
    _aliases: ["list", "compact list", "rows"],
    _bindings: {
      _collection: ["_data_source", "_items"],
    },
    _fields: {
      _data_source: "XData key for entity records.",
      _items: "Local items or XData key.",
      _item: "Maps record fields to list items.",
    },
    _exports: {
      _xui_objects: ["xlist"],
    },
  };
  const xtimeline = {
    _id: "xtimeline",
    _name: "xtimeline",
    _title: "XTimeline",
    _xtype: "xtimeline",
    _type: "view-skill",
    _category: "collection-presentation",
    _purpose: "Render record collections as a chronological timeline or history visualization using a temporal record field.",
    _aliases: ["timeline", "history", "chronology"],
    _bindings: {
      _collection: ["_data_source", "_items"],
      _temporal: ["_date_field"],
    },
    _fields: {
      _data_source: "XData key for entity records.",
      _items: "Local items or XData key.",
      _item: "Maps record fields to timeline item title and subtitle.",
      _date_field: "Record date, time, or timestamp field used to order events.",
      _empty_text: "Text shown when there are no timeline events.",
    },
    _match: {
      _keywords: ["timeline", "history", "chronological", "date", "time"],
      _priority: 86,
    },
    _exports: {
      _xui_objects: ["xtimeline"],
    },
  };
  const xstats = {
    _id: "xstats",
    _name: "xstats",
    _title: "XStats",
    _xtype: "xstats",
    _type: "view-skill",
    _category: "data-summary",
    _purpose: "generic data-bound summary metrics for record collections",
    _aliases: ["stats", "statistics", "metrics", "summary", "kpi", "counters"],
    _capabilities: ["collection-summary", "record-aggregates", "count", "sum", "average"],
    _bindings: {
      _collection: ["_data_source", "_records"],
      _metrics: ["_items"],
      _aggregations: ["_items._aggregate", "_items._field", "_items._filter"],
    },
    _fields: {
      _data_source: "XData key for entity records.",
      _records: "Static records or XData key.",
      _items: "Metric definitions.",
      _min_col_width: "Minimum card width.",
      _gap: "Gap between metrics.",
      _empty_text: "Empty text.",
    },
    _usage: [
      "Use xstats above or beside table, xgallery, xlist, xkanban, xtimeline, or xcalendar; it complements collection presentations and does not replace them.",
    ],
    _match: {
      _keywords: ["stats", "statistics", "metrics", "summary", "kpi", "counter", "count", "totals"],
      _priority: 88,
    },
    _exports: {
      _xui_objects: ["xstats"],
    },
  };
  return {
    ...base,
    _objects: [...base._objects, table, xgallery, xkanban, xlist, xtimeline, xstats],
    _skills: [...base._skills, table, xgallery, xkanban, xlist, xtimeline, xstats],
  };
}

function plan_answer_value(plan: any, question_id: string): any {
  return plan?._answers?.[question_id]?._value;
}

function semantic_plan_has_view(plan: any, view_id: string): boolean {
  return Array.isArray(plan?._views) &&
    plan._views.some((view: any) => view._id === view_id);
}

function semantic_plan_has_module(plan: any, module_id: string): boolean {
  return Array.isArray(plan?._modules) &&
    plan._modules.some((module: any) => module._id === module_id);
}

function field_names_for_semantic_entity(plan: any, entity_id: string): string[] {
  const entity = Array.isArray(plan?._entities)
    ? plan._entities.find((item: any) => item._id === entity_id)
    : undefined;
  return Array.isArray(entity?._fields) ? entity._fields : [];
}

function entity_artifact_for_semantic_target(plan: any, target_id: string): any {
  const fields = field_names_for_semantic_entity(plan, target_id);
  if (target_id === "shopping_list") {
    return {
      _artifact_type: "entity",
      _contract_version: 1,
      _entity: {
        _id: "shopping_list",
        _schema: {
          name: { _type: "string" },
          created_at: { _type: "string" },
          selected: { _type: "boolean" },
        },
      },
    };
  }

  const schema: Record<string, any> = {
    name: { _type: "string" },
    purchased: { _type: "boolean" },
  };
  for (const field of fields) {
    schema[field] = {
      _type: field === "purchased" ? "boolean" : "string",
    };
  }
  return {
    _artifact_type: "entity",
    _contract_version: 1,
    _entity: {
      _id: target_id || "shopping_item",
      _schema: schema,
    },
  };
}

function flow_step(
  _id: string,
  _module: string,
  _op: string,
  _params: Record<string, any>,
): any {
  return {
    _id,
    _module,
    _op,
    _params,
  };
}

function flow_artifact_for_semantic_target(target_id: string): any {
  const entity_step = (
    op: string,
    params: Record<string, any>,
  ) => flow_step(`${target_id}-${op}`, "entity-client", op, params);

  const flow_steps: Record<string, any[]> = {
    add_shopping_item: [
      entity_step("add", { _entity: "shopping_item", _data: "$input.item" }),
    ],
    edit_shopping_item: [
      entity_step("update", { _entity: "shopping_item", _id: "$input.item_id", _patch: "$input.patch" }),
    ],
    delete_shopping_item: [
      entity_step("delete", { _entity: "shopping_item", _id: "$input.item_id" }),
    ],
    mark_purchased: [
      entity_step("update", { _entity: "shopping_item", _id: "$input.item_id", _patch: { purchased: true } }),
    ],
    show_completed_items: [
      entity_step("find", { _entity: "shopping_item", _where: { purchased: true } }),
    ],
    hide_completed_items: [
      entity_step("find", { _entity: "shopping_item", _where: { purchased: false } }),
    ],
    archive_completed_item: [
      entity_step("update", { _entity: "shopping_item", _id: "$input.item_id", _patch: { purchased: true, archived: true } }),
    ],
    create_shopping_list: [
      flow_step("create-list", "entity-client", "add", { _entity: "shopping_list", _data: "$input.list" }),
    ],
    rename_shopping_list: [
      flow_step("rename-list", "entity-client", "update", { _entity: "shopping_list", _id: "$input.list_id", _patch: { name: "$input.name" } }),
    ],
    delete_shopping_list: [
      flow_step("delete-list", "entity-client", "delete", { _entity: "shopping_list", _id: "$input.list_id" }),
    ],
    select_shopping_list: [
      flow_step("select-list", "xd", "set", { "key": "shopping:selected_list_id", "value": "$input.list_id", "source": "select_shopping_list" }),
      flow_step("load-selected-list-items", "entity-client", "find", { _entity: "shopping_item", _where: { shopping_list_id: "$input.list_id" } }),
    ],
  };

  return {
    _artifact_type: "flow",
    _contract_version: 1,
    _flow: {
      _id: target_id,
      _steps: flow_steps[target_id] ?? [
        flow_step(`${target_id}-run`, "xd", "touch", { "key": `flow:${target_id}`, "source": target_id }),
      ],
    },
  };
}

function view_artifact_for_semantic_target(plan: any, target_id: string): any {
  const multiple = semantic_plan_has_view(plan, "list_overview");
  const separate_completed =
    semantic_plan_has_view(plan, "completed_items_history") ||
    semantic_plan_has_view(plan, "completed_items");
  const fields = field_names_for_semantic_entity(plan, "shopping_item");
  const item_columns = [
    { _id: "name", _label: "Item" },
    ...fields.filter((field) => field !== "name" && field !== "purchased")
      .map((field) => ({ _id: field, _label: field.replace(/_/gu, " ") })),
    { _id: "purchased", _label: "Purchased" },
  ];
  const title =
    target_id === "list_overview"
      ? "Shopping Lists"
      : target_id === "completed_items_history"
        ? "Completed Shopping Items"
        : multiple
          ? "Shopping List Detail"
          : "Shopping List";
  const children: any[] = [
    { _type: "style-sheet", _id: `${target_id}-style` },
    {
      _type: "toolbar",
      _id: `${target_id}-toolbar`,
      _children: [
        { _type: "label", _id: `${target_id}-title`, _text: title },
        { _type: "button", _id: `${target_id}-add`, _text: target_id === "list_overview" ? "Create list" : "Add item" },
      ],
    },
  ];

  if (target_id === "list_overview") {
    children.push({
      _type: "table",
      _id: "shopping-lists-table",
      _columns: [
        { _id: "name", _label: "List" },
        { _id: "selected", _label: "Selected" },
      ],
      _data_source: "shopping_list:records",
    });
  } else if (target_id === "completed_items_history") {
    children.push({
      _type: "table",
      _id: "completed-items-table",
      _title: "Completed items",
      _columns: item_columns,
      _data_source: "shopping_item:completed",
    });
  } else {
    children.push({
      _type: "field",
      _id: "item-name-field",
      _label: "Item",
      _control: { _type: "text", "_name": "name" },
    });
    children.push({
      _type: "table",
      _id: "shopping-items-table",
      _title: separate_completed ? "Active items" : "All items including completed",
      _columns: item_columns,
      _data_source: multiple ? "shopping_item:selected-list-records" : "shopping_item:records",
    });
    children.push({
      _type: "xsection",
      _id: "completed-items-section",
      _title: separate_completed ? "Completed items section" : "Completed state stays visible",
      _children: [
        { _type: "label", _id: "completed-items-behavior", _text: separate_completed ? "Completed items are shown separately." : "Completed items remain visible in the main list." },
      ],
    });
  }

  return {
    _artifact_type: "view",
    _contract_version: 1,
    _view: {
      _id: target_id || "shopping_list",
      _type: "view",
      _children: children,
    },
  };
}

function module_implementation_response(): any {
  return {
    _method_sources: {
      _sync: "async _sync(xcmd) { return { _ok: true, _result: { _synced: true } }; }",
    },
  };
}

function read_target_semantic_artifact_id(prompt: string): string {
  const json_match = prompt.match(/"_target_semantic_artifact_id"\s*:\s*"([^"]+)"/u);
  if (json_match?.[1]) return json_match[1];
  const line_match = prompt.match(/Target Semantic Artifact ID:\s*\n([a-z0-9_-]+)/u);
  return line_match?.[1] ?? "";
}

function xai_acceptance_response(prompt: string, semantic_plan: any): any {
  let payload: any;
  if (prompt.includes("Xpell runtime intent planner")) {
    payload = {};
  } else if (prompt.includes("method implementations")) {
    payload = module_implementation_response();
  } else {
    const target_id = read_target_semantic_artifact_id(prompt);
    if (prompt.includes("Artifact Type: entity")) {
      payload = entity_artifact_for_semantic_target(semantic_plan, target_id);
    } else if (prompt.includes("Artifact Type: flow")) {
      payload = flow_artifact_for_semantic_target(target_id);
    } else if (prompt.includes("Artifact Type: view")) {
      payload = view_artifact_for_semantic_target(semantic_plan, target_id);
    } else {
      payload = { _artifact_type: "command", _contract_version: 1, _command: { _module: "xd", _op: "touch", _params: { "key": "xvibe:acceptance", "source": "acceptance" } } };
    }
  }

  return {
    _ok: true,
    _result: {
      _text: JSON.stringify(payload),
    },
  };
}

async function generate_app_from_confirmed_shopping_plan(input: {
  _plan: XVibeInitialPlanningOutput;
  _app_id: string;
  _stale_legacy_proposed?: any;
}): Promise<XVibeGeneratedShoppingAcceptance> {
  const module = new XVibeModule();
  const semantic_plan = semantic_generation_for_test(input._plan);
  const memory = {
    _version: 1,
    _stage: "building",
    _vision: input._plan._initial_vision,
    _goal: input._plan._goal,
    _summary: input._plan._summary,
    _confirmed_initial_plan: {
      ...input._plan,
      ...(input._stale_legacy_proposed
        ? { _proposed: input._stale_legacy_proposed }
        : {}),
    },
    _semantic_generation_plan: semantic_plan,
    ...(input._stale_legacy_proposed
      ? { _proposed: input._stale_legacy_proposed }
      : {}),
    _current_focus: "Generate shopping app",
    _completed: [],
    _achievements: [],
    _milestones: input._plan._milestones,
    _parking_lot: [],
    _decisions: [],
    _notes: [],
    _updated_at: new Date(0).toISOString(),
  };
  const runtime_skills = xvibe_acceptance_runtime_skills();
  const entities: Record<string, any> = {};
  const views: Record<string, any> = {};
  const flows: Record<string, any> = {};
  const module_specs: Record<string, any> = {};
  const module_creator_ops: string[] = [];
  const xai_prompts: string[] = [];
  const commands: string[] = [];
  const original_execute = (_x as any).execute;
  const original_get_module = (_x as any).getModule;
  const original_get_skills = (_x as any).getSkills;

  const server_xvm_module = {
    _work_folder: "/tmp/xvibe-acceptance",
    _set_flow: async () => undefined,
    _set_entity: async () => undefined,
    _get_flow: async () => undefined,
  };
  const loaded_modules: Record<string, any> = {
    "server-xvm": server_xvm_module,
    "xd": {},
    "xem": {},
    "entity-client": {},
    "module-creator": {},
    "server_persistence": {},
    "sync": {},
  };

  try {
    (_x as any).getModule = (name: string) => loaded_modules[name];
    (_x as any).getSkills = () => runtime_skills;
    (_x as any).execute = async (cmd: any) => {
      commands.push(`${cmd._module}.${cmd._op}`);
      if (cmd._module === "server-xvm") {
        if (cmd._op === "get-project-memory") {
          return { _ok: true, _result: { _memory: memory } };
        }
        if (cmd._op === "get_app") {
          return {
            _ok: true,
            _result: {
              _view_ids: Object.keys(views),
              _flow_ids: Object.keys(flows),
              _entity_ids: Object.keys(entities),
            },
          };
        }
        if (cmd._op === "create_app" || cmd._op === "set_active_app") {
          return { _ok: true, _result: { _created: true } };
        }
        if (cmd._op === "push_update") {
          const view = cmd._params?._view;
          if (view?._id) views[view._id] = view;
          return { _ok: true, _result: { _version: 1 } };
        }
        if (cmd._op === "set_flow") {
          const flow = cmd._params?._flow;
          if (flow?._id) flows[flow._id] = flow;
          return { _ok: true, _result: { _version: 1 } };
        }
        if (cmd._op === "set_entity") {
          const entity = cmd._params?._entity;
          if (entity?._id) entities[entity._id] = entity;
          return { _ok: true, _result: { _version: 1 } };
        }
      }

      if (cmd._module === "xai" && cmd._op === "generate") {
        const xai_prompt = String(cmd._params?._prompt ?? "");
        xai_prompts.push(xai_prompt);
        return xai_acceptance_response(xai_prompt, semantic_plan);
      }

      if (cmd._module === "module-creator") {
        module_creator_ops.push(cmd._op);
        if (cmd._op === "create-module-spec") {
          return { _ok: true, _result: { _ok: true, _saved: true } };
        }
        if (cmd._op === "implement-generated-module") {
          return { _ok: true, _result: { _ok: true, _implemented: true } };
        }
        if (cmd._op === "load-generated-module") {
          return { _ok: true, _result: { _ok: true, _loaded: true } };
        }
      }

      throw new Error(`Unexpected command ${cmd._module}.${cmd._op}`);
    };

    await (module as any)._sync_skills({
      _params: {
        _app_id: input._app_id,
        _env: "default",
        _mode: "runtime",
        _skills: runtime_skills,
      },
    });

    const result = await (module as any)._generate_app({
      _params: {
        _app_id: input._app_id,
        _env: "default",
        _prompt: input._plan._initial_vision,
        _generation_id: `${input._app_id}-generation`,
      },
    });
    assert.equal(result._ok, true, JSON.stringify(result));
    for (const module_id of semantic_plan._app_plan._module_ids ?? []) {
      module_specs[module_id] = {
        _id: module_id,
      };
    }

    return {
      _result: result,
      _entities: entities,
      _views: views,
      _flows: flows,
      _module_specs: module_specs,
      _module_creator_ops: module_creator_ops,
      _xai_prompts: xai_prompts,
      _commands: commands,
    };
  } finally {
    (_x as any).execute = original_execute;
    (_x as any).getModule = original_get_module;
    (_x as any).getSkills = original_get_skills;
  }
}

function stringify_artifacts(value: unknown): string {
  return JSON.stringify(value).toLowerCase();
}

function assert_field_exists(entity: any, field_name: string): void {
  assert.ok(entity?._schema?.[field_name], `field missing: ${field_name}`);
  assert.equal(typeof entity._schema[field_name]._type, "string");
}

function assert_no_business_defaults(generated: XVibeGeneratedShoppingAcceptance): void {
  const text = stringify_artifacts({
    _entities: generated._entities,
    _views: generated._views,
    _flows: generated._flows,
  });
  for (const forbidden of ["sales", "managers", "support", "customers", "dashboard", "authentication"]) {
    assert.equal(text.includes(forbidden), false, `unexpected business artifact text: ${forbidden}`);
  }
}

function resolve_runtime_value(value: any, input: Record<string, any>): any {
  if (typeof value === "string" && value.startsWith("$input.")) {
    return input[value.slice("$input.".length)];
  }
  if (Array.isArray(value)) return value.map((item) => resolve_runtime_value(item, input));
  if (value && typeof value === "object") {
    const out: Record<string, any> = {};
    for (const [key, child] of Object.entries(value)) {
      out[key] = resolve_runtime_value(child, input);
    }
    return out;
  }
  return value;
}

async function run_generated_flow_steps(input: {
  _flow: any;
  _runtime: {
    _xdata: Record<string, any>;
    _records: Record<string, any[]>;
    _next_id: number;
  };
  _input: Record<string, any>;
}): Promise<any> {
  let last_result: any;
  for (const step of input._flow._steps) {
    const params = resolve_runtime_value(step._params ?? {}, input._input);
    if (step._module === "xd") {
      if (step._op === "set") {
        input._runtime._xdata[params.key] = params.value;
        last_result = { _ok: true, _result: params.value };
      } else if (step._op === "touch") {
        input._runtime._xdata[params.key] = true;
        last_result = { _ok: true, _result: true };
      } else {
        throw new Error(`Unsupported xd op ${step._op}`);
      }
      continue;
    }

    if (step._module !== "entity-client") {
      throw new Error(`Unsupported module ${step._module}`);
    }
    const entity = params._entity;
    input._runtime._records[entity] = input._runtime._records[entity] ?? [];
    if (step._op === "add") {
      const record = {
        _id: `${entity}-${input._runtime._next_id++}`,
        ...(params._data ?? {}),
      };
      input._runtime._records[entity].push(record);
      last_result = { _ok: true, _result: record };
      continue;
    }
    if (step._op === "update") {
      const record = input._runtime._records[entity].find((item) => item._id === params._id);
      assert.ok(record, `record missing for update: ${params._id}`);
      Object.assign(record, params._patch ?? {});
      last_result = { _ok: true, _result: record };
      continue;
    }
    if (step._op === "delete") {
      input._runtime._records[entity] =
        input._runtime._records[entity].filter((item) => item._id !== params._id);
      last_result = { _ok: true, _result: true };
      continue;
    }
    if (step._op === "find") {
      const where = params._where ?? {};
      const records = input._runtime._records[entity].filter((record) =>
        Object.entries(where).every(([key, expected]) => record[key] === expected)
      );
      last_result = { _ok: true, _result: records };
      continue;
    }
    throw new Error(`Unsupported entity-client op ${step._op}`);
  }
  return last_result;
}

async function assert_generated_shopping_runtime_behaviors(
  generated: XVibeGeneratedShoppingAcceptance,
  multiple: boolean,
): Promise<void> {
  const runtime = {
    _xdata: {} as Record<string, any>,
    _records: {} as Record<string, any[]>,
    _next_id: 1,
  };
  let selected_list_id: string | undefined;
  if (multiple) {
    const created_list = await run_generated_flow_steps({
      _flow: generated._flows.create_shopping_list,
      _runtime: runtime,
      _input: { list: { name: "Weekly groceries" } },
    });
    selected_list_id = created_list._result._id;
    await run_generated_flow_steps({
      _flow: generated._flows.select_shopping_list,
      _runtime: runtime,
      _input: { list_id: selected_list_id },
    });
    assert.equal(runtime._xdata["shopping:selected_list_id"], selected_list_id);
  }

  const item_payload = {
    name: "Milk",
    quantity: "2",
    category: "Dairy",
    ...(multiple
      ? {
        notes: "Organic",
        shopping_list_id: selected_list_id,
      }
      : {}),
    purchased: false,
  };
  const created_item = await run_generated_flow_steps({
    _flow: generated._flows.add_shopping_item,
    _runtime: runtime,
    _input: { item: item_payload },
  });
  const item_id = created_item._result._id;
  await run_generated_flow_steps({
    _flow: generated._flows.edit_shopping_item,
    _runtime: runtime,
    _input: { item_id, patch: { quantity: "3" } },
  });
  await run_generated_flow_steps({
    _flow: generated._flows.mark_purchased,
    _runtime: runtime,
    _input: { item_id },
  });
  let item = runtime._records.shopping_item.find((record) => record._id === item_id);
  assert.equal(item?.quantity, "3");
  assert.equal(item?.purchased, true);
  if (multiple) {
    assert.equal(item?.shopping_list_id, selected_list_id);
  }
  await run_generated_flow_steps({
    _flow: generated._flows.delete_shopping_item,
    _runtime: runtime,
    _input: { item_id },
  });
  item = runtime._records.shopping_item.find((record) => record._id === item_id);
  assert.equal(item, undefined);
}

async function assert_generated_shopping_app_acceptance(): Promise<void> {
  let single = await analyze_prompt("I want to build shopping list for myself");
  const single_list_structure_question = find_question(single, "list_structure");
  single = apply_answer_with_question(single, single_list_structure_question, "One list");
  single = apply_answer_direct(single, "list_item_fields", ["Quantity", "Category"]);
  single = apply_answer_direct(single, "completed_item_behavior", "Keep them visible");
  single = apply_answer_direct(single, "sync_behavior", "Local only");
  const stale_business_proposed = {
    _entities: [
      { _id: "customer", _title: "Customer", _fields: ["name"] },
      { _id: "shopping_list", _title: "Shopping List", _fields: ["name"] },
    ],
    _views: [
      { _id: "sales_dashboard", _title: "Sales Dashboard" },
    ],
    _flows: [
      { _id: "create_customer", _title: "Create Customer" },
    ],
    _server_modules: [
      { _id: "authentication", _title: "Authentication", _required: true },
    ],
  };
  const single_generated = await generate_app_from_confirmed_shopping_plan({
    _plan: single,
    _app_id: "shopping-single-acceptance",
    _stale_legacy_proposed: stale_business_proposed,
  });
  assert.ok(
    single_generated._entities.shopping_item,
    JSON.stringify({
      _entity_ids: Object.keys(single_generated._entities),
      _plan: single_generated._result?._result?._plan,
      _generated_artifacts: single_generated._result?._result?._generated_artifacts,
      _commands: single_generated._commands,
      _artifact_prompts: single_generated._xai_prompts.map((prompt) => ({
        _artifact_type: prompt.match(/Artifact Type: ([a-z-]+)/u)?.[1],
        _target: prompt.match(/"_target_semantic_artifact_id"\s*:\s*"([^"]+)"/u)?.[1],
      })),
    }),
  );
  assert.equal(single_generated._entities.shopping_list, undefined);
  assert_field_exists(single_generated._entities.shopping_item, "quantity");
  assert_field_exists(single_generated._entities.shopping_item, "category");
  assert.equal(single_generated._entities.shopping_item._schema.shopping_list_id, undefined);
  assert.deepEqual(Object.keys(single_generated._views).sort(), ["shopping_list"]);
  assert.ok(single_generated._flows.add_shopping_item);
  assert.ok(single_generated._flows.edit_shopping_item);
  assert.ok(single_generated._flows.delete_shopping_item);
  assert.ok(single_generated._flows.mark_purchased);
  assert.equal(single_generated._flows.create_shopping_list, undefined);
  assert.equal(single_generated._module_creator_ops.length, 0);
  assert_no_business_defaults(single_generated);
  assert.ok(stringify_artifacts(single_generated._views.shopping_list).includes("completed items remain visible"));
  await assert_generated_shopping_runtime_behaviors(single_generated, false);

  let multiple = await analyze_prompt("I want to build shopping list for myself");
  const multiple_list_structure_question = find_question(multiple, "list_structure");
  multiple = apply_answer_with_question(multiple, multiple_list_structure_question, "Multiple named lists");
  multiple = apply_answer_direct(multiple, "list_item_fields", ["Quantity", "Category", "Notes"]);
  multiple = apply_answer_direct(multiple, "completed_item_behavior", "Move them to a separate history view");
  multiple = apply_answer_direct(multiple, "sync_behavior", "Sync across my devices");
  const multiple_generated = await generate_app_from_confirmed_shopping_plan({
    _plan: multiple,
    _app_id: "shopping-multiple-acceptance",
  });
  assert.ok(multiple_generated._entities.shopping_list);
  assert.ok(multiple_generated._entities.shopping_item);
  assert_field_exists(multiple_generated._entities.shopping_item, "shopping_list_id");
  assert_field_exists(multiple_generated._entities.shopping_item, "quantity");
  assert_field_exists(multiple_generated._entities.shopping_item, "category");
  assert_field_exists(multiple_generated._entities.shopping_item, "notes");
  assert.ok(multiple_generated._views.list_overview);
  assert.ok(multiple_generated._views.shopping_list);
  assert.ok(
    multiple_generated._views.completed_items_history ||
    stringify_artifacts(multiple_generated._views.shopping_list).includes("completed items section"),
  );
  for (const flow_id of [
    "create_shopping_list",
    "rename_shopping_list",
    "delete_shopping_list",
    "select_shopping_list",
    "add_shopping_item",
    "edit_shopping_item",
    "delete_shopping_item",
    "mark_purchased",
  ]) {
    assert.ok(multiple_generated._flows[flow_id], `flow missing: ${flow_id}`);
  }
  assert.ok(multiple_generated._module_creator_ops.includes("create-module-spec"));
  assert.ok(multiple_generated._module_creator_ops.includes("implement-generated-module"));
  assert.ok(multiple_generated._module_creator_ops.includes("load-generated-module"));
  assert.ok(multiple_generated._module_specs.server_persistence);
  assert_no_business_defaults(multiple_generated);
  await assert_generated_shopping_runtime_behaviors(multiple_generated, true);
}

async function assert_confirm_project_plan_persistence_gating(): Promise<void> {
  const module = new XVibeModule();
  const original_execute = (_x as any).execute;
  const patch_calls: any[] = [];

  try {
    (_x as any).execute = async (cmd: any) => {
      if (cmd._module === "server-xvm" && cmd._op === "patch-project-memory") {
        patch_calls.push(cmd);
        return {
          _ok: true,
          _result: {
            _memory: {
              _stage: "building",
              _project: {
                _stage: "planning-complete",
              },
            },
          },
        };
      }
      throw new Error(`Unexpected command ${cmd._module}.${cmd._op}`);
    };

    const incomplete = await analyze_prompt("I want to build shopping list for myself");
    const blocked = await (module as any)._confirm_project_plan({
      _params: {
        _app_id: "shopping-confirm-test",
        _env: "default",
        _conversation_id: "planning-chat",
        _project_plan: incomplete,
      },
    });
    assert.equal(blocked._ok, false);
    const blocked_error = blocked._result ?? blocked._error;
    const blocked_details = blocked_error?._meta ?? blocked_error?._details ?? {};
    assert.equal(blocked_error?._code, "E_PLANNING_INCOMPLETE");
    assert.equal(patch_calls.length, 0);
    assert.ok(blocked_details._blockers.length > 0);

    const ready = await ready_personal_shopping_list_plan();
    const confirmed = await (module as any)._confirm_project_plan({
      _params: {
        _app_id: "shopping-confirm-test",
        _env: "default",
        _conversation_id: "planning-chat",
        _project_plan: ready,
      },
    });
    assert.equal(confirmed._ok, true);
    assert.equal(confirmed._result._confirmed, true);
    assert.equal(patch_calls.length, 1);
    assert.equal(patch_calls[0]._params._app_id, "shopping-confirm-test");
    assert.equal(patch_calls[0]._params._patch._goal, ready._goal);
    assert.equal(
      patch_calls[0]._params._patch._confirmed_initial_plan._selected_app_type,
      "custom",
    );
    assert.equal(
      patch_calls[0]._params._patch._semantic_generation_plan._type,
      "xvibe-semantic-generation-plan",
    );
    assert.equal(
      patch_calls[0]._params._patch._semantic_generation_plan._inferred_archetype,
      "personal_list",
    );
    assert.ok(patch_calls[0]._params._patch._proposed._entities.some((entity: any) =>
      entity._id === "shopping_item"
    ));

    const blocked_task = await analyze_prompt("I want to build to do list");
    const blocked_task_confirm = await (module as any)._confirm_project_plan({
      _params: {
        _app_id: "task-confirm-test",
        _env: "default",
        _conversation_id: "planning-chat",
        _project_plan: blocked_task,
      },
    });
    assert.equal(blocked_task_confirm._ok, false);
    const blocked_task_error = blocked_task_confirm._result ?? blocked_task_confirm._error;
    const blocked_task_details = blocked_task_error?._meta ?? blocked_task_error?._details ?? {};
    assert.equal(blocked_task_error?._code, "E_PLANNING_INCOMPLETE");
    assert.equal(patch_calls.length, 1);
    assert.ok(blocked_task_details._blockers.length > 0);

    const ready_task = await ready_task_list_plan();
    const confirmed_task = await (module as any)._confirm_project_plan({
      _params: {
        _app_id: "task-confirm-test",
        _env: "default",
        _conversation_id: "planning-chat",
        _project_plan: ready_task,
      },
    });
    assert.equal(confirmed_task._ok, true);
    assert.equal(confirmed_task._result._confirmed, true);
    assert.equal(patch_calls.length, 2);
    assert.equal(patch_calls[1]._params._patch._semantic_generation_plan._inferred_archetype, "personal_list");
    assert.ok(patch_calls[1]._params._patch._proposed._entities.some((entity: any) =>
      entity._id === "task"
    ));

    const ready_calorie_tracker = await ready_calorie_tracker_plan();
    const confirmed_calorie_tracker = await (module as any)._confirm_project_plan({
      _params: {
        _app_id: "calorie-confirm-test",
        _env: "default",
        _conversation_id: "planning-chat",
        _project_plan: ready_calorie_tracker,
      },
    });
    assert.equal(confirmed_calorie_tracker._ok, true);
    assert.equal(confirmed_calorie_tracker._result._confirmed, true);
    assert.equal(patch_calls.length, 3);
    assert.equal(patch_calls[2]._params._patch._goal, "Build a calorie tracker");
    assert.ok(patch_calls[2]._params._patch._proposed._entities.some((entity: any) =>
      entity._id === "calorie_entry"
    ));
  } finally {
    (_x as any).execute = original_execute;
  }
}

async function assert_project_plan_confirmation_artifact_and_guide_resolution(): Promise<void> {
  const module = new XVibeModule();
  const original_execute = (_x as any).execute;
  const original_get_module = (_x as any).getModule;
  const work_folder = await mkdtemp(path.join(tmpdir(), "xvibe-plan-confirm-artifact-"));
  const app_id = "shopping-confirm-artifact-test";
  const env = "default";
  const conversation_id = "planning-chat";
  const message_id = "plan-message";
  let memory: any = {};
  const ready_plan = await ready_personal_shopping_list_plan();

  try {
    (_x as any).getModule = (name: string) => {
      if (name === "server-xvm") return { _work_folder: work_folder };
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };
    (_x as any).execute = async (cmd: any) => {
      if (cmd._module === "server-xvm" && cmd._op === "patch-project-memory") {
        memory = {
          ...memory,
          ...cmd._params._patch,
          _version: 1,
          _updated_at: "2026-07-30T00:00:00.000Z",
          _runtime_context: new Map([["unsafe", true]]),
          _confirmed_initial_plan: new Map([["unsafe", true]]),
        };
        return {
          _ok: true,
          _result: {
            _memory: memory,
          },
        };
      }
      if (cmd._module === "server-xvm" && cmd._op === "get-project-memory") {
        return {
          _ok: true,
          _result: {
            _memory: memory,
          },
        };
      }
      if (cmd._module === "server-xvm" && cmd._op === "list_entities") {
        return { _ok: true, _result: { _entities: [] } };
      }
      if (cmd._module === "server-xvm" && cmd._op === "list_views") {
        return { _ok: true, _result: { _views: [] } };
      }
      if (cmd._module === "server-xvm" && cmd._op === "list_flows") {
        return { _ok: true, _result: { _flows: [] } };
      }
      throw new Error(`Unexpected command ${cmd._module}.${cmd._op}`);
    };

    const conversation = await (module as any)._create_conversation({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
      },
    });
    assert.equal(conversation._ok, true);

    const append_plan_message = await (module as any)._append_message({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
        _message: {
          _id: message_id,
          _role: "assistant",
          _text: "Project plan ready to confirm.",
          _intent: {
            _artifact_type: "project-plan",
            _artifact_request: ready_plan,
            _artifact_status: "suggested",
          },
        },
      },
    });
    assert.equal(append_plan_message._ok, true);

    const confirmed = await (module as any)._confirm_project_plan({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
        _message_id: message_id,
        _project_plan: ready_plan,
        _artifact_request: ready_plan,
      },
    });
    assert.equal(confirmed._ok, true);
    assert.equal(confirmed._result._artifact_result._type, "project-plan-confirmation");
    assert.equal(confirmed._result._artifact_result._confirmed, true);
    assert.equal(confirmed._result._memory._stage, "building");
    assert.equal(confirmed._result._memory._confirmed_initial_plan._type, "project-plan");
    assert.equal(confirmed._result._memory._runtime_context, undefined);

    const legacy_ui_persist = await (module as any)._update_conversation_artifact({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
        _message_id: message_id,
        _artifact_type: "project-plan",
        _artifact_request: ready_plan,
        _artifact_status: "done",
        _artifact_result: "Plan confirmed.",
      },
    });
    assert.equal(legacy_ui_persist._ok, true);

    const stored_conversation = await (module as any)._get_conversation({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
      },
    });
    const stored_message = stored_conversation._result._messages.find(
      (message: any) => message._id === message_id,
    );
    assert.equal(stored_message._intent._artifact_status, "done");
    assert.equal(
      stored_message._intent._artifact_result._type,
      "project-plan-confirmation",
    );
    assert.equal(
      stored_message._intent._artifact_result._operation,
      "confirm-project-plan",
    );
    assert.equal(
      stored_message._intent._artifact_result._confirmed_initial_plan._type,
      "project-plan",
    );
    assert.equal(
      stored_message._intent._artifact_result._semantic_generation_plan._type,
      "xvibe-semantic-generation-plan",
    );

    const invalid_artifact_result = await (module as any)._update_conversation_artifact({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
        _message_id: message_id,
        _artifact_type: "project-plan",
        _artifact_request: ready_plan,
        _artifact_status: "done",
        _artifact_result: {
          _bad: new Map([["unsafe", true]]),
        },
      },
    });
    assert.equal(invalid_artifact_result._ok, false);
    assert.equal(
      invalid_artifact_result._error._code,
      "E_XVIBE_INVALID_CONVERSATION_MESSAGE",
    );
    assert.equal(
      invalid_artifact_result._error._details._invalid_value._path,
      "_artifact_result._bad",
    );
    assert.equal(
      invalid_artifact_result._error._details._invalid_value._runtime_type,
      "Map",
    );

    memory._confirmed_initial_plan = confirmed._result._memory._confirmed_initial_plan;
    const recommendation_result = await (module as any)._get_guide_recommendation({
      _params: {
        _app_id: app_id,
        _env: env,
      },
    });
    assert.equal(recommendation_result._ok, true);
    assert.equal(recommendation_result._guide_state._available, true);
    const recommendation = recommendation_result._recommendation;
    assert.equal(recommendation?._type, "crud");
    assert.equal(recommendation?._title, "Set up shopping item management");
    assert.match(recommendation?._action._prompt ?? "", /^Create Shopping Item CRUD with fields:/u);
    assert.equal((recommendation?._reason ?? "").includes("CRUD"), false);
    assert.notEqual(
      recommendation?._action._prompt,
      "Create flow shopping-item-model.",
    );
    assert.equal(recommendation?._action._resolution._supported, true);
  } finally {
    (_x as any).execute = original_execute;
    (_x as any).getModule = original_get_module;
    await rm(work_folder, { recursive: true, force: true });
  }
}

function mutation_plan_fallback_intent(plan: any): any {
  return {
    _message_type: "artifact_request",
    _execution_level: "confirm",
    _should_mutate: false,
    _confidence: 0.9,
    _actions: [],
    _artifact_type: "mutation-plan",
    _artifact_request: plan,
  };
}

function mutation_plan_fallback_plan(step: any): any {
  return mutation_plan_fallback_steps_plan([step]);
}

function mutation_plan_fallback_steps_plan(steps: any[]): any {
  const executable_steps =
    steps.filter((step) => step._primitive).length;
  const unsupported_steps =
    steps.filter((step) => step._status === "unsupported").length;
  return {
    _type: "mutation-plan",
    _title: "Change Plan",
    _goal: "Replace the starter experience.",
    _summary: "This change requires deterministic mutations and generated residuals.",
    _steps: steps,
    _estimated_mutations: steps.length,
    _executable_steps: executable_steps,
    _unsupported_steps: unsupported_steps,
    _can_apply: steps.length > 0 && executable_steps === steps.length && unsupported_steps === 0,
    _status: "planned",
    _buttons: [],
  };
}

function mutation_plan_fallback_view(text = "Project Tracker"): any {
  return {
    _artifact_type: "view",
    _contract_version: 1,
    _view: {
      _id: "main",
      _type: "view",
      _children: [
        {
          _id: "title",
          _type: "label",
          _text: text,
        },
        {
          _id: "items",
          _type: "grid",
          _children: [
            {
              _id: "item-card",
              _type: "card",
              _children: [
                {
                  _id: "item-label",
                  _type: "label",
                  _text: "Track the current work.",
                },
              ],
            },
          ],
        },
      ],
    },
  };
}

function mutation_plan_fallback_view_for_id(view_id: string, text: string): any {
  const artifact =
    mutation_plan_fallback_view(text);
  artifact._view._id = view_id;
  return artifact;
}

function mutation_plan_generation_required_step(
  id: string,
  title: string,
  view_id = "main",
): any {
  return {
    _id: id,
    _title: title,
    _status: "unsupported",
    _resolution_state: "generation-required",
    _reason: "no_supported_primitive_mapping",
    _generation_request: {
      _artifact_type: "view",
      _operation: "replace",
      _view_id: view_id,
    },
  };
}

async function assert_intent_json_compatibility_normalization(): Promise<void> {
  const with_undefined = {
    _artifact_request: {
      _steps: [
        {
          _validation_error: {
            _reason: "generated_view_validation_failed",
            _code: "E_TEST",
            _message: "Generated operation did not pass validation.",
            _invalid_property: undefined,
            _invalid_type: undefined,
            _invalid_reference: undefined,
            _details: {
              _repair_summary: undefined,
              _kept: "kept",
              _nested: {
                _path: undefined,
                _validator_code: "generated_view_validation_failed",
              },
            },
            _diagnostics: [
              undefined,
              {
                _path: "_view._children[0]",
                _validator_code: "generated_view_validation_failed",
              },
              undefined,
            ],
          },
        },
      ],
    },
  };
  const normalized =
    normalize_json_compatible_intent_value(with_undefined);
  assert.equal(normalized._ok, true);
  if (!normalized._ok) throw new Error("normalization unexpectedly failed");
  const validation_error =
    (normalized._value as any)._artifact_request._steps[0]._validation_error;
  assert.equal(Object.prototype.hasOwnProperty.call(validation_error, "_invalid_property"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(validation_error, "_invalid_type"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(validation_error, "_invalid_reference"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(validation_error._details, "_repair_summary"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(validation_error._details._nested, "_path"), false);
  assert.equal(validation_error._details._kept, "kept");
  assert.deepEqual(validation_error._diagnostics, [
    {
      _path: "_view._children[0]",
      _validator_code: "generated_view_validation_failed",
    },
  ]);

  const valid_diagnostic = {
    _validation_error: {
      _reason: "unsupported_xui_type",
      _code: "E_XVIBE_MUTATION_PLAN_GENERATION_UNSUPPORTED_XUI_TYPE",
      _message: "Generated operation did not pass validation.",
      _validator_code: "unsupported_xui_type",
      _path: "_view._children[0]",
      _invalid_type: "unsupported-widget",
      _invalid_reference: "missing_flow",
      _invalid_property: "_type",
      _details: {
        _repair_summary: "Two repair attempts failed.",
      },
    },
  };
  assert.deepEqual(
    normalize_json_compatible_intent_value(valid_diagnostic),
    {
      _ok: true,
      _value: valid_diagnostic,
    },
  );

  const function_result =
    normalize_json_compatible_intent_value({ _bad: () => undefined });
  assert.equal(function_result._ok, false);
  assert.equal(function_result._ok ? "" : function_result._issue._path, "$._bad");
  assert.equal(function_result._ok ? "" : function_result._issue._runtime_type, "function");

  const symbol_result =
    normalize_json_compatible_intent_value({ _bad: Symbol("bad") });
  assert.equal(symbol_result._ok, false);
  assert.equal(symbol_result._ok ? "" : symbol_result._issue._runtime_type, "symbol");

  const circular: any = {};
  circular._self = circular;
  const circular_result =
    normalize_json_compatible_intent_value(circular);
  assert.equal(circular_result._ok, false);
  assert.equal(circular_result._ok ? "" : circular_result._issue._path, "$._self");
  assert.equal(circular_result._ok ? "" : circular_result._issue._runtime_type, "circular");

  class RuntimeDiagnostic {
    _value = "not plain";
  }
  const class_result =
    normalize_json_compatible_intent_value({ _bad: new RuntimeDiagnostic() });
  assert.equal(class_result._ok, false);
  assert.equal(class_result._ok ? "" : class_result._issue._runtime_type, "RuntimeDiagnostic");
}

async function assert_mutation_plan_validation_diagnostic_conversation_append(): Promise<void> {
  const module = new XVibeModule();
  const work_folder = await mkdtemp(path.join(tmpdir(), "xvibe-mutation-plan-json-"));
  const original_get_module = (_x as any).getModule;
  const app_id = "mutation-plan-json-test";
  const env = "default";
  const conversation_id = "mutation-plan-json-chat";

  try {
    (_x as any).getModule = (name: string) => {
      if (name === "server-xvm") return { _work_folder: work_folder };
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };

    const conversation = await (module as any)._create_conversation({
      _params: {
        _app_id: app_id,
        _env: env,
        _conversation_id: conversation_id,
      },
    });
    assert.equal(conversation._ok, true);

    const plan = mutation_plan_fallback_steps_plan([
      {
        _id: "hide-existing-objects",
        _title: "Hide Header, Filters, and Footer",
        _status: "planned",
        _resolution_state: "validation-failed",
        _reason: "generated_view_validation_failed",
        _validation_reason: "generated_view_validation_failed",
        _validation_error: {
          _reason: "generated_view_validation_failed",
          _code: "E_XVIBE_MUTATION_PLAN_GENERATION_GENERATED_VIEW_VALIDATION_FAILED",
          _message: "Generated operation did not pass validation.",
          _validator_code: "generated_view_validation_failed",
          _invalid_property: undefined,
          _invalid_type: undefined,
          _invalid_reference: undefined,
          _details: {
            _repair_summary: undefined,
            _last_validation_diagnostics: [
              {
                _code: "generated_view_validation_failed",
                _path: "_view._children[0]",
                _invalid_property: undefined,
              },
            ],
          },
        },
      },
    ]);
    const fake_intent_engine = {
      analyze: async () => ({
        _ok: true,
        _processor: "MutationPlanningProcessor",
        _intent: {
          _message_type: "planning",
          _execution_level: "planning",
          _should_mutate: false,
          _confidence: 1,
          _reason: "Create a mutation plan for hiding existing objects.",
          _actions: [],
          _artifact_type: "mutation-plan",
          _artifact_request: plan,
        },
      }),
    };

    const analyzed = await IntentConversationBridge.analyze({
      _cmd: {
        _params: {
          _app_id: app_id,
          _env: env,
          _conversation_id: conversation_id,
          _message: "Hide Header, Filters, and Footer from the current view.",
          _runtime_context: {
            _app_id: app_id,
            _env: env,
          },
        },
      } as any,
      _intent_engine: fake_intent_engine as any,
    });
    assert.equal(analyzed._ok, true, JSON.stringify(analyzed));
    const validation_error =
      analyzed._intent._artifact_request._steps[0]._validation_error;
    assert.equal(Object.prototype.hasOwnProperty.call(validation_error, "_invalid_property"), false);
    assert.equal(Object.prototype.hasOwnProperty.call(validation_error, "_invalid_type"), false);
    assert.equal(Object.prototype.hasOwnProperty.call(validation_error, "_invalid_reference"), false);
    assert.equal(Object.prototype.hasOwnProperty.call(validation_error._details, "_repair_summary"), false);
    assert.equal(
      Object.prototype.hasOwnProperty.call(
        validation_error._details._last_validation_diagnostics[0],
        "_invalid_property",
      ),
      false,
    );
    assert.equal(analyzed._result._message._intent._artifact_type, "mutation-plan");
  } finally {
    (_x as any).getModule = original_get_module;
    await rm(work_folder, { recursive: true, force: true });
  }
}

async function assert_intent_engine_invalid_mutation_plan_result_guard(): Promise<void> {
  const engine = new XVibeIntentEngine();
  const original_processors = (engine as any).processors;
  const original_get_module = (_x as any).getModule;
  try {
    (_x as any).getModule = (name: string) => {
      if (name === "server-xvm") return undefined;
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };
    (engine as any).processors = [
      {
        constructor: { name: "BadMutationPlanProcessor" },
        analyze: async () => ({
          _message_type: "edit",
          _execution_level: "deterministic",
          _should_mutate: true,
          _confidence: 1,
          _reason: "bad mutation plan",
          _artifact_type: "mutation-plan",
          _artifact_request: {
            _type: "primary-experience-presentation-change",
            _status: "failed",
          },
          _actions: [],
        }),
      },
    ];

    const result = await engine.analyze({
      _message: "Return a malformed mutation plan.",
      _runtime_context: {
        _app_id: "invalid-processor-result-test",
        _env: "default",
        _runtime_assets: {},
      },
    });
    assert.equal(result._ok, false);
    assert.equal(result._error, "E_XVIBE_INVALID_PROCESSOR_RESULT");
    assert.equal(result._processor, "BadMutationPlanProcessor");
    assert.equal(
      result._details?._expected_result_shape,
      "_artifact_type='mutation-plan' requires _artifact_request._type='mutation-plan' and _artifact_request._steps[]",
    );
  } finally {
    (engine as any).processors = original_processors;
    (_x as any).getModule = original_get_module;
  }
}

function dashboard_visibility_test_view(hidden_ids: string[] = []): any {
  const hidden = new Set(hidden_ids);
  const maybe_hidden = (node: any) =>
    hidden.has(node._id)
      ? {
        ...node,
        style: "display:none",
        _visible: false,
      }
      : node;

  return {
    _id: "main",
    _type: "view",
    _children: [
      {
        _id: "dashboard-shell",
        _type: "xsection",
        _children: [
          { _id: "dashboard-sidebar", _type: "xsection" },
          {
            _id: "dashboard-main-scroll-area",
            _type: "xsection",
            _children: [
              { _id: "dashboard-toolbar", _type: "toolbar" },
              { _id: "dashboard-theme-selector", _type: "select" },
              maybe_hidden({ _id: "dashboard-overview-section", _type: "xsection" }),
              maybe_hidden({ _id: "dashboard-records-section", _type: "xsection" }),
              maybe_hidden({ _id: "dashboard-secondary-grid", _type: "grid" }),
              maybe_hidden({ _id: "dashboard-create-record-modal", _type: "modal" }),
              maybe_hidden({ _id: "dashboard-feedback-toast", _type: "toast" }),
            ],
          },
        ],
      },
    ],
  };
}

async function analyze_visibility_mutation_plan(message: string, view: any = dashboard_visibility_test_view()): Promise<any> {
  const processor = new MutationPlanningProcessor();
  const result = await processor.analyze({
    _message: message,
    _runtime_context: {
      _app_id: "visibility-plan-test",
      _env: "default",
      _active_view_id: "main",
      _current_view: view,
    },
  });
  assert.ok(result, "expected mutation plan result");
  assert.equal(result?._artifact_type, "mutation-plan");
  return result?._artifact_request;
}

function assert_visibility_step_shape(step: any, input: {
  action: "hide-object" | "show-object";
  target_id: string;
}) {
  assert.equal(step._status, "planned");
  assert.equal(step._resolution_state, "deterministic");
  assert.equal(step._primitive._module, "xvibe");
  assert.equal(step._primitive._op, "apply-view-edit");
  assert.equal(step._primitive._params._app_id, "visibility-plan-test");
  assert.equal(step._primitive._params._env, "default");
  assert.equal(step._primitive._params._view_id, "main");
  assert.equal(step._primitive._params._target_id, input.target_id);
  assert.equal(step._primitive._params._edit_action, input.action);
  assert.notEqual(step._primitive._op, "apply-generated-operation");
  assert.equal(step._primitive._params._operation, undefined);
}

async function assert_explicit_object_visibility_mutation_planning(): Promise<void> {
  const one = await analyze_visibility_mutation_plan(
    "Hide object dashboard-overview-section",
  );
  assert.equal(one._steps.length, 1);
  assert.equal(one._estimated_mutations, 1);
  assert.equal(one._executable_steps, 1);
  assert.equal(one._unsupported_steps, 0);
  assert.equal(one._can_apply, true);
  assert_visibility_step_shape(one._steps[0], {
    action: "hide-object",
    target_id: "dashboard-overview-section",
  });

  const five = await analyze_visibility_mutation_plan(`Hide these starter objects from the main view:

- dashboard-overview-section
- dashboard-records-section
- dashboard-secondary-grid
- dashboard-create-record-modal
- dashboard-feedback-toast

Keep the dashboard shell, sidebar, toolbar, theme selector, and main scroll area.
Do not create any new views or objects.`);
  assert.equal(five._steps.length, 5);
  assert.equal(five._estimated_mutations, 5);
  assert.equal(five._executable_steps, 5);
  assert.equal(five._unsupported_steps, 0);
  assert.equal(five._can_apply, true);
  for (const target_id of [
    "dashboard-overview-section",
    "dashboard-records-section",
    "dashboard-secondary-grid",
    "dashboard-create-record-modal",
    "dashboard-feedback-toast",
  ]) {
    const step = five._steps.find((item: any) => item._primitive?._params?._target_id === target_id);
    assert.ok(step, `expected step for ${target_id}`);
    assert_visibility_step_shape(step, {
      action: "hide-object",
      target_id,
    });
  }

  const shown = await analyze_visibility_mutation_plan(
    "Show these objects: dashboard-overview-section, dashboard-records-section, dashboard-feedback-toast",
    dashboard_visibility_test_view([
      "dashboard-overview-section",
      "dashboard-records-section",
      "dashboard-feedback-toast",
    ]),
  );
  assert.equal(shown._steps.length, 3);
  assert.equal(shown._executable_steps, 3);
  assert.equal(shown._can_apply, true);
  for (const step of shown._steps) {
    assert_visibility_step_shape(step, {
      action: "show-object",
      target_id: step._primitive._params._target_id,
    });
  }

  const missing = await analyze_visibility_mutation_plan(
    "Hide these objects: dashboard-overview-section, dashboard-missing-section",
  );
  assert.equal(missing._steps.length, 2);
  assert.equal(missing._executable_steps, 1);
  assert.equal(missing._unsupported_steps, 1);
  assert.equal(missing._can_apply, false);
  const missing_step = missing._steps.find((step: any) => step._target_id === "dashboard-missing-section");
  assert.equal(missing_step._status, "unsupported");
  assert.equal(missing_step._reason, "target_object_not_found");
  assert.equal(missing_step._resolution_state, "genuinely-unsupported");
  assert.equal(missing_step._generation_request, undefined);

  const normalized = normalize_json_compatible_intent_value(five);
  assert.equal(normalized._ok, true);
  assert.deepEqual(normalized._ok ? normalized._value : {}, five);
}

async function apply_view_edit_for_visibility_test(input: {
  view: any;
  params: Record<string, unknown>;
}): Promise<{ result: any; commands: any[]; events: any[]; persisted_view?: any }> {
  const module = new XVibeModule();
  const work_folder = await mkdtemp(path.join(tmpdir(), "xvibe-visibility-edit-"));
  const commands: any[] = [];
  const events: any[] = [];
  let persisted_view: any;
  const original_execute = (_x as any).execute;
  const original_get_module = (_x as any).getModule;
  const original_fire = (_xem as any).fire;
  try {
    (_x as any).getModule = (name: string) => {
      if (name === "server-xvm") {
        return { _work_folder: work_folder };
      }
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };
    (_x as any).execute = async (cmd: any) => {
      commands.push(cmd);
      if (cmd?._module === "server-xvm" && cmd?._op === "list_views") {
        return { _ok: true, _result: { _views: [{ _id: "main" }] } };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "get_view") {
        return { _ok: true, _result: { _view: clone_test_json(input.view) } };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "push_update") {
        persisted_view = clone_test_json(cmd._params._view);
        return { _ok: true, _result: { _version: 2 } };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "get-project-memory") {
        return { _ok: false, _error: { _code: "E_TEST_NO_MEMORY" } };
      }
      throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
    };
    (_xem as any).fire = (event: string, payload: any) => {
      events.push({ event, payload });
      if (typeof original_fire === "function") {
        return original_fire.call(_xem, event, payload);
      }
      return undefined;
    };

    const result = await (module as any)._apply_view_edit({
      _params: input.params,
    });
    return { result, commands, events, persisted_view };
  } finally {
    (_x as any).execute = original_execute;
    (_x as any).getModule = original_get_module;
    (_xem as any).fire = original_fire;
    await rm(work_folder, { recursive: true, force: true });
  }
}

function semantic_view_edit_planner_runtime_skills(): any {
  return {
    _objects: [
      {
        _id: "xpage",
        _xtype: "xpage",
        _design: {
          _inspector: {
            _fields: [
              { _key: "_width", _label: "Width", _options: ["full", "readable"] },
            ],
          },
        },
      },
      {
        _id: "xsection",
        _xtype: "xsection",
        _design: {
          _inspector: {
            _fields: [
              { _key: "_title", _label: "Title" },
              { _key: "_subtitle", _label: "Subtitle" },
              { _key: "_density", _label: "Density", _options: ["regular", "compact"] },
              { _key: "_variant", _label: "Variant", _options: ["plain", "featured"] },
            ],
          },
        },
      },
      {
        _id: "xgallery",
        _xtype: "xgallery",
        _design: {
          _semantic_children: [
            {
              _id: "item-template",
              _label: "Item Template",
              _role: "collection-item-template",
              _kind: "group",
              _path: "_item",
              _children: [
                {
                  _id: "item-card",
                  _label: "Card",
                  _role: "item-card",
                  _kind: "group",
                  _path: "_styles._item",
                  _style_path: "_styles._item._style",
                  _capabilities: ["spacing", "layout", "appearance"],
                },
                {
                  _id: "item-title",
                  _label: "Title",
                  _role: "title",
                  _kind: "property",
                  _path: "_title",
                  _style_path: "_styles._title._style",
                  _capabilities: ["typography", "spacing", "appearance"],
                },
              ],
            },
          ],
        },
      },
      {
        _id: "xlist",
        _xtype: "xlist",
        _design: {
          _semantic_children: [
            {
              _id: "item-template",
              _label: "Item Template",
              _role: "collection-item-template",
              _kind: "group",
              _path: "_item",
              _children: [
                {
                  _id: "item-row",
                  _label: "Row",
                  _role: "item-row",
                  _kind: "group",
                  _path: "_styles._item",
                  _style_path: "_styles._item._style",
                },
                {
                  _id: "item-title",
                  _label: "Title",
                  _role: "title",
                  _kind: "property",
                  _path: "_title",
                  _style_path: "_styles._title._style",
                },
              ],
            },
          ],
        },
      },
      {
        _id: "canonical-path-card",
        _xtype: "canonical-path-card",
        _design: {
          _semantic_children: [
            {
              _id: "item-template",
              _label: "Item Template",
              _role: "collection-item-template",
              _kind: "group",
              _path: "_item",
              _children: [
                {
                  _id: "title",
                  _label: "Title",
                  _role: "title",
                  _kind: "property",
                  _path: "_item._title",
                  _style_path: "_item._styles._title._style",
                },
              ],
            },
          ],
        },
      },
      {
        _id: "direct-card",
        _xtype: "direct-card",
        _design: {
          _semantic_children: [
            {
              _id: "title",
              _label: "Title",
              _style_object_path: "_title_style",
            },
          ],
        },
      },
      {
        _id: "nested-one-level",
        _xtype: "nested-one-level",
        _design: {
          _semantic_children: [
            {
              _id: "header",
              _label: "Header",
              _kind: "group",
              _children: [
                {
                  _id: "title",
                  _label: "Title",
                  _style_object_path: "_header._title_style",
                },
              ],
            },
          ],
        },
      },
      {
        _id: "deep-panel",
        _xtype: "deep-panel",
        _design: {
          _semantic_children: [
            {
              _id: "layout",
              _label: "Layout",
              _kind: "group",
              _children: [
                {
                  _id: "region",
                  _label: "Region",
                  _kind: "group",
                  _children: [
                    {
                      _id: "body",
                      _label: "Body",
                      _kind: "group",
                      _children: [
                        {
                          _id: "title",
                          _label: "Title",
                          _style_object_path: "_body._title_style",
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      },
    ],
  };
}

function semantic_view_edit_planner_test_view(): any {
  return {
    _id: "main",
    _type: "xpage",
    _children: [
      {
        _id: "main-section",
        _type: "xsection",
        _title: "Main",
        _subtitle: "Active area",
        _density: "regular",
      },
      {
        _id: "history-section",
        _type: "xsection",
        _title: "History",
        _subtitle: "Recent changes",
        _density: "regular",
      },
      {
        _id: "xgallery",
        _type: "xgallery",
        _item: {
          _title: "$row.name",
        },
      },
      {
        _id: "xlist",
        _type: "xlist",
        _item: {
          _title: "$row.name",
        },
      },
      {
        _id: "canonical-path-card",
        _type: "canonical-path-card",
      },
      {
        _id: "direct-card",
        _type: "direct-card",
      },
      {
        _id: "nested-one-level",
        _type: "nested-one-level",
      },
      {
        _id: "deep-panel",
        _type: "deep-panel",
      },
    ],
  };
}

async function plan_semantic_view_edit_for_test(input: {
  view: any;
  params: Record<string, unknown>;
  runtime_skills?: any;
}): Promise<{ result: any; commands: any[]; events: any[]; persisted_view?: any }> {
  const module = new XVibeModule();
  const work_folder = await mkdtemp(path.join(tmpdir(), "xvibe-semantic-plan-"));
  const commands: any[] = [];
  const events: any[] = [];
  let persisted_view: any;
  const original_execute = (_x as any).execute;
  const original_get_module = (_x as any).getModule;
  const original_fire = (_xem as any).fire;
  try {
    (_x as any).getModule = (name: string) => {
      if (name === "server-xvm") {
        return { _work_folder: work_folder };
      }
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };
    (_x as any).execute = async (cmd: any) => {
      commands.push(cmd);
      if (cmd?._module === "xai") {
        throw new Error("semantic view edit planning must not invoke a provider");
      }
      if (cmd?._module === "xvibe" && cmd?._op === "apply-view-edit") {
        return (module as any)._apply_view_edit({ _params: cmd._params });
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "list_views") {
        return { _ok: true, _result: { _views: [{ _id: "main" }] } };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "get_view") {
        return { _ok: true, _result: { _view: clone_test_json(persisted_view ?? input.view) } };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "push_update") {
        persisted_view = clone_test_json(cmd._params._view);
        return { _ok: true, _result: { _version: 2 } };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "get-project-memory") {
        return { _ok: false, _error: { _code: "E_TEST_NO_MEMORY" } };
      }
      throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
    };
    (_xem as any).fire = (event: string, payload: any) => {
      events.push({ event, payload });
      if (typeof original_fire === "function") {
        return original_fire.call(_xem, event, payload);
      }
      return undefined;
    };
    if (input.runtime_skills) {
      await (module as any)._sync_skills({
        _params: {
          _app_id: input.params._app_id,
          _env: input.params._env,
          _mode: "runtime",
          _skills: input.runtime_skills,
        },
      });
    }

    const result = await (module as any)._plan_semantic_view_edit({
      _params: input.params,
    });
    return { result, commands, events, persisted_view };
  } finally {
    (_x as any).execute = original_execute;
    (_x as any).getModule = original_get_module;
    (_xem as any).fire = original_fire;
    await rm(work_folder, { recursive: true, force: true });
  }
}

async function assert_semantic_structured_view_edit_planning_v1(): Promise<void> {
  const runtime_skills = semantic_view_edit_planner_runtime_skills();
  const main_section = await plan_semantic_view_edit_for_test({
    view: semantic_view_edit_planner_test_view(),
    runtime_skills,
    params: {
      _app_id: "semantic-plan-test",
      _env: "default",
      _view_id: "main",
      _target: {
        _label: "Main",
        _type: "xsection",
      },
      _changes: [
        { _semantic_property: "density", _value: "compact" },
        { _semantic_property: "title", _value: "Active Records" },
      ],
    },
  });
  assert.equal(main_section.result._ok, true, JSON.stringify(main_section.result));
  assert.equal(main_section.result._applied, false);
  assert.equal(main_section.result._plan._type, "mutation-plan");
  assert.equal(main_section.result._plan._can_apply, true);
  assert.equal(main_section.result._plan._steps.length, 2);
  assert.equal(main_section.result._plan._steps[0]._primitive._op, "apply-view-edit");
  assert.equal(main_section.result._plan._steps[0]._primitive._params._property_name, "_density");
  assert.equal(main_section.result._plan._steps[0]._primitive._params._property_value, "compact");
  assert.equal(main_section.result._plan._steps[1]._primitive._params._property_name, "_title");
  assert.equal(main_section.result._plan._steps[1]._primitive._params._property_value, "Active Records");
  assert.equal(main_section.persisted_view, undefined);
  assert.equal(main_section.commands.some((cmd) => cmd?._module === "server-xvm" && cmd?._op === "push_update"), false);
  assert.equal(main_section.commands.some((cmd) => cmd?._module === "xai"), false);

  const subtitle_target = await plan_semantic_view_edit_for_test({
    view: semantic_view_edit_planner_test_view(),
    runtime_skills,
    params: {
      _app_id: "semantic-plan-subtitle-test",
      _env: "default",
      _view_id: "main",
      _target: {
        _subtitle: "Recent changes",
        _type: "xsection",
      },
      _changes: [
        { _semantic_property: "variant", _value: "featured" },
      ],
    },
  });
  assert.equal(subtitle_target.result._ok, true, JSON.stringify(subtitle_target.result));
  assert.equal(subtitle_target.result._resolved_target._id, "history-section");
  assert.equal(subtitle_target.result._plan._steps[0]._primitive._params._property_name, "_variant");

  const page_width = await plan_semantic_view_edit_for_test({
    view: semantic_view_edit_planner_test_view(),
    runtime_skills,
    params: {
      _app_id: "semantic-plan-page-test",
      _env: "default",
      _view_id: "main",
      _target: {
        _type: "xpage",
      },
      _changes: [
        { _semantic_property: "width", _value: "readable" },
      ],
    },
  });
  assert.equal(page_width.result._ok, true, JSON.stringify(page_width.result));
  assert.equal(page_width.result._resolved_target._id, "main");
  assert.equal(page_width.result._plan._steps[0]._primitive._params._property_name, "_width");
  assert.equal(page_width.result._plan._steps[0]._primitive._params._property_value, "readable");

  const invalid_option = await plan_semantic_view_edit_for_test({
    view: semantic_view_edit_planner_test_view(),
    runtime_skills,
    params: {
      _app_id: "semantic-plan-invalid-option-test",
      _env: "default",
      _view_id: "main",
      _target: {
        _type: "xpage",
      },
      _changes: [
        { _semantic_property: "width", _value: "wide" },
      ],
    },
  });
  assert.equal(invalid_option.result._ok, false);
  assert.equal(invalid_option.result._reason, "invalid_option");
  assert.deepEqual(invalid_option.result._details._options, ["full", "readable"]);
  assert.equal(invalid_option.persisted_view, undefined);

  const direct_child_style = await plan_semantic_view_edit_for_test({
    view: semantic_view_edit_planner_test_view(),
    runtime_skills,
    params: {
      _app_id: "semantic-plan-direct-child-style-test",
      _env: "default",
      _view_id: "main",
      _target: {
        _id: "direct-card",
        _type: "direct-card",
        _semantic_child: "title",
      },
      _changes: [
        { _semantic_property: "font-size", _value: "18px" },
      ],
    },
  });
  assert.equal(direct_child_style.result._ok, true, JSON.stringify(direct_child_style.result));
  assert.equal(direct_child_style.result._semantic_child._semantic_path, "title");
  assert.equal(direct_child_style.result._plan._steps[0]._semantic_path, "title");
  assert.equal(direct_child_style.result._plan._steps[0]._primitive._params._style_object_path, "_title_style");

  const one_level_child_style = await plan_semantic_view_edit_for_test({
    view: semantic_view_edit_planner_test_view(),
    runtime_skills,
    params: {
      _app_id: "semantic-plan-one-level-child-style-test",
      _env: "default",
      _view_id: "main",
      _target: {
        _id: "nested-one-level",
        _type: "nested-one-level",
        _semantic_child: "title",
      },
      _changes: [
        { _semantic_property: "font-size", _value: "19px" },
      ],
    },
  });
  assert.equal(one_level_child_style.result._ok, true, JSON.stringify(one_level_child_style.result));
  assert.equal(one_level_child_style.result._semantic_child._semantic_path, "header.title");
  assert.equal(one_level_child_style.result._plan._steps[0]._primitive._params._style_object_path, "_header._title_style");

  const deep_child_style = await plan_semantic_view_edit_for_test({
    view: semantic_view_edit_planner_test_view(),
    runtime_skills,
    params: {
      _app_id: "semantic-plan-deep-child-style-test",
      _env: "default",
      _view_id: "main",
      _target: {
        _id: "deep-panel",
        _type: "deep-panel",
        _semantic_child: "title",
      },
      _changes: [
        { _semantic_property: "font-size", _value: "20px" },
      ],
    },
  });
  assert.equal(deep_child_style.result._ok, true, JSON.stringify(deep_child_style.result));
  assert.equal(deep_child_style.result._semantic_child._semantic_path, "layout.region.body.title");
  assert.equal(deep_child_style.result._plan._steps[0]._primitive._params._style_object_path, "_body._title_style");

  const gallery_style = await plan_semantic_view_edit_for_test({
    view: semantic_view_edit_planner_test_view(),
    runtime_skills,
    params: {
      _app_id: "semantic-plan-gallery-style-test",
      _env: "default",
      _view_id: "main",
      _target: {
        _id: "xgallery",
        _semantic_child: "title",
      },
      _changes: [
        { _semantic_property: "font-size", _value: "20px" },
      ],
    },
  });
  assert.equal(gallery_style.result._ok, true, JSON.stringify(gallery_style.result));
  const gallery_params = gallery_style.result._plan._steps[0]._primitive._params;
  assert.equal(gallery_params._edit_action, "set-style");
  assert.equal(gallery_params._target_id, "xgallery");
  assert.equal(gallery_params._style_object_path, "_item._styles._title._style");
  assert.equal(gallery_params._style_property, "font-size");
  assert.equal(gallery_params._style_value, "20px");
  assert.equal(gallery_style.result._semantic_child._semantic_path, "item-template.item-title");
  assert.equal(gallery_style.result._semantic_child._property_path, "_item._title");
  assert.deepEqual(gallery_style.result._semantic_child._capabilities, ["typography", "spacing", "appearance"]);

  const gallery_property = await plan_semantic_view_edit_for_test({
    view: semantic_view_edit_planner_test_view(),
    runtime_skills,
    params: {
      _app_id: "semantic-plan-gallery-property-test",
      _env: "default",
      _view_id: "main",
      _target: {
        _id: "xgallery",
        _semantic_child: "title",
      },
      _changes: [
        { _semantic_property: "title", _value: "$row.display_name" },
      ],
    },
  });
  assert.equal(gallery_property.result._ok, true, JSON.stringify(gallery_property.result));
  const gallery_property_params = gallery_property.result._plan._steps[0]._primitive._params;
  assert.equal(gallery_property_params._edit_action, "set-property");
  assert.equal(gallery_property_params._property_path, "_item._title");
  assert.equal(gallery_property_params._property_value, "$row.display_name");

  const gallery_style_apply = await plan_semantic_view_edit_for_test({
    view: semantic_view_edit_planner_test_view(),
    runtime_skills,
    params: {
      _app_id: "semantic-plan-gallery-style-apply-test",
      _env: "default",
      _view_id: "main",
      _apply: true,
      _target: {
        _id: "xgallery",
        _type: "xgallery",
        _semantic_child: "title",
      },
      _changes: [
        { _semantic_property: "font-size", _value: "20px" },
      ],
    },
  });
  assert.equal(gallery_style_apply.result._ok, true, JSON.stringify(gallery_style_apply.result));
  assert.equal(gallery_style_apply.result._applied, true);
  const persisted_gallery = find_json_object_by_id(gallery_style_apply.persisted_view, "xgallery");
  assert.equal(persisted_gallery?._type, "xgallery");
  assert.equal(persisted_gallery?._item?._title, "$row.name");
  assert.equal(persisted_gallery?._item?._styles?._title?._style?.["font-size"], "20px");

  const list_style = await plan_semantic_view_edit_for_test({
    view: semantic_view_edit_planner_test_view(),
    runtime_skills,
    params: {
      _app_id: "semantic-plan-list-style-test",
      _env: "default",
      _view_id: "main",
      _target: {
        _id: "xlist",
        _type: "xlist",
        _semantic_child: "title",
      },
      _changes: [
        { _semantic_property: "font-size", _value: "20px" },
      ],
    },
  });
  assert.equal(list_style.result._ok, true, JSON.stringify(list_style.result));
  assert.equal(list_style.result._semantic_child._semantic_path, "item-template.item-title");
  assert.equal(list_style.result._semantic_child._property_path, "_item._title");
  assert.equal(list_style.result._plan._steps[0]._primitive._params._target_id, "xlist");
  assert.equal(list_style.result._plan._steps[0]._primitive._params._style_object_path, "_item._styles._title._style");

  const canonical_path_style = await plan_semantic_view_edit_for_test({
    view: semantic_view_edit_planner_test_view(),
    runtime_skills,
    params: {
      _app_id: "semantic-plan-canonical-path-test",
      _env: "default",
      _view_id: "main",
      _target: {
        _id: "canonical-path-card",
        _type: "canonical-path-card",
        _semantic_child: "title",
      },
      _changes: [
        { _semantic_property: "font-size", _value: "20px" },
      ],
    },
  });
  assert.equal(canonical_path_style.result._ok, true, JSON.stringify(canonical_path_style.result));
  assert.equal(
    canonical_path_style.result._plan._steps[0]._primitive._params._style_object_path,
    "_item._styles._title._style",
  );
  assert.equal(canonical_path_style.result._semantic_child._property_path, "_item._title");

  const duplicate_nested_child = await plan_semantic_view_edit_for_test({
    view: semantic_view_edit_planner_test_view(),
    runtime_skills: {
      _objects: [
        {
          _id: "xgallery",
          _xtype: "xgallery",
          _design: {
            _semantic_children: [
              {
                _id: "item-template",
                _children: [
                  {
                    _id: "card",
                    _children: [
                      {
                        _id: "body",
                        _children: [
                          { _id: "title", _label: "Title", _style_object_path: "_item._styles._title._style" },
                        ],
                      },
                      {
                        _id: "footer",
                        _children: [
                          { _id: "title", _label: "Title", _style_object_path: "_item._styles._footer_title._style" },
                        ],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        },
      ],
    },
    params: {
      _app_id: "semantic-plan-duplicate-child-test",
      _env: "default",
      _view_id: "main",
      _target: {
        _id: "xgallery",
        _type: "xgallery",
        _semantic_child: "title",
      },
      _changes: [
        { _semantic_property: "font-size", _value: "20px" },
      ],
    },
  });
  assert.equal(duplicate_nested_child.result._ok, false);
  assert.equal(duplicate_nested_child.result._reason, "semantic_child_ambiguous");
  assert.equal(duplicate_nested_child.result._details._needs_disambiguation, true);
  assert.deepEqual(
    duplicate_nested_child.result._details._candidates.map((candidate: any) => candidate._semantic_path),
    ["item-template.card.body.title", "item-template.card.footer.title"],
  );

  const ambiguous = await plan_semantic_view_edit_for_test({
    view: {
      ...semantic_view_edit_planner_test_view(),
      _children: [
        ...semantic_view_edit_planner_test_view()._children,
        {
          _id: "duplicate-main-section",
          _type: "xsection",
          _title: "Main",
        },
      ],
    },
    runtime_skills,
    params: {
      _app_id: "semantic-plan-ambiguous-test",
      _env: "default",
      _view_id: "main",
      _target: {
        _label: "Main",
        _type: "xsection",
      },
      _changes: [
        { _semantic_property: "title", _value: "Active Records" },
      ],
    },
  });
  assert.equal(ambiguous.result._ok, false);
  assert.equal(ambiguous.result._reason, "target_ambiguous");
  assert.equal(ambiguous.result._details._needs_disambiguation, true);
  assert.equal(ambiguous.result._details._candidates.length, 2);

  const not_found = await plan_semantic_view_edit_for_test({
    view: semantic_view_edit_planner_test_view(),
    runtime_skills,
    params: {
      _app_id: "semantic-plan-not-found-test",
      _env: "default",
      _view_id: "main",
      _target: {
        _label: "Missing",
        _type: "xsection",
      },
      _changes: [
        { _semantic_property: "title", _value: "Active Records" },
      ],
    },
  });
  assert.equal(not_found.result._ok, false);
  assert.equal(not_found.result._reason, "target_not_found");

  const unsupported_property = await plan_semantic_view_edit_for_test({
    view: semantic_view_edit_planner_test_view(),
    runtime_skills,
    params: {
      _app_id: "semantic-plan-unsupported-property-test",
      _env: "default",
      _view_id: "main",
      _target: {
        _label: "History",
        _type: "xsection",
      },
      _changes: [
        { _semantic_property: "tone", _value: "quiet" },
      ],
    },
  });
  assert.equal(unsupported_property.result._ok, false);
  assert.equal(unsupported_property.result._reason, "semantic_property_unsupported");

  const child_not_found = await plan_semantic_view_edit_for_test({
    view: semantic_view_edit_planner_test_view(),
    runtime_skills,
    params: {
      _app_id: "semantic-plan-child-not-found-test",
      _env: "default",
      _view_id: "main",
      _target: {
        _id: "xgallery",
        _semantic_child: "badge",
      },
      _changes: [
        { _semantic_property: "font-size", _value: "20px" },
      ],
    },
  });
  assert.equal(child_not_found.result._ok, false);
  assert.equal(child_not_found.result._reason, "semantic_child_not_found");

  const style_path_unavailable = await plan_semantic_view_edit_for_test({
    view: semantic_view_edit_planner_test_view(),
    runtime_skills: {
      _objects: [
        {
          _id: "xgallery",
          _xtype: "xgallery",
          _design: {
            _semantic_children: [
              { _key: "title", _label: "Title" },
            ],
          },
        },
      ],
    },
    params: {
      _app_id: "semantic-plan-style-path-unavailable-test",
      _env: "default",
      _view_id: "main",
      _target: {
        _id: "xgallery",
        _semantic_child: "title",
      },
      _changes: [
        { _semantic_property: "font-size", _value: "20px" },
      ],
    },
  });
  assert.equal(style_path_unavailable.result._ok, false);
  assert.equal(style_path_unavailable.result._reason, "style_path_unavailable");

  const applied = await plan_semantic_view_edit_for_test({
    view: semantic_view_edit_planner_test_view(),
    runtime_skills,
    params: {
      _app_id: "semantic-plan-apply-test",
      _env: "default",
      _view_id: "main",
      _apply: true,
      _target: {
        _label: "Main",
        _type: "xsection",
      },
      _changes: [
        { _semantic_property: "title", _value: "Active Records" },
      ],
    },
  });
  assert.equal(applied.result._ok, true, JSON.stringify(applied.result));
  assert.equal(applied.result._applied, true);
  assert.equal(applied.result._apply_result._ok, true);
  assert.equal(find_json_object_by_id(applied.persisted_view, "main-section")?._title, "Active Records");
  assert.equal(applied.commands.some((cmd) => cmd?._module === "server-xvm" && cmd?._op === "push_update"), true);
  assert.equal(applied.commands.some((cmd) => cmd?._module === "xai"), false);

  const planner_source = await readFile(
    new URL("../src/XVIBE/StructuredEditing/SemanticViewEditPlanner.ts", import.meta.url),
    "utf8",
  );
  assert.equal(/xgallery|xlist/i.test(planner_source), false);
}

const XDASHBOARD_PALETTE_TYPES = [
  "badge",
  "card",
  "divider",
  "drawer",
  "empty",
  "field",
  "grid",
  "igroup",
  "kpi-card",
  "modal",
  "navlist",
  "scroll",
  "search",
  "sidebar",
  "spacer",
  "stack",
  "table",
  "toast",
  "toolbar",
  "xcalendar",
  "xgallery",
  "xkanban",
  "xlist",
  "xsection",
  "xselect",
  "xstats",
  "xtimeline",
];

async function assert_runtime_xui_types_preserve_package_palette_components(): Promise<void> {
  for (const type of XDASHBOARD_PALETTE_TYPES) {
    const child_id = `palette-${type}`;
    const applied = await apply_view_edit_for_visibility_test({
      view: {
        _id: "main",
        _type: "view",
        _children: [],
      },
      params: {
        _app_id: `runtime-xui-type-${type}`,
        _env: "default",
        _view_id: "main",
        _edit_action: "add-child",
        _target_id: "main",
        _target_type: "view",
        _runtime_xui_types: XDASHBOARD_PALETTE_TYPES,
        _child: {
          _id: child_id,
          _type: type,
        },
      },
    });

    assert.equal(applied.result._ok, true, `${type}: ${JSON.stringify(applied.result)}`);
    assert.equal(
      find_json_object_by_id(applied.persisted_view, child_id)?._type,
      type,
      `${type} must persist without repair downgrade`,
    );
  }

  const runtime_type_preserved_with_legacy_repair_name = await apply_view_edit_for_visibility_test({
    view: {
      _id: "main",
      _type: "view",
      _children: [],
    },
    params: {
      _app_id: "runtime-xui-type-preserve-badge",
      _env: "default",
      _view_id: "main",
      _edit_action: "add-child",
      _target_id: "main",
      _target_type: "view",
      _runtime_xui_types: ["badge"],
      _child: {
        _id: "runtime-badge",
        _type: "badge",
        _text: "Active",
      },
    },
  });
  assert.equal(runtime_type_preserved_with_legacy_repair_name.result._ok, true);
  assert.equal(
    find_json_object_by_id(runtime_type_preserved_with_legacy_repair_name.persisted_view, "runtime-badge")?._type,
    "badge",
  );

  const unsupported_type = await apply_view_edit_for_visibility_test({
    view: {
      _id: "main",
      _type: "view",
      _children: [],
    },
    params: {
      _app_id: "runtime-xui-type-unsupported",
      _env: "default",
      _view_id: "main",
      _edit_action: "add-child",
      _target_id: "main",
      _target_type: "view",
      _child: {
        _id: "unsupported-widget",
        _type: "unknown-widget",
      },
    },
  });
  assert.equal(unsupported_type.result._ok, false);
  assert.equal(unsupported_type.result._error?._code, XVIBE_UNSUPPORTED_XUI_TYPE);
  assert.equal(unsupported_type.persisted_view, undefined);

  const duplicate_existing_id = await apply_view_edit_for_visibility_test({
    view: {
      _id: "main",
      _type: "view",
      _children: [
        {
          _id: "existing-label",
          _type: "label",
          _text: "Existing",
        },
      ],
    },
    params: {
      _app_id: "add-child-duplicate-existing-id",
      _env: "default",
      _view_id: "main",
      _edit_action: "add-child",
      _target_id: "main",
      _target_type: "view",
      _child: {
        _id: "existing-label",
        _type: "label",
        _text: "Different",
      },
    },
  });
  assert.equal(duplicate_existing_id.result._ok, false);
  assert.equal(duplicate_existing_id.result._reason, "duplicate_id");
  assert.equal(
    duplicate_existing_id.commands.some((cmd) => cmd?._module === "server-xvm" && cmd?._op === "push_update"),
    false,
  );

  const add_child_core = await apply_view_edit_for_visibility_test({
    view: {
      _id: "main",
      _type: "view",
      _children: [],
    },
    params: {
      _app_id: "add-child-core-contract",
      _env: "default",
      _view_id: "main",
      _edit_action: "add-child",
      _target_id: "main",
      _target_type: "view",
      _child: {
        _id: "core-label",
        _type: "label",
        _text: "Core",
      },
    },
  });
  assert.equal(add_child_core.result._ok, true);
  assert.equal(add_child_core.result._mutation_action, "add-child");
  assert.equal(add_child_core.result._target_id, "main");
  assert.equal(add_child_core.result._persisted_version, 2);
  assert.equal(find_json_object_by_id(add_child_core.persisted_view, "core-label")?._type, "label");
  assert.equal(
    add_child_core.events.some((entry) =>
      entry.event === "vibe:view-updated" &&
      entry.payload?._view_id === "main" &&
      entry.payload?._source_view_id === "main"
    ),
    true,
  );
}

async function assert_scoped_runtime_skills_are_read_without_latest_fallback(): Promise<void> {
  const module = new XVibeModule();
  await (module as any)._sync_skills({
    _params: {
      _app_id: "scoped-runtime-a",
      _env: "default",
      _mode: "runtime",
      _skills: {
        _runtime: { _engine_id: "client-a", _version: "test" },
        _modules: [
          {
            _name: "xui",
            _objects: [
              {
                _id: "xdeck",
                _type: "view-skill",
                _category: "collection-presentation",
              },
            ],
          },
        ],
      },
    },
  });

  const exact = await (module as any)._get_runtime_skills({
    _params: {
      _app_id: "scoped-runtime-a",
      _env: "default",
      _mode: "runtime",
    },
  });
  assert.equal(exact._ok, true, JSON.stringify(exact));
  assert.equal(exact._result._found, true);
  assert.equal(exact._result._skills._modules[0]._objects[0]._id, "xdeck");

  const other = await (module as any)._get_runtime_skills({
    _params: {
      _app_id: "scoped-runtime-b",
      _env: "default",
      _mode: "runtime",
    },
  });
  assert.equal(other._ok, true, JSON.stringify(other));
  assert.equal(other._result._found, false);
  assert.equal(other._result._skills, null);
}

async function assert_explicit_object_visibility_apply_contract(): Promise<void> {
  const view = dashboard_visibility_test_view();
  const applied = await apply_view_edit_for_visibility_test({
    view,
    params: {
      _app_id: "visibility-plan-test",
      _env: "default",
      _view_id: "main",
      _edit_action: "hide-object",
      _target_id: "dashboard-overview-section",
    },
  });
  assert.equal(applied.result._ok, true);
  assert.equal(applied.result._changed, undefined);
  assert.equal(find_json_object_by_id(applied.persisted_view, "dashboard-overview-section")?._visible, false);
  assert.equal(find_json_object_by_id(applied.persisted_view, "dashboard-overview-section")?.style, "display:none");
  assert.ok(find_json_object_by_id(applied.persisted_view, "dashboard-shell"));
  assert.ok(find_json_object_by_id(applied.persisted_view, "dashboard-sidebar"));
  assert.ok(find_json_object_by_id(applied.persisted_view, "dashboard-toolbar"));
  assert.ok(find_json_object_by_id(applied.persisted_view, "dashboard-theme-selector"));
  assert.ok(find_json_object_by_id(applied.persisted_view, "dashboard-main-scroll-area"));
  assert.equal(
    applied.commands.some((cmd) => cmd?._module === "xai" && cmd?._op === "generate"),
    false,
  );

  const idempotent = await apply_view_edit_for_visibility_test({
    view: dashboard_visibility_test_view(["dashboard-overview-section"]),
    params: {
      _app_id: "visibility-plan-test",
      _env: "default",
      _view_id: "main",
      _edit_action: "hide-object",
      _target_id: "dashboard-overview-section",
    },
  });
  assert.equal(idempotent.result._ok, true);
  assert.equal(idempotent.result._already_completed, true);
  assert.equal(idempotent.result._changed, false);
  assert.equal(
    idempotent.commands.some((cmd) => cmd?._module === "server-xvm" && cmd?._op === "push_update"),
    false,
  );
}

async function assert_apply_view_edit_root_guard_contract(): Promise<void> {
  const result = await apply_view_edit_for_visibility_test({
    view: starter_dashboard_view(),
    params: {
      _app_id: "root-guard-test",
      _env: "default",
      _view_id: "main",
      _edit_action: "replace-object",
      _target_id: "main",
      _target_type: "view",
      _object_value: starter_dashboard_view({ adapted: true }),
    },
  });
  assert.equal(result.result._ok, false);
  assert.equal(JSON.stringify(result.result).includes("target_is_root"), true);
  assert.equal(
    result.commands.some((cmd) => cmd?._module === "server-xvm" && cmd?._op === "push_update"),
    false,
  );
}

function primary_presentation_round_trip_view(type: "table" | "xgallery" | "xdeck" = "table"): any {
  const collection =
    type === "table"
      ? {
        _id: "starter-adaptation-primary-table",
        _type: "table",
        _entity: "pot",
        _entity_id: "pot",
        _data_source: "pot.records",
        _rows: "pot.records",
        _columns: [
          { _key: "name", _label: "Name" },
          { _key: "last-watered-at", _label: "Last Watered At" },
        ],
        _empty_text: "No pots yet.",
      }
      : type === "xdeck"
        ? {
          _id: "starter-adaptation-primary-table",
          _type: "xdeck",
          _entity: "pot",
          _entity_id: "pot",
          _records: "pot.records",
          _card: { _title: "$row.name" },
          _empty_text: "No pots yet.",
        }
        : {
          _id: "starter-adaptation-primary-table",
          _type: "xgallery",
          _entity: "pot",
          _entity_id: "pot",
          _data_source: "pot.records",
          _items: "pot.records",
          _item: { _title: "$row.name" },
          _empty_text: "No pots yet.",
        };
  return {
    _id: "main",
    _type: "view",
    _children: [
      {
        _id: "primary-shell",
        _type: "section",
        _children: [
          {
            _id: "starter-adaptation-primary-experience",
            _type: "section",
            _children: [
              collection,
              {
                _id: "starter-adaptation-primary-actions",
                _type: "div",
                _children: [
                  { _id: "add-pot-action", _type: "button", _text: "Add Pot" },
                  { _id: "edit-pot-action", _type: "button", _text: "Edit Pot" },
                  { _id: "delete-pot-action", _type: "button", _text: "Delete Pot" },
                  { _id: "water-pot-action", _type: "button", _text: "Water Pot" },
                ],
              },
            ],
          },
        ],
      },
    ],
  };
}

async function assert_primary_presentation_replace_object_round_trip_apply_contract(): Promise<void> {
  const table_view = primary_presentation_round_trip_view("table");
  const table_to_gallery = await apply_view_edit_for_visibility_test({
    view: table_view,
    params: {
      _app_id: "primary-presentation-round-trip-test",
      _env: "default",
      _view_id: "main",
      _target_id: "starter-adaptation-primary-table",
      _target_type: "table",
      _edit_action: "replace-object",
      _primary_experience_presentation_change: true,
      _runtime_xui_types: ["xgallery"],
      _object_value: {
        _id: "starter-adaptation-primary-table",
        _type: "xgallery",
        _entity: "pot",
        _entity_id: "pot",
        _data_source: "pot.records",
        _items: "pot.records",
        _item: { _title: "$row.name" },
        _empty_text: "No pots yet.",
      },
    },
  });
  assert.equal(table_to_gallery.result._ok, true, JSON.stringify(table_to_gallery.result));
  assert.equal(
    find_json_object_by_id(table_to_gallery.persisted_view, "starter-adaptation-primary-table")?._type,
    "xgallery",
  );
  assert.equal(
    find_json_object_by_id(table_to_gallery.persisted_view, "starter-adaptation-primary-table")?._data_source,
    "pot.records",
  );

  const gallery_to_table = await apply_view_edit_for_visibility_test({
    view: table_to_gallery.persisted_view,
    params: {
      _app_id: "primary-presentation-round-trip-test",
      _env: "default",
      _view_id: "main",
      _target_id: "starter-adaptation-primary-table",
      _target_type: "xgallery",
      _edit_action: "replace-object",
      _primary_experience_presentation_change: true,
      _runtime_xui_types: ["xgallery"],
      _object_value: {
        _id: "starter-adaptation-primary-table",
        _type: "table",
        _entity: "pot",
        _entity_id: "pot",
        _data_source: "pot.records",
        _rows: "pot.records",
        _columns: [
          { _key: "name", _label: "Name" },
          { _key: "last-watered-at", _label: "Last Watered At" },
        ],
        _empty_text: "No pots yet.",
      },
    },
  });
  assert.equal(gallery_to_table.result._ok, true, JSON.stringify(gallery_to_table.result));
  const restored_table =
    find_json_object_by_id(gallery_to_table.persisted_view, "starter-adaptation-primary-table");
  assert.equal(restored_table?._type, "table");
  assert.equal(restored_table?._data_source, "pot.records");
  assert.equal(restored_table?._rows, "pot.records");
  assert.ok(find_json_object_by_id(gallery_to_table.persisted_view, "add-pot-action"));
  assert.ok(find_json_object_by_id(gallery_to_table.persisted_view, "edit-pot-action"));
  assert.ok(find_json_object_by_id(gallery_to_table.persisted_view, "delete-pot-action"));
  assert.ok(find_json_object_by_id(gallery_to_table.persisted_view, "water-pot-action"));

  const fake_registered_component = await apply_view_edit_for_visibility_test({
    view: table_view,
    params: {
      _app_id: "primary-presentation-fake-component-test",
      _env: "default",
      _view_id: "main",
      _target_id: "starter-adaptation-primary-table",
      _target_type: "table",
      _edit_action: "replace-object",
      _primary_experience_presentation_change: true,
      _runtime_xui_types: ["xdeck"],
      _object_value: {
        _id: "starter-adaptation-primary-table",
        _type: "xdeck",
        _entity: "pot",
        _entity_id: "pot",
        _records: "pot.records",
        _card: { _title: "$row.name" },
      },
    },
  });
  assert.equal(fake_registered_component.result._ok, true, JSON.stringify(fake_registered_component.result));
  assert.equal(
    find_json_object_by_id(fake_registered_component.persisted_view, "starter-adaptation-primary-table")?._type,
    "xdeck",
  );

  const add_summary_above_gallery = await apply_view_edit_for_visibility_test({
    view: primary_presentation_round_trip_view("xgallery"),
    params: {
      _app_id: "primary-complementary-add-child-test",
      _env: "default",
      _view_id: "main",
      _target_id: "starter-adaptation-primary-experience",
      _target_type: "section",
      _edit_action: "add-child",
      _location: "before",
      _anchor_id: "starter-adaptation-primary-table",
      _primary_experience_complementary_component: true,
      _runtime_xui_types: ["xgallery", "xstats"],
      _child: {
        _id: "starter-adaptation-primary-xstats",
        _type: "xstats",
        _entity: "pot",
        _entity_id: "pot",
        _data_source: "pot.records",
        _items: [
          {
            _id: "total-pots",
            _title: "Total Pots",
            _aggregate: "count",
          },
        ],
      },
    },
  });
  assert.equal(add_summary_above_gallery.result._ok, true, JSON.stringify(add_summary_above_gallery.result));
  const primary_children =
    find_json_object_by_id(add_summary_above_gallery.persisted_view, "starter-adaptation-primary-experience")?._children;
  assert.equal(primary_children?.[0]?._type, "xstats");
  assert.equal(primary_children?.[1]?._type, "xgallery");
  assert.equal(primary_children?.[1]?._data_source, "pot.records");
  assert.ok(find_json_object_by_id(add_summary_above_gallery.persisted_view, "add-pot-action"));
  assert.ok(find_json_object_by_id(add_summary_above_gallery.persisted_view, "edit-pot-action"));
  assert.ok(find_json_object_by_id(add_summary_above_gallery.persisted_view, "delete-pot-action"));
  assert.ok(find_json_object_by_id(add_summary_above_gallery.persisted_view, "water-pot-action"));

  const gallery_with_summary = primary_presentation_round_trip_view("xgallery");
  find_json_object_by_id(gallery_with_summary, "starter-adaptation-primary-experience")._children.unshift({
    _id: "starter-adaptation-primary-xstats",
    _type: "xstats",
    _data_source: "pot.records",
    _items: [{ _id: "total-pots", _title: "Total Pots", _aggregate: "count" }],
  });
  const embed_view_reference = await apply_view_edit_for_visibility_test({
    view: gallery_with_summary,
    params: {
      _app_id: "view-reference-apply-test",
      _env: "default",
      _view_id: "main",
      _target_id: "starter-adaptation-primary-experience",
      _target_type: "section",
      _edit_action: "add-child",
      _location: "bottom",
      _runtime_xui_types: ["xgallery", "xstats", "xvm-view"],
      _child: {
        _id: "embedded-pot-list-view",
        _type: "xvm-view",
        _view_id: "pot-list",
      },
    },
  });
  assert.equal(embed_view_reference.result._ok, true, JSON.stringify(embed_view_reference.result));
  assert.ok(find_json_object_by_id(embed_view_reference.persisted_view, "starter-adaptation-primary-xstats"));
  assert.equal(
    find_json_object_by_id(embed_view_reference.persisted_view, "starter-adaptation-primary-table")?._type,
    "xgallery",
  );
  assert.equal(
    find_json_object_by_id(embed_view_reference.persisted_view, "starter-adaptation-primary-table")?._data_source,
    "pot.records",
  );
  assert.ok(find_json_object_by_id(embed_view_reference.persisted_view, "add-pot-action"));
  assert.ok(find_json_object_by_id(embed_view_reference.persisted_view, "edit-pot-action"));
  assert.ok(find_json_object_by_id(embed_view_reference.persisted_view, "delete-pot-action"));
  assert.ok(find_json_object_by_id(embed_view_reference.persisted_view, "water-pot-action"));
  assert.equal(find_json_object_by_id(embed_view_reference.persisted_view, "embedded-pot-list-view")?._type, "xvm-view");
  assert.equal(find_json_object_by_id(embed_view_reference.persisted_view, "embedded-pot-list-view")?._view_id, "pot-list");

  const add_timeline_below_gallery = await apply_view_edit_for_visibility_test({
    view: gallery_with_summary,
    params: {
      _app_id: "primary-complementary-timeline-add-child-test",
      _env: "default",
      _view_id: "main",
      _target_id: "starter-adaptation-primary-experience",
      _target_type: "section",
      _edit_action: "add-child",
      _location: "after",
      _anchor_id: "starter-adaptation-primary-table",
      _primary_experience_complementary_component: true,
      _runtime_xui_types: ["xgallery", "xstats", "xtimeline"],
      _child: {
        _id: "starter-adaptation-primary-xtimeline",
        _type: "xtimeline",
        _entity: "pot",
        _entity_id: "pot",
        _data_source: "pot.records",
        _items: "pot.records",
        _date_field: "last-watered-at",
        _item: { _title: "$row.name", _subtitle: "$row.last-watered-at" },
      },
    },
  });
  assert.equal(add_timeline_below_gallery.result._ok, true, JSON.stringify(add_timeline_below_gallery.result));
  const timeline_primary_children =
    find_json_object_by_id(add_timeline_below_gallery.persisted_view, "starter-adaptation-primary-experience")?._children;
  assert.equal(timeline_primary_children?.[0]?._type, "xstats");
  assert.equal(timeline_primary_children?.[1]?._type, "xgallery");
  assert.equal(timeline_primary_children?.[1]?._data_source, "pot.records");
  assert.equal(timeline_primary_children?.[2]?._type, "xtimeline");
  assert.equal(timeline_primary_children?.[2]?._data_source, "pot.records");
  assert.equal(timeline_primary_children?.[2]?._date_field, "last-watered-at");
  assert.ok(find_json_object_by_id(add_timeline_below_gallery.persisted_view, "add-pot-action"));
  assert.ok(find_json_object_by_id(add_timeline_below_gallery.persisted_view, "edit-pot-action"));
  assert.ok(find_json_object_by_id(add_timeline_below_gallery.persisted_view, "delete-pot-action"));
  assert.ok(find_json_object_by_id(add_timeline_below_gallery.persisted_view, "water-pot-action"));

  const unsupported_replacement = await apply_view_edit_for_visibility_test({
    view: table_view,
    params: {
      _app_id: "primary-presentation-unsupported-component-test",
      _env: "default",
      _view_id: "main",
      _target_id: "starter-adaptation-primary-table",
      _target_type: "table",
      _edit_action: "replace-object",
      _primary_experience_presentation_change: true,
      _object_value: {
        _id: "starter-adaptation-primary-table",
        _type: "unknown-presentation",
      },
    },
  });
  assert.equal(unsupported_replacement.result._ok, false);
  assert.equal(unsupported_replacement.result._error?._code, XVIBE_UNSUPPORTED_XUI_TYPE);
  assert.equal(unsupported_replacement.persisted_view, undefined);

  const generic_type_mismatch = await apply_view_edit_for_visibility_test({
    view: primary_presentation_round_trip_view("xgallery"),
    params: {
      _app_id: "generic-replace-type-mismatch-test",
      _env: "default",
      _view_id: "main",
      _target_id: "starter-adaptation-primary-table",
      _target_type: "xgallery",
      _edit_action: "replace-object",
      _runtime_xui_types: ["xgallery"],
      _object_value: {
        _id: "starter-adaptation-primary-table",
        _type: "table",
        _data_source: "pot.records",
      },
    },
  });
  assert.equal(generic_type_mismatch.result._ok, false);
  assert.equal(generic_type_mismatch.result._reason, "object_type_mismatch");
  assert.equal(generic_type_mismatch.persisted_view, undefined);

  const set_property_type_mismatch = await apply_view_edit_for_visibility_test({
    view: primary_presentation_round_trip_view("xgallery"),
    params: {
      _app_id: "type-sensitive-edit-mismatch-test",
      _env: "default",
      _view_id: "main",
      _target_id: "starter-adaptation-primary-table",
      _target_type: "table",
      _edit_action: "set-property",
      _property_name: "_empty_text",
      _property_value: "No records.",
      _runtime_xui_types: ["xgallery"],
    },
  });
  assert.equal(set_property_type_mismatch.result._ok, false);
  assert.equal(set_property_type_mismatch.persisted_view, undefined);
}

async function assert_nested_structured_view_edit_contract(): Promise<void> {
  const view = {
    _id: "main",
    _type: "view",
    _children: [
      {
        _id: "compound-1",
        _type: "compound-card",
        _text: "Owner text",
        _title: {
          _text: "Before",
          _role: "heading",
        },
        _actions: [
          {
            _id: "primary-action",
            _text: "Go",
            _role: "primary",
          },
          {
            _text: "Stay",
          },
        ],
        _title_style: {
          color: "#111827",
          "font-size": "18px",
        },
        _summary_style: {
          color: "#334155",
        },
      },
    ],
  };

  const nested_title = await apply_view_edit_for_visibility_test({
    view,
    params: {
      _app_id: "nested-edit-test",
      _env: "default",
      _view_id: "main",
      _target_id: "compound-1",
      _target_type: "compound-card",
      _edit_action: "set-property",
      _property_path: "_title._text",
      _property_value: "Ready",
    },
  });
  assert.equal(nested_title.result._ok, true);
  assert.equal(find_json_object_by_id(nested_title.persisted_view, "compound-1")?._title?._text, "Ready");
  assert.equal(find_json_object_by_id(nested_title.persisted_view, "compound-1")?._title?._role, "heading");
  assert.equal(nested_title.result._mutation?._property_path, "_title._text");

  const nested_array_item = await apply_view_edit_for_visibility_test({
    view,
    params: {
      _app_id: "nested-array-edit-test",
      _env: "default",
      _view_id: "main",
      _target_id: "compound-1",
      _target_type: "compound-card",
      _edit_action: "set-property",
      _property_path: "_actions[0]._text",
      _property_value: "Launch",
    },
  });
  assert.equal(nested_array_item.result._ok, true);
  assert.equal(find_json_object_by_id(nested_array_item.persisted_view, "compound-1")?._actions?.[0]?._text, "Launch");
  assert.equal(find_json_object_by_id(nested_array_item.persisted_view, "compound-1")?._actions?.[1]?._text, "Stay");

  const nested_style = await apply_view_edit_for_visibility_test({
    view,
    params: {
      _app_id: "nested-style-edit-test",
      _env: "default",
      _view_id: "main",
      _target_id: "compound-1",
      _target_type: "compound-card",
      _edit_action: "set-style",
      _style_object_path: "_title_style",
      _style_property: "font-weight",
      _style_value: "700",
    },
  });
  assert.equal(nested_style.result._ok, true);
  assert.deepEqual(find_json_object_by_id(nested_style.persisted_view, "compound-1")?._title_style, {
    color: "#111827",
    "font-size": "18px",
    "font-weight": "700",
  });
  assert.deepEqual(find_json_object_by_id(nested_style.persisted_view, "compound-1")?._summary_style, {
    color: "#334155",
  });
  assert.equal(nested_style.result._mutation?._style_object_path, "_title_style");

  const semantic_style_view = {
    _id: "main",
    _type: "view",
    _children: [
      {
        _id: "xgallery",
        _type: "xgallery",
        _item: {
          _title: "$row.name",
          _styles: {
            _image: {
              _style: {
                width: "120px",
              },
            },
          },
        },
      },
    ],
  };

  const create_missing_styles = await apply_view_edit_for_visibility_test({
    view: semantic_style_view,
    params: {
      _app_id: "semantic-style-create-test",
      _env: "default",
      _view_id: "main",
      _target_id: "xgallery",
      _target_type: "xgallery",
      _edit_action: "set-style",
      _style_object_path: "_item._styles._title._style",
      _style_property: "font-size",
      _style_value: "24px",
    },
  });
  assert.equal(create_missing_styles.result._ok, true);
  const created_gallery = find_json_object_by_id(create_missing_styles.persisted_view, "xgallery");
  assert.equal(created_gallery?._item?._title, "$row.name");
  assert.deepEqual(created_gallery?._item?._styles?._title?._style, {
    "font-size": "24px",
  });
  assert.deepEqual(created_gallery?._item?._styles?._image?._style, {
    width: "120px",
  });

  const merge_missing_styles = await apply_view_edit_for_visibility_test({
    view: create_missing_styles.persisted_view,
    params: {
      _app_id: "semantic-style-merge-test",
      _env: "default",
      _view_id: "main",
      _target_id: "xgallery",
      _target_type: "xgallery",
      _edit_action: "set-style",
      _style_object_path: "_item._styles._title._style",
      _style_property: "font-weight",
      _style_value: "600",
    },
  });
  assert.equal(merge_missing_styles.result._ok, true);
  assert.deepEqual(find_json_object_by_id(merge_missing_styles.persisted_view, "xgallery")?._item?._styles?._title?._style, {
    "font-size": "24px",
    "font-weight": "600",
  });
  assert.equal(find_json_object_by_id(merge_missing_styles.persisted_view, "xgallery")?._item?._title, "$row.name");
  assert.deepEqual(find_json_object_by_id(merge_missing_styles.persisted_view, "xgallery")?._item?._styles?._image?._style, {
    width: "120px",
  });

  const create_missing_surface = await apply_view_edit_for_visibility_test({
    view: {
      _id: "main",
      _type: "view",
      _children: [
        {
          _id: "xgallery",
          _type: "xgallery",
          _item: {
            _title: "$row.name",
            _styles: {},
          },
        },
      ],
    },
    params: {
      _app_id: "semantic-style-surface-create-test",
      _env: "default",
      _view_id: "main",
      _target_id: "xgallery",
      _target_type: "xgallery",
      _edit_action: "set-style",
      _style_object_path: "_item._styles._title._style",
      _style_property: "font-size",
      _style_value: "24px",
    },
  });
  assert.equal(create_missing_surface.result._ok, true);
  assert.deepEqual(find_json_object_by_id(create_missing_surface.persisted_view, "xgallery")?._item?._styles?._title?._style, {
    "font-size": "24px",
  });

  const create_missing_final_style = await apply_view_edit_for_visibility_test({
    view: {
      _id: "main",
      _type: "view",
      _children: [
        {
          _id: "xgallery",
          _type: "xgallery",
          _item: {
            _title: "$row.name",
            _styles: {
              _title: {},
            },
          },
        },
      ],
    },
    params: {
      _app_id: "semantic-style-final-create-test",
      _env: "default",
      _view_id: "main",
      _target_id: "xgallery",
      _target_type: "xgallery",
      _edit_action: "set-style",
      _style_object_path: "_item._styles._title._style",
      _style_property: "font-size",
      _style_value: "24px",
    },
  });
  assert.equal(create_missing_final_style.result._ok, true);
  assert.deepEqual(find_json_object_by_id(create_missing_final_style.persisted_view, "xgallery")?._item?._styles?._title?._style, {
    "font-size": "24px",
  });

  const preserve_structured_slot_styles = await apply_view_edit_for_visibility_test({
    view: {
      _id: "main",
      _type: "view",
      _children: [
        {
          _id: "xgallery",
          _type: "xgallery",
          _item: {
            _title: "$row.name",
            _styles: {
              _item: {
                _style: {
                  display: "grid",
                },
              },
            },
          },
        },
      ],
    },
    params: {
      _app_id: "semantic-style-structured-slot-preserve-test",
      _env: "default",
      _view_id: "main",
      _target_id: "xgallery",
      _target_type: "xgallery",
      _edit_action: "set-style",
      _style_object_path: "_item._styles._title._style",
      _style_property: "font-size",
      _style_value: "24px",
    },
  });
  assert.equal(preserve_structured_slot_styles.result._ok, true);
  assert.deepEqual(find_json_object_by_id(preserve_structured_slot_styles.persisted_view, "xgallery")?._item?._styles?._item?._style, {
    display: "grid",
  });
  assert.deepEqual(find_json_object_by_id(preserve_structured_slot_styles.persisted_view, "xgallery")?._item?._styles?._title?._style, {
    "font-size": "24px",
  });

  const conflicting_primitive_parent = await apply_view_edit_for_visibility_test({
    view: {
      _id: "main",
      _type: "view",
      _children: [
        {
          _id: "xgallery",
          _type: "xgallery",
          _item: {
            _title: "$row.name",
            _styles: "invalid",
          },
        },
      ],
    },
    params: {
      _app_id: "semantic-style-conflict-test",
      _env: "default",
      _view_id: "main",
      _target_id: "xgallery",
      _target_type: "xgallery",
      _edit_action: "set-style",
      _style_object_path: "_item._styles._title._style",
      _style_property: "font-size",
      _style_value: "24px",
    },
  });
  assert.equal(conflicting_primitive_parent.result._ok, false);
  assert.equal(conflicting_primitive_parent.result._reason, "style_object_path_parent_not_object");
  assert.equal(conflicting_primitive_parent.persisted_view, undefined);

  const malformed_style_path = await apply_view_edit_for_visibility_test({
    view: semantic_style_view,
    params: {
      _app_id: "semantic-style-malformed-path-test",
      _env: "default",
      _view_id: "main",
      _target_id: "xgallery",
      _target_type: "xgallery",
      _edit_action: "set-style",
      _style_object_path: "_item.._styles._title._style",
      _style_property: "font-size",
      _style_value: "24px",
    },
  });
  assert.equal(malformed_style_path.result._ok, false);
  assert.equal(malformed_style_path.result._reason, "invalid_style_object_path");
  assert.equal(malformed_style_path.persisted_view, undefined);

  const prototype_style_path = await apply_view_edit_for_visibility_test({
    view: semantic_style_view,
    params: {
      _app_id: "semantic-style-prototype-path-test",
      _env: "default",
      _view_id: "main",
      _target_id: "xgallery",
      _target_type: "xgallery",
      _edit_action: "set-style",
      _style_object_path: "_item.__proto__._style",
      _style_property: "font-size",
      _style_value: "24px",
    },
  });
  assert.equal(prototype_style_path.result._ok, false);
  assert.equal(prototype_style_path.result._reason, "forbidden_style_object_path");
  assert.equal(({} as any)._style, undefined);
  assert.equal(prototype_style_path.persisted_view, undefined);

  const failed_partial_scaffold = await apply_view_edit_for_visibility_test({
    view: {
      _id: "main",
      _type: "view",
      _children: [
        {
          _id: "xgallery",
          _type: "xgallery",
          _item: {
            _title: "$row.name",
          },
        },
      ],
    },
    params: {
      _app_id: "semantic-style-no-partial-scaffold-test",
      _env: "default",
      _view_id: "main",
      _target_id: "xgallery",
      _target_type: "xgallery",
      _edit_action: "set-style",
      _style_object_path: "_item._styles._title._style.invalid[0]",
      _style_property: "font-size",
      _style_value: "24px",
    },
  });
  assert.equal(failed_partial_scaffold.result._ok, false);
  assert.equal(failed_partial_scaffold.result._reason, "style_object_path_array_index_out_of_range");
  assert.equal(failed_partial_scaffold.persisted_view, undefined);

  const remove_absent_nested_style = await apply_view_edit_for_visibility_test({
    view: {
      _id: "main",
      _type: "view",
      _children: [
        {
          _id: "xgallery",
          _type: "xgallery",
          _item: {
            _title: "$row.name",
          },
        },
      ],
    },
    params: {
      _app_id: "semantic-style-remove-absent-test",
      _env: "default",
      _view_id: "main",
      _target_id: "xgallery",
      _target_type: "xgallery",
      _edit_action: "remove-style",
      _style_object_path: "_item._styles._title._style",
      _style_property: "font-size",
    },
  });
  assert.equal(remove_absent_nested_style.result._ok, true);
  assert.deepEqual(find_json_object_by_id(remove_absent_nested_style.persisted_view, "xgallery")?._item, {
    _title: "$row.name",
  });

  const root_style = await apply_view_edit_for_visibility_test({
    view: {
      _id: "main",
      _type: "view",
      _children: [
        {
          _id: "plain-label",
          _type: "label",
          _text: "Plain",
          _style: {
            color: "#111827",
          },
        },
      ],
    },
    params: {
      _app_id: "root-style-unchanged-test",
      _env: "default",
      _view_id: "main",
      _target_id: "plain-label",
      _target_type: "label",
      _edit_action: "set-style",
      _style_property: "font-size",
      _style_value: "24px",
    },
  });
  assert.equal(root_style.result._ok, true);
  assert.deepEqual(find_json_object_by_id(root_style.persisted_view, "plain-label")?._style, {
    color: "#111827",
    "font-size": "24px",
  });

  const remove_nested_style = await apply_view_edit_for_visibility_test({
    view,
    params: {
      _app_id: "nested-remove-style-test",
      _env: "default",
      _view_id: "main",
      _target_id: "compound-1",
      _target_type: "compound-card",
      _edit_action: "remove-style",
      _style_object_path: "_title_style",
      _style_property: "color",
    },
  });
  assert.equal(remove_nested_style.result._ok, true);
  assert.deepEqual(find_json_object_by_id(remove_nested_style.persisted_view, "compound-1")?._title_style, {
    "font-size": "18px",
  });

  const invalid_path = await apply_view_edit_for_visibility_test({
    view,
    params: {
      _app_id: "nested-invalid-path-test",
      _env: "default",
      _view_id: "main",
      _target_id: "compound-1",
      _target_type: "compound-card",
      _edit_action: "set-property",
      _property_path: "_title.._text",
      _property_value: "Rejected",
    },
  });
  assert.equal(invalid_path.result._ok, false);
  assert.equal(invalid_path.result._reason, "invalid_property_path");

  const prototype_path = await apply_view_edit_for_visibility_test({
    view,
    params: {
      _app_id: "nested-prototype-path-test",
      _env: "default",
      _view_id: "main",
      _target_id: "compound-1",
      _target_type: "compound-card",
      _edit_action: "set-property",
      _property_path: "__proto__.polluted",
      _property_value: true,
    },
  });
  assert.equal(prototype_path.result._ok, false);
  assert.equal(prototype_path.result._reason, "forbidden_property_path");
  assert.equal(({} as any).polluted, undefined);

  const top_level = await apply_view_edit_for_visibility_test({
    view,
    params: {
      _app_id: "top-level-edit-test",
      _env: "default",
      _view_id: "main",
      _target_id: "compound-1",
      _target_type: "compound-card",
      _edit_action: "set-property",
      _property_name: "_text",
      _property_value: "Updated owner",
    },
  });
  assert.equal(top_level.result._ok, true);
  assert.equal(find_json_object_by_id(top_level.persisted_view, "compound-1")?._text, "Updated owner");
  assert.equal(top_level.result._mutation?._property_name, "_text");
  assert.equal(top_level.result._mutation?._property_path, undefined);
}

async function assert_structured_view_edit_v1_adapter_contract(): Promise<void> {
  const view = {
    _id: "main",
    _type: "view",
    _children: [
      {
        _id: "container",
        _type: "section",
        _children: [
          {
            _id: "item-a",
            _type: "label",
            _text: "A",
          },
          {
            _id: "item-b",
            _type: "label",
            _text: "B",
          },
        ],
      },
    ],
  };

  const set_styles = await apply_view_edit_for_visibility_test({
    view,
    params: {
      _app_id: "v1-set-styles-contract",
      _env: "default",
      _view_id: "main",
      _edit_action: "set-styles",
      _target_id: "item-a",
      _target_type: "label",
      _styles: {
        color: "#111827",
        fontWeight: "700",
      },
    },
  });
  assert.equal(set_styles.result._ok, true, JSON.stringify(set_styles.result));
  assert.equal(set_styles.result._mutation_action, "set-styles");
  assert.deepEqual(find_json_object_by_id(set_styles.persisted_view, "item-a")?._style, {
    color: "#111827",
    "font-weight": "700",
  });

  const moved = await apply_view_edit_for_visibility_test({
    view,
    params: {
      _app_id: "v1-move-object-contract",
      _env: "default",
      _view_id: "main",
      _edit_action: "move-object",
      _target_id: "item-a",
      _target_type: "label",
      _position: "after",
      _destination_id: "item-b",
      _destination_type: "label",
    },
  });
  assert.equal(moved.result._ok, true, JSON.stringify(moved.result));
  assert.equal(moved.result._mutation_action, "move-object");
  assert.equal(moved.result._moved_id, "item-a");
  assert.deepEqual(
    find_json_object_by_id(moved.persisted_view, "container")?._children.map((child: any) => child._id),
    ["item-b", "item-a"],
  );

  const removed = await apply_view_edit_for_visibility_test({
    view,
    params: {
      _app_id: "v1-remove-object-contract",
      _env: "default",
      _view_id: "main",
      _edit_action: "remove-object",
      _target_id: "item-b",
      _target_type: "label",
    },
  });
  assert.equal(removed.result._ok, true, JSON.stringify(removed.result));
  assert.equal(removed.result._mutation_action, "remove-object");
  assert.equal(find_json_object_by_id(removed.persisted_view, "item-b"), null);

  const target_not_found = await apply_view_edit_for_visibility_test({
    view,
    params: {
      _app_id: "v1-target-not-found-contract",
      _env: "default",
      _view_id: "main",
      _edit_action: "set-property",
      _target_id: "missing-label",
      _target_type: "label",
      _property_name: "_text",
      _property_value: "Missing",
    },
  });
  assert.equal(target_not_found.result._ok, false);
  assert.equal(target_not_found.result._reason, "target_not_found");
  assert.equal(target_not_found.persisted_view, undefined);

  const malformed_child = await apply_view_edit_for_visibility_test({
    view,
    params: {
      _app_id: "v1-malformed-add-child-contract",
      _env: "default",
      _view_id: "main",
      _edit_action: "add-child",
      _target_id: "main",
      _target_type: "view",
      _child: "not-an-object",
    },
  });
  assert.equal(malformed_child.result._ok, false);
  assert.equal(malformed_child.result._error?._code, "E_XVIBE_APPLY_VIEW_EDIT_INVALID_REQUEST");
  assert.equal(malformed_child.result._error?._details?._reason, "malformed_edit_request");
  assert.equal(malformed_child.persisted_view, undefined);
}

function shopping_list_dashboard_alias_view(): any {
  return {
    _artifact_type: "view",
    _contract_version: 1,
    _view: {
      _id: "main",
      _type: "view",
      _children: [
        {
          _id: "shopping-dashboard",
          _type: "dashboard-section",
          _children: [
            {
              _id: "shopping-summary",
              _type: "summary-area",
              _items: ["Milk", "Eggs", "Bread"],
            },
            {
              _id: "shopping-actions",
              _type: "dashboard-actions",
              _actions: [
                {
                  _id: "add-shopping-item",
                  _label: "Add item",
                },
                {
                  _id: "view-shopping-items",
                  _label: "View items",
                },
              ],
            },
          ],
        },
      ],
    },
  };
}

async function assert_mutation_plan_deterministic_skips_llm_fallback(): Promise<void> {
  const module = new XVibeModule();
  let xai_calls = 0;
  const original_execute = (_x as any).execute;
  const original_get_skills = (_x as any).getSkills;
  try {
    (_x as any).getSkills = () => xvibe_acceptance_runtime_skills();
    (_x as any).execute = async (cmd: any) => {
      if (cmd?._module === "xai" && cmd?._op === "generate") {
        xai_calls += 1;
      }
      return { _ok: true, _result: {} };
    };

    const plan = mutation_plan_fallback_plan({
      _id: "set-title",
      _title: "Set title",
      _status: "planned",
      _resolution_state: "deterministic",
      _primitive: {
        _module: "xvibe",
        _op: "apply-view-edit",
        _params: {
          _app_id: "fallback-test",
          _env: "default",
          _view_id: "main",
          _edit_action: "set-property",
          _target_id: "title",
          _target_type: "label",
          _property_name: "_text",
          _property_value: "Updated title",
        },
      },
    });
    const result = await (module as any).resolve_mutation_plan_generation_fallback({
      _message: "Change the title",
      _runtime_context: {
        _app_id: "fallback-test",
        _env: "default",
        _active_view_id: "main",
      },
      _intent: mutation_plan_fallback_intent(plan),
    });

    assert.equal(xai_calls, 0);
    assert.equal(result._artifact_request._can_apply, true);
    assert.equal(result._artifact_request._steps[0]._resolution_state, "deterministic");
  } finally {
    (_x as any).execute = original_execute;
    (_x as any).getSkills = original_get_skills;
  }
}

async function resolve_mutation_plan_fallback_for_test(input: {
  _message: string;
  _generated_view: any | ((input: { _prompt: string; _call_index: number }) => any);
  _steps?: any[];
  _views?: Record<string, any>;
  _app_shell?: any;
  _project_memory?: any;
}): Promise<{ _result: any; _commands: any[]; _prompts: string[] }> {
  const module = new XVibeModule();
  const commands: any[] = [];
  const prompts: string[] = [];
  const current_view = {
    _id: "main",
    _type: "view",
    _children: [
      {
        _id: "starter-title",
        _type: "label",
        _text: "Generic dashboard starter",
      },
    ],
  };
  const views = input._views ?? {
    main: current_view,
  };
  const app_shell = input._app_shell ?? {
    _id: "fallback-test",
    _view_ids: ["main"],
    _flow_ids: [],
    _entity_ids: [],
    _meta: {
      _entry_view_id: "main",
    },
  };
  const memory = input._project_memory ?? {
    _version: 1,
    _stage: "building",
    _vision: "Build a project tracker",
    _goal: "Replace the starter with a project tracker.",
    _confirmed_initial_plan: {
      _goal: "Track project work.",
    },
    _current_focus: "Replace starter",
    _completed: [],
    _parking_lot: [],
    _decisions: [],
    _notes: [],
  };
  const original_execute = (_x as any).execute;
  const original_get_skills = (_x as any).getSkills;
  let xai_call_index = 0;
  try {
    (_x as any).getSkills = () => xvibe_acceptance_runtime_skills();
    (_x as any).execute = async (cmd: any) => {
      commands.push(cmd);
      if (cmd?._module === "server-xvm" && cmd?._op === "get_app") {
        return {
          _ok: true,
          _result: app_shell,
        };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "get_view") {
        const view_id = String(cmd._params?._view_id ?? "");
        const view = views[view_id];
        if (!view) {
          return {
            _ok: false,
            _error: {
              _code: "E_TEST_VIEW_NOT_FOUND",
              _message: `View ${view_id} not found`,
            },
          };
        }
        return {
          _ok: true,
          _result: {
            _view: view,
          },
        };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "get-project-memory") {
        return {
          _ok: true,
          _result: {
            _memory: memory,
          },
        };
      }
      if (cmd?._module === "xai" && cmd?._op === "generate") {
        xai_call_index += 1;
        const prompt = String(cmd._params?._prompt ?? "");
        prompts.push(prompt);
        const generated_view =
          typeof input._generated_view === "function"
            ? input._generated_view({
              _prompt: prompt,
              _call_index: xai_call_index,
            })
            : input._generated_view;
        return {
          _ok: true,
          _result: {
            _text: JSON.stringify(generated_view),
          },
        };
      }
      throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
    };

    const plan = input._steps
      ? mutation_plan_fallback_steps_plan(input._steps)
      : mutation_plan_fallback_plan({
        _id: "replace-starter-experience",
        _title: "Replace starter experience",
        _status: "unsupported",
        _resolution_state: "generation-required",
        _reason: "no_supported_primitive_mapping",
        _generation_request: {
          _artifact_type: "view",
          _operation: "replace",
          _view_id: "main",
        },
      });
    const result = await (module as any).resolve_mutation_plan_generation_fallback({
      _message: input._message,
      _runtime_context: {
        _app_id: "fallback-test",
        _env: "default",
        _active_view_id: "main",
        _project_memory: memory,
      },
      _intent: mutation_plan_fallback_intent(plan),
    });

    return {
      _result: result,
      _commands: commands,
      _prompts: prompts,
    };
  } finally {
    (_x as any).execute = original_execute;
    (_x as any).getSkills = original_get_skills;
  }
}

async function assert_mutation_plan_unsupported_view_generates_operation(): Promise<void> {
  const { _result, _commands } =
    await resolve_mutation_plan_fallback_for_test({
      _message: "Replace the starter with a project tracker experience",
      _generated_view: mutation_plan_fallback_view("Project Tracker"),
    });

  const plan = _result._artifact_request;
  const step = plan._steps[0];
  assert.equal(plan._can_apply, true);
  assert.equal(plan._unsupported_steps, 0);
  assert.equal(step._status, "planned");
  assert.equal(step._resolution_state, "generated");
  assert.equal(step._primitive._op, "apply-generated-operation");
  assert.equal(step._primitive._params._operation._kind, "view.replace");
  assert.equal(step._primitive._params._operation._artifact._view._id, "main");
  assert.equal(
    _commands.some((cmd) => cmd?._module === "server-xvm" && cmd?._op === "push_update"),
    false,
  );
}

async function assert_mutation_plan_coalesces_same_view_residuals(): Promise<void> {
  const { _result, _prompts } =
    await resolve_mutation_plan_fallback_for_test({
      _message: "Replace the generic dashboard with the confirmed Shopping List experience",
      _generated_view: mutation_plan_fallback_view("Shopping List"),
      _steps: [
        mutation_plan_generation_required_step("create-dashboard-section", "Create dashboard section", "main"),
        mutation_plan_generation_required_step("create-dashboard-summary", "Create summary area", "main"),
        mutation_plan_generation_required_step("create-dashboard-actions", "Create dashboard actions", "main"),
      ],
    });

  const plan = _result._artifact_request;
  const step = plan._steps[0];
  const operation = step._primitive._params._operation;
  assert.equal(_prompts.length, 1);
  assert.equal(plan._steps.length, 1);
  assert.equal(plan._estimated_mutations, 1);
  assert.equal(plan._executable_steps, 1);
  assert.equal(plan._unsupported_steps, 0);
  assert.equal(plan._can_apply, true);
  assert.equal(step._resolution_state, "generated");
  assert.equal(step._generation_request._coalesced_step_ids.length, 3);
  assert.equal(operation._type, "xvibe-generated-operation");
  assert.equal(operation._kind, "view.replace");
  assert.equal(operation._target._view_id, "main");
  assert.equal(operation._artifact._view._id, "main");
  assert.ok(_prompts[0].includes("Residual changes in this generation unit: 3"));
  assert.ok(_prompts[0].includes("Current target view JSON"));
  assert.ok(_prompts[0].includes("Generic dashboard starter"));
}

async function assert_mutation_plan_different_view_residuals_remain_separate(): Promise<void> {
  const { _result, _prompts } =
    await resolve_mutation_plan_fallback_for_test({
      _message: "Replace both starter views with focused workspaces",
      _generated_view: ({ _call_index }: any) =>
        _call_index === 1
          ? mutation_plan_fallback_view_for_id("main", "Main workspace")
          : mutation_plan_fallback_view_for_id("settings", "Settings workspace"),
      _views: {
        main: {
          _id: "main",
          _type: "view",
          _children: [{ _id: "main-title", _type: "label", _text: "Main starter" }],
        },
        settings: {
          _id: "settings",
          _type: "view",
          _children: [{ _id: "settings-title", _type: "label", _text: "Settings starter" }],
        },
      },
      _steps: [
        mutation_plan_generation_required_step("replace-main", "Replace main view", "main"),
        mutation_plan_generation_required_step("replace-settings", "Replace settings view", "settings"),
      ],
    });

  const plan = _result._artifact_request;
  assert.equal(_prompts.length, 2);
  assert.equal(plan._steps.length, 2);
  assert.equal(plan._executable_steps, 2);
  assert.equal(plan._can_apply, true);
  assert.equal(plan._steps[0]._primitive._params._operation._target._view_id, "main");
  assert.equal(plan._steps[1]._primitive._params._operation._target._view_id, "settings");
}

async function assert_mutation_plan_generated_view_id_mismatch_rejected(): Promise<void> {
  const { _result } =
    await resolve_mutation_plan_fallback_for_test({
      _message: "Replace the starter with a reports workspace",
      _generated_view: mutation_plan_fallback_view_for_id("wrong-view", "Reports"),
    });

  const plan = _result._artifact_request;
  const step = plan._steps[0];
  assert.equal(plan._can_apply, false);
  assert.equal(plan._unsupported_steps, 0);
  assert.equal(plan._validation_failed_steps, 1);
  assert.equal(step._status, "planned");
  assert.equal(step._resolution_state, "validation-failed");
  assert.equal(step._validation_reason, "generated_view_id_mismatch");
  assert.equal(step._validation_error._reason, "generated_view_id_mismatch");
  assert.equal(Object.prototype.hasOwnProperty.call(step._validation_error, "_invalid_property"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(step._validation_error, "_invalid_type"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(step._validation_error, "_invalid_reference"), false);
  assert.equal(step._primitive, undefined);
}

async function assert_mutation_plan_invalid_generation_repaired_successfully(): Promise<void> {
  const { _result, _commands, _prompts } =
    await resolve_mutation_plan_fallback_for_test({
      _message: "Replace the starter with a project tracker experience",
      _generated_view: ({ _call_index }: any) =>
        _call_index === 1
          ? {
            _artifact_type: "view",
            _contract_version: 1,
            _view: {
              _id: "main",
              _type: "view",
              _children: [
                {
                  _id: "bad-widget",
                  _type: "unsupported-widget",
                },
              ],
            },
          }
          : mutation_plan_fallback_view("Repaired Project Tracker"),
    });

  const plan = _result._artifact_request;
  const operation = plan._steps[0]._primitive._params._operation;
  assert.equal(plan._can_apply, true);
  assert.equal(plan._executable_steps, 1);
  assert.equal(plan._unsupported_steps, 0);
  assert.equal(plan._validation_failed_steps, 0);
  assert.equal(operation._kind, "view.replace");
  assert.equal(operation._artifact._view._id, "main");
  assert.equal(operation._artifact._view._children[0]._text, "Repaired Project Tracker");
  assert.equal(operation._validation._repair_attempt_count, 1);
  assert.equal(_prompts.length, 2);
  assert.ok(_prompts[1].includes("Repair Context:"));
  assert.ok(_prompts[1].includes("Current valid target view"));
  assert.ok(_prompts[1].includes("_allowed_xui_types"));
  assert.ok(_prompts[1].includes("_view._children[0] has unknown runtime _type 'unsupported-widget'"));
  assert.equal(
    _commands.some((cmd) => cmd?._module === "server-xvm" && cmd?._op === "push_update"),
    false,
  );
}

async function assert_mutation_plan_unsupported_type_repaired_to_allowed_type(): Promise<void> {
  const { _result } =
    await resolve_mutation_plan_fallback_for_test({
      _message: "Replace the starter with a simple workspace",
      _generated_view: ({ _call_index }: any) =>
        _call_index === 1
          ? {
            _artifact_type: "view",
            _contract_version: 1,
            _view: {
              _id: "main",
              _type: "view",
              _children: [
                {
                  _id: "summary",
                  _type: "summary-panel",
                },
              ],
            },
          }
          : {
            _artifact_type: "view",
            _contract_version: 1,
            _view: {
              _id: "main",
              _type: "view",
              _children: [
                {
                  _id: "summary",
                  _type: "card",
                  _children: [
                    {
                      _id: "summary-title",
                      _type: "label",
                      _text: "Simple workspace",
                    },
                  ],
                },
              ],
            },
          },
    });

  const plan = _result._artifact_request;
  assert.equal(plan._can_apply, true);
  assert.equal(plan._steps[0]._primitive._params._operation._artifact._view._children[0]._type, "card");
}

async function assert_mutation_plan_invalid_flow_reference_rejected_precisely(): Promise<void> {
  const { _result, _prompts } =
    await resolve_mutation_plan_fallback_for_test({
      _message: "Replace the starter and add a button that should trigger flow",
      _generated_view: {
        _artifact_type: "view",
        _contract_version: 1,
        _view: {
          _id: "main",
          _type: "view",
          _children: [
            {
              _id: "run-flow",
              _type: "button",
              _text: "Run flow",
              _flow: {
                _id: "missing_flow",
              },
            },
          ],
        },
      },
    });

  const plan = _result._artifact_request;
  const step = plan._steps[0];
  assert.equal(plan._can_apply, false);
  assert.equal(plan._unsupported_steps, 0);
  assert.equal(plan._validation_failed_steps, 1);
  assert.equal(step._resolution_state, "validation-failed");
  assert.equal(step._validation_error._details._repair_attempt_count, 2);
  assert.equal(step._validation_error._repair_attempt_count, 2);
  assert.equal(step._validation_error._object_path, "_view._children[0]");
  assert.equal(step._validation_error._invalid_reference, "missing_flow");
  assert.equal(Object.prototype.hasOwnProperty.call(step._validation_error, "_invalid_property"), false);
  assert.equal(typeof step._validation_error._generation_run_id, "string");
  assert.equal(step._validation_error._generation_run_id.startsWith("mutation-plan-fallback-"), true);
  assert.equal(_prompts.length, 3);
  assert.equal(
    step._validation_error._details._last_validation_diagnostics.some((diagnostic: any) =>
      diagnostic._code === "missing_flow_reference" &&
      diagnostic._invalid_reference === "missing_flow"
    ),
    true,
  );
}

async function assert_mutation_plan_shopping_list_dashboard_aliases_canonicalized(): Promise<void> {
  const module = new XVibeModule();
  const invalid_validation =
    (module as any).validate_generated_artifact({
      _prompt: "Replace the dashboard with a Shopping List experience",
      _artifact_type: "view",
      _artifact: shopping_list_dashboard_alias_view()._view,
      _runtime_skills: xvibe_acceptance_runtime_skills(),
      _strict_view_ids: true,
    });
  assert.equal(invalid_validation._ok, false);
  assert.deepEqual(
    invalid_validation._errors,
    [
      "_view._children[0] has unknown runtime _type 'dashboard-section'",
      "_view._children[0]._children[0] has unknown runtime _type 'summary-area'",
      "_view._children[0]._children[1] has unknown runtime _type 'dashboard-actions'",
    ],
  );

  const { _result, _prompts } =
    await resolve_mutation_plan_fallback_for_test({
      _message: "Replace the generic dashboard with the confirmed Shopping List experience",
      _generated_view: shopping_list_dashboard_alias_view(),
      _app_shell: {
        _id: "fallback-test",
        _view_ids: [
          "main",
          "shopping-item-table",
          "shopping-item-form",
        ],
        _flow_ids: [
          "create_shopping_item",
          "update_shopping_item",
          "delete_shopping_item",
          "list_shopping_items",
        ],
        _entity_ids: ["shopping_item"],
        _meta: {
          _entry_view_id: "main",
        },
      },
      _steps: [
        mutation_plan_generation_required_step("create-dashboard-section", "Create dashboard section", "main"),
        mutation_plan_generation_required_step("create-dashboard-summary", "Create summary area", "main"),
        mutation_plan_generation_required_step("create-dashboard-actions", "Create dashboard actions", "main"),
      ],
    });

  const plan = _result._artifact_request;
  const view = plan._steps[0]._primitive._params._operation._artifact._view;
  assert.equal(plan._can_apply, true);
  assert.equal(plan._steps.length, 1);
  assert.equal(plan._executable_steps, 1);
  assert.equal(plan._validation_failed_steps, 0);
  assert.equal(_prompts.length, 1);
  assert.equal(view._children[0]._type, "xsection");
  assert.equal(view._children[0]._children[0]._type, "grid");
  assert.equal(view._children[0]._children[1]._type, "toolbar");
  assert.equal(view._children[0]._children[1]._children[0]._type, "button");
}

async function assert_mutation_plan_malformed_root_view_repaired(): Promise<void> {
  const { _result, _prompts } =
    await resolve_mutation_plan_fallback_for_test({
      _message: "Replace the starter with a repaired root view",
      _generated_view: ({ _call_index }: any) =>
        _call_index === 1
          ? {
            _artifact_type: "view",
            _contract_version: 1,
            _view: {
              _type: "view",
              _children: [],
            },
          }
          : mutation_plan_fallback_view("Root repaired"),
    });

  const plan = _result._artifact_request;
  assert.equal(plan._can_apply, true);
  assert.equal(plan._steps[0]._primitive._params._operation._artifact._view._children[0]._text, "Root repaired");
  assert.equal(_prompts.some((prompt) => prompt.includes("Repair Context:")), true);
}

async function assert_mutation_plan_fallback_reuses_existing_crud_artifacts(): Promise<void> {
  const { _commands, _prompts } =
    await resolve_mutation_plan_fallback_for_test({
      _message: "Replace the starter with a task tracker using the existing task CRUD",
      _generated_view: mutation_plan_fallback_view("Task Tracker"),
      _app_shell: {
        _id: "fallback-test",
        _view_ids: ["main", "task-table", "task-form"],
        _flow_ids: ["create_task", "update_task", "delete_task"],
        _entity_ids: ["task"],
        _meta: {
          _entry_view_id: "main",
        },
      },
    });

  assert.equal(_prompts.length, 1);
  assert.ok(_prompts[0].includes("Reuse existing entities, flows, forms, tables, CRUD views"));
  assert.ok(_prompts[0].includes("task"));
  assert.ok(_prompts[0].includes("create_task"));
  assert.equal(
    _commands.some((cmd) =>
      cmd?._module === "server-xvm" &&
      (cmd?._op === "set_entity" || cmd?._op === "set_flow")
    ),
    false,
  );
}

async function assert_mutation_plan_invalid_generated_xui_rejected(): Promise<void> {
  const { _result, _prompts } =
    await resolve_mutation_plan_fallback_for_test({
      _message: "Replace the starter with a project tracker experience",
      _generated_view: {
        _artifact_type: "view",
        _contract_version: 1,
        _view: {
          _id: "main",
          _type: "view",
          _children: [
            {
              _id: "unsupported-widget",
              _type: "unsupported-widget",
            },
          ],
        },
      },
    });

  const plan = _result._artifact_request;
  const step = plan._steps[0];
  assert.equal(plan._can_apply, false);
  assert.equal(plan._unsupported_steps, 0);
  assert.equal(plan._validation_failed_steps, 1);
  assert.equal(step._status, "planned");
  assert.equal(step._resolution_state, "validation-failed");
  assert.equal(step._validation_reason, "unsupported_xui_type");
  assert.equal(_prompts.length, 3);
  assert.equal(step._validation_error._details._repair_attempt_count, 2);
  assert.equal(step._validation_error._repair_attempt_count, 2);
  assert.equal(step._validation_error._validator_code, "unsupported_xui_type");
  assert.equal(step._validation_error._object_path, "_view._children[0]");
  assert.equal(step._validation_error._invalid_type, "unsupported-widget");
  assert.equal(Object.prototype.hasOwnProperty.call(step._validation_error, "_invalid_property"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(step._validation_error, "_invalid_reference"), false);
  assert.equal(typeof step._validation_error._generation_run_id, "string");
  assert.equal(step._validation_error._generation_run_id.startsWith("mutation-plan-fallback-"), true);
  assert.equal(
    step._validation_error._details._last_validation_diagnostics.some((diagnostic: any) =>
      diagnostic._code === "unsupported_xui_type" &&
      diagnostic._invalid_type === "unsupported-widget"
    ),
    true,
  );
  assert.equal(step._primitive, undefined);
}

async function assert_mutation_plan_shopping_list_replacement_executable(): Promise<void> {
  const original_execute = (_x as any).execute;
  const original_get_module = (_x as any).getModule;
  let semantic_called = false;
  const memory = starter_adaptation_memory({
    app_label: "personal shopping list",
    entities: [{ _id: "shopping_item", _title: "Shopping Item", _fields: ["name", "quantity", "status"] }],
    views: [{ _id: "shopping_item-list", _title: "Shopping Item Management" }],
    flows: [
      { _id: "create-shopping_item", _title: "Create Shopping Item" },
      { _id: "update-shopping_item", _title: "Update Shopping Item" },
      { _id: "delete-shopping_item", _title: "Delete Shopping Item" },
    ],
    patterns: ["crud_or_record_management"],
    lifecycle_states: ["needed", "purchased"],
  });
  const runtime_assets = {
    ...starter_runtime_assets("dashboard"),
    _views: [{ _id: "main" }, { _id: "shopping_item-list" }, { _id: "create-shopping_item" }],
    _entities: [{ _id: "shopping_item" }],
    _flows: [
      { _id: "create-shopping_item" },
      { _id: "update-shopping_item" },
      { _id: "delete-shopping_item" },
    ],
  };
  const engine = new XVibeIntentEngine({
    _semantic_generate_json: async () => {
      semantic_called = true;
      throw new Error("semantic should not run");
    },
  });
  try {
    (_x as any).getModule = (name: string) => {
      if (name === "server-xvm") return { _work_folder: "/tmp/xvibe-primary-composition" };
      return typeof original_get_module === "function"
        ? original_get_module.call(_x, name)
        : undefined;
    };
    (_x as any).execute = async (cmd: any) => {
      if (cmd?._module === "server-xvm" && cmd?._op === "get-project-memory") {
        return { _ok: true, _result: { _memory: memory } };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "get_app") {
        return { _ok: true, _result: runtime_assets._app };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "list_views") {
        return { _ok: true, _result: { _views: runtime_assets._views } };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "list_flows") {
        return { _ok: true, _result: { _flows: runtime_assets._flows } };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "list_entities") {
        return { _ok: true, _result: { _entities: runtime_assets._entities } };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "get_view") {
        return { _ok: true, _result: { _view: starter_dashboard_view({ adapted: true }) } };
      }
      throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
    };

    const result = await engine.analyze({
      _message: "Embed existing Shopping Item management into dashboard-main-scroll",
      _runtime_context: {
        _app_id: "fallback-test",
        _env: "default",
      },
    });

    assert.equal(result._ok, true);
    assert.equal(result._processor, "PrimaryExperienceCompositionProcessor");
    assert.equal(semantic_called, false);
    assert.equal((result._intent?._artifact_request?._steps.length ?? 0) >= 1, true);
    assert.equal(result._intent?._artifact_request?._can_apply, true);
    assert.equal(result._intent?._actions[0]?._execution_payload?._op, "compose-primary-experience");
    assert.equal(
      result._intent?._artifact_request?._steps.some((step: any) =>
        step?._primitive?._params?._operation?._kind === "view.replace" ||
        step?._primitive?._params?._target_id === "main"
      ),
      false,
    );
    assert.equal(
      result._intent?._artifact_request?._primary_experience_composition?._runtime_dependencies?._entity_id,
      "shopping_item",
    );
  } finally {
    (_x as any).execute = original_execute;
    (_x as any).getModule = original_get_module;
  }
}

async function assert_mutation_plan_non_shopping_fallback_is_generic(): Promise<void> {
  const { _result } =
    await resolve_mutation_plan_fallback_for_test({
      _message: "Replace the generic starter with a personal budget tracker",
      _generated_view: mutation_plan_fallback_view("Budget Tracker"),
      _project_memory: {
        _version: 1,
        _stage: "building",
        _vision: "Build a budget tracker",
        _goal: "Track monthly spending.",
        _confirmed_initial_plan: {
          _goal: "Track budgets and spending categories.",
        },
        _current_focus: "Replace starter",
        _completed: [],
        _parking_lot: [],
        _decisions: [],
        _notes: [],
      },
    });

  const operation =
    _result._artifact_request._steps[0]._primitive._params._operation;
  assert.equal(operation._kind, "view.replace");
  assert.equal(operation._artifact._view._children[0]._text, "Budget Tracker");
}

async function assert_apply_generated_operation_validates_and_persists_view(): Promise<void> {
  const module = new XVibeModule();
  const commands: any[] = [];
  const original_execute = (_x as any).execute;
  const original_get_skills = (_x as any).getSkills;
  try {
    (_x as any).getSkills = () => xvibe_acceptance_runtime_skills();
    (_x as any).execute = async (cmd: any) => {
      commands.push(cmd);
      if (cmd?._module === "server-xvm" && cmd?._op === "get_view") {
        return {
          _ok: true,
          _result: {
            _view: {
              _id: "main",
              _type: "view",
              _children: [
                {
                  _id: "starter-title",
                  _type: "label",
                  _text: "Starter",
                },
              ],
            },
          },
        };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "get_app") {
        return {
          _ok: true,
          _result: {
            _view_ids: ["main"],
            _flow_ids: [],
            _entity_ids: [],
          },
        };
      }
      if (cmd?._module === "server-xvm" && cmd?._op === "push_update") {
        assert.equal(cmd._params._view._id, "main");
        return {
          _ok: true,
          _result: {
            _version: 2,
          },
        };
      }
      throw new Error(`Unexpected command ${cmd?._module}.${cmd?._op}`);
    };

    const result = await (module as any)._apply_generated_operation({
      _params: {
        _app_id: "fallback-test",
        _env: "default",
        _operation: {
          _type: "xvibe-generated-operation",
          _contract_version: 1,
          _id: "replace-main",
          _source_step_id: "replace-starter-experience",
          _kind: "view.replace",
          _target: {
            _app_id: "fallback-test",
            _env: "default",
            _view_id: "main",
          },
          _artifact: {
            _artifact_type: "view",
            _contract_version: 1,
            _view: mutation_plan_fallback_view("Persisted Tracker")._view,
          },
        },
      },
    });

    assert.equal(result._ok, true);
    assert.equal(result._result._operation, "view.replace");
    assert.equal(
      commands.some((cmd) => cmd?._module === "server-xvm" && cmd?._op === "push_update"),
      true,
    );
  } finally {
    (_x as any).execute = original_execute;
    (_x as any).getSkills = original_get_skills;
  }
}

async function main(): Promise<void> {
  await assert_operations_starter_creation_image_contract();
  await assert_xvibe_image_prompt_contract();
  assert_valid_manual_shopping_list_contract();
  assert_guide_action_resolution_matrix();
  assert_semantic_flow_action_resolution_matrix();
  await assert_plan_aware_crud_recommendation_matrix();
  await assert_conversation_intent_routing_arbitration();
  await assert_suggest_data_feature_operation_contract();
  await assert_crud_execution_persists_requested_schema_fields();
  await assert_data_feature_operation_contract();
  await assert_partial_crud_execution_refreshes_guide_progress();
  await assert_generated_crud_artifacts_follow_semantic_plan();
  await assert_guide_activation_lifecycle_boundary();
  await assert_guide_semantic_role_matching_matrix();
  await assert_resolved_guide_recommendation_acceptance();
  await assert_primary_experience_runtime_smoke_stage_selection();
  await assert_legacy_artifact_ready_guide_requires_primary_composition();
  await assert_semantic_flow_artifact_execution_and_retry();
  await assert_lifecycle_flow_request_normalization_matrix();
  await assert_confirmed_task_guide_entity_artifact_execution();
  await assert_intent_json_compatibility_normalization();
  await assert_mutation_plan_validation_diagnostic_conversation_append();
  await assert_intent_engine_invalid_mutation_plan_result_guard();
  await assert_explicit_object_visibility_mutation_planning();
  await assert_explicit_object_visibility_apply_contract();
  await assert_runtime_xui_types_preserve_package_palette_components();
  await assert_scoped_runtime_skills_are_read_without_latest_fallback();
  await assert_nested_structured_view_edit_contract();
  await assert_structured_view_edit_v1_adapter_contract();
  await assert_semantic_structured_view_edit_planning_v1();
  await assert_apply_view_edit_root_guard_contract();
  await assert_primary_presentation_replace_object_round_trip_apply_contract();
  await assert_starter_aware_guide_recommendation_matrix();
  await assert_starter_adaptation_completion_matrix();
  await assert_starter_adaptation_guide_runtime_verification();
  await assert_starter_runtime_metadata_nested_get_app();
  await assert_runtime_assets_on_disk_discovered_after_refresh();
  await assert_dashboard_starter_get_guide_nested_metadata_ordering();
  await assert_starter_adaptation_execution_planning_matrix();
  await assert_primary_experience_composition_planning_matrix();
  await assert_primary_experience_renderability_regressions();
  await assert_primary_experience_post_persist_rollback();
  await assert_materialize_confirmed_plan_acceptance();
  await assert_starter_adaptation_processor_deterministic_route();
  await assert_starter_adaptation_module_execution_contract();
  await assert_stale_starter_mutation_plan_direct_apply_rebuilds();
  await assert_starter_adaptation_atomic_failure_contracts();
  await assert_rebuilt_starter_plan_updates_same_conversation_card();
  await assert_mutation_plan_deterministic_skips_llm_fallback();
  await assert_mutation_plan_unsupported_view_generates_operation();
  await assert_mutation_plan_coalesces_same_view_residuals();
  await assert_mutation_plan_different_view_residuals_remain_separate();
  await assert_mutation_plan_generated_view_id_mismatch_rejected();
  await assert_mutation_plan_invalid_generation_repaired_successfully();
  await assert_mutation_plan_unsupported_type_repaired_to_allowed_type();
  await assert_mutation_plan_invalid_flow_reference_rejected_precisely();
  await assert_mutation_plan_shopping_list_dashboard_aliases_canonicalized();
  await assert_mutation_plan_malformed_root_view_repaired();
  await assert_mutation_plan_fallback_reuses_existing_crud_artifacts();
  await assert_mutation_plan_invalid_generated_xui_rejected();
  await assert_mutation_plan_shopping_list_replacement_executable();
  await assert_mutation_plan_non_shopping_fallback_is_generic();
  await assert_apply_generated_operation_validates_and_persists_view();
  await assert_planner_version_phase1_contracts();
  await assert_planner_version_survives_conversation_draft();
  await assert_end_planning_persists_manual_lifecycle_and_bypasses_planner_v2();
  await assert_planner_v2_semantic_interpreter_matrix();
  await assert_planner_v2_confirmation_and_generation_handoff();
  await assert_planner_v2_post_build_prompt_routing();
  await assert_runtime_debug_repair_processor_contract();
  await assert_planner_v2_tracker_generation_execution();
  assert_structural_validation_failures();
  await assert_shopping_list_pipeline_contract();
  await assert_task_list_pipeline_contract();
  await assert_archetype_prompt_matrix();
  await assert_initial_vision_fact_matrix();
  await assert_initial_semantic_trait_matrix();
  await assert_trait_adaptive_question_matrix();
  await assert_trait_list_tracker_synthesis_matrix();
  await assert_trait_confirmation_readiness_matrix();
  await assert_adaptive_question_matrix();
  await assert_ambiguous_custom_reclassification_matrix();
  await assert_progressive_answer_application_matrix();
  await assert_confirmation_readiness_matrix();
  await assert_semantic_generation_handoff_matrix();
  await assert_generated_shopping_app_acceptance();
  await assert_confirm_project_plan_persistence_gating();
  await assert_project_plan_confirmation_artifact_and_guide_resolution();
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
