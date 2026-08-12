import { _xu } from "@xpell/core";

export type XVibeDataFeatureFieldType =
  | "String"
  | "Number"
  | "Boolean"
  | "Date";

export type XVibeDataFeatureFieldDraft = {
  _name: string;
  _field_id: string;
  _type: XVibeDataFeatureFieldType;
  _required?: boolean;
  _default?: unknown;
  _options?: string[];
};

export type XVibeDataFeatureGenerationOptions = {
  _entity: true;
  _list_view: boolean;
  _create_form: boolean;
  _create_flow: boolean;
  _update_flow: boolean;
  _delete_flow: boolean;
};

export type XVibeDataFeatureDraft = {
  _feature_name: string;
  _entity_id: string;
  _fields: XVibeDataFeatureFieldDraft[];
  _generation_options: XVibeDataFeatureGenerationOptions;
  _assumptions?: string[];
  _warnings?: string[];
};

export type XVibeDataFeatureSuggestionError = {
  _code: string;
  _message: string;
  _recoverable: boolean;
};

export type XVibeDataFeatureSuggestionResult = {
  _ok: boolean;
  _draft?: XVibeDataFeatureDraft;
  _error?: XVibeDataFeatureSuggestionError;
};

export type XVibeDataFeatureSuggestionInput = {
  _app_id: string;
  _env: string;
  _prompt: string;
  _existing_draft?: {
    _feature_name?: string;
    _entity_id?: string;
    _fields?: unknown[];
  };
};

const RESERVED_FIELD_IDS = new Set([
  "_id",
  "id",
  "_created_at",
  "created_at",
  "_updated_at",
  "updated_at",
  "_deleted_at",
  "deleted_at",
]);

const TYPE_ALIASES: Record<string, XVibeDataFeatureFieldType> = {
  string: "String",
  text: "String",
  textarea: "String",
  email: "String",
  phone: "String",
  url: "String",
  enum: "String",
  option: "String",
  options: "String",
  select: "String",
  status: "String",
  priority: "String",
  number: "Number",
  numeric: "Number",
  integer: "Number",
  int: "Number",
  float: "Number",
  double: "Number",
  decimal: "Number",
  currency: "Number",
  boolean: "Boolean",
  bool: "Boolean",
  checkbox: "Boolean",
  toggle: "Boolean",
  yes_no: "Boolean",
  yesno: "Boolean",
  date: "Date",
  datetime: "Date",
  timestamp: "Date",
  time: "Date",
};

function suggestion_error(
  _code: string,
  _message: string,
): XVibeDataFeatureSuggestionResult {
  return {
    _ok: false,
    _error: {
      _code,
      _message,
      _recoverable: true,
    },
  };
}

function clean_string(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.trim();
  return cleaned.length > 0 ? cleaned : null;
}

function normalize_identifier(value: unknown): string | null {
  const source = clean_string(value);
  if (!source) return null;

  const normalized = source
    .replace(/([a-z0-9])([A-Z])/gu, "$1_$2")
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "_")
    .replace(/_+/gu, "_")
    .replace(/^_+|_+$/gu, "");

  if (!normalized || !/^[a-z][a-z0-9_]*$/u.test(normalized)) {
    return null;
  }

  return normalized;
}

function display_name(value: unknown, fallback_id: string): string {
  const cleaned = clean_string(value);
  if (cleaned) return cleaned;
  return fallback_id
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function normalize_type(
  value: unknown,
  field_id: string,
  warnings: string[],
): XVibeDataFeatureFieldType {
  if (typeof value === "string" && value.trim().length > 0) {
    const key = value.trim().toLowerCase().replace(/[^a-z0-9]+/gu, "_");
    const normalized = TYPE_ALIASES[key];
    if (normalized) return normalized;
    warnings.push(`Unsupported field type '${value}' for '${field_id}' was repaired to String.`);
    return "String";
  }

  if (/(^|_)(count|quantity|qty|amount|price|total|number|score|rank|age)($|_)/u.test(field_id)) {
    return "Number";
  }
  if (/(^|_)(is|has|completed|done|purchased|active|enabled)($|_)/u.test(field_id)) {
    return "Boolean";
  }
  if (/(^|_)(date|due|deadline|birthday|created|updated)($|_)/u.test(field_id)) {
    return "Date";
  }

  return "String";
}

function normalize_options(value: unknown, warnings: string[], field_id: string): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const seen = new Set<string>();
  const options: string[] = [];
  for (const item of value) {
    const option = clean_string(item);
    if (!option) continue;
    const key = option.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    options.push(option);
  }
  if (value.length > 0 && options.length === 0) {
    warnings.push(`Empty options for '${field_id}' were removed.`);
  }
  return options.length > 0 ? options : undefined;
}

function normalize_default(
  value: unknown,
  type: XVibeDataFeatureFieldType,
  field_id: string,
  warnings: string[],
): { _has_default: boolean; _default?: unknown } {
  if (value === undefined) return { _has_default: false };

  if (type === "String") {
    if (typeof value === "string") return { _has_default: true, _default: value };
    if (typeof value === "number" || typeof value === "boolean") {
      return { _has_default: true, _default: String(value) };
    }
  }

  if (type === "Number") {
    if (typeof value === "number" && Number.isFinite(value)) {
      return { _has_default: true, _default: value };
    }
    if (typeof value === "string" && value.trim().length > 0) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) return { _has_default: true, _default: parsed };
    }
  }

  if (type === "Boolean") {
    if (typeof value === "boolean") return { _has_default: true, _default: value };
    if (typeof value === "string") {
      const normalized = value.trim().toLowerCase();
      if (["true", "yes", "1"].includes(normalized)) return { _has_default: true, _default: true };
      if (["false", "no", "0"].includes(normalized)) return { _has_default: true, _default: false };
    }
  }

  if (type === "Date" && typeof value === "string" && value.trim().length > 0) {
    return { _has_default: true, _default: value.trim() };
  }

  warnings.push(`Invalid default for '${field_id}' was removed.`);
  return { _has_default: false };
}

function normalize_generation_options(
  value: unknown,
  warnings: string[],
): XVibeDataFeatureGenerationOptions {
  const source = _xu.is_plain_object(value) ? value : {};
  if (source._entity === false) {
    warnings.push("Generation option _entity was repaired to true.");
  }
  return {
    _entity: true,
    _list_view: typeof source._list_view === "boolean" ? source._list_view : true,
    _create_form: typeof source._create_form === "boolean" ? source._create_form : true,
    _create_flow: typeof source._create_flow === "boolean" ? source._create_flow : true,
    _update_flow: typeof source._update_flow === "boolean" ? source._update_flow : true,
    _delete_flow: typeof source._delete_flow === "boolean" ? source._delete_flow : true,
  };
}

function append_unique_messages(target: string[], value: unknown): void {
  if (!Array.isArray(value)) return;
  for (const item of value) {
    const message = clean_string(item);
    if (message && !target.includes(message)) target.push(message);
  }
}

function uniquify_id(base_id: string, seen: Set<string>): string {
  if (!seen.has(base_id)) return base_id;
  let index = 2;
  while (seen.has(`${base_id}_${index}`)) {
    index += 1;
  }
  return `${base_id}_${index}`;
}

function normalize_field(
  value: unknown,
  warnings: string[],
  source: "model" | "existing",
): XVibeDataFeatureFieldDraft | null {
  if (typeof value === "string") {
    const field_id = normalize_identifier(value);
    if (!field_id || RESERVED_FIELD_IDS.has(field_id)) {
      warnings.push(`Invalid ${source} field '${value}' was removed.`);
      return null;
    }
    return {
      _name: display_name(undefined, field_id),
      _field_id: field_id,
      _type: normalize_type(undefined, field_id, warnings),
    };
  }

  if (!_xu.is_plain_object(value)) {
    warnings.push(`Malformed ${source} field was removed.`);
    return null;
  }

  const raw_field_id =
    value._field_id ??
    value._id ??
    value.id ??
    value._field ??
    value.field ??
    value._name ??
    value.name;
  const field_id = normalize_identifier(raw_field_id);
  if (!field_id || RESERVED_FIELD_IDS.has(field_id)) {
    warnings.push(`Invalid or reserved ${source} field id '${String(raw_field_id ?? "")}' was removed.`);
    return null;
  }

  const type = normalize_type(value._type ?? value.type, field_id, warnings);
  const options = normalize_options(
    value._options ?? value.options ?? value._enum ?? value.enum ?? value._values ?? value.values,
    warnings,
    field_id,
  );
  const normalized_default = normalize_default(
    Object.prototype.hasOwnProperty.call(value, "_default")
      ? value._default
      : Object.prototype.hasOwnProperty.call(value, "_default_value")
        ? value._default_value
        : undefined,
    type,
    field_id,
    warnings,
  );

  return {
    _name: display_name(value._name ?? value.name ?? value._label ?? value.label, field_id),
    _field_id: field_id,
    _type: type,
    ...(typeof value._required === "boolean"
      ? { _required: value._required }
      : typeof value.required === "boolean"
        ? { _required: value.required }
        : {}),
    ...(normalized_default._has_default ? { _default: normalized_default._default } : {}),
    ...(options ? { _options: options } : {}),
  };
}

function normalize_fields(
  model_fields: unknown,
  existing_fields: unknown,
  warnings: string[],
): XVibeDataFeatureFieldDraft[] {
  const seen_ids = new Set<string>();
  const seen_names = new Set<string>();
  const fields: XVibeDataFeatureFieldDraft[] = [];

  const add_field = (field: XVibeDataFeatureFieldDraft, source: "model" | "existing"): void => {
    let normalized_field = field;
    const original_id = normalized_field._field_id;
    const existing_index = fields.findIndex((item) => item._field_id === original_id);

    if (existing_index >= 0) {
      if (source === "existing") {
        fields[existing_index] = normalized_field;
        warnings.push(`Existing field '${original_id}' replaced a conflicting model suggestion.`);
      } else {
        const repaired_id = uniquify_id(original_id, seen_ids);
        warnings.push(`Duplicate field id '${original_id}' was repaired to '${repaired_id}'.`);
        normalized_field = { ...normalized_field, _field_id: repaired_id };
      }
    }

    if (source === "existing" && !seen_ids.has(normalized_field._field_id)) {
      fields.push(normalized_field);
      seen_ids.add(normalized_field._field_id);
      seen_names.add(normalized_field._name.trim().toLowerCase());
      return;
    }

    if (seen_ids.has(normalized_field._field_id)) {
      return;
    }

    const name_key = normalized_field._name.trim().toLowerCase();
    if (seen_names.has(name_key)) {
      const repaired_name = `${normalized_field._name} ${fields.length + 1}`;
      warnings.push(`Duplicate field label '${normalized_field._name}' was repaired to '${repaired_name}'.`);
      normalized_field = { ...normalized_field, _name: repaired_name };
    }

    fields.push(normalized_field);
    seen_ids.add(normalized_field._field_id);
    seen_names.add(normalized_field._name.trim().toLowerCase());
  };

  if (Array.isArray(existing_fields)) {
    for (const item of existing_fields) {
      const field = normalize_field(item, warnings, "existing");
      if (field) add_field(field, "existing");
    }
  }

  if (Array.isArray(model_fields)) {
    for (const item of model_fields) {
      const field = normalize_field(item, warnings, "model");
      if (field) add_field(field, "model");
    }
  }

  return fields;
}

function parse_generated_json(value: unknown): unknown {
  if (typeof value === "string") {
    return JSON.parse(value);
  }

  if (_xu.is_plain_object(value)) {
    if (_xu.is_plain_object(value._object)) return value._object;
    if (typeof value._text === "string") return JSON.parse(value._text);
    if (_xu.is_plain_object(value._result)) return parse_generated_json(value._result);
    if (typeof value._result === "string") return JSON.parse(value._result);
    if (
      typeof value._ok === "boolean" ||
      Object.prototype.hasOwnProperty.call(value, "_provider")
    ) {
      throw new Error("Malformed XAI provider response");
    }
  }

  return value;
}

export function build_data_feature_suggestion_prompt(
  input: XVibeDataFeatureSuggestionInput,
): string {
  const contract = {
    _feature_name: "string",
    _entity_id: "snake_case string",
    _fields: [
      {
        _name: "label shown to the user",
        _field_id: "snake_case canonical field id",
        _type: "String | Number | Boolean | Date",
        _required: "optional boolean",
        _default: "optional JSON scalar matching _type",
        _options: "optional non-empty string array for enum-like fields",
      },
    ],
    _generation_options: {
      _entity: true,
      _list_view: "boolean",
      _create_form: "boolean",
      _create_flow: "boolean",
      _update_flow: "boolean",
      _delete_flow: "boolean",
    },
    _assumptions: "optional string array",
    _warnings: "optional string array",
  };

  return [
    "You are XVibe's Data Feature draft suggester.",
    "Return one JSON object only. Do not include markdown, commentary, mutation plans, runtime artifacts, views, forms, tables, flows, commands, or persistence instructions.",
    "Suggest a draft only; do not create or modify anything.",
    "Use only these field types: String, Number, Boolean, Date.",
    "Every field must include _name, _field_id, and _type. Include _required when implied, _default when relevant, and _options for enum-like fields.",
    "Use canonical snake_case ids. Do not use reserved system ids: id, _id, created_at, _created_at, updated_at, _updated_at, deleted_at, _deleted_at.",
    "Preserve existing user-defined fields when an existing draft is provided; if the prompt conflicts with the draft, include a warning.",
    `Output schema: ${JSON.stringify(contract)}`,
    `App context: ${JSON.stringify({
      _app_id: input._app_id,
      _env: input._env,
      _existing_draft: input._existing_draft ?? null,
    })}`,
    `User request: ${input._prompt}`,
  ].join("\n");
}

export function normalize_data_feature_suggestion_output(
  raw_value: unknown,
  existing_draft?: XVibeDataFeatureSuggestionInput["_existing_draft"],
): XVibeDataFeatureSuggestionResult {
  let parsed: unknown;
  try {
    parsed = parse_generated_json(raw_value);
  } catch {
    return suggestion_error(
      "E_XVIBE_DATA_FEATURE_SUGGESTION_MODEL_OUTPUT_INVALID",
      "The model returned malformed structured output.",
    );
  }

  if (!_xu.is_plain_object(parsed)) {
    return suggestion_error(
      "E_XVIBE_DATA_FEATURE_SUGGESTION_MODEL_OUTPUT_INVALID",
      "The model returned a non-object suggestion.",
    );
  }

  const warnings: string[] = [];
  const assumptions: string[] = [];
  append_unique_messages(assumptions, parsed._assumptions ?? parsed.assumptions);
  append_unique_messages(warnings, parsed._warnings ?? parsed.warnings);

  const existing_feature_name = clean_string(existing_draft?._feature_name);
  const model_feature_name = clean_string(parsed._feature_name ?? parsed.feature_name);
  const feature_name = existing_feature_name ?? model_feature_name;
  if (existing_feature_name && model_feature_name && existing_feature_name !== model_feature_name) {
    warnings.push(`Existing feature name '${existing_feature_name}' was preserved over '${model_feature_name}'.`);
  }
  if (!feature_name) {
    return suggestion_error(
      "E_XVIBE_DATA_FEATURE_SUGGESTION_DRAFT_INVALID",
      "The suggestion did not include a feature name.",
    );
  }

  const existing_entity_id = normalize_identifier(existing_draft?._entity_id);
  const model_entity_id = normalize_identifier(parsed._entity_id ?? parsed.entity_id ?? feature_name);
  const entity_id = existing_entity_id ?? model_entity_id;
  if (existing_entity_id && model_entity_id && existing_entity_id !== model_entity_id) {
    warnings.push(`Existing entity id '${existing_entity_id}' was preserved over '${model_entity_id}'.`);
  }
  if (!entity_id) {
    return suggestion_error(
      "E_XVIBE_DATA_FEATURE_SUGGESTION_DRAFT_INVALID",
      "The suggestion did not include a valid entity id.",
    );
  }

  const fields = normalize_fields(
    parsed._fields ?? parsed.fields,
    existing_draft?._fields,
    warnings,
  );
  if (fields.length === 0) {
    return suggestion_error(
      "E_XVIBE_DATA_FEATURE_SUGGESTION_DRAFT_INVALID",
      "The suggestion did not include any valid fields.",
    );
  }

  return {
    _ok: true,
    _draft: {
      _feature_name: feature_name,
      _entity_id: entity_id,
      _fields: fields,
      _generation_options: normalize_generation_options(
        parsed._generation_options ?? parsed.generation_options,
        warnings,
      ),
      ...(assumptions.length > 0 ? { _assumptions: assumptions } : {}),
      ...(warnings.length > 0 ? { _warnings: warnings } : {}),
    },
  };
}
