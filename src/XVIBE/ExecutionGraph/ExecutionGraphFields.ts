import { _xu } from "@xpell/core";

export type ExecutionGraphCanonicalFieldType =
  | "String"
  | "Number"
  | "Boolean"
  | "Date";

export type ExecutionGraphFieldDescriptor = {
  _name: string;
  _field_id: string;
  _type: ExecutionGraphCanonicalFieldType;
  _required?: boolean;
  _default?: unknown;
  _options?: unknown[];
};

const RESERVED_ENTITY_FIELDS = new Set([
  "_id",
  "_created_at",
  "_updated_at",
]);

function normalize_field_name(
  value: unknown,
  preserve_snake_case: boolean,
): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const cleaned = value
    .trim()
    .replace(/^[-*]\s*/u, "")
    .replace(/^\d+[.)]\s*/u, "")
    .trim();
  if (!cleaned || RESERVED_ENTITY_FIELDS.has(cleaned.toLowerCase())) {
    return null;
  }

  const normalized = preserve_snake_case
    ? cleaned
        .replace(/([a-z0-9])([A-Z])/gu, "$1_$2")
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/gu, "_")
        .replace(/_+/gu, "_")
        .replace(/-+/gu, "-")
        .replace(/^[_-]+|[_-]+$/gu, "")
    : _xu.normalize_id(cleaned);
  if (!normalized || RESERVED_ENTITY_FIELDS.has(normalized)) {
    return null;
  }

  return normalized;
}

function display_field_name(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : fallback;
}

export function normalizeExecutionGraphFieldType(
  value: unknown,
  field_id = "",
): ExecutionGraphCanonicalFieldType {
  if (typeof value === "string" && value.trim().length > 0) {
    const normalized = value.trim().toLowerCase();
    if (["number", "integer", "float", "double"].includes(normalized)) {
      return "Number";
    }
    if (["boolean", "bool"].includes(normalized)) {
      return "Boolean";
    }
    if (["date", "datetime", "time"].includes(normalized)) {
      return "Date";
    }
    if (["string", "text", "enum", "select", "status"].includes(normalized)) {
      return "String";
    }
  }

  if (
    /(?:^|_)(?:quantity|qty|count|number|amount|price|total|stock|score|rank|order|duration|age)(?:_|$)/u
      .test(field_id)
  ) {
    return "Number";
  }

  return "String";
}

function normalize_options(value: unknown): unknown[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const options = value.filter((option) => option !== undefined);
  return options.length > 0 ? options : undefined;
}

export function normalizeExecutionGraphFieldDescriptor(
  value: unknown,
): ExecutionGraphFieldDescriptor | null {
  if (typeof value === "string") {
    const field_id = normalize_field_name(value, false);
    if (!field_id) return null;
    return {
      _name: field_id,
      _field_id: field_id,
      _type: normalizeExecutionGraphFieldType(undefined, field_id),
    };
  }

  if (!_xu.is_plain_object(value)) {
    return null;
  }

  const has_canonical_field_id = Object.prototype.hasOwnProperty.call(
    value,
    "_field_id",
  );
  const raw_field_id =
    value._field_id ??
    value._id ??
    value.id ??
    value._field ??
    value.field ??
    value._name ??
    value.name;
  const field_id = normalize_field_name(raw_field_id, has_canonical_field_id);
  if (!field_id) return null;

  const name = display_field_name(value._name ?? value.name, field_id);
  const options = normalize_options(value._options ?? value._enum ?? value._values);
  const descriptor: ExecutionGraphFieldDescriptor = {
    _name: value._field_id === undefined ? field_id : name,
    _field_id: field_id,
    _type: normalizeExecutionGraphFieldType(value._type ?? value.type, field_id),
    ...(typeof value._required === "boolean"
      ? { _required: value._required }
      : {}),
    ...(Object.prototype.hasOwnProperty.call(value, "_default")
      ? { _default: value._default }
      : Object.prototype.hasOwnProperty.call(value, "_default_value")
        ? { _default: value._default_value }
        : {}),
    ...(options ? { _options: options } : {}),
  };

  return descriptor;
}

export function normalizeExecutionGraphFields(
  value: unknown,
): ExecutionGraphFieldDescriptor[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const seen_fields = new Set<string>();
  const fields: ExecutionGraphFieldDescriptor[] = [];
  for (const item of value) {
    const descriptor = normalizeExecutionGraphFieldDescriptor(item);
    if (!descriptor || seen_fields.has(descriptor._field_id)) {
      continue;
    }

    seen_fields.add(descriptor._field_id);
    fields.push(descriptor);
  }

  return fields;
}

export function executionGraphFieldId(
  field: Pick<ExecutionGraphFieldDescriptor, "_name" | "_field_id">,
): string {
  return field._field_id || field._name;
}
