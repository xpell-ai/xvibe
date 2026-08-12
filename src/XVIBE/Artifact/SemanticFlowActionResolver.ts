import { _xu } from "@xpell/core";

export type SemanticFlowAction =
  | "entity-add"
  | "entity-update"
  | "entity-delete"
  | "entity-lifecycle-transition"
  | "entity-assign"
  | "entity-select";

export type SemanticFlowActionResolution =
  | {
    _ok: true;
    _artifact_request: Record<string, any>;
  }
  | {
    _ok: false;
    _error: {
      _code: "E_XVIBE_ARTIFACT_REQUEST_INVALID";
      _message: string;
      _stage: "validation";
      _recoverable: true;
      _details: Record<string, any>;
      _debug: Record<string, any>;
    };
  };

type SemanticFlowCandidate = {
  _flow_id: string;
  _title?: string;
  _purpose?: string;
  _source: "semantic-generation-plan" | "project-memory-proposed" | "confirmed-initial-plan";
};

type SemanticEntityCandidate = {
  _entity_name: string;
  _title?: string;
  _fields: string[];
  _source: string;
};

type SemanticLifecycleCandidate = {
  _object_id: string;
  _states: string[];
  _transitions: string[];
};

function is_plain_object(value: unknown): value is Record<string, any> {
  return _xu.is_plain_object(value);
}

function normalize_id(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/gu, "_")
    .replace(/_+/gu, "_")
    .replace(/-+/gu, "-")
    .replace(/^[_-]+|[_-]+$/gu, "");
}

function normalize_text(value: unknown): string {
  return _xu.normalize_prompt(value)
    .toLowerCase()
    .replace(/[_/.-]+/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

function read_string(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : undefined;
}

function object_array(value: unknown): Record<string, any>[] {
  return Array.isArray(value)
    ? value.filter((item): item is Record<string, any> => is_plain_object(item))
    : [];
}

function unique_strings(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function flow_candidate_from(
  item: Record<string, any>,
  source: SemanticFlowCandidate["_source"],
): SemanticFlowCandidate | undefined {
  const flow_id =
    normalize_id(item._flow_id) ||
    normalize_id(item._id) ||
    normalize_id(item.id) ||
    normalize_id(item._name);
  if (!flow_id) return undefined;
  return {
    _flow_id: flow_id,
    ...(read_string(item._title) ?? read_string(item.title)
      ? { _title: read_string(item._title) ?? read_string(item.title) }
      : {}),
    ...(read_string(item._purpose) ?? read_string(item.purpose)
      ? { _purpose: read_string(item._purpose) ?? read_string(item.purpose) }
      : {}),
    _source: source,
  };
}

function collect_flow_candidates(memory: unknown): SemanticFlowCandidate[] {
  const root = is_plain_object(memory) ? memory : {};
  const semantic_plan = is_plain_object(root._semantic_generation_plan)
    ? root._semantic_generation_plan
    : {};
  const confirmed = is_plain_object(root._confirmed_initial_plan)
    ? root._confirmed_initial_plan
    : {};
  const proposed = is_plain_object(root._proposed) ? root._proposed : {};
  return [
    ...object_array(semantic_plan._flows)
      .map((item) => flow_candidate_from(item, "semantic-generation-plan")),
    ...object_array(proposed._flows)
      .map((item) => flow_candidate_from(item, "project-memory-proposed")),
    ...object_array(confirmed._proposed_flows)
      .map((item) => flow_candidate_from(item, "confirmed-initial-plan")),
  ].filter((item): item is SemanticFlowCandidate => item !== undefined);
}

function fields_from_entity(item: Record<string, any>): string[] {
  const raw_fields = Array.isArray(item._fields)
    ? item._fields
    : is_plain_object(item._schema)
      ? Object.keys(item._schema)
      : [];
  return unique_strings(raw_fields.map((field) =>
    typeof field === "string"
      ? normalize_id(field)
      : is_plain_object(field)
        ? normalize_id(field._name ?? field._id)
        : ""
  ));
}

function entity_candidate_from(
  item: Record<string, any>,
  source: string,
): SemanticEntityCandidate | undefined {
  const entity_name =
    normalize_id(item._entity_name) ||
    normalize_id(item._entity_id) ||
    normalize_id(item._id) ||
    normalize_id(item.id);
  if (!entity_name) return undefined;
  return {
    _entity_name: entity_name,
    ...(read_string(item._title) ?? read_string(item.title)
      ? { _title: read_string(item._title) ?? read_string(item.title) }
      : {}),
    _fields: fields_from_entity(item),
    _source: source,
  };
}

function collect_entity_candidates(memory: unknown): SemanticEntityCandidate[] {
  const root = is_plain_object(memory) ? memory : {};
  const semantic_plan = is_plain_object(root._semantic_generation_plan)
    ? root._semantic_generation_plan
    : {};
  const confirmed = is_plain_object(root._confirmed_initial_plan)
    ? root._confirmed_initial_plan
    : {};
  const proposed = is_plain_object(root._proposed) ? root._proposed : {};
  const candidates = [
    ...object_array(semantic_plan._entities)
      .map((item) => entity_candidate_from(item, "semantic-generation-plan")),
    ...object_array(proposed._entities)
      .map((item) => entity_candidate_from(item, "project-memory-proposed")),
    ...object_array(confirmed._proposed_entities)
      .map((item) => entity_candidate_from(item, "confirmed-initial-plan")),
  ].filter((item): item is SemanticEntityCandidate => item !== undefined);
  const by_id = new Map<string, SemanticEntityCandidate>();
  for (const candidate of candidates) {
    const existing = by_id.get(candidate._entity_name);
    if (!existing) {
      by_id.set(candidate._entity_name, candidate);
      continue;
    }
    by_id.set(candidate._entity_name, {
      ...existing,
      _fields: unique_strings([...existing._fields, ...candidate._fields]),
    });
  }
  return [...by_id.values()];
}

function collect_lifecycle_candidates(memory: unknown): SemanticLifecycleCandidate[] {
  const root = is_plain_object(memory) ? memory : {};
  const semantic_plan = is_plain_object(root._semantic_generation_plan)
    ? root._semantic_generation_plan
    : {};
  const confirmed = is_plain_object(root._confirmed_initial_plan)
    ? root._confirmed_initial_plan
    : {};
  const contexts = [
    semantic_plan._semantic_context,
    semantic_plan._semantic_traits,
    confirmed._semantic_traits,
  ].filter(is_plain_object);
  return contexts.flatMap((context) =>
    object_array(context._object_lifecycle).map((item) => ({
      _object_id: normalize_id(item._object_id ?? item._object ?? item._id),
      _states: unique_strings(
        Array.isArray(item._states)
          ? item._states.map((state) => normalize_id(state))
          : [],
      ),
      _transitions: unique_strings(
        Array.isArray(item._transitions)
          ? item._transitions.map((transition) => normalize_id(transition))
          : [],
      ),
    }))
  ).filter((item) => item._object_id && item._states.length > 0);
}

function select_flow(
  flow_id: string,
  flow_title: string | undefined,
  candidates: SemanticFlowCandidate[],
): SemanticFlowCandidate {
  const normalized = normalize_id(flow_id);
  const match = candidates.find((item) => item._flow_id === normalized);
  if (match) return match;
  return {
    _flow_id: normalized,
    ...(flow_title ? { _title: flow_title } : {}),
    _source: "project-memory-proposed",
  };
}

function select_entity(input: {
  _flow: SemanticFlowCandidate;
  _fallback_entity_name?: string;
  _entities: SemanticEntityCandidate[];
}): SemanticEntityCandidate | undefined {
  const fallback = normalize_id(input._fallback_entity_name);
  if (fallback) {
    const existing = input._entities.find((item) => item._entity_name === fallback);
    if (existing) return existing;
    return { _entity_name: fallback, _fields: [], _source: "fallback" };
  }

  const flow_text = normalize_text([
    input._flow._flow_id,
    input._flow._title,
    input._flow._purpose,
  ].filter(Boolean).join(" "));
  const exact = input._entities.find((entity) =>
    flow_text.includes(normalize_text(entity._entity_name)) ||
    (entity._title ? flow_text.includes(normalize_text(entity._title)) : false)
  );
  if (exact) return exact;
  return input._entities.length === 1 ? input._entities[0] : undefined;
}

function find_lifecycle(
  entity: SemanticEntityCandidate | undefined,
  flow: SemanticFlowCandidate,
  lifecycles: SemanticLifecycleCandidate[],
): SemanticLifecycleCandidate | undefined {
  if (!entity) return undefined;
  const by_entity = lifecycles.find((item) => item._object_id === entity._entity_name);
  if (by_entity) return by_entity;
  const flow_text = normalize_text(`${flow._flow_id} ${flow._title ?? ""} ${flow._purpose ?? ""}`);
  return lifecycles.find((item) => flow_text.includes(normalize_text(item._object_id)));
}

function action_family(flow: SemanticFlowCandidate): string {
  const id = flow._flow_id;
  const text = normalize_text(`${id} ${flow._title ?? ""} ${flow._purpose ?? ""}`);
  if (/^(?:add|create|new)[_-]/u.test(id)) return "create";
  if (/^(?:edit|update|rename|change)[_-]/u.test(id)) {
    return /\b(?:status|state|lifecycle|transition)\b/u.test(text)
      ? "lifecycle-transition"
      : "update";
  }
  if (/^(?:delete|remove)[_-]/u.test(id)) return "delete";
  if (/^(?:assign|reassign)[_-]/u.test(id)) return "assignment";
  if (/^(?:select|open|navigate|view|show)[_-]/u.test(id)) return "selection-navigation";
  if (/^(?:uncomplete|reopen|reactivate|restore|unpack|unpurchased|unpurchase|mark[_-]un)/u.test(id)) {
    return "reverse-lifecycle-transition";
  }
  if (/^(?:mark|complete|cancel|resolve|close|finish|pack|purchase|start)[_-]/u.test(id)) {
    return "lifecycle-transition";
  }
  if (/\b(?:collection|list)\b/u.test(text)) return "list-collection-management";
  return "update";
}

function lifecycle_direction(flow: SemanticFlowCandidate, family: string): "forward" | "reverse" {
  const text = normalize_text(`${flow._flow_id} ${flow._title ?? ""} ${flow._purpose ?? ""}`);
  if (
    family === "reverse-lifecycle-transition" ||
    /\b(?:reverse|uncomplete|unpack|unpurchased|unpurchase|reopen|reactivate|restore|incomplete|active)\b/u.test(text)
  ) {
    return "reverse";
  }
  return "forward";
}

function pick_lifecycle_state(input: {
  _flow: SemanticFlowCandidate;
  _lifecycle: SemanticLifecycleCandidate;
  _direction: "forward" | "reverse";
}): string | undefined {
  const states = input._lifecycle._states;
  if (states.length === 0) return undefined;
  if (input._direction === "reverse") return states[0];
  const text = normalize_text(`${input._flow._flow_id} ${input._flow._title ?? ""} ${input._flow._purpose ?? ""}`);
  const matched = [...states].reverse().find((state) =>
    text.includes(normalize_text(state))
  );
  return matched ?? states[states.length - 1];
}

function infer_lifecycle_target_from_flow(
  flow: SemanticFlowCandidate,
  direction: "forward" | "reverse",
): string | undefined {
  const id = flow._flow_id;
  if (direction === "reverse") {
    if (/\buncomplete\b/u.test(normalize_text(id))) return "active";
    if (/\bunpack/u.test(id)) return "unpacked";
    if (/\bunpurchase|unpurchased/u.test(id)) return "unpurchased";
    if (/\breopen\b/u.test(normalize_text(id))) return "open";
  }
  const normalized = id
    .replace(/^(?:mark|complete|cancel|resolve|close|finish|pack|purchase|start)[_-]/u, "")
    .replace(/^(?:uncomplete|unpack|unpurchase|unpurchased|reopen|reactivate|restore)[_-]?/u, "");
  if (normalized) return normalized;
  const title_tokens = normalize_text(flow._title).split(" ").filter(Boolean);
  return title_tokens[title_tokens.length - 1];
}

function explicit_state_field(fields: string[], state: string | undefined): string | undefined {
  const normalized_state = normalize_id(state);
  if (!normalized_state) return undefined;
  if (fields.includes(normalized_state)) return normalized_state;
  const without_un = normalized_state.replace(/^un/u, "");
  if (without_un && fields.includes(without_un)) return without_un;
  const completed = normalized_state === "complete" ? "completed" : "";
  if (completed && fields.includes(completed)) return completed;
  return undefined;
}

function pick_lifecycle_field(input: {
  _entity: SemanticEntityCandidate;
  _target_state: string;
  _source_state?: string;
}): string | undefined {
  const fields = input._entity._fields.map(normalize_id);
  for (const preferred of [
    input._target_state,
    "status",
    "state",
    "lifecycle",
    "stage",
    "completed",
    "complete",
    "purchased",
    "packed",
    "cancelled",
    "canceled",
    "resolved",
    input._source_state ?? "",
  ]) {
    const normalized = normalize_id(preferred);
    if (normalized && fields.includes(normalized)) return normalized;
  }
  return undefined;
}

function assignment_field(entity: SemanticEntityCandidate): string {
  for (const field of ["owner", "assignee", "assigned_to", "team_id", "user_id"]) {
    if (entity._fields.includes(field)) return field;
  }
  return "owner";
}

function error_resolution(
  message: string,
  details: Record<string, any>,
): SemanticFlowActionResolution {
  return {
    _ok: false,
    _error: {
      _code: "E_XVIBE_ARTIFACT_REQUEST_INVALID",
      _message: message,
      _stage: "validation",
      _recoverable: true,
      _details: details,
      _debug: {
        _message: message,
        _details: details,
      },
    },
  };
}

export function resolve_semantic_flow_artifact_request(input: {
  _project_memory?: unknown;
  _flow_id: string;
  _flow_title?: string;
  _fallback_entity_name?: string;
}): SemanticFlowActionResolution {
  const flow_id = normalize_id(input._flow_id);
  if (!flow_id) {
    return error_resolution("Semantic flow request requires a flow id.", {
      _flow_id: input._flow_id,
    });
  }

  const flow = select_flow(
    flow_id,
    input._flow_title,
    collect_flow_candidates(input._project_memory),
  );
  const entities = collect_entity_candidates(input._project_memory);
  const entity = select_entity({
    _flow: flow,
    _fallback_entity_name: input._fallback_entity_name,
    _entities: entities,
  });
  const family = action_family(flow);
  const base_request: Record<string, any> = {
    _operation: "create",
    _flow_id: flow._flow_id,
    ...(flow._title ? { _title: flow._title } : {}),
    ...(flow._purpose ? { _purpose: flow._purpose } : {}),
    _source: flow._source,
    _action_family: family,
  };

  if (family === "create") {
    if (!entity) {
      return error_resolution("Semantic create flow cannot resolve a target entity.", {
        _flow_id: flow._flow_id,
      });
    }
    return {
      _ok: true,
      _artifact_request: {
        ...base_request,
        _entity_name: entity._entity_name,
        _action: "entity-add" satisfies SemanticFlowAction,
      },
    };
  }

  if (family === "delete") {
    if (!entity) {
      return error_resolution("Semantic delete flow cannot resolve a target entity.", {
        _flow_id: flow._flow_id,
      });
    }
    return {
      _ok: true,
      _artifact_request: {
        ...base_request,
        _entity_name: entity._entity_name,
        _action: "entity-delete" satisfies SemanticFlowAction,
      },
    };
  }

  if (family === "assignment") {
    if (!entity) {
      return error_resolution("Semantic assignment flow cannot resolve a target entity.", {
        _flow_id: flow._flow_id,
      });
    }
    return {
      _ok: true,
      _artifact_request: {
        ...base_request,
        _entity_name: entity._entity_name,
        _action: "entity-assign" satisfies SemanticFlowAction,
        _target_field: assignment_field(entity),
      },
    };
  }

  if (family === "selection-navigation" || family === "list-collection-management") {
    if (!entity) {
      return error_resolution("Semantic selection flow cannot resolve a target entity.", {
        _flow_id: flow._flow_id,
      });
    }
    return {
      _ok: true,
      _artifact_request: {
        ...base_request,
        _entity_name: entity._entity_name,
        _action: "entity-select" satisfies SemanticFlowAction,
        _selection_key: `${entity._entity_name}:selected_id`,
      },
    };
  }

  if (family === "lifecycle-transition" || family === "reverse-lifecycle-transition") {
    if (!entity) {
      return error_resolution("Semantic lifecycle flow cannot resolve a target entity.", {
        _flow_id: flow._flow_id,
      });
    }
    const direction = lifecycle_direction(flow, family);
    const lifecycle = find_lifecycle(
      entity,
      flow,
      collect_lifecycle_candidates(input._project_memory),
    );
    if (!lifecycle || lifecycle._states.length < 2) {
      const inferred_target = infer_lifecycle_target_from_flow(flow, direction);
      const inferred_field = explicit_state_field(entity._fields, inferred_target);
      if (!inferred_target || !inferred_field) {
        return error_resolution("Semantic lifecycle flow does not include enough lifecycle state information.", {
          _flow_id: flow._flow_id,
          _entity_name: entity._entity_name,
        });
      }
      return {
        _ok: true,
        _artifact_request: {
          ...base_request,
          _entity_name: entity._entity_name,
          _action: "entity-lifecycle-transition" satisfies SemanticFlowAction,
          _target_field: inferred_field,
          _target_value: inferred_target,
          _lifecycle_direction: direction,
        },
      };
    }
    const target_state = pick_lifecycle_state({
      _flow: flow,
      _lifecycle: lifecycle,
      _direction: direction,
    });
    const source_state = direction === "reverse"
      ? lifecycle._states[lifecycle._states.length - 1]
      : lifecycle._states[0];
    if (!target_state) {
      return error_resolution("Semantic lifecycle flow cannot resolve a target lifecycle state.", {
        _flow_id: flow._flow_id,
        _entity_name: entity._entity_name,
      });
    }
    const target_field = pick_lifecycle_field({
      _entity: entity,
      _target_state: target_state,
      _source_state: source_state,
    });
    if (!target_field) {
      return error_resolution("Semantic lifecycle flow cannot resolve a compatible entity field.", {
        _flow_id: flow._flow_id,
        _entity_name: entity._entity_name,
        _target_state: target_state,
        _fields: entity._fields,
      });
    }
    return {
      _ok: true,
      _artifact_request: {
        ...base_request,
        _entity_name: entity._entity_name,
        _action: "entity-lifecycle-transition" satisfies SemanticFlowAction,
        _target_field: target_field,
        _target_value: target_state,
        ...(source_state ? { _source_value: source_state } : {}),
        _lifecycle_direction: direction,
      },
    };
  }

  if (!entity) {
    return error_resolution("Semantic update flow cannot resolve a target entity.", {
      _flow_id: flow._flow_id,
    });
  }
  return {
    _ok: true,
    _artifact_request: {
      ...base_request,
      _entity_name: entity._entity_name,
      _action: "entity-update" satisfies SemanticFlowAction,
    },
  };
}
