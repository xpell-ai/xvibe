import { _xu } from "@xpell/core";
import { XVibeCapabilityRegistry } from "../Capability/CapabilityRegistry.js";
import { CapabilityRegistry as ExecutionCapabilityRegistry } from "../ExecutionGraph/CapabilityRegistry.js";
import { starter_metadata_from_context } from "../Starter/StarterAdaptation.js";
import type {
  XVibeGuideActionResolution,
  XVibeGuideRecommendation,
  XVibeGuideSemanticRequirement,
  XVibeGuideSemanticRequirementType,
  XVibeRuntimeAssets,
} from "../XVibeTypes.js";

export type GuideActionResolverInput = {
  _item_id: string;
  _item_title: string;
  _milestone_title?: string;
  _current_focus?: string;
  _item?: Record<string, any> | null;
  _project_memory?: unknown;
  _app_id?: string;
  _env?: string;
  _runtime_assets?: Partial<XVibeRuntimeAssets> | null;
  _runtime_skills?: unknown;
};

export type GuideActionResolutionResult = {
  _requirement: XVibeGuideSemanticRequirement;
  _type: XVibeGuideRecommendation["_type"];
  _prompt: string;
  _resolution: XVibeGuideActionResolution;
  _artifact_type?: string;
  _artifact_request?: Record<string, any>;
  _role?: string;
  _primary_experience_composition?: Record<string, any>;
  _execution_payload?: XVibeGuideRecommendation["_action"]["_execution_payload"];
};

export type GuideResolvedArtifactKind =
  | "entity"
  | "crud"
  | "view"
  | "flow"
  | "module"
  | "validation"
  | "unknown";

export type GuideResolvedArtifact = {
  _type: GuideResolvedArtifactKind;
  _id: string;
  _title?: string;
  _entity_name?: string;
  _view_id?: string;
  _flow_id?: string;
  _module_id?: string;
  _fields?: unknown[] | Record<string, any>;
  _source: "semantic-generation-plan" | "project-memory-proposed" | "fallback";
  _confidence: number;
};

type RuntimeOperation = {
  _module: string;
  _op: string;
  _description?: string;
};

export type XVibeGuideArtifactRole =
  | "primary-entity"
  | "create-form-view"
  | "primary-list-table-view"
  | "create-flow"
  | "update-flow"
  | "delete-flow"
  | "lifecycle-flow"
  | "primary-composed-experience"
  | "exact";

export type XVibeGuideRuntimeArtifactMatch = {
  _exists: boolean;
  _role: XVibeGuideArtifactRole;
  _canonical_id?: string;
  _matching_ids: string[];
  _duplicate_ids: string[];
  _warnings: string[];
};

function read_string(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : undefined;
}

function normalize_text(value: unknown): string {
  return _xu.normalize_prompt(value)
    .toLowerCase()
    .replace(/[_/.-]+/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

function normalize_id(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "_")
    .replace(/_+/gu, "_")
    .replace(/^_+|_+$/gu, "");
}

function lookup_key(value: unknown): string {
  return normalize_id(value).replace(/_/gu, "");
}

function unique_strings(values: Array<string | undefined>): string[] {
  const seen = new Set<string>();
  const output: string[] = [];
  for (const value of values) {
    const normalized = read_string(value);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    output.push(normalized);
  }
  return output;
}

function runtime_asset_ids(
  runtime_assets: Partial<XVibeRuntimeAssets> | null | undefined,
  key: "_entities" | "_views" | "_flows" | "_modules",
): string[] {
  const list = runtime_assets?.[key];
  if (!Array.isArray(list)) return [];

  return unique_strings(
    list.map((item) => {
      const record = _xu.is_plain_object(item) ? item as Record<string, any> : undefined;
      return record
        ? read_string(record._id) ?? read_string(record.id) ?? read_string(record._name) ?? read_string(record.name)
        : read_string(item)
    }),
  );
}

function semantic_plan_object(project_memory: unknown): Record<string, any> {
  if (!_xu.is_plain_object(project_memory)) return {};
  return _xu.is_plain_object(project_memory._semantic_generation_plan)
    ? project_memory._semantic_generation_plan as Record<string, any>
    : {};
}

function primary_entity_id_from_memory(project_memory: unknown): string | undefined {
  const plan = semantic_plan_object(project_memory);
  const entities = object_array(plan._entities);
  const first = entities[0];
  return first
    ? normalize_id(
      read_string(first._entity_id) ??
      read_string(first._id) ??
      read_string(first.id) ??
      read_string(first._name) ??
      read_string(first.name),
    ) || undefined
    : undefined;
}

function semantic_view_ids_from_memory(project_memory: unknown): string[] {
  const plan = semantic_plan_object(project_memory);
  return unique_strings(
    object_array(plan._views).map((view) =>
      normalize_id(
        read_string(view._view_id) ??
        read_string(view._id) ??
        read_string(view.id) ??
        read_string(view._name) ??
        read_string(view.name),
      ) || undefined
    ),
  );
}

function guide_artifact_role(input: {
  _type: GuideResolvedArtifactKind | XVibeGuideSemanticRequirementType;
  _id: string;
  _item_title?: string;
}): XVibeGuideArtifactRole {
  const text = normalize_text(`${input._id} ${input._item_title ?? ""}`);
  if (input._type === "entity" || input._type === "crud") return "primary-entity";
  if (input._type === "primary-experience") return "primary-composed-experience";

  if (input._type === "view") {
    if (/\b(?:create|add|form|new)\b/u.test(text)) return "create-form-view";
    return "primary-list-table-view";
  }

  if (input._type === "flow") {
    if (/\b(?:create|add|new)\b/u.test(text)) return "create-flow";
    if (/\b(?:update|edit|change)\b/u.test(text)) return "update-flow";
    if (/\b(?:delete|remove)\b/u.test(text)) return "delete-flow";
    return "lifecycle-flow";
  }

  return "exact";
}

function candidate_ids_for_role(input: {
  _role: XVibeGuideArtifactRole;
  _id: string;
  _project_memory?: unknown;
  _entity_id?: string;
}): string[] {
  const entity_id =
    normalize_id(input._entity_id) ||
    primary_entity_id_from_memory(input._project_memory) ||
    "";
  const semantic_view_ids = semantic_view_ids_from_memory(input._project_memory);
  const requested = normalize_id(input._id);

  if (input._role === "primary-entity") {
    return unique_strings([entity_id, requested]);
  }

  if (input._role === "create-form-view") {
    return unique_strings([
      entity_id ? `create-${entity_id}` : undefined,
      entity_id ? `create_${entity_id}` : undefined,
      entity_id ? `${entity_id}-form` : undefined,
      entity_id ? `${entity_id}_form` : undefined,
      requested,
    ]);
  }

  if (input._role === "primary-list-table-view") {
    return unique_strings([
      entity_id ? `${entity_id}-list` : undefined,
      entity_id ? `${entity_id}_list` : undefined,
      entity_id ? `${entity_id}-table` : undefined,
      entity_id ? `${entity_id}_table` : undefined,
      ...semantic_view_ids,
      requested,
    ]);
  }

  if (input._role === "create-flow") {
    return unique_strings([
      entity_id ? `create-${entity_id}` : undefined,
      entity_id ? `create_${entity_id}` : undefined,
      entity_id ? `add-${entity_id}` : undefined,
      entity_id ? `add_${entity_id}` : undefined,
      requested,
    ]);
  }

  if (input._role === "update-flow") {
    return unique_strings([
      entity_id ? `update-${entity_id}` : undefined,
      entity_id ? `update_${entity_id}` : undefined,
      entity_id ? `edit-${entity_id}` : undefined,
      entity_id ? `edit_${entity_id}` : undefined,
      requested,
    ]);
  }

  if (input._role === "delete-flow") {
    return unique_strings([
      entity_id ? `delete-${entity_id}` : undefined,
      entity_id ? `delete_${entity_id}` : undefined,
      entity_id ? `remove-${entity_id}` : undefined,
      entity_id ? `remove_${entity_id}` : undefined,
      requested,
    ]);
  }

  return unique_strings([requested]);
}

export function match_guide_runtime_artifact(input: {
  _runtime_assets?: Partial<XVibeRuntimeAssets> | null;
  _project_memory?: unknown;
  _type: GuideResolvedArtifactKind | XVibeGuideSemanticRequirementType;
  _id: string;
  _item_title?: string;
  _entity_id?: string;
}): XVibeGuideRuntimeArtifactMatch {
  const role = guide_artifact_role({
    _type: input._type,
    _id: input._id,
    _item_title: input._item_title,
  });
  const key =
    input._type === "entity" || input._type === "crud"
      ? "_entities"
      : input._type === "view"
        ? "_views"
        : input._type === "flow"
          ? "_flows"
          : input._type === "module"
            ? "_modules"
            : undefined;
  const available_ids = key ? runtime_asset_ids(input._runtime_assets, key) : [];
  const candidates = candidate_ids_for_role({
    _role: role,
    _id: input._id,
    _project_memory: input._project_memory,
    _entity_id: input._entity_id,
  });
  const candidate_keys = new Set(candidates.map(lookup_key).filter(Boolean));
  const exact_key = lookup_key(input._id);
  if (exact_key) candidate_keys.add(exact_key);

  const matching_ids = unique_strings(
    available_ids.filter((id) => candidate_keys.has(lookup_key(id))),
  );
  const canonical_id =
    candidates
      .map((candidate) =>
        matching_ids.find((id) => lookup_key(id) === lookup_key(candidate))
      )
      .find((id): id is string => Boolean(id)) ??
    matching_ids[0];
  const duplicate_ids = canonical_id
    ? matching_ids.filter((id) => id !== canonical_id)
    : [];

  return {
    _exists: Boolean(canonical_id),
    _role: role,
    ...(canonical_id ? { _canonical_id: canonical_id } : {}),
    _matching_ids: matching_ids,
    _duplicate_ids: duplicate_ids,
    _warnings: duplicate_ids.length > 0
      ? [
        `Equivalent ${role} artifacts already exist: ${matching_ids.join(", ")}. Selected ${canonical_id}.`,
      ]
      : [],
  };
}

function title_case(value: string): string {
  return value
    .split(" ")
    .filter((word) => word.length > 0)
    .map((word) => {
      if (/^[A-Z0-9]{2,}$/u.test(word)) return word;
      if (!/[A-Za-z]/u.test(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

function words_without_requirement_terms(value: string): string {
  return normalize_text(value)
    .replace(/\b(?:primary\s+experience|application\s+surface|main\s+experience|data\s+model|model|schema|entity|crud|view|screen|page|flow|workflow|behavior|behaviour|authentication|auth|persistence|synchronization|sync|deployment|deploy|validation|repair|failure|fix)\b/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

function record_subject(value: string): string {
  return normalize_text(value)
    .replace(/\b(?:set\s+up|primary\s+experience|application\s+surface|main\s+experience|data\s+model|model|schema|entity|crud|management|operations|operation|records|record|view|screen|page|flow|workflow|behavior|behaviour|with|and|or|add|create|edit|update|delete|remove)\b/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

export function classify_guide_requirement(input: {
  _item_id: string;
  _item_title: string;
}): XVibeGuideSemanticRequirementType {
  const text = normalize_text(`${input._item_title} ${input._item_id}`);

  if (/\b(?:validation|repair|failure|broken|fix)\b/u.test(text)) {
    return "validation";
  }

  if (/\b(?:deployment|deploy|publish|release|hosting)\b/u.test(text)) {
    return "deployment";
  }

  if (/\b(?:persistence|persist|synchronization|synchronisation|sync|offline|storage|database|db)\b/u.test(text)) {
    return "persistence";
  }

  if (/\b(?:authentication|auth|login|sign in|signin|user access)\b/u.test(text)) {
    return "authentication";
  }

  if (/\bcrud\b/u.test(text)) {
    return "crud";
  }

  if (
    /\bmanagement\b/u.test(text) ||
    /\b(?:add|create)\b[\s\S]*\b(?:edit|update)\b[\s\S]*\b(?:delete|remove)\b/u.test(text)
  ) {
    return "crud";
  }

  if (/\b(?:finish and verify|compose and verify|finish .* experience|verify .* app|compose primary experience|primary experience|application surface|main experience)\b/u.test(text)) {
    return "primary-experience";
  }

  if (/\b(?:data model|model|schema|entity|record model)\b/u.test(text)) {
    return "entity";
  }

  if (/\b(?:view|screen|page|ui)\b/u.test(text)) {
    return "view";
  }

  if (/\b(?:flow|workflow|process|behavior|behaviour)\b/u.test(text)) {
    return "flow";
  }

  return "unknown";
}

function subject_from_item(input: {
  _item_title: string;
  _milestone_title?: string;
  _record_subject?: boolean;
}): string {
  const direct = input._record_subject
    ? record_subject(input._item_title)
    : words_without_requirement_terms(input._item_title);
  if (direct) return title_case(direct);

  const milestone = input._record_subject
    ? record_subject(input._milestone_title ?? "")
    : words_without_requirement_terms(input._milestone_title ?? "");
  return milestone ? title_case(milestone) : "";
}

function lower_first(value: string): string {
  return value ? value.charAt(0).toLowerCase() + value.slice(1) : value;
}

function canonical_fallback_prompt(input: {
  _type: XVibeGuideSemanticRequirementType;
  _item_title: string;
  _milestone_title?: string;
}): string {
  const subject = subject_from_item({
    ...input,
    _record_subject: input._type === "entity" || input._type === "crud",
  });

  switch (input._type) {
    case "starter-adaptation":
      return `Adapt the existing starter for ${input._item_title}.`;

    case "primary-experience": {
      const focus = normalize_text(input._milestone_title ?? "");
      const primary_subject = focus
        .replace(/^working\s+/u, "")
        .replace(/\b(?:app|application|experience|screen|main|finish|verify|and|the)\b/gu, " ")
        .replace(/\s+/gu, " ")
        .trim();
      return primary_subject
        ? `Finish the ${primary_subject.replace(/\s+/gu, "-")} experience.`
        : "Finish and verify the app.";
    }

    case "entity": {
      const entity = subject || title_case(normalize_text(input._item_title));
      const operation_subject = /\bitem\b/iu.test(entity)
        ? "item"
        : "record";
      return `Create the ${entity} data model and its required ${operation_subject} operations.`;
    }

    case "crud": {
      const entity = subject || "current";
      return entity === "current"
        ? "Create CRUD operations for the current records."
        : `Create ${entity} CRUD.`;
    }

    case "view": {
      const view = subject || "current application";
      if (normalize_text(view) === "list") {
        return "Create the list view for the current application.";
      }
      return view === "current application"
        ? "Create the view for the current application."
        : `Create the ${view} view for the current application.`;
    }

    case "flow": {
      const flow = subject || title_case(normalize_text(input._item_title));
      return `Create the ${flow} flow.`;
    }

    case "authentication":
      return "Add the authentication capability required by this application.";

    case "persistence": {
      const persistence = subject ? `${lower_first(subject)} persistence` : "persistence";
      return `Add the ${persistence} capability required by this application.`;
    }

    case "deployment":
      return "Add the deployment capability required by this application.";

    case "validation":
      return "Investigate and fix the current validation failure.";

    case "unknown":
    default:
      return `Continue with ${input._item_title}.`;
  }
}

function unwrap_runtime_skills_payload(runtime_skills: unknown): unknown {
  if (
    _xu.is_plain_object(runtime_skills) &&
    _xu.is_plain_object(runtime_skills._skills)
  ) {
    return runtime_skills._skills;
  }

  return runtime_skills;
}

function read_runtime_ops(module_name: string, value: unknown): RuntimeOperation[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((op): RuntimeOperation | null => {
      if (typeof op === "string" && op.trim()) {
        return {
          _module: module_name,
          _op: op.trim(),
        };
      }

      if (_xu.is_plain_object(op) && typeof op._name === "string" && op._name.trim()) {
        return {
          _module: module_name,
          _op: op._name.trim(),
          ...(typeof op._description === "string" && op._description.trim()
            ? { _description: op._description.trim() }
            : {}),
        };
      }

      return null;
    })
    .filter((op): op is RuntimeOperation => op !== null);
}

function collect_runtime_module_ops_from_item(
  output: RuntimeOperation[],
  module_item: unknown,
): void {
  if (!_xu.is_plain_object(module_item)) return;

  const module_name = read_string(module_item._name) ?? read_string(module_item._id);
  if (!module_name) return;

  output.push(...read_runtime_ops(module_name, module_item._ops));
}

function collect_runtime_module_ops_from_skill(
  output: RuntimeOperation[],
  skill: unknown,
): void {
  if (!_xu.is_plain_object(skill)) return;

  const module_name =
    read_string(skill._name) ??
    read_string(skill._module) ??
    (
      (
        skill._type === "server-module-api" ||
        skill._type === "client-module-api" ||
        skill._type === "runtime-api-skill"
      )
        ? read_string(skill._id)
        : undefined
    );

  if (module_name) {
    output.push(...read_runtime_ops(module_name, skill._ops));
  }

  const exports_obj = _xu.is_plain_object(skill._exports) ? skill._exports : {};
  if (Array.isArray(exports_obj._modules)) {
    for (const module_item of exports_obj._modules) {
      collect_runtime_module_ops_from_item(output, module_item);
    }
  }
}

function collect_runtime_module_ops(runtime_skills: unknown): RuntimeOperation[] {
  const payload = unwrap_runtime_skills_payload(runtime_skills);
  const output: RuntimeOperation[] = [];

  if (!_xu.is_plain_object(payload)) return output;

  if (Array.isArray(payload._skills)) {
    for (const skill of payload._skills) {
      collect_runtime_module_ops_from_skill(output, skill);
    }
  }

  if (Array.isArray(payload._modules)) {
    for (const module_item of payload._modules) {
      collect_runtime_module_ops_from_item(output, module_item);

      if (_xu.is_plain_object(module_item) && Array.isArray(module_item._skills)) {
        for (const skill of module_item._skills) {
          collect_runtime_module_ops_from_skill(output, skill);
        }
      }
    }
  }

  const seen = new Set<string>();
  return output.filter((op) => {
    const key = `${op._module}\u0000${op._op}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function find_runtime_op(
  runtime_skills: unknown,
  candidates: Array<{ _module: string; _op: string }>,
): RuntimeOperation | undefined {
  const ops = collect_runtime_module_ops(runtime_skills);

  return candidates
    .map((candidate) =>
      ops.find((op) =>
        op._module === candidate._module &&
        op._op === candidate._op
      )
    )
    .find((op): op is RuntimeOperation => op !== undefined);
}

function resolve_xvibe_capability(input: {
  _type: XVibeGuideSemanticRequirementType;
  _item_title: string;
}): XVibeGuideActionResolution | undefined {
  const text = normalize_text(input._item_title);
  const registry = new XVibeCapabilityRegistry();
  const capabilities = registry.userVisibleTested();
  const candidate_ids: string[] = [];

  if (input._type === "view" && /\btoolbar\b/u.test(text)) {
    candidate_ids.push("create-toolbar");
  }

  if (input._type === "view" && /\bbutton\b/u.test(text)) {
    candidate_ids.push("create-button");
  }

  for (const id of candidate_ids) {
    const capability = capabilities.find((candidate) => candidate._id === id);
    if (!capability) continue;

    return {
      _type: "xvibe-capability",
      _source: "xvibe-capability-registry",
      _confidence: 0.9,
      _capability_id: capability._id,
      _title: capability._title,
      _description: capability._description,
      _supported: capability._status === "supported",
    };
  }

  return undefined;
}

function object_array(value: unknown): Record<string, any>[] {
  return Array.isArray(value)
    ? value.filter((item): item is Record<string, any> => _xu.is_plain_object(item))
    : [];
}

function field_name_from_candidate(value: unknown): string | undefined {
  const raw =
    typeof value === "string"
      ? value
      : _xu.is_plain_object(value)
        ? read_string(value._name) ??
          read_string(value._id) ??
          read_string(value.name) ??
          read_string(value.id)
        : undefined;
  if (!raw) return undefined;
  return normalize_id(raw) || undefined;
}

function normalize_artifact_field_array(value: unknown[]): { _name: string }[] {
  const seen = new Set<string>();
  const fields: { _name: string }[] = [];
  for (const item of value) {
    const name = field_name_from_candidate(item);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    fields.push({ _name: name });
  }
  return fields;
}

function artifact_fields_from_candidate(
  item: Record<string, any>,
): unknown[] | Record<string, any> | undefined {
  if (_xu.is_plain_object(item._schema)) {
    return item._schema as Record<string, any>;
  }

  const raw_fields =
    Array.isArray(item._fields)
      ? item._fields
      : Array.isArray(item._schema)
        ? item._schema
        : undefined;
  if (!raw_fields) return undefined;

  const fields = normalize_artifact_field_array(raw_fields);
  return fields.length > 0 ? fields : undefined;
}

function candidate_id_for_type(
  artifact_type: GuideResolvedArtifactKind,
  item: Record<string, any>,
): string | undefined {
  const typed_id =
    artifact_type === "entity"
      ? read_string(item._entity_id)
      : artifact_type === "crud"
        ? read_string(item._entity_id)
        : artifact_type === "view"
          ? read_string(item._view_id)
          : artifact_type === "flow"
            ? read_string(item._flow_id)
            : artifact_type === "module"
              ? read_string(item._module_id)
              : undefined;
  return typed_id ??
    read_string(item._id) ??
    read_string(item.id) ??
    read_string(item._name) ??
    read_string(item.name);
}

function candidate_search_text(item: Record<string, any>): string {
  return [
    item._id,
    item.id,
    item._name,
    item.name,
    item._title,
    item.title,
    item._label,
    item.label,
    item._purpose,
    item.purpose,
    item._description,
    item.description,
    item._entity_id,
    item._view_id,
    item._flow_id,
    item._module_id,
  ]
    .map(normalize_text)
    .filter(Boolean)
    .join(" ");
}

function tokenize(value: unknown): string[] {
  return normalize_text(value)
    .split(" ")
    .map((token) => token.trim())
    .filter((token) => token.length > 1)
    .filter((token) =>
      ![
        "the",
        "and",
        "for",
        "with",
        "main",
        "one",
        "current",
        "application",
        "required",
        "records",
        "item",
        "items",
        "model",
        "view",
        "flow",
        "behavior",
        "behaviour",
        "crud",
      ].includes(token)
    );
}

function candidate_score(input: {
  _item_id: string;
  _item_title: string;
  _candidate: Record<string, any>;
}): number {
  const target_text = normalize_text(`${input._item_title} ${input._item_id}`);
  const candidate_text = candidate_search_text(input._candidate);
  if (!candidate_text) return 0;
  if (target_text === candidate_text) return 100;
  if (target_text.includes(candidate_text) || candidate_text.includes(target_text)) {
    return 80;
  }

  const target_tokens = new Set(tokenize(target_text));
  const candidate_tokens = new Set(tokenize(candidate_text));
  if (target_tokens.size === 0 || candidate_tokens.size === 0) return 0;

  let overlap = 0;
  for (const token of target_tokens) {
    if (candidate_tokens.has(token)) overlap += 1;
  }

  return overlap / Math.max(target_tokens.size, 1);
}

function collect_memory_artifact_candidates(input: {
  _project_memory?: unknown;
  _type: GuideResolvedArtifactKind;
}): Array<{ _item: Record<string, any>; _source: GuideResolvedArtifact["_source"] }> {
  const memory = _xu.is_plain_object(input._project_memory)
    ? input._project_memory
    : {};
  const semantic_plan = _xu.is_plain_object(memory._semantic_generation_plan)
    ? memory._semantic_generation_plan
    : {};
  const proposed = _xu.is_plain_object(memory._proposed) ? memory._proposed : {};

  const key =
    input._type === "entity" || input._type === "crud"
      ? "_entities"
      : input._type === "view"
        ? "_views"
        : input._type === "flow"
          ? "_flows"
          : input._type === "module"
            ? "_server_modules"
            : "";
  if (!key) return [];

  return [
    ...object_array((semantic_plan as any)[key]).map((_item) => ({
      _item,
      _source: "semantic-generation-plan" as const,
    })),
    ...object_array((proposed as any)[key]).map((_item) => ({
      _item,
      _source: "project-memory-proposed" as const,
    })),
  ];
}

function fallback_artifact_id(input: {
  _type: GuideResolvedArtifactKind;
  _item_id: string;
  _item_title: string;
}): string {
  const without_terms = words_without_requirement_terms(input._item_title);
  const raw = without_terms || input._item_title || input._item_id;
  return normalize_id(raw) || normalize_id(input._item_id) || input._type;
}

function semantic_type_to_artifact_kind(
  type: XVibeGuideSemanticRequirementType,
): GuideResolvedArtifactKind {
  if (type === "starter-adaptation") return "view";
  if (type === "primary-experience") return "view";
  if (type === "entity" || type === "crud" || type === "view" || type === "flow") {
    return type;
  }
  if (
    type === "authentication" ||
    type === "persistence" ||
    type === "deployment"
  ) {
    return "module";
  }
  if (type === "validation") return "validation";
  return "unknown";
}

function requirement_type_from_item_metadata(
  item: Record<string, any> | null | undefined,
): XVibeGuideSemanticRequirementType | undefined {
  if (!_xu.is_plain_object(item)) return undefined;

  const raw =
    read_string(item._semantic_type) ??
    read_string(item._artifact_type) ??
    read_string(item._type);
  const type = normalize_text(raw);
  if (!type) return undefined;

  if (/\b(?:entity|model|record|data model|schema)\b/u.test(type)) return "entity";
  if (/\b(?:compose and verify primary experience|compose and verify|primary experience|application surface|main experience)\b/u.test(type)) return "primary-experience";
  if (/\bcrud\b/u.test(type)) return "crud";
  if (/\b(?:view|table|screen|page|list)\b/u.test(type)) return "view";
  if (/\b(?:flow|workflow|behavior|behaviour)\b/u.test(type)) return "flow";
  if (/\b(?:authentication|auth)\b/u.test(type)) return "authentication";
  if (/\b(?:persistence|storage|database|sync)\b/u.test(type)) return "persistence";
  if (/\b(?:deployment|deploy|publish)\b/u.test(type)) return "deployment";
  if (/\b(?:validation|repair|failure|fix)\b/u.test(type)) return "validation";

  return undefined;
}

function requirement_metadata_from_item(
  item: Record<string, any> | null | undefined,
): Partial<XVibeGuideSemanticRequirement> {
  if (!_xu.is_plain_object(item)) return {};

  const metadata: Partial<XVibeGuideSemanticRequirement> = {};
  for (const key of [
    "_artifact_type",
    "_entity_id",
    "_entity_name",
    "_view_id",
    "_flow_id",
    "_module_id",
    "_capability_id",
  ] as const) {
    const value = read_string(item[key]);
    if (!value) continue;

    metadata[key] =
      key.endsWith("_id") || key === "_entity_name"
        ? normalize_id(value) || value
        : value;
  }

  return metadata;
}

function direct_artifact_id_for_type(input: {
  _type: GuideResolvedArtifactKind;
  _entity_id?: string;
  _entity_name?: string;
  _view_id?: string;
  _flow_id?: string;
  _module_id?: string;
}): string | undefined {
  const raw =
    input._type === "entity" || input._type === "crud"
      ? input._entity_id ?? input._entity_name
      : input._type === "view"
        ? input._view_id
        : input._type === "flow"
          ? input._flow_id
          : input._type === "module"
            ? input._module_id
            : undefined;
  return normalize_id(raw);
}

export function resolve_guide_semantic_artifact(input: {
  _requirement_type: XVibeGuideSemanticRequirementType;
  _item_id: string;
  _item_title: string;
  _project_memory?: unknown;
  _entity_id?: string;
  _entity_name?: string;
  _view_id?: string;
  _flow_id?: string;
  _module_id?: string;
}): GuideResolvedArtifact {
  const type = semantic_type_to_artifact_kind(input._requirement_type);
  const candidates = collect_memory_artifact_candidates({
    _project_memory: input._project_memory,
    _type: type,
  });
  const direct_id = direct_artifact_id_for_type({
    _type: type,
    _entity_id: input._entity_id,
    _entity_name: input._entity_name,
    _view_id: input._view_id,
    _flow_id: input._flow_id,
    _module_id: input._module_id,
  });
  if (direct_id) {
    const direct = candidates.find((candidate) =>
      normalize_id(candidate_id_for_type(type, candidate._item)) === direct_id
    );
    const item = direct?._item;
    const fields = item ? artifact_fields_from_candidate(item) : undefined;
    const title = item
      ? read_string(item._title) ?? read_string(item.title)
      : undefined;
    return {
      _type: type,
      _id: direct_id,
      ...(title ? { _title: title } : {}),
      ...(type === "entity" || type === "crud" ? { _entity_name: direct_id } : {}),
      ...(type === "view" ? { _view_id: direct_id } : {}),
      ...(type === "flow" ? { _flow_id: direct_id } : {}),
      ...(type === "module" ? { _module_id: direct_id } : {}),
      ...(fields ? { _fields: fields } : {}),
      _source: direct?._source ?? "fallback",
      _confidence: direct ? 0.95 : 0.78,
    };
  }
  let best:
    | {
      _item: Record<string, any>;
      _source: GuideResolvedArtifact["_source"];
      _score: number;
    }
    | undefined;

  for (const candidate of candidates) {
    const score = candidate_score({
      _item_id: input._item_id,
      _item_title: input._item_title,
      _candidate: candidate._item,
    });
    if (!best || score > best._score) {
      best = {
        ...candidate,
        _score: score,
      };
    }
  }

  if (best && best._score > 0) {
    const fields = artifact_fields_from_candidate(best._item);
    const id =
      normalize_id(candidate_id_for_type(type, best._item)) ||
      fallback_artifact_id({
        _type: type,
        _item_id: input._item_id,
        _item_title: input._item_title,
      });
    return {
      _type: type,
      _id: id,
      ...(read_string(best._item._title) ?? read_string(best._item.title)
        ? { _title: read_string(best._item._title) ?? read_string(best._item.title) }
        : {}),
      ...(type === "entity" || type === "crud" ? { _entity_name: id } : {}),
      ...(type === "view" ? { _view_id: id } : {}),
      ...(type === "flow" ? { _flow_id: id } : {}),
      ...(type === "module" ? { _module_id: id } : {}),
      ...(fields ? { _fields: fields } : {}),
      _source: best._source,
      _confidence: best._score >= 1 ? 0.88 : 0.72,
    };
  }

  const fallback_id = fallback_artifact_id({
    _type: type,
    _item_id: input._item_id,
    _item_title: input._item_title,
  });
  return {
    _type: type,
    _id: fallback_id,
    ...(type === "entity" || type === "crud" ? { _entity_name: fallback_id } : {}),
    ...(type === "view" ? { _view_id: fallback_id } : {}),
    ...(type === "flow" ? { _flow_id: fallback_id } : {}),
    ...(type === "module" ? { _module_id: fallback_id } : {}),
    _source: "fallback",
    _confidence: 0.45,
  };
}

function executable_artifact_request_for_action(input: {
  _type: XVibeGuideSemanticRequirementType;
  _artifact: GuideResolvedArtifact;
}): { _artifact_type: string; _artifact_request: Record<string, any> } | undefined {
  if (input._type === "starter-adaptation") return undefined;
  if (input._type !== "entity") return undefined;

  const entity_name = normalize_id(input._artifact._entity_name ?? input._artifact._id);
  if (!entity_name) return undefined;

  const has_fields =
    Array.isArray(input._artifact._fields)
      ? input._artifact._fields.length > 0
      : _xu.is_plain_object(input._artifact._fields);

  return {
    _artifact_type: "entity",
    _artifact_request: {
      _operation: "create",
      _entity_name: entity_name,
      ...(input._artifact._title ? { _entity_title: input._artifact._title } : {}),
      ...(has_fields ? { _fields: input._artifact._fields } : {}),
    },
  };
}

function resolve_execution_capability(
  type: XVibeGuideSemanticRequirementType,
): XVibeGuideActionResolution | undefined {
  const capability_id =
    type === "entity"
      ? "entity"
      : type === "flow"
        ? "flow"
        : undefined;
  if (!capability_id) return undefined;

  const capability = new ExecutionCapabilityRegistry()
    .lookupCapability(capability_id);
  if (!capability || capability._supported !== true) return undefined;

  return {
    _type: "execution-capability",
    _source: "execution-capability-registry",
    _confidence: 0.82,
    _capability_id: capability._id,
    _description: `Execution capability for ${capability._artifact_type} artifacts.`,
    _supported: capability._supported,
  };
}

function resolve_runtime_module_op(input: {
  _type: XVibeGuideSemanticRequirementType;
  _runtime_skills?: unknown;
}): XVibeGuideActionResolution | undefined {
  const candidates: Array<{ _module: string; _op: string }> = [];

  if (input._type === "crud") {
    candidates.push(
      { _module: "xvibe", _op: "execute-execution-graph" },
      { _module: "xvibe", _op: "apply-artifact-request" },
    );
  } else if (input._type === "view" || input._type === "starter-adaptation") {
    candidates.push(
      { _module: "xvibe", _op: "generate-view" },
      { _module: "xvibe", _op: "apply-view-edit" },
    );
  } else if (input._type === "primary-experience") {
    candidates.push(
      { _module: "xvibe", _op: "compose-primary-experience" },
    );
  } else if (input._type === "authentication") {
    candidates.push(
      { _module: "xauth", _op: "authorize_req" },
      { _module: "xauth", _op: "login" },
    );
  } else if (input._type === "validation") {
    candidates.push(
      { _module: "xvibe", _op: "fix-project-views" },
      { _module: "xvibe", _op: "analyze-project-views" },
    );
  }

  const op = find_runtime_op(input._runtime_skills, candidates);
  if (!op) return undefined;

  return {
    _type: "runtime-module-op",
    _source: "runtime-skill-registry",
    _confidence: 0.76,
    _module: op._module,
    _op: op._op,
    ...(op._description ? { _description: op._description } : {}),
    _supported: true,
  };
}

function fallback_resolution(): XVibeGuideActionResolution {
  return {
    _type: "fallback-prompt",
    _source: "fallback",
    _confidence: 0.45,
  };
}

function semantic_flow_ids_from_memory(project_memory: unknown): string[] {
  const plan = semantic_plan_object(project_memory);
  return unique_strings(
    object_array(plan._flows).map((flow) =>
      normalize_id(
        read_string(flow._flow_id) ??
        read_string(flow._id) ??
        read_string(flow.id) ??
        read_string(flow._name) ??
        read_string(flow.name),
      ) || undefined
    ),
  );
}

function primary_experience_composition_metadata(input: {
  _app_id?: string;
  _env?: string;
  _project_memory?: unknown;
  _runtime_assets?: Partial<XVibeRuntimeAssets> | null;
}): Record<string, any> {
  const starter =
    starter_metadata_from_context({
      _project_memory: _xu.is_plain_object(input._project_memory)
        ? input._project_memory as any
        : undefined,
      _runtime_assets: input._runtime_assets,
    });
  const entity_id = primary_entity_id_from_memory(input._project_memory);
  const semantic_view_id = semantic_view_ids_from_memory(input._project_memory)[0];
  const entity_match = match_guide_runtime_artifact({
    _runtime_assets: input._runtime_assets,
    _project_memory: input._project_memory,
    _type: "entity",
    _id: entity_id ?? "primary",
  });
  const list_match = match_guide_runtime_artifact({
    _runtime_assets: input._runtime_assets,
    _project_memory: input._project_memory,
    _type: "view",
    _id: semantic_view_id ?? (entity_id ? `${entity_id}-list` : "primary"),
  });
  const create_view_match = match_guide_runtime_artifact({
    _runtime_assets: input._runtime_assets,
    _project_memory: input._project_memory,
    _type: "view",
    _id: entity_id ? `create-${entity_id}` : "create",
    _item_title: "Create form view",
    _entity_id: entity_id,
  });
  const create_flow_match = match_guide_runtime_artifact({
    _runtime_assets: input._runtime_assets,
    _project_memory: input._project_memory,
    _type: "flow",
    _id: entity_id ? `create-${entity_id}` : "create",
    _item_title: "Create flow",
    _entity_id: entity_id,
  });
  const update_flow_match = match_guide_runtime_artifact({
    _runtime_assets: input._runtime_assets,
    _project_memory: input._project_memory,
    _type: "flow",
    _id: entity_id ? `update-${entity_id}` : "update",
    _item_title: "Update flow",
    _entity_id: entity_id,
  });
  const delete_flow_match = match_guide_runtime_artifact({
    _runtime_assets: input._runtime_assets,
    _project_memory: input._project_memory,
    _type: "flow",
    _id: entity_id ? `delete-${entity_id}` : "delete",
    _item_title: "Delete flow",
    _entity_id: entity_id,
  });
  const lifecycle_flow_ids = semantic_flow_ids_from_memory(input._project_memory)
    .filter((flow_id) =>
      !/^(?:create|add|update|edit|delete|remove)[_-]/u.test(flow_id)
    )
    .map((flow_id) => {
      const match = match_guide_runtime_artifact({
        _runtime_assets: input._runtime_assets,
        _project_memory: input._project_memory,
        _type: "flow",
        _id: flow_id,
        _item_title: "Lifecycle flow",
        _entity_id: entity_id,
      });
      return match._exists ? match._canonical_id : undefined;
    })
    .filter((flow_id): flow_id is string => Boolean(flow_id));
  const required_flow_ids = unique_strings([
    create_flow_match._canonical_id,
    update_flow_match._canonical_id,
    delete_flow_match._canonical_id,
    ...lifecycle_flow_ids,
  ]);

  return {
    _role: "compose-and-verify-primary-experience",
    ...(input._app_id ? { _app_id: input._app_id } : {}),
    ...(input._env ? { _env: input._env } : {}),
    ...(starter
      ? {
        _starter_id: starter._starter_id,
        _target_entry_view_id: starter._entry_view_id,
        _starter_primary_content_target: {
          _id: starter._adaptation_targets._content_container_id,
          _role: "primary-content",
        },
        _target_container_id: starter._adaptation_targets._content_container_id,
      }
      : {}),
    ...(entity_match._canonical_id ?? entity_id
      ? { _canonical_entity_id: entity_match._canonical_id ?? entity_id }
      : {}),
    ...(list_match._canonical_id ?? semantic_view_id
      ? { _canonical_list_view_id: list_match._canonical_id ?? semantic_view_id }
      : {}),
    ...(create_view_match._canonical_id
      ? { _create_view_id: create_view_match._canonical_id }
      : {}),
    _required_crud_flow_ids: unique_strings([
      create_flow_match._canonical_id,
      update_flow_match._canonical_id,
      delete_flow_match._canonical_id,
    ]),
    _required_lifecycle_flow_ids: lifecycle_flow_ids,
    _required_flow_ids: required_flow_ids,
    _confirmed_lifecycle_behavior: {
      _flow_ids: lifecycle_flow_ids,
    },
    _confirmed_history_behavior: {
      _source: "confirmed-semantic-plan",
    },
  };
}

export function resolve_guide_action(
  input: GuideActionResolverInput,
): GuideActionResolutionResult {
  const requirement_type = requirement_type_from_item_metadata(input._item) ??
    classify_guide_requirement({
    _item_id: input._item_id,
    _item_title: input._item_title,
  });
  const requirement_metadata = requirement_metadata_from_item(input._item);
  const requirement: XVibeGuideSemanticRequirement = {
    _id: normalize_id(input._item_id) || normalize_id(input._item_title),
    _title: input._item_title,
    _type: requirement_type,
    ...(input._milestone_title ? { _milestone_title: input._milestone_title } : {}),
    ...(input._current_focus ? { _current_focus: input._current_focus } : {}),
    ...requirement_metadata,
  };
  const prompt = canonical_fallback_prompt({
    _type: requirement_type,
    _item_title: input._item_title,
    _milestone_title: input._milestone_title,
  });
  const resolution =
    resolve_xvibe_capability({
      _type: requirement_type,
      _item_title: input._item_title,
    }) ??
    resolve_execution_capability(requirement_type) ??
    resolve_runtime_module_op({
      _type: requirement_type,
      _runtime_skills: input._runtime_skills,
    }) ??
    fallback_resolution();
  const artifact = resolve_guide_semantic_artifact({
    _requirement_type: requirement_type,
    _item_id: requirement._id,
    _item_title: input._item_title,
    _project_memory: input._project_memory,
    _entity_id: requirement._entity_id,
    _entity_name: requirement._entity_name,
    _view_id: requirement._view_id,
    _flow_id: requirement._flow_id,
    _module_id: requirement._module_id,
  });
  const executable = executable_artifact_request_for_action({
    _type: requirement_type,
    _artifact: artifact,
  });
  const execution_payload = executable
    ? {
      _module: "xvibe",
      _op: "apply-artifact-request",
      _params: {
        ...(input._app_id ? { _app_id: input._app_id } : {}),
        ...(input._env ? { _env: input._env } : {}),
        _artifact_type: executable._artifact_type,
        _artifact_request: executable._artifact_request,
      },
    }
    : undefined;
  const primary_experience_composition =
    requirement_type === "primary-experience"
      ? primary_experience_composition_metadata({
        _app_id: input._app_id,
        _env: input._env,
        _project_memory: input._project_memory,
        _runtime_assets: input._runtime_assets,
      })
      : undefined;
  const primary_experience_payload =
    requirement_type === "primary-experience"
      ? {
        _module: "xvibe",
        _op: "compose-primary-experience",
        _params: {
          ...(input._app_id ? { _app_id: input._app_id } : {}),
          ...(input._env ? { _env: input._env } : {}),
          _role: "compose-and-verify-primary-experience",
          ...(primary_experience_composition
            ? { _primary_experience_composition: primary_experience_composition }
            : {}),
        },
      }
      : undefined;

  return {
    _requirement: requirement,
    _type: requirement_type,
    _prompt: prompt,
    _resolution: resolution,
    ...(requirement_type === "primary-experience"
      ? {
        _role: "compose-and-verify-primary-experience",
        ...(primary_experience_composition
          ? { _primary_experience_composition: primary_experience_composition }
          : {}),
      }
      : {}),
    ...(executable
      ? {
        _artifact_type: executable._artifact_type,
        _artifact_request: executable._artifact_request,
      }
      : {}),
    ...(execution_payload ?? primary_experience_payload
      ? { _execution_payload: execution_payload ?? primary_experience_payload }
      : {}),
  };
}
