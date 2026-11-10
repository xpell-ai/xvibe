import { _xlog } from "@xpell/core";
import {
  create_xvibe_planner_v2_empty_canonical_application_plan,
  type XVibePlannerV2CanonicalApplicationPlan,
  type XVibePlannerV2CapabilityBinding,
  type XVibePlannerV2CompiledEntity,
  type XVibePlannerV2CompiledField,
  type XVibePlannerV2CompiledFlow,
  type XVibePlannerV2CompiledView,
  type XVibePlannerV2PlanningDecision,
  type XVibePlannerV2SemanticConcept,
  type XVibePlannerV2SemanticInterpretation,
  type XVibePlannerV2StarterCapabilityContract,
  type XVibePlannerV2TrackerAggregation,
} from "./PlannerV2Contracts.js";

export type XVibePlannerV2TrackerCapabilityCompilerInput = {
  _intent: XVibePlannerV2SemanticInterpretation;
  _starter_capability_contract: XVibePlannerV2StarterCapabilityContract;
};

export type XVibePlannerV2TrackerCapabilityCompilerResult = {
  _canonical_plan: XVibePlannerV2CanonicalApplicationPlan;
  _warnings: string[];
};

type PlannerV2MetricRole = "source" | "derived" | "unknown";

type PlannerV2StoredMetric = {
  _metric: XVibePlannerV2SemanticConcept;
  _unit?: XVibePlannerV2SemanticConcept;
  _field_id: string;
};

type PlannerV2MetricModel = {
  _stored_metrics: PlannerV2StoredMetric[];
  _derived_metrics: XVibePlannerV2SemanticConcept[];
  _ambiguous_metrics: XVibePlannerV2SemanticConcept[];
  _requires_source_metric_decision: boolean;
};

function slug(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/gu, "_")
    .replace(/^_+|_+$/gu, "")
    .replace(/_+/gu, "_") || "item";
}

function title(value: string): string {
  return value
    .replace(/_/gu, " ")
    .trim()
    .replace(/\b\w/gu, (character) => character.toLocaleUpperCase());
}

function primary_record_id(record: XVibePlannerV2SemanticConcept): string {
  const normalized = slug(record._label);
  return normalized
    .replace(/_(entry|record|item)$/u, "")
    .replace(/^(entry|record|item)_/u, "") || normalized;
}

function concept_ids(concepts: XVibePlannerV2SemanticConcept[]): string[] {
  return concepts.map((concept) => concept._concept_id);
}

function by_kind(
  concepts: XVibePlannerV2SemanticConcept[],
  kind: XVibePlannerV2SemanticConcept["_kind"],
): XVibePlannerV2SemanticConcept[] {
  return concepts.filter((concept) => concept._kind === kind);
}

function find_primary_record(
  concepts: XVibePlannerV2SemanticConcept[],
): XVibePlannerV2SemanticConcept | undefined {
  return by_kind(concepts, "record")[0] ?? by_kind(concepts, "entity")[0];
}

function field(input: {
  _id: string;
  _title: string;
  _type: XVibePlannerV2CompiledField["_type"];
  _required?: boolean;
  _purpose?: string;
  _semantic_concept_ids?: string[];
  _unit_concept_id?: string;
  _options?: XVibePlannerV2CompiledField["_options"];
}): XVibePlannerV2CompiledField {
  return {
    _id: input._id,
    _title: input._title,
    _type: input._type,
    ...(input._required !== undefined ? { _required: input._required } : {}),
    ...(input._purpose ? { _purpose: input._purpose } : {}),
    ...(input._semantic_concept_ids && input._semantic_concept_ids.length > 0
      ? { _semantic_concept_ids: input._semantic_concept_ids }
      : {}),
    ...(input._unit_concept_id ? { _unit_concept_id: input._unit_concept_id } : {}),
    ...(input._options && input._options.length > 0 ? { _options: input._options } : {}),
    _provenance: {
      _source: "xvibe",
      _confidence: {
        _score: 1,
      },
    },
  };
}

function unique_fields(fields: XVibePlannerV2CompiledField[]): XVibePlannerV2CompiledField[] {
  const seen = new Set<string>();
  const output: XVibePlannerV2CompiledField[] = [];
  for (const item of fields) {
    if (seen.has(item._id)) continue;
    seen.add(item._id);
    output.push(item);
  }
  return output;
}

function concept_text(concept: XVibePlannerV2SemanticConcept): string {
  return [
    concept._label,
    concept._description ?? "",
    ...(concept._aliases ?? []),
  ].join(" ").toLocaleLowerCase();
}

function attribute_text(concept: XVibePlannerV2SemanticConcept): string {
  if (!concept._attributes) return "";
  return JSON.stringify(concept._attributes).toLocaleLowerCase();
}

function relation_text(concept: XVibePlannerV2SemanticConcept): string {
  return (concept._relations ?? [])
    .map((relation) => relation._relation)
    .join(" ")
    .toLocaleLowerCase();
}

function explicit_metric_role(concept: XVibePlannerV2SemanticConcept): PlannerV2MetricRole {
  const attributes = concept._attributes ?? {};
  const raw_role =
    attributes._metric_role ??
    attributes.metric_role ??
    attributes._role ??
    attributes.role;
  if (typeof raw_role !== "string") return "unknown";
  const normalized = raw_role.trim().toLocaleLowerCase();
  if (/(derived|aggregate|aggregation|computed|calculated|sum|total|count|average)/u.test(normalized)) {
    return "derived";
  }
  if (/(source|recorded|input|stored|per[_\s-]?record|per[_\s-]?entry|measurement)/u.test(normalized)) {
    return "source";
  }
  return "unknown";
}

function metric_role(concept: XVibePlannerV2SemanticConcept): PlannerV2MetricRole {
  const explicit = explicit_metric_role(concept);
  if (explicit !== "unknown") return explicit;

  const relations = relation_text(concept);
  if (/(derived|aggregate|aggregation|computed|calculated|sum|total)/u.test(relations)) {
    return "derived";
  }

  const attributes = attribute_text(concept);
  if (/(derived|aggregate|aggregation|computed|calculated|sum|total|count|average)/u.test(attributes)) {
    return "derived";
  }
  if (/(source|recorded|input|stored|per[_\s-]?record|per[_\s-]?entry|measurement)/u.test(attributes)) {
    return "source";
  }

  const text = concept_text(concept);
  if (/\b(per|each)\s+(entry|record|item|event|sample|measurement)\b/u.test(text)) {
    return "source";
  }
  if (/\b(recorded|input|stored|loggable)\b/u.test(text)) {
    return "source";
  }
  if (/\b(total|sum|aggregate|aggregated|average|mean|count)\b/u.test(text)) {
    return "derived";
  }
  return "unknown";
}

function metric_targets(
  concept: XVibePlannerV2SemanticConcept,
): string[] {
  return (concept._relations ?? [])
    .filter((relation) =>
      /(source|derived|aggregate|aggregation|sum|total|computed|calculated|from|of)/iu
        .test(relation._relation)
    )
    .map((relation) => relation._target_concept_id);
}

function escape_regexp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

function strip_unit_suffix(
  label: string,
  unit: XVibePlannerV2SemanticConcept | undefined,
): string {
  if (!unit) return label;
  let output = label;
  const unit_labels = [unit._label, ...(unit._aliases ?? [])]
    .map((item) => item.trim())
    .filter(Boolean);
  for (const unit_label of unit_labels) {
    output = output.replace(
      new RegExp(`\\b${escape_regexp(unit_label)}\\b\\s*$`, "iu"),
      "",
    );
  }
  return output.trim();
}

function strip_source_metric_qualifiers(
  label: string,
  primary_record: XVibePlannerV2SemanticConcept,
): string {
  let output = ` ${label} `;
  output = output.replace(/\b(?:per|each)\s+(?:entry|record|item|event|sample|measurement)\b/giu, " ");
  output = output.replace(/\b(?:recorded|source|input|stored|loggable|measurement)\b/giu, " ");

  const record_labels = [
    primary_record._label,
    primary_record._label.replace(/\b(entry|record|item|event)\b/giu, "").trim(),
    ...(primary_record._aliases ?? []),
  ].filter(Boolean);
  for (const record_label of record_labels) {
    output = output.replace(
      new RegExp(`\\b(?:per|each)\\s+${escape_regexp(record_label)}\\b`, "giu"),
      " ",
    );
  }

  return output.replace(/\s+/gu, " ").trim() || label.trim();
}

function stored_metric_label(input: {
  _metric: XVibePlannerV2SemanticConcept;
  _unit?: XVibePlannerV2SemanticConcept;
  _primary_record: XVibePlannerV2SemanticConcept;
}): string {
  const without_unit = strip_unit_suffix(input._metric._label, input._unit);
  return strip_source_metric_qualifiers(without_unit, input._primary_record);
}

function metric_field_id(
  metric: XVibePlannerV2SemanticConcept,
  unit: XVibePlannerV2SemanticConcept | undefined,
  primary_record: XVibePlannerV2SemanticConcept,
): string {
  const metric_slug = slug(stored_metric_label({
    _metric: metric,
    _unit: unit,
    _primary_record: primary_record,
  }));
  if (!unit) return metric_slug;
  const unit_slug = slug(unit._label);
  return metric_slug === unit_slug || metric_slug.endsWith(`_${unit_slug}`)
    ? metric_slug
    : `${metric_slug}_${unit_slug}`;
}

function metric_field_title(input: {
  _metric: XVibePlannerV2SemanticConcept;
  _unit?: XVibePlannerV2SemanticConcept;
  _primary_record: XVibePlannerV2SemanticConcept;
}): string {
  const metric_title = title(stored_metric_label(input));
  const unit_title = input._unit ? title(input._unit._label) : "";
  if (!unit_title) return metric_title;
  const metric_slug = slug(metric_title);
  const unit_slug = slug(unit_title);
  return metric_slug === unit_slug || metric_slug.endsWith(`_${unit_slug}`)
    ? metric_title
    : `${metric_title} ${unit_title}`;
}

function metric_unit_for_index(input: {
  _metric: XVibePlannerV2SemanticConcept;
  _index: number;
  _units: XVibePlannerV2SemanticConcept[];
}): XVibePlannerV2SemanticConcept | undefined {
  const related_unit_id = input._metric._relations
    ?.find((relation) => /(unit|measured)/iu.test(relation._relation))
    ?._target_concept_id;
  if (related_unit_id) {
    const related_unit = input._units.find((unit) =>
      unit._concept_id === related_unit_id
    );
    if (related_unit) return related_unit;
  }

  const attributes = input._metric._attributes ?? {};
  const raw_unit =
    attributes._unit_concept_id ??
    attributes.unit_concept_id ??
    attributes._unit ??
    attributes.unit;
  if (typeof raw_unit === "string" && raw_unit.trim()) {
    const normalized = raw_unit.trim().toLocaleLowerCase();
    const attribute_unit = input._units.find((unit) =>
      unit._concept_id === raw_unit ||
      unit._label.toLocaleLowerCase() === normalized ||
      slug(unit._label) === slug(raw_unit)
    );
    if (attribute_unit) return attribute_unit;
  }
  return input._units[input._index] ?? input._units[0];
}

function compile_metric_model(input: {
  _metrics: XVibePlannerV2SemanticConcept[];
  _units: XVibePlannerV2SemanticConcept[];
  _primary_record: XVibePlannerV2SemanticConcept;
}): PlannerV2MetricModel {
  const roles = new Map<string, PlannerV2MetricRole>();
  for (const metric of input._metrics) {
    roles.set(metric._concept_id, metric_role(metric));
  }

  const derived_metrics = input._metrics.filter((metric) =>
    roles.get(metric._concept_id) === "derived"
  );
  const explicit_sources = input._metrics.filter((metric) =>
    roles.get(metric._concept_id) === "source"
  );
  const unknown_metrics = input._metrics.filter((metric) =>
    roles.get(metric._concept_id) === "unknown"
  );

  const source_ids = new Set(explicit_sources.map((metric) => metric._concept_id));
  for (const derived of derived_metrics) {
    for (const target_id of metric_targets(derived)) {
      if (input._metrics.some((metric) => metric._concept_id === target_id)) {
        source_ids.add(target_id);
      }
    }
  }
  if (source_ids.size === 0 && input._metrics.length === 1) {
    source_ids.add(input._metrics[0]._concept_id);
  }
  if (
    source_ids.size === 0 &&
    derived_metrics.length > 0 &&
    unknown_metrics.length === 1
  ) {
    source_ids.add(unknown_metrics[0]._concept_id);
  }

  const requires_source_metric_decision =
    input._metrics.length > 1 &&
    source_ids.size === 0;
  const stored_metrics = input._metrics
    .filter((metric) => source_ids.has(metric._concept_id))
    .map((metric) => {
      const metric_index = input._metrics.indexOf(metric);
      const unit = metric_unit_for_index({
        _metric: metric,
        _index: metric_index,
        _units: input._units,
      });
      return {
        _metric: metric,
        ...(unit ? { _unit: unit } : {}),
        _field_id: metric_field_id(metric, unit, input._primary_record),
      };
    });

  return {
    _stored_metrics: stored_metrics,
    _derived_metrics: derived_metrics,
    _ambiguous_metrics: requires_source_metric_decision ? input._metrics : [],
    _requires_source_metric_decision: requires_source_metric_decision,
  };
}

function compile_fields(input: {
  _primary_record: XVibePlannerV2SemanticConcept;
  _concepts: XVibePlannerV2SemanticConcept[];
  _stored_metrics: PlannerV2StoredMetric[];
}): {
  _fields: XVibePlannerV2CompiledField[];
  _metric_field_ids: string[];
  _time_field_id?: string;
} {
  const entities = by_kind(input._concepts, "entity")
    .filter((concept) => concept._concept_id !== input._primary_record._concept_id);
  const metrics = by_kind(input._concepts, "metric");
  const temporal = by_kind(input._concepts, "time");
  const actions = by_kind(input._concepts, "action");

  const fields: XVibePlannerV2CompiledField[] = [
    field({
      _id: "description",
      _title: "Description",
      _type: "text",
      _required: false,
      _purpose: "Human-readable note for each tracked record.",
    }),
  ];

  for (const entity of entities) {
    fields.push(
      field({
        _id: slug(entity._label),
        _title: title(entity._label),
        _type: "text",
        _required: false,
        _purpose: `Reference or name for ${entity._label}.`,
        _semantic_concept_ids: [entity._concept_id],
      }),
    );
  }

  const metric_field_ids: string[] = [];
  input._stored_metrics.forEach((stored_metric) => {
    const metric = stored_metric._metric;
    const unit = stored_metric._unit;
    const id = stored_metric._field_id;
    metric_field_ids.push(id);
    fields.push(
      field({
        _id: id,
        _title: metric_field_title({
          _metric: metric,
          _unit: unit,
          _primary_record: input._primary_record,
        }),
        _type: "number",
        _required: false,
        _purpose: `Numeric measurement for ${metric._label}.`,
        _semantic_concept_ids: [
          metric._concept_id,
          ...(unit ? [unit._concept_id] : []),
        ],
        ...(unit ? { _unit_concept_id: unit._concept_id } : {}),
      }),
    );
  });

  if (metrics.length === 0 && actions.length > 1) {
    fields.push(
      field({
        _id: "action_type",
        _title: "Action Type",
        _type: "choice",
        _required: true,
        _purpose: "Classifies the kind of tracked record action.",
        _semantic_concept_ids: concept_ids(actions),
        _options: actions.map((action) => ({
          _id: slug(action._label),
          _label: action._label,
          _semantic_concept_id: action._concept_id,
        })),
      }),
    );
  }

  const time_field_id = temporal.length > 0 ? "occurred_at" : "recorded_at";
  fields.push(
    field({
      _id: time_field_id,
      _title: temporal.length > 0 ? "Occurred At" : "Recorded At",
      _type: "datetime",
      _required: true,
      _purpose: temporal.length > 0
        ? "Timestamp for the tracked event or measurement."
        : "Timestamp for when the record is created.",
      _semantic_concept_ids: concept_ids(temporal),
    }),
  );

  fields.push(
    field({
      _id: "notes",
      _title: "Notes",
      _type: "text",
      _required: false,
      _purpose: "Optional details for the tracked record.",
    }),
  );

  return {
    _fields: unique_fields(fields),
    _metric_field_ids: metric_field_ids,
    _time_field_id: time_field_id,
  };
}

function compile_flows(input: {
  _entity_id: string;
  _primary_record: XVibePlannerV2SemanticConcept;
  _actions: XVibePlannerV2SemanticConcept[];
}): XVibePlannerV2CompiledFlow[] {
  const base: XVibePlannerV2CompiledFlow[] = [
    {
      _id: `add_${input._entity_id}`,
      _title: `Add ${title(input._primary_record._label)}`,
      _purpose: "Create a new tracker record.",
      _flow_kind: "create_record",
      _target_entity_id: input._entity_id,
      _semantic_concept_ids: [input._primary_record._concept_id],
      _provenance: { _source: "xvibe", _confidence: { _score: 1 } },
    },
    {
      _id: `edit_${input._entity_id}`,
      _title: `Edit ${title(input._primary_record._label)}`,
      _purpose: "Update an existing tracker record.",
      _flow_kind: "update_record",
      _target_entity_id: input._entity_id,
      _semantic_concept_ids: [input._primary_record._concept_id],
      _provenance: { _source: "xvibe", _confidence: { _score: 1 } },
    },
    {
      _id: `delete_${input._entity_id}`,
      _title: `Delete ${title(input._primary_record._label)}`,
      _purpose: "Delete an existing tracker record.",
      _flow_kind: "delete_record",
      _target_entity_id: input._entity_id,
      _semantic_concept_ids: [input._primary_record._concept_id],
      _provenance: { _source: "xvibe", _confidence: { _score: 1 } },
    },
  ];
  const seen = new Set(base.map((flow) => flow._id));
  for (const action of input._actions) {
    const id = slug(action._label);
    if (seen.has(id)) continue;
    seen.add(id);
    base.push({
      _id: id,
      _title: title(action._label),
      _purpose: `Perform tracker action: ${action._label}.`,
      _flow_kind: "record_action",
      _target_entity_id: input._entity_id,
      _semantic_concept_ids: [action._concept_id, input._primary_record._concept_id],
      _provenance: { _source: "xvibe", _confidence: { _score: 1 } },
    });
  }
  return base;
}

function compile_views(input: {
  _entity_id: string;
  _primary_record: XVibePlannerV2SemanticConcept;
  _metrics: XVibePlannerV2SemanticConcept[];
  _derived_metrics?: XVibePlannerV2SemanticConcept[];
  _temporal: XVibePlannerV2SemanticConcept[];
  _goal: XVibePlannerV2SemanticConcept | undefined;
}): XVibePlannerV2CompiledView[] {
  const title_base =
    input._metrics[0]?._label ?? input._primary_record._label;
  return [
    {
      _id: "tracker_main",
      _title: `${title(title_base)} Tracker`,
      _purpose: input._metrics.length > 0
        ? "Shows current period metric summary, recent entries, and log action."
        : "Shows recent tracked records and record actions.",
      _view_kind: "tracker_main",
      _semantic_concept_ids: [
        input._primary_record._concept_id,
        ...concept_ids(input._metrics),
        ...concept_ids(input._derived_metrics ?? []),
        ...concept_ids(input._temporal),
        ...(input._goal ? [input._goal._concept_id] : []),
      ],
      _provenance: { _source: "xvibe", _confidence: { _score: 1 } },
    },
    {
      _id: "tracker_history",
      _title: `${title(input._primary_record._label)} History`,
      _purpose: "Shows previous tracker records over time.",
      _view_kind: "tracker_history",
      _semantic_concept_ids: [
        input._primary_record._concept_id,
        ...concept_ids(input._temporal),
      ],
      _provenance: { _source: "xvibe", _confidence: { _score: 1 } },
    },
  ];
}

function compile_aggregations(input: {
  _stored_metrics: PlannerV2StoredMetric[];
  _derived_metrics: XVibePlannerV2SemanticConcept[];
  _primary_record: XVibePlannerV2SemanticConcept;
  _time_field_id?: string;
  _temporal: XVibePlannerV2SemanticConcept[];
}): XVibePlannerV2TrackerAggregation[] {
  if (input._stored_metrics.length === 0) return [];
  return input._stored_metrics.map((stored_metric) => {
    const metric = stored_metric._metric;
    const derived = input._derived_metrics.find((candidate) =>
      metric_targets(candidate).includes(metric._concept_id)
    ) ?? (input._stored_metrics.length === 1 ? input._derived_metrics[0] : undefined);
    const period = input._temporal[0]?._label;
    return {
      _id: `sum_${stored_metric._field_id}`,
      _label: tracker_aggregation_label({
        _metric: metric,
        _derived_metric: derived,
        _unit: stored_metric._unit,
        _period: period,
        _primary_record: input._primary_record,
      }),
      _metric_field_id: stored_metric._field_id,
      ...(input._time_field_id ? { _period_field_id: input._time_field_id } : {}),
      _operation: "sum",
      ...(period ? { _period: period } : {}),
      _semantic_concept_ids: [
        metric._concept_id,
        ...(derived ? [derived._concept_id] : []),
        ...concept_ids(input._temporal),
      ],
    };
  });
}

function is_daily_period(period: string | undefined): boolean {
  if (!period) return false;
  const normalized = period.trim().toLocaleLowerCase();
  return normalized === "day" ||
    normalized === "daily" ||
    normalized === "today" ||
    normalized.includes("per day") ||
    normalized.includes("each day") ||
    normalized.includes("every day") ||
    normalized.includes("current day");
}

function strip_derived_metric_qualifiers(
  label: string,
  period: string | undefined,
): string {
  let output = ` ${label} `;
  if (is_daily_period(period)) {
    output = output.replace(/\b(daily|per day|each day|every day|today|current day)\b/giu, " ");
  }
  output = output.replace(/\s+/gu, " ").trim();
  return output || label.trim();
}

function tracker_aggregation_label(input: {
  _metric: XVibePlannerV2SemanticConcept;
  _derived_metric?: XVibePlannerV2SemanticConcept;
  _unit?: XVibePlannerV2SemanticConcept;
  _period?: string;
  _primary_record: XVibePlannerV2SemanticConcept;
}): string {
  if (input._derived_metric) {
    const clean_derived = strip_derived_metric_qualifiers(
      strip_unit_suffix(input._derived_metric._label, input._unit),
      input._period,
    );
    const base = title(clean_derived);
    return is_daily_period(input._period) && !/\bToday\b/u.test(base)
      ? `${base} Today`
      : base;
  }

  const metric = title(stored_metric_label({
    _metric: input._metric,
    _unit: input._unit,
    _primary_record: input._primary_record,
  }));
  return is_daily_period(input._period)
    ? `${metric} Today`
    : input._period
      ? `${metric} ${title(input._period)}`
      : `${metric} Total`;
}

export class TrackerCapabilityCompiler {
  compile(
    input: XVibePlannerV2TrackerCapabilityCompilerInput,
  ): XVibePlannerV2TrackerCapabilityCompilerResult {
    const warnings: string[] = [];
    const concepts = input._intent._concepts;
    const primary_record = find_primary_record(concepts);
    const metrics = by_kind(concepts, "metric");
    const units = by_kind(concepts, "unit");
    const temporal = by_kind(concepts, "time");
    const actions = by_kind(concepts, "action");
    const goal = by_kind(concepts, "goal")[0];

    const canonical_plan = create_xvibe_planner_v2_empty_canonical_application_plan({
      _starter_capability_contract: input._starter_capability_contract,
      _blocker_id: "planner_v2_decision_graph_not_implemented",
      _blocker_message:
        "Planner V2 tracker compilation completed, but DecisionGraph questions and confirmation are not implemented yet.",
    });
    canonical_plan._intent = input._intent;
    canonical_plan._concepts = concepts;

    const decisions: XVibePlannerV2PlanningDecision[] = [];
    const bindings: XVibePlannerV2CapabilityBinding[] = [];

    if (!primary_record) {
      decisions.push({
        _id: "primary_record",
        _label: "Primary record",
        _state: "missing",
        _required: true,
        _provenance: {
          _source: "xvibe",
          _confidence: { _score: 1 },
        },
      });
      bindings.push({
        _capability_id: "record_collection",
        _concept_ids: [],
        _decision_ids: ["primary_record"],
        _status: "blocked",
        _reason: "No record or entity concept was present in the semantic interpretation.",
      });
      canonical_plan._decisions = decisions;
      canonical_plan._capability_plan = {
        _type: "xvibe-planner-v2-capability-plan",
        _starter_shape: "tracker",
        _starter_capability_contract: input._starter_capability_contract,
        _bindings: bindings,
      };
      canonical_plan._readiness = {
        _status: "blocked",
        _ready: false,
        _blockers: [
          {
            _id: "planner_v2_missing_primary_record",
            _message: "A tracker needs a primary record concept before it can be compiled.",
            _decision_id: "primary_record",
          },
        ],
        _warnings: [
          {
            _id: "planner_v2_decision_graph_pending",
            _message:
              "DecisionGraph is not implemented yet, so missing capability inputs are recorded only.",
          },
        ],
      };
      warnings.push("planner_v2_missing_primary_record");
      _xlog.log("[xvibe] planner v2 tracker compiler blocked", {
        _reason: "missing-primary-record",
      });
      return { _canonical_plan: canonical_plan, _warnings: warnings };
    }

    const entity_id = primary_record_id(primary_record);
    const metric_model = compile_metric_model({
      _metrics: metrics,
      _units: units,
      _primary_record: primary_record,
    });
    if (metric_model._requires_source_metric_decision) {
      warnings.push("planner_v2_metric_role_ambiguous");
    }
    const compiled_fields = compile_fields({
      _primary_record: primary_record,
      _concepts: concepts,
      _stored_metrics: metric_model._stored_metrics,
    });
    const entity: XVibePlannerV2CompiledEntity = {
      _id: entity_id,
      _title: title(primary_record._label),
      _purpose: `Stores repeated tracker records for ${primary_record._label}.`,
      _fields: compiled_fields._fields.map((item) => item._id),
      _fields_detailed: compiled_fields._fields,
      _semantic_concept_ids: [primary_record._concept_id],
      _provenance: {
        _source: "xvibe",
        _confidence: { _score: 1 },
      },
    };

    const views = compile_views({
      _entity_id: entity_id,
      _primary_record: primary_record,
      _metrics: metric_model._stored_metrics.map((item) => item._metric),
      _derived_metrics: metric_model._derived_metrics,
      _temporal: temporal,
      _goal: goal,
    });
    const flows = compile_flows({
      _entity_id: entity_id,
      _primary_record: primary_record,
      _actions: actions,
    });
    const aggregations = compile_aggregations({
      _stored_metrics: metric_model._stored_metrics,
      _derived_metrics: metric_model._derived_metrics,
      _primary_record: primary_record,
      _time_field_id: compiled_fields._time_field_id,
      _temporal: temporal,
    });

    decisions.push({
      _id: "primary_record",
      _label: "Primary record",
      _value: primary_record._concept_id,
      _state: "inferred",
      _required: true,
      _provenance: {
        _source: "xvibe",
        _source_id: primary_record._concept_id,
        _confidence: { _score: 1 },
      },
    });
    if (metric_model._requires_source_metric_decision) {
      decisions.push({
        _id: "primary_metric_source",
        _label: "Source metric",
        _state: "missing",
        _required: true,
        _blocks_confirmation: true,
        _capability_id: "metric_tracking",
        _options: metric_model._ambiguous_metrics.map((metric) => ({
          _id: metric._concept_id,
          _label: metric._label,
          _value: metric._concept_id,
        })),
        _recommendation_reason:
          "Planner V2 found multiple metric concepts but cannot determine which metric should be recorded on each tracker entry versus calculated as an aggregate.",
        _provenance: {
          _source: "xvibe",
          _confidence: { _score: 1 },
        },
      });
    }
    if (metric_model._stored_metrics[0]) {
      const primary_metric = metric_model._stored_metrics[0]._metric;
      decisions.push({
        _id: "primary_metric",
        _label: "Primary metric",
        _value: primary_metric._concept_id,
        _state: "inferred",
        _required: false,
        _provenance: {
          _source: "xvibe",
          _source_id: primary_metric._concept_id,
          _confidence: { _score: 1 },
        },
      });
    }
    if (temporal[0]) {
      decisions.push({
        _id: "tracking_period",
        _label: "Tracking period",
        _value: temporal[0]._label,
        _state: "inferred",
        _required: false,
        _provenance: {
          _source: "xvibe",
          _source_id: temporal[0]._concept_id,
          _confidence: { _score: 1 },
        },
      });
    }
    decisions.push({
      _id: "goal",
      _label: "Goal",
      ...(goal ? { _value: goal._concept_id } : {}),
      _state: "missing",
      _required: false,
      _provenance: {
        _source: "xvibe",
        ...(goal ? { _source_id: goal._concept_id } : {}),
        _confidence: { _score: 1 },
      },
    });

    bindings.push(
      {
        _capability_id: "record_collection",
        _concept_ids: [primary_record._concept_id],
        _decision_ids: ["primary_record"],
        _status: "planned",
      },
      {
        _capability_id: "history",
        _concept_ids: [primary_record._concept_id, ...concept_ids(temporal)],
        _status: "planned",
      },
      {
        _capability_id: "metric_tracking",
        _concept_ids: concept_ids(metrics),
        _decision_ids: metric_model._requires_source_metric_decision
          ? ["primary_metric_source"]
          : metrics.length > 0
            ? ["primary_metric"]
            : undefined,
        _status: metric_model._requires_source_metric_decision
          ? "blocked"
          : metrics.length > 0
            ? "planned"
            : "unsupported",
        _reason: metric_model._requires_source_metric_decision
          ? "Multiple metric concepts were present, but no source measurement could be distinguished from derived metrics."
          : metrics.length > 0
            ? undefined
            : "No metric concepts were present; compiled as a record/event tracker.",
      },
      {
        _capability_id: "aggregation",
        _concept_ids: [...concept_ids(metrics), ...concept_ids(temporal)],
        _decision_ids: metric_model._requires_source_metric_decision
          ? ["primary_metric_source", "tracking_period"]
          : metrics.length > 0
            ? ["primary_metric", "tracking_period"]
            : undefined,
        _status: metric_model._requires_source_metric_decision
          ? "blocked"
          : aggregations.length > 0
            ? "planned"
            : "unsupported",
        _reason: aggregations.length > 0
          ? undefined
          : metric_model._requires_source_metric_decision
            ? "Aggregation cannot be compiled until the per-record source metric is known."
            : "No metric aggregation was compiled for this tracker.",
      },
      {
        _capability_id: "goal_tracking",
        _concept_ids: goal ? [goal._concept_id] : [],
        _decision_ids: ["goal"],
        _status: "missing_optional",
        _reason: goal
          ? "A goal concept exists, but a concrete target value is unresolved."
          : "No goal target was provided; goal tracking remains optional.",
      },
    );

    canonical_plan._capability_plan = {
      _type: "xvibe-planner-v2-capability-plan",
      _starter_shape: "tracker",
      _starter_capability_contract: input._starter_capability_contract,
      _bindings: bindings,
    };
    canonical_plan._decisions = decisions;
    canonical_plan._compiled_application = {
      _entities: [entity],
      _views: views,
      _flows: flows,
      _modules: [],
      _tracker: {
        _type: "xvibe-planner-v2-tracker-compiled-proposal",
        _primary_entity_id: entity_id,
        _primary_record_concept_id: primary_record._concept_id,
        _metric_field_ids: compiled_fields._metric_field_ids,
        _time_field_id: compiled_fields._time_field_id,
        _history_enabled: true,
        _goal_tracking: {
          _enabled: Boolean(goal),
          _decision_id: "goal",
          _status: "missing_optional",
        },
        _aggregations: aggregations,
        _record_action_flow_ids: flows.map((flow) => flow._id),
      },
    };
    canonical_plan._readiness = {
      _status: "blocked",
      _ready: false,
      _blockers: [
        {
          _id: "planner_v2_decision_graph_not_implemented",
          _message:
            "Tracker proposal is compiled, but V2 question selection and confirmation are not implemented yet.",
        },
      ],
      _warnings: [
        {
          _id: "planner_v2_goal_unresolved_optional",
          _message: "Goal tracking target remains optional and unresolved.",
        },
      ],
    };

    _xlog.log("[xvibe] planner v2 tracker compiler completed", {
      _entity_id: entity_id,
      _field_count: entity._fields?.length ?? 0,
      _view_count: views.length,
      _flow_count: flows.length,
      _aggregation_count: aggregations.length,
    });

    return { _canonical_plan: canonical_plan, _warnings: warnings };
  }
}
