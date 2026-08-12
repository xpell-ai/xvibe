import { _xu } from "@xpell/core";
import type {
  XVibeProjectMemory,
  XVibeRuntimeAssets,
} from "../XVibeTypes.js";
import {
  collectXuiTypeRegistry,
  repairKnownUnsupportedXuiCompositions,
  validateXuiObjectTreeTypes,
} from "../StructuredEditing/XUITypeRegistry.js";

export type XVibeStarterAdaptationStrategy =
  | "none"
  | "adapt-entry-dashboard";

export type XVibeStarterMetadata = {
  _starter_id: string;
  _starter_title: string;
  _entry_view_id: string;
  _primary_experience?: Record<string, any>;
  _preserve_object_ids: string[];
  _replaceable_object_ids: string[];
  _adaptation_targets: {
    _content_container_id: string;
    _title_object_ids: string[];
    _page_subtitle_object_ids: string[];
    _navigation_object_ids: string[];
    _toolbar_object_ids: string[];
    _primary_action_object_ids: string[];
    _search_control_object_ids: string[];
    _status_filter_object_ids: string[];
    _primary_content_object_ids: string[];
    _history_region_object_ids: string[];
    _theme_selector_object_ids: string[];
  };
  _adaptation_strategy: XVibeStarterAdaptationStrategy;
  _capabilities: string[];
  _keywords: string[];
  _archetypes: string[];
};

export type XVibeStarterPlanDelta = {
  _starter: XVibeStarterMetadata;
  _target_view_id: string;
  _app_label: string;
  _confirmed_semantic_plan: Record<string, any>;
  _reusable_object_ids: string[];
  _mismatched_generic_object_ids: string[];
  _obsolete_object_ids: string[];
  _missing_artifacts: {
    _entities: string[];
    _views: string[];
    _flows: string[];
  };
  _recommended_first_step?: {
    _title: string;
    _prompt: string;
  };
  _subsequent_steps: string[];
  _confidence: number;
  _source: "starter-metadata";
};

export type XVibeStarterAdaptationExecutionPlan =
  | {
    _ok: true;
    _status: "adapting";
    _starter_id: string;
    _target_view_id: string;
    _content_container_id: string;
    _mutation_plan: Record<string, any>;
    _operation: Record<string, any>;
    _operations: Record<string, any>[];
    _preserved_object_ids: string[];
    _removed_object_ids: string[];
    _added_object_ids: string[];
    _confirmed_semantic_plan: Record<string, any>;
    _recommended_additions: Record<string, any>[];
    _completion_criteria: Record<string, any>;
  }
  | {
    _ok: true;
    _status: "completed";
    _starter_id: string;
    _target_view_id: string;
    _preserved_object_ids: string[];
    _removed_object_ids: string[];
    _added_object_ids: string[];
    _completion: XVibeStarterAdaptationCompletion;
  }
  | {
    _ok: false;
    _status: "failed";
    _code: string;
    _stage: "metadata" | "validation" | "planning" | "verification";
    _message: string;
    _starter_id?: string;
    _target_view_id?: string;
    _preserved_object_ids?: string[];
    _missing_preserved_object_ids?: string[];
    _removed_object_ids?: string[];
    _added_object_ids?: string[];
    _details?: Record<string, any>;
  };

export type XVibePrimaryExperienceCompositionPlan =
  | {
    _ok: true;
    _status: "composing";
    _starter_id: string;
    _target_view_id: string;
    _content_container_id: string;
    _mutation_plan: Record<string, any>;
    _operation: Record<string, any>;
    _operations: Record<string, any>[];
    _primary_experience: Record<string, any>;
    _confirmed_semantic_plan: Record<string, any>;
    _runtime_dependencies: {
      _entity_id: string;
      _view_id: string;
      _create_view_id?: string;
      _flow_ids: string[];
    };
  }
  | {
    _ok: true;
    _status: "completed";
    _starter_id: string;
    _target_view_id: string;
    _content_container_id: string;
    _primary_experience_id: string;
  }
  | {
    _ok: false;
    _status: "waiting" | "failed";
    _code: string;
    _stage: "metadata" | "validation" | "planning";
    _message: string;
    _starter_id?: string;
    _target_view_id?: string;
    _content_container_id?: string;
    _recoverable?: boolean;
    _details?: Record<string, any>;
  };

export type XVibePrimaryExperienceOperationalCompletion =
  | {
    _complete: true;
    _reason: "operational";
    _target_view_id: string;
    _content_container_id: string;
    _entity_id: string;
    _view_id: string;
    _create_view_id?: string;
    _flow_ids: string[];
    _lifecycle_flow_ids: string[];
    _schema_field_ids: string[];
    _smoke_test?: {
      _status: "passed" | "unsupported";
      _reason?: string;
    };
  }
  | {
    _complete: false;
    _reason:
      | "entry_view_missing"
      | "primary_content_container_missing"
      | "starter_primary_content_not_adapted"
      | "primary_experience_missing"
      | "duplicate_primary_experience"
      | "primary_experience_not_renderable"
      | "runtime_view_missing"
      | "entity_binding_missing"
      | "view_reference_missing"
      | "create_view_reference_missing"
      | "primary_action_missing"
      | "primary_action_unbound"
      | "flow_reference_missing"
      | "required_crud_flow_missing"
      | "primary_table_binding_invalid"
      | "required_lifecycle_flow_missing"
      | "lifecycle_flow_unconnected"
      | "required_schema_field_missing"
      | "starter_placeholders_still_primary_experience"
      | "runtime_smoke_failed";
    _target_view_id: string;
    _content_container_id?: string;
    _entity_id?: string;
    _view_id?: string;
    _create_view_id?: string;
    _missing_entity_id?: string;
    _missing_view_id?: string;
    _missing_create_view_id?: string;
    _missing_flow_ids?: string[];
    _missing_schema_field_ids?: string[];
    _duplicate_primary_experience_count?: number;
    _missing_binding?: string;
    _smoke_test?: {
      _status: "failed";
      _stage: string;
      _message: string;
    };
  };

export type XVibeStarterAdaptationCompletion =
  | {
    _complete: true;
    _reason: "adapted";
    _target_view_id: string;
    _preserved_object_ids: string[];
    _repurposed_or_removed_object_ids: string[];
    _semantic_terms_found: string[];
  }
  | {
    _complete: false;
    _reason:
      | "starter_adaptation_not_required"
      | "entry_view_missing"
      | "preserved_object_missing"
      | "generic_content_still_present";
    _target_view_id: string;
    _missing_preserved_object_ids?: string[];
    _generic_object_ids?: string[];
  };

type XVibeSemanticPrimaryPattern =
  | "list_or_tracker"
  | "crud_or_record_management"
  | "workflow"
  | "scheduling"
  | "catalog_or_content"
  | "dashboard_or_monitoring";

type XVibeSemanticPrimaryLifecycle = {
  _field_id: string;
  _active_state: string;
  _completed_state: string;
  _states: string[];
};

type XVibeSemanticPrimaryAction = {
  _id: string;
  _kind: "add" | "edit" | "delete" | "lifecycle";
  _label: string;
  _flow_id: string;
  _entity_id: string;
  _view_id?: string;
};

type XVibeSemanticPrimaryExperiencePlan = {
  _pattern: XVibeSemanticPrimaryPattern;
  _entity: {
    _id: string;
    _title: string;
    _fields: Record<string, any>[];
  };
  _view: {
    _id: string;
    _title: string;
  };
  _lifecycle: XVibeSemanticPrimaryLifecycle;
  _actions: XVibeSemanticPrimaryAction[];
  _runtime_capabilities: string[];
};

type XVibePrimaryExperienceRenderabilityValidation = {
  _ok: boolean;
  _code?: string;
  _message?: string;
  _details?: Record<string, any>;
};

const PRIMARY_VISIBLE_RENDERABLE_XUI_TYPES = new Set([
  "table",
  "form",
  "button",
  "input",
  "select",
  "label",
  "section",
  "div",
  "aside",
  "nav",
  "header",
  "footer",
  "main",
  "article",
  "view",
  "xhtml",
  "p",
  "span",
  "h1",
  "h2",
  "h3",
]);

function node_is_xui_object(value: unknown): value is Record<string, any> {
  return _xu.is_plain_object(value) && typeof value._type === "string" && value._type.trim().length > 0;
}

function find_node_by_type(value: unknown, type: string, seen = new Set<unknown>()): Record<string, any> | undefined {
  if (value && typeof value === "object") {
    if (seen.has(value)) return undefined;
    seen.add(value);
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = find_node_by_type(item, type, seen);
      if (found) return found;
    }
    return undefined;
  }
  if (!_xu.is_plain_object(value)) return undefined;
  if (value._type === type) return value as Record<string, any>;
  const children = Array.isArray(value._children) ? value._children : [];
  for (const child of children) {
    const found = find_node_by_type(child, type, seen);
    if (found) return found;
  }
  return undefined;
}

function collect_xui_nodes(value: unknown, found: Record<string, any>[] = []): Record<string, any>[] {
  if (!node_is_xui_object(value)) return found;
  found.push(value);
  if (Array.isArray(value._children)) {
    for (const child of value._children) collect_xui_nodes(child, found);
  }
  return found;
}

function runtime_view_object_by_id(
  assets: Partial<XVibeRuntimeAssets> | null | undefined,
  view_id: string,
): Record<string, any> | undefined {
  const exact_view_id = read_string(view_id);
  if (!exact_view_id) return undefined;
  const current_view = assets?._current_view;
  if (_xu.is_plain_object(current_view) && read_string(current_view._id) === exact_view_id) {
    return current_view as Record<string, any>;
  }
  const referenced_views = Array.isArray((assets as any)?._referenced_views)
    ? (assets as any)._referenced_views as Array<Record<string, any>>
    : Array.isArray((assets as any)?._loaded_views)
      ? (assets as any)._loaded_views as Array<Record<string, any>>
      : [];
  for (const referenced of referenced_views) {
    const referenced_id =
      read_string(referenced._view_id) ??
      (_xu.is_plain_object(referenced._view) ? read_string(referenced._view._id) : undefined);
    if (referenced_id !== exact_view_id) continue;
    if (_xu.is_plain_object(referenced._view)) {
      return referenced._view as Record<string, any>;
    }
  }
  return undefined;
}

function canonical_entity_records_data_source(entity_id: string): string {
  return `${entity_id}.records`;
}

function entity_records_load_command(entity_id: string): Record<string, any> {
  return {
    _module: "entity-client",
    _op: "find",
    _params: {
      _entity: entity_id,
      _filter: {},
      _output: canonical_entity_records_data_source(entity_id),
    },
  };
}

function primary_runtime_table_from_view(input: {
  _source_view?: Record<string, any>;
  _view_id: string;
  _entity_id: string;
  _entity_title: string;
  _columns: Record<string, any>[];
}): Record<string, any> {
  const source_table = input._source_view
    ? find_node_by_type(input._source_view, "table")
    : undefined;
  const table = source_table
    ? clone_json(source_table)
    : {
      _type: "table",
      _columns: input._columns,
      _empty_text: `No ${plural_label(input._entity_title).toLowerCase()} yet.`,
    };
  const data_source = canonical_entity_records_data_source(input._entity_id);
  return {
    ...table,
    _id: "starter-adaptation-primary-table",
    _type: "table",
    _entity: input._entity_id,
    _entity_id: input._entity_id,
    _data_source: data_source,
    _empty_text: `No ${plural_label(input._entity_title).toLowerCase()} yet.`,
    _xvibe_source_view_id: input._view_id,
    ...(source_table?._id ? { _xvibe_source_object_id: source_table._id } : {}),
  };
}

function refresh_primary_runtime_table_from_source(input: {
  _primary_structure: Record<string, any>;
  _runtime_assets?: Partial<XVibeRuntimeAssets> | null;
}): boolean {
  const view_id = read_string(input._primary_structure._view_id);
  const entity_id = read_string(input._primary_structure._entity_id);
  if (!view_id || !entity_id) return false;
  const source_view = runtime_view_object_by_id(input._runtime_assets, view_id);
  if (!source_view) return false;
  const runtime_view = find_node_by_id(input._primary_structure, "starter-adaptation-primary-runtime-view");
  if (!runtime_view) return false;
  runtime_view._on_mount = entity_records_load_command(entity_id);
  const existing_table = find_node_by_id(runtime_view, "starter-adaptation-primary-table");
  const columns =
    existing_table && Array.isArray(existing_table._columns)
      ? existing_table._columns
      : [];
  runtime_view._children = [
    primary_runtime_table_from_view({
      _source_view: source_view,
      _view_id: view_id,
      _entity_id: entity_id,
      _entity_title: read_string(runtime_view._title) ?? entity_id,
      _columns: columns,
    }),
  ];
  runtime_view._xvibe_reuses_view_id = view_id;
  return true;
}

export function validate_primary_experience_renderability(input: {
  _view: unknown;
  _runtime_assets?: Partial<XVibeRuntimeAssets> | null;
  _runtime_skills?: unknown;
  _root_view_id?: string;
  _primary_experience_id?: string;
  _content_container_id?: string;
}): XVibePrimaryExperienceRenderabilityValidation {
  if (!node_is_xui_object(input._view)) {
    return {
      _ok: false,
      _code: "E_XVIBE_PRIMARY_EXPERIENCE_RENDERABILITY_INVALID_ROOT",
      _message: "Composed entry view must be a concrete XUI object.",
    };
  }

  const available_views = exact_runtime_id_list(input._runtime_assets, "_views");
  const xui_registry =
    collectXuiTypeRegistry({ _runtime_skills: input._runtime_skills });
  xui_registry._types.delete("xvm-view");
  const type_issues =
    validateXuiObjectTreeTypes({
      _value: input._view,
      _registry: xui_registry,
      _path: ["$"],
    });
  const ids = new Map<string, string>();
  const duplicate_ids: string[] = [];
  const malformed_children: Array<{ _id?: string; _path: string }> = [];
  const nested_root_views: Array<{ _id?: string; _path: string }> = [];

  const visit = (node: unknown, path: string, is_root: boolean): void => {
    if (!node_is_xui_object(node)) {
      malformed_children.push({ _path: path });
      return;
    }
    const type = String(node._type).trim();
    const id = read_string(node._id);
    if (id) {
      if (ids.has(id)) duplicate_ids.push(id);
      else ids.set(id, path);
    }
    if (!is_root && type === "view") {
      const rootish =
        ["_on_mount", "_path", "_route", "_regions", "_containers", "_theme"].some((key) => key in node) ||
        Boolean(id && resolve_runtime_id({ _available_ids: available_views, _requested_ids: [id] }));
      if (rootish) nested_root_views.push({ ...(id ? { _id: id } : {}), _path: path });
    }
    if (node._children !== undefined && !Array.isArray(node._children)) {
      malformed_children.push({ ...(id ? { _id: id } : {}), _path: `${path}._children` });
      return;
    }
    if (Array.isArray(node._children)) {
      node._children.forEach((child: unknown, index: number) => {
        visit(child, `${path}._children.${index}`, false);
      });
    }
  };

  visit(input._view, "$", true);

  const primary_count = input._primary_experience_id
    ? find_nodes_by_id(input._view, input._primary_experience_id).length
    : undefined;
  const primary = input._primary_experience_id
    ? find_node_by_id(input._view, input._primary_experience_id)
    : input._view as Record<string, any>;
  const renderable_nodes = primary
    ? collect_xui_nodes(primary).filter((node) =>
      PRIMARY_VISIBLE_RENDERABLE_XUI_TYPES.has(read_string(node._type) ?? "") &&
      node._hidden !== true
    )
    : [];
  const concrete_surface = renderable_nodes.find((node) =>
    ["table", "form", "button", "input", "select", "label", "empty"].includes(read_string(node._type) ?? "")
  );

  if (type_issues.length > 0) {
    return {
      _ok: false,
      _code: "E_XVIBE_PRIMARY_EXPERIENCE_UNSUPPORTED_XUI_TYPE",
      _message: "Primary experience composition contains an unsupported XUI object type.",
      _details: {
        _stage: "validation",
        _source: "primary-experience-composition",
        _registry_sources: xui_registry._sources,
        _unsupported_types: type_issues.map((issue) => ({
          ...(issue._object_id ? { _id: issue._object_id } : {}),
          _type: issue._raw_type ?? issue._type,
          _canonical_type: issue._type,
          _path: issue._path.join("."),
          _source: "primary-experience-composition",
          _stage: "validation",
        })),
      },
    };
  }
  if (duplicate_ids.length > 0) {
    return {
      _ok: false,
      _code: "E_XVIBE_PRIMARY_EXPERIENCE_DUPLICATE_OBJECT_ID",
      _message: "Primary experience composition contains duplicate XUI object ids.",
      _details: { _duplicate_ids: unique_strings(duplicate_ids) },
    };
  }
  if (malformed_children.length > 0) {
    return {
      _ok: false,
      _code: "E_XVIBE_PRIMARY_EXPERIENCE_MALFORMED_CHILDREN",
      _message: "Primary experience composition contains malformed child objects.",
      _details: { _malformed_children: malformed_children },
    };
  }
  if (nested_root_views.length > 0) {
    return {
      _ok: false,
      _code: "E_XVIBE_PRIMARY_EXPERIENCE_NESTED_ROOT_VIEW",
      _message: "Primary experience composition cannot nest a persisted root view inside another view.",
      _details: { _nested_root_views: nested_root_views },
    };
  }
  if (primary_count !== undefined && primary_count !== 1) {
    return {
      _ok: false,
      _code: "E_XVIBE_PRIMARY_EXPERIENCE_COUNT_INVALID",
      _message: "Primary experience composition must exist exactly once.",
      _details: { _primary_experience_count: primary_count },
    };
  }
  if (!primary || !concrete_surface) {
    return {
      _ok: false,
      _code: "E_XVIBE_PRIMARY_EXPERIENCE_NON_RENDERABLE",
      _message: "Primary experience composition must contain a concrete renderable object.",
      _details: {
        ...(input._content_container_id ? { _content_container_id: input._content_container_id } : {}),
      },
    };
  }

  const unresolved_refs =
    unresolved_primary_reference_ids({
      _value: input._view,
      _runtime_assets: input._runtime_assets,
      _entity_id: read_string(primary._entity_id),
    });
  if (
    unresolved_refs._entity_ids.length > 0 ||
    unresolved_refs._view_ids.length > 0 ||
    unresolved_refs._flow_ids.length > 0
  ) {
    return {
      _ok: false,
      _code: "E_XVIBE_PRIMARY_EXPERIENCE_REFERENCE_UNRESOLVED",
      _message: "Primary experience composition contains unresolved runtime references.",
      _details: {
        ...(unresolved_refs._entity_ids.length > 0 ? { _unresolved_entity_ids: unresolved_refs._entity_ids } : {}),
        ...(unresolved_refs._view_ids.length > 0 ? { _unresolved_view_ids: unresolved_refs._view_ids } : {}),
        ...(unresolved_refs._flow_ids.length > 0 ? { _unresolved_flow_ids: unresolved_refs._flow_ids } : {}),
      },
    };
  }

  return { _ok: true };
}

const DASHBOARD_PRESERVE_OBJECT_IDS = [
  "dashboard-style-sheet",
  "dashboard-shell",
  "dashboard-sidebar",
  "dashboard-sidebar-logo",
  "dashboard-main-scroll",
  "dashboard-toolbar",
  "dashboard-toolbar-actions",
  "dashboard-theme-select",
];

const DASHBOARD_REPLACEABLE_OBJECT_IDS = [
  "dashboard-overview-section",
  "dashboard-kpi-grid",
  "dashboard-records-kpi",
  "dashboard-completion-kpi",
  "dashboard-open-items-kpi",
  "dashboard-health-kpi",
  "dashboard-records-section",
  "dashboard-records-table",
  "dashboard-secondary-grid",
  "dashboard-activity-section",
  "dashboard-activity-table",
  "dashboard-settings-section",
  "dashboard-settings-card",
  "dashboard-settings-form",
  "dashboard-record-search",
  "dashboard-refresh-button",
  "dashboard-create-record-button",
  "dashboard-create-record-modal",
  "dashboard-feedback-toast",
];

const DASHBOARD_GENERIC_TERMS = [
  "business neutral starter",
  "dashboard records",
  "generic dashboard",
  "record intake",
  "review queue",
  "workspace preferences",
  "dashboard settings saved",
  "new record",
  "search records",
  "completion rate",
  "runtime health",
];

const LIST_PRESERVE_OBJECT_IDS = [
  "list-starter-style-sheet",
  "list-starter-shell",
  "list-starter-header",
  "list-starter-toolbar",
  "list-starter-toolbar-actions",
  "list-starter-main-scroll",
  "list-starter-primary-content",
  "list-starter-theme-select",
];

const LIST_REPLACEABLE_OBJECT_IDS = [
  "list-starter-list-table",
  "list-starter-history-table",
];

const BUILTIN_STARTER_METADATA: Record<string, XVibeStarterMetadata> = {
  dashboard: {
    _starter_id: "dashboard",
    _starter_title: "Dashboard Starter",
    _entry_view_id: "main",
    _preserve_object_ids: DASHBOARD_PRESERVE_OBJECT_IDS,
    _replaceable_object_ids: DASHBOARD_REPLACEABLE_OBJECT_IDS,
    _adaptation_targets: {
      _content_container_id: "dashboard-main-scroll",
      _title_object_ids: ["dashboard-page-title"],
      _page_subtitle_object_ids: ["dashboard-page-subtitle"],
      _navigation_object_ids: ["dashboard-primary-nav"],
      _toolbar_object_ids: ["dashboard-toolbar"],
      _primary_action_object_ids: [
        "dashboard-create-record-button",
        "dashboard-primary-action",
        "dashboard-add-record-button",
      ],
      _search_control_object_ids: ["dashboard-record-search", "dashboard-search"],
      _status_filter_object_ids: ["dashboard-status-filter", "dashboard-record-status-filter"],
      _primary_content_object_ids: [
        "dashboard-overview-section",
        "dashboard-records-section",
        "dashboard-records-table",
      ],
      _history_region_object_ids: [
        "dashboard-history-section",
        "dashboard-activity-section",
      ],
      _theme_selector_object_ids: ["dashboard-theme-select"],
    },
    _primary_experience: {
      _mode: "host-existing-experience",
      _entry_view_id: "main",
      _content_container_id: "dashboard-main-scroll",
      _title_id: "dashboard-page-title",
      _subtitle_id: "dashboard-page-subtitle",
      _primary_action_id: "dashboard-create-record-button",
      _search_id: "dashboard-record-search",
      _filter_id: "dashboard-status-filter",
      _history_region_id: "dashboard-activity-section",
      _theme_selector_id: "dashboard-theme-select",
      _replaceable_region_ids: [
        "dashboard-overview-section",
        "dashboard-records-section",
        "dashboard-secondary-grid",
        "dashboard-settings-section",
      ],
    },
    _adaptation_strategy: "adapt-entry-dashboard",
    _capabilities: [
      "shell",
      "theme-selector",
      "navigation",
      "toolbar",
      "responsive-layout",
    ],
    _keywords: [
      "dashboard",
      "records",
      "metrics",
      "activity",
      "settings",
    ],
    _archetypes: [
      "record_management",
      "personal_list",
      "crm",
      "expense_tracker",
      "appointment_scheduler",
      "scheduler",
    ],
  },
  list: {
    _starter_id: "list",
    _starter_title: "List / Tracker Starter",
    _entry_view_id: "main",
    _preserve_object_ids: LIST_PRESERVE_OBJECT_IDS,
    _replaceable_object_ids: LIST_REPLACEABLE_OBJECT_IDS,
    _adaptation_targets: {
      _content_container_id: "list-starter-primary-content",
      _title_object_ids: ["list-starter-page-title"],
      _page_subtitle_object_ids: ["list-starter-page-subtitle"],
      _navigation_object_ids: [],
      _toolbar_object_ids: ["list-starter-toolbar"],
      _primary_action_object_ids: ["list-starter-primary-action"],
      _search_control_object_ids: ["list-starter-search"],
      _status_filter_object_ids: ["list-starter-status-filter"],
      _primary_content_object_ids: ["list-starter-list-region", "list-starter-list-table"],
      _history_region_object_ids: ["list-starter-history-region", "list-starter-history-table"],
      _theme_selector_object_ids: ["list-starter-theme-select"],
    },
    _primary_experience: {
      _mode: "host-existing-experience",
      _entry_view_id: "main",
      _content_container_id: "list-starter-primary-content",
      _title_id: "list-starter-page-title",
      _subtitle_id: "list-starter-page-subtitle",
      _primary_action_id: "list-starter-primary-action",
      _search_id: "list-starter-search",
      _filter_id: "list-starter-status-filter",
      _main_list_region_id: "list-starter-list-region",
      _history_region_id: "list-starter-history-region",
      _theme_selector_id: "list-starter-theme-select",
      _replaceable_region_ids: [
        "list-starter-list-region",
        "list-starter-history-region",
      ],
    },
    _adaptation_strategy: "none",
    _capabilities: [
      "shell",
      "theme-selector",
      "toolbar",
      "search",
      "filter",
      "primary-list-region",
    ],
    _keywords: [
      "list",
      "tracker",
      "records",
    ],
    _archetypes: [
      "personal_list",
      "task_tracker",
      "expense_tracker",
      "inventory_tracker",
    ],
  },
  empty: {
    _starter_id: "empty",
    _starter_title: "Empty Starter",
    _entry_view_id: "main",
    _preserve_object_ids: [],
    _replaceable_object_ids: [],
    _adaptation_targets: {
      _content_container_id: "main",
      _title_object_ids: [],
      _page_subtitle_object_ids: [],
      _navigation_object_ids: [],
      _toolbar_object_ids: [],
      _primary_action_object_ids: [],
      _search_control_object_ids: [],
      _status_filter_object_ids: [],
      _primary_content_object_ids: [],
      _history_region_object_ids: [],
      _theme_selector_object_ids: [],
    },
    _primary_experience: {
      _mode: "host-existing-experience",
      _entry_view_id: "main",
      _content_container_id: "main",
      _replaceable_region_ids: [],
    },
    _adaptation_strategy: "none",
    _capabilities: [],
    _keywords: [],
    _archetypes: [],
  },
};

function read_string(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : undefined;
}

function normalize_starter_id(value: unknown): string | undefined {
  const raw = read_string(value);
  if (!raw) return undefined;
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/gu, "-")
    .replace(/-+/gu, "-")
    .replace(/^[-_]+|[-_]+$/gu, "") || undefined;
}

function read_string_array(value: unknown): string[] {
  return Array.isArray(value)
    ? value
      .map((item) => read_string(item))
      .filter((item): item is string => Boolean(item))
    : [];
}

function normalize_text(value: unknown): string {
  return _xu.normalize_prompt(value)
    .toLowerCase()
    .replace(/[_/.-]+/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

function normalize_id(value: unknown): string | undefined {
  return typeof value === "string" ? _xu.normalize_id(value) || undefined : undefined;
}

function canonical_entity_id(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/([a-z0-9])([A-Z])/gu, "$1_$2")
    .replace(/[^a-z0-9]+/gu, "_")
    .replace(/_+/gu, "_")
    .replace(/^_+|_+$/gu, "");
  if (!normalized) return undefined;
  if (normalized.endsWith("_items")) return normalized.replace(/_items$/u, "_item");
  if (normalized.endsWith("ies") && normalized.length > 4) return `${normalized.slice(0, -3)}y`;
  if (normalized.endsWith("s") && !normalized.endsWith("ss") && normalized.length > 3) {
    return normalized.slice(0, -1);
  }
  return normalized;
}

function canonical_field_id(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return value
    .trim()
    .toLowerCase()
    .replace(/([a-z0-9])([A-Z])/gu, "$1_$2")
    .replace(/[^a-z0-9]+/gu, "_")
    .replace(/_+/gu, "_")
    .replace(/^_+|_+$/gu, "") || undefined;
}

function entity_lookup_aliases(value: unknown): string[] {
  const canonical = canonical_entity_id(value);
  if (!canonical) return [];
  return unique_strings([
    canonical,
    canonical.replace(/_/gu, "-"),
    `${canonical}s`,
    `${canonical.replace(/_/gu, "-")}s`,
  ]);
}

function title_case(value: string): string {
  return value
    .split(/\s+/u)
    .filter((part) => part.length > 0)
    .map((part) => /^[A-Z0-9]{2,}$/u.test(part)
      ? part
      : `${part.charAt(0).toUpperCase()}${part.slice(1).toLowerCase()}`)
    .join(" ");
}

function plural_label(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "Records";
  if (/[^aeiou]y$/iu.test(trimmed)) return `${trimmed.slice(0, -1)}ies`;
  if (/(?:s|x|z|ch|sh)$/iu.test(trimmed)) return `${trimmed}es`;
  return `${trimmed}s`;
}

function clone_metadata(metadata: XVibeStarterMetadata): XVibeStarterMetadata {
  return {
    ...metadata,
    ...(_xu.is_plain_object(metadata._primary_experience)
      ? { _primary_experience: clone_json(metadata._primary_experience) }
      : {}),
    _preserve_object_ids: [...metadata._preserve_object_ids],
    _replaceable_object_ids: [...metadata._replaceable_object_ids],
    _adaptation_targets: {
      _content_container_id: metadata._adaptation_targets._content_container_id,
      _title_object_ids: [...metadata._adaptation_targets._title_object_ids],
      _page_subtitle_object_ids: [...metadata._adaptation_targets._page_subtitle_object_ids],
      _navigation_object_ids: [...metadata._adaptation_targets._navigation_object_ids],
      _toolbar_object_ids: [...metadata._adaptation_targets._toolbar_object_ids],
      _primary_action_object_ids: [...metadata._adaptation_targets._primary_action_object_ids],
      _search_control_object_ids: [...metadata._adaptation_targets._search_control_object_ids],
      _status_filter_object_ids: [...metadata._adaptation_targets._status_filter_object_ids],
      _primary_content_object_ids: [...metadata._adaptation_targets._primary_content_object_ids],
      _history_region_object_ids: [...metadata._adaptation_targets._history_region_object_ids],
      _theme_selector_object_ids: [...metadata._adaptation_targets._theme_selector_object_ids],
    },
    _capabilities: [...metadata._capabilities],
    _keywords: [...metadata._keywords],
    _archetypes: [...metadata._archetypes],
  };
}

function source_primary_experience(value: unknown): Record<string, any> | undefined {
  if (!_xu.is_plain_object(value)) return undefined;
  if (_xu.is_plain_object(value._primary_experience)) {
    return value._primary_experience as Record<string, any>;
  }
  if (_xu.is_plain_object(value._primary_experience_host)) {
    return value._primary_experience_host as Record<string, any>;
  }
  if (_xu.is_plain_object(value._composition_targets)) {
    return value._composition_targets as Record<string, any>;
  }
  return undefined;
}

function source_adaptation_targets(value: unknown): Record<string, any> | undefined {
  if (!_xu.is_plain_object(value)) return undefined;
  if (_xu.is_plain_object(value._adaptation_targets)) {
    return value._adaptation_targets as Record<string, any>;
  }
  if (_xu.is_plain_object(value._starter_adaptation_targets)) {
    return value._starter_adaptation_targets as Record<string, any>;
  }
  return undefined;
}

function target_ids_from_source(input: {
  _source: Record<string, any> | undefined;
  _builtin: string[] | undefined;
  _keys: string[];
}): string[] {
  const ids = unique_strings(input._keys.flatMap((key) =>
    read_string_array(input._source?.[key])
  ));
  return ids.length > 0 ? ids : input._builtin ?? [];
}

function normalize_starter_adaptation_targets(input: {
  _source?: Record<string, any>;
  _builtin?: XVibeStarterMetadata;
  _entry_view_id: string;
}): XVibeStarterMetadata["_adaptation_targets"] {
  const source = source_adaptation_targets(input._source);
  const primary = source_primary_experience(input._source);
  const role_source: Record<string, any> | undefined =
    source || primary
      ? {
        ...(_xu.is_plain_object(primary) ? primary : {}),
        ...(_xu.is_plain_object(source) ? source : {}),
      }
      : undefined;
  const builtin = input._builtin?._adaptation_targets;
  const content_container_id =
    read_string(source?._content_container_id) ??
    read_string(primary?._content_container_id) ??
    read_string(source?._required_content_container_id) ??
    read_string(source?._content_container) ??
    read_string(source?._target_container_id) ??
    builtin?._content_container_id ??
    input._entry_view_id;

  return {
    _content_container_id: content_container_id,
    _title_object_ids: target_ids_from_source({
      _source: role_source,
      _builtin: builtin?._title_object_ids,
      _keys: ["_title_object_ids", "_title_anchor_ids", "_page_title_object_ids", "_page_title_anchor_ids", "_title_id", "_page_title_id"],
    }),
    _page_subtitle_object_ids: target_ids_from_source({
      _source: role_source,
      _builtin: builtin?._page_subtitle_object_ids,
      _keys: ["_page_subtitle_object_ids", "_subtitle_object_ids", "_subtitle_anchor_ids", "_subtitle_id", "_page_subtitle_id"],
    }),
    _navigation_object_ids: target_ids_from_source({
      _source: role_source,
      _builtin: builtin?._navigation_object_ids,
      _keys: ["_navigation_object_ids", "_navigation_anchor_ids", "_nav_object_ids"],
    }),
    _toolbar_object_ids: target_ids_from_source({
      _source: role_source,
      _builtin: builtin?._toolbar_object_ids,
      _keys: ["_toolbar_object_ids", "_toolbar_anchor_ids"],
    }),
    _primary_action_object_ids: target_ids_from_source({
      _source: role_source,
      _builtin: builtin?._primary_action_object_ids,
      _keys: ["_primary_action_object_ids", "_primary_action_anchor_ids", "_action_object_ids", "_action_anchor_ids", "_primary_action_id"],
    }),
    _search_control_object_ids: target_ids_from_source({
      _source: role_source,
      _builtin: builtin?._search_control_object_ids,
      _keys: ["_search_control_object_ids", "_search_anchor_ids", "_search_object_ids", "_search_id"],
    }),
    _status_filter_object_ids: target_ids_from_source({
      _source: role_source,
      _builtin: builtin?._status_filter_object_ids,
      _keys: ["_status_filter_object_ids", "_filter_anchor_ids", "_status_filter_anchor_ids", "_filter_id", "_status_filter_id"],
    }),
    _primary_content_object_ids: target_ids_from_source({
      _source: role_source,
      _builtin: builtin?._primary_content_object_ids,
      _keys: ["_primary_content_object_ids", "_primary_content_anchor_ids", "_list_region_object_ids", "_list_region_anchor_ids", "_main_list_region_id", "_main_region_id"],
    }),
    _history_region_object_ids: target_ids_from_source({
      _source: role_source,
      _builtin: builtin?._history_region_object_ids,
      _keys: ["_history_region_object_ids", "_history_anchor_ids", "_history_object_ids", "_history_region_id"],
    }),
    _theme_selector_object_ids: target_ids_from_source({
      _source: role_source,
      _builtin: builtin?._theme_selector_object_ids,
      _keys: ["_theme_selector_object_ids", "_theme_selector_anchor_ids", "_theme_object_ids", "_theme_selector_id"],
    }),
  };
}

function normalize_starter_adaptation_strategy(input: {
  _source?: Record<string, any>;
  _builtin?: XVibeStarterMetadata;
  _explicit_id: string;
}): XVibeStarterAdaptationStrategy {
  const raw =
    read_string(input._source?._adaptation_strategy) ??
    (_xu.is_plain_object(input._source?._adaptation_strategy)
      ? read_string((input._source?._adaptation_strategy as Record<string, any>)._mode)
      : undefined) ??
    read_string(input._source?._starter_adaptation_strategy) ??
    read_string(input._source?._strategy) ??
    input._builtin?._adaptation_strategy;
  if (raw === "none" || input._explicit_id === "empty" || input._explicit_id === "list") {
    return "none";
  }
  if (raw === "adapt-entry-dashboard" || input._explicit_id === "dashboard") {
    return "adapt-entry-dashboard";
  }
  return "none";
}

function starter_source_object(value: unknown): Record<string, any> | undefined {
  if (!_xu.is_plain_object(value)) return undefined;
  const meta = _xu.is_plain_object(value._meta) ? value._meta : undefined;
  const starter =
    _xu.is_plain_object(value._starter)
      ? value._starter
      : _xu.is_plain_object(value._starter_metadata)
        ? value._starter_metadata
        : _xu.is_plain_object(meta?._starter)
          ? meta?._starter
          : _xu.is_plain_object(meta?._starter_metadata)
            ? meta?._starter_metadata
            : undefined;
  return starter ?? meta ?? value;
}

export function starter_metadata_for_id(starter_id: unknown): XVibeStarterMetadata | undefined {
  const normalized = normalize_starter_id(starter_id);
  if (!normalized) return undefined;

  const builtin =
    BUILTIN_STARTER_METADATA[normalized] ??
    BUILTIN_STARTER_METADATA[normalized.toLowerCase()];
  return builtin ? clone_metadata(builtin) : undefined;
}

export function normalize_starter_metadata(value: unknown): XVibeStarterMetadata | undefined {
  const source = starter_source_object(value);
  const explicit_id =
    normalize_starter_id(source?._starter_id) ??
    normalize_starter_id(source?._id);
  if (!explicit_id) return undefined;

  const builtin = starter_metadata_for_id(explicit_id);
  const strategy =
    normalize_starter_adaptation_strategy({
      _source: source,
      _builtin: builtin,
      _explicit_id: explicit_id,
    });
  const entry_view_id =
    read_string(source?._entry_view_id) ??
    read_string(source_primary_experience(source)?._entry_view_id) ??
    read_string(source?._starter_entry_view_id) ??
    read_string(source?._target_view_id) ??
    builtin?._entry_view_id ??
    "main";
  const primary_experience =
    source_primary_experience(source) ??
    (_xu.is_plain_object(builtin?._primary_experience)
      ? builtin?._primary_experience
      : undefined);

  return {
    _starter_id: explicit_id,
    _starter_title:
      read_string(source?._starter_title) ??
      read_string(source?._title) ??
      builtin?._starter_title ??
      title_case(explicit_id.replace(/[-_]+/gu, " ")),
    _entry_view_id: entry_view_id,
    _preserve_object_ids:
      read_string_array(source?._preserve_object_ids).length > 0 ||
        read_string_array(source?._starter_preserve_object_ids).length > 0
        ? [
          ...read_string_array(source?._preserve_object_ids),
          ...read_string_array(source?._starter_preserve_object_ids),
        ]
        : builtin?._preserve_object_ids ?? [],
    _replaceable_object_ids:
      read_string_array(source?._replaceable_object_ids).length > 0 ||
        read_string_array(source?._starter_replaceable_object_ids).length > 0
        ? [
          ...read_string_array(source?._replaceable_object_ids),
          ...read_string_array(source?._starter_replaceable_object_ids),
        ]
        : builtin?._replaceable_object_ids ?? [],
    _adaptation_targets:
      normalize_starter_adaptation_targets({
        _source: source,
        _builtin: builtin,
        _entry_view_id: entry_view_id,
      }),
    ...(_xu.is_plain_object(primary_experience)
      ? { _primary_experience: clone_json(primary_experience) }
      : {}),
    _adaptation_strategy: strategy,
    _capabilities:
      read_string_array(source?._capabilities).length > 0 ||
        read_string_array(source?._starter_capabilities).length > 0
        ? [
          ...read_string_array(source?._capabilities),
          ...read_string_array(source?._starter_capabilities),
        ]
        : builtin?._capabilities ?? [],
    _keywords:
      read_string_array(source?._keywords).length > 0 ||
        read_string_array(source?._starter_keywords).length > 0
        ? [
          ...read_string_array(source?._keywords),
          ...read_string_array(source?._starter_keywords),
        ]
        : builtin?._keywords ?? [],
    _archetypes:
      read_string_array(source?._archetypes).length > 0 ||
        read_string_array(source?._starter_archetypes).length > 0
        ? [
          ...read_string_array(source?._archetypes),
          ...read_string_array(source?._starter_archetypes),
        ]
        : builtin?._archetypes ?? [],
  };
}

export function starter_metadata_from_context(input: {
  _project_memory?: Partial<XVibeProjectMemory> | null;
  _runtime_assets?: Partial<XVibeRuntimeAssets> | null;
}): XVibeStarterMetadata | undefined {
  const assets = _xu.is_plain_object(input._runtime_assets) ? input._runtime_assets : {};
  const memory = _xu.is_plain_object(input._project_memory) ? input._project_memory : {};
  const candidates = [
    (assets as any)._starter,
    (assets as any)._app,
    _xu.is_plain_object((assets as any)._app) ? (assets as any)._app._meta : undefined,
    (memory as any)._starter,
    (memory as any)._starter_metadata,
    _xu.is_plain_object((memory as any)._runtime_context) ? (memory as any)._runtime_context._starter : undefined,
  ];

  for (const candidate of candidates) {
    const metadata = normalize_starter_metadata(candidate);
    if (metadata) return metadata;
  }

  return undefined;
}

function runtime_ids(
  assets: Partial<XVibeRuntimeAssets> | null | undefined,
  key: "_entities" | "_views" | "_flows",
): Set<string> {
  const items = Array.isArray(assets?.[key]) ? assets?.[key] ?? [] : [];
  return new Set(
    items
      .map((item) => typeof item === "string"
        ? normalize_id(item)
        : _xu.is_plain_object(item)
          ? normalize_id(item._id)
          : undefined)
      .filter((id): id is string => Boolean(id)),
  );
}

function exact_runtime_ids(
  assets: Partial<XVibeRuntimeAssets> | null | undefined,
  key: "_entities" | "_views" | "_flows",
): Set<string> {
  const items = Array.isArray(assets?.[key]) ? assets?.[key] ?? [] : [];
  return new Set(
    items
      .map((item) => typeof item === "string"
        ? read_string(item)
        : _xu.is_plain_object(item)
          ? read_string(item._id) ?? read_string((item as Record<string, any>)._name)
          : undefined)
      .filter((id): id is string => Boolean(id)),
  );
}

function exact_runtime_id_list(
  assets: Partial<XVibeRuntimeAssets> | null | undefined,
  key: "_entities" | "_views" | "_flows",
): string[] {
  return Array.from(exact_runtime_ids(assets, key));
}

function runtime_lookup_key(value: unknown): string {
  return typeof value === "string"
    ? value.trim().toLowerCase().replace(/[^a-z0-9]+/gu, "")
    : "";
}

function resolve_runtime_id(input: {
  _available_ids: string[];
  _requested_ids: Array<string | undefined>;
}): string | undefined {
  for (const requested of input._requested_ids) {
    const direct = read_string(requested);
    if (!direct) continue;
    const exact = input._available_ids.find((id) => id === direct);
    if (exact) return exact;
    const key = runtime_lookup_key(direct);
    const normalized = input._available_ids.find((id) => runtime_lookup_key(id) === key);
    if (normalized) return normalized;
  }
  return undefined;
}

function runtime_entity_exists(input: {
  _available_ids: string[];
  _entity_id: string;
}): boolean {
  const canonical = canonical_entity_id(input._entity_id);
  if (!canonical) return false;
  const aliases = new Set(entity_lookup_aliases(canonical));
  return input._available_ids.some((id) =>
    aliases.has(id) ||
    canonical_entity_id(id) === canonical
  );
}

function semantic_plan(memory: Partial<XVibeProjectMemory> | null | undefined): Record<string, any> {
  return _xu.is_plain_object(memory?._semantic_generation_plan)
    ? memory?._semantic_generation_plan as Record<string, any>
    : _xu.is_plain_object(memory?._confirmed_initial_plan)
      ? memory?._confirmed_initial_plan as Record<string, any>
      : {};
}

function semantic_items(plan: Record<string, any>, key: "_entities" | "_views" | "_flows"): Record<string, any>[] {
  return Array.isArray(plan[key])
    ? plan[key].filter((item: unknown): item is Record<string, any> => _xu.is_plain_object(item))
    : [];
}

function semantic_item_id(item: Record<string, any>): string | undefined {
  return normalize_id(item._id) ??
    normalize_id(item._entity_id) ??
    normalize_id(item._view_id) ??
    normalize_id(item._flow_id) ??
    normalize_id(item._name);
}

function confirmed_semantic_item_id(item: Record<string, any>, fallback: string): string {
  return read_string(item._id) ??
    read_string(item._entity_id) ??
    read_string(item._view_id) ??
    read_string(item._flow_id) ??
    read_string(item._name) ??
    fallback;
}

function semantic_item_title(item: Record<string, any>): string | undefined {
  return read_string(item._title) ??
    read_string(item._name) ??
    read_string(item._label) ??
    read_string(item.title);
}

function missing_semantic_ids(input: {
  _plan: Record<string, any>;
  _assets?: Partial<XVibeRuntimeAssets> | null;
  _key: "_entities" | "_views" | "_flows";
}): string[] {
  const existing = runtime_ids(input._assets, input._key);
  return semantic_items(input._plan, input._key)
    .map(semantic_item_id)
    .filter((id): id is string => Boolean(id))
    .filter((id) => !existing.has(id));
}

function app_label_from_memory(memory: Partial<XVibeProjectMemory> | null | undefined): string {
  const plan = semantic_plan(memory);
  const text = normalize_text([
    plan._title,
    plan._goal,
    plan._summary,
    plan._initial_vision,
    memory?._goal,
    memory?._vision,
    memory?._summary,
  ].filter(Boolean).join(" "));

  if (/\bcrm\b/u.test(text)) return "CRM";
  if (/\bshopping\s+list\b/u.test(text)) return "shopping list";
  if (/\bpacking\s+list\b/u.test(text)) return "packing list";
  if (/\b(?:to\s*do|todo)\s+list\b/u.test(text)) return "to-do list";
  if (/\btask\s+(?:list|tracker)\b/u.test(text)) return "task list";
  if (/\bappointment\s+scheduler\b/u.test(text)) return "appointment scheduler";
  if (/\bscheduler\b/u.test(text)) return "scheduler";
  if (/\bexpense\s+tracker\b/u.test(text)) return "expense tracker";

  const primary_entity = semantic_items(plan, "_entities")[0];
  const entity_title = primary_entity ? semantic_item_title(primary_entity) : undefined;
  if (entity_title) return `${entity_title.toLowerCase()} app`;

  return "confirmed app";
}

function semantic_terms_for_completion(memory: Partial<XVibeProjectMemory> | null | undefined): string[] {
  const plan = semantic_plan(memory);
  const terms = new Set<string>();
  for (const value of [
    app_label_from_memory(memory),
    plan._inferred_archetype,
    plan._selected_app_type,
  ]) {
    const text = normalize_text(value);
    if (text && text !== "confirmed app") terms.add(text);
  }

  for (const key of ["_entities", "_views", "_flows"] as const) {
    for (const item of semantic_items(plan, key)) {
      const title = normalize_text(semantic_item_title(item));
      const id = normalize_text(semantic_item_id(item));
      if (title) terms.add(title);
      if (id) terms.add(id);
    }
  }

  return [...terms].filter((term) => term.length > 2);
}

function clone_json<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function unique_strings(values: string[]): string[] {
  return Array.from(new Set(values.filter((value) => value.trim().length > 0)));
}

function normalized_plan_id(value: unknown, fallback: string): string {
  return normalize_id(value) ?? fallback;
}

function semantic_item_fields(item: Record<string, any>): Record<string, any>[] {
  const raw_fields = item._fields ?? item.fields;
  if (Array.isArray(raw_fields)) {
    const fields: Record<string, any>[] = [];
    for (const field of raw_fields) {
      if (typeof field === "string") {
        const id = normalize_id(field);
        if (id) {
          fields.push({ _name: id, _label: title_case(field.replace(/[-_]+/gu, " ")) });
        }
        continue;
      }
      if (_xu.is_plain_object(field)) {
        const name = normalize_id(field._name) ?? normalize_id(field.name) ?? normalize_id(field._id);
        if (!name) continue;
        fields.push({
          ...field,
          _name: name,
          _label:
            read_string(field._label) ??
            read_string(field.label) ??
            title_case(name.replace(/[-_]+/gu, " ")),
        });
      }
    }
    return fields;
  }

  if (_xu.is_plain_object(raw_fields)) {
    const fields: Record<string, any>[] = [];
    for (const field_name of Object.keys(raw_fields)) {
      const name = normalize_id(field_name);
      if (name) {
        fields.push({ _name: name, _label: title_case(name.replace(/[-_]+/gu, " ")) });
      }
    }
    return fields;
  }

  return [];
}

function semantic_entity_matches_id(entity: Record<string, any>, requested_id: string): boolean {
  const requested = canonical_entity_id(requested_id);
  const entity_id = canonical_entity_id(confirmed_semantic_item_id(entity, ""));
  if (!requested || !entity_id) return false;
  if (requested === entity_id) return true;
  const entity_aliases = new Set(entity_lookup_aliases(entity_id).map((alias) => normalize_id(alias)).filter(Boolean));
  const requested_aliases = entity_lookup_aliases(requested).map((alias) => normalize_id(alias)).filter(Boolean);
  return requested_aliases.some((alias) => entity_aliases.has(alias));
}

function semantic_core_object_ids(plan: Record<string, any>): string[] {
  const traits = plan_semantic_traits(plan);
  const raw_items = Array.isArray(traits._core_objects) ? traits._core_objects : [];
  return unique_strings(raw_items
    .map((item: unknown) =>
      _xu.is_plain_object(item)
        ? canonical_entity_id(read_string(item._id) ?? read_string(item._value) ?? read_string(item._name))
        : canonical_entity_id(read_string(item))
    )
    .filter((id): id is string => Boolean(id)));
}

function primary_entity_from_plan(plan: Record<string, any>): {
  _id: string;
  _title: string;
  _fields: Record<string, any>[];
} {
  const entities = semantic_items(plan, "_entities");
  const patterns = semantic_primary_patterns(plan);
  const core_object_ids =
    patterns.includes("list_or_tracker")
      ? semantic_core_object_ids(plan)
      : [];
  const entity =
    core_object_ids
      .map((core_object_id) =>
        entities.find((item) => semantic_entity_matches_id(item, core_object_id))
      )
      .find((item): item is Record<string, any> => Boolean(item)) ??
    entities[0] ??
    {};
  const id =
    canonical_entity_id(confirmed_semantic_item_id(entity, "record")) ??
    "record";
  const title =
    semantic_item_title(entity) ??
    title_case(id.replace(/[-_]+/gu, " "));
  return {
    _id: id,
    _title: title,
    _fields: semantic_item_fields(entity),
  };
}

function semantic_entity_match_terms(input: {
  _entity_id: string;
  _entity_title?: string;
}): string[] {
  const terms = new Set<string>();
  const normalized_id = normalize_text(input._entity_id);
  const normalized_title = normalize_text(input._entity_title);
  if (normalized_id) terms.add(normalized_id);
  if (normalized_title) terms.add(normalized_title);
  const id_words = normalized_id.split(/\s+/u).filter((word) =>
    word.length > 3 &&
    !["item", "items", "entry", "entries", "record", "records", "entity", "entities"].includes(word)
  );
  for (const word of id_words) terms.add(word);
  return Array.from(terms);
}

function view_primary_entity_score(input: {
  _view: Record<string, any>;
  _entity: { _id: string; _title: string };
}): number {
  const text = normalize_text([
    confirmed_semantic_item_id(input._view, ""),
    semantic_item_title(input._view),
    input._view._purpose,
    input._view._summary,
  ].filter(Boolean).join(" "));
  if (!text) return 0;
  let score = 0;
  for (const term of semantic_entity_match_terms({
    _entity_id: input._entity._id,
    _entity_title: input._entity._title,
  })) {
    if (!term || !text.includes(term)) continue;
    score = Math.max(score, term.includes(" ") ? 80 : 30);
  }
  return score;
}

function primary_view_from_plan(
  plan: Record<string, any>,
  app_label: string,
  entity: { _id: string; _title: string },
): {
  _id: string;
  _title: string;
} {
  const views = semantic_items(plan, "_views");
  const view =
    semantic_primary_patterns(plan).includes("list_or_tracker")
      ? views
        .map((item) => ({ _view: item, _score: view_primary_entity_score({ _view: item, _entity: entity }) }))
        .filter((item) => item._score > 0)
        .sort((left, right) => right._score - left._score)[0]?._view ?? views[0] ?? {}
      : views[0] ?? {};
  const id = confirmed_semantic_item_id(view, "primary");
  return {
    _id: id,
    _title:
      semantic_item_title(view) ??
      title_case(app_label),
  };
}

function primary_flow_summaries(plan: Record<string, any>): Record<string, any>[] {
  const flows: Record<string, any>[] = [];
  for (const flow of semantic_items(plan, "_flows")) {
    const id = confirmed_semantic_item_id(flow, "");
    if (!id) continue;
    flows.push({
      ...flow,
      _id: id,
      _title:
        semantic_item_title(flow) ??
        title_case(id.replace(/[-_]+/gu, " ")),
    });
  }
  return flows;
}

function plan_semantic_traits(plan: Record<string, any>): Record<string, any> {
  return _xu.is_plain_object(plan._semantic_traits)
    ? plan._semantic_traits as Record<string, any>
    : _xu.is_plain_object(plan._semantic_context)
      ? plan._semantic_context as Record<string, any>
      : {};
}

function semantic_primary_patterns(plan: Record<string, any>): XVibeSemanticPrimaryPattern[] {
  const allowed: XVibeSemanticPrimaryPattern[] = [
    "list_or_tracker",
    "crud_or_record_management",
    "workflow",
    "scheduling",
    "catalog_or_content",
    "dashboard_or_monitoring",
  ];
  const allowed_set = new Set<string>(allowed);
  const traits = plan_semantic_traits(plan);
  const explicit = Array.isArray(traits._patterns)
    ? traits._patterns
      .map((item: unknown) =>
        _xu.is_plain_object(item) ? read_string(item._value) : read_string(item)
      )
      .filter((value): value is XVibeSemanticPrimaryPattern =>
        Boolean(value && allowed_set.has(value))
      )
    : [];
  if (explicit.length > 0) return unique_strings(explicit) as XVibeSemanticPrimaryPattern[];

  const text = normalize_text([
    plan._goal,
    plan._summary,
    plan._initial_vision,
    plan._inferred_archetype,
    plan._selected_app_type,
  ].filter(Boolean).join(" "));
  if (/\b(?:schedule|scheduler|appointment|booking|calendar)\b/u.test(text)) return ["scheduling"];
  if (/\b(?:workflow|queue|issue|ticket|approval|status)\b/u.test(text)) return ["workflow"];
  if (/\b(?:catalog|content|library|browse|article|recipe)\b/u.test(text)) return ["catalog_or_content"];
  if (/\b(?:dashboard|monitor|metrics|analytics|reporting)\b/u.test(text)) return ["dashboard_or_monitoring"];
  if (/\b(?:record|records|customer|deal|management|crud)\b/u.test(text)) return ["crud_or_record_management"];
  return ["list_or_tracker"];
}

function field_label_from_id(field_id: string): string {
  return title_case(field_id.replace(/[-_]+/gu, " "));
}

function ensure_primary_fields(input: {
  _entity: { _id: string; _title: string; _fields: Record<string, any>[] };
  _lifecycle: XVibeSemanticPrimaryLifecycle;
}): Record<string, any>[] {
  const fields = input._entity._fields.length > 0
    ? input._entity._fields
    : [{ _name: "name", _label: input._entity._title }];
  const seen = new Set<string>();
  const output: Record<string, any>[] = [];
  for (const field of fields) {
    const name = normalize_id(field._name) ?? normalize_id(field._id);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    output.push({
      ...field,
      _name: name,
      _label:
        read_string(field._label) ??
        read_string(field.label) ??
        field_label_from_id(name),
    });
  }
  if (!seen.has(input._lifecycle._field_id)) {
    output.push({
      _name: input._lifecycle._field_id,
      _label: "Status",
      _type: "status",
      _states: input._lifecycle._states,
    });
  }
  return output;
}

function lifecycle_from_semantic_traits(input: {
  _plan: Record<string, any>;
  _entity_id: string;
}): XVibeSemanticPrimaryLifecycle {
  const traits = plan_semantic_traits(input._plan);
  const lifecycle_items = Array.isArray(traits._object_lifecycle)
    ? traits._object_lifecycle.filter((item: unknown): item is Record<string, any> =>
      _xu.is_plain_object(item)
    )
    : [];
  const normalized_entity_id = normalize_id(input._entity_id);
  const matched =
    lifecycle_items.find((item) => normalize_id(item._object_id) === normalized_entity_id) ??
    lifecycle_items[0];
  const states = Array.isArray(matched?._states)
    ? unique_strings(
      matched._states
        .map((state: unknown) => normalize_id(state))
        .filter((state): state is string => Boolean(state)),
    )
    : [];
  const state_set = new Set(states);
  let active_state = states[0] ?? "active";
  let completed_state = states[states.length - 1] ?? "completed";

  if (state_set.has("purchased")) {
    active_state = state_set.has("unpurchased") ? "unpurchased" : "unpurchased";
    completed_state = "purchased";
  } else if (state_set.has("packed")) {
    active_state = state_set.has("unpacked") ? "unpacked" : "unpacked";
    completed_state = "packed";
  } else if (state_set.has("completed")) {
    active_state = state_set.has("active") ? "active" : active_state;
    completed_state = "completed";
  } else if (state_set.has("resolved")) {
    active_state = state_set.has("open") ? "open" : active_state;
    completed_state = "resolved";
  }

  const normalized_states = unique_strings([active_state, ...states, completed_state]);
  return {
    _field_id: "status",
    _active_state: active_state,
    _completed_state: completed_state,
    _states: normalized_states,
  };
}

const PRIMARY_DOMAIN_TRANSITION_VERB_PATTERN =
  /\b(?:water|feed|renew|inspect|review|clean|prune|fertiliz(?:e|ing)|harvest|measure|service|maintain|polish|categorize|favo[u]?rite)\b/u;

function flow_action_kind(input: {
  _flow: Record<string, any>;
  _entity_id: string;
  _lifecycle: XVibeSemanticPrimaryLifecycle;
}): XVibeSemanticPrimaryAction["_kind"] | undefined {
  const text = normalize_text([
    input._flow._id,
    input._flow._title,
    input._flow._purpose,
    input._flow._action,
    input._flow._canonical_action,
    input._flow._operation,
    input._flow._verb,
  ].filter(Boolean).join(" "));
  const entity_text = normalize_text(input._entity_id);
  if (
    PRIMARY_DOMAIN_TRANSITION_VERB_PATTERN.test(text) &&
    !/^(?:add|create|new|log|capture|record)[\s_-]/u.test(text)
  ) {
    return "lifecycle";
  }
  if (/\b(?:add|create|new|log|capture|record)\b/u.test(text)) return "add";
  if (/\b(?:edit|update|rename)\b/u.test(text)) return "edit";
  if (/\b(?:delete|remove)\b/u.test(text)) return "delete";
  if (/\b(?:hide|show|filter|search|sort)\b/u.test(text)) return undefined;
  const completed = normalize_text(input._lifecycle._completed_state);
  const active = normalize_text(input._lifecycle._active_state);
  if (
    text.includes(completed) ||
    text.includes(active) ||
    /\b(?:mark|complete|uncomplete|resolve|reopen|pack|unpack|purchase|unpurchas|cancel|uncancel|reschedule|archive|unarchive|status|transition)\b/u.test(text) ||
    PRIMARY_DOMAIN_TRANSITION_VERB_PATTERN.test(text) ||
    (entity_text && text.includes(entity_text) && /\b(?:done|finish|close)\b/u.test(text))
  ) {
    return "lifecycle";
  }
  return undefined;
}

function flow_mentions_primary_entity(input: {
  _flow: Record<string, any>;
  _entity: { _id: string; _title: string };
}): boolean {
  const explicit_entity =
    canonical_entity_id(read_string(input._flow._entity_id) ?? read_string(input._flow._entity_name));
  if (explicit_entity) return semantic_entity_matches_id({ _id: input._entity._id }, explicit_entity);
  const text = normalize_text([
    input._flow._id,
    input._flow._title,
    input._flow._purpose,
    input._flow._summary,
  ].filter(Boolean).join(" "));
  return semantic_entity_match_terms({
    _entity_id: input._entity._id,
    _entity_title: input._entity._title,
  }).some((term) => term && text.includes(term));
}

function flow_mentions_other_entity(input: {
  _flow: Record<string, any>;
  _plan: Record<string, any>;
  _entity_id: string;
}): boolean {
  const text = normalize_text([
    input._flow._id,
    input._flow._title,
    input._flow._purpose,
    input._flow._summary,
  ].filter(Boolean).join(" "));
  for (const entity of semantic_items(input._plan, "_entities")) {
    const entity_id = canonical_entity_id(confirmed_semantic_item_id(entity, ""));
    if (!entity_id || semantic_entity_matches_id({ _id: input._entity_id }, entity_id)) continue;
    const title = semantic_item_title(entity) ?? title_case(entity_id.replace(/[-_]+/gu, " "));
    if (semantic_entity_match_terms({ _entity_id: entity_id, _entity_title: title })
      .some((term) => term && text.includes(term))) {
      return true;
    }
  }
  return false;
}

function flow_relevant_to_primary_entity(input: {
  _flow: Record<string, any>;
  _plan: Record<string, any>;
  _entity: { _id: string; _title: string };
}): boolean {
  const entities = semantic_items(input._plan, "_entities");
  if (flow_mentions_primary_entity({ _flow: input._flow, _entity: input._entity })) return true;
  if (entities.length <= 1) return true;
  return !flow_mentions_other_entity({
    _flow: input._flow,
    _plan: input._plan,
    _entity_id: input._entity._id,
  });
}

function primary_actions_from_plan(input: {
  _plan: Record<string, any>;
  _entity: { _id: string; _title: string };
  _lifecycle: XVibeSemanticPrimaryLifecycle;
}): XVibeSemanticPrimaryAction[] {
  const flows = primary_flow_summaries(input._plan);
  const actions: XVibeSemanticPrimaryAction[] = [];
  const used_kinds = new Set<string>();
  for (const flow of flows) {
    const flow_id = confirmed_semantic_item_id(flow, "");
    if (!flow_id) continue;
    if (!flow_relevant_to_primary_entity({
      _flow: flow,
      _plan: input._plan,
      _entity: input._entity,
    })) {
      continue;
    }
    const kind = flow_action_kind({
      _flow: flow,
      _entity_id: input._entity._id,
      _lifecycle: input._lifecycle,
    });
    if (!kind || (kind !== "lifecycle" && used_kinds.has(kind))) continue;
    if (kind !== "lifecycle") used_kinds.add(kind);
    const action_id =
      kind === "lifecycle"
        ? `${kind}-${normalize_id(flow_id) ?? input._entity._id}`
        : `${kind}-${input._entity._id}`;
    actions.push({
      _id: action_id,
      _kind: kind,
      _label:
        semantic_item_title(flow) ??
        title_case(flow_id.replace(/[-_]+/gu, " ")),
      _flow_id: flow_id,
      _entity_id: input._entity._id,
    });
  }
  return actions;
}

function semantic_primary_experience_artifact_plan(input: {
  _plan: Record<string, any>;
  _app_label: string;
  _runtime_assets?: Partial<XVibeRuntimeAssets> | null;
}): XVibeSemanticPrimaryExperiencePlan {
  const entity = primary_entity_from_plan(input._plan);
  const view = primary_view_from_plan(input._plan, input._app_label, entity);
  const lifecycle = lifecycle_from_semantic_traits({
    _plan: input._plan,
    _entity_id: entity._id,
  });
  const fields = ensure_primary_fields({
    _entity: entity,
    _lifecycle: lifecycle,
  });
  const patterns = semantic_primary_patterns(input._plan);

  return {
    _pattern: patterns[0],
    _entity: {
      ...entity,
      _fields: fields,
    },
    _view: view,
    _lifecycle: lifecycle,
    _actions: primary_actions_from_plan({
      _plan: input._plan,
      _entity: entity,
      _lifecycle: lifecycle,
    }),
    _runtime_capabilities: read_string_array(input._runtime_assets?._app?._capabilities),
  };
}

function action_button(action: XVibeSemanticPrimaryAction): Record<string, any> {
  return {
    _id: `starter-adaptation-action-${action._id}`,
    _type: "button",
    _text: action._label,
    _flow: {
      _id: action._flow_id,
      _params: {
        _entity_id: action._entity_id,
        _action: action._kind,
      },
    },
    _xvibe_action: {
      _kind: action._kind,
      _entity_id: action._entity_id,
      _flow_id: action._flow_id,
      ...(action._view_id ? { _view_id: action._view_id } : {}),
    },
  };
}

function semantic_primary_experience_to_xui(input: {
  _artifact_plan: XVibeSemanticPrimaryExperiencePlan;
  _starter_id: string;
  _source_view?: Record<string, any>;
}): Record<string, any> {
  const artifact_plan = input._artifact_plan;
  const entity = artifact_plan._entity;
  const entity_title = entity._title;
  const columns = entity._fields.map((field) => ({
    _key: field._name,
    _label: read_string(field._label) ?? field_label_from_id(String(field._name)),
    ...(field._type ? { _value_type: field._type } : {}),
  }));
  const visible_actions = artifact_plan._actions.map(action_button);
  const runtime_table =
    primary_runtime_table_from_view({
      _source_view: input._source_view,
      _view_id: artifact_plan._view._id,
      _entity_id: entity._id,
      _entity_title: entity_title,
      _columns: columns,
    });

  return {
    _id: "starter-adaptation-primary-experience",
    _type: "xsection",
    _title: artifact_plan._view._title,
    _entity_id: entity._id,
    _view_id: artifact_plan._view._id,
    _flow_ids: artifact_plan._actions.map((action) => action._flow_id),
    _xvibe_primary_experience: {
      _starter_id: input._starter_id,
      _pattern: artifact_plan._pattern,
      _entity_id: entity._id,
      _view_id: artifact_plan._view._id,
      _field_ids: entity._fields.map((field) => field._name),
      _flow_ids: artifact_plan._actions.map((action) => action._flow_id),
      _lifecycle: artifact_plan._lifecycle,
    },
    _children: [
      {
        _id: "starter-adaptation-primary-actions",
        _type: "igroup",
        _children: visible_actions,
      },
      {
        _id: "starter-adaptation-primary-controls",
        _type: "toolbar",
        _children: [
          {
            _id: "starter-adaptation-primary-search",
            _type: "input",
            _placeholder: `Search ${plural_label(entity_title).toLowerCase()}...`,
            _entity_id: entity._id,
            _field: "search",
          },
          {
            _id: "starter-adaptation-primary-status-filter",
            _type: "select",
            _placeholder: "Status",
            _field: artifact_plan._lifecycle._field_id,
            _options: [
              { _id: "all", _label: "All" },
              ...artifact_plan._lifecycle._states.map((state) => ({
                _id: state,
                _label: field_label_from_id(state),
              })),
            ],
          },
        ],
      },
      {
      _id: "starter-adaptation-primary-runtime-view",
      _type: "xsection",
      _view_id: artifact_plan._view._id,
      _title: entity_title,
      _entity_id: entity._id,
      _on_mount: entity_records_load_command(entity._id),
      _xvibe_reuses_view_id: artifact_plan._view._id,
      _actions: artifact_plan._actions.filter((action) => action._kind !== "add").map((action) => ({
          _id: action._id,
          _kind: action._kind,
          _flow_id: action._flow_id,
          _entity_id: action._entity_id,
        })),
        _children: [runtime_table],
      },
      {
        _id: "starter-adaptation-primary-create-view",
        _type: "xsection",
        _view_id: "",
        _entity_id: entity._id,
        _hidden: true,
        _children: [],
      },
      {
        _id: "starter-adaptation-lifecycle-status",
        _type: "xsection",
        _title: "Status",
        _entity_id: entity._id,
        _field_id: artifact_plan._lifecycle._field_id,
        _states: artifact_plan._lifecycle._states.map((state) => ({
          _id: state,
          _label: field_label_from_id(state),
        })),
        _active_state: artifact_plan._lifecycle._active_state,
        _completed_state: artifact_plan._lifecycle._completed_state,
        _children: artifact_plan._lifecycle._states.map((state) => ({
          _id: `starter-adaptation-lifecycle-status-${state}`,
          _type: "label",
          _text: field_label_from_id(state),
        })),
      },
    ],
  };
}

function starter_adaptation_primary_structure(input: {
  _plan: Record<string, any>;
  _app_label: string;
  _starter_id: string;
  _runtime_assets?: Partial<XVibeRuntimeAssets> | null;
}): Record<string, any> {
  const artifact_plan = semantic_primary_experience_artifact_plan({
    _plan: input._plan,
    _app_label: input._app_label,
    _runtime_assets: input._runtime_assets,
  });
  return semantic_primary_experience_to_xui({
    _artifact_plan: artifact_plan,
    _starter_id: input._starter_id,
    _source_view: runtime_view_object_by_id(input._runtime_assets, artifact_plan._view._id),
  });
}

function missing_primary_runtime_bindings(input: {
  _primary_structure: Record<string, any>;
  _runtime_assets?: Partial<XVibeRuntimeAssets> | null;
}): {
  _entity_id?: string;
  _view_id?: string;
  _create_view_id?: string;
  _flow_ids: string[];
  _resolved_entity_id?: string;
  _resolved_view_id?: string;
  _resolved_create_view_id?: string;
  _resolved_flow_ids: string[];
  _resolved_flow_id_map: Record<string, string>;
} {
  const available_entities = exact_runtime_id_list(input._runtime_assets, "_entities");
  const available_views = exact_runtime_id_list(input._runtime_assets, "_views");
  const available_flows = exact_runtime_id_list(input._runtime_assets, "_flows");
  const entity_id =
    canonical_entity_id(read_string(input._primary_structure._entity_id)) ??
    (_xu.is_plain_object(input._primary_structure._xvibe_primary_experience)
      ? canonical_entity_id(input._primary_structure._xvibe_primary_experience._entity_id)
      : undefined);
  const view_candidates =
    entity_id
      ? [
        `${entity_id}-list`,
        `${entity_id}_list`,
        `${entity_id}-table`,
        `${entity_id}_table`,
        read_string(input._primary_structure._view_id),
        _xu.is_plain_object(input._primary_structure._xvibe_primary_experience)
          ? read_string(input._primary_structure._xvibe_primary_experience._view_id)
          : undefined,
      ]
      : [
        read_string(input._primary_structure._view_id),
        _xu.is_plain_object(input._primary_structure._xvibe_primary_experience)
          ? read_string(input._primary_structure._xvibe_primary_experience._view_id)
          : undefined,
      ];
  const resolved_view_id =
    resolve_runtime_id({
      _available_ids: available_views,
      _requested_ids: view_candidates,
    });
  const create_view_candidates =
    entity_id
      ? [
        `create-${entity_id}`,
        `create_${entity_id}`,
        `${entity_id}-create`,
        `${entity_id}_create`,
      ]
      : [];
  const resolved_create_view_id =
    resolve_runtime_id({
      _available_ids: available_views,
      _requested_ids: create_view_candidates,
    });
  const flow_ids =
    read_string_array(input._primary_structure._flow_ids).length > 0
      ? read_string_array(input._primary_structure._flow_ids)
      : _xu.is_plain_object(input._primary_structure._xvibe_primary_experience)
        ? read_string_array(input._primary_structure._xvibe_primary_experience._flow_ids)
        : [];
  const canonicalized_flow_ids =
    entity_id
      ? flow_ids.map((flow_id) =>
        entity_lookup_aliases(entity_id).reduce(
          (next, alias) => next.replaceAll(alias, entity_id),
          flow_id,
        )
      )
      : [];
  const candidate_flow_ids =
    flow_ids.length > 0
      ? unique_strings([...flow_ids, ...canonicalized_flow_ids])
      : !entity_id
        ? []
        : [
          `create-${entity_id}`,
          `create_${entity_id}`,
          `add_${entity_id}`,
          `add-${entity_id}`,
          `edit_${entity_id}`,
          `edit-${entity_id}`,
          `update_${entity_id}`,
          `update-${entity_id}`,
          `delete_${entity_id}`,
          `delete-${entity_id}`,
        ];
  const flow_alias_candidates = (flow_id: string): string[] => {
    if (!entity_id) return [flow_id];
    const normalized = normalize_id(flow_id) ?? "";
    if (/^(?:add|create|log|capture|record)_/u.test(normalized)) {
      return [flow_id, `create-${entity_id}`, `create_${entity_id}`, `add-${entity_id}`, `add_${entity_id}`];
    }
    if (/^(?:edit|update)_/u.test(normalized)) {
      return [flow_id, `update-${entity_id}`, `update_${entity_id}`, `edit-${entity_id}`, `edit_${entity_id}`];
    }
    if (/^(?:delete|remove)_/u.test(normalized)) {
      return [flow_id, `delete-${entity_id}`, `delete_${entity_id}`, `remove-${entity_id}`, `remove_${entity_id}`];
    }
    return [flow_id];
  };
  const resolved_flow_ids = unique_strings(
    candidate_flow_ids
      .map((flow_id) =>
        resolve_runtime_id({
          _available_ids: available_flows,
          _requested_ids: flow_alias_candidates(flow_id),
        })
      )
      .filter((flow_id): flow_id is string => Boolean(flow_id)),
  );
  const resolved_flow_id_map: Record<string, string> = {};
  flow_ids.forEach((flow_id, index) => {
    const resolved =
      resolve_runtime_id({
        _available_ids: available_flows,
        _requested_ids: [
          ...flow_alias_candidates(flow_id),
          ...flow_alias_candidates(canonicalized_flow_ids[index] ?? ""),
        ],
      });
    if (resolved) {
      resolved_flow_id_map[flow_id] = resolved;
      if (canonicalized_flow_ids[index]) {
        resolved_flow_id_map[canonicalized_flow_ids[index]] = resolved;
      }
    }
  });
  const required_crud_flow_id = (flow_id: string): boolean => {
    const normalized = normalize_id(flow_id);
    if (!normalized) return false;
    return /^(?:create|add|log|capture|record|edit|update|delete|remove)_/u.test(normalized);
  };
  const missing_flow_ids =
    flow_ids.length > 0
      ? flow_ids.filter((flow_id, index) =>
        required_crud_flow_id(flow_id) &&
        !resolve_runtime_id({
          _available_ids: available_flows,
          _requested_ids: [
            ...flow_alias_candidates(flow_id),
            ...flow_alias_candidates(canonicalized_flow_ids[index] ?? ""),
          ],
        })
      )
      : candidate_flow_ids.filter((flow_id) =>
        required_crud_flow_id(flow_id) &&
        !resolve_runtime_id({
          _available_ids: available_flows,
          _requested_ids: flow_alias_candidates(flow_id),
        })
      );
  const view_id =
    resolved_view_id ??
    read_string(input._primary_structure._view_id) ??
    (_xu.is_plain_object(input._primary_structure._xvibe_primary_experience)
      ? read_string(input._primary_structure._xvibe_primary_experience._view_id)
      : undefined);
  const entity_exists =
    entity_id
      ? runtime_entity_exists({
        _available_ids: available_entities,
        _entity_id: entity_id,
      })
      : false;
  return {
    ...(!entity_id || !entity_exists
      ? { _entity_id: entity_id ?? "" }
      : {}),
    ...(!view_id || !resolved_view_id
      ? { _view_id: view_id ?? "" }
      : {}),
    ...(entity_id && !resolved_create_view_id
      ? { _create_view_id: create_view_candidates[0] ?? "" }
      : {}),
    _flow_ids: missing_flow_ids,
    ...(entity_id && entity_exists ? { _resolved_entity_id: entity_id } : {}),
    ...(resolved_view_id ? { _resolved_view_id: resolved_view_id } : {}),
    ...(resolved_create_view_id ? { _resolved_create_view_id: resolved_create_view_id } : {}),
    _resolved_flow_ids: resolved_flow_ids,
    _resolved_flow_id_map: resolved_flow_id_map,
  };
}

function apply_resolved_primary_runtime_bindings(input: {
  _primary_structure: Record<string, any>;
  _resolved_entity_id: string;
  _resolved_view_id: string;
  _resolved_create_view_id?: string;
  _resolved_flow_ids: string[];
  _resolved_flow_id_map: Record<string, string>;
}): Record<string, any> {
  const next = clone_json(input._primary_structure);
  next._entity_id = input._resolved_entity_id;
  next._view_id = input._resolved_view_id;
  if (input._resolved_create_view_id) {
    next._create_view_id = input._resolved_create_view_id;
  }
  next._flow_ids = input._resolved_flow_ids;
  if (_xu.is_plain_object(next._xvibe_primary_experience)) {
    next._xvibe_primary_experience._entity_id = input._resolved_entity_id;
    next._xvibe_primary_experience._view_id = input._resolved_view_id;
    if (input._resolved_create_view_id) {
      next._xvibe_primary_experience._create_view_id = input._resolved_create_view_id;
    }
    next._xvibe_primary_experience._flow_ids = input._resolved_flow_ids;
  }

  const children = Array.isArray(next._children) ? next._children : [];
  for (const child of children) {
    if (!_xu.is_plain_object(child)) continue;
    if (child._id === "starter-adaptation-primary-list") {
      child._entity_id = input._resolved_entity_id;
      child._data_source = canonical_entity_records_data_source(input._resolved_entity_id);
    }
    if (child._id === "starter-adaptation-primary-runtime-view") {
      child._entity_id = input._resolved_entity_id;
      child._view_id = input._resolved_view_id;
      child._on_mount = entity_records_load_command(input._resolved_entity_id);
      const table = find_node_by_id(child, "starter-adaptation-primary-table");
      if (table) {
        table._entity = input._resolved_entity_id;
        table._entity_id = input._resolved_entity_id;
        table._data_source = canonical_entity_records_data_source(input._resolved_entity_id);
        table._xvibe_source_view_id = input._resolved_view_id;
      }
    }
    if (child._id === "starter-adaptation-primary-create-view" && input._resolved_create_view_id) {
      child._view_id = input._resolved_create_view_id;
    }
    if (child._id === "starter-adaptation-lifecycle-status") {
      child._entity_id = input._resolved_entity_id;
    }
  }
  rewrite_primary_flow_references({
    _value: next,
    _flow_id_map: input._resolved_flow_id_map,
    _create_view_id: input._resolved_create_view_id,
  });
  return next;
}

function rewrite_primary_flow_references(input: {
  _value: unknown;
  _flow_id_map: Record<string, string>;
  _create_view_id?: string;
}): void {
  if (Array.isArray(input._value)) {
    for (const child of input._value) {
      rewrite_primary_flow_references({
        _value: child,
        _flow_id_map: input._flow_id_map,
        _create_view_id: input._create_view_id,
      });
    }
    return;
  }
  if (!_xu.is_plain_object(input._value)) return;

  const node = input._value as Record<string, any>;
  const direct_flow_id = read_string(node._flow_id);
  if (direct_flow_id && input._flow_id_map[direct_flow_id]) {
    node._flow_id = input._flow_id_map[direct_flow_id];
  }
  if (_xu.is_plain_object(node._flow)) {
    const nested_flow_id = read_string(node._flow._id);
    if (nested_flow_id && input._flow_id_map[nested_flow_id]) {
      node._flow._id = input._flow_id_map[nested_flow_id];
    }
  }
  if (_xu.is_plain_object(node._xvibe_action)) {
    const action_flow_id = read_string(node._xvibe_action._flow_id);
    if (action_flow_id && input._flow_id_map[action_flow_id]) {
      node._xvibe_action._flow_id = input._flow_id_map[action_flow_id];
    }
    if (
      node._xvibe_action._kind === "add" &&
      input._create_view_id
    ) {
      node._xvibe_action._view_id = input._create_view_id;
      node._view_id = input._create_view_id;
      node._target_view_id = input._create_view_id;
      node._on = {
        ...(_xu.is_plain_object(node._on) ? node._on : {}),
        click: {
          _module: "xvm",
          _op: "navigate",
          _params: {
            _to: input._create_view_id,
          },
        },
      };
    }
  }

  for (const child of Object.values(node)) {
    rewrite_primary_flow_references({
      _value: child,
      _flow_id_map: input._flow_id_map,
      _create_view_id: input._create_view_id,
    });
  }
}

function remove_unresolved_primary_actions(input: {
  _value: unknown;
  _resolved_flow_ids: Set<string>;
}): unknown {
  if (Array.isArray(input._value)) {
    return input._value
      .map((item) =>
        remove_unresolved_primary_actions({
          _value: item,
          _resolved_flow_ids: input._resolved_flow_ids,
        })
      )
      .filter((item) => item !== undefined);
  }
  if (!_xu.is_plain_object(input._value)) return input._value;

  const node = input._value as Record<string, any>;
  const action_flow =
    _xu.is_plain_object(node._xvibe_action)
      ? read_string(node._xvibe_action._flow_id)
      : undefined;
  const direct_flow = read_string(node._flow_id);
  const nested_flow =
    _xu.is_plain_object(node._flow) ? read_string(node._flow._id) : undefined;
  const flow_ids = [action_flow, direct_flow, nested_flow]
    .filter((flow_id): flow_id is string => Boolean(flow_id));
  const navigates_to_create =
    _xu.is_plain_object(node._xvibe_action) &&
    node._xvibe_action._kind === "add" &&
    _xu.is_plain_object(node._on?.click?._params) &&
    typeof node._on.click._params._to === "string" &&
    node._on.click._params._to.length > 0;
  if (
    _xu.is_plain_object(node._xvibe_action) &&
    !navigates_to_create &&
    flow_ids.length > 0 &&
    !flow_ids.some((flow_id) => input._resolved_flow_ids.has(flow_id))
  ) {
    return undefined;
  }

  if (!_xu.is_plain_object(node._xvibe_action)) {
    if (direct_flow && !input._resolved_flow_ids.has(direct_flow)) {
      delete node._flow_id;
    }
    if (nested_flow && !input._resolved_flow_ids.has(nested_flow)) {
      delete node._flow;
    }
  }

  const next: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(node)) {
    const value = remove_unresolved_primary_actions({
      _value: child,
      _resolved_flow_ids: input._resolved_flow_ids,
    });
    if (value !== undefined) next[key] = value;
  }
  return next;
}

function find_nodes_by_id(value: unknown, id: string): Record<string, any>[] {
  if (Array.isArray(value)) {
    return value.flatMap((item) => find_nodes_by_id(item, id));
  }
  if (!_xu.is_plain_object(value)) return [];
  const current = value._id === id ? [value as Record<string, any>] : [];
  return [
    ...current,
    ...Object.values(value).flatMap((child) => find_nodes_by_id(child, id)),
  ];
}

function primary_object_title(input: {
  _entity_title: string;
  _app_label: string;
}): string {
  const entity_title = title_case(input._entity_title.replace(/[-_]+/gu, " "));
  const app_words = new Set(
    normalize_text(input._app_label)
      .split(/\s+/u)
      .filter((word) => !["app", "list", "tracker", "management", "manager", "crm"].includes(word)),
  );
  const words = entity_title.split(/\s+/u);
  const filtered = words.filter((word) => !app_words.has(word.toLowerCase()));
  return filtered.length > 0 ? filtered.join(" ") : entity_title;
}

function semantic_primary_subtitle(input: {
  _plan: Record<string, any>;
  _app_label: string;
  _object_title: string;
}): string {
  return read_string(input._plan._summary) ??
    read_string(input._plan._goal) ??
    `Manage ${plural_label(input._object_title).toLowerCase()} in ${input._app_label}.`;
}

function semantic_has_separate_history(plan: Record<string, any>): boolean {
  const text = normalize_text(JSON.stringify(plan));
  if (/\b(?:keep|remain|visible|show)\b[\s\S]{0,80}\b(?:main list|same list|primary list)\b/u.test(text)) {
    return false;
  }
  if (semantic_items(plan, "_views").some((view) =>
    /\bhistory\b/u.test(normalize_text([
      semantic_item_id(view),
      semantic_item_title(view),
      view._purpose,
    ].filter(Boolean).join(" ")))
  )) {
    return true;
  }
  return /\b(?:separate|history view|move .* history|archive .* history)\b/u.test(text);
}

function primary_display_model(input: {
  _plan: Record<string, any>;
  _app_label: string;
  _primary_structure: Record<string, any>;
}): {
  _page_title: string;
  _page_subtitle: string;
  _object_title: string;
  _object_plural: string;
  _primary_action_label: string;
  _search_placeholder: string;
  _status_options: Record<string, any>[];
  _keep_history_region: boolean;
  _create_view_id?: string;
  _create_flow_id?: string;
} {
  const runtime_view =
    find_node_by_id(input._primary_structure, "starter-adaptation-primary-runtime-view");
  const entity_title =
    read_string(runtime_view?._title) ??
    title_case((read_string(input._primary_structure._entity_id) ?? "record").replace(/[-_]+/gu, " "));
  const object_title = primary_object_title({
    _entity_title: entity_title,
    _app_label: input._app_label,
  });
  const lifecycle =
    _xu.is_plain_object(input._primary_structure._xvibe_primary_experience?._lifecycle)
      ? input._primary_structure._xvibe_primary_experience._lifecycle as Record<string, any>
      : {};
  const states = read_string_array(lifecycle._states);
  const create_flow_id =
    read_string_array(input._primary_structure._flow_ids)
      .find((flow_id) => /^(?:create|add)[-_]/u.test(flow_id));
  return {
    _page_title:
      read_string(input._primary_structure._title) ??
      title_case(input._app_label),
    _page_subtitle: semantic_primary_subtitle({
      _plan: input._plan,
      _app_label: input._app_label,
      _object_title: object_title,
    }),
    _object_title: object_title,
    _object_plural: plural_label(object_title),
    _primary_action_label: `Add ${object_title}`,
    _search_placeholder: `Search ${plural_label(object_title).toLowerCase()}...`,
    _status_options: [
      { _id: "all", _label: "All" },
      ...states.map((state) => ({
        _id: state,
        _label: field_label_from_id(state),
      })),
    ],
    _keep_history_region: semantic_has_separate_history(input._plan),
    ...(read_string(input._primary_structure._create_view_id)
      ? { _create_view_id: read_string(input._primary_structure._create_view_id) }
      : {}),
    ...(create_flow_id ? { _create_flow_id: create_flow_id } : {}),
  };
}

function remove_role_nodes(input: {
  _value: unknown;
  _remove_ids: Set<string>;
  _preserve_ids: Set<string>;
  _removed: Set<string>;
}): unknown {
  if (Array.isArray(input._value)) {
    const next: unknown[] = [];
    for (const item of input._value) {
      if (
        _xu.is_plain_object(item) &&
        typeof item._id === "string" &&
        input._remove_ids.has(item._id) &&
        !input._preserve_ids.has(item._id)
      ) {
        input._removed.add(item._id);
        continue;
      }
      next.push(remove_role_nodes({
        _value: item,
        _remove_ids: input._remove_ids,
        _preserve_ids: input._preserve_ids,
        _removed: input._removed,
      }));
    }
    return next;
  }
  if (!_xu.is_plain_object(input._value)) return input._value;
  if (
    typeof input._value._id === "string" &&
    input._remove_ids.has(input._value._id) &&
    !input._preserve_ids.has(input._value._id)
  ) {
    input._removed.add(input._value._id);
    return undefined;
  }

  const next: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(input._value)) {
    const child_value = remove_role_nodes({
      _value: child,
      _remove_ids: input._remove_ids,
      _preserve_ids: input._preserve_ids,
      _removed: input._removed,
    });
    if (child_value !== undefined) {
      next[key] = child_value;
    }
  }
  return next;
}

function adapt_starter_anchor_nodes(input: {
  _value: unknown;
  _targets: XVibeStarterMetadata["_adaptation_targets"];
  _display: ReturnType<typeof primary_display_model>;
}): void {
  if (Array.isArray(input._value)) {
    for (const child of input._value) {
      adapt_starter_anchor_nodes({
        _value: child,
        _targets: input._targets,
        _display: input._display,
      });
    }
    return;
  }
  if (!_xu.is_plain_object(input._value)) return;
  const node = input._value as Record<string, any>;
  const id = read_string(node._id);
  if (id && input._targets._title_object_ids.includes(id)) {
    node._text = input._display._page_title;
    if (typeof node._title === "string") node._title = input._display._page_title;
  }
  if (id && input._targets._page_subtitle_object_ids.includes(id)) {
    node._text = input._display._page_subtitle;
    if (typeof node._title === "string") node._title = input._display._page_subtitle;
  }
  if (id && input._targets._navigation_object_ids.includes(id)) {
    node._items = [{ _id: "starter-adaptation-primary-nav", _label: input._display._page_title }];
  }
  if (id && input._targets._primary_action_object_ids.includes(id)) {
    node._text = input._display._primary_action_label;
    node._label = input._display._primary_action_label;
    if (input._display._create_flow_id) {
      node._flow = {
        _id: input._display._create_flow_id,
        _params: {
          _action: "add",
        },
      };
    }
    if (input._display._create_view_id) {
      node._target_view_id = input._display._create_view_id;
      node._on = {
        ...(_xu.is_plain_object(node._on) ? node._on : {}),
        click: {
          _module: "xvm",
          _op: "navigate",
          _params: {
            _to: input._display._create_view_id,
          },
        },
      };
    }
  }
  if (id && input._targets._search_control_object_ids.includes(id)) {
    node._placeholder = input._display._search_placeholder;
    node._entity_id = read_string(node._entity_id) ?? undefined;
  }
  if (id && input._targets._status_filter_object_ids.includes(id)) {
    node._options = input._display._status_options;
  }
  if (
    id &&
    input._targets._history_region_object_ids.includes(id) &&
    !input._display._keep_history_region
  ) {
    node._hidden = true;
  }

  for (const child of Object.values(node)) {
    adapt_starter_anchor_nodes({
      _value: child,
      _targets: input._targets,
      _display: input._display,
    });
  }
}

function apply_primary_display_to_structure(input: {
  _primary_structure: Record<string, any>;
  _display: ReturnType<typeof primary_display_model>;
}): Record<string, any> {
  const next = clone_json(input._primary_structure);
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) {
      for (const child of value) visit(child);
      return;
    }
    if (!_xu.is_plain_object(value)) return;
    const node = value as Record<string, any>;
    if (_xu.is_plain_object(node._xvibe_action) && node._xvibe_action._kind === "add") {
      node._text = input._display._primary_action_label;
      node._label = input._display._primary_action_label;
    }
    if (node._id === "starter-adaptation-primary-search") {
      node._placeholder = input._display._search_placeholder;
    }
    if (node._id === "starter-adaptation-primary-status-filter") {
      node._options = input._display._status_options;
    }
    for (const child of Object.values(node)) visit(child);
  };
  visit(next);
  return next;
}

function compose_primary_content_container(input: {
  _container: Record<string, any>;
  _starter: XVibeStarterMetadata;
  _primary_structure: Record<string, any>;
  _display: ReturnType<typeof primary_display_model>;
  _removed_ids: Set<string>;
}): Record<string, any> {
  const preserve_ids = new Set(input._starter._preserve_object_ids);
  const history_ids = new Set(input._starter._adaptation_targets._history_region_object_ids);
  const role_remove_ids = new Set([
    ...input._starter._replaceable_object_ids.filter((id) =>
      !(input._display._keep_history_region && history_ids.has(id))
    ),
    ...input._starter._adaptation_targets._primary_content_object_ids,
    ...(input._display._keep_history_region
      ? []
      : input._starter._adaptation_targets._history_region_object_ids),
  ]);
  const cleaned =
    remove_role_nodes({
      _value: remove_existing_adaptation_nodes(input._container),
      _remove_ids: role_remove_ids,
      _preserve_ids: preserve_ids,
      _removed: input._removed_ids,
    });
  const container =
    _xu.is_plain_object(cleaned)
      ? clone_json(cleaned) as Record<string, any>
      : clone_json(input._container);
  adapt_starter_anchor_nodes({
    _value: container,
    _targets: input._starter._adaptation_targets,
    _display: input._display,
  });
  const current_children = Array.isArray(container._children)
    ? container._children.filter((item: unknown) =>
      !_xu.is_plain_object(item) ||
      item._id !== "starter-adaptation-primary-experience"
    )
    : [];
  container._children = [
    ...current_children,
    input._primary_structure,
  ];
  return container;
}

export function build_primary_experience_composition_plan(input: {
  _app_id: string;
  _env: string;
  _project_memory?: Partial<XVibeProjectMemory> | null;
  _runtime_assets?: Partial<XVibeRuntimeAssets> | null;
  _runtime_skills?: unknown;
  _current_view?: unknown;
  _starter_adaptation?: Record<string, any> | null;
}): XVibePrimaryExperienceCompositionPlan {
  const starter =
    normalize_starter_metadata(input._starter_adaptation?._starter_metadata) ??
    normalize_starter_metadata(input._starter_adaptation) ??
    starter_metadata_from_context({
      _project_memory: input._project_memory,
      _runtime_assets: input._runtime_assets,
    });
  if (!starter) {
    return {
      _ok: false,
      _status: "failed",
      _code: "E_XVIBE_PRIMARY_EXPERIENCE_METADATA_MISSING",
      _stage: "metadata",
      _message: "Primary experience composition requires starter metadata.",
    };
  }
  const primary_experience_contract =
    _xu.is_plain_object(starter._primary_experience)
      ? starter._primary_experience
      : undefined;
  const supports_primary_composition =
    Boolean(primary_experience_contract) ||
    starter._adaptation_strategy === "adapt-entry-dashboard";
  if (!supports_primary_composition) {
    return {
      _ok: false,
      _status: "failed",
      _code: "E_XVIBE_PRIMARY_EXPERIENCE_STARTER_UNSUPPORTED",
      _stage: "metadata",
      _message: "Primary experience composition requires starter composition metadata.",
      _starter_id: starter._starter_id,
      _target_view_id: starter._entry_view_id,
    };
  }

  const target_view_id =
    read_string(input._starter_adaptation?._target_view_id) ??
    read_string(primary_experience_contract?._entry_view_id) ??
    starter._entry_view_id ??
    "main";
  const content_container_id =
    read_string(primary_experience_contract?._content_container_id) ??
    starter._adaptation_targets._content_container_id;
  if (!_xu.is_plain_object(input._current_view)) {
    return {
      _ok: false,
      _status: "waiting",
      _code: "E_XVIBE_PRIMARY_EXPERIENCE_VIEW_MISSING",
      _stage: "validation",
      _message: "Primary experience composition is waiting for the adapted starter view.",
      _starter_id: starter._starter_id,
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
      _recoverable: true,
    };
  }
  if (read_string(input._current_view._id) !== target_view_id) {
    return {
      _ok: false,
      _status: "failed",
      _code: "E_XVIBE_PRIMARY_EXPERIENCE_ENTRY_VIEW_MISMATCH",
      _stage: "validation",
      _message: "Primary experience composition must target the selected starter entry view.",
      _starter_id: starter._starter_id,
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
    };
  }
  const content_container =
    find_node_by_id(input._current_view, content_container_id);
  if (!content_container) {
    return {
      _ok: false,
      _status: "waiting",
      _code: "E_XVIBE_PRIMARY_EXPERIENCE_CONTAINER_MISSING",
      _stage: "validation",
      _message: "Primary experience composition is waiting for the declared starter content container.",
      _starter_id: starter._starter_id,
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
      _recoverable: true,
    };
  }
  const existing_primary =
    find_nodes_by_id(input._current_view, "starter-adaptation-primary-experience");
  if (existing_primary.length > 0) {
    const completion = verify_primary_experience_operational_completion({
      _project_memory: input._project_memory,
      _runtime_assets: input._runtime_assets,
      _current_view: input._current_view,
    });
    if (completion._complete) {
      return {
        _ok: true,
        _status: "completed",
        _starter_id: starter._starter_id,
        _target_view_id: target_view_id,
        _content_container_id: content_container_id,
        _primary_experience_id: "starter-adaptation-primary-experience",
      };
    }
    if (completion._reason === "duplicate_primary_experience") {
      return {
        _ok: false,
        _status: "failed",
        _code: "E_XVIBE_PRIMARY_EXPERIENCE_DUPLICATE",
        _stage: "validation",
        _message: "Primary experience composition found duplicate inserted experiences.",
        _starter_id: starter._starter_id,
        _target_view_id: target_view_id,
        _content_container_id: content_container_id,
        _details: {
          _primary_experience_count: existing_primary.length,
        },
      };
    }
  }

  const plan = semantic_plan(input._project_memory);
  const app_label = app_label_from_memory(input._project_memory);
  let primary_structure =
    starter_adaptation_primary_structure({
      _plan: plan,
      _app_label: app_label,
      _starter_id: starter._starter_id,
      _runtime_assets: input._runtime_assets,
    });
  const missing_runtime_bindings =
    missing_primary_runtime_bindings({
      _primary_structure: primary_structure,
      _runtime_assets: input._runtime_assets,
    });
  if (
    missing_runtime_bindings._entity_id ||
    missing_runtime_bindings._view_id ||
    missing_runtime_bindings._create_view_id ||
    missing_runtime_bindings._flow_ids.length > 0
  ) {
    return {
      _ok: false,
      _status: "waiting",
      _code: "E_XVIBE_RUNTIME_ARTIFACTS_MISSING",
      _stage: "validation",
      _message: "Primary experience composition is waiting for existing CRUD runtime artifacts.",
      _starter_id: starter._starter_id,
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
      _recoverable: true,
      _details: {
        ...(missing_runtime_bindings._entity_id
          ? { _missing_entity_id: missing_runtime_bindings._entity_id }
          : {}),
        ...(missing_runtime_bindings._view_id
          ? { _missing_view_id: missing_runtime_bindings._view_id }
          : {}),
        ...(missing_runtime_bindings._create_view_id
          ? { _missing_create_view_id: missing_runtime_bindings._create_view_id }
          : {}),
        _missing_flow_ids: missing_runtime_bindings._flow_ids,
        _recommended_next_guide_action: "Run the Guide action that creates the missing CRUD runtime artifacts, then retry compose primary experience.",
      },
    };
  }

  primary_structure =
    apply_resolved_primary_runtime_bindings({
      _primary_structure: primary_structure,
      _resolved_entity_id: missing_runtime_bindings._resolved_entity_id ?? "",
      _resolved_view_id: missing_runtime_bindings._resolved_view_id ?? "",
      _resolved_create_view_id: missing_runtime_bindings._resolved_create_view_id,
      _resolved_flow_ids: missing_runtime_bindings._resolved_flow_ids,
      _resolved_flow_id_map: missing_runtime_bindings._resolved_flow_id_map,
    });
  const has_explicit_referenced_views =
    Array.isArray((input._runtime_assets as any)?._referenced_views) ||
    Array.isArray((input._runtime_assets as any)?._loaded_views);
  const source_view_refreshed =
    refresh_primary_runtime_table_from_source({
      _primary_structure: primary_structure,
      _runtime_assets: input._runtime_assets,
    });
  if (has_explicit_referenced_views && !source_view_refreshed) {
    return {
      _ok: false,
      _status: "waiting",
      _code: "E_XVIBE_PRIMARY_EXPERIENCE_SOURCE_VIEW_MISSING",
      _stage: "validation",
      _message: "Primary experience composition is waiting for the generated source view to embed.",
      _starter_id: starter._starter_id,
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
      _recoverable: true,
      _details: {
        _missing_source_view_id: read_string(primary_structure._view_id) ?? "",
      },
    };
  }

  const display =
    primary_display_model({
      _plan: plan,
      _app_label: app_label,
      _primary_structure: primary_structure,
    });
  primary_structure =
    apply_primary_display_to_structure({
      _primary_structure: primary_structure,
      _display: display,
    });
  resolve_primary_flow_refs_in_place({
    _value: primary_structure,
    _available_flows: exact_runtime_id_list(input._runtime_assets, "_flows"),
    _entity_id: read_string(primary_structure._entity_id),
  });
  const removed_ids = new Set<string>();
  const composed_container =
    compose_primary_content_container({
      _container: content_container,
      _starter: starter,
      _primary_structure: primary_structure,
      _display: display,
      _removed_ids: removed_ids,
    });
  resolve_primary_flow_refs_in_place({
    _value: composed_container,
    _available_flows: exact_runtime_id_list(input._runtime_assets, "_flows"),
    _entity_id: read_string(primary_structure._entity_id),
  });
  const unresolved_refs =
    unresolved_primary_reference_ids({
      _value: primary_structure,
      _runtime_assets: input._runtime_assets,
      _entity_id: read_string(primary_structure._entity_id),
    });
  if (
    unresolved_refs._entity_ids.length > 0 ||
    unresolved_refs._view_ids.length > 0 ||
    unresolved_refs._flow_ids.length > 0
  ) {
    return {
      _ok: false,
      _status: "failed",
      _code: "E_XVIBE_PRIMARY_EXPERIENCE_REFERENCE_UNRESOLVED",
      _stage: "validation",
      _message: "Primary experience composition has unresolved runtime references.",
      _starter_id: starter._starter_id,
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
      _details: {
        ...(unresolved_refs._entity_ids.length > 0
          ? { _unresolved_entity_ids: unresolved_refs._entity_ids }
          : {}),
        ...(unresolved_refs._view_ids.length > 0
          ? { _unresolved_view_ids: unresolved_refs._view_ids }
          : {}),
        ...(unresolved_refs._flow_ids.length > 0
          ? { _unresolved_flow_ids: unresolved_refs._flow_ids }
          : {}),
      },
    };
  }

  const target_type =
    read_string(content_container._type) ?? (content_container_id === target_view_id ? "view" : "scroll");
  const root_content_container =
    content_container_id === target_view_id ||
    (content_container_id === "main" && target_view_id === "main");
  const composed_view =
    root_content_container
      ? composed_container
      : replace_node_by_id(input._current_view, content_container_id, composed_container);
  repairKnownUnsupportedXuiCompositions(composed_view);
  const renderability =
    validate_primary_experience_renderability({
      _view: composed_view,
      _runtime_assets: input._runtime_assets,
      _runtime_skills: input._runtime_skills,
      _root_view_id: target_view_id,
      _primary_experience_id: "starter-adaptation-primary-experience",
      _content_container_id: content_container_id,
    });
  if (!renderability._ok) {
    return {
      _ok: false,
      _status: "failed",
      _code: renderability._code ?? "E_XVIBE_PRIMARY_EXPERIENCE_VERIFICATION_FAILED",
      _stage: "validation",
      _message: renderability._message ?? "Primary experience composition prevalidation failed.",
      _starter_id: starter._starter_id,
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
      ...(renderability._details ? { _details: renderability._details } : {}),
    };
  }

  const inserted_primary_structure =
    root_content_container
      ? find_node_by_id(composed_view, "starter-adaptation-primary-experience")
      : undefined;
  if (root_content_container && !inserted_primary_structure) {
    return {
      _ok: false,
      _status: "failed",
      _code: "E_XVIBE_PRIMARY_EXPERIENCE_VERIFICATION_FAILED",
      _stage: "validation",
      _message: "Primary experience composition could not build an insertable root child.",
      _starter_id: starter._starter_id,
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
    };
  }

  const replacement_target_id =
    root_content_container
      ? content_container_id
      : primary_composition_replacement_target_id({
        _current_view: input._current_view,
        _target_view_id: target_view_id,
        _content_container_id: content_container_id,
      });
  const root_replacement_required =
    !root_content_container &&
    primary_composition_requires_root_replacement({
      _current_view: input._current_view,
      _composed_view: composed_view,
      _primary_replacement_target_id: replacement_target_id,
    });
  const operation_target_id =
    root_replacement_required ? target_view_id : replacement_target_id;
  const replacement_node =
    root_content_container
      ? undefined
      : root_replacement_required
        ? composed_view
        : find_node_by_id(composed_view, replacement_target_id);
  if (!root_content_container && !replacement_node) {
    return {
      _ok: false,
      _status: "failed",
      _code: "E_XVIBE_PRIMARY_EXPERIENCE_REPLACEMENT_TARGET_MISSING",
      _stage: "validation",
      _message: "Primary experience composition could not build a replaceable XUI object.",
      _starter_id: starter._starter_id,
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
      _details: {
        _replacement_target_id: operation_target_id,
        _source: "primary-experience-composition",
      },
    };
  }
  const replacement_target =
    root_content_container
      ? content_container
      : root_replacement_required
        ? input._current_view
        : find_node_by_id(input._current_view, replacement_target_id);
  const runtime_xui_registry =
    collectXuiTypeRegistry({ _runtime_skills: input._runtime_skills });
  const repaired_primary_structure =
    find_node_by_id(composed_view, "starter-adaptation-primary-experience") ??
    primary_structure;

  const operation = {
    _module: "xvibe",
    _op: "apply-view-edit",
    _params: {
      _app_id: input._app_id,
      _env: input._env,
      _view_id: target_view_id,
      _target_id: operation_target_id,
      _target_type: root_replacement_required ? "view" : read_string(replacement_target?._type) ?? target_type,
      _edit_action: root_content_container ? "add-child" : "replace-object",
      _runtime_xui_types: Array.from(runtime_xui_registry._types).sort(),
      ...(root_content_container
        ? {
          _child: inserted_primary_structure,
          _location: "bottom",
        }
        : { _object_value: replacement_node }),
      _primary_experience_composition: true,
    },
  };
  const operations: Record<string, any>[] = [operation];
  if (!root_content_container && !root_replacement_required && _xu.is_plain_object(composed_view) && _xu.is_plain_object(input._current_view)) {
    const current_root_children =
      Array.isArray(input._current_view._children) ? input._current_view._children : [];
    const composed_root_children =
      Array.isArray(composed_view._children) ? composed_view._children : [];
    for (const child of composed_root_children) {
      if (!_xu.is_plain_object(child)) continue;
      const child_id =
        read_string(child._id);
      if (!child_id || child_id === replacement_target_id) continue;
      const current_child =
        current_root_children.find((item: unknown) =>
          _xu.is_plain_object(item) && read_string(item._id) === child_id
        );
      if (!_xu.is_plain_object(current_child)) continue;
      if (JSON.stringify(current_child) === JSON.stringify(child)) continue;
      operations.push({
        _module: "xvibe",
        _op: "apply-view-edit",
        _params: {
          _app_id: input._app_id,
          _env: input._env,
          _view_id: target_view_id,
          _target_id: child_id,
          _edit_action: "replace-object",
          _runtime_xui_types: Array.from(runtime_xui_registry._types).sort(),
          _object_value: child,
          _primary_experience_composition: true,
          _primary_experience_repair: true,
        },
      });
    }
  }
  const mutation_plan = {
    _type: "mutation-plan",
    _title: "Compose primary experience",
    _goal: `Compose the primary ${app_label} experience after runtime artifacts exist.`,
    _summary: "This deterministic composition inserts the user-facing primary experience into the adapted dashboard shell.",
    _steps: operations.map((item, index) => ({
        _id: index === 0
          ? "compose-primary-experience"
          : `compose-primary-experience-repair-${starter_operation_target_id(item) ?? index}`,
        _title: index === 0 ? "Compose primary experience" : "Repair primary experience shell object",
        _status: "planned",
        _resolution_state: "deterministic",
        _primitive: item,
      })),
    _estimated_mutations: operations.length,
    _executable_steps: operations.length,
    _unsupported_steps: 0,
    _can_apply: true,
    _status: "planned",
    _primary_experience_composition: {
      _status: "composing",
      _starter_id: starter._starter_id,
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
      _runtime_dependencies: {
        _entity_id: read_string(repaired_primary_structure._entity_id) ?? "",
        _view_id: read_string(repaired_primary_structure._view_id) ?? "",
        ...(read_string(repaired_primary_structure._create_view_id)
          ? { _create_view_id: read_string(repaired_primary_structure._create_view_id) }
          : {}),
        _flow_ids: read_string_array(repaired_primary_structure._flow_ids),
      },
      _starter_adaptations: {
        _page_title: display._page_title,
        _page_subtitle: display._page_subtitle,
        _primary_action_label: display._primary_action_label,
        _search_placeholder: display._search_placeholder,
        _status_filter_values: display._status_options.map((option) => option._id),
        _history_region: display._keep_history_region ? "preserved" : "hidden_or_removed",
        _removed_generic_object_ids: [...removed_ids],
      },
      _confirmed_semantic_plan: clone_json(plan),
    },
  };

  return {
    _ok: true,
    _status: "composing",
    _starter_id: starter._starter_id,
    _target_view_id: target_view_id,
    _content_container_id: content_container_id,
    _mutation_plan: mutation_plan,
    _operation: operation,
    _operations: operations,
    _primary_experience: repaired_primary_structure,
    _confirmed_semantic_plan: clone_json(plan),
    _runtime_dependencies: mutation_plan._primary_experience_composition._runtime_dependencies,
  };
}

function find_removed_replaceable_object_ids(input: {
  _view: unknown;
  _replaceable_ids: string[];
  _preserve_ids: string[];
}): string[] {
  const preserve = new Set(input._preserve_ids);
  return unique_strings(
    input._replaceable_ids
      .filter((id) => !preserve.has(id))
      .filter((id) => Boolean(find_node_by_id(input._view, id))),
  );
}

function find_node_id_path(
  value: unknown,
  id: string,
  path: string[] = [],
  seen = new Set<unknown>(),
): string[] | undefined {
  if (value && typeof value === "object") {
    if (seen.has(value)) return undefined;
    seen.add(value);
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = find_node_id_path(item, id, path, seen);
      if (found) return found;
    }
    return undefined;
  }
  if (!_xu.is_plain_object(value)) return undefined;

  const node_id =
    typeof value._id === "string" ? value._id : undefined;
  const next_path = node_id ? [...path, node_id] : path;
  if (node_id === id) return next_path;

  for (const child of Object.values(value)) {
    const found = find_node_id_path(child, id, next_path, seen);
    if (found) return found;
  }
  return undefined;
}

function primary_composition_replacement_target_id(input: {
  _current_view: unknown;
  _target_view_id: string;
  _content_container_id: string;
}): string {
  const view_id =
    _xu.is_plain_object(input._current_view)
      ? read_string(input._current_view._id) ?? input._target_view_id
      : input._target_view_id;
  const path =
    find_node_id_path(input._current_view, input._content_container_id);
  if (!path || path.length < 2) return input._content_container_id;
  if (path[0] === view_id && path[1]) return path[1];
  return input._content_container_id;
}

function primary_composition_requires_root_replacement(input: {
  _current_view: unknown;
  _composed_view: unknown;
  _primary_replacement_target_id: string;
}): boolean {
  if (!_xu.is_plain_object(input._current_view) || !_xu.is_plain_object(input._composed_view)) {
    return false;
  }
  const current_root_children =
    Array.isArray(input._current_view._children) ? input._current_view._children : [];
  const composed_root_children =
    Array.isArray(input._composed_view._children) ? input._composed_view._children : [];
  for (const child of composed_root_children) {
    if (!_xu.is_plain_object(child)) continue;
    const child_id =
      read_string(child._id);
    if (!child_id || child_id === input._primary_replacement_target_id) continue;
    const current_child =
      current_root_children.find((item: unknown) =>
        _xu.is_plain_object(item) && read_string(item._id) === child_id
      );
    if (!_xu.is_plain_object(current_child)) continue;
    if (read_string(current_child._type) !== read_string(child._type)) return true;
  }
  return false;
}

function executable_replaceable_remove_target_ids(input: {
  _view: unknown;
  _replaceable_ids: string[];
  _preserve_ids: string[];
}): string[] {
  const replaceable = new Set(input._replaceable_ids);
  const preserve = new Set(input._preserve_ids);
  return unique_strings(input._replaceable_ids)
    .filter((id) => !preserve.has(id))
    .filter((id) => Boolean(find_node_by_id(input._view, id)))
    .filter((id) => {
      const path = find_node_id_path(input._view, id);
      if (!path) return false;
      return !path.slice(0, -1).some((ancestor_id) =>
        replaceable.has(ancestor_id) && !preserve.has(ancestor_id)
      );
    });
}

function starter_operation_target_id(operation: Record<string, any>): string | undefined {
  const params =
    _xu.is_plain_object(operation._params) ? operation._params : {};
  return read_string(params._target_id);
}

function validate_starter_adaptation_operations(input: {
  _operations: Record<string, any>[];
  _current_view: unknown;
  _target_view_id: string;
  _content_container_id: string;
  _preserve_ids: Set<string>;
  _allow_root_content_container?: boolean;
}): { _ok: true } | { _ok: false; _code: string; _message: string; _details: Record<string, any> } {
  const view_id =
    _xu.is_plain_object(input._current_view)
      ? read_string(input._current_view._id) ?? input._target_view_id
      : input._target_view_id;
  const root_ids = new Set([input._target_view_id, view_id, "main"].filter(Boolean));

  for (const operation of input._operations) {
    const params =
      _xu.is_plain_object(operation._params) ? operation._params as Record<string, any> : {};
    const action = read_string(params._edit_action);
    const target_id = starter_operation_target_id(operation);
    if (!target_id) {
      return {
        _ok: false,
        _code: "E_XVIBE_STARTER_ADAPTATION_TARGET_MISSING",
        _message: "Starter adaptation operation is missing a target object id.",
        _details: { _action: action },
      };
    }
    if (
      root_ids.has(target_id) &&
      !(
        input._allow_root_content_container === true &&
        action === "add-child" &&
        target_id === input._content_container_id
      )
    ) {
      return {
        _ok: false,
        _code: "E_XVIBE_STARTER_ADAPTATION_ROOT_TARGET",
        _message: "Starter adaptation cannot compile an operation targeting the root view.",
        _details: {
          _action: action,
          _target_id: target_id,
          _target_view_id: input._target_view_id,
        },
      };
    }
    if (action === "remove-object" && input._preserve_ids.has(target_id)) {
      return {
        _ok: false,
        _code: "E_XVIBE_STARTER_ADAPTATION_PRESERVED_TARGET_REMOVAL",
        _message: "Starter adaptation cannot remove a preserved starter object.",
        _details: {
          _target_id: target_id,
          _preserve_object_ids: [...input._preserve_ids],
        },
      };
    }
    if (action === "add-child" && target_id !== input._content_container_id) {
      return {
        _ok: false,
        _code: "E_XVIBE_STARTER_ADAPTATION_INVALID_INSERT_TARGET",
        _message: "Starter adaptation primary content must be inserted into the declared content container.",
        _details: {
          _target_id: target_id,
          _content_container_id: input._content_container_id,
        },
      };
    }
    if (!find_node_by_id(input._current_view, target_id)) {
      return {
        _ok: false,
        _code: "E_XVIBE_STARTER_ADAPTATION_TARGET_NOT_FOUND",
        _message: "Starter adaptation operation target does not exist in the current view.",
        _details: {
          _action: action,
          _target_id: target_id,
        },
      };
    }
  }

  return { _ok: true };
}

function starter_allows_root_content_container(input: {
  _starter: XVibeStarterMetadata;
  _target_view_id: string;
  _content_container_id: string;
}): boolean {
  return input._starter._adaptation_strategy === "none" &&
    input._starter._preserve_object_ids.length === 0 &&
    input._starter._replaceable_object_ids.length === 0 &&
    input._content_container_id === input._target_view_id;
}

function remove_starter_replaceable_nodes(input: {
  _value: unknown;
  _replaceable_ids: Set<string>;
  _preserve_ids: Set<string>;
  _removed: Set<string>;
}): unknown {
  if (Array.isArray(input._value)) {
    const next: unknown[] = [];
    for (const item of input._value) {
      if (
        _xu.is_plain_object(item) &&
        typeof item._id === "string" &&
        input._replaceable_ids.has(item._id) &&
        !input._preserve_ids.has(item._id)
      ) {
        input._removed.add(item._id);
        continue;
      }
      next.push(remove_starter_replaceable_nodes({
        _value: item,
        _replaceable_ids: input._replaceable_ids,
        _preserve_ids: input._preserve_ids,
        _removed: input._removed,
      }));
    }
    return next;
  }

  if (!_xu.is_plain_object(input._value)) return input._value;

  if (
    typeof input._value._id === "string" &&
    input._replaceable_ids.has(input._value._id) &&
    !input._preserve_ids.has(input._value._id)
  ) {
    input._removed.add(input._value._id);
    return undefined;
  }

  const next: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(input._value)) {
    const child_value = remove_starter_replaceable_nodes({
      _value: child,
      _replaceable_ids: input._replaceable_ids,
      _preserve_ids: input._preserve_ids,
      _removed: input._removed,
    });
    if (child_value !== undefined) {
      next[key] = child_value;
    }
  }
  return next;
}

function remove_existing_adaptation_nodes(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value
      .filter((item) =>
        !_xu.is_plain_object(item) ||
        item._id !== "starter-adaptation-primary-experience"
      )
      .map(remove_existing_adaptation_nodes);
  }
  if (!_xu.is_plain_object(value)) return value;

  const next: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    next[key] = remove_existing_adaptation_nodes(child);
  }
  return next;
}

function append_primary_structure_to_container(input: {
  _container: Record<string, any>;
  _primary_structure: Record<string, any>;
  _app_label: string;
}): Record<string, any> {
  const container = clone_json(input._container);
  const page_title = find_node_by_id(container, "dashboard-page-title");
  if (page_title) {
    page_title._text = title_case(input._app_label);
  }
  const current_children =
    Array.isArray(container._children)
      ? container._children.filter((item: unknown) =>
        !_xu.is_plain_object(item) ||
        item._id !== "starter-adaptation-primary-experience"
      )
      : [];
  container._children = [
    ...current_children,
    input._primary_structure,
  ];
  return container;
}

function replace_node_by_id(value: unknown, id: string, replacement: Record<string, any>): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => replace_node_by_id(item, id, replacement));
  }
  if (!_xu.is_plain_object(value)) return value;
  if (value._id === id) return clone_json(replacement);

  const next: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    next[key] = replace_node_by_id(child, id, replacement);
  }
  return next;
}

function node_contains_id(value: unknown, id: string): boolean {
  return Boolean(find_node_by_id(value, id));
}

export function evaluate_starter_to_plan_delta(input: {
  _project_memory?: Partial<XVibeProjectMemory> | null;
  _runtime_assets?: Partial<XVibeRuntimeAssets> | null;
}): XVibeStarterPlanDelta | undefined {
  const starter = starter_metadata_from_context(input);
  if (!starter || starter._adaptation_strategy === "none") return undefined;

  const plan = semantic_plan(input._project_memory);
  const app_label = app_label_from_memory(input._project_memory);
  const missing = {
    _entities: missing_semantic_ids({
      _plan: plan,
      _assets: input._runtime_assets,
      _key: "_entities",
    }),
    _views: missing_semantic_ids({
      _plan: plan,
      _assets: input._runtime_assets,
      _key: "_views",
    }),
    _flows: missing_semantic_ids({
      _plan: plan,
      _assets: input._runtime_assets,
      _key: "_flows",
    }),
  };
  const title = `Adapt the ${starter._starter_id} for your ${app_label}`;
  const target_view_id = starter._entry_view_id || "main";
  const prompt =
    starter._adaptation_strategy === "adapt-entry-dashboard"
      ? `Update the existing ${target_view_id} dashboard starter shell for ${app_label}. Preserve the reusable shell, theme selector, navigation, and responsive layout. Remove generic dashboard metrics, records, activity, and settings content before composing the primary experience.`
      : `Adapt the existing ${target_view_id} view into a ${app_label} experience while preserving reusable starter structure.`;

  return {
    _starter: starter,
    _target_view_id: target_view_id,
    _app_label: app_label,
    _confirmed_semantic_plan: clone_json(plan),
    _reusable_object_ids: starter._preserve_object_ids,
    _mismatched_generic_object_ids: starter._replaceable_object_ids,
    _obsolete_object_ids: starter._replaceable_object_ids,
    _missing_artifacts: missing,
    _recommended_first_step: {
      _title: title,
      _prompt: prompt,
    },
    _subsequent_steps: [
      ...missing._entities.map((id) => `Set up ${id.replace(/_/gu, " ")}`),
      ...missing._views.map((id) => `Complete ${id.replace(/_/gu, " ")} view`),
      ...missing._flows.map((id) => `Add ${id.replace(/_/gu, " ")} behavior`),
    ],
    _confidence: 0.9,
    _source: "starter-metadata",
  };
}

export function starter_adaptation_completion_criteria(input: {
  _starter: XVibeStarterMetadata;
  _target_view_id: string;
  _semantic_terms: string[];
}): Record<string, any> {
  return {
    _target_view_id: input._target_view_id,
    _main_view_remains_entry_view: true,
    _preserved_object_ids_must_exist: input._starter._preserve_object_ids,
    _generic_replaceable_object_ids_absent_or_repurposed:
      input._starter._replaceable_object_ids,
    _semantic_terms_required: input._semantic_terms,
  };
}

export function build_starter_adaptation_execution_plan(input: {
  _app_id: string;
  _env: string;
  _project_memory?: Partial<XVibeProjectMemory> | null;
  _runtime_assets?: Partial<XVibeRuntimeAssets> | null;
  _current_view?: unknown;
  _starter_adaptation?: Record<string, any> | null;
}): XVibeStarterAdaptationExecutionPlan {
  const starter =
    normalize_starter_metadata(input._starter_adaptation?._starter_metadata) ??
    normalize_starter_metadata(input._starter_adaptation) ??
    starter_metadata_from_context({
      _project_memory: input._project_memory,
      _runtime_assets: input._runtime_assets,
    });
  if (!starter) {
    return {
      _ok: false,
      _status: "failed",
      _code: "E_XVIBE_STARTER_ADAPTATION_METADATA_MISSING",
      _stage: "metadata",
      _message: "Starter adaptation metadata is required.",
    };
  }
  const target_view_id =
    read_string(input._starter_adaptation?._target_view_id) ??
    starter._entry_view_id ??
    "main";
  const content_container_id =
    starter._adaptation_targets._content_container_id;
  const allow_root_content_container =
    starter_allows_root_content_container({
      _starter: starter,
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
    });
  if (starter._adaptation_strategy === "none") {
    return {
      _ok: false,
      _status: "failed",
      _code: "E_XVIBE_STARTER_ADAPTATION_NOT_REQUIRED",
      _stage: "metadata",
      _message: "The selected starter does not require adaptation.",
      _starter_id: starter._starter_id,
      _target_view_id: target_view_id,
    };
  }
  const completion =
    verify_starter_adaptation_completion({
      _project_memory: input._project_memory,
      _runtime_assets: {
        ...(input._runtime_assets ?? {}),
        _starter: starter,
      },
      _current_view: input._current_view,
    });
  if (completion._complete) {
    return {
      _ok: true,
      _status: "completed",
      _starter_id: starter._starter_id,
      _target_view_id: target_view_id,
      _preserved_object_ids: completion._preserved_object_ids,
      _removed_object_ids: starter._replaceable_object_ids,
      _added_object_ids: [],
      _completion: completion,
    };
  }

  if (!_xu.is_plain_object(input._current_view)) {
    return {
      _ok: false,
      _status: "failed",
      _code: "E_XVIBE_STARTER_ADAPTATION_VIEW_MISSING",
      _stage: "validation",
      _message: "The starter entry view could not be loaded.",
      _starter_id: starter._starter_id,
      _target_view_id: target_view_id,
      _preserved_object_ids: starter._preserve_object_ids,
    };
  }

  const view_id = read_string(input._current_view._id);
  if (view_id !== target_view_id) {
    return {
      _ok: false,
      _status: "failed",
      _code: "E_XVIBE_STARTER_ADAPTATION_ENTRY_VIEW_MISMATCH",
      _stage: "validation",
      _message: "Starter adaptation must target the selected starter entry view.",
      _starter_id: starter._starter_id,
      _target_view_id: target_view_id,
      _preserved_object_ids: starter._preserve_object_ids,
    };
  }

  const missing_preserved =
    starter._preserve_object_ids.filter((id) => !find_node_by_id(input._current_view, id));
  if (missing_preserved.includes(content_container_id)) {
    return {
      _ok: false,
      _status: "failed",
      _code: "E_XVIBE_STARTER_ADAPTATION_CONTAINER_MISSING",
      _stage: "validation",
      _message: "Starter adaptation content container is missing.",
      _starter_id: starter._starter_id,
      _target_view_id: target_view_id,
      _preserved_object_ids: starter._preserve_object_ids,
      _missing_preserved_object_ids: [content_container_id],
    };
  }
  if (missing_preserved.length > 0) {
    return {
      _ok: false,
      _status: "failed",
      _code: "E_XVIBE_STARTER_ADAPTATION_PRESERVE_TARGET_MISSING",
      _stage: "validation",
      _message: "Starter adaptation cannot remove or recreate missing preserved shell objects.",
      _starter_id: starter._starter_id,
      _target_view_id: target_view_id,
      _preserved_object_ids: starter._preserve_object_ids,
      _missing_preserved_object_ids: missing_preserved,
    };
  }

  const content_container =
    find_node_by_id(input._current_view, content_container_id);
  if (!content_container) {
    return {
      _ok: false,
      _status: "failed",
      _code: "E_XVIBE_STARTER_ADAPTATION_CONTAINER_MISSING",
      _stage: "validation",
      _message: "Starter adaptation content container is missing.",
      _starter_id: starter._starter_id,
      _target_view_id: target_view_id,
      _preserved_object_ids: starter._preserve_object_ids,
      _missing_preserved_object_ids: [content_container_id],
    };
  }

  const plan = semantic_plan(input._project_memory);
  const app_label = app_label_from_memory(input._project_memory);
  const preserve_ids = new Set(starter._preserve_object_ids);

  const remove_target_ids =
    executable_replaceable_remove_target_ids({
      _view: input._current_view,
      _replaceable_ids: starter._replaceable_object_ids,
      _preserve_ids: starter._preserve_object_ids,
    });
  const removed_ids =
    find_removed_replaceable_object_ids({
      _view: input._current_view,
      _replaceable_ids: starter._replaceable_object_ids,
      _preserve_ids: starter._preserve_object_ids,
    });
  const added_ids: string[] = [];
  const remove_operations: Array<Record<string, any>> = remove_target_ids.map((id) => ({
    _module: "xvibe",
    _op: "apply-view-edit",
    _params: {
      _app_id: input._app_id,
      _env: input._env,
      _view_id: target_view_id,
      _target_id: id,
      _edit_action: "remove-object",
    },
  }));
  const title_target_id =
    starter._adaptation_targets._title_object_ids
      .find((id) => Boolean(find_node_by_id(input._current_view, id)));
  const nav_target_id =
    starter._adaptation_targets._navigation_object_ids
      .find((id) => Boolean(find_node_by_id(input._current_view, id)));
  const title_node =
    title_target_id ? find_node_by_id(input._current_view, title_target_id) : undefined;
  const nav_node =
    nav_target_id ? find_node_by_id(input._current_view, nav_target_id) : undefined;
  const update_operations: Array<Record<string, any>> = [
    ...(title_node
      ? [{
        _module: "xvibe",
        _op: "apply-view-edit",
        _params: {
          _app_id: input._app_id,
          _env: input._env,
          _view_id: target_view_id,
          _target_id: title_target_id,
          _target_type: read_string(title_node._type) ?? "label",
          _edit_action: "set-property",
          _property_name: "_text",
          _property_value: title_case(app_label),
        },
      }]
      : []),
    ...(nav_node
      ? [{
        _module: "xvibe",
        _op: "apply-view-edit",
        _params: {
          _app_id: input._app_id,
          _env: input._env,
          _view_id: target_view_id,
          _target_id: nav_target_id,
          _target_type: read_string(nav_node._type) ?? "navlist",
          _edit_action: "set-property",
          _property_name: "_items",
          _property_value: [
            {
              _id: "starter-adaptation-primary-nav",
              _label: title_case(app_label),
            },
          ],
        },
      }]
      : []),
  ];
  for (const remove_operation of remove_operations) {
    remove_operation._params._starter_adaptation = true;
  }
  for (const update_operation of update_operations) {
    update_operation._params._starter_adaptation = true;
  }
  const operations = [
    ...remove_operations,
    ...update_operations,
  ];
  const operation = operations[0];
  if (!operation) {
    return {
      _ok: true,
      _status: "completed",
      _starter_id: starter._starter_id,
      _target_view_id: target_view_id,
      _preserved_object_ids: starter._preserve_object_ids,
      _removed_object_ids: removed_ids,
      _added_object_ids: [],
      _completion: {
        _complete: true,
        _reason: "adapted",
        _target_view_id: target_view_id,
        _preserved_object_ids: starter._preserve_object_ids,
        _repurposed_or_removed_object_ids: starter._replaceable_object_ids,
        _semantic_terms_found: [],
      },
    };
  }
  const operation_validation =
    validate_starter_adaptation_operations({
      _operations: operations,
      _current_view: input._current_view,
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
      _preserve_ids: preserve_ids,
      _allow_root_content_container: allow_root_content_container,
    });
  if (!operation_validation._ok) {
    return {
      _ok: false,
      _status: "failed",
      _code: operation_validation._code,
      _stage: "planning",
      _message: operation_validation._message,
      _starter_id: starter._starter_id,
      _target_view_id: target_view_id,
      _preserved_object_ids: starter._preserve_object_ids,
      _removed_object_ids: removed_ids,
      _added_object_ids: added_ids,
      _details: operation_validation._details,
    };
  }
  const mutation_plan = {
    _type: "mutation-plan",
    _title: `Adapt ${starter._starter_title}`,
    _goal: `Adapt the existing ${target_view_id} starter view for ${app_label}.`,
    _summary: "This deterministic adaptation preserves the starter shell, removes generic starter content, and updates reusable shell slots.",
    _steps: operations.map((item, index) =>
      item._params._edit_action === "remove-object"
        ? {
          _id: `remove-generic-${String(item._params._target_id)}`,
          _title: `Remove generic ${String(item._params._target_id)}`,
          _status: "planned",
          _resolution_state: "deterministic",
          _primitive: item,
        }
        : {
            _id: `update-starter-${String(item._params._target_id)}`,
            _title: `Update ${String(item._params._target_id)}`,
            _status: "planned",
            _resolution_state: "deterministic",
            _primitive: item,
          }
    ),
    _estimated_mutations: operations.length,
    _executable_steps: operations.length,
    _unsupported_steps: 0,
    _can_apply: true,
    _status: "planned",
    _buttons: [
      { _id: "apply-plan", _title: "Apply Plan", _status: "placeholder" },
      { _id: "edit-plan", _title: "Edit Plan", _status: "placeholder" },
      { _id: "cancel-plan", _title: "Cancel", _status: "placeholder" },
    ],
    _starter_adaptation: {
      _status: "adapting",
      _starter_id: starter._starter_id,
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
      _adaptation_targets: starter._adaptation_targets,
      _allow_root_content_container: allow_root_content_container,
      _preserve_object_ids: starter._preserve_object_ids,
      _replaceable_object_ids: starter._replaceable_object_ids,
      _removed_object_ids: removed_ids,
      _added_object_ids: added_ids,
      _confirmed_semantic_plan: clone_json(plan),
      _recommended_additions: [],
      _completion_criteria: starter_adaptation_completion_criteria({
        _starter: starter,
        _target_view_id: target_view_id,
        _semantic_terms: [],
      }),
    },
  };

  return {
    _ok: true,
    _status: "adapting",
    _starter_id: starter._starter_id,
    _target_view_id: target_view_id,
    _content_container_id: content_container_id,
    _mutation_plan: mutation_plan,
    _operation: operation,
    _operations: operations,
    _preserved_object_ids: starter._preserve_object_ids,
    _removed_object_ids: removed_ids,
    _added_object_ids: added_ids,
    _confirmed_semantic_plan: clone_json(plan),
    _recommended_additions: [],
    _completion_criteria: mutation_plan._starter_adaptation._completion_criteria,
  };
}

function find_node_by_id(value: unknown, id: string, seen = new Set<unknown>()): Record<string, any> | undefined {
  if (value && typeof value === "object") {
    if (seen.has(value)) return undefined;
    seen.add(value);
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = find_node_by_id(item, id, seen);
      if (found) return found;
    }
    return undefined;
  }
  if (!_xu.is_plain_object(value)) return undefined;
  if (value._id === id) return value;
  for (const child of Object.values(value)) {
    const found = find_node_by_id(child, id, seen);
    if (found) return found;
  }
  return undefined;
}

function normalized_json_text(value: unknown): string {
  return normalize_text(JSON.stringify(value ?? {}));
}

function starter_user_facing_content(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(starter_user_facing_content);
  }
  if (!_xu.is_plain_object(value)) return value;

  const output: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    if (
      key === "_id" ||
      key === "id" ||
      key === "class" ||
      key === "_class" ||
      key === "_type"
    ) {
      continue;
    }
    output[key] = starter_user_facing_content(item);
  }
  return output;
}

function object_has_generic_content(value: unknown, starter: XVibeStarterMetadata): boolean {
  if (starter._starter_id !== "dashboard") return false;
  const text = normalized_json_text(starter_user_facing_content(value));
  return DASHBOARD_GENERIC_TERMS.some((term) => text.includes(term));
}

function collect_primary_flow_refs(value: unknown, found = new Set<string>()): Set<string> {
  if (Array.isArray(value)) {
    for (const item of value) collect_primary_flow_refs(item, found);
    return found;
  }
  if (!_xu.is_plain_object(value)) return found;

  const direct = read_string(value._flow_id);
  if (direct) found.add(direct);
  if (_xu.is_plain_object(value._flow)) {
    const nested = read_string(value._flow._id);
    if (nested) found.add(nested);
  }
  if (_xu.is_plain_object(value._xvibe_action)) {
    const action_flow = read_string(value._xvibe_action._flow_id);
    if (action_flow) found.add(action_flow);
  }

  for (const child of Object.values(value)) {
    collect_primary_flow_refs(child, found);
  }
  return found;
}

function collect_primary_entity_refs(value: unknown, found = new Set<string>()): Set<string> {
  if (Array.isArray(value)) {
    for (const item of value) collect_primary_entity_refs(item, found);
    return found;
  }
  if (!_xu.is_plain_object(value)) return found;

  const node = value as Record<string, any>;
  for (const key of ["_entity_id", "_entity"] as const) {
    const entity_id = read_string(node[key]);
    if (entity_id) found.add(entity_id);
  }
  if (_xu.is_plain_object(node._xvibe_primary_experience)) {
    const entity_id = read_string(node._xvibe_primary_experience._entity_id);
    if (entity_id) found.add(entity_id);
  }
  if (_xu.is_plain_object(node._xvibe_action)) {
    const entity_id = read_string(node._xvibe_action._entity_id);
    if (entity_id) found.add(entity_id);
  }

  for (const child of Object.values(node)) {
    collect_primary_entity_refs(child, found);
  }
  return found;
}

function collect_primary_view_refs(value: unknown, found = new Set<string>()): Set<string> {
  if (Array.isArray(value)) {
    for (const item of value) collect_primary_view_refs(item, found);
    return found;
  }
  if (!_xu.is_plain_object(value)) return found;

  const node = value as Record<string, any>;
  if (node._type === "xvm-view") {
    const view_id = read_string(node._view_id);
    if (view_id) found.add(view_id);
  }
  const direct_view_id = read_string(node._view_id);
  if (direct_view_id) found.add(direct_view_id);
  const target_view_id = read_string(node._target_view_id);
  if (target_view_id) found.add(target_view_id);
  if (_xu.is_plain_object(node._xvibe_primary_experience)) {
    const view_id = read_string(node._xvibe_primary_experience._view_id);
    if (view_id) found.add(view_id);
    const create_view_id = read_string(node._xvibe_primary_experience._create_view_id);
    if (create_view_id) found.add(create_view_id);
  }
  if (_xu.is_plain_object(node._xvibe_action)) {
    const view_id = read_string(node._xvibe_action._view_id);
    if (view_id) found.add(view_id);
  }
  if (_xu.is_plain_object(node._on?.click?._params)) {
    const to = read_string(node._on.click._params._to);
    if (to) found.add(to);
  }

  for (const child of Object.values(node)) {
    collect_primary_view_refs(child, found);
  }
  return found;
}

function flow_ref_resolves(input: {
  _flow_ref: string;
  _available_flows: string[];
  _entity_id?: string;
}): string | undefined {
  const requested =
    input._entity_id
      ? entity_lookup_aliases(input._entity_id).reduce(
        (next, alias) => next.replaceAll(alias, input._entity_id ?? ""),
        input._flow_ref,
      )
      : input._flow_ref;
  const crud_candidates =
    input._entity_id && /^(?:add|create|log|capture|record)[_-]/u.test(normalize_id(input._flow_ref) ?? "")
      ? expected_crud_flow_candidates(input._entity_id).create
      : input._entity_id && /^(?:edit|update)[_-]/u.test(normalize_id(input._flow_ref) ?? "")
        ? expected_crud_flow_candidates(input._entity_id).update
        : input._entity_id && /^(?:delete|remove)[_-]/u.test(normalize_id(input._flow_ref) ?? "")
          ? expected_crud_flow_candidates(input._entity_id).delete
          : [];
  return resolve_runtime_id({
    _available_ids: input._available_flows,
    _requested_ids: [input._flow_ref, requested, ...crud_candidates],
  });
}

function resolve_primary_flow_refs_in_place(input: {
  _value: unknown;
  _available_flows: string[];
  _entity_id?: string;
}): void {
  if (Array.isArray(input._value)) {
    for (const child of input._value) {
      resolve_primary_flow_refs_in_place({
        _value: child,
        _available_flows: input._available_flows,
        _entity_id: input._entity_id,
      });
    }
    return;
  }
  if (!_xu.is_plain_object(input._value)) return;

  const node = input._value as Record<string, any>;
  const direct_flow = read_string(node._flow_id);
  if (direct_flow) {
    node._flow_id = flow_ref_resolves({
      _flow_ref: direct_flow,
      _available_flows: input._available_flows,
      _entity_id: input._entity_id,
    }) ?? direct_flow;
  }
  if (_xu.is_plain_object(node._flow)) {
    const nested_flow = read_string(node._flow._id);
    if (nested_flow) {
      node._flow._id = flow_ref_resolves({
        _flow_ref: nested_flow,
        _available_flows: input._available_flows,
        _entity_id: input._entity_id,
      }) ?? nested_flow;
    }
  }
  if (_xu.is_plain_object(node._xvibe_action)) {
    const action_flow = read_string(node._xvibe_action._flow_id);
    if (action_flow) {
      node._xvibe_action._flow_id = flow_ref_resolves({
        _flow_ref: action_flow,
        _available_flows: input._available_flows,
        _entity_id: input._entity_id,
      }) ?? action_flow;
    }
  }
  if (Array.isArray(node._flow_ids)) {
    node._flow_ids = unique_strings(
      node._flow_ids.map((flow_id: unknown) => {
        const ref = read_string(flow_id);
        if (!ref) return "";
        return flow_ref_resolves({
          _flow_ref: ref,
          _available_flows: input._available_flows,
          _entity_id: input._entity_id,
        }) ?? ref;
      }),
    );
  }

  for (const child of Object.values(node)) {
    resolve_primary_flow_refs_in_place({
      _value: child,
      _available_flows: input._available_flows,
      _entity_id: input._entity_id,
    });
  }
}

function unresolved_primary_reference_ids(input: {
  _value: unknown;
  _runtime_assets?: Partial<XVibeRuntimeAssets> | null;
  _entity_id?: string;
}): {
  _entity_ids: string[];
  _view_ids: string[];
  _flow_ids: string[];
} {
  const available_entities = exact_runtime_id_list(input._runtime_assets, "_entities");
  const available_views = exact_runtime_id_list(input._runtime_assets, "_views");
  const available_flows = exact_runtime_id_list(input._runtime_assets, "_flows");
  const entity_id = canonical_entity_id(input._entity_id ?? "");
  return {
    _entity_ids: Array.from(collect_primary_entity_refs(input._value))
      .filter((ref) => !runtime_entity_exists({
        _available_ids: available_entities,
        _entity_id: ref,
      })),
    _view_ids: Array.from(collect_primary_view_refs(input._value))
      .filter((ref) => !resolve_runtime_id({
        _available_ids: available_views,
        _requested_ids: [ref],
      })),
    _flow_ids: Array.from(collect_primary_flow_refs(input._value))
      .filter((ref) => !flow_ref_resolves({
        _flow_ref: ref,
        _available_flows: available_flows,
        _entity_id: entity_id,
      })),
  };
}

function expected_crud_flow_candidates(entity_id: string): Record<string, string[]> {
  return {
    create: [`create-${entity_id}`, `create_${entity_id}`, `add-${entity_id}`, `add_${entity_id}`],
    update: [`update-${entity_id}`, `update_${entity_id}`, `edit-${entity_id}`, `edit_${entity_id}`],
    delete: [`delete-${entity_id}`, `delete_${entity_id}`, `remove-${entity_id}`, `remove_${entity_id}`],
  };
}

function semantic_lifecycle_states_for_entity(input: {
  _project_memory?: Partial<XVibeProjectMemory> | null;
  _entity_id: string;
}): string[] {
  const plan = semantic_plan(input._project_memory);
  const traits = plan_semantic_traits(plan);
  const entity_key = normalize_id(input._entity_id) ?? "";
  const lifecycle_items = Array.isArray(traits._object_lifecycle)
    ? traits._object_lifecycle.filter((item: unknown): item is Record<string, any> =>
      _xu.is_plain_object(item)
    )
    : [];
  const matched =
    lifecycle_items.find((item) => normalize_id(item._object_id) === entity_key) ??
    (lifecycle_items.length === 1 ? lifecycle_items[0] : undefined);
  const states = matched && Array.isArray(matched._states) ? matched._states : undefined;
  return states
    ? unique_strings(
      states
        .map((state: unknown) => normalize_id(state))
        .filter((state): state is string => Boolean(state)),
    )
    : [];
}

function semantic_lifecycle_flow_ids(input: {
  _project_memory?: Partial<XVibeProjectMemory> | null;
  _entity_id: string;
}): string[] {
  const plan = semantic_plan(input._project_memory);
  const entity_key = normalize_id(input._entity_id) ?? "";
  const entities = semantic_items(plan, "_entities");
  const single_entity = entities.length <= 1;
  return unique_strings(
    semantic_items(plan, "_flows")
      .map((flow) => {
        const flow_id = semantic_item_id(flow);
        if (!flow_id) return undefined;
        const text = normalize_text([
          flow_id,
          semantic_item_title(flow),
          flow._purpose,
          JSON.stringify(flow),
        ].filter(Boolean).join(" "));
        const flow_entity =
          canonical_entity_id(read_string(flow._entity_id) ?? read_string(flow._entity_name));
        if (flow_entity && flow_entity !== entity_key) return undefined;
        if (!flow_entity && !single_entity && !text.includes(entity_key)) return undefined;
        if (/^(?:create|add|edit|update|delete|remove|log|capture|record)[\s_-]/u.test(text)) return undefined;
        if (
          /\b(?:mark|complete|uncomplete|purchase|unpurchase|pack|unpack|resolve|reopen|cancel|schedule|archive|restore)\b/u.test(text) ||
          PRIMARY_DOMAIN_TRANSITION_VERB_PATTERN.test(text)
        ) {
          return flow_id;
        }
        return undefined;
      })
      .filter((flow_id): flow_id is string => Boolean(flow_id)),
  );
}

export function primary_experience_required_transition_flow_ids(input: {
  _project_memory?: Partial<XVibeProjectMemory> | null;
  _entity_id: string;
}): string[] {
  return semantic_lifecycle_flow_ids(input);
}

export function primary_experience_requires_runtime_lifecycle_smoke(input: {
  _project_memory?: Partial<XVibeProjectMemory> | null;
  _entity_id: string;
}): boolean {
  return semantic_lifecycle_states_for_entity(input).length >= 2 &&
    primary_experience_required_transition_flow_ids(input).length > 0;
}

function schema_field_ids(schema: unknown): string[] {
  if (!_xu.is_plain_object(schema)) return [];
  return Object.keys(schema)
    .filter((field_id) => !["_id", "_created_at", "_updated_at"].includes(field_id))
    .map((field_id) => canonical_field_id(field_id))
    .filter((field_id): field_id is string => Boolean(field_id));
}

function semantic_required_schema_field_ids(input: {
  _project_memory?: Partial<XVibeProjectMemory> | null;
  _entity_id: string;
}): string[] {
  const plan = semantic_plan(input._project_memory);
  const entity_key = normalize_id(input._entity_id) ?? "";
  const entity = semantic_items(plan, "_entities")
    .find((item) => normalize_id(semantic_item_id(item)) === entity_key);
  if (!entity) return [];
  const fields = Array.isArray(entity._fields) ? entity._fields : [];
  return unique_strings(fields
    .map((field) =>
      typeof field === "string"
        ? canonical_field_id(field)
        : _xu.is_plain_object(field)
          ? canonical_field_id(read_string(field._name) ?? read_string(field._id))
          : undefined
    )
    .filter((field): field is string => Boolean(field)));
}

function primary_action_node(primary: Record<string, any>): Record<string, any> | undefined {
  const actions = find_node_by_id(primary, "starter-adaptation-primary-actions");
  const action_children = actions && Array.isArray(actions._children) ? actions._children : [];
  return action_children.find((child) =>
    _xu.is_plain_object(child) &&
    _xu.is_plain_object(child._xvibe_action) &&
    child._xvibe_action._kind === "add"
  );
}

function command_is_entity_records_load(
  value: unknown,
  entity_id: string,
  data_source: string,
): boolean {
  if (!_xu.is_plain_object(value)) return false;
  return value._module === "entity-client" &&
    value._op === "find" &&
    _xu.is_plain_object(value._params) &&
    value._params._entity === entity_id &&
    value._params._output === data_source;
}

function on_mount_loads_entity_records(
  node: unknown,
  entity_id: string,
  data_source: string,
): boolean {
  if (!_xu.is_plain_object(node)) return false;
  const on_mount = node._on_mount;
  if (Array.isArray(on_mount)) {
    return on_mount.some((command) =>
      command_is_entity_records_load(command, entity_id, data_source)
    );
  }
  return command_is_entity_records_load(on_mount, entity_id, data_source);
}

function primary_table_binding_issue(input: {
  _primary: Record<string, any>;
  _runtime_view: Record<string, any>;
  _runtime_assets?: Partial<XVibeRuntimeAssets> | null;
  _entity_id: string;
  _view_id: string;
}): string | undefined {
  const data_source = canonical_entity_records_data_source(input._entity_id);
  const table =
    find_node_by_id(input._runtime_view, "starter-adaptation-primary-table") ??
    find_node_by_type(input._runtime_view, "table");
  if (!table) return "primary_table_missing";
  if (read_string(table._entity) !== input._entity_id && read_string(table._entity_id) !== input._entity_id) {
    return "primary_table_entity_mismatch";
  }
  if (read_string(table._data_source) !== data_source) {
    return "primary_table_data_source_mismatch";
  }
  if (
    !on_mount_loads_entity_records(input._primary, input._entity_id, data_source) &&
    !on_mount_loads_entity_records(input._runtime_view, input._entity_id, data_source) &&
    !on_mount_loads_entity_records(table, input._entity_id, data_source)
  ) {
    return "primary_table_load_binding_missing";
  }

  const source_view = runtime_view_object_by_id(input._runtime_assets, input._view_id);
  if (!source_view) return undefined;
  const source_table = find_node_by_type(source_view, "table");
  if (!source_table) return "source_table_missing";
  if (read_string(source_table._entity) !== input._entity_id && read_string(source_table._entity_id) !== input._entity_id) {
    return "source_table_entity_mismatch";
  }
  if (read_string(source_table._data_source) !== data_source) {
    return "source_table_data_source_mismatch";
  }
  if (read_string(source_table._data_source) !== read_string(table._data_source)) {
    return "primary_source_data_source_drift";
  }
  if (!on_mount_loads_entity_records(source_view, input._entity_id, data_source)) {
    return "source_table_load_binding_missing";
  }
  return undefined;
}

export function verify_primary_experience_operational_completion(input: {
  _project_memory?: Partial<XVibeProjectMemory> | null;
  _runtime_assets?: Partial<XVibeRuntimeAssets> | null;
  _runtime_skills?: unknown;
  _current_view?: unknown;
  _entity_schema?: unknown;
  _smoke_test?: { _status: "passed" | "unsupported" | "failed"; _stage?: string; _message?: string };
}): XVibePrimaryExperienceOperationalCompletion {
  const starter = starter_metadata_from_context(input);
  const target_view_id = starter?._entry_view_id ?? "main";
  if (!_xu.is_plain_object(input._current_view) || read_string(input._current_view._id) !== target_view_id) {
    return {
      _complete: false,
      _reason: "entry_view_missing",
      _target_view_id: target_view_id,
    };
  }
  if (!starter) {
    return {
      _complete: false,
      _reason: "starter_primary_content_not_adapted",
      _target_view_id: target_view_id,
    };
  }

  const content_container_id = starter._adaptation_targets._content_container_id;
  const content_container = find_node_by_id(input._current_view, content_container_id);
  if (!content_container) {
    return {
      _complete: false,
      _reason: "primary_content_container_missing",
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
    };
  }

  const primary_nodes = find_nodes_by_id(input._current_view, "starter-adaptation-primary-experience");
  if (primary_nodes.length === 0) {
    return {
      _complete: false,
      _reason: "primary_experience_missing",
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
    };
  }
  if (primary_nodes.length !== 1) {
    return {
      _complete: false,
      _reason: "duplicate_primary_experience",
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
      _duplicate_primary_experience_count: primary_nodes.length,
    };
  }

  const missing_preserved = starter._preserve_object_ids
    .filter((id) => !find_node_by_id(input._current_view, id));
  if (missing_preserved.length > 0) {
    return {
      _complete: false,
      _reason: "starter_primary_content_not_adapted",
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
    };
  }
  const primary_content_is_generic = starter._adaptation_targets._primary_content_object_ids
    .some((id) => {
      const node = find_node_by_id(content_container, id);
      return node ? object_has_generic_content(node, starter) : false;
    });
  if (primary_content_is_generic) {
    return {
      _complete: false,
      _reason: "starter_placeholders_still_primary_experience",
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
    };
  }

  const primary = primary_nodes[0];
  const renderability =
    validate_primary_experience_renderability({
      _view: input._current_view,
      _runtime_assets: input._runtime_assets,
      _runtime_skills: input._runtime_skills,
      _root_view_id: target_view_id,
      _primary_experience_id: "starter-adaptation-primary-experience",
      _content_container_id: content_container_id,
    });
  if (!renderability._ok) {
    return {
      _complete: false,
      _reason: "primary_experience_not_renderable",
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
      _missing_binding: renderability._code ?? "renderability",
    };
  }

  const runtime_view = find_node_by_id(primary, "starter-adaptation-primary-runtime-view");
  if (!runtime_view || !node_is_xui_object(runtime_view)) {
    return {
      _complete: false,
      _reason: "runtime_view_missing",
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
    };
  }

  const entity_id =
    canonical_entity_id(read_string(primary._entity_id) ?? read_string(runtime_view._entity_id)) ?? "";
  if (!entity_id) {
    return {
      _complete: false,
      _reason: "entity_binding_missing",
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
      _missing_binding: "_entity_id",
    };
  }

  const available_entities = exact_runtime_id_list(input._runtime_assets, "_entities");
  const available_views = exact_runtime_id_list(input._runtime_assets, "_views");
  const available_flows = exact_runtime_id_list(input._runtime_assets, "_flows");
  if (!runtime_entity_exists({ _available_ids: available_entities, _entity_id: entity_id })) {
    return {
      _complete: false,
      _reason: "entity_binding_missing",
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
      _missing_entity_id: entity_id,
    };
  }

  const view_id = read_string(primary._view_id) ?? read_string(runtime_view._view_id) ?? "";
  const resolved_view_id = resolve_runtime_id({
    _available_ids: available_views,
    _requested_ids: [view_id],
  });
  if (!view_id || !resolved_view_id) {
    return {
      _complete: false,
      _reason: "view_reference_missing",
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
      _entity_id: entity_id,
      _missing_view_id: view_id,
    };
  }

  const create_view_node = find_node_by_id(primary, "starter-adaptation-primary-create-view");
  const create_view_id =
    read_string(primary._create_view_id) ??
    read_string(create_view_node?._view_id) ??
    `create-${entity_id}`;
  const resolved_create_view_id = resolve_runtime_id({
    _available_ids: available_views,
    _requested_ids: [create_view_id, `create-${entity_id}`, `create_${entity_id}`],
  });
  if (!resolved_create_view_id) {
    return {
      _complete: false,
      _reason: "create_view_reference_missing",
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
      _entity_id: entity_id,
      _view_id: resolved_view_id,
      _missing_create_view_id: create_view_id,
    };
  }

  const action = primary_action_node(primary);
  if (!action) {
    return {
      _complete: false,
      _reason: "primary_action_missing",
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
      _entity_id: entity_id,
      _view_id: resolved_view_id,
      _create_view_id: resolved_create_view_id,
    };
  }
  const action_target =
    _xu.is_plain_object(action._on?.click?._params)
      ? read_string(action._on.click._params._to)
      : undefined;
  const action_flow =
    _xu.is_plain_object(action._flow) ? read_string(action._flow._id) : undefined;
  if (
    action_target !== resolved_create_view_id &&
    !(
      action_flow &&
      flow_ref_resolves({
        _flow_ref: action_flow,
        _available_flows: available_flows,
        _entity_id: entity_id,
      })
    )
  ) {
    return {
      _complete: false,
      _reason: "primary_action_unbound",
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
      _entity_id: entity_id,
      _view_id: resolved_view_id,
      _create_view_id: resolved_create_view_id,
      _missing_binding: "primary_action",
    };
  }

  const flow_refs = Array.from(collect_primary_flow_refs(primary));
  const missing_ref_flows = flow_refs.filter((flow_ref) =>
    !flow_ref_resolves({
      _flow_ref: flow_ref,
      _available_flows: available_flows,
      _entity_id: entity_id,
    })
  );
  if (missing_ref_flows.length > 0) {
    return {
      _complete: false,
      _reason: "flow_reference_missing",
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
      _entity_id: entity_id,
      _view_id: resolved_view_id,
      _create_view_id: resolved_create_view_id,
      _missing_flow_ids: missing_ref_flows,
    };
  }

  const crud_candidates = expected_crud_flow_candidates(entity_id);
  const missing_crud_flows = Object.values(crud_candidates)
    .filter((candidates) =>
      !resolve_runtime_id({
        _available_ids: available_flows,
        _requested_ids: candidates,
      })
    )
    .map((candidates) => candidates[0]);
  if (missing_crud_flows.length > 0) {
    return {
      _complete: false,
      _reason: "required_crud_flow_missing",
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
      _entity_id: entity_id,
      _view_id: resolved_view_id,
      _create_view_id: resolved_create_view_id,
      _missing_flow_ids: missing_crud_flows,
    };
  }

  const table_binding_issue =
    primary_table_binding_issue({
      _primary: primary,
      _runtime_view: runtime_view,
      _runtime_assets: input._runtime_assets,
      _entity_id: entity_id,
      _view_id: resolved_view_id,
    });
  if (table_binding_issue) {
    return {
      _complete: false,
      _reason: "primary_table_binding_invalid",
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
      _entity_id: entity_id,
      _view_id: resolved_view_id,
      _create_view_id: resolved_create_view_id,
      _missing_binding: table_binding_issue,
    };
  }

  const lifecycle_flow_ids = semantic_lifecycle_flow_ids({
    _project_memory: input._project_memory,
    _entity_id: entity_id,
  });
  const missing_lifecycle_flows = lifecycle_flow_ids.filter((flow_id) =>
    !flow_ref_resolves({
      _flow_ref: flow_id,
      _available_flows: available_flows,
      _entity_id: entity_id,
    })
  );
  if (missing_lifecycle_flows.length > 0) {
    return {
      _complete: false,
      _reason: "required_lifecycle_flow_missing",
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
      _entity_id: entity_id,
      _view_id: resolved_view_id,
      _create_view_id: resolved_create_view_id,
      _missing_flow_ids: missing_lifecycle_flows,
    };
  }
  const unconnected_lifecycle = lifecycle_flow_ids.filter((flow_id) =>
    !flow_refs.some((flow_ref) =>
      flow_ref_resolves({
        _flow_ref: flow_ref,
        _available_flows: [flow_id],
        _entity_id: entity_id,
      })
    )
  );
  if (unconnected_lifecycle.length > 0) {
    return {
      _complete: false,
      _reason: "lifecycle_flow_unconnected",
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
      _entity_id: entity_id,
      _view_id: resolved_view_id,
      _create_view_id: resolved_create_view_id,
      _missing_flow_ids: unconnected_lifecycle,
    };
  }

  const schema_fields = schema_field_ids(input._entity_schema);
  const required_schema_fields = semantic_required_schema_field_ids({
    _project_memory: input._project_memory,
    _entity_id: entity_id,
  });
  const missing_schema_fields =
    required_schema_fields.length > 0 && schema_fields.length > 0
      ? required_schema_fields.filter((field_id) => !schema_fields.includes(field_id))
      : [];
  if (missing_schema_fields.length > 0) {
    return {
      _complete: false,
      _reason: "required_schema_field_missing",
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
      _entity_id: entity_id,
      _view_id: resolved_view_id,
      _create_view_id: resolved_create_view_id,
      _missing_schema_field_ids: missing_schema_fields,
    };
  }

  if (input._smoke_test?._status === "failed") {
    return {
      _complete: false,
      _reason: "runtime_smoke_failed",
      _target_view_id: target_view_id,
      _content_container_id: content_container_id,
      _entity_id: entity_id,
      _view_id: resolved_view_id,
      _create_view_id: resolved_create_view_id,
      _smoke_test: {
        _status: "failed",
        _stage: input._smoke_test._stage ?? "unknown",
        _message: input._smoke_test._message ?? "Primary experience smoke test failed.",
      },
    };
  }

  return {
    _complete: true,
    _reason: "operational",
    _target_view_id: target_view_id,
    _content_container_id: content_container_id,
    _entity_id: entity_id,
    _view_id: resolved_view_id,
    _create_view_id: resolved_create_view_id,
    _flow_ids: unique_strings([
      ...flow_refs.map((flow_ref) =>
        flow_ref_resolves({
          _flow_ref: flow_ref,
          _available_flows: available_flows,
          _entity_id: entity_id,
        }) ?? flow_ref
      ),
      ...Object.values(crud_candidates).map((candidates) =>
        resolve_runtime_id({
          _available_ids: available_flows,
          _requested_ids: candidates,
        }) ?? candidates[0]
      ),
    ]),
    _lifecycle_flow_ids: lifecycle_flow_ids,
    _schema_field_ids: schema_fields,
    ...(input._smoke_test?._status === "passed" || input._smoke_test?._status === "unsupported"
      ? {
        _smoke_test: {
          _status: input._smoke_test._status,
          ...(input._smoke_test._message ? { _reason: input._smoke_test._message } : {}),
        },
      }
      : {}),
  };
}

export function verify_starter_adaptation_completion(input: {
  _project_memory?: Partial<XVibeProjectMemory> | null;
  _runtime_assets?: Partial<XVibeRuntimeAssets> | null;
  _current_view?: unknown;
}): XVibeStarterAdaptationCompletion {
  const starter = starter_metadata_from_context(input);
  const target_view_id = starter?._entry_view_id ?? "main";
  if (!starter) {
    return {
      _complete: false,
      _reason: "starter_adaptation_not_required",
      _target_view_id: target_view_id,
    };
  }

  if (!_xu.is_plain_object(input._current_view)) {
    return {
      _complete: false,
      _reason: "entry_view_missing",
      _target_view_id: target_view_id,
    };
  }

  const view_id = read_string(input._current_view._id);
  if (view_id !== target_view_id) {
    return {
      _complete: false,
      _reason: "entry_view_missing",
      _target_view_id: target_view_id,
    };
  }

  if (starter._adaptation_strategy === "none") {
    return {
      _complete: false,
      _reason: "starter_adaptation_not_required",
      _target_view_id: target_view_id,
    };
  }

  const missing_preserved = starter._preserve_object_ids
    .filter((id) => !find_node_by_id(input._current_view, id));
  if (missing_preserved.length > 0) {
    return {
      _complete: false,
      _reason: "preserved_object_missing",
      _target_view_id: target_view_id,
      _missing_preserved_object_ids: missing_preserved,
    };
  }

  const generic_object_ids = starter._replaceable_object_ids
    .filter((id) => {
      const node = find_node_by_id(input._current_view, id);
      return node ? object_has_generic_content(node, starter) : false;
    });
  if (generic_object_ids.length > 0) {
    return {
      _complete: false,
      _reason: "generic_content_still_present",
      _target_view_id: target_view_id,
      _generic_object_ids: generic_object_ids,
    };
  }

  return {
    _complete: true,
    _reason: "adapted",
    _target_view_id: target_view_id,
    _preserved_object_ids: starter._preserve_object_ids,
    _repurposed_or_removed_object_ids: starter._replaceable_object_ids,
    _semantic_terms_found: [],
  };
}

export const XVIBE_STARTER_ADAPTATION_COMPLETED_ID = "starter-adaptation";
