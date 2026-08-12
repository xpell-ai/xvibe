import { _x, _xlog, _xu } from "@xpell/core";
import type {
  XVibeIntentEngineRequest,
  XVibeIntentResult,
  XVibeProjectMemory,
  XVibeRuntimeAssets,
} from "../XVibeTypes.js";
import { RuntimeContextManager } from "../Runtime/RuntimeContextManager.js";
import {
  build_primary_experience_composition_plan,
  normalize_starter_metadata,
  starter_metadata_from_context,
} from "../Starter/StarterAdaptation.js";
import {
  collectXuiTypeRegistry,
  validateXuiObjectTreeTypes,
} from "../StructuredEditing/XUITypeRegistry.js";
import type { XVibeIntentProcessor } from "./XVibeIntentProcessor.js";

function read_string(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : undefined;
}

function normalize_prompt(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s_-]+/gu, " ")
    .replace(/[_-]+/gu, " ")
    .replace(/\s+/gu, " ");
}

function is_primary_experience_composition_prompt(message: string): boolean {
  const prompt = normalize_prompt(message);
  if (prompt.includes("dashboard main scroll")) return true;
  if (/\bfinish\s+(?:the\s+)?(?:app|main)\s+screen\b/u.test(prompt)) return true;
  if (/\bfinish\s+(?:the\s+)?[a-z0-9\s-]+\s+experience\b/u.test(prompt)) return true;
  if (/\bfinish\s+and\s+verify\s+(?:the\s+)?app\b/u.test(prompt)) return true;
  if (/\b(?:complete|finalize)\s+(?:the\s+)?(?:app|main)\s+screen\b/u.test(prompt)) return true;
  if (/\bcompose\s+(?:the\s+)?primary\s+experience\b/u.test(prompt)) return true;
  if (/\b(?:add|compose)\s+(?:the\s+)?existing\s+(?:management|crud|list)\s+experience\s+to\s+(?:the\s+)?main\b/u.test(prompt)) return true;
  if (
    /\badd\b/u.test(prompt) &&
    /\bexperience\b/u.test(prompt) &&
    /\b(?:main|dashboard)\b/u.test(prompt)
  ) {
    return true;
  }
  if (
    /\b(?:embed|show|display|compose|insert|place)\b/u.test(prompt) &&
    /\bexisting\b/u.test(prompt) &&
    /\b(?:crud|management|manager|table|list|form|experience)\b/u.test(prompt)
  ) {
    return true;
  }
  if (
    /\b(?:show|display|embed)\b/u.test(prompt) &&
    /\b(?:existing\s+)?crud\b/u.test(prompt) &&
    /\b(?:main|dashboard)\b/u.test(prompt)
  ) {
    return true;
  }
  return false;
}

function active_guide_primary_experience_action(
  request: XVibeIntentEngineRequest,
): Record<string, any> | undefined {
  const recommendation = request._runtime_context._guide_active_recommendation;
  if (!_xu.is_plain_object(recommendation)) return undefined;
  const action = _xu.is_plain_object(recommendation._action)
    ? recommendation._action as Record<string, any>
    : {};
  const payload_params =
    _xu.is_plain_object(action._execution_payload) &&
      _xu.is_plain_object(action._execution_payload._params)
      ? action._execution_payload._params as Record<string, any>
      : {};
  const role =
    read_string(action._role) ??
    read_string(payload_params._role) ??
    (
      _xu.is_plain_object(action._primary_experience_composition)
        ? read_string(action._primary_experience_composition._role)
        : undefined
    ) ??
    (
      _xu.is_plain_object(payload_params._primary_experience_composition)
        ? read_string(payload_params._primary_experience_composition._role)
        : undefined
    );
  const requirement_type =
    _xu.is_plain_object(action._requirement)
      ? read_string(action._requirement._type)
      : undefined;
  const op =
    _xu.is_plain_object(action._execution_payload)
      ? read_string(action._execution_payload._op)
      : undefined;
  const recommendation_type = read_string(recommendation._type);
  if (
    role === "compose-and-verify-primary-experience" ||
    requirement_type === "primary-experience" ||
    recommendation_type === "primary-experience" ||
    op === "compose-primary-experience"
  ) {
    return action;
  }
  return undefined;
}

function primary_experience_structured_metadata(
  action: Record<string, any> | undefined,
): Record<string, any> | undefined {
  if (!action) return undefined;
  if (_xu.is_plain_object(action._primary_experience_composition)) {
    return action._primary_experience_composition as Record<string, any>;
  }
  const payload_params =
    _xu.is_plain_object(action._execution_payload) &&
      _xu.is_plain_object(action._execution_payload._params)
      ? action._execution_payload._params as Record<string, any>
      : {};
  return _xu.is_plain_object(payload_params._primary_experience_composition)
    ? payload_params._primary_experience_composition as Record<string, any>
    : undefined;
}

function unwrap_command_result(value: unknown): unknown {
  if (!_xu.is_plain_object(value) || typeof value._ok !== "boolean") {
    return value;
  }
  return value._ok === true && Object.prototype.hasOwnProperty.call(value, "_result")
    ? value._result
    : value;
}

async function load_view(input: {
  _app_id: string;
  _env: string;
  _view_id: string;
}): Promise<Record<string, any> | undefined> {
  try {
    const result = unwrap_command_result(
      await _x.execute({
        _module: "server-xvm",
        _op: "get_view",
        _params: {
          _app_id: input._app_id,
          _env: input._env,
          _view_id: input._view_id,
        },
      } as any),
    );
    if (_xu.is_plain_object(result) && _xu.is_plain_object(result._view)) {
      return result._view as Record<string, any>;
    }
    if (_xu.is_plain_object(result) && read_string(result._id) === input._view_id) {
      return result as Record<string, any>;
    }
  } catch (error) {
    _xlog.warn("[xvibe] primary experience view load failed", {
      _app_id: input._app_id,
      _env: input._env,
      _view_id: input._view_id,
      _error: error instanceof Error ? error.message : String(error),
    });
  }
  return undefined;
}

function clone_json<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function read_string_array(value: unknown): string[] {
  return Array.isArray(value)
    ? value
      .map((item) => read_string(item))
      .filter((item): item is string => Boolean(item))
    : [];
}

function normalize_token(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, " ")
    .trim()
    .replace(/ies$/u, "y")
    .replace(/s$/u, "");
}

function semantic_tokens(value: unknown): string[] {
  const text =
    typeof value === "string" ? value : JSON.stringify(value ?? "");
  const stop = new Set([
    "a",
    "an",
    "as",
    "be",
    "by",
    "for",
    "in",
    "instead",
    "into",
    "keep",
    "layout",
    "main",
    "my",
    "of",
    "preserve",
    "show",
    "the",
    "them",
    "to",
    "use",
    "view",
    "with",
  ]);
  return Array.from(new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9]+/u)
      .map((item) => normalize_token(item))
      .filter((item) => item.length > 2 && !stop.has(item)),
  ));
}

function presentation_tokens(value: unknown): string[] {
  const text =
    typeof value === "string" ? value : JSON.stringify(value ?? "");
  return Array.from(new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9]+/u)
      .map((item) => normalize_token(item))
      .filter((item) => item.length > 1),
  ));
}

function token_sequence_includes(haystack: string[], needle: string[]): boolean {
  if (needle.length === 0) return false;
  if (needle.length > haystack.length) return false;
  for (let index = 0; index <= haystack.length - needle.length; index += 1) {
    let matched = true;
    for (let offset = 0; offset < needle.length; offset += 1) {
      if (haystack[index + offset] !== needle[offset]) {
        matched = false;
        break;
      }
    }
    if (matched) return true;
  }
  return false;
}

type ComponentCompositionMode = "replacement" | "addition";
type ComponentDiscoveryRole =
  | "primary-collection-presentation"
  | "secondary-collection-visualization"
  | "data-summary"
  | "other-complementary";

function requested_component_composition_mode(message: string): ComponentCompositionMode {
  const prompt = normalize_prompt(message);
  if (/\b(?:replace|instead\s+of|switch|change)\b/u.test(prompt)) return "replacement";
  if (!/\balso\s+show\b/u.test(prompt) && /\b(?:show|display|render|present)\b[\s\S]*\bas\b/u.test(prompt)) {
    return "replacement";
  }
  if (/\b(?:add|insert|place|put|also\s+show)\b/u.test(prompt)) return "addition";
  if (/\b(?:above|below|before|after|under)\b/u.test(prompt)) return "addition";
  return "replacement";
}

function is_primary_presentation_change_prompt(message: string): boolean {
  const prompt = normalize_prompt(message);
  if (/\bgroup(?:ed)?\s+(?:my\s+|the\s+)?[a-z0-9\s_-]+?\s+by\s+[a-z0-9_-]+\b/u.test(prompt)) {
    return true;
  }
  if (/\bcards?\s+by\s+[a-z0-9_-]+\b/u.test(prompt)) {
    return true;
  }
  if (!/\b(?:as|with|instead\s+of|presentation|layout)\b/u.test(prompt)) {
    return false;
  }
  if (/\b(?:show|display|render|present)\b/u.test(prompt)) {
    return true;
  }
  return (
    /\b(?:switch|change|replace|use)\b/u.test(prompt) &&
    /\b(?:table|list|records?|items?|collection|presentation|gallery|cards?|grid|tiles?|kanban|board|timeline|calendar)\b/u.test(prompt)
  );
}

function is_primary_complementary_component_prompt(message: string): boolean {
  const prompt = normalize_prompt(message);
  if (!/\b(?:add|put|insert|place|show|display|also\s+show)\b/u.test(prompt)) return false;
  if (!/\b(?:above|below|before|after|under)\b/u.test(prompt)) return false;
  const concept = extract_requested_complementary_concept(message);
  if (!concept || !/\b(?:summary|stats|statistics|metrics|kpi|counters?|chart|graph|sparkline|visualization|table|list|gallery|cards?|kanban|timeline|calendar|collection|records?|items?)\b/u.test(concept)) {
    return false;
  }
  return true;
}

function is_existing_view_embed_prompt(message: string): boolean {
  const prompt = normalize_prompt(message);
  if (!/\b(?:show|display|embed|put|add|insert|place)\b/u.test(prompt)) return false;
  if (!/\b(?:in|inside|into|to|on|here)\b/u.test(prompt)) return false;
  if (!/\b(?:view|screen|page|main|current|here)\b/u.test(prompt)) return false;
  const source_phrase =
    prompt.split(/\b(?:in|inside|into|to|on)\b/u)[0]?.trim() ?? prompt;
  return /\b(?:list|view|screen|page|table|gallery|kanban|timeline|calendar)\b/u.test(source_phrase);
}

function collect_object_skill_records(value: unknown, out: Record<string, any>[] = []): Record<string, any>[] {
  if (Array.isArray(value)) {
    for (const item of value) collect_object_skill_records(item, out);
    return out;
  }
  if (!_xu.is_plain_object(value)) return out;
  if (_xu.is_plain_object(value._skill)) {
    collect_object_skill_records(value._skill, out);
  }
  const has_object_identity =
    [value._id, value._xtype, value._xui_type, value._object_type]
      .some((item) => typeof item === "string" && item.trim().length > 0);
  if (has_object_identity) {
    out.push(value as Record<string, any>);
  }
  for (const key of ["_skills", "_objects", "_modules"]) {
    if (!Array.isArray(value[key])) continue;
    for (const item of value[key]) {
      collect_object_skill_records(item, out);
    }
  }
  return out;
}

function runtime_skill_payloads(value: unknown): Array<{ _source: string; _payload: unknown }> {
  const payloads: Array<{ _source: string; _payload: unknown }> = [
    { _source: "runtime-context", _payload: value },
  ];
  if (_xu.is_plain_object(value) && value._skills !== undefined) {
    payloads.push({ _source: "runtime-context._skills", _payload: value._skills });
  }
  try {
    const get_skills = (_x as unknown as { getSkills?: () => unknown }).getSkills;
    if (typeof get_skills === "function") {
      const engine_skills = get_skills.call(_x);
      payloads.push({ _source: "engine-getSkills", _payload: engine_skills });
      if (_xu.is_plain_object(engine_skills) && engine_skills._skills !== undefined) {
        payloads.push({ _source: "engine-getSkills._skills", _payload: engine_skills._skills });
      }
    }
  } catch {
    // Runtime skill discovery is optional; unavailable engine skills should not crash analysis.
  }
  return payloads.filter((item) => item._payload !== undefined && item._payload !== null);
}

function skill_declared_xui_types(skill: Record<string, any>): string[] {
  const values = [
    skill._id,
    skill._xtype,
    skill._xui_type,
    skill._object_type,
    ...read_string_array(skill._xui_objects),
    ...read_string_array(skill._exports?._xui_objects),
  ];
  return Array.from(new Set(
    values
      .map((item) => read_string(item))
      .filter((item): item is string => Boolean(item))
      .map((item) => item.toLowerCase()),
  ));
}

function skill_supports_collection_binding(skill: Record<string, any>): boolean {
  return presentation_binding_contract(skill)._collection_fields.length > 0;
}

function field_keys_from_object(value: unknown): string[] {
  if (!_xu.is_plain_object(value)) return [];
  return Object.keys(value)
    .map((key) => read_string(key))
    .filter((key): key is string => Boolean(key));
}

function collect_binding_field_keys(value: unknown, out = new Set<string>()): Set<string> {
  const text = read_string(value);
  if (text && text.startsWith("_")) {
    out.add(text);
    return out;
  }
  if (Array.isArray(value)) {
    for (const item of value) collect_binding_field_keys(item, out);
    return out;
  }
  if (_xu.is_plain_object(value)) {
    for (const [key, item] of Object.entries(value)) {
      if (key.startsWith("_") && item === true) out.add(key);
      collect_binding_field_keys(item, out);
    }
  }
  return out;
}

function collect_binding_group_fields(value: unknown, group: string): string[] {
  if (!_xu.is_plain_object(value)) return [];
  const fields = new Set<string>();
  const bindings = [
    value._bindings,
    value._binding,
    value._data_bindings,
    _xu.is_plain_object(value._presentation) ? value._presentation._bindings : undefined,
    _xu.is_plain_object(value._presentation) ? value._presentation._binding : undefined,
  ];
  for (const binding of bindings) {
    if (!_xu.is_plain_object(binding)) continue;
    const group_value = binding[group];
    for (const field of collect_binding_field_keys(group_value)) fields.add(field);
  }
  return Array.from(fields);
}

function presentation_binding_contract(skill: Record<string, any>): {
  _collection_fields: string[];
  _mapping_fields: string[];
  _column_fields: string[];
  _empty_fields: string[];
} {
  const declared_fields = new Set([
    ...field_keys_from_object(skill._fields),
    ...field_keys_from_object(skill._properties),
    ...field_keys_from_object(skill._schema),
  ]);
  const explicit_bindings = collect_binding_field_keys({
    _bindings: skill._bindings,
    _binding: skill._binding,
    _data_bindings: skill._data_bindings,
    _collection_binding: skill._collection_binding,
    _presentation: _xu.is_plain_object(skill._presentation)
      ? {
        _bindings: skill._presentation._bindings,
        _binding: skill._presentation._binding,
        _collection_binding: skill._presentation._collection_binding,
      }
      : undefined,
  });
  for (const key of explicit_bindings) declared_fields.add(key);

  const collection_fields =
    ["_data_source", "_items", "_rows", "_records", "_source", "_collection"]
      .filter((key) => declared_fields.has(key) || explicit_bindings.has(key));
  const mapping_fields =
    ["_item", "_record", "_card", "_row", "_actions"]
      .filter((key) => declared_fields.has(key) || explicit_bindings.has(key));
  const column_fields =
    ["_columns"]
      .filter((key) => declared_fields.has(key) || explicit_bindings.has(key));
  const empty_fields =
    ["_empty_text", "_empty"]
      .filter((key) => declared_fields.has(key) || explicit_bindings.has(key));

  return {
    _collection_fields: collection_fields,
    _mapping_fields: mapping_fields,
    _column_fields: column_fields,
    _empty_fields: empty_fields,
  };
}

function presentation_aliases_for_skill(skill: Record<string, any>, type: string): string[] {
  const explicit = [
    ...read_string_array(skill._aliases),
    ...read_string_array(skill._keywords),
    ...read_string_array(skill._match?._aliases),
    ...read_string_array(skill._match?._keywords),
    ...read_string_array(skill._presentation?._aliases),
    ...read_string_array(skill._presentation?._keywords),
    read_string(skill._id),
    read_string(skill._xtype),
    read_string(skill._xui_type),
    read_string(skill._object_type),
    read_string(skill._title),
    type,
  ].filter((item): item is string => Boolean(item));

  const aliases = new Set<string>();
  for (const value of explicit) {
    const compact = value.trim();
    if (!compact) continue;
    aliases.add(compact);
    const without_prefix = compact.replace(/^x(?=[a-z])/iu, "");
    if (without_prefix !== compact) aliases.add(without_prefix);
  }
  return Array.from(aliases);
}

function skill_metadata_text(skill: Record<string, any>): string {
  return JSON.stringify({
    _id: skill._id,
    _name: skill._name,
    _title: skill._title,
    _xtype: skill._xtype,
    _category: skill._category,
    _type: skill._type,
    _purpose: skill._purpose,
    _description: skill._description,
    _capabilities: skill._capabilities,
    _presentation: skill._presentation,
    _bindings: skill._bindings,
    _fields: skill._fields,
    _usage: skill._usage,
    _use_cases: skill._use_cases,
    _core_rules: skill._core_rules,
    _roles: skill._roles,
    _match: skill._match,
  }).toLowerCase();
}

function is_presentation_capable_skill(skill: Record<string, any>): boolean {
  const category = component_category(skill);
  if (category && category !== "collection-presentation") return false;
  const metadata_text = skill_metadata_text(skill);
  return (
    skill_supports_collection_binding(skill) &&
    (
      metadata_text.includes("presentation") ||
      metadata_text.includes("collection") ||
      metadata_text.includes("records") ||
      metadata_text.includes("_data_source") ||
      metadata_text.includes("_rows") ||
      metadata_text.includes("_items")
    )
  );
}

function normalize_requested_component_phrase(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const normalized =
    normalize_prompt(value)
      .replace(/\b(?:and|then|also)\b[\s\S]*$/u, "")
      .replace(/\b(?:above|below|before|after|under|inside|in|on|to)\b[\s\S]*$/u, "")
      .replace(/\b(?:instead\s+of|while|but|keep)\b[\s\S]*$/u, "")
      .replace(/\b(?:compact|modern|simple|clean)\b/gu, " ")
      .replace(/\s+/gu, " ")
      .trim();
  return normalized.length > 0 ? normalized : undefined;
}

function extract_requested_presentation_concept(message: string): string | undefined {
  const normalized =
    message
      .toLowerCase()
      .replace(/[^a-z0-9\s_-]+/gu, " ")
      .replace(/\s+/gu, " ")
      .trim();
  const group_match =
    normalized.match(/\bgroup(?:ed)?\s+(?:my\s+|the\s+)?[a-z0-9\s_-]+?\s+by\s+([a-z0-9_-]+)\b/u);
  if (group_match?.[1]) return `grouped by ${group_match[1]}`;
  const as_match =
    normalized.match(/\bas\s+(?:a|an|the)?\s*([a-z0-9\s_-]+?)(?:\s+instead\s+of|\s+while\b|\s+but\b|\s+keep\b|\s+and\b|$)/u);
  if (as_match?.[1]) return normalize_requested_component_phrase(as_match[1]);
  const use_match =
    normalized.match(/\b(?:show|display|render|present|switch|change|replace|use)\b[\s\S]*?\b(?:as|to|into|with)\s+(?:a|an|the)?\s*([a-z0-9\s_-]+?)(?:\s+instead\s+of|\s+while\b|\s+but\b|\s+keep\b|\s+and\b|$)/u);
  return normalize_requested_component_phrase(use_match?.[1]);
}

function extract_requested_complementary_concept(message: string): string | undefined {
  const normalized =
    message
      .toLowerCase()
      .replace(/[^a-z0-9\s_-]+/gu, " ")
      .replace(/\s+/gu, " ")
      .trim();
  const match =
    normalized.match(/\b(?:add|put|insert|place|also\s+show|show|display)\s+(?:a|an|the)?\s*([a-z0-9\s_-]+?)(?:\s+(?:above|below|before|after|under|inside|in|on|to)\b|$)/u);
  return normalize_requested_component_phrase(match?.[1]);
}

function component_roles_for_skill(skill: Record<string, any>): ComponentDiscoveryRole[] {
  const explicit = new Set(
    [
      ...read_string_array(skill._roles),
      ...read_string_array(skill._usage_roles),
      ...read_string_array(skill._presentation?._roles),
    ].map((item) => normalize_prompt(item).replace(/\s+/gu, "-")),
  );
  const roles = new Set<ComponentDiscoveryRole>();
  const category = component_category(skill);
  if (is_presentation_capable_skill(skill)) {
    roles.add("primary-collection-presentation");
    roles.add("secondary-collection-visualization");
  }
  if (
    category === "data-summary" ||
    explicit.has("data-summary") ||
    explicit.has("summary") ||
    skill_metadata_text(skill).includes("collection-summary")
  ) {
    roles.add("data-summary");
  }
  if (explicit.has("complementary") || explicit.has("other-complementary")) {
    roles.add("other-complementary");
  }
  return Array.from(roles);
}

function token_root(value: string): string {
  return value
    .replace(/(?:ing|ed)$/u, "")
    .replace(/(?:es|s)$/u, "");
}

function token_sets_overlap(left: string[], right: string[]): boolean {
  const right_roots = new Set(right.map((item) => token_root(item)));
  return left.some((item) => right.includes(item) || right_roots.has(token_root(item)));
}

function request_semantics(message: string, concept?: string): {
  _card_like: boolean;
  _grouped: boolean;
  _compact_list: boolean;
  _list: boolean;
  _temporal: boolean;
  _summary: boolean;
} {
  const prompt = normalize_prompt(`${message} ${concept ?? ""}`);
  return {
    _card_like: /\b(?:cards?|card\s+grid|tiles?|gallery|grid)\b/u.test(prompt),
    _grouped: /\b(?:kanban|board|stages?|lanes?|columns?|workflow|pipeline)\b/u.test(prompt) ||
      /\bgroup(?:ed)?\b[\s\S]*\bby\b/u.test(prompt) ||
      /\bcards?\s+by\b/u.test(prompt),
    _compact_list: /\bcompact\b[\s\S]*\blist\b/u.test(prompt) || /\blist\b[\s\S]*\bcompact\b/u.test(prompt),
    _list: /\blists?\b/u.test(prompt),
    _temporal: /\b(?:timeline|calendar|history|date|time|temporal|chronolog)\b/u.test(prompt),
    _summary: /\b(?:summary|stats|statistics|metrics|kpi|counter|count|total|totals)\b/u.test(prompt),
  };
}

function skill_semantics(skill: Record<string, any>): ReturnType<typeof request_semantics> {
  const text = skill_metadata_text(skill);
  return {
    _card_like: /\b(?:cards?|card\s+grid|tiles?|gallery|grid)\b/u.test(text),
    _grouped: /\b(?:kanban|board|stages?|lanes?|workflow|pipeline|group(?:ed)?\s+by|grouping)\b/u.test(text),
    _compact_list: /\bcompact\b[\s\S]*\blist\b/u.test(text),
    _list: /\blists?\b/u.test(text),
    _temporal: /\b(?:timeline|calendar|history|date|time|temporal|chronolog)\b/u.test(text),
    _summary: /\b(?:summary|stats|statistics|metrics|kpi|counter|count|total|totals|aggregate)\b/u.test(text),
  };
}

function semantic_presentation_match(input: {
  _request: ReturnType<typeof request_semantics>;
  _skill: ReturnType<typeof request_semantics>;
}): { _matched: boolean; _alias?: string; _score: number } {
  let score = 0;
  let alias: string | undefined;
  if (input._request._grouped && input._skill._grouped) {
    score += 760;
    alias = "grouped collection";
  }
  if (input._request._temporal && input._skill._temporal) {
    score += 740;
    alias = "timeline";
  }
  if ((input._request._compact_list || input._request._list) && input._skill._list) {
    score += input._request._compact_list ? 720 : 520;
    alias = "list";
  }
  if (input._request._card_like && input._skill._card_like && !input._skill._grouped) {
    score += 700;
    alias = "cards";
  }
  return { _matched: score > 0, ...(alias ? { _alias: alias } : {}), _score: score };
}

function build_presentation_candidates(input: {
  _runtime_skills: unknown;
  _runtime_xui_types: Set<string>;
}): Array<{
  _type: string;
  _skill_id: string;
  _skill: Record<string, any>;
  _aliases: string[];
  _source: string;
  _binding_contract: ReturnType<typeof presentation_binding_contract>;
  _roles: ComponentDiscoveryRole[];
}> {
  const candidates: Array<{
    _type: string;
    _skill_id: string;
    _skill: Record<string, any>;
    _aliases: string[];
    _source: string;
    _binding_contract: ReturnType<typeof presentation_binding_contract>;
    _roles: ComponentDiscoveryRole[];
  }> = [];
  const seen = new Set<string>();
  for (const payload of runtime_skill_payloads(input._runtime_skills)) {
    for (const skill of collect_object_skill_records(payload._payload)) {
      const types =
        skill_declared_xui_types(skill)
          .filter((type) => input._runtime_xui_types.has(type));
      if (types.length === 0) continue;
      if (!is_presentation_capable_skill(skill)) continue;
      const roles = component_roles_for_skill(skill);
      if (!roles.includes("primary-collection-presentation")) continue;
      const type = types[0];
      const skill_id = read_string(skill._id) ?? type;
      const key = `${type}:${skill_id}:${payload._source}`;
      if (seen.has(key)) continue;
      seen.add(key);
      candidates.push({
        _type: type,
        _skill_id: skill_id,
        _skill: skill,
        _aliases: presentation_aliases_for_skill(skill, type),
        _source: payload._source === "runtime-context" ? "runtime-skill" : payload._source,
        _binding_contract: presentation_binding_contract(skill),
        _roles: roles,
      });
    }
  }
  return candidates;
}

function resolve_collection_presentation_component(input: {
  _message: string;
  _runtime_skills: unknown;
  _runtime_xui_types: Set<string>;
}): {
  _ok: true;
  _type: string;
  _skill_id: string;
  _skill: Record<string, any>;
  _requested: string;
  _matched_alias: string;
  _matched_terms: string[];
  _source: string;
} | {
  _ok: false;
  _code: string;
  _message: string;
  _details: Record<string, any>;
} {
  const presentation_candidates =
    build_presentation_candidates({
      _runtime_skills: input._runtime_skills,
      _runtime_xui_types: input._runtime_xui_types,
    });
  const message_tokens = presentation_tokens(input._message);
  const concept =
    extract_requested_presentation_concept(input._message);
  const concept_tokens =
    presentation_tokens(concept ?? "");
  const request_traits = request_semantics(input._message, concept);
  const matches =
    presentation_candidates
      .flatMap((candidate) =>
        candidate._aliases.map((alias) => {
          const alias_tokens = presentation_tokens(alias);
          const direct_match =
            token_sequence_includes(message_tokens, alias_tokens);
          const concept_match =
            concept_tokens.length > 0 &&
            token_sequence_includes(concept_tokens, alias_tokens);
          const skill_traits = skill_semantics(candidate._skill);
          const semantic_match =
            semantic_presentation_match({
              _request: request_traits,
              _skill: skill_traits,
            });
          const ambiguous_card_grouping_penalty =
            request_traits._card_like &&
            !request_traits._grouped &&
            skill_traits._grouped &&
            token_sets_overlap(alias_tokens, ["card", "cards"])
              ? 650
              : 0;
          return {
            ...candidate,
            _matched_alias: concept_match || direct_match ? alias : semantic_match._alias ?? alias,
            _matched_terms: concept_match || direct_match ? alias_tokens : presentation_tokens(semantic_match._alias ?? alias),
            _matched: direct_match || concept_match || semantic_match._matched,
            _score:
              (concept_match ? 1000 : 0) +
              (direct_match ? 100 : 0) +
              semantic_match._score +
              alias_tokens.length * 10 +
              (Number(candidate._skill._match?._priority) || 0) -
              ambiguous_card_grouping_penalty,
          };
        })
      )
      .filter((candidate) => candidate._matched);

  matches.sort((left, right) => right._score - left._score);
  const selected = matches[0];
  if (!selected) {
    const requested =
      concept ??
      presentation_tokens(input._message)
        .filter((term) => !["show", "display", "render", "present", "switch", "change", "replace", "use"].includes(term))
        .slice(0, 4)
        .join(" ");
    const close_candidates =
      presentation_candidates
        .map((candidate) => {
          const alias_tokens =
            presentation_tokens(candidate._aliases.join(" "));
          const overlap =
            concept_tokens.filter((term) => alias_tokens.includes(term));
          return {
            _type: candidate._type,
            _skill_id: candidate._skill_id,
            _aliases: candidate._aliases.slice(0, 8),
            _matched_terms: overlap,
            _rejection_reason: overlap.length > 0 ? "alias_not_exact" : "no_declared_alias_match",
          };
        })
        .slice(0, 8);
    return {
      _ok: false,
      _code: "E_XVIBE_PRIMARY_PRESENTATION_UNSUPPORTED",
      _message: "No compatible runtime component was discovered for the requested collection presentation.",
      _details: {
        _requested_concept: requested,
        _available_presentation_component_types:
          presentation_candidates.map((candidate) => candidate._type).sort(),
        _close_candidates: close_candidates,
        _runtime_presentation_skills_empty: presentation_candidates.length === 0,
        _runtime_skill_sources_checked:
          runtime_skill_payloads(input._runtime_skills).map((payload) => payload._source),
      },
    };
  }
  return {
    _ok: true,
    _type: selected._type,
    _skill_id: selected._skill_id,
    _skill: selected._skill,
    _requested: concept ?? selected._matched_alias,
    _matched_alias: selected._matched_alias,
    _matched_terms: selected._matched_terms,
    _source: selected._source,
  };
}

function component_category(skill: Record<string, any>): string | undefined {
  return read_string(skill._category)?.toLowerCase();
}

function is_collection_presentation_category(category: string | undefined): boolean {
  return category === "collection-presentation";
}

function is_complementary_component_skill(skill: Record<string, any>): boolean {
  const category = component_category(skill);
  if (is_collection_presentation_category(category) && skill_supports_collection_binding(skill)) return true;
  const metadata_text = skill_metadata_text(skill);
  return (
    metadata_text.includes("complement") ||
    metadata_text.includes("summary") ||
    metadata_text.includes("metric") ||
    metadata_text.includes("aggregate") ||
    metadata_text.includes("data-summary") ||
    metadata_text.includes("visualization")
  );
}

function requested_component_alias_matches(input: {
  _message: string;
  _aliases: string[];
  _concept?: string;
}): Array<{ _alias: string; _tokens: string[]; _score: number }> {
  const message_tokens = presentation_tokens(input._message);
  const concept_tokens = presentation_tokens(input._concept ?? "");
  return input._aliases
    .map((alias) => {
      const alias_tokens = presentation_tokens(alias);
      const direct_match = token_sequence_includes(message_tokens, alias_tokens);
      const concept_match =
        concept_tokens.length > 0 &&
        token_sequence_includes(concept_tokens, alias_tokens);
      const direct_score_allowed = concept_tokens.length === 0;
      return {
        _alias: alias,
        _tokens: alias_tokens,
        _score:
          (concept_match ? 1000 : 0) +
          (direct_score_allowed && direct_match ? 100 : 0) +
          ((concept_match || (direct_score_allowed && direct_match)) ? alias_tokens.length * 10 : 0),
      };
    })
    .filter((match) => match._score > 0);
}

function complementary_collection_binding_fields(skill: Record<string, any>): string[] {
  const grouped = collect_binding_group_fields(skill, "_collection");
  if (grouped.length > 0) {
    return grouped.filter((field) => ["_data_source", "_items", "_records", "_rows", "_source", "_collection"].includes(field));
  }
  const declared = new Set([
    ...field_keys_from_object(skill._fields),
    ...field_keys_from_object(skill._properties),
    ...field_keys_from_object(skill._schema),
    ...Array.from(collect_binding_field_keys(skill._bindings)),
  ]);
  return ["_data_source", "_items", "_records", "_rows", "_source", "_collection"]
    .filter((field) => declared.has(field));
}

function complementary_metric_binding_fields(skill: Record<string, any>): string[] {
  const grouped = collect_binding_group_fields(skill, "_metrics");
  if (grouped.length > 0) return grouped.filter((field) => field.startsWith("_"));
  const declared = new Set([
    ...field_keys_from_object(skill._fields),
    ...field_keys_from_object(skill._properties),
    ...field_keys_from_object(skill._schema),
    ...Array.from(collect_binding_field_keys(skill._bindings)),
  ]);
  return ["_items", "_metrics", "_stats"].filter((field) => declared.has(field));
}

function build_complementary_component_candidates(input: {
  _runtime_skills: unknown;
  _runtime_xui_types: Set<string>;
}): Array<{
  _type: string;
  _skill_id: string;
  _skill: Record<string, any>;
  _aliases: string[];
  _source: string;
  _category?: string;
  _collection_fields: string[];
  _metric_fields: string[];
  _roles: ComponentDiscoveryRole[];
}> {
  const candidates: Array<{
    _type: string;
    _skill_id: string;
    _skill: Record<string, any>;
    _aliases: string[];
    _source: string;
    _category?: string;
    _collection_fields: string[];
    _metric_fields: string[];
    _roles: ComponentDiscoveryRole[];
  }> = [];
  const seen = new Set<string>();
  for (const payload of runtime_skill_payloads(input._runtime_skills)) {
    for (const skill of collect_object_skill_records(payload._payload)) {
      const types =
        skill_declared_xui_types(skill)
          .filter((type) => input._runtime_xui_types.has(type));
      if (types.length === 0) continue;
      if (!is_complementary_component_skill(skill)) continue;
      const roles = component_roles_for_skill(skill)
        .filter((role) => role !== "primary-collection-presentation");
      const collection_fields = complementary_collection_binding_fields(skill);
      const metric_fields = complementary_metric_binding_fields(skill);
      if (collection_fields.length === 0) continue;
      if (roles.includes("data-summary") && metric_fields.length === 0) continue;
      if (roles.length === 0) continue;
      const type = types[0];
      const skill_id = read_string(skill._id) ?? type;
      const key = `${type}:${skill_id}:${payload._source}`;
      if (seen.has(key)) continue;
      seen.add(key);
      candidates.push({
        _type: type,
        _skill_id: skill_id,
        _skill: skill,
        _aliases: presentation_aliases_for_skill(skill, type),
        _source: payload._source === "runtime-context" ? "runtime-skill" : payload._source,
        _category: component_category(skill),
        _collection_fields: collection_fields,
        _metric_fields: metric_fields,
        _roles: roles,
      });
    }
  }
  return candidates;
}

function resolve_complementary_component(input: {
  _message: string;
  _runtime_skills: unknown;
  _runtime_xui_types: Set<string>;
}): {
  _ok: true;
  _type: string;
  _skill_id: string;
  _skill: Record<string, any>;
  _requested: string;
  _matched_alias: string;
  _source: string;
  _category?: string;
  _collection_fields: string[];
  _metric_fields: string[];
  _role: ComponentDiscoveryRole;
} | {
  _ok: false;
  _code: string;
  _message: string;
  _details: Record<string, any>;
} {
  const candidates =
    build_complementary_component_candidates({
      _runtime_skills: input._runtime_skills,
      _runtime_xui_types: input._runtime_xui_types,
    });
  const concept = extract_requested_complementary_concept(input._message);
  const request_traits = request_semantics(concept ?? input._message);
  const matches =
    candidates
      .flatMap((candidate) =>
        requested_component_alias_matches({
          _message: input._message,
          _aliases: candidate._aliases,
          _concept: concept,
        }).map((match) => ({
          ...candidate,
          _matched_alias: match._alias,
          _role:
            request_traits._summary && candidate._roles.includes("data-summary")
              ? "data-summary" as ComponentDiscoveryRole
              : candidate._roles.includes("secondary-collection-visualization")
                ? "secondary-collection-visualization" as ComponentDiscoveryRole
                : candidate._roles[0],
          _score:
            match._score +
            (request_traits._summary && candidate._roles.includes("data-summary") ? 500 : 0) +
            (!request_traits._summary && candidate._roles.includes("secondary-collection-visualization") ? 240 : 0) +
            (Number(candidate._skill._match?._priority) || 0),
        }))
      )
      .concat(
        candidates
          .map((candidate) => {
            const semantic_match =
              semantic_presentation_match({
                _request: request_traits,
                _skill: skill_semantics(candidate._skill),
              });
            const summary_match =
              request_traits._summary && candidate._roles.includes("data-summary");
            const matched = semantic_match._matched || summary_match;
            return {
              ...candidate,
              _matched_alias: semantic_match._alias ?? (summary_match ? "summary" : candidate._aliases[0] ?? candidate._type),
              _role:
                summary_match
                  ? "data-summary" as ComponentDiscoveryRole
                  : candidate._roles.includes("secondary-collection-visualization")
                    ? "secondary-collection-visualization" as ComponentDiscoveryRole
                    : candidate._roles[0],
              _score:
                matched
                  ? semantic_match._score + (summary_match ? 700 : 0) + (Number(candidate._skill._match?._priority) || 0)
                  : 0,
            };
          })
          .filter((candidate) => candidate._score > 0),
      )
      .sort((left, right) => right._score - left._score);
  const selected = matches[0];
  if (!selected) {
    return {
      _ok: false,
      _code: "E_XVIBE_COMPLEMENTARY_COMPONENT_UNSUPPORTED",
      _message: "No compatible runtime component was discovered for the requested primary experience addition.",
      _details: {
        _available_complementary_component_types:
          candidates.map((candidate) => candidate._type).sort(),
        _runtime_complementary_skills_empty: candidates.length === 0,
        _runtime_skill_sources_checked:
          runtime_skill_payloads(input._runtime_skills).map((payload) => payload._source),
      },
    };
  }
  return {
    _ok: true,
    _type: selected._type,
    _skill_id: selected._skill_id,
    _skill: selected._skill,
    _requested: selected._matched_alias,
    _matched_alias: selected._matched_alias,
    _source: selected._source,
    _category: selected._category,
    _collection_fields: selected._collection_fields,
    _metric_fields: selected._metric_fields,
    _role: selected._role,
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
  if (value._id === id) return value as Record<string, any>;
  for (const child of Object.values(value)) {
    const found = find_node_by_id(child, id, seen);
    if (found) return found;
  }
  return undefined;
}

function find_collection_surface(primary: Record<string, any>): Record<string, any> | undefined {
  const explicit =
    find_node_by_id(primary, "starter-adaptation-primary-table");
  if (explicit) return explicit;
  const visit = (value: unknown): Record<string, any> | undefined => {
    if (!_xu.is_plain_object(value)) return undefined;
    const type = read_string(value._type);
    if (
      type &&
      (type === "table" || read_string(value._data_source) || read_string(value._xvibe_source_view_id))
    ) {
      return value as Record<string, any>;
    }
    const children = Array.isArray(value._children) ? value._children : [];
    for (const child of children) {
      const found = visit(child);
      if (found) return found;
    }
    return undefined;
  };
  return visit(primary);
}

function find_node_location_by_id(
  value: unknown,
  id: string,
  parent?: Record<string, any>,
  children?: unknown[],
  index?: number,
  seen = new Set<unknown>(),
): {
  _node: Record<string, any>;
  _parent?: Record<string, any>;
  _children?: unknown[];
  _index?: number;
} | undefined {
  if (value && typeof value === "object") {
    if (seen.has(value)) return undefined;
    seen.add(value);
  }
  if (Array.isArray(value)) {
    for (let child_index = 0; child_index < value.length; child_index += 1) {
      const found = find_node_location_by_id(value[child_index], id, parent, value, child_index, seen);
      if (found) return found;
    }
    return undefined;
  }
  if (!_xu.is_plain_object(value)) return undefined;
  if (value._id === id) {
    return {
      _node: value as Record<string, any>,
      ...(parent ? { _parent: parent } : {}),
      ...(children ? { _children: children } : {}),
      ...(typeof index === "number" ? { _index: index } : {}),
    };
  }
  for (const child of Object.values(value)) {
    const next_parent = Array.isArray(child) ? value as Record<string, any> : parent;
    const found = find_node_location_by_id(child, id, next_parent, undefined, undefined, seen);
    if (found) return found;
  }
  return undefined;
}

function first_column_key(columns: unknown[], preferred: string[]): string | undefined {
  for (const key of preferred) {
    const found = columns.find((column) =>
      _xu.is_plain_object(column) &&
      (read_string(column._key) === key || read_string(column._id) === key)
    );
    if (found) return key;
  }
  const first = columns.find((column) =>
    _xu.is_plain_object(column) &&
    read_string(column._key) &&
    read_string(column._key) !== "_actions"
  );
  return _xu.is_plain_object(first) ? read_string(first._key) : undefined;
}

function table_actions(table: Record<string, any>): unknown[] {
  const actions: unknown[] = [];
  if (Array.isArray(table._actions)) actions.push(...table._actions);
  if (Array.isArray(table._columns)) {
    for (const column of table._columns) {
      if (!_xu.is_plain_object(column)) continue;
      if (Array.isArray(column._actions)) actions.push(...column._actions);
      if (Array.isArray(column._children)) actions.push(...column._children);
    }
  }
  return actions.filter((item) => _xu.is_plain_object(item)).map((item) => clone_json(item));
}

function column_title_from_key(key: string): string {
  return key
    .replace(/[_-]+/gu, " ")
    .replace(/\b\w/gu, (char) => char.toUpperCase());
}

function columns_from_item_mapping(value: unknown): Record<string, any>[] {
  if (!_xu.is_plain_object(value)) return [];
  const columns: Record<string, any>[] = [];
  const seen = new Set<string>();
  for (const [label, raw] of Object.entries(value)) {
    const mapped = read_string(raw);
    const match = mapped?.match(/^\$row\.([a-z0-9_-]+)$/iu);
    if (!match?.[1]) continue;
    const key = match[1];
    if (seen.has(key)) continue;
    seen.add(key);
    columns.push({
      _key: key,
      _title: label === "_title" ? column_title_from_key(key) : column_title_from_key(label.replace(/^_/u, "")),
    });
  }
  return columns;
}

function skill_has_field(skill: Record<string, any>, field_key: string): boolean {
  const contract = presentation_binding_contract(skill);
  if (
    contract._collection_fields.includes(field_key) ||
    contract._mapping_fields.includes(field_key) ||
    contract._column_fields.includes(field_key) ||
    contract._empty_fields.includes(field_key)
  ) {
    return true;
  }
  return field_keys_from_object(skill._fields).includes(field_key);
}

function skill_default_object(skill: Record<string, any>, type: string): Record<string, any> {
  const defaults =
    _xu.is_plain_object(skill._default_object)
      ? skill._default_object
      : _xu.is_plain_object(skill._design?._palette?._default_object)
        ? skill._design._palette._default_object
        : undefined;
  if (!_xu.is_plain_object(defaults)) return {};
  const copy = clone_json(defaults);
  if (!_xu.is_plain_object(copy)) return {};
  delete copy._id;
  copy._type = type;
  return copy;
}

function set_first_supported_binding_field(input: {
  _target: Record<string, any>;
  _fields: string[];
  _value?: string;
}): void {
  if (!input._value) return;
  for (const field of input._fields) {
    input._target[field] = input._value;
  }
}

function replacement_collection_source(value: Record<string, any>): string | undefined {
  for (const key of ["_data_source", "_items", "_rows", "_records", "_source", "_collection"]) {
    const source = read_string(value[key]);
    if (source) return source;
  }
  return undefined;
}

function normalize_component_id(value: string): string {
  const normalized =
    value
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/gu, "-")
      .replace(/-+/gu, "-")
      .replace(/^-|-$/gu, "");
  return normalized || "component";
}

function title_from_id(value: string): string {
  return value
    .replace(/[_-]+/gu, " ")
    .replace(/\b\w/gu, (char) => char.toUpperCase());
}

function plural_label(value: string): string {
  const label = title_from_id(value);
  if (/s$/iu.test(label)) return label;
  if (/y$/iu.test(label)) return `${label.slice(0, -1)}ies`;
  return `${label}s`;
}

type RuntimeViewReference = {
  _id: string;
  _title?: string;
  _source: string;
};

function add_runtime_view_reference(
  target: Map<string, RuntimeViewReference>,
  value: unknown,
  source: string,
): void {
  if (!_xu.is_plain_object(value)) {
    const id = read_string(value);
    if (id && !target.has(id)) target.set(id, { _id: id, _source: source });
    return;
  }
  const id =
    read_string(value._id) ??
    read_string(value._view_id) ??
    read_string(value.id) ??
    read_string(value.view_id);
  if (!id || target.has(id)) return;
  target.set(id, {
    _id: id,
    ...(read_string(value._title) ? { _title: read_string(value._title) } : {}),
    _source: source,
  });
}

function collect_runtime_view_references(input: {
  _runtime_assets?: unknown;
  _current_view?: unknown;
}): RuntimeViewReference[] {
  const refs = new Map<string, RuntimeViewReference>();
  const assets =
    _xu.is_plain_object(input._runtime_assets)
      ? input._runtime_assets as Record<string, any>
      : {};
  if (Array.isArray(assets._views)) {
    for (const view of assets._views) add_runtime_view_reference(refs, view, "runtime-assets._views");
  }
  if (_xu.is_plain_object(assets._app) && Array.isArray(assets._app._view_ids)) {
    for (const view_id of assets._app._view_ids) add_runtime_view_reference(refs, view_id, "runtime-assets._app._view_ids");
  }
  const referenced_views =
    Array.isArray(assets._referenced_views)
      ? assets._referenced_views
      : Array.isArray(assets._loaded_views)
        ? assets._loaded_views
        : [];
  for (const ref of referenced_views) {
    if (!_xu.is_plain_object(ref)) continue;
    const view =
      _xu.is_plain_object(ref._view)
        ? ref._view as Record<string, any>
        : {};
    add_runtime_view_reference(refs, {
      _id: read_string(ref._view_id) ?? read_string(view._id),
      _title: read_string(view._title) ?? read_string(view._text),
    }, "runtime-assets._referenced_views");
  }
  if (_xu.is_plain_object(input._current_view)) {
    add_runtime_view_reference(refs, input._current_view, "runtime-context._current_view");
  }
  return Array.from(refs.values());
}

function view_reference_aliases(view: RuntimeViewReference): string[] {
  const values = [
    view._id,
    view._title,
    view._id.replace(/[-_]+/gu, " "),
    view._id.replace(/_/gu, "-"),
    view._id.replace(/-/gu, "_"),
  ];
  const aliases = new Set<string>();
  for (const raw of values) {
    const value = read_string(raw);
    if (!value) continue;
    aliases.add(normalize_prompt(value));
    const without_suffix = normalize_prompt(value)
      .replace(/\b(?:view|screen|page)\b/gu, " ")
      .replace(/\s+/gu, " ")
      .trim();
    if (without_suffix) aliases.add(without_suffix);
  }
  return Array.from(aliases).filter((alias) => alias.length > 0);
}

function resolve_runtime_view_reference(input: {
  _message: string;
  _views: RuntimeViewReference[];
  _exclude_view_id?: string;
}): {
  _ok: true;
  _view: RuntimeViewReference;
  _matched_alias: string;
} | {
  _ok: false;
  _code: string;
  _message: string;
  _details: Record<string, any>;
} {
  const prompt = normalize_prompt(input._message);
  const matches =
    input._views
      .filter((view) => view._id !== input._exclude_view_id)
      .flatMap((view) =>
        view_reference_aliases(view).map((alias) => ({
          _view: view,
          _alias: alias,
          _matched: new RegExp(`\\b${alias.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}\\b`, "u").test(prompt),
          _score: alias.split(/\s+/u).length * 10 + alias.length,
        }))
      )
      .filter((match) => match._matched)
      .sort((left, right) => right._score - left._score);
  const selected = matches[0];
  if (!selected) {
    return {
      _ok: false,
      _code: "E_XVIBE_VIEW_REFERENCE_NOT_FOUND",
      _message: "The requested source view could not be resolved from the current app views.",
      _details: {
        _available_view_ids: input._views.map((view) => view._id).sort(),
      },
    };
  }
  return {
    _ok: true,
    _view: selected._view,
    _matched_alias: selected._alias,
  };
}

function resolve_embed_host_view_id(input: {
  _message: string;
  _current_view_id?: string;
  _views: RuntimeViewReference[];
}): string | undefined {
  const prompt = normalize_prompt(input._message);
  const available = new Set(input._views.map((view) => view._id));
  if (/\bmain\b/u.test(prompt) && available.has("main")) return "main";
  if (/\b(?:current|here)\b/u.test(prompt) && input._current_view_id) return input._current_view_id;
  if (input._current_view_id) return input._current_view_id;
  return available.has("main") ? "main" : input._views[0]?._id;
}

function find_existing_xvm_view_reference(value: unknown, view_id: string): Record<string, any> | undefined {
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = find_existing_xvm_view_reference(item, view_id);
      if (found) return found;
    }
    return undefined;
  }
  if (!_xu.is_plain_object(value)) return undefined;
  if (value._type === "xvm-view" && read_string(value._view_id) === view_id) {
    return value as Record<string, any>;
  }
  for (const child of Object.values(value)) {
    const found = find_existing_xvm_view_reference(child, view_id);
    if (found) return found;
  }
  return undefined;
}

function resolve_view_embed_container(input: {
  _host_view: Record<string, any>;
}): Record<string, any> | undefined {
  for (const id of [
    "starter-adaptation-primary-runtime-view",
    "starter-adaptation-primary-experience",
    "dashboard-main-scroll",
    "dashboard-main-scroll-area",
    "main-content",
    "primary-content",
  ]) {
    const node = find_node_by_id(input._host_view, id);
    if (node && Array.isArray(node._children)) return node;
  }
  return Array.isArray(input._host_view._children)
    ? input._host_view
    : undefined;
}

function placement_from_message(message: string): "above" | "below" {
  const prompt = normalize_prompt(message);
  if (/\bbelow\b/u.test(prompt)) return "below";
  return "above";
}

type PrimaryEntityFieldDescriptor = {
  _field_id: string;
  _label: string;
  _type?: string;
  _options: string[];
};

function field_descriptor_from_unknown(value: unknown): PrimaryEntityFieldDescriptor | undefined {
  if (!_xu.is_plain_object(value)) {
    const name = read_string(value);
    return name ? { _field_id: normalize_component_id(name), _label: name, _options: [] } : undefined;
  }
  const label =
    read_string(value._name) ??
    read_string(value._label) ??
    read_string(value._title) ??
    read_string(value._field_id) ??
    read_string(value._id);
  const field_id =
    read_string(value._field_id) ??
    read_string(value._id) ??
    read_string(value._key) ??
    (label ? normalize_component_id(label).replace(/-/gu, "_") : undefined);
  if (!field_id || !label) return undefined;
  const raw_options =
    Array.isArray(value._options)
      ? value._options
      : Array.isArray(value._enum)
        ? value._enum
        : Array.isArray(value._values)
          ? value._values
          : [];
  return {
    _field_id: field_id,
    _label: label,
    ...(read_string(value._type) ? { _type: read_string(value._type) } : {}),
    _options: raw_options.map((item) => read_string(item)).filter((item): item is string => Boolean(item)),
  };
}

function collect_entity_fields_from_value(
  value: unknown,
  entity_id: string,
  out = new Map<string, PrimaryEntityFieldDescriptor>(),
  seen = new Set<unknown>(),
): Map<string, PrimaryEntityFieldDescriptor> {
  if (value && typeof value === "object") {
    if (seen.has(value)) return out;
    seen.add(value);
  }
  if (Array.isArray(value)) {
    for (const item of value) collect_entity_fields_from_value(item, entity_id, out, seen);
    return out;
  }
  if (!_xu.is_plain_object(value)) return out;
  const current_entity_id =
    read_string(value._entity_id) ??
    read_string(value._entity) ??
    read_string(value._id) ??
    read_string(value._name);
  if (
    current_entity_id &&
    normalize_component_id(current_entity_id) === normalize_component_id(entity_id) &&
    Array.isArray(value._fields)
  ) {
    for (const field of value._fields) {
      const descriptor = field_descriptor_from_unknown(field);
      if (descriptor && !out.has(descriptor._field_id)) {
        out.set(descriptor._field_id, descriptor);
      }
    }
  }
  for (const child of Object.values(value)) {
    collect_entity_fields_from_value(child, entity_id, out, seen);
  }
  return out;
}

function collect_surface_fields(surface: Record<string, any>): PrimaryEntityFieldDescriptor[] {
  const fields = new Map<string, PrimaryEntityFieldDescriptor>();
  const columns =
    Array.isArray(surface._columns)
      ? surface._columns
      : columns_from_item_mapping(surface._item);
  if (Array.isArray(columns)) {
    for (const column of columns) {
      if (!_xu.is_plain_object(column)) continue;
      const key = read_string(column._key) ?? read_string(column._id);
      if (!key || key === "_actions") continue;
      fields.set(key, {
        _field_id: key,
        _label: read_string(column._title) ?? read_string(column._label) ?? title_from_id(key),
        _options: [],
      });
    }
  }
  return Array.from(fields.values());
}

function collect_primary_entity_fields(input: {
  _entity_id?: string;
  _surface: Record<string, any>;
  _runtime_assets?: unknown;
  _project_memory?: unknown;
}): PrimaryEntityFieldDescriptor[] {
  const entity_id = input._entity_id;
  const entity_fields: PrimaryEntityFieldDescriptor[] = [];
  if (entity_id) {
    for (const field of collect_entity_fields_from_value(input._runtime_assets, entity_id).values()) {
      if (!entity_fields.some((candidate) => candidate._field_id === field._field_id)) {
        entity_fields.push(field);
      }
    }
    for (const field of collect_entity_fields_from_value(input._project_memory, entity_id).values()) {
      if (!entity_fields.some((candidate) => candidate._field_id === field._field_id)) {
        entity_fields.push(field);
      }
    }
  }
  for (const field of collect_surface_fields(input._surface)) {
    if (!entity_fields.some((candidate) => candidate._field_id === field._field_id)) {
      entity_fields.push(field);
    }
  }
  return entity_fields;
}

function field_tokens(field: PrimaryEntityFieldDescriptor): string[] {
  return Array.from(new Set([
    ...presentation_tokens(field._field_id),
    ...presentation_tokens(field._label),
  ]));
}

function field_type_is_temporal(field: PrimaryEntityFieldDescriptor): boolean {
  const type = field._type?.toLowerCase() ?? "";
  return /\b(?:date|datetime|time|timestamp)\b/u.test(type);
}

function field_name_is_temporal(field: PrimaryEntityFieldDescriptor): boolean {
  return field_tokens(field).some((token) =>
    ["date", "time", "timestamp", "created", "updated", "watered"].includes(token) ||
    token_root(token) === "water"
  );
}

function temporal_binding_fields(skill: Record<string, any>): string[] {
  const grouped = [
    ...collect_binding_group_fields(skill, "_temporal"),
    ...collect_binding_group_fields(skill, "_timeline"),
    ...collect_binding_group_fields(skill, "_date"),
    ...collect_binding_group_fields(skill, "_time"),
  ];
  const declared = new Set([
    ...field_keys_from_object(skill._fields),
    ...field_keys_from_object(skill._properties),
    ...field_keys_from_object(skill._schema),
    ...Array.from(collect_binding_field_keys(skill._bindings)),
    ...grouped,
  ]);
  return [
    "_date_field",
    "_time_field",
    "_timestamp_field",
    "_start_field",
    "_end_field",
    "_date",
    "_time",
    "_timestamp",
  ].filter((field) => declared.has(field));
}

function grouping_binding_fields(skill: Record<string, any>): string[] {
  const grouped = [
    ...collect_binding_group_fields(skill, "_grouping"),
    ...collect_binding_group_fields(skill, "_groups"),
    ...collect_binding_group_fields(skill, "_columns"),
  ];
  const declared = new Set([
    ...field_keys_from_object(skill._fields),
    ...field_keys_from_object(skill._properties),
    ...field_keys_from_object(skill._schema),
    ...Array.from(collect_binding_field_keys(skill._bindings)),
    ...grouped,
  ]);
  return [
    "_group_by",
    "_group_field",
    "_column_field",
    "_lane_field",
    "_status_field",
  ].filter((field) => declared.has(field));
}

function requested_group_field_name(message: string): string | undefined {
  const prompt = normalize_prompt(message);
  const match =
    prompt.match(/\b(?:group(?:ed)?|cards?)\b[\s\S]*?\bby\s+([a-z0-9_-]+)\b/u);
  return match?.[1];
}

function resolve_grouping_field(input: {
  _message: string;
  _fields: PrimaryEntityFieldDescriptor[];
}): PrimaryEntityFieldDescriptor | undefined {
  const requested = requested_group_field_name(input._message);
  if (requested) {
    const requested_tokens = presentation_tokens(requested);
    const exact =
      input._fields.find((field) =>
        normalize_component_id(field._field_id) === normalize_component_id(requested) ||
        token_sets_overlap(field_tokens(field), requested_tokens)
      );
    if (exact) return exact;
  }
  return input._fields.find((field) =>
    normalize_component_id(field._field_id) === "status" ||
    normalize_component_id(field._label) === "status" ||
    field_tokens(field).includes("status")
  ) ??
    input._fields.find((field) => field._options.length > 0);
}

function resolve_temporal_field(input: {
  _message: string;
  _fields: PrimaryEntityFieldDescriptor[];
}): PrimaryEntityFieldDescriptor | undefined {
  const message_tokens = presentation_tokens(input._message);
  const scored =
    input._fields
      .map((field) => {
        const tokens = field_tokens(field);
        const temporal = field_type_is_temporal(field) || field_name_is_temporal(field);
        if (!temporal) return { _field: field, _score: 0 };
        const overlap_score =
          tokens.reduce((score, token) =>
            token_sets_overlap([token], message_tokens) ? score + 30 : score,
          0);
        const watering_score =
          message_tokens.some((token) => token_root(token) === "water") &&
          tokens.some((token) => token_root(token) === "water")
            ? 140
            : 0;
        const generic_date_penalty =
          tokens.length === 1 && tokens[0] === "date" ? -10 : 0;
        return {
          _field: field,
          _score:
            100 +
            (field_type_is_temporal(field) ? 40 : 0) +
            overlap_score +
            watering_score +
            generic_date_penalty,
        };
      })
      .filter((item) => item._score > 0)
      .sort((left, right) => right._score - left._score);
  return scored[0]?._field;
}

function option_tokens(value: string): string[] {
  return presentation_tokens(value);
}

function token_list_includes_fuzzy(haystack: string[], token: string): boolean {
  if (haystack.includes(token)) return true;
  if (token.endsWith("s") && haystack.includes(token.slice(0, -1))) return true;
  return haystack.some((candidate) => candidate.endsWith("s") && candidate.slice(0, -1) === token);
}

function resolve_filtered_count_metric(input: {
  _message: string;
  _fields: PrimaryEntityFieldDescriptor[];
}): Record<string, any> | undefined {
  const message_tokens = presentation_tokens(input._message);
  for (const field of input._fields) {
    const tokens = field_tokens(field);
    if (tokens.length === 0 || !tokens.every((token) => token_list_includes_fuzzy(message_tokens, token))) {
      continue;
    }
    const type = field._type?.toLowerCase();
    if (type === "boolean" || type === "bool") {
      const title = title_from_id(field._field_id);
      return {
        _id: normalize_component_id(title),
        _title: title,
        _aggregate: "count",
        _filter: {
          _field: field._field_id,
          _operator: "eq",
          _value: true,
        },
      };
    }
    for (const option of field._options) {
      const tokens_for_option = option_tokens(option);
      if (tokens_for_option.length > 0 && tokens_for_option.every((token) => token_list_includes_fuzzy(message_tokens, token))) {
        const title = title_from_id(`${field._label} ${option}`);
        return {
          _id: normalize_component_id(title),
          _title: title,
          _aggregate: "count",
          _filter: {
            _field: field._field_id,
            _operator: "eq",
            _value: option,
          },
        };
      }
    }
  }
  return undefined;
}

function requested_summary_metrics(input: {
  _message: string;
  _entity_id?: string;
  _fields: PrimaryEntityFieldDescriptor[];
}): {
  _ok: true;
  _items: Record<string, any>[];
  _warnings: string[];
} | {
  _ok: false;
  _code: string;
  _message: string;
  _details: Record<string, any>;
} {
  const prompt = normalize_prompt(input._message);
  const items: Record<string, any>[] = [];
  const warnings: string[] = [];
  const entity_label =
    input._entity_id ? plural_label(input._entity_id) : "Records";
  const asks_filtered_count =
    /\bhow\s+many\b/u.test(prompt) &&
    !/\b(?:total|totals)\b/u.test(prompt);
  const field_specific_request =
    asks_filtered_count || /\b(?:need|needs|needing|with|where|status|overdue)\b/u.test(prompt);
  if (
    /\b(?:total|totals|count)\b/u.test(prompt) ||
    (!field_specific_request && /\b(?:summary|stats|statistics|metrics|kpi|counters?)\b/u.test(prompt))
  ) {
    items.push({
      _id: normalize_component_id(`total-${entity_label}`),
      _title: `Total ${entity_label}`,
      _aggregate: "count",
    });
  }
  if (field_specific_request) {
    const filtered = resolve_filtered_count_metric({
      _message: input._message,
      _fields: input._fields,
    });
    if (filtered) {
      if (!items.some((item) => item._id === filtered._id)) items.push(filtered);
    } else if (asks_filtered_count || items.length === 0) {
      return {
        _ok: false,
        _code: "E_XVIBE_COMPLEMENTARY_METRIC_UNRESOLVED",
        _message: "The requested summary needs a field or value that is not present on the current entity.",
        _details: {
          _requested: input._message,
          _available_fields: input._fields.map((field) => ({
            _field_id: field._field_id,
            _label: field._label,
            ...(field._type ? { _type: field._type } : {}),
            ...(field._options.length > 0 ? { _options: field._options } : {}),
          })),
        },
      };
    } else {
      warnings.push("E_XVIBE_COMPLEMENTARY_METRIC_PARTIAL");
    }
  }
  if (items.length === 0) {
    return {
      _ok: false,
      _code: "E_XVIBE_COMPLEMENTARY_METRIC_MISSING",
      _message: "No supported summary metric could be derived from the request.",
      _details: { _requested: input._message },
    };
  }
  return { _ok: true, _items: items, _warnings: warnings };
}

function primary_experience_processor_result_summary(input: {
  _matched: boolean;
  _intent?: XVibeIntentResult | null;
  _ok?: boolean;
  _error_code?: string;
}): Record<string, any> {
  const intent = input._intent ?? undefined;
  const plan: Record<string, any> | undefined =
    intent && _xu.is_plain_object(intent._artifact_request)
      ? intent._artifact_request as Record<string, any>
      : undefined;
  const actions = intent && Array.isArray(intent._actions) ? intent._actions : [];
  const steps = plan && Array.isArray(plan._steps) ? plan._steps : [];
  return {
    _matched: input._matched,
    _message_type: intent?._message_type,
    _execution_level: intent?._execution_level,
    _should_mutate: intent?._should_mutate,
    _has_plan: plan?._type === "mutation-plan",
    _plan_type: read_string(plan?._type),
    _step_count: steps.length,
    _action_count: actions.length,
    _ok: input._ok,
    ...(input._error_code ? { _error_code: input._error_code } : {}),
  };
}

function unsupported_primary_presentation_mutation_plan(input: {
  _code: string;
  _message: string;
  _details?: Record<string, any>;
}): Record<string, any> {
  return {
    _type: "mutation-plan",
    _title: "Change primary collection presentation",
    _goal: "Replace the current primary collection presentation while preserving bindings, layout, and actions.",
    _summary: input._message,
    _steps: [
      {
        _id: "replace-primary-collection-presentation",
        _title: "Replace primary collection presentation",
        _status: "unsupported",
        _resolution_state: "genuinely-unsupported",
        _reason: input._code,
        _unsupported_reason: input._code,
        _validation_error: {
          _code: input._code,
          _message: input._message,
          ...(input._details ? { _details: input._details } : {}),
        },
      },
    ],
    _estimated_mutations: 1,
    _executable_steps: 0,
    _unsupported_steps: 1,
    _can_apply: false,
    _status: "planned",
    _primary_experience_presentation_change: {
      _status: "unsupported",
      _code: input._code,
      _message: input._message,
      ...(input._details ? { _details: input._details } : {}),
    },
  };
}

function unsupported_complementary_component_mutation_plan(input: {
  _code: string;
  _message: string;
  _details?: Record<string, any>;
}): Record<string, any> {
  return {
    _type: "mutation-plan",
    _title: "Add primary experience component",
    _goal: "Add a complementary runtime component to the existing primary experience.",
    _summary: input._message,
    _steps: [
      {
        _id: "add-primary-complementary-component",
        _title: "Add primary experience component",
        _status: "unsupported",
        _resolution_state: "genuinely-unsupported",
        _reason: input._code,
        _unsupported_reason: input._code,
        _validation_error: {
          _code: input._code,
          _message: input._message,
          ...(input._details ? { _details: input._details } : {}),
        },
      },
    ],
    _estimated_mutations: 1,
    _executable_steps: 0,
    _unsupported_steps: 1,
    _can_apply: false,
    _status: "planned",
    _primary_experience_complementary_component: {
      _status: "unsupported",
      _code: input._code,
      _message: input._message,
      ...(input._details ? { _details: input._details } : {}),
    },
  };
}

function unsupported_view_reference_mutation_plan(input: {
  _code: string;
  _message: string;
  _details?: Record<string, any>;
}): Record<string, any> {
  return {
    _type: "mutation-plan",
    _title: "Embed existing view",
    _goal: "Embed an existing app view inside the current host view.",
    _summary: input._message,
    _steps: [
      {
        _id: "embed-existing-view",
        _title: "Embed existing view",
        _status: "unsupported",
        _resolution_state: "genuinely-unsupported",
        _reason: input._code,
        _unsupported_reason: input._code,
        _validation_error: {
          _code: input._code,
          _message: input._message,
          ...(input._details ? { _details: input._details } : {}),
        },
      },
    ],
    _estimated_mutations: 1,
    _executable_steps: 0,
    _unsupported_steps: 1,
    _can_apply: false,
    _status: "planned",
    _view_reference_embedding: {
      _status: "unsupported",
      _code: input._code,
      _message: input._message,
      ...(input._details ? { _details: input._details } : {}),
    },
  };
}

function collection_replacement_object(input: {
  _surface: Record<string, any>;
  _component_type: string;
  _skill: Record<string, any>;
  _message: string;
  _fields: PrimaryEntityFieldDescriptor[];
}): Record<string, any> {
  const table = input._surface;
  const columns =
    Array.isArray(table._columns) && table._columns.some((item) => _xu.is_plain_object(item))
      ? table._columns.filter((item) => _xu.is_plain_object(item)) as Record<string, any>[]
      : columns_from_item_mapping(table._item);
  const data_source =
    read_string(table._data_source) ??
    (read_string(table._entity) ? `${read_string(table._entity)}.records` : undefined);
  const entity_id =
    read_string(table._entity) ?? read_string(table._entity_id);
  const contract =
    presentation_binding_contract(input._skill);
  const replacement: Record<string, any> = {
    ...skill_default_object(input._skill, input._component_type),
    _id: read_string(table._id) ?? "starter-adaptation-primary-collection",
    _type: input._component_type,
    ...(entity_id ? { _entity: entity_id, _entity_id: entity_id } : {}),
    ...(read_string(table._xvibe_source_view_id) ? { _xvibe_source_view_id: read_string(table._xvibe_source_view_id) } : {}),
    ...(read_string(table._xvibe_source_object_id) ? { _xvibe_source_object_id: read_string(table._xvibe_source_object_id) } : {}),
    _xvibe_presentation_source_type: read_string(table._type) ?? "collection",
  };
  set_first_supported_binding_field({
    _target: replacement,
    _fields: contract._collection_fields,
    _value: data_source,
  });
  if (contract._empty_fields.includes("_empty_text") && read_string(table._empty_text)) {
    replacement._empty_text = read_string(table._empty_text);
  }
  if (contract._column_fields.includes("_columns") && columns.length > 0) {
    replacement._columns = clone_json(columns);
  }
  const group_fields = grouping_binding_fields(input._skill);
  if (request_semantics(input._message)._grouped && group_fields.length > 0) {
    const group_field =
      resolve_grouping_field({
        _message: input._message,
        _fields: input._fields,
      });
    if (group_field) {
      for (const field of group_fields) replacement[field] = group_field._field_id;
    }
  }
  const temporal_fields = temporal_binding_fields(input._skill);
  if (request_semantics(input._message)._temporal && temporal_fields.length > 0) {
    const temporal_field =
      resolve_temporal_field({
        _message: input._message,
        _fields: input._fields,
      });
    if (temporal_field) {
      for (const field of temporal_fields) replacement[field] = temporal_field._field_id;
    }
  }
  const title_key = first_column_key(columns, ["name", "title", "label"]);
  const subtitle_key = first_column_key(
    columns.filter((column) => !_xu.is_plain_object(column) || read_string(column._key) !== title_key),
    ["status", "priority", "date", "updated_at", "last_watered_at", "last-watered-at"],
  );
  const actions = table_actions(table);
  const mapping_field =
    contract._mapping_fields.find((field) => field !== "_actions");
  if (mapping_field) {
    replacement[mapping_field] = {
      ...(title_key ? { _title: `$row.${title_key}` } : {}),
      ...(subtitle_key ? { _subtitle: `$row.${subtitle_key}` } : {}),
      _meta: columns
        .map((column) => ({
          _label: read_string(column._label) ?? read_string(column._key) ?? "",
          _value: read_string(column._key) ? `$row.${read_string(column._key)}` : "",
        }))
        .filter((item) => item._label && item._value)
        .slice(0, 6),
      ...(actions.length > 0 ? { _actions: actions } : {}),
    };
  } else if (actions.length > 0) {
    replacement._actions = actions;
  }
  return replacement;
}

function build_primary_presentation_change_plan(input: {
  _app_id: string;
  _env: string;
  _message: string;
  _current_view?: unknown;
  _runtime_skills?: unknown;
  _runtime_assets?: unknown;
  _project_memory?: unknown;
}): {
  _ok: true;
  _mutation_plan: Record<string, any>;
  _operation: Record<string, any>;
  _replacement: Record<string, any>;
  _target_id: string;
  _component_type: string;
  _skill_id: string;
} | {
  _ok: false;
  _code: string;
  _message: string;
  _details?: Record<string, any>;
} {
  if (!_xu.is_plain_object(input._current_view)) {
    return {
      _ok: false,
      _code: "E_XVIBE_PRIMARY_PRESENTATION_VIEW_MISSING",
      _message: "Primary presentation change requires the current main view.",
      _details: { _recoverable: true },
    };
  }
  const primary =
    find_node_by_id(input._current_view, "starter-adaptation-primary-experience");
  if (!primary) {
    return {
      _ok: false,
      _code: "E_XVIBE_PRIMARY_PRESENTATION_PRIMARY_MISSING",
      _message: "Primary presentation change requires an existing primary experience.",
      _details: { _recoverable: true },
    };
  }
  const surface =
    find_collection_surface(primary);
  if (!surface) {
    return {
      _ok: false,
      _code: "E_XVIBE_PRIMARY_PRESENTATION_COLLECTION_MISSING",
      _message: "Primary presentation change could not find the current collection surface.",
      _details: { _recoverable: true },
    };
  }
  const registry =
    collectXuiTypeRegistry({ _runtime_skills: input._runtime_skills });
  const component =
    resolve_collection_presentation_component({
      _message: input._message,
      _runtime_skills: input._runtime_skills,
      _runtime_xui_types: registry._types,
    });
  if (!component._ok) return component;
  const data_source =
    replacement_collection_source(surface) ??
    (read_string(surface._entity) ? `${read_string(surface._entity)}.records` : undefined);
  const entity_id =
    read_string(surface._entity_id) ??
    read_string(surface._entity) ??
    data_source?.split(".")[0];
  const entity_fields =
    collect_primary_entity_fields({
      _entity_id: entity_id,
      _surface: surface,
      _runtime_assets: input._runtime_assets,
      _project_memory: input._project_memory,
    });
  const temporal_fields = temporal_binding_fields(component._skill);
  if (request_semantics(input._message, component._requested)._temporal && temporal_fields.length > 0) {
    const temporal_field =
      resolve_temporal_field({
        _message: input._message,
        _fields: entity_fields,
      });
    if (!temporal_field) {
      return {
        _ok: false,
        _code: "E_XVIBE_PRIMARY_PRESENTATION_TEMPORAL_FIELD_UNRESOLVED",
        _message: "The requested timeline presentation requires a temporal field that is not present on the current entity.",
        _details: {
          _component_type: component._type,
          _requested: component._requested,
          _available_fields: entity_fields.map((field) => ({
            _field_id: field._field_id,
            _label: field._label,
            ...(field._type ? { _type: field._type } : {}),
          })),
          _recoverable: true,
        },
      };
    }
  }
  _xlog.log("[xvibe] primary presentation component resolved", {
    _requested: component._requested,
    _type: component._type,
    _matched_alias: component._matched_alias,
    _source: component._source,
  });
  const replacement =
    collection_replacement_object({
      _surface: surface,
      _component_type: component._type,
      _skill: component._skill,
      _message: input._message,
      _fields: entity_fields,
    });
  const type_issues =
    validateXuiObjectTreeTypes({
      _value: replacement,
      _registry: registry,
      _path: ["$", read_string(replacement._id) ?? "replacement"],
    });
  if (type_issues.length > 0) {
    return {
      _ok: false,
      _code: "E_XVIBE_PRIMARY_PRESENTATION_REPLACEMENT_INVALID",
      _message: "Resolved presentation component is not supported by the current XUI runtime.",
      _details: {
        _unsupported_types: type_issues,
        _component_type: component._type,
      },
    };
  }
  const view_id = read_string((input._current_view as Record<string, any>)._id) ?? "main";
  const target_id = read_string(surface._id);
  if (!target_id) {
    return {
      _ok: false,
      _code: "E_XVIBE_PRIMARY_PRESENTATION_TARGET_MISSING",
      _message: "Primary presentation change requires a stable collection object id.",
      _details: { _recoverable: true },
    };
  }
  const operation = {
    _module: "xvibe",
    _op: "apply-view-edit",
    _params: {
      _app_id: input._app_id,
      _env: input._env,
      _view_id: view_id,
      _target_id: target_id,
      _target_type: read_string(surface._type) ?? "table",
      _edit_action: "replace-object",
      _object_value: replacement,
      _runtime_xui_types: Array.from(registry._types).sort(),
      _primary_experience_presentation_change: true,
    },
  };
  const mutation_plan = {
    _type: "mutation-plan",
    _title: "Change primary collection presentation",
    _goal: "Replace the current primary collection presentation while preserving bindings, layout, and actions.",
    _summary: `Replace the existing collection surface with ${component._type}.`,
    _steps: [
      {
        _id: "replace-primary-collection-presentation",
        _title: "Replace primary collection presentation",
        _status: "planned",
        _resolution_state: "deterministic",
        _primitive: operation,
      },
    ],
    _estimated_mutations: 1,
    _executable_steps: 1,
    _unsupported_steps: 0,
    _can_apply: true,
    _status: "planned",
    _primary_experience_presentation_change: {
      _status: "planned",
      _source_type: read_string(surface._type) ?? "collection",
      _component_type: component._type,
      _skill_id: component._skill_id,
      _requested: component._requested,
      _matched_alias: component._matched_alias,
      _source: component._source,
      _matched_terms: component._matched_terms,
      _target_view_id: view_id,
      _target_object_id: target_id,
      _data_source: replacement_collection_source(replacement),
      _entity_id: read_string(replacement._entity_id) ?? read_string(replacement._entity),
    },
  };
  return {
    _ok: true,
    _mutation_plan: mutation_plan,
    _operation: operation,
    _replacement: replacement,
    _target_id: target_id,
    _component_type: component._type,
    _skill_id: component._skill_id,
  };
}

function build_primary_complementary_component_plan(input: {
  _app_id: string;
  _env: string;
  _message: string;
  _current_view?: unknown;
  _runtime_skills?: unknown;
  _runtime_assets?: unknown;
  _project_memory?: unknown;
}): {
  _ok: true;
  _mutation_plan: Record<string, any>;
  _operation: Record<string, any>;
  _component: Record<string, any>;
  _parent_id: string;
  _sibling_id: string;
  _component_type: string;
  _skill_id: string;
  _warnings: string[];
} | {
  _ok: false;
  _code: string;
  _message: string;
  _details?: Record<string, any>;
} {
  if (!_xu.is_plain_object(input._current_view)) {
    return {
      _ok: false,
      _code: "E_XVIBE_COMPLEMENTARY_VIEW_MISSING",
      _message: "Adding a primary experience component requires the current main view.",
      _details: { _recoverable: true },
    };
  }
  const primary =
    find_node_by_id(input._current_view, "starter-adaptation-primary-experience");
  if (!primary) {
    return {
      _ok: false,
      _code: "E_XVIBE_COMPLEMENTARY_PRIMARY_MISSING",
      _message: "Adding a primary experience component requires an existing primary experience.",
      _details: { _recoverable: true },
    };
  }
  const surface =
    find_collection_surface(primary);
  if (!surface) {
    return {
      _ok: false,
      _code: "E_XVIBE_COMPLEMENTARY_COLLECTION_MISSING",
      _message: "Adding a primary experience component could not find the current collection surface.",
      _details: { _recoverable: true },
    };
  }
  const surface_id = read_string(surface._id);
  if (!surface_id) {
    return {
      _ok: false,
      _code: "E_XVIBE_COMPLEMENTARY_ANCHOR_MISSING",
      _message: "Adding a primary experience component requires a stable collection object id.",
      _details: { _recoverable: true },
    };
  }
  const surface_location =
    find_node_location_by_id(primary, surface_id) ??
    find_node_location_by_id(input._current_view, surface_id);
  const parent = surface_location?._parent;
  const parent_id = read_string(parent?._id);
  if (!parent || !Array.isArray(parent._children) || !parent_id) {
    return {
      _ok: false,
      _code: "E_XVIBE_COMPLEMENTARY_CONTAINER_MISSING",
      _message: "Adding a primary experience component requires a stable parent container for the collection.",
      _details: {
        _collection_object_id: surface_id,
        _recoverable: true,
      },
    };
  }

  const registry =
    collectXuiTypeRegistry({ _runtime_skills: input._runtime_skills });
  const resolved_component =
    resolve_complementary_component({
      _message: input._message,
      _runtime_skills: input._runtime_skills,
      _runtime_xui_types: registry._types,
    });
  if (!resolved_component._ok) return resolved_component;

  const data_source =
    replacement_collection_source(surface) ??
    (read_string(surface._entity) ? `${read_string(surface._entity)}.records` : undefined);
  if (!data_source) {
    return {
      _ok: false,
      _code: "E_XVIBE_COMPLEMENTARY_BINDING_MISSING",
      _message: "Adding a data-bound component requires the current collection data source.",
      _details: {
        _collection_object_id: surface_id,
        _component_type: resolved_component._type,
        _recoverable: true,
      },
    };
  }
  const entity_id =
    read_string(surface._entity_id) ??
    read_string(surface._entity) ??
    data_source.split(".")[0];
  const entity_fields =
    collect_primary_entity_fields({
      _entity_id: entity_id,
      _surface: surface,
      _runtime_assets: input._runtime_assets,
      _project_memory: input._project_memory,
    });

  const component: Record<string, any> = {
    ...skill_default_object(resolved_component._skill, resolved_component._type),
    _id: `starter-adaptation-primary-${normalize_component_id(resolved_component._type)}`,
    _type: resolved_component._type,
    ...(entity_id ? { _entity: entity_id, _entity_id: entity_id } : {}),
    _xvibe_complements_object_id: surface_id,
  };
  set_first_supported_binding_field({
    _target: component,
    _fields: resolved_component._collection_fields,
    _value: data_source,
  });
  let warnings: string[] = [];
  if (resolved_component._role === "data-summary") {
    const metrics =
      requested_summary_metrics({
        _message: input._message,
        _entity_id: entity_id,
        _fields: entity_fields,
      });
    if (!metrics._ok) return metrics;
    const metrics_field = resolved_component._metric_fields[0];
    component[metrics_field] = metrics._items;
    warnings = metrics._warnings;
    if (skill_has_field(resolved_component._skill, "_empty_text")) {
      component._empty_text = "No summary metrics yet.";
    }
    if (skill_has_field(resolved_component._skill, "_min_col_width") && component._min_col_width === undefined) {
      component._min_col_width = 180;
    }
    if (skill_has_field(resolved_component._skill, "_gap") && component._gap === undefined) {
      component._gap = 12;
    }
  } else {
    const columns =
      Array.isArray(surface._columns) && surface._columns.some((item) => _xu.is_plain_object(item))
        ? surface._columns.filter((item) => _xu.is_plain_object(item)) as Record<string, any>[]
        : columns_from_item_mapping(surface._item);
    const contract = presentation_binding_contract(resolved_component._skill);
    if (contract._column_fields.includes("_columns") && columns.length > 0) {
      component._columns = clone_json(columns);
    }
    const title_key = first_column_key(columns, ["name", "title", "label"]);
    const subtitle_key = first_column_key(
      columns.filter((column) => !_xu.is_plain_object(column) || read_string(column._key) !== title_key),
      ["status", "priority", "date", "updated_at", "last_watered_at", "last-watered-at"],
    );
    const mapping_field =
      contract._mapping_fields.find((field) => field !== "_actions");
    if (mapping_field) {
      component[mapping_field] = {
        ...(title_key ? { _title: `$row.${title_key}` } : {}),
        ...(subtitle_key ? { _subtitle: `$row.${subtitle_key}` } : {}),
      };
    }
    const temporal_fields = temporal_binding_fields(resolved_component._skill);
    if (request_semantics(input._message, resolved_component._requested)._temporal && temporal_fields.length > 0) {
      const temporal_field =
        resolve_temporal_field({
          _message: input._message,
          _fields: entity_fields,
        });
      if (!temporal_field) {
        return {
          _ok: false,
          _code: "E_XVIBE_COMPLEMENTARY_TEMPORAL_FIELD_UNRESOLVED",
          _message: "The requested timeline addition requires a temporal field that is not present on the current entity.",
          _details: {
            _component_type: resolved_component._type,
            _requested: resolved_component._requested,
            _available_fields: entity_fields.map((field) => ({
              _field_id: field._field_id,
              _label: field._label,
              ...(field._type ? { _type: field._type } : {}),
            })),
            _recoverable: true,
          },
        };
      }
      for (const field of temporal_fields) component[field] = temporal_field._field_id;
    }
    const group_fields = grouping_binding_fields(resolved_component._skill);
    if (request_semantics(input._message, resolved_component._requested)._grouped && group_fields.length > 0) {
      const group_field =
        resolve_grouping_field({
          _message: input._message,
          _fields: entity_fields,
        });
      if (group_field) {
        for (const field of group_fields) component[field] = group_field._field_id;
      }
    }
    if (skill_has_field(resolved_component._skill, "_empty_text") && component._empty_text === undefined) {
      component._empty_text = "No records yet.";
    }
  }

  const type_issues =
    validateXuiObjectTreeTypes({
      _value: component,
      _registry: registry,
      _path: ["$", read_string(component._id) ?? "component"],
    });
  if (type_issues.length > 0) {
    return {
      _ok: false,
      _code: "E_XVIBE_COMPLEMENTARY_COMPONENT_INVALID",
      _message: "Resolved complementary component is not supported by the current XUI runtime.",
      _details: {
        _unsupported_types: type_issues,
        _component_type: resolved_component._type,
      },
    };
  }

  const placement = placement_from_message(input._message);
  const view_id = read_string((input._current_view as Record<string, any>)._id) ?? "main";
  _xlog.log("[xvibe] complementary component resolved", {
    _requested: resolved_component._requested,
    _type: resolved_component._type,
    _category: resolved_component._category,
    _role: resolved_component._role,
    _placement: placement,
  });
  const operation = {
    _module: "xvibe",
    _op: "apply-view-edit",
    _params: {
      _app_id: input._app_id,
      _env: input._env,
      _view_id: view_id,
      _target_id: parent_id,
      _target_type: read_string(parent._type) ?? "container",
      _edit_action: "add-child",
      _location: placement === "above" ? "before" : "after",
      _anchor_id: surface_id,
      _child: component,
      _runtime_xui_types: Array.from(registry._types).sort(),
      _primary_experience_complementary_component: true,
    },
  };
  _xlog.log("[xvibe] component composition planned", {
    _view_id: view_id,
    _parent_id: parent_id,
    _sibling_id: surface_id,
    _component_type: resolved_component._type,
  });
  const mutation_plan = {
    _type: "mutation-plan",
    _title: "Add primary experience component",
    _goal: "Add a complementary runtime component to the existing primary experience.",
    _summary: `Insert ${resolved_component._type} ${placement} the current collection surface.`,
    _steps: [
      {
        _id: "add-primary-complementary-component",
        _title: "Add primary experience component",
        _status: "planned",
        _resolution_state: "deterministic",
        _primitive: operation,
      },
    ],
    _estimated_mutations: 1,
    _executable_steps: 1,
    _unsupported_steps: 0,
    _can_apply: true,
    _status: "planned",
    _primary_experience_complementary_component: {
      _status: "planned",
      _component_type: resolved_component._type,
      _skill_id: resolved_component._skill_id,
      _category: resolved_component._category,
      _role: resolved_component._role,
      _requested: resolved_component._requested,
      _matched_alias: resolved_component._matched_alias,
      _source: resolved_component._source,
      _target_view_id: view_id,
      _parent_id: parent_id,
      _sibling_id: surface_id,
      _placement: placement,
      _data_source: data_source,
      _entity_id: entity_id,
      ...(warnings.length > 0 ? { _warnings: warnings } : {}),
    },
  };
  return {
    _ok: true,
    _mutation_plan: mutation_plan,
    _operation: operation,
    _component: component,
    _parent_id: parent_id,
    _sibling_id: surface_id,
    _component_type: resolved_component._type,
    _skill_id: resolved_component._skill_id,
    _warnings: warnings,
  };
}

function build_existing_view_embed_plan(input: {
  _app_id: string;
  _env: string;
  _message: string;
  _current_view?: unknown;
  _runtime_assets?: unknown;
  _runtime_skills?: unknown;
  _current_view_id?: string;
}): {
  _ok: true;
  _status: "planned";
  _mutation_plan: Record<string, any>;
  _operation: Record<string, any>;
  _source_view_id: string;
  _host_view_id: string;
  _container_id: string;
} | {
  _ok: true;
  _status: "completed";
  _mutation_plan: Record<string, any>;
  _source_view_id: string;
  _host_view_id: string;
  _container_id: string;
} | {
  _ok: false;
  _code: string;
  _message: string;
  _details?: Record<string, any>;
} {
  if (!_xu.is_plain_object(input._current_view)) {
    return {
      _ok: false,
      _code: "E_XVIBE_VIEW_REFERENCE_HOST_VIEW_MISSING",
      _message: "Embedding an existing view requires the host view JSON.",
      _details: { _recoverable: true },
    };
  }
  const views =
    collect_runtime_view_references({
      _runtime_assets: input._runtime_assets,
      _current_view: input._current_view,
    });
  const current_view_id =
    input._current_view_id ??
    read_string((input._current_view as Record<string, any>)._id);
  const host_view_id =
    resolve_embed_host_view_id({
      _message: input._message,
      _current_view_id: current_view_id,
      _views: views,
    });
  if (!host_view_id) {
    return {
      _ok: false,
      _code: "E_XVIBE_VIEW_REFERENCE_HOST_NOT_FOUND",
      _message: "The requested host view could not be resolved.",
      _details: {
        _available_view_ids: views.map((view) => view._id).sort(),
        _recoverable: true,
      },
    };
  }
  const source =
    resolve_runtime_view_reference({
      _message: input._message,
      _views: views,
      _exclude_view_id: host_view_id,
    });
  if (!source._ok) return source;
  if (host_view_id !== read_string((input._current_view as Record<string, any>)._id)) {
    return {
      _ok: false,
      _code: "E_XVIBE_VIEW_REFERENCE_HOST_VIEW_UNLOADED",
      _message: "The host view must be loaded before an existing view can be embedded.",
      _details: {
        _host_view_id: host_view_id,
        _current_view_id: read_string((input._current_view as Record<string, any>)._id),
        _recoverable: true,
      },
    };
  }
  const container =
    resolve_view_embed_container({
      _host_view: input._current_view as Record<string, any>,
    });
  const container_id = read_string(container?._id);
  if (!container || !container_id) {
    return {
      _ok: false,
      _code: "E_XVIBE_VIEW_REFERENCE_CONTAINER_NOT_FOUND",
      _message: "No safe insertion container was found in the host view.",
      _details: {
        _host_view_id: host_view_id,
        _source_view_id: source._view._id,
        _recoverable: true,
      },
    };
  }
  const existing =
    find_existing_xvm_view_reference(input._current_view, source._view._id);
  if (existing) {
    const completed_plan = {
      _type: "mutation-plan",
      _title: "Embed existing view",
      _goal: "Embed an existing app view inside the current host view.",
      _summary: "The requested view is already embedded.",
      _steps: [],
      _estimated_mutations: 0,
      _executable_steps: 0,
      _unsupported_steps: 0,
      _can_apply: false,
      _status: "completed",
      _view_reference_embedding: {
        _status: "completed",
        _source_view_id: source._view._id,
        _host_view_id: host_view_id,
        _container_id: container_id,
        _existing_object_id: read_string(existing._id),
      },
    };
    return {
      _ok: true,
      _status: "completed",
      _mutation_plan: completed_plan,
      _source_view_id: source._view._id,
      _host_view_id: host_view_id,
      _container_id: container_id,
    };
  }

  const registry =
    collectXuiTypeRegistry({ _runtime_skills: input._runtime_skills });
  const child = {
    _id: `embedded-${normalize_component_id(source._view._id)}-view`,
    _type: "xvm-view",
    _view_id: source._view._id,
    _xvibe_view_reference: true,
  };
  const type_issues =
    validateXuiObjectTreeTypes({
      _value: child,
      _registry: registry,
      _path: ["$", child._id],
    });
  if (type_issues.length > 0) {
    return {
      _ok: false,
      _code: "E_XVIBE_VIEW_REFERENCE_UNSUPPORTED_TYPE",
      _message: "The current XUI runtime does not support xvm-view references.",
      _details: {
        _unsupported_types: type_issues,
        _source_view_id: source._view._id,
        _host_view_id: host_view_id,
      },
    };
  }
  const operation = {
    _module: "xvibe",
    _op: "apply-view-edit",
    _params: {
      _app_id: input._app_id,
      _env: input._env,
      _view_id: host_view_id,
      _target_id: container_id,
      _target_type: read_string(container._type) ?? "container",
      _edit_action: "add-child",
      _location: "bottom",
      _child: child,
      _runtime_xui_types: Array.from(registry._types).sort(),
      _view_reference_embedding: true,
    },
  };
  const mutation_plan = {
    _type: "mutation-plan",
    _title: "Embed existing view",
    _goal: "Embed an existing app view inside the current host view.",
    _summary: `Embed ${source._view._id} in ${host_view_id}.`,
    _steps: [
      {
        _id: "embed-existing-view",
        _title: "Embed existing view",
        _status: "planned",
        _resolution_state: "deterministic",
        _primitive: operation,
      },
    ],
    _estimated_mutations: 1,
    _executable_steps: 1,
    _unsupported_steps: 0,
    _can_apply: true,
    _status: "planned",
    _view_reference_embedding: {
      _status: "planned",
      _source_view_id: source._view._id,
      _host_view_id: host_view_id,
      _container_id: container_id,
      _matched_alias: source._matched_alias,
    },
  };
  _xlog.log("[xvibe] embedded view intent resolved", {
    _source_view_id: source._view._id,
    _host_view_id: host_view_id,
    _container_id: container_id,
  });
  return {
    _ok: true,
    _status: "planned",
    _mutation_plan: mutation_plan,
    _operation: operation,
    _source_view_id: source._view._id,
    _host_view_id: host_view_id,
    _container_id: container_id,
  };
}

export class PrimaryExperienceCompositionProcessor implements XVibeIntentProcessor {
  private diagnostic_reason = "primary_experience_prompt_not_matched";

  async analyze(
    request: XVibeIntentEngineRequest,
  ): Promise<XVibeIntentResult | null> {
    const guide_action = active_guide_primary_experience_action(request);
    const structured_metadata =
      primary_experience_structured_metadata(guide_action);
    const composition_mode =
      requested_component_composition_mode(request._message);
    const presentation_change =
      composition_mode === "replacement" && is_primary_presentation_change_prompt(request._message);
    const existing_view_embed =
      !presentation_change && is_existing_view_embed_prompt(request._message);
    const complementary_component =
      composition_mode === "addition" && !presentation_change && !existing_view_embed && is_primary_complementary_component_prompt(request._message);
    if (!guide_action && !presentation_change && !existing_view_embed && !complementary_component && !is_primary_experience_composition_prompt(request._message)) {
      return this.skip("primary_experience_prompt_not_matched");
    }

    const app_id = read_string(request._runtime_context._app_id);
    const env = read_string(request._runtime_context._env);
    if (!app_id || !env) {
      return this.skip("primary_experience_context_missing");
    }

    const project_memory =
      _xu.is_plain_object(request._runtime_context._project_memory)
        ? request._runtime_context._project_memory as Partial<XVibeProjectMemory>
        : undefined;
    let runtime_assets =
      _xu.is_plain_object(request._runtime_context._runtime_assets)
        ? request._runtime_context._runtime_assets as Partial<XVibeRuntimeAssets>
        : undefined;
    if (!runtime_assets) {
      try {
        runtime_assets =
          await RuntimeContextManager.collectRuntimeAssets({
            _app_id: app_id,
            _env: env,
          });
      } catch (error) {
        _xlog.warn("[xvibe] primary experience runtime asset refresh failed", {
          _app_id: app_id,
          _env: env,
          _error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    const starter =
      normalize_starter_metadata(structured_metadata) ??
      normalize_starter_metadata(runtime_assets?._starter) ??
      normalize_starter_metadata(runtime_assets?._app) ??
      starter_metadata_from_context({
        _project_memory: project_memory,
        _runtime_assets: runtime_assets,
      });
    const target_view_id =
      read_string(structured_metadata?._target_entry_view_id) ??
      read_string(structured_metadata?._target_view_id) ??
      starter?._entry_view_id ??
      "main";
    const current_view =
      _xu.is_plain_object(request._runtime_context._current_view)
        ? request._runtime_context._current_view
        : await load_view({
          _app_id: app_id,
          _env: env,
          _view_id: target_view_id,
        });

    const runtime_skills =
      (request._runtime_context as unknown as Record<string, unknown>)._runtime_skills;
    if (existing_view_embed) {
      const current_view_id =
        read_string((current_view as Record<string, any> | undefined)?._id) ??
        read_string((request._runtime_context as unknown as Record<string, any>)._active_view_id);
      try {
        const embed_plan =
          build_existing_view_embed_plan({
            _app_id: app_id,
            _env: env,
            _message: request._message,
            _current_view: current_view,
            _runtime_assets: runtime_assets,
            _runtime_skills: runtime_skills,
            _current_view_id: current_view_id,
          });
        if (!embed_plan._ok) {
          this.diagnostic_reason = embed_plan._code;
          const unsupported_plan =
            unsupported_view_reference_mutation_plan({
              _code: embed_plan._code,
              _message: embed_plan._message,
              _details: embed_plan._details,
            });
          _xlog.warn("[xvibe] embedded view intent rejected", {
            _app_id: app_id,
            _env: env,
            _code: embed_plan._code,
            _message: embed_plan._message,
            ...(embed_plan._details ? { _details: embed_plan._details } : {}),
          });
          return this.result({
            _message_type: "edit",
            _execution_level: "deterministic",
            _should_mutate: false,
            _confidence: 1,
            _reason: embed_plan._code,
            _artifact_type: "mutation-plan",
            _artifact_request: unsupported_plan,
            _actions: [
              {
                _id: "embed-existing-view",
                _title: "Embed existing view",
                _action_type: "module-op",
                _status: "suggested",
                _requires_approval: true,
                _executable: false,
                _non_executable_reason: embed_plan._code,
                _params: {
                  _app_id: app_id,
                  _env: env,
                },
                _confidence: 1,
                _reason: embed_plan._code,
              },
            ],
            _warnings: [embed_plan._code],
          });
        }
        if (embed_plan._status === "completed") {
          this.diagnostic_reason = "view_reference_already_embedded";
          return this.result({
            _message_type: "edit",
            _execution_level: "deterministic",
            _should_mutate: false,
            _confidence: 1,
            _reason: "view_reference_already_embedded",
            _artifact_type: "mutation-plan",
            _artifact_request: embed_plan._mutation_plan,
            _actions: [],
            _warnings: [],
          });
        }
        this.diagnostic_reason = "view_reference_embed_matched";
        return this.result({
          _message_type: "edit",
          _execution_level: "deterministic",
          _should_mutate: true,
          _confidence: 1,
          _reason: "deterministic_view_reference_embed",
          _artifact_type: "mutation-plan",
          _artifact_request: embed_plan._mutation_plan,
          _actions: [
            {
              _id: "embed-existing-view",
              _title: "Embed existing view",
              _action_type: "module-op",
              _status: "suggested",
              _requires_approval: true,
              _executable: true,
              _params: {
                _app_id: app_id,
                _env: env,
              },
              _execution_payload: {
                _module: "xvibe",
                _op: "apply-mutation-plan",
                _params: {
                  _app_id: app_id,
                  _env: env,
                  _plan: embed_plan._mutation_plan,
                },
              },
              _confidence: 1,
              _reason: "deterministic_view_reference_embed",
            },
          ],
          _warnings: [],
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.diagnostic_reason = "E_XVIBE_VIEW_REFERENCE_INTERNAL";
        _xlog.error("[xvibe] embedded view intent failed", {
          _app_id: app_id,
          _env: env,
          _error: message,
        });
        return this.result({
          _message_type: "edit",
          _execution_level: "deterministic",
          _should_mutate: false,
          _confidence: 1,
          _reason: "E_XVIBE_VIEW_REFERENCE_INTERNAL",
          _artifact_type: "mutation-plan",
          _artifact_request: unsupported_view_reference_mutation_plan({
            _code: "E_XVIBE_VIEW_REFERENCE_INTERNAL",
            _message: "Embedding an existing view failed before producing a mutation plan.",
            _details: { _error: message },
          }),
          _actions: [],
          _warnings: ["E_XVIBE_VIEW_REFERENCE_INTERNAL"],
        });
      }
    }
    if (complementary_component) {
      try {
        const component_plan =
          build_primary_complementary_component_plan({
            _app_id: app_id,
            _env: env,
            _message: request._message,
            _current_view: current_view,
            _runtime_skills: runtime_skills,
            _runtime_assets: runtime_assets,
            _project_memory: project_memory,
          });
        if (!component_plan._ok) {
          this.diagnostic_reason = component_plan._code;
          const unsupported_plan =
            unsupported_complementary_component_mutation_plan({
              _code: component_plan._code,
              _message: component_plan._message,
              _details: component_plan._details,
            });
          _xlog.warn("[xvibe] primary complementary component rejected", {
            _app_id: app_id,
            _env: env,
            _code: component_plan._code,
            _message: component_plan._message,
            ...(component_plan._details ? { _details: component_plan._details } : {}),
          });
          return this.result({
            _message_type: "edit",
            _execution_level: "deterministic",
            _should_mutate: false,
            _confidence: 1,
            _reason: component_plan._code,
            _artifact_type: "mutation-plan",
            _artifact_request: unsupported_plan,
            _actions: [
              {
                _id: "add-primary-complementary-component",
                _title: "Add primary experience component",
                _action_type: "module-op",
                _status: "suggested",
                _requires_approval: true,
                _executable: false,
                _non_executable_reason: component_plan._code,
                _params: {
                  _app_id: app_id,
                  _env: env,
                },
                _confidence: 1,
                _reason: component_plan._code,
              },
            ],
            _warnings: [component_plan._code],
          });
        }
        this.diagnostic_reason = "primary_complementary_component_matched";
        _xlog.log("[xvibe] primary complementary component planned", {
          _app_id: app_id,
          _env: env,
          _component_type: component_plan._component_type,
          _skill_id: component_plan._skill_id,
          _parent_id: component_plan._parent_id,
          _sibling_id: component_plan._sibling_id,
        });
        return this.result({
          _message_type: "edit",
          _execution_level: "deterministic",
          _should_mutate: true,
          _confidence: 1,
          _reason: "deterministic_primary_complementary_component",
          _artifact_type: "mutation-plan",
          _artifact_request: component_plan._mutation_plan,
          _actions: [
            {
              _id: "add-primary-complementary-component",
              _title: "Add primary experience component",
              _action_type: "module-op",
              _status: "suggested",
              _requires_approval: true,
              _executable: true,
              _params: {
                _app_id: app_id,
                _env: env,
              },
              _execution_payload: {
                _module: "xvibe",
                _op: "apply-mutation-plan",
                _params: {
                  _app_id: app_id,
                  _env: env,
                  _plan: component_plan._mutation_plan,
                },
              },
              _confidence: 1,
              _reason: "deterministic_primary_complementary_component",
            },
          ],
          _warnings: component_plan._warnings,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.diagnostic_reason = "E_XVIBE_COMPLEMENTARY_INTERNAL";
        _xlog.error("[xvibe] primary complementary component failed", {
          _app_id: app_id,
          _env: env,
          _error: message,
        });
        return this.result({
          _message_type: "edit",
          _execution_level: "deterministic",
          _should_mutate: false,
          _confidence: 1,
          _reason: "E_XVIBE_COMPLEMENTARY_INTERNAL",
          _artifact_type: "mutation-plan",
          _artifact_request: unsupported_complementary_component_mutation_plan({
            _code: "E_XVIBE_COMPLEMENTARY_INTERNAL",
            _message: "Adding a primary experience component failed before producing a mutation plan.",
            _details: { _error: message },
          }),
          _actions: [],
          _warnings: ["E_XVIBE_COMPLEMENTARY_INTERNAL"],
        });
      }
    }
    if (presentation_change) {
      try {
        const presentation_plan =
          build_primary_presentation_change_plan({
            _app_id: app_id,
            _env: env,
            _message: request._message,
            _current_view: current_view,
            _runtime_skills: runtime_skills,
            _runtime_assets: runtime_assets,
            _project_memory: project_memory,
          });
        if (!presentation_plan._ok) {
          this.diagnostic_reason = presentation_plan._code;
          const unsupported_plan =
            unsupported_primary_presentation_mutation_plan({
              _code: presentation_plan._code,
              _message: presentation_plan._message,
              _details: presentation_plan._details,
            });
          _xlog.warn("[xvibe] primary presentation change rejected", {
            _app_id: app_id,
            _env: env,
            _code: presentation_plan._code,
            _message: presentation_plan._message,
            ...(presentation_plan._details ? { _details: presentation_plan._details } : {}),
          });
          return this.result({
            _message_type: "edit",
            _execution_level: "deterministic",
            _should_mutate: false,
            _confidence: 1,
            _reason: presentation_plan._code,
            _artifact_type: "mutation-plan",
            _artifact_request: unsupported_plan,
            _actions: [
              {
                _id: "replace-primary-collection-presentation",
                _title: "Change primary collection presentation",
                _action_type: "module-op",
                _status: "suggested",
                _requires_approval: true,
                _executable: false,
                _non_executable_reason: presentation_plan._code,
                _params: {
                  _app_id: app_id,
                  _env: env,
                },
                _confidence: 1,
                _reason: presentation_plan._code,
              },
            ],
            _warnings: [presentation_plan._code],
          });
        }
        this.diagnostic_reason = "primary_presentation_change_matched";
        _xlog.log("[xvibe] primary presentation change planned", {
          _app_id: app_id,
          _env: env,
          _component_type: presentation_plan._component_type,
          _skill_id: presentation_plan._skill_id,
          _target_id: presentation_plan._target_id,
        });
        return this.result({
          _message_type: "edit",
          _execution_level: "deterministic",
          _should_mutate: true,
          _confidence: 1,
          _reason: "deterministic_primary_presentation_change",
          _artifact_type: "mutation-plan",
          _artifact_request: presentation_plan._mutation_plan,
          _actions: [
            {
              _id: "replace-primary-collection-presentation",
              _title: "Change primary collection presentation",
              _action_type: "module-op",
              _status: "suggested",
              _requires_approval: true,
              _executable: true,
              _params: {
                _app_id: app_id,
                _env: env,
              },
              _execution_payload: {
                _module: "xvibe",
                _op: "apply-mutation-plan",
                _params: {
                  _app_id: app_id,
                  _env: env,
                  _plan: presentation_plan._mutation_plan,
                },
              },
              _confidence: 1,
              _reason: "deterministic_primary_presentation_change",
            },
          ],
          _warnings: [],
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.diagnostic_reason = "E_XVIBE_PRIMARY_PRESENTATION_INTERNAL";
        _xlog.error("[xvibe] primary presentation change failed", {
          _app_id: app_id,
          _env: env,
          _error: message,
        });
        return this.result({
          _message_type: "edit",
          _execution_level: "deterministic",
          _should_mutate: false,
          _confidence: 1,
          _reason: "E_XVIBE_PRIMARY_PRESENTATION_INTERNAL",
          _artifact_type: "mutation-plan",
          _artifact_request: unsupported_primary_presentation_mutation_plan({
            _code: "E_XVIBE_PRIMARY_PRESENTATION_INTERNAL",
            _message: "Primary presentation change failed before producing a mutation plan.",
            _details: { _error: message },
          }),
          _actions: [],
          _warnings: ["E_XVIBE_PRIMARY_PRESENTATION_INTERNAL"],
        });
      }
    }

    const plan =
      build_primary_experience_composition_plan({
        _app_id: app_id,
        _env: env,
        _project_memory: project_memory,
        _runtime_assets: runtime_assets,
        _runtime_skills: runtime_skills,
        _current_view: current_view,
        _starter_adaptation: {
          ...(structured_metadata ?? {}),
          ...(starter ? { _starter_metadata: starter } : {}),
          _target_view_id: target_view_id,
        },
      });

    if (plan._ok && plan._status === "completed") {
      this.diagnostic_reason = "primary_experience_already_completed";
      return this.result({
        _message_type: "edit",
        _execution_level: "deterministic",
        _should_mutate: false,
        _confidence: 1,
        _reason: "primary_experience_already_completed",
        _artifact_type: "mutation-plan",
        _artifact_request: {
          _type: "primary-experience-composition",
          _status: "completed",
          _target_view_id: plan._target_view_id,
          _content_container_id: plan._content_container_id,
          _primary_experience_id: plan._primary_experience_id,
        },
        _actions: [],
        _warnings: [],
      });
    }

    if (!plan._ok) {
      this.diagnostic_reason = plan._code;
      return this.result({
        _message_type: "edit",
        _execution_level: "deterministic",
        _should_mutate: false,
        _confidence: 1,
        _reason: plan._code,
        _artifact_type: "mutation-plan",
        _artifact_request: {
          _type: "primary-experience-composition",
          _status: plan._status,
          _code: plan._code,
          _stage: plan._stage,
          _message: plan._message,
          ...(plan._starter_id ? { _starter_id: plan._starter_id } : {}),
          ...(plan._target_view_id ? { _target_view_id: plan._target_view_id } : {}),
          ...(plan._content_container_id ? { _content_container_id: plan._content_container_id } : {}),
          ...(plan._recoverable ? { _recoverable: plan._recoverable } : {}),
          ...(plan._details ? { _details: plan._details } : {}),
        },
        _actions: [
          {
            _id: "compose-primary-experience",
            _title: "Compose primary experience",
            _action_type: "module-op",
            _status: "suggested",
            _requires_approval: true,
            _executable: false,
            _non_executable_reason: plan._code,
            _params: {
              _app_id: app_id,
              _env: env,
            },
            _confidence: 1,
            _reason: plan._code,
          },
        ],
        _warnings: [plan._code],
      });
    }

    if (
      !Array.isArray(plan._mutation_plan?._steps) ||
      plan._mutation_plan._steps.length === 0 ||
      plan._mutation_plan._can_apply !== true
    ) {
      this.diagnostic_reason = "primary_experience_zero_step_plan_rejected";
      return this.result({
        _message_type: "edit",
        _execution_level: "deterministic",
        _should_mutate: false,
        _confidence: 1,
        _reason: "E_XVIBE_PRIMARY_EXPERIENCE_ZERO_STEP_PLAN",
        _artifact_type: "mutation-plan",
        _artifact_request: {
          _type: "primary-experience-composition",
          _status: "failed",
          _code: "E_XVIBE_PRIMARY_EXPERIENCE_ZERO_STEP_PLAN",
          _stage: "planning",
          _message: "Primary experience composition could not produce executable structured edits.",
          _recoverable: true,
        },
        _actions: [
          {
            _id: "compose-primary-experience",
            _title: "Compose primary experience",
            _action_type: "module-op",
            _status: "suggested",
            _requires_approval: true,
            _executable: false,
            _non_executable_reason: "E_XVIBE_PRIMARY_EXPERIENCE_ZERO_STEP_PLAN",
            _params: {
              _app_id: app_id,
              _env: env,
            },
            _confidence: 1,
            _reason: "E_XVIBE_PRIMARY_EXPERIENCE_ZERO_STEP_PLAN",
          },
        ],
        _warnings: ["E_XVIBE_PRIMARY_EXPERIENCE_ZERO_STEP_PLAN"],
      });
    }

    this.diagnostic_reason = "primary_experience_composition_matched";
    _xlog.log("[xvibe] primary experience composition processor matched", {
      _app_id: app_id,
      _env: env,
      _target_view_id: plan._target_view_id,
      _content_container_id: plan._content_container_id,
      _runtime_dependencies: plan._runtime_dependencies,
    });

    return this.result({
      _message_type: "edit",
      _execution_level: "deterministic",
      _should_mutate: true,
      _confidence: 1,
      _reason: "deterministic_primary_experience_composition",
      _artifact_type: "mutation-plan",
      _artifact_request: plan._mutation_plan,
      _actions: [
        {
          _id: "compose-primary-experience",
          _title: "Compose primary experience",
          _action_type: "module-op",
          _status: "suggested",
          _requires_approval: true,
          _executable: true,
          _params: {
            _app_id: app_id,
            _env: env,
          },
          _execution_payload: {
            _module: "xvibe",
            _op: "compose-primary-experience",
            _params: {
              _app_id: app_id,
              _env: env,
              _role: "compose-and-verify-primary-experience",
              ...(structured_metadata
                ? { _primary_experience_composition: structured_metadata }
                : {}),
            },
          },
          _confidence: 1,
          _reason: "deterministic_primary_experience_composition",
        },
      ],
      _warnings: [],
    });
  }

  _diagnostic_reason(): string | undefined {
    return this.diagnostic_reason;
  }

  private skip(reason: string): null {
    this.diagnostic_reason = reason;
    _xlog.log("[xvibe] primary experience processor result", {
      ...primary_experience_processor_result_summary({
        _matched: false,
        _intent: null,
        _ok: true,
      }),
      _reason: reason,
    });
    return null;
  }

  private result(intent: XVibeIntentResult): XVibeIntentResult {
    _xlog.log("[xvibe] primary experience processor result", {
      ...primary_experience_processor_result_summary({
        _matched: true,
        _intent: intent,
        _ok: true,
        _error_code: intent._reason?.startsWith("E_") ? intent._reason : undefined,
      }),
    });
    return intent;
  }
}
