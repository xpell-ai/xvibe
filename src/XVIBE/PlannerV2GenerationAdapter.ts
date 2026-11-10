import { _x, _xlog, XError } from "@xpell/core";
import type { XVibePlannerV2GenerationHandoff } from "./InitialPlanningGenerationHandoff.js";
import type {
  XVibeAppPlan,
  XVibeArtifactExecutionItem,
  XVibeArtifactPlanType,
} from "./XVibePlanner.js";
import type {
  XVibePlannerV2CompiledEntity,
  XVibePlannerV2CompiledField,
  XVibePlannerV2CompiledFlow,
  XVibePlannerV2CompiledView,
} from "./PlannerV2Contracts.js";

export type XVibePlannerV2GeneratedArtifactSummary = {
  _artifact_type: XVibeArtifactPlanType;
  _artifact_id: string;
  _primary_view_id?: string;
  _default_view_id?: string;
  _refresh?: Record<string, unknown>;
};

export type XVibePlannerV2MaterializeArtifactInput = {
  _handoff: XVibePlannerV2GenerationHandoff;
  _item: XVibeArtifactExecutionItem;
  _app_id: string;
  _env: string;
  _generation_id?: string;
};

type PlannerV2RuntimeArtifact = {
  _artifact_type: "entity" | "flow" | "view";
  _artifact_id: string;
  _artifact: Record<string, unknown>;
};

type PlannerV2XuiControl = {
  _type: "input" | "select";
  _input_type?: string;
};

function clone_json<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function read_string(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : undefined;
}

function title_from_id(value: string): string {
  return value
    .replace(/[_-]+/gu, " ")
    .trim()
    .replace(/\b\w/gu, (character) => character.toLocaleUpperCase());
}

function humanize_label(value: unknown): string {
  const text = read_string(value);
  if (!text) return "";
  return text
    .replace(/^_+/u, "")
    .replace(/[_-]+/gu, " ")
    .replace(/\s+/gu, " ")
    .trim()
    .replace(/\b\w/gu, (character) => character.toLocaleUpperCase());
}

function concept_label(
  handoff: XVibePlannerV2GenerationHandoff,
  concept_id: string | undefined,
): string | undefined {
  if (!concept_id) return undefined;
  return read_string(
    handoff._concepts.find((concept) => concept._concept_id === concept_id)?._label,
  );
}

function compact_unit_label(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const normalized = value.trim().toLocaleLowerCase();
  const known_units: Record<string, string> = {
    gram: "g",
    grams: "g",
    kilogram: "kg",
    kilograms: "kg",
    kilometer: "km",
    kilometers: "km",
    metre: "m",
    meter: "m",
    metres: "m",
    meters: "m",
    milliliter: "ml",
    milliliters: "ml",
    millilitre: "ml",
    millilitres: "ml",
    liter: "L",
    liters: "L",
    litre: "L",
    litres: "L",
    percent: "%",
    percentage: "%",
    count: "count",
  };
  return known_units[normalized] ?? value.trim();
}

function field_unit_label(
  handoff: XVibePlannerV2GenerationHandoff,
  field: XVibePlannerV2CompiledField | undefined,
): string | undefined {
  return compact_unit_label(concept_label(handoff, field?._unit_concept_id));
}

function metric_label(
  handoff: XVibePlannerV2GenerationHandoff,
  field: XVibePlannerV2CompiledField,
): string {
  const concept =
    field._semantic_concept_ids
      ?.map((concept_id) => handoff._concepts.find((item) => item._concept_id === concept_id))
      .find((item) => item?._kind === "metric");
  const semantic_label = read_string(concept?._label);
  const unit = concept_label(handoff, field._unit_concept_id);
  let label = humanize_label(semantic_label) ||
    humanize_label(field._title) ||
    humanize_label(field._id);
  if (unit) {
    const unit_pattern = new RegExp(`\\s+${unit.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}$`, "iu");
    label = label.replace(unit_pattern, "").trim();
  }
  label = label
    .replace(/\b(?:per|each)\s+(?:entry|record|item|event|sample|measurement)\b/giu, " ")
    .replace(/\b(?:recorded|source|input|stored|loggable|measurement)\b/giu, " ")
    .replace(/\s+/gu, " ")
    .trim();
  return label || "Metric";
}

function presentation_metric_label(
  handoff: XVibePlannerV2GenerationHandoff,
  field: XVibePlannerV2CompiledField | undefined,
): string {
  if (!field) return "Metric";
  const unit = concept_label(handoff, field._unit_concept_id);
  let label = metric_label(handoff, field);
  if (unit) {
    const unit_pattern = new RegExp(`\\s+${unit.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}$`, "iu");
    label = label.replace(unit_pattern, " ").trim();
  }
  label = label
    .replace(/\b(?:total|daily|today|current)\b/giu, " ")
    .replace(/\b(?:amount|quantity|value)\b/giu, " ")
    .replace(/\s+/gu, " ")
    .trim();
  return humanize_label(label) || metric_label(handoff, field);
}

function period_label(aggregation?: Record<string, unknown>): string {
  const period =
    read_string(aggregation?._period) ??
    read_string(aggregation?._temporal_grain) ??
    read_string(aggregation?._window);
  return aggregation_period_is_daily(period) ? "Today" : humanize_label(period) || "Current period";
}

function entity_record_label(
  handoff: XVibePlannerV2GenerationHandoff,
  entity: XVibePlannerV2CompiledEntity,
): string {
  return humanize_label(concept_label(handoff, handoff._tracker?._primary_record_concept_id)) ||
    humanize_label(entity._title) ||
    humanize_label(entity._id) ||
    "Entry";
}

function compact_record_label(label: string): string {
  const compact = label
    .replace(/\b(?:entry|entries|record|records|item|items|event|events|session|sessions|log|logs)\b/giu, " ")
    .replace(/\s+/gu, " ")
    .trim();
  return compact || label;
}

function is_generic_metric_label(label: string): boolean {
  return /^(?:amount|quantity|value|count|total|distance|duration|time|number)$/iu.test(label.trim());
}

function tracker_title_base(label: string): string {
  const compact = compact_record_label(label);
  const normalized = compact.toLocaleLowerCase();
  if (normalized === "run") return "Running";
  if (normalized === "read") return "Reading";
  return humanize_label(compact);
}

function tracker_context_title_base(
  handoff: XVibePlannerV2GenerationHandoff,
): string | undefined {
  const purpose = read_string(handoff._intent?._purpose);
  const gerund = purpose?.match(/\b([a-z][a-z]+ing)\s+(?:distance|duration|time|count|activity|sessions?|records?|entries?)\b/iu)?.[1];
  return gerund ? humanize_label(gerund) : undefined;
}

function tracker_view_title(input: {
  _view: XVibePlannerV2CompiledView;
  _entity: XVibePlannerV2CompiledEntity;
  _handoff: XVibePlannerV2GenerationHandoff;
  _metric_field?: XVibePlannerV2CompiledField;
  _history?: boolean;
}): string {
  const metric = presentation_metric_label(input._handoff, input._metric_field);
  const record = tracker_title_base(entity_record_label(input._handoff, input._entity));
  const context = tracker_context_title_base(input._handoff);
  const base =
    input._metric_field && !is_generic_metric_label(metric)
      ? metric
      : context || record || humanize_label(input._view._title) || title_from_id(input._view._id);
  const title = `${base} Tracker`.replace(/\bTracker Tracker$/u, "Tracker");
  return input._history ? `${title} History` : title;
}

function field_presentation_label(input: {
  _handoff: XVibePlannerV2GenerationHandoff;
  _entity: XVibePlannerV2CompiledEntity;
  _field: XVibePlannerV2CompiledField;
}): string {
  const field = input._field;
  if (field._unit_concept_id) {
    return presentation_metric_label(input._handoff, field);
  }

  const normalized_id = field._id.toLocaleLowerCase();
  const normalized_title = String(field._title ?? "").toLocaleLowerCase();
  if (field._type === "datetime" || field._type === "date") {
    if (
      normalized_id.includes("occurred") ||
      normalized_id.includes("when") ||
      normalized_id.endsWith("_at") ||
      normalized_title.includes("when")
    ) {
      return "Time";
    }
  }
  if (normalized_id === "notes" || normalized_title === "notes") return "Notes";
  if (
    normalized_id === "description" ||
    normalized_id === "name" ||
    normalized_title === "description" ||
    normalized_title === "name"
  ) {
    const record_label = compact_record_label(entity_record_label(input._handoff, input._entity));
    const metric_field_id = input._handoff._tracker?._metric_field_ids[0];
    const metric_field = entity_fields(input._entity).find((candidate) => candidate._id === metric_field_id);
    const metric = presentation_metric_label(input._handoff, metric_field);
    if (
      record_label &&
      record_label.toLocaleLowerCase() !== metric.toLocaleLowerCase() &&
      !/^(?:generic|metric|entry|record|item)$/iu.test(record_label)
    ) {
      return humanize_label(record_label);
    }
    return "Details";
  }

  return humanize_label(field._title) || humanize_label(field._id);
}

function lower_first(value: string): string {
  if (!value) return value;
  return value.charAt(0).toLocaleLowerCase() + value.slice(1);
}

function create_action_label(input: {
  _handoff: XVibePlannerV2GenerationHandoff;
  _entity: XVibePlannerV2CompiledEntity;
  _create_flow?: XVibePlannerV2CompiledFlow;
}): string {
  const action_concepts = input._handoff._concepts
    .filter((concept) => concept._kind === "action")
    .map((concept) => humanize_label(concept._label))
    .filter(Boolean);
  const direct_log_action = action_concepts.find((label) =>
    /^(Log|Add|Record|Track)\b/u.test(label)
  );
  if (direct_log_action) return direct_log_action;

  const flow_label = humanize_label(input._create_flow?._title);
  if (flow_label && /^(Log|Add|Record|Track)\b/u.test(flow_label)) return flow_label;

  return `Add ${entity_record_label(input._handoff, input._entity)}`;
}

function time_field_for_tracker(
  tracker: XVibePlannerV2GenerationHandoff["_tracker"] | undefined,
  entity: XVibePlannerV2CompiledEntity,
): XVibePlannerV2CompiledField | undefined {
  const fields = entity_fields(entity);
  return fields.find((field) => field._id === tracker?._time_field_id) ??
    fields.find((field) => field._type === "datetime") ??
    fields.find((field) => field._type === "date");
}

function first_descriptive_field(
  entity: XVibePlannerV2CompiledEntity,
  excluded_ids: Set<string>,
): XVibePlannerV2CompiledField | undefined {
  return entity_fields(entity).find((field) =>
    !excluded_ids.has(field._id) &&
    (field._type === "text" || field._type === "choice")
  );
}

function field_schema_type(field: XVibePlannerV2CompiledField): string {
  if (field._type === "text") return "string";
  if (field._type === "choice") return "string";
  return field._type;
}

function entity_fields(entity: XVibePlannerV2CompiledEntity): XVibePlannerV2CompiledField[] {
  if (Array.isArray(entity._fields_detailed) && entity._fields_detailed.length > 0) {
    return entity._fields_detailed;
  }
  const field_ids = Array.isArray(entity._fields) ? entity._fields : [];
  return field_ids
    .filter((field_id): field_id is string => typeof field_id === "string" && field_id.trim().length > 0)
    .map((field_id) => ({
      _id: field_id.trim(),
      _title: title_from_id(field_id),
      _type: "text" as const,
      _required: false,
      _provenance: {
        _source: "xvibe" as const,
        _confidence: { _score: 1 },
      },
    }));
}

function build_entity_artifact(
  entity: XVibePlannerV2CompiledEntity,
): Record<string, unknown> {
  const schema: Record<string, unknown> = {};
  for (const field of entity_fields(entity)) {
    schema[field._id] = {
      _type: field_schema_type(field),
      _label: field._title,
      _required: field._required === true,
      ...(field._purpose ? { _description: field._purpose } : {}),
      ...(field._semantic_concept_ids?.length
        ? { _semantic_concept_ids: field._semantic_concept_ids }
        : {}),
      ...(field._unit_concept_id ? { _unit_concept_id: field._unit_concept_id } : {}),
      ...(field._options?.length ? { _options: clone_json(field._options) } : {}),
      _planner_version: "v2",
    };
  }

  return {
    _id: entity._id,
    _title: entity._title ?? title_from_id(entity._id),
    ...(entity._purpose ? { _purpose: entity._purpose } : {}),
    _schema: schema,
    _planner_version: "v2",
    _source: "confirmed_planner_v2_tracker_plan",
    ...(entity._semantic_concept_ids?.length
      ? { _semantic_concept_ids: clone_json(entity._semantic_concept_ids) }
      : {}),
    ...(entity._provenance ? { _provenance: clone_json(entity._provenance) } : {}),
  };
}

function flow_data_for_fields(fields: XVibePlannerV2CompiledField[]): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  for (const field of fields) {
    data[field._id] = `$event.${field._id}`;
  }
  return data;
}

function flow_patch_for_fields(fields: XVibePlannerV2CompiledField[]): Record<string, unknown> {
  const updates: Record<string, unknown> = {};
  for (const field of fields) {
    updates[field._id] = `$event._patch.${field._id}`;
  }
  return updates;
}

function command_step(
  _id: string,
  _module: string,
  _op: string,
  _params: Record<string, unknown>,
): Record<string, unknown> {
  return {
    _id,
    _command: {
      _module,
      _op,
      _params,
    },
  };
}

function refresh_records_step(input: {
  _entity_id: string;
  _app_id: string;
  _env: string;
  _data_source: string;
}): Record<string, unknown> {
  const step_id = `refresh-${input._entity_id}-records`;
  return {
    ...command_step(step_id, "entity-manager", "find", {
      _app_id: input._app_id,
      _env: input._env,
      _entity: input._entity_id,
      _filter: {},
    }),
    _output: {
      _to: {
        _type: "xdata",
        _key: input._data_source,
      },
      _value: `$step.${step_id}._result._records`,
    },
  };
}

function build_flow_artifact(input: {
  _flow: XVibePlannerV2CompiledFlow;
  _entity: XVibePlannerV2CompiledEntity;
  _app_id: string;
  _env: string;
}): Record<string, unknown> {
  const flow = input._flow;
  const fields = entity_fields(input._entity);
  const mapped_fields = fields.map((field) => field._id);
  const entity_id = input._entity._id;
  const data_source = tracker_records_data_source(entity_id);
  const kind = flow._flow_kind ?? "custom";
  let steps: Record<string, unknown>[];

  if (kind === "create_record") {
    steps = [
      command_step(`add-${entity_id}`, "entity-manager", "add", {
        _app_id: input._app_id,
        _env: input._env,
        _entity: entity_id,
        _data: flow_data_for_fields(fields),
        _mapped_fields: mapped_fields,
      }),
      refresh_records_step({
        _entity_id: entity_id,
        _app_id: input._app_id,
        _env: input._env,
        _data_source: data_source,
      }),
    ];
  } else if (kind === "update_record") {
    steps = [
      command_step(`update-${entity_id}`, "entity-manager", "update", {
        _app_id: input._app_id,
        _env: input._env,
        _entity: entity_id,
        _filter: { _id: "$event._id" },
        _updates: flow_patch_for_fields(fields),
        _mapped_fields: mapped_fields,
      }),
      refresh_records_step({
        _entity_id: entity_id,
        _app_id: input._app_id,
        _env: input._env,
        _data_source: data_source,
      }),
    ];
  } else if (kind === "delete_record") {
    steps = [
      command_step(`delete-${entity_id}`, "entity-manager", "delete", {
        _app_id: input._app_id,
        _env: input._env,
        _entity: entity_id,
        _id: "$event._id",
      }),
      refresh_records_step({
        _entity_id: entity_id,
        _app_id: input._app_id,
        _env: input._env,
        _data_source: data_source,
      }),
    ];
  } else if (kind === "record_action") {
    if (mapped_fields.includes("action_type")) {
      const data = flow_data_for_fields(fields);
      data.action_type = flow._title ?? flow._id;
      steps = [
        command_step(`${flow._id}-record`, "entity-manager", "add", {
          _app_id: input._app_id,
          _env: input._env,
          _entity: entity_id,
          _data: data,
          _mapped_fields: mapped_fields,
        }),
        refresh_records_step({
          _entity_id: entity_id,
          _app_id: input._app_id,
          _env: input._env,
          _data_source: data_source,
        }),
      ];
    } else {
      steps = [
        command_step(`${flow._id}-touch`, "xd", "touch", {
          key: `flow:${flow._id}`,
          source: "confirmed_planner_v2_tracker_plan",
        }),
      ];
    }
  } else {
    steps = [
      command_step(`${flow._id}-touch`, "xd", "touch", {
        key: `flow:${flow._id}`,
        source: "confirmed_planner_v2_tracker_plan",
      }),
    ];
  }

  return {
    _id: flow._id,
    _title: flow._title ?? title_from_id(flow._id),
    ...(flow._purpose ? { _purpose: flow._purpose } : {}),
    _planner_version: "v2",
    _source: "confirmed_planner_v2_tracker_plan",
    ...(flow._flow_kind ? { _flow_kind: flow._flow_kind } : {}),
    ...(flow._target_entity_id ? { _target_entity_id: flow._target_entity_id } : {}),
    ...(flow._semantic_concept_ids?.length
      ? { _semantic_concept_ids: clone_json(flow._semantic_concept_ids) }
      : {}),
    _steps: steps,
  };
}

function create_flow_for_entity(
  handoff: XVibePlannerV2GenerationHandoff,
  entity_id: string,
): XVibePlannerV2CompiledFlow | undefined {
  return handoff._flows.find((flow) =>
    flow._target_entity_id === entity_id && flow._flow_kind === "create_record"
  ) ?? handoff._flows.find((flow) => flow._flow_kind === "create_record");
}

function row_action_flows(
  handoff: XVibePlannerV2GenerationHandoff,
  entity_id: string,
): XVibePlannerV2CompiledFlow[] {
  return handoff._flows.filter((flow) =>
    (flow._target_entity_id === entity_id || !flow._target_entity_id) &&
    (flow._flow_kind === "update_record" || flow._flow_kind === "delete_record")
  );
}

function goal_label(value: unknown): string | undefined {
  if (typeof value === "number") return String(value);
  if (!value || typeof value !== "object") return undefined;
  const record = value as Record<string, unknown>;
  const amount =
    typeof record._amount === "number"
      ? String(record._amount)
      : read_string(record._amount);
  const unit = read_string(record._unit);
  if (amount && unit) return `${amount} ${unit}`;
  return amount;
}

function build_columns(input: {
  _entity: XVibePlannerV2CompiledEntity;
  _handoff: XVibePlannerV2GenerationHandoff;
}): Record<string, unknown>[] {
  return entity_fields(input._entity).map((field) => {
    const title = field_presentation_label({
      _entity: input._entity,
      _handoff: input._handoff,
      _field: field,
    });
    return {
      _key: field._id,
      _title: title,
      _value_type: field._type,
      ...(field._type === "datetime" ? { _format: "relative-datetime" } : {}),
      ...(field._type === "date" ? { _format: "date" } : {}),
      ...(field._required !== undefined ? { _required: field._required } : {}),
      ...(field._options?.length ? { _options: clone_json(field._options) } : {}),
    };
  });
}

function tracker_records_data_source(entity_id: string): string {
  return `${entity_id}:records`;
}

function aggregation_period_is_daily(period: unknown): boolean {
  if (typeof period !== "string") return false;
  const normalized = period.trim().toLocaleLowerCase();
  return normalized === "day" ||
    normalized === "daily" ||
    normalized === "today" ||
    normalized.includes("per day") ||
    normalized.includes("every day") ||
    normalized.includes("current day");
}

function tracker_aggregation_filter(input: {
  _aggregation?: Record<string, unknown>;
  _tracker?: XVibePlannerV2GenerationHandoff["_tracker"];
}): Record<string, unknown> | undefined {
  const aggregation = input._aggregation ?? {};
  const period_field_id =
    read_string(aggregation._period_field_id) ??
    read_string(input._tracker?._time_field_id);
  if (!period_field_id) return undefined;

  const period =
    read_string(aggregation._period) ??
    read_string(aggregation._temporal_grain) ??
    read_string(aggregation._window);
  if (!aggregation_period_is_daily(period)) return undefined;

  return {
    _field: period_field_id,
    _operator: "current_day",
  };
}

function build_tracker_stats(input: {
  _view_id: string;
  _metric_field: XVibePlannerV2CompiledField;
  _aggregation?: Record<string, unknown>;
  _tracker?: XVibePlannerV2GenerationHandoff["_tracker"];
  _handoff: XVibePlannerV2GenerationHandoff;
  _data_source: string;
}): Record<string, unknown> {
  const aggregation = input._aggregation ?? {};
  const operation = read_string(aggregation._operation) ?? "sum";
  const metric_id = read_string(aggregation._id) ?? `${operation}_${input._metric_field._id}`;
  const title =
    `${presentation_metric_label(input._handoff, input._metric_field)} ${lower_first(period_label(aggregation))}`;
  const filter = tracker_aggregation_filter({
    _aggregation: aggregation,
    _tracker: input._tracker,
  });
  const unit = field_unit_label(input._handoff, input._metric_field);

  return {
    _id: `${input._view_id}-current-total`,
    _type: "xstats",
    _data_source: input._data_source,
    _variant: "plain",
    _density: "compact",
    _items: [
      {
        _id: metric_id,
        _title: title,
        _aggregate: operation,
        _field: input._metric_field._id,
        ...(unit ? { _value_suffix: unit } : {}),
        ...(filter ? { _filter: filter } : {}),
      },
    ],
    _tracker_aggregation: clone_json(aggregation),
  };
}

function build_tracker_activity_stats(input: {
  _view_id: string;
  _entity: XVibePlannerV2CompiledEntity;
  _handoff: XVibePlannerV2GenerationHandoff;
  _data_source: string;
}): Record<string, unknown> {
  const time_field = time_field_for_tracker(input._handoff._tracker, input._entity);
  return {
    _id: `${input._view_id}-activity-summary`,
    _type: "xstats",
    _data_source: input._data_source,
    _variant: "elevated",
    _density: "comfortable",
    _items: [
      {
        _id: "entries_today",
        _title: `${entity_record_label(input._handoff, input._entity)} Today`,
        _aggregate: "count",
        ...(time_field
          ? {
            _filter: {
              _field: time_field._id,
              _operator: "current_day",
            },
          }
          : {}),
      },
    ],
  };
}

function xui_control_for_field(field: XVibePlannerV2CompiledField): PlannerV2XuiControl {
  if (field._type === "choice") {
    return { _type: "select" };
  }
  if (field._type === "text") {
    return { _type: "input", _input_type: "text" };
  }
  if (field._type === "number") {
    return { _type: "input", _input_type: "number" };
  }
  if (field._type === "date") {
    return { _type: "input", _input_type: "date" };
  }
  if (field._type === "datetime") {
    return { _type: "input", _input_type: "datetime-local" };
  }
  if (field._type === "boolean") {
    return { _type: "input", _input_type: "checkbox" };
  }

  throw new XError(
    "E_XVIBE_PLANNER_V2_UNSUPPORTED_XUI_CONTROL",
    "Planner V2 tracker generation cannot map compiled field type to a supported XUI control.",
    {
      _meta: {
        _field_id: field._id,
        _field_type: (field as Record<string, unknown>)._type,
        _supported_field_types: ["text", "number", "date", "datetime", "boolean", "choice"],
        _supported_xui_control_types: ["input", "select"],
      },
    },
  );
}

function build_form_fields(
  input: {
    _entity: XVibePlannerV2CompiledEntity;
    _handoff: XVibePlannerV2GenerationHandoff;
  },
): Record<string, unknown>[] {
  const entity = input._entity;
  return entity_fields(entity).map((field) => {
    const control = xui_control_for_field(field);
    const unit = field_unit_label(input._handoff, field);
    const label = field_presentation_label({
      _entity: entity,
      _handoff: input._handoff,
      _field: field,
    });
    return {
      _id: `tracker-field-${entity._id}-${field._id}`,
      _type: "field",
      _label: label,
      ...(unit ? { _hint: unit } : {}),
      ...(field._required !== undefined ? { _required: field._required } : {}),
      _control: {
        ...control,
        name: field._id,
        _data_output: `tracker_form.${field._id}`,
        _update_data_source_event: control._type === "select" ? "change" : "input",
        ...(field._options?.length
          ? {
            _options: field._options.map((option) => ({
              label: option._label,
              value: option._id,
            })),
          }
          : {}),
      },
    };
  });
}

function form_flow_payload(entity: XVibePlannerV2CompiledEntity): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  for (const field of entity_fields(entity)) {
    payload[field._id] = `$xdata.tracker_form.${field._id}`;
  }
  return payload;
}

function build_row_actions(input: {
  _id: string;
  _entity_id: string;
  _handoff: XVibePlannerV2GenerationHandoff;
}): Record<string, unknown>[] {
  return row_action_flows(input._handoff, input._entity_id).map((flow) => ({
    _type: "button",
    _text: flow._title ?? title_from_id(flow._id),
    _variant: flow._flow_kind === "delete_record" ? "danger" : "subtle",
    _density: "compact",
    _on: {
      click: {
        _module: "flow-client",
        _op: "trigger",
        _params: {
          _flow_id: flow._id,
          _event_name: "click",
          _event_payload: {
            _id: "$row._id",
            ...(flow._flow_kind === "update_record" ? { _patch: "$row" } : {}),
          },
          _object_id: "$event.currentTarget.id",
          _source: "ui",
        },
      },
    },
    _requires_record_id: true,
    _record_id: "$row._id",
  }));
}

function build_table(input: {
  _id: string;
  _entity: XVibePlannerV2CompiledEntity;
  _handoff: XVibePlannerV2GenerationHandoff;
  _include_row_actions: boolean;
}): Record<string, unknown> {
  const entity_id = input._entity._id;
  const data_source = tracker_records_data_source(entity_id);
  const actions = input._include_row_actions
    ? build_row_actions({
      _id: input._id,
      _entity_id: entity_id,
      _handoff: input._handoff,
    })
    : [];
  return {
    _id: input._id,
    _type: "table",
    _entity: entity_id,
    _data_source: data_source,
    _rows: data_source,
    _row_key: "_id",
    _variant: "subtle",
    _density: "compact",
    _hover: true,
    _bordered: false,
    _empty_text: "No records yet",
    _columns: [
      ...build_columns({
        _entity: input._entity,
        _handoff: input._handoff,
      }),
      ...(actions.length > 0
        ? [
          {
            _key: "actions",
            _title: "Actions",
            _type: "actions",
            _actions: actions,
          },
        ]
        : []),
    ],
  };
}

function build_tracker_recent_list(input: {
  _id: string;
  _entity: XVibePlannerV2CompiledEntity;
  _handoff: XVibePlannerV2GenerationHandoff;
  _metric_field?: XVibePlannerV2CompiledField;
}): Record<string, unknown> {
  const data_source = tracker_records_data_source(input._entity._id);
  const time_field = time_field_for_tracker(input._handoff._tracker, input._entity);
  const excluded = new Set<string>([
    ...(time_field ? [time_field._id] : []),
    ...(input._metric_field ? [input._metric_field._id] : []),
  ]);
  const action_type_field = entity_fields(input._entity).find((field) => field._id === "action_type");
  const descriptive_field = first_descriptive_field(input._entity, excluded);
  const unit = field_unit_label(input._handoff, input._metric_field);
  const title_field = descriptive_field?._id ?? action_type_field?._id ?? "description";
  const row_actions = build_row_actions({
    _id: input._id,
    _entity_id: input._entity._id,
    _handoff: input._handoff,
  });

  return {
    _id: input._id,
    _type: "xlist",
    _data_source: data_source,
    _items: data_source,
    _row_key: "_id",
    _variant: "card",
    _density: "comfortable",
    _selectable: false,
    _empty_text: "No activity yet",
    _item: {
      _title: {
        _field: title_field,
        _fallback: entity_record_label(input._handoff, input._entity),
      },
      ...(time_field
        ? {
          _subtitle: {
            _field: time_field._id,
            _format: time_field._type === "date" ? "date" : "relative-datetime",
          },
        }
        : {}),
      ...(descriptive_field &&
        descriptive_field._id !== action_type_field?._id &&
        descriptive_field._id !== title_field
        ? { _description: { _field: descriptive_field._id } }
        : {}),
      ...(action_type_field ? { _badge: { _field: action_type_field._id } } : {}),
      ...(input._metric_field
        ? {
          _trailing: {
            _field: input._metric_field._id,
            _format: "number",
            ...(unit ? { _suffix: ` ${unit}` } : {}),
          },
        }
        : {}),
      ...(row_actions.length > 0 ? { _actions: row_actions } : {}),
    },
  };
}

function build_tracker_main_view(input: {
  _view: XVibePlannerV2CompiledView;
  _entity: XVibePlannerV2CompiledEntity;
  _handoff: XVibePlannerV2GenerationHandoff;
}): Record<string, unknown> {
  const view = input._view;
  const entity = input._entity;
  const tracker = input._handoff._tracker;
  const data_source = tracker_records_data_source(entity._id);
  const create_flow = create_flow_for_entity(input._handoff, entity._id);
  const metric_field_id = tracker?._metric_field_ids[0];
  const metric_field = entity_fields(entity).find((field) => field._id === metric_field_id);
  const aggregation = tracker?._aggregations[0];
  const record_label = entity_record_label(input._handoff, entity);
  const view_title = tracker_view_title({
    _view: view,
    _entity: entity,
    _handoff: input._handoff,
    _metric_field: metric_field,
  });
  const action_label = create_action_label({
    _handoff: input._handoff,
    _entity: entity,
    _create_flow: create_flow,
  });
  const goal = tracker?._goal_tracking;
  const goal_text =
    goal?._enabled && goal._status === "planned"
      ? goal_label(goal._value)
      : undefined;

  return {
    _id: view._id,
    _type: "view",
    _title: view_title,
    _planner_version: "v2",
    _source: "confirmed_planner_v2_tracker_plan",
    _on_mount: {
      _module: "entity-client",
      _op: "find",
      _params: {
        _entity: entity._id,
        _filter: {},
        _output: data_source,
      },
    },
    _tracker: {
      _entity_id: entity._id,
      ...(tracker?._time_field_id ? { _time_field_id: tracker._time_field_id } : {}),
      _metric_field_ids: tracker?._metric_field_ids ?? [],
      _aggregation_ids: tracker?._aggregations.map((item) => item._id) ?? [],
      _goal_tracking: clone_json(goal ?? {
        _enabled: false,
        _status: "missing_optional",
      }),
    },
    _children: [
      {
        _id: `${view._id}-page`,
        _type: "xpage",
        _width: "contained",
        _density: "comfortable",
        _children: [
          {
            _id: `${view._id}-header`,
            _type: "xpage-header",
            _title: view_title,
            _subtitle: metric_field
              ? period_label(aggregation as Record<string, unknown> | undefined)
              : period_label({ _period: "daily" }),
            _actions: [
              {
                _id: `${view._id}-header-action`,
                _type: "button",
                _text: action_label,
                ...(create_flow
                  ? {
                    _flow: {
                      _id: create_flow._id,
                      _payload: form_flow_payload(entity),
                    },
                    _flow_event: "click",
                  }
                  : {}),
              },
            ],
          },
          {
            _id: `${view._id}-summary`,
            _type: "xsection",
            ...(!metric_field ? { _title: "Activity summary" } : {}),
            _children: [
              {
                _id: `${view._id}-summary-grid`,
                _type: "grid",
                _min_col_width: 260,
                _gap: 16,
                _children: [
                  metric_field
                    ? build_tracker_stats({
                      _view_id: view._id,
                      _metric_field: metric_field,
                      _aggregation: aggregation as Record<string, unknown> | undefined,
                      _tracker: tracker,
                      _handoff: input._handoff,
                      _data_source: data_source,
                    })
                    : build_tracker_activity_stats({
                      _view_id: view._id,
                      _entity: entity,
                      _handoff: input._handoff,
                      _data_source: data_source,
                    }),
                  ...(goal_text
                    ? [
                      {
                        _id: `${view._id}-goal`,
                        _type: "kpi-card",
                        _label: "Goal",
                        _value: goal_text,
                        _delta: "Planned target",
                        _delta_state: "flat",
                        _tracker_goal: clone_json(goal),
                      },
                    ]
                    : []),
                ],
              },
            ],
          },
          {
            _id: `${view._id}-recent`,
            _type: "xsection",
            _title: "Recent activity",
            _children: [
              build_tracker_recent_list({
                _id: `${view._id}-recent-list`,
                _entity: entity,
                _handoff: input._handoff,
                _metric_field: metric_field,
              }),
            ],
          },
          {
            _id: `${view._id}-log`,
            _type: "xsection",
            _title: action_label,
            _subtitle: `New ${lower_first(record_label)}`,
            _children: [
              {
                _id: `${view._id}-log-fields`,
                _type: "grid",
                _min_col_width: 220,
                _gap: 12,
                _children: build_form_fields({
                  _entity: entity,
                  _handoff: input._handoff,
                }),
              },
              {
                _id: `${view._id}-log-actions`,
                _type: "toolbar",
                _children: [
                  {
                    _id: `${view._id}-add`,
                    _type: "button",
                    _text: action_label,
                    ...(create_flow
                      ? {
                        _flow: {
                          _id: create_flow._id,
                          _payload: form_flow_payload(entity),
                        },
                        _flow_event: "click",
                      }
                      : {}),
                  },
                ],
              },
            ],
          },
          {
            _id: `${view._id}-history-link`,
            _type: "xsection",
            _title: "History",
            _children: [
              {
                _id: `${view._id}-history-preview`,
                _type: "table",
                _entity: entity._id,
                _data_source: data_source,
                _rows: data_source,
                _row_key: "_id",
                _variant: "subtle",
                _density: "compact",
                _hover: true,
                _bordered: false,
                _empty_text: "No records yet",
                _columns: build_columns({
                  _entity: entity,
                  _handoff: input._handoff,
                }),
              },
            ],
          },
        ],
      },
    ],
  };
}

function build_tracker_history_view(input: {
  _view: XVibePlannerV2CompiledView;
  _entity: XVibePlannerV2CompiledEntity;
  _handoff: XVibePlannerV2GenerationHandoff;
}): Record<string, unknown> {
  const data_source = tracker_records_data_source(input._entity._id);
  const tracker = input._handoff._tracker;
  const metric_field_id = tracker?._metric_field_ids[0];
  const metric_field = entity_fields(input._entity).find((field) => field._id === metric_field_id);
  const view_title = tracker_view_title({
    _view: input._view,
    _entity: input._entity,
    _handoff: input._handoff,
    _metric_field: metric_field,
    _history: true,
  });
  return {
    _id: input._view._id,
    _type: "view",
    _title: view_title,
    _planner_version: "v2",
    _source: "confirmed_planner_v2_tracker_plan",
    _on_mount: {
      _module: "entity-client",
      _op: "find",
      _params: {
        _entity: input._entity._id,
        _filter: {},
        _output: data_source,
      },
    },
    _children: [
      {
        _id: `${input._view._id}-page`,
        _type: "xpage",
        _width: "contained",
        _density: "comfortable",
        _children: [
          {
            _id: `${input._view._id}-header`,
            _type: "xpage-header",
            _title: view_title,
            _subtitle: `${entity_record_label(input._handoff, input._entity)} records`,
          },
          {
            _id: `${input._view._id}-records`,
            _type: "xsection",
            _title: "All records",
            _children: [
              build_table({
                _id: `${input._view._id}-table`,
                _entity: input._entity,
                _handoff: input._handoff,
                _include_row_actions: true,
              }),
            ],
          },
        ],
      },
    ],
  };
}

function primary_entity_for_handoff(
  handoff: XVibePlannerV2GenerationHandoff,
): XVibePlannerV2CompiledEntity {
  const primary_id = handoff._tracker?._primary_entity_id;
  const entity =
    (primary_id
      ? handoff._entities.find((candidate) => candidate._id === primary_id)
      : undefined) ?? handoff._entities[0];
  if (!entity) {
    throw new Error("Planner V2 tracker generation requires a compiled primary entity.");
  }
  return entity;
}

function build_view_artifact(
  view: XVibePlannerV2CompiledView,
  handoff: XVibePlannerV2GenerationHandoff,
): Record<string, unknown> {
  const entity = primary_entity_for_handoff(handoff);
  if (view._view_kind === "tracker_main") {
    return build_tracker_main_view({ _view: view, _entity: entity, _handoff: handoff });
  }
  return build_tracker_history_view({ _view: view, _entity: entity, _handoff: handoff });
}

function find_requested_artifact(
  input: {
    _handoff: XVibePlannerV2GenerationHandoff;
    _item: XVibeArtifactExecutionItem;
    _app_id: string;
    _env: string;
  },
): PlannerV2RuntimeArtifact {
  const handoff = input._handoff;
  const requested_id = input._item._artifact_id;
  if (input._item._artifact_type === "entity") {
    const entity = requested_id
      ? handoff._entities.find((candidate) => candidate._id === requested_id)
      : handoff._entities[0];
    if (!entity) throw new Error(`Planner V2 entity artifact is not in the confirmed handoff: ${requested_id ?? "<unspecified>"}`);
    return {
      _artifact_type: "entity",
      _artifact_id: entity._id,
      _artifact: build_entity_artifact(entity),
    };
  }

  if (input._item._artifact_type === "flow") {
    const flow = requested_id
      ? handoff._flows.find((candidate) => candidate._id === requested_id)
      : handoff._flows[0];
    if (!flow) throw new Error(`Planner V2 flow artifact is not in the confirmed handoff: ${requested_id ?? "<unspecified>"}`);
    const entity_id = flow._target_entity_id ?? handoff._tracker?._primary_entity_id;
    const entity =
      (entity_id
        ? handoff._entities.find((candidate) => candidate._id === entity_id)
        : undefined) ?? primary_entity_for_handoff(handoff);
    return {
      _artifact_type: "flow",
      _artifact_id: flow._id,
      _artifact: build_flow_artifact({
        _flow: flow,
        _entity: entity,
        _app_id: input._app_id,
        _env: input._env,
      }),
    };
  }

  if (input._item._artifact_type === "view") {
    const view = requested_id
      ? handoff._views.find((candidate) => candidate._id === requested_id)
      : handoff._views[0];
    if (!view) throw new Error(`Planner V2 view artifact is not in the confirmed handoff: ${requested_id ?? "<unspecified>"}`);
    return {
      _artifact_type: "view",
      _artifact_id: view._id,
      _artifact: build_view_artifact(view, handoff),
    };
  }

  throw new Error(`Planner V2 generation does not support artifact type '${input._item._artifact_type}'.`);
}

function with_runtime_scope(
  artifact: Record<string, unknown>,
  input: XVibePlannerV2MaterializeArtifactInput,
): Record<string, unknown> {
  return {
    ...artifact,
    _planner_v2_runtime: {
      _app_id: input._app_id,
      _env: input._env,
      ...(input._generation_id ? { _generation_id: input._generation_id } : {}),
    },
  };
}

async function view_exists(input: {
  _app_id: string;
  _env: string;
  _view_id: string;
}): Promise<boolean> {
  let result: unknown;
  try {
    result = await _x.execute({
      _module: "server-xvm",
      _op: "get_view",
      _params: {
        _app_id: input._app_id,
        _env: input._env,
        _view_id: input._view_id,
      },
    } as any) as unknown;
  } catch (error) {
    if (error instanceof XError && error._code === "E_XVM_VIEW_NOT_FOUND") {
      return false;
    }
    throw error;
  }

  if (!result || typeof result !== "object") return false;
  const response = result as {
    _ok?: unknown;
    _result?: { _code?: unknown };
    _error?: unknown;
  };
  if (response._ok === true) return true;
  const code =
    read_string(response._result?._code) ??
    (typeof response._error === "object" && response._error
      ? read_string((response._error as Record<string, unknown>)._code)
      : undefined);
  if (code === "E_XVM_VIEW_NOT_FOUND") return false;
  throw new XError(
    "E_XVIBE_PLANNER_V2_VIEW_LOOKUP_FAILED",
    "Planner V2 tracker generation could not determine whether the target view exists.",
    {
      _meta: {
        _view_id: input._view_id,
        _result: result,
      },
    },
  );
}

function create_generated_view_operation(input: {
  _artifact: Record<string, unknown>;
  _request: XVibePlannerV2MaterializeArtifactInput;
  _kind: "view.create" | "view.replace";
}): Record<string, unknown> {
  const view_id = read_string(input._artifact._id);
  if (!view_id) {
    throw new XError(
      "E_XVIBE_PLANNER_V2_VIEW_ID_MISSING",
      "Planner V2 tracker view artifact requires a view id.",
    );
  }

  return {
    _type: "xvibe-generated-operation",
    _contract_version: 1,
    _id: `planner-v2-${view_id}-${input._kind.replace(".", "-")}`,
    _source_step_id: "planner-v2-tracker-generation",
    _kind: input._kind,
    _target: {
      _app_id: input._request._app_id,
      _env: input._request._env,
      _view_id: view_id,
    },
    _artifact: {
      _artifact_type: "view",
      _contract_version: 1,
      _view: input._artifact,
    },
    _validation: {
      _state: "validated",
      _validator: "planner_v2_generation_adapter",
    },
    ...(view_id === "tracker_main" ? { _set_default_view: true } : {}),
  };
}

async function persist_artifact(input: {
  _artifact: PlannerV2RuntimeArtifact;
  _request: XVibePlannerV2MaterializeArtifactInput;
}): Promise<Record<string, unknown> | undefined> {
  const artifact = with_runtime_scope(input._artifact._artifact, input._request);
  const base_params = {
    _app_id: input._request._app_id,
    _env: input._request._env,
    ...(input._request._generation_id ? { _generation_id: input._request._generation_id } : {}),
  };
  let command;
  if (input._artifact._artifact_type === "view") {
    const view_id = read_string(artifact._id);
    if (!view_id) {
      throw new XError(
        "E_XVIBE_PLANNER_V2_VIEW_ID_MISSING",
        "Planner V2 tracker view artifact requires a view id.",
      );
    }
    const existing_view = await view_exists({
      _app_id: input._request._app_id,
      _env: input._request._env,
      _view_id: view_id,
    });
    command = {
      _module: "server-xvm",
      _op: "apply_generated_operation",
      _params: {
        ...base_params,
        _operation: create_generated_view_operation({
          _artifact: artifact,
          _request: input._request,
          _kind: existing_view ? "view.replace" : "view.create",
        }),
        ...(view_id === "tracker_main" ? { _set_default_view: true } : {}),
      },
    };
  } else {
    command =
      input._artifact._artifact_type === "entity"
        ? {
            _module: "server-xvm",
            _op: "set_entity",
            _params: {
              ...base_params,
              _entity: artifact,
            },
          }
        : {
            _module: "server-xvm",
            _op: "set_flow",
            _params: {
              ...base_params,
              _flow: artifact,
            },
          };
  }
  const result = await _x.execute(command as any) as unknown;
  if (
    result &&
    typeof result === "object" &&
    "_ok" in result &&
    (result as { _ok?: unknown })._ok === false
  ) {
    throw new Error(
      `Planner V2 ${input._artifact._artifact_type} persistence failed: ${JSON.stringify(result)}`,
    );
  }
  return result && typeof result === "object"
    ? clone_json(result as Record<string, unknown>)
    : undefined;
}

export class PlannerV2GenerationAdapter {
  async materialize_artifact(
    input: XVibePlannerV2MaterializeArtifactInput,
  ): Promise<XVibePlannerV2GeneratedArtifactSummary> {
    const handoff = input._handoff;
    if (handoff._planner_version !== "v2") {
      throw new Error("Planner V2 generation adapter received a non-V2 handoff.");
    }
    if (handoff._capability_plan._starter_shape !== "tracker") {
      throw new Error(
        `Planner V2 generation currently supports tracker plans only, not '${handoff._capability_plan._starter_shape}'.`,
      );
    }
    const runtime_artifact = find_requested_artifact({
      _handoff: handoff,
      _item: input._item,
      _app_id: input._app_id,
      _env: input._env,
    });
    const persistence_result = await persist_artifact({
      _artifact: runtime_artifact,
      _request: input,
    });
    _xlog.log("[xvibe] planner v2 tracker artifact materialized", {
      _artifact_type: runtime_artifact._artifact_type,
      _artifact_id: runtime_artifact._artifact_id,
      _app_id: input._app_id,
      _env: input._env,
    });
    const is_primary_view =
      runtime_artifact._artifact_type === "view" &&
      runtime_artifact._artifact_id === "tracker_main";
    const persistence_result_object =
      persistence_result && typeof persistence_result === "object"
        ? persistence_result
        : undefined;
    const persistence_result_payload =
      persistence_result_object &&
      typeof persistence_result_object._result === "object" &&
      persistence_result_object._result !== null
        ? persistence_result_object._result as Record<string, unknown>
        : undefined;
    const refresh =
      persistence_result_payload &&
      typeof persistence_result_payload._refresh === "object" &&
      persistence_result_payload._refresh !== null
        ? persistence_result_payload._refresh as Record<string, unknown>
        : undefined;

    return {
      _artifact_type: runtime_artifact._artifact_type,
      _artifact_id: runtime_artifact._artifact_id,
      ...(is_primary_view
        ? {
          _primary_view_id: runtime_artifact._artifact_id,
          _default_view_id: runtime_artifact._artifact_id,
        }
        : {}),
      ...(refresh ? { _refresh: refresh } : {}),
    };
  }

  create_app_plan(handoff: XVibePlannerV2GenerationHandoff): XVibeAppPlan {
    return clone_json(handoff._app_plan);
  }
}
