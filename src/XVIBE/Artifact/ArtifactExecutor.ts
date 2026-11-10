import path from "node:path";
import { _x, _xlog, type XCommand } from "@xpell/core";
import { _xu } from "@xpell/node-core";
import {
  normalizeExecutionGraphFieldDescriptor,
  normalizeExecutionGraphFieldType,
} from "../ExecutionGraph/ExecutionGraphFields.js";
import { ArtifactRelationshipRegistry } from "./ArtifactRelationshipRegistry.js";
import { ArtifactResolver } from "./ArtifactResolver.js";

type ArtifactExecutorErrorCode =
  | "E_XVIBE_ARTIFACT_REQUEST_INVALID"
  | "E_XVIBE_ARTIFACT_TYPE_UNSUPPORTED"
  | "E_XVIBE_ARTIFACT_OPERATION_UNSUPPORTED"
  | "E_XVIBE_ENTITY_SCHEMA_UNAVAILABLE"
  | "E_XVIBE_FLOW_ARTIFACT_EXISTS"
  | "E_XVIBE_FORM_ARTIFACT_EXISTS"
  | "E_XVIBE_TABLE_ARTIFACT_EXISTS"
  | "E_XVIBE_TABLE_ARTIFACT_INVALID"
  | "E_XVIBE_SERVER_XVM_ERROR"
  | "E_XVIBE_SERVER_XVM_ROOT_UNAVAILABLE";

type ArtifactExecutorErrorStage =
  | "validation"
  | "target-resolution"
  | "inspection"
  | "persistence"
  | "verification";

type ArtifactExecutorError = {
  _ok: false;
  _error: {
    _code: ArtifactExecutorErrorCode;
    _message: string;
    _stage: ArtifactExecutorErrorStage;
    _recoverable: boolean;
    _details?: Record<string, any>;
    _debug: Record<string, any>;
  };
};

type ArtifactExecutorCreateEntityResult = {
  _ok: true;
  _artifact_type: "entity";
  _operation: "create";
  _entity_name: string;
  _entity_title?: string;
  _already_exists?: boolean;
  _updated?: boolean;
  _path: string;
};

type ArtifactExecutorCreateFlowResult = {
  _ok: true;
  _artifact_type: "flow";
  _operation: "create";
  _flow_id: string;
  _action?: string;
  _entity_name?: string;
  _xdata_key?: string;
  _already_exists?: boolean;
  _path: string;
};

type ArtifactExecutorCreateFormResult = {
  _ok: true;
  _artifact_type: "form";
  _operation: "create";
  _view_id: string;
  _entity_name: string;
  _already_exists?: boolean;
  _path: string;
};

type ArtifactExecutorCreateTableResult = {
  _ok: true;
  _artifact_type: "table";
  _operation: "create";
  _view_id: string;
  _entity_name: string;
  _already_exists?: boolean;
  _path: string;
};

type ArtifactExecutorCrudEvolutionAddFieldResult = {
  _ok: true;
  _operation: "add-field";
  _entity_name: string;
  _field_name: string;
  _updated: {
    _entity: boolean;
    _flow: boolean;
    _form: boolean;
    _table: boolean;
  };
};

type ArtifactExecutorCrudEvolutionRenameFieldResult = {
  _ok: true;
  _operation: "rename-field";
  _entity_name: string;
  _old_field: string;
  _new_field: string;
  _updated: {
    _entity: boolean;
    _records: boolean;
    _flow: boolean;
    _form: boolean;
    _table: boolean;
  };
};

type ArtifactExecutorCrudEvolutionDeprecateFieldResult = {
  _ok: true;
  _operation: "deprecate-field";
  _entity_name: string;
  _field_name: string;
  _updated: {
    _entity: boolean;
    _flow: boolean;
    _form: boolean;
    _table: boolean;
  };
};

type ArtifactExecutorCrudEvolutionRestoreFieldResult = {
  _ok: true;
  _operation: "restore-field";
  _entity_name: string;
  _field_name: string;
  _updated: {
    _entity: boolean;
    _flow: boolean;
    _form: boolean;
    _table: boolean;
  };
};

type ArtifactExecutorResult =
  | ArtifactExecutorCreateEntityResult
  | ArtifactExecutorCreateFlowResult
  | ArtifactExecutorCreateFormResult
  | ArtifactExecutorCreateTableResult
  | ArtifactExecutorCrudEvolutionAddFieldResult
  | ArtifactExecutorCrudEvolutionRenameFieldResult
  | ArtifactExecutorCrudEvolutionDeprecateFieldResult
  | ArtifactExecutorCrudEvolutionRestoreFieldResult
  | ArtifactExecutorError;

const TOP_LEVEL_KEYS = new Set([
  "_app_id",
  "_env",
  "_artifact_type",
  "_artifact_request",
  "_conversation_id",
  "_message_id",
]);

const XCOMMAND_METADATA_KEYS = new Set([
  "_wid",
  "_sid",
  "_req_id",
  "_metadata",
  "_from",
  "_to",
  "_auth",
]);

const ARTIFACT_REQUEST_KEYS = new Set([
  "_operation",
  "_action",
  "_action_family",
  "_flow_id",
  "_title",
  "_purpose",
  "_view_id",
  "_entity_name",
  "_entity_title",
  "_field_name",
  "_old_field",
  "_new_field",
  "_requested_operation",
  "_fields",
  "_target_field",
  "_target_value",
  "_source_value",
  "_lifecycle_direction",
  "_assignment_field",
  "_selection_key",
  "_source",
  "_xdata_key",
  "_xdata_value",
]);
const FIELD_DESCRIPTOR_KEYS = new Set(["_name", "_type", "_required", "_default"]);
for (const key of [
  "_field_id",
  "_id",
  "_label",
  "_default_value",
  "_options",
  "_enum",
  "_values",
]) {
  FIELD_DESCRIPTOR_KEYS.add(key);
}

const RESERVED_ENTITY_FIELDS = new Set([
  "_id",
  "_created_at",
  "_updated_at",
]);

type SemanticGeneratedField = {
  _name: string;
  _label: string;
  _schema_type: string;
  _control_type: string;
  _input_type?: string;
  _options?: unknown[];
  _required?: boolean;
  _default_value?: unknown;
  _hidden?: boolean;
};

type SemanticGeneratedFlow = {
  _id: string;
  _kind: "create" | "update" | "delete" | "lifecycle";
  _label: string;
  _target_field?: string;
  _target_value?: unknown;
  _source_value?: unknown;
  _direction?: string;
};

type SemanticGeneratedContext = {
  _entity_name: string;
  _entity_title: string;
  _item_title: string;
  _item_plural_title: string;
  _list_title: string;
  _empty_text: string;
  _fields: SemanticGeneratedField[];
  _flows: SemanticGeneratedFlow[];
};

function error_result(
  code: ArtifactExecutorErrorCode,
  message: string,
  details?: Record<string, any>,
): ArtifactExecutorError {
  const safe_details = safe_error_details(details);
  return {
    _ok: false,
    _error: {
      _code: code,
      _message: message,
      _stage: error_stage_for_code(code),
      _recoverable: is_recoverable_error(code),
      ...(safe_details ? { _details: safe_details } : {}),
      _debug: {
        _message: message,
        ...(details ? { _details: details } : {}),
      },
    },
  };
}

function error_stage_for_code(
  code: ArtifactExecutorErrorCode,
): ArtifactExecutorErrorStage {
  if (
    code === "E_XVIBE_ARTIFACT_REQUEST_INVALID" ||
    code === "E_XVIBE_ARTIFACT_TYPE_UNSUPPORTED" ||
    code === "E_XVIBE_ARTIFACT_OPERATION_UNSUPPORTED"
  ) {
    return "validation";
  }

  if (code === "E_XVIBE_SERVER_XVM_ROOT_UNAVAILABLE") {
    return "target-resolution";
  }

  if (code === "E_XVIBE_ENTITY_SCHEMA_UNAVAILABLE") {
    return "verification";
  }

  if (code === "E_XVIBE_TABLE_ARTIFACT_INVALID") {
    return "verification";
  }

  if (code === "E_XVIBE_SERVER_XVM_ERROR") {
    return "persistence";
  }

  return "inspection";
}

function is_recoverable_error(code: ArtifactExecutorErrorCode): boolean {
  return (
    code !== "E_XVIBE_ARTIFACT_TYPE_UNSUPPORTED" &&
    code !== "E_XVIBE_ARTIFACT_OPERATION_UNSUPPORTED"
  );
}

function safe_error_details(
  details: Record<string, any> | undefined,
): Record<string, any> | undefined {
  if (!details) return undefined;

  const safe: Record<string, any> = {};
  for (const [key, value] of Object.entries(details)) {
    if (/path/iu.test(key)) continue;
    if (_xu.is_plain_object(value)) {
      const child = safe_error_details(value as Record<string, any>);
      if (child && Object.keys(child).length > 0) {
        safe[key] = child;
      }
      continue;
    }
    if (Array.isArray(value)) {
      safe[key] = value
        .filter((item) => !(_xu.is_plain_object(item) && "_path" in item))
        .map((item) =>
          _xu.is_plain_object(item)
            ? safe_error_details(item as Record<string, any>) ?? {}
            : item
        );
      continue;
    }
    safe[key] = value;
  }

  return Object.keys(safe).length > 0 ? safe : undefined;
}

function is_error_result(value: unknown): value is ArtifactExecutorError {
  return _xu.is_plain_object(value) && value._ok === false;
}

function read_required_string(
  value: unknown,
  field_name: string,
): string | ArtifactExecutorError {
  if (typeof value !== "string" || value.trim().length === 0) {
    return error_result(
      "E_XVIBE_ARTIFACT_REQUEST_INVALID",
      `${field_name} must be a non-empty string`,
    );
  }

  return value.trim();
}

function read_required_string_preserving_value(
  value: unknown,
  field_name: string,
): string | ArtifactExecutorError {
  if (typeof value !== "string" || value.length === 0) {
    return error_result(
      "E_XVIBE_ARTIFACT_REQUEST_INVALID",
      `${field_name} must be a non-empty string`,
    );
  }

  return value;
}

function validate_path_segment(
  value: string,
  field_name: string,
): ArtifactExecutorError | null {
  if (!/^[a-zA-Z0-9_-]+$/u.test(value)) {
    return error_result(
      "E_XVIBE_ARTIFACT_REQUEST_INVALID",
      `${field_name} contains unsupported path characters`,
      { [field_name]: value },
    );
  }

  return null;
}

function is_json_compatible(value: unknown): boolean {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean"
  ) {
    return true;
  }

  if (typeof value === "number") {
    return Number.isFinite(value);
  }

  if (Array.isArray(value)) {
    return value.every((item) => is_json_compatible(item));
  }

  if (_xu.is_plain_object(value)) {
    return Object.values(value).every((item) => is_json_compatible(item));
  }

  return false;
}

function validate_field_descriptor_fields(
  value: unknown,
): Record<string, any> | ArtifactExecutorError {
  if (!Array.isArray(value)) {
    return error_result(
      "E_XVIBE_ARTIFACT_REQUEST_INVALID",
      "_artifact_request._fields must be an array of field descriptors",
    );
  }

  const fields: Record<string, any> = {};
  for (const [index, field] of value.entries()) {
    if (!_xu.is_plain_object(field)) {
      return error_result(
        "E_XVIBE_ARTIFACT_REQUEST_INVALID",
        `_artifact_request._fields[${index}] must be an object`,
      );
    }

    for (const key of Object.keys(field)) {
      if (!FIELD_DESCRIPTOR_KEYS.has(key)) {
        return error_result(
          "E_XVIBE_ARTIFACT_REQUEST_INVALID",
          `Unsupported _artifact_request._fields[${index}] field: ${key}`,
        );
      }
    }

    const descriptor = normalizeExecutionGraphFieldDescriptor(field);
    if (!descriptor) {
      return error_result(
        "E_XVIBE_ARTIFACT_REQUEST_INVALID",
        `_artifact_request._fields[${index}] must include a usable _field_id or _name`,
      );
    }

    if (RESERVED_ENTITY_FIELDS.has(descriptor._field_id)) {
      return error_result(
        "E_XVIBE_ARTIFACT_REQUEST_INVALID",
        `Entity field '${descriptor._field_id}' is runtime-managed and must not be supplied`,
      );
    }

    if (
      Object.prototype.hasOwnProperty.call(descriptor, "_default") &&
      !is_json_compatible(descriptor._default)
    ) {
      return error_result(
        "E_XVIBE_ARTIFACT_REQUEST_INVALID",
        `_artifact_request._fields[${index}] default value must be JSON-compatible`,
      );
    }

    if (descriptor._options && !is_json_compatible(descriptor._options)) {
      return error_result(
        "E_XVIBE_ARTIFACT_REQUEST_INVALID",
        `_artifact_request._fields[${index}] options must be JSON-compatible`,
      );
    }

    fields[descriptor._field_id] = {
      _type: descriptor._type,
      ...(descriptor._name !== descriptor._field_id
        ? { _name: descriptor._name, _field_id: descriptor._field_id }
        : {}),
      ...(descriptor._required !== undefined ? { _required: descriptor._required } : {}),
      ...(Object.prototype.hasOwnProperty.call(descriptor, "_default")
        ? { _default: descriptor._default }
        : {}),
      ...(descriptor._options ? { _options: clone_json(descriptor._options) } : {}),
    };
  }

  return fields;
}

function is_valid_schema_descriptor(value: unknown): boolean {
  return _xu.is_plain_object(value) &&
    typeof value._type === "string" &&
    value._type.trim().length > 0;
}

function validate_persisted_entity_schema_fields(
  value: unknown,
  requested_schema: Record<string, any> | undefined,
): Record<string, any> | ArtifactExecutorError {
  if (!_xu.is_plain_object(value)) {
    return error_result(
      "E_XVIBE_ENTITY_SCHEMA_UNAVAILABLE",
      "Persisted entity schema must be an object",
    );
  }

  const schema: Record<string, any> = {};
  for (const [field_name, field] of Object.entries(value)) {
    if (RESERVED_ENTITY_FIELDS.has(field_name)) {
      if (is_valid_schema_descriptor(field)) {
        schema[field_name] = clone_json(field);
      }
      continue;
    }

    if (is_valid_schema_descriptor(field)) {
      schema[field_name] = clone_json(field);
      continue;
    }

    if (requested_schema && Object.prototype.hasOwnProperty.call(requested_schema, field_name)) {
      continue;
    }

    if (requested_schema && Object.keys(requested_schema).length > 0) {
      continue;
    }

    return error_result(
      "E_XVIBE_ENTITY_SCHEMA_UNAVAILABLE",
      `Persisted entity schema field is invalid: ${field_name}`,
      { _field_name: field_name },
    );
  }

  return schema;
}

function validate_schema_fields(
  value: unknown,
): Record<string, any> | ArtifactExecutorError {
  if (Array.isArray(value)) {
    return validate_field_descriptor_fields(value);
  }

  if (value === undefined) {
    return {};
  }

  if (!_xu.is_plain_object(value)) {
    return error_result(
      "E_XVIBE_ARTIFACT_REQUEST_INVALID",
      "_artifact_request._fields must be an object when provided",
    );
  }

  if (!is_json_compatible(value)) {
    return error_result(
      "E_XVIBE_ARTIFACT_REQUEST_INVALID",
      "_artifact_request._fields must be JSON-compatible",
    );
  }

  const schema: Record<string, any> = {};
  for (const [raw_field_name, field] of Object.entries(value)) {
    const field_name = _xu.normalize_id(raw_field_name);
    if (!field_name) {
      return error_result(
        "E_XVIBE_ARTIFACT_REQUEST_INVALID",
        `_artifact_request._fields.${raw_field_name} must normalize to a non-empty id`,
      );
    }

    if (RESERVED_ENTITY_FIELDS.has(field_name)) {
      return error_result(
        "E_XVIBE_ARTIFACT_REQUEST_INVALID",
        `Entity field '${field_name}' is runtime-managed and must not be supplied`,
      );
    }

    if (!_xu.is_plain_object(field)) {
      return error_result(
        "E_XVIBE_ARTIFACT_REQUEST_INVALID",
        `_artifact_request._fields.${raw_field_name} must be an object`,
      );
    }

    const raw_type =
      typeof field._type === "string"
        ? field._type
        : typeof field.type === "string"
          ? field.type
          : undefined;
    if (typeof raw_type !== "string" || raw_type.trim().length === 0) {
      return error_result(
        "E_XVIBE_ARTIFACT_REQUEST_INVALID",
        `_artifact_request._fields.${raw_field_name} requires non-empty _type`,
      );
    }

    const descriptor = clone_json(field as Record<string, any>);
    delete descriptor.type;
    descriptor._type = normalizeExecutionGraphFieldType(raw_type, field_name);
    if (
      Object.prototype.hasOwnProperty.call(descriptor, "_default_value") &&
      !Object.prototype.hasOwnProperty.call(descriptor, "_default")
    ) {
      descriptor._default = descriptor._default_value;
      delete descriptor._default_value;
    }
    if (
      Array.isArray(descriptor._enum) &&
      !Array.isArray(descriptor._options)
    ) {
      descriptor._options = descriptor._enum;
    }
    if (
      Array.isArray(descriptor._values) &&
      !Array.isArray(descriptor._options)
    ) {
      descriptor._options = descriptor._values;
    }
    schema[field_name] = descriptor;
  }

  return schema;
}

function read_optional_artifact_string(
  value: unknown,
  field_name: string,
): string | ArtifactExecutorError | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string") {
    return error_result(
      "E_XVIBE_ARTIFACT_REQUEST_INVALID",
      `${field_name} must be a string when provided`,
    );
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function validated_existing_entity_schema(input: {
  _entity: Record<string, any> | null;
  _entity_name: string;
  _requested_schema?: Record<string, any>;
}): Record<string, any> | ArtifactExecutorError {
  const entity = _xu.is_plain_object(input._entity) ? input._entity : null;
  if (!entity || !_xu.is_plain_object(entity._schema)) {
    if (input._requested_schema && Object.keys(input._requested_schema).length > 0) {
      return {};
    }
    return error_result(
      "E_XVIBE_ENTITY_SCHEMA_UNAVAILABLE",
      `Entity schema is unavailable: ${input._entity_name}`,
      { _entity: input._entity_name },
    );
  }

  const schema = validate_persisted_entity_schema_fields(
    entity._schema,
    input._requested_schema,
  );
  if (is_error_result(schema)) {
    if (input._requested_schema && Object.keys(input._requested_schema).length > 0) {
      return {};
    }
    return error_result(
      "E_XVIBE_ENTITY_SCHEMA_UNAVAILABLE",
      `Entity schema is invalid: ${input._entity_name}`,
      {
        _entity: input._entity_name,
        _error: schema._error,
      },
    );
  }

  return schema;
}

function missing_schema_fields(input: {
  _schema: Record<string, any>;
  _required_schema: Record<string, any>;
}): string[] {
  return Object.keys(input._required_schema)
    .filter((field_name) => !is_valid_schema_descriptor(input._schema[field_name]));
}

async function delete_entity_aliases(input: {
  _app_id: string;
  _env: string;
  _canonical_entity_name: string;
  _matched_entity_name?: string | null;
}): Promise<ArtifactExecutorError | null> {
  const aliases = new Set(entity_alias_ids(input._canonical_entity_name));
  if (input._matched_entity_name) aliases.add(input._matched_entity_name);
  aliases.delete(input._canonical_entity_name);

  for (const alias of aliases) {
    let response: any;
    try {
      response = await _x.execute({
        _module: "server-xvm",
        _op: "delete_entity",
        _params: {
          _app_id: input._app_id,
          _env: input._env,
          _entity_id: alias,
        },
      } as any);
    } catch (error) {
      return error_result(
        "E_XVIBE_SERVER_XVM_ERROR",
        "Failed to remove duplicate entity alias after canonical entity persistence",
        {
          _entity_name: input._canonical_entity_name,
          _alias_entity_name: alias,
          _error: error instanceof Error ? error.message : String(error),
        },
      );
    }
    if (_xu.is_plain_object(response) && response._ok === false) {
      const error_code =
        _xu.is_plain_object(response._error) && typeof response._error._code === "string"
          ? response._error._code
          : "";
      if (error_code === "E_XVM_ENTITY_NOT_FOUND") continue;
      return error_result(
        "E_XVIBE_SERVER_XVM_ERROR",
        "Failed to remove duplicate entity alias after canonical entity persistence",
        {
          _entity_name: input._canonical_entity_name,
          _alias_entity_name: alias,
          _error: response._result ?? response._error,
        },
      );
    }
  }

  return null;
}

function merge_entity_schema_fields(input: {
  _existing_schema: Record<string, any>;
  _requested_schema: Record<string, any>;
}): { _schema: Record<string, any>; _updated: boolean } {
  const schema = clone_json(input._existing_schema);
  let updated = false;

  const matching_existing_field = (field_name: string): string | undefined => {
    if (Object.prototype.hasOwnProperty.call(schema, field_name)) {
      return field_name;
    }
    const target = canonical_entity_id(field_name);
    return Object.keys(schema).find((existing_field_name) =>
      canonical_entity_id(existing_field_name) === target
    );
  };

  for (const [field_name, descriptor] of Object.entries(input._requested_schema)) {
    const existing_field_name = matching_existing_field(field_name);
    if (existing_field_name) {
      const next_descriptor = _xu.is_plain_object(schema[existing_field_name])
        ? { ...schema[existing_field_name], ...clone_json(descriptor) }
        : clone_json(descriptor);
      if (
        existing_field_name !== field_name ||
        JSON.stringify(schema[existing_field_name]) !== JSON.stringify(next_descriptor)
      ) {
        delete schema[existing_field_name];
        schema[field_name] = next_descriptor;
        updated = true;
      }
      continue;
    }

    schema[field_name] = clone_json(descriptor);
    updated = true;
  }

  return {
    _schema: schema,
    _updated: updated,
  };
}

function normalize_artifact_id(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/gu, "_")
    .replace(/_+/gu, "_")
    .replace(/-+/gu, "-")
    .replace(/^[_-]+|[_-]+$/gu, "");
}

function canonical_entity_id(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "_")
    .replace(/_+/gu, "_")
    .replace(/^_+|_+$/gu, "");
}

function entity_alias_ids(entity_name: string): string[] {
  const canonical = canonical_entity_id(entity_name);
  if (!canonical) return [];
  const aliases = new Set<string>([canonical]);
  aliases.add(canonical.replace(/_/gu, "-"));
  const xpell_id = _xu.normalize_id(entity_name);
  if (xpell_id) aliases.add(xpell_id);
  return Array.from(aliases);
}

function semantic_id_key(value: unknown): string {
  return canonical_entity_id(value).replace(/s$/u, "");
}

function read_semantic_string(
  value: unknown,
  keys: string[],
): string | undefined {
  if (!_xu.is_plain_object(value)) return undefined;
  const object = value as Record<string, any>;
  for (const key of keys) {
    const candidate = object[key];
    if (typeof candidate === "string" && candidate.trim().length > 0) {
      return candidate.trim();
    }
  }
  return undefined;
}

function read_semantic_array(value: unknown, keys: string[]): unknown[] {
  if (!_xu.is_plain_object(value)) return [];
  const object = value as Record<string, any>;
  for (const key of keys) {
    const candidate = object[key];
    if (Array.isArray(candidate)) return candidate;
  }
  return [];
}

function semantic_items(plan: unknown, keys: string[]): unknown[] {
  if (!_xu.is_plain_object(plan)) return [];
  const direct = read_semantic_array(plan, keys);
  if (direct.length > 0) return direct;

  const record = plan as Record<string, any>;
  const candidates = [
    record._semantic_generation_plan,
    record._confirmed_initial_plan,
    record._confirmed_semantic_plan,
    record._plan,
  ];
  for (const candidate of candidates) {
    const nested = read_semantic_array(candidate, keys);
    if (nested.length > 0) return nested;
  }
  return [];
}

function schema_descriptor_type(
  schema: Record<string, any>,
  field_name: string,
): string {
  const field = schema[field_name];
  if (!_xu.is_plain_object(field)) return "String";
  const raw_type =
    typeof field._type === "string"
      ? field._type
      : typeof field.type === "string"
        ? field.type
        : "String";
  return normalizeExecutionGraphFieldType(raw_type, field_name);
}

function schema_descriptor_options_raw(
  schema: Record<string, any>,
  field_name: string,
): unknown[] {
  const field = schema[field_name];
  if (!_xu.is_plain_object(field)) return [];
  const options =
    Array.isArray(field._options)
      ? field._options
      : Array.isArray(field._values)
        ? field._values
        : Array.isArray(field._enum)
          ? field._enum
          : [];
  return options.filter((option) => option !== undefined);
}

function schema_descriptor_options(
  schema: Record<string, any>,
  field_name: string,
): string[] {
  return schema_descriptor_options_raw(schema, field_name)
    .map((option) =>
      typeof option === "string"
        ? option.trim()
        : _xu.is_plain_object(option) && typeof option._value === "string"
          ? option._value.trim()
          : _xu.is_plain_object(option) && typeof option.value === "string"
            ? option.value.trim()
            : "",
    )
    .filter((option) => option.length > 0);
}

function schema_descriptor_default(
  schema: Record<string, any>,
  field_name: string,
): unknown {
  const field = schema[field_name];
  if (!_xu.is_plain_object(field)) return undefined;
  if (Object.prototype.hasOwnProperty.call(field, "_default")) {
    return field._default;
  }
  if (Object.prototype.hasOwnProperty.call(field, "_default_value")) {
    return field._default_value;
  }
  return undefined;
}

function schema_descriptor_required(
  schema: Record<string, any>,
  field_name: string,
): boolean | undefined {
  const field = schema[field_name];
  return _xu.is_plain_object(field) && typeof field._required === "boolean"
    ? field._required
    : undefined;
}

function schema_descriptor_label(
  schema: Record<string, any>,
  field_name: string,
): string | undefined {
  const field = schema[field_name];
  if (!_xu.is_plain_object(field)) return undefined;
  const raw = typeof field._name === "string"
    ? field._name
    : typeof field._label === "string"
      ? field._label
      : typeof field.label === "string"
        ? field.label
        : undefined;
  return raw?.trim() || undefined;
}

function semantic_label(value: string): string {
  const titled = title_from_id(value);
  return titled.length > 0 ? titled : value;
}

function singular_title(value: string): string {
  if (value.endsWith("ies")) return `${value.slice(0, -3)}y`;
  if (value.endsWith("s") && !value.endsWith("ss")) return value.slice(0, -1);
  return value;
}

function plural_title(value: string): string {
  if (value.endsWith("y")) return `${value.slice(0, -1)}ies`;
  if (value.endsWith("s")) return value;
  return `${value}s`;
}

function derive_item_title(input: {
  _entity_title: string;
  _list_title?: string;
}): string {
  const entity_title = input._entity_title.trim();
  const list_title = input._list_title?.trim() ?? "";
  const list_words = new Set(
    list_title
      .toLowerCase()
      .split(/\s+/u)
      .filter((word) => word.length > 0),
  );
  const entity_words = entity_title.split(/\s+/u);
  const filtered = entity_words.filter((word) => {
    const normalized = word.toLowerCase();
    return !list_words.has(normalized) || entity_words.length === 1;
  });
  return (filtered.length > 0 ? filtered : entity_words).join(" ");
}

function classify_semantic_flow(flow: Record<string, any>): SemanticGeneratedFlow["_kind"] | null {
  const id = read_semantic_string(flow, ["_id", "_flow_id", "id"]) ?? "";
  const label =
    read_semantic_string(flow, ["_label", "_title", "_name", "_description"]) ?? "";
  const text = `${id} ${label}`.toLowerCase();
  if (/\b(delete|remove)\b/u.test(text)) return "delete";
  if (/\b(edit|update)\b/u.test(text)) return "update";
  if (/\b(create|add|new)\b/u.test(text)) return "create";
  if (
    /\b(mark|complete|uncomplete|purchase|unpurchase|pack|unpack|resolve|reopen|cancel|schedule|archive|restore)\b/u.test(
      text,
    )
  ) {
    return "lifecycle";
  }
  return null;
}

function lifecycle_values_from_plan(plan: unknown, entity_name: string): {
  _field?: string;
  _default_value?: string;
  _values: string[];
} {
  const traits = semantic_items(plan, ["_semantic_traits", "_traits"]);
  const entity_key = semantic_id_key(entity_name);
  for (const trait of traits) {
    if (!_xu.is_plain_object(trait)) continue;
    const trait_record = trait as Record<string, any>;
    const type = read_semantic_string(trait_record, ["_type", "_trait", "_name"]) ?? "";
    if (!/lifecycle|status|state/u.test(type.toLowerCase())) continue;
    const trait_entity =
      read_semantic_string(trait_record, [
        "_entity",
        "_entity_name",
        "_entity_id",
        "_object_id",
      ]) ?? "";
    if (trait_entity && semantic_id_key(trait_entity) !== entity_key) continue;
    const states = read_semantic_array(trait_record, [
      "_states",
      "_values",
      "_lifecycle_values",
      "_allowed_values",
    ])
      .map((state) =>
        typeof state === "string"
          ? state
          : read_semantic_string(state, ["_id", "_value", "_name", "_state"]),
      )
      .filter((state): state is string => typeof state === "string")
      .map((state) => canonical_entity_id(state))
      .filter(Boolean);
    return {
      _field:
        canonical_entity_id(
          read_semantic_string(trait_record, [
            "_field",
            "_field_id",
            "_target_field",
            "_status_field",
          ]) ?? "",
        ) || undefined,
      _default_value:
        canonical_entity_id(
          read_semantic_string(trait_record, [
            "_default",
            "_default_value",
            "_source_value",
            "_initial_value",
          ]) ?? "",
        ) || states[0],
      _values: Array.from(new Set(states)),
    };
  }
  return { _values: [] };
}

function semantic_entity_plan(plan: unknown, entity_name: string): Record<string, any> | null {
  const entity_key = semantic_id_key(entity_name);
  for (const item of semantic_items(plan, ["_entities", "entities"])) {
    if (!_xu.is_plain_object(item)) continue;
    const item_record = item as Record<string, any>;
    const raw_id =
      read_semantic_string(item_record, ["_id", "_entity_name", "_name", "id"]) ??
      "";
    if (semantic_id_key(raw_id) === entity_key) return item_record;
  }
  return null;
}

function semantic_primary_view_title(plan: unknown, entity_name: string): string | undefined {
  const entity_key = semantic_id_key(entity_name);
  for (const item of semantic_items(plan, ["_views", "views"])) {
    if (!_xu.is_plain_object(item)) continue;
    const item_record = item as Record<string, any>;
    const id = read_semantic_string(item_record, ["_id", "_view_id", "_name", "id"]) ?? "";
    const text = `${id} ${read_semantic_string(item_record, ["_title", "_label", "_description"]) ?? ""}`;
    if (semantic_id_key(text).includes(entity_key.replace(/_item$/u, ""))) {
      return read_semantic_string(item_record, ["_title", "_label", "_name"]);
    }
  }
  return undefined;
}

function semantic_schema_field_match(
  raw_field_name: unknown,
  schema_fields: string[],
): string | undefined {
  const artifact_id = normalize_artifact_id(raw_field_name);
  const canonical_id = canonical_entity_id(raw_field_name);
  if (!artifact_id && !canonical_id) return undefined;
  return schema_fields.find((field_name) =>
    field_name === artifact_id ||
    field_name === canonical_id ||
    canonical_entity_id(field_name) === canonical_id
  );
}

function confirmed_field_names(input: {
  _schema: Record<string, any>;
  _entity_plan: Record<string, any> | null;
  _lifecycle_field?: string;
}): string[] {
  const schema_fields = entity_schema_field_names(input._schema);
  const confirmed = new Set<string>();
  const plan_fields = read_semantic_array(input._entity_plan, ["_fields", "fields"]);
  for (const field of plan_fields) {
    const name =
      typeof field === "string"
        ? field
        : read_semantic_string(field, ["_name", "_id", "name", "id"]);
    const matched = semantic_schema_field_match(name, schema_fields);
    if (matched) confirmed.add(matched);
  }
  if (
    plan_fields.length > 0 &&
    input._lifecycle_field &&
    schema_fields.includes(input._lifecycle_field)
  ) {
    confirmed.add(input._lifecycle_field);
  }
  return confirmed.size > 0
    ? schema_fields.filter((field_name) => confirmed.has(field_name))
    : schema_fields;
}

function semantic_field_label(input: {
  _schema: Record<string, any>;
  _field_name: string;
  _entity_plan: Record<string, any> | null;
}): string {
  const schema_label = schema_descriptor_label(input._schema, input._field_name);
  if (schema_label) return schema_label;

  const plan_fields = read_semantic_array(input._entity_plan, ["_fields", "fields"]);
  const schema_fields = [input._field_name];
  for (const field of plan_fields) {
    if (!_xu.is_plain_object(field)) continue;
    const name = semantic_schema_field_match(
      read_semantic_string(field, ["_name", "_id", "name", "id"]),
      schema_fields,
    );
    if (name !== input._field_name) continue;
    const label = read_semantic_string(field, ["_label", "_title", "label", "title"]);
    if (label) return label;
  }
  return semantic_label(input._field_name);
}

function build_semantic_fields(input: {
  _schema: Record<string, any>;
  _entity_plan: Record<string, any> | null;
  _lifecycle: { _field?: string; _default_value?: string; _values: string[] };
}): SemanticGeneratedField[] {
  const names = confirmed_field_names({
    _schema: input._schema,
    _entity_plan: input._entity_plan,
    _lifecycle_field: input._lifecycle._field,
  });
  const labels = new Set<string>();
  return names.map((field_name) => {
    const type = schema_descriptor_type(input._schema, field_name);
    const lifecycle_field = input._lifecycle._field === field_name;
    const enum_options = lifecycle_field
      ? input._lifecycle._values
      : schema_descriptor_options(input._schema, field_name);
    let control_type = "input";
    let input_type: string | undefined = "text";
    if (type === "Number") input_type = "number";
    if (type === "Boolean") input_type = "checkbox";
    if (type === "Date") input_type = "date";
    if (enum_options.length > 0 && !lifecycle_field) {
      control_type = "select";
      input_type = undefined;
    }
    const base_label = semantic_field_label({
      _schema: input._schema,
      _field_name: field_name,
      _entity_plan: input._entity_plan,
    });
    const label = labels.has(base_label) ? `${base_label} Value` : base_label;
    labels.add(label);
    return {
      _name: field_name,
      _label: label,
      _schema_type: type,
      _control_type: lifecycle_field ? "input" : control_type,
      ...(schema_descriptor_required(input._schema, field_name) !== undefined
        ? { _required: schema_descriptor_required(input._schema, field_name) }
        : {}),
      ...(lifecycle_field ? { _input_type: "hidden", _hidden: true } : {}),
      ...(!lifecycle_field && input_type ? { _input_type: input_type } : {}),
      ...(enum_options.length > 0
        ? { _options: lifecycle_field ? enum_options : schema_descriptor_options_raw(input._schema, field_name) }
        : {}),
      ...(schema_descriptor_default(input._schema, field_name) !== undefined
        ? { _default_value: schema_descriptor_default(input._schema, field_name) }
        : lifecycle_field && input._lifecycle._default_value
          ? { _default_value: input._lifecycle._default_value }
          : {}),
    };
  });
}

function semantic_flow_candidates(input: {
  _plan: unknown;
  _entity_name: string;
}): SemanticGeneratedFlow[] {
  const entity_key = semantic_id_key(input._entity_name);
  const entity_count = semantic_items(input._plan, ["_entities", "entities"]).length;
  const flows: SemanticGeneratedFlow[] = [];
  for (const item of semantic_items(input._plan, ["_flows", "flows", "_actions", "actions"])) {
    if (!_xu.is_plain_object(item)) continue;
    const item_record = item as Record<string, any>;
    const id = normalize_artifact_id(
      read_semantic_string(item_record, ["_id", "_flow_id", "_name", "id"]) ?? "",
    );
    if (!id) continue;
    const entity =
      read_semantic_string(item_record, [
        "_entity",
        "_entity_name",
        "_entity_id",
        "_object_id",
      ]) ?? "";
    if (entity && semantic_id_key(entity) !== entity_key) continue;
    const all_text = `${id} ${JSON.stringify(item_record)}`.toLowerCase();
    if (
      !entity &&
      entity_count > 1 &&
      !all_text.includes(entity_key.replace(/_item$/u, ""))
    ) {
      continue;
    }
    const kind = classify_semantic_flow(item_record);
    if (!kind) continue;
    flows.push({
      _id: id,
      _kind: kind,
      _label:
        read_semantic_string(item_record, ["_label", "_title", "_description"]) ??
        semantic_label(id),
      _target_field: canonical_entity_id(
        read_semantic_string(item_record, ["_target_field", "_field", "_field_id"]) ?? "",
      ) || undefined,
      _target_value:
        item_record._target_value ??
        read_semantic_string(item_record, ["_target", "_target_state", "_value"]),
      _source_value:
        item_record._source_value ??
        read_semantic_string(item_record, ["_source", "_source_state"]),
      _direction: read_semantic_string(item_record, [
        "_lifecycle_direction",
        "_direction",
      ]),
    });
  }
  return flows;
}

async function load_project_memory(input: {
  _app_id: string;
  _env: string;
}): Promise<Record<string, any> | null> {
  try {
    const response = await _x.execute({
      _module: "server-xvm",
      _op: "get-project-memory",
      _params: {
        _app_id: input._app_id,
        _env: input._env,
      },
    } as any);
    const result = _xu.is_plain_object(response?._result)
      ? response._result
      : response;
    if (_xu.is_plain_object(result?._project_memory)) {
      return result._project_memory as Record<string, any>;
    }
    if (_xu.is_plain_object(result?._memory)) {
      return result._memory as Record<string, any>;
    }
    if (_xu.is_plain_object(result)) return result as Record<string, any>;
  } catch (error) {
    _xlog.log("[xvibe] project memory unavailable for semantic artifact generation", {
      _app_id: input._app_id,
      _env: input._env,
      _error: error instanceof Error ? error.message : String(error),
    });
  }
  return null;
}

async function resolve_existing_flow_id(input: {
  _artifact_resolver: ArtifactResolver;
  _app_id: string;
  _env: string;
  _candidates: string[];
}): Promise<string | null> {
  const normalized = Array.from(
    new Set(input._candidates.map(normalize_artifact_id).filter(Boolean)),
  );
  for (const candidate of normalized) {
    try {
      if (
        await input._artifact_resolver.flowExists(
          input._app_id,
          input._env,
          candidate,
        )
      ) {
        return candidate;
      }
    } catch {
      continue;
    }
  }
  return null;
}

async function build_semantic_generated_context(input: {
  _app_id: string;
  _env: string;
  _entity_name: string;
  _schema: Record<string, any>;
  _artifact_resolver: ArtifactResolver;
}): Promise<SemanticGeneratedContext> {
  const memory = await load_project_memory({
    _app_id: input._app_id,
    _env: input._env,
  });
  const plan =
    memory?._semantic_generation_plan ??
    memory?._confirmed_initial_plan ??
    memory?._confirmed_semantic_plan ??
    memory;
  const entity_plan = semantic_entity_plan(plan, input._entity_name);
  const entity_title =
    read_semantic_string(entity_plan, ["_title", "_label", "_name"]) ??
    semantic_label(input._entity_name);
  const list_title =
    semantic_primary_view_title(plan, input._entity_name) ??
    `${plural_title(derive_item_title({ _entity_title: entity_title }))} List`;
  const item_title = singular_title(
    derive_item_title({ _entity_title: entity_title, _list_title: list_title }),
  );
  const lifecycle = lifecycle_values_from_plan(plan, input._entity_name);
  if (!lifecycle._field) {
    const schema_fields = entity_schema_field_names(input._schema);
    lifecycle._field = ["status", "state", "completed", "purchased", "packed", "resolved"]
      .find((field_name) => schema_fields.includes(field_name));
  }
  if (lifecycle._field && lifecycle._values.length === 0) {
    lifecycle._values = schema_descriptor_options(input._schema, lifecycle._field);
  }
  const fields = build_semantic_fields({
    _schema: input._schema,
    _entity_plan: entity_plan,
    _lifecycle: lifecycle,
  });
  const plan_flows = semantic_flow_candidates({
    _plan: plan,
    _entity_name: input._entity_name,
  });
  const flow_specs: SemanticGeneratedFlow[] = [];
  const generated_flow_candidates: Record<SemanticGeneratedFlow["_kind"], string[]> = {
    create: [`create-${input._entity_name}`],
    update: [`update-${input._entity_name}`, `edit-${input._entity_name}`],
    delete: [`delete-${input._entity_name}`, `remove-${input._entity_name}`],
    lifecycle: [],
  };
  for (const flow of plan_flows) {
    generated_flow_candidates[flow._kind].push(flow._id);
  }
  for (const kind of ["create", "update", "delete", "lifecycle"] as const) {
    const relevant_plan_flows = plan_flows.filter((flow) => flow._kind === kind);
    if (kind === "lifecycle") {
      for (const flow of relevant_plan_flows) {
        const existing = await resolve_existing_flow_id({
          _artifact_resolver: input._artifact_resolver,
          _app_id: input._app_id,
          _env: input._env,
          _candidates: [flow._id],
        });
        if (existing) flow_specs.push({ ...flow, _id: existing });
      }
      continue;
    }
    const existing = await resolve_existing_flow_id({
      _artifact_resolver: input._artifact_resolver,
      _app_id: input._app_id,
      _env: input._env,
      _candidates: generated_flow_candidates[kind],
    });
    if (existing) {
      const plan_flow =
        relevant_plan_flows.find((flow) => normalize_artifact_id(flow._id) === existing) ??
        relevant_plan_flows[0];
      flow_specs.push({
        _id: existing,
        _kind: kind,
        _label:
          plan_flow?._label ??
          (kind === "create"
            ? `Add ${item_title}`
            : kind === "update"
              ? `Edit ${item_title}`
              : `Delete ${item_title}`),
      });
    }
  }

  return {
    _entity_name: input._entity_name,
    _entity_title: entity_title,
    _item_title: item_title,
    _item_plural_title: plural_title(item_title),
    _list_title: list_title,
    _empty_text: `No ${plural_title(item_title).toLowerCase()} yet.`,
    _fields: fields,
    _flows: flow_specs,
  };
}

function server_xvm_apps_root(): string | ArtifactExecutorError {
  const get_module =
    (_x as unknown as { getModule?: (name: string) => unknown }).getModule;
  if (typeof get_module !== "function") {
    return error_result(
      "E_XVIBE_SERVER_XVM_ROOT_UNAVAILABLE",
      "server-xvm module lookup is unavailable",
    );
  }

  const server_xvm = get_module.call(_x, "server-xvm") as
    | { _apps_root?: unknown }
    | undefined;
  if (!server_xvm || typeof server_xvm._apps_root !== "string") {
    return error_result(
      "E_XVIBE_SERVER_XVM_ROOT_UNAVAILABLE",
      "server-xvm apps root is unavailable",
    );
  }

  return server_xvm._apps_root;
}

function entity_file_path(input: {
  _app_id: string;
  _env: string;
  _entity_name: string;
}): string | ArtifactExecutorError {
  const apps_root = server_xvm_apps_root();
  if (typeof apps_root !== "string") {
    return apps_root;
  }

  return path.resolve(
    apps_root,
    input._env,
    input._app_id,
    "entities",
    `${input._entity_name}.json`,
  );
}

function flow_file_path(input: {
  _app_id: string;
  _env: string;
  _flow_id: string;
}): string | ArtifactExecutorError {
  const apps_root = server_xvm_apps_root();
  if (typeof apps_root !== "string") {
    return apps_root;
  }

  return path.resolve(
    apps_root,
    input._env,
    input._app_id,
    "flows",
    `${input._flow_id}.json`,
  );
}

function view_file_path(input: {
  _app_id: string;
  _env: string;
  _view_id: string;
}): string | ArtifactExecutorError {
  const apps_root = server_xvm_apps_root();
  if (typeof apps_root !== "string") {
    return apps_root;
  }

  return path.resolve(
    apps_root,
    input._env,
    input._app_id,
    "views",
    `${input._view_id}.json`,
  );
}

async function load_entity_schema(input: {
  _app_id: string;
  _env: string;
  _entity_name: string;
  _artifact_resolver: ArtifactResolver;
}): Promise<Record<string, any> | ArtifactExecutorError> {
  const entity = await input._artifact_resolver.getEntity(
    input._app_id,
    input._env,
    input._entity_name,
  );
  if (!_xu.is_plain_object(entity) || !_xu.is_plain_object(entity._schema)) {
    return error_result(
      "E_XVIBE_ENTITY_SCHEMA_UNAVAILABLE",
      `Entity schema is unavailable: ${input._entity_name}`,
      { _entity: input._entity_name },
    );
  }

  const schema = entity._schema as Record<string, any>;
  const field_count = Object.keys(schema).filter(
    (field_name) => !RESERVED_ENTITY_FIELDS.has(field_name),
  ).length;
  _xlog.log("[xvibe] entity schema loaded", {
    _entity: input._entity_name,
    _field_count: field_count,
  });

  return schema;
}

async function load_form_entity_schema(input: {
  _app_id: string;
  _env: string;
  _entity_name: string;
  _artifact_resolver: ArtifactResolver;
}): Promise<Record<string, any> | ArtifactExecutorError> {
  const entity = await input._artifact_resolver.getEntity(
    input._app_id,
    input._env,
    input._entity_name,
  );
  if (!_xu.is_plain_object(entity) || !_xu.is_plain_object(entity._schema)) {
    return error_result(
      "E_XVIBE_ENTITY_SCHEMA_UNAVAILABLE",
      `Entity schema is unavailable: ${input._entity_name}`,
      { _entity: input._entity_name },
    );
  }

  const schema = entity._schema as Record<string, any>;
  const field_count = Object.keys(schema).filter(
    (field_name) => !RESERVED_ENTITY_FIELDS.has(field_name),
  ).length;
  _xlog.log("[xvibe] form entity schema loaded", {
    _entity: input._entity_name,
    _field_count: field_count,
  });

  return schema;
}

async function load_table_entity_schema(input: {
  _app_id: string;
  _env: string;
  _entity_name: string;
  _artifact_resolver: ArtifactResolver;
}): Promise<Record<string, any> | ArtifactExecutorError> {
  const entity = await input._artifact_resolver.getEntity(
    input._app_id,
    input._env,
    input._entity_name,
  );
  if (!_xu.is_plain_object(entity) || !_xu.is_plain_object(entity._schema)) {
    return error_result(
      "E_XVIBE_ENTITY_SCHEMA_UNAVAILABLE",
      `Entity schema is unavailable: ${input._entity_name}`,
      { _entity: input._entity_name },
    );
  }

  const schema = entity._schema as Record<string, any>;
  const field_count = Object.keys(schema).filter(
    (field_name) => !RESERVED_ENTITY_FIELDS.has(field_name),
  ).length;
  _xlog.log("[xvibe] table entity schema loaded", {
    _entity: input._entity_name,
    _field_count: field_count,
  });

  return schema;
}

function generate_entity_add_payload(
  schema: Record<string, any>,
): { _data: Record<string, string>; _mapped_fields: string[] } {
  const data: Record<string, string> = {};
  const mapped_fields: string[] = [];

  for (const field_name of Object.keys(schema)) {
    if (RESERVED_ENTITY_FIELDS.has(field_name)) {
      continue;
    }

    data[field_name] = `$event.${field_name}`;
    mapped_fields.push(field_name);
  }

  _xlog.log("[xvibe] flow payload generated", {
    _mapped_fields: mapped_fields,
  });

  return {
    _data: data,
    _mapped_fields: mapped_fields,
  };
}

function generate_entity_update_payload(
  schema: Record<string, any>,
): { _updates: Record<string, string>; _mapped_fields: string[] } {
  const updates: Record<string, string> = {};
  const mapped_fields: string[] = [];

  for (const field_name of Object.keys(schema)) {
    if (RESERVED_ENTITY_FIELDS.has(field_name)) {
      continue;
    }

    updates[field_name] = `$event._patch.${field_name}`;
    mapped_fields.push(field_name);
  }

  _xlog.log("[xvibe] update flow payload generated", {
    _mapped_fields: mapped_fields,
  });

  return {
    _updates: updates,
    _mapped_fields: mapped_fields,
  };
}

function entity_schema_field_names(schema: Record<string, any>): string[] {
  return Object.keys(schema).filter(
    (field_name) => !RESERVED_ENTITY_FIELDS.has(field_name),
  );
}

function command_flow_step(
  id: string,
  module_name: string,
  op: string,
  params: Record<string, any>,
): Record<string, any> {
  return {
    _id: id,
    _command: {
      _module: module_name,
      _op: op,
      _params: params,
    },
  };
}

function read_optional_flow_metadata_string(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : undefined;
}

function schema_field_type(schema: Record<string, any>, field_name: string): string {
  const field = schema[field_name];
  if (!_xu.is_plain_object(field)) return "";
  return typeof field._type === "string" ? field._type.toLowerCase() : "";
}

function schema_field_is_boolean(schema: Record<string, any>, field_name: string): boolean {
  const type = schema_field_type(schema, field_name);
  return type === "boolean" || type === "bool";
}

function resolve_lifecycle_target_field(input: {
  _schema: Record<string, any>;
  _requested_field?: string;
  _target_value: unknown;
  _source_value?: unknown;
}): string | ArtifactExecutorError {
  const field_names = entity_schema_field_names(input._schema);
  const requested = normalize_artifact_id(input._requested_field);
  if (requested && field_names.includes(requested)) return requested;

  const target = normalize_artifact_id(
    typeof input._target_value === "string" ? input._target_value : "",
  );
  const source = normalize_artifact_id(
    typeof input._source_value === "string" ? input._source_value : "",
  );
  const candidates = [
    target,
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
    source,
  ].filter(Boolean);
  const match = candidates.find((candidate) => field_names.includes(candidate));
  if (match) return match;

  const boolean_match = field_names.find((field_name) =>
    ["completed", "complete", "purchased", "packed", "cancelled", "canceled", "resolved"].includes(field_name) &&
    schema_field_is_boolean(input._schema, field_name)
  );
  if (boolean_match) return boolean_match;

  return error_result(
    "E_XVIBE_ARTIFACT_REQUEST_INVALID",
    "Semantic lifecycle flow cannot be represented by the entity schema: no compatible lifecycle field.",
    {
      _requested_field: requested || undefined,
      _target_value: input._target_value,
      _available_fields: field_names,
    },
  );
}

function boolean_lifecycle_value(input: {
  _field_name: string;
  _target_value: unknown;
  _source_value?: unknown;
  _direction?: string;
}): boolean {
  if (typeof input._target_value === "boolean") return input._target_value;
  if (input._direction === "reverse") return false;
  const target = normalize_artifact_id(
    typeof input._target_value === "string" ? input._target_value : "",
  );
  const field = normalize_artifact_id(input._field_name);
  if (
    target.startsWith("un") ||
    ["active", "incomplete", "needed", "open", "scheduled", "unpacked", "unpurchased", "not_purchased"].includes(target)
  ) {
    return false;
  }
  if (target && (field.includes(target) || target.includes(field))) return true;
  return true;
}

function resolve_lifecycle_patch(input: {
  _schema: Record<string, any>;
  _artifact_request: Record<string, any>;
}): { _field_name: string; _value: unknown } | ArtifactExecutorError {
  if (input._artifact_request._target_value === undefined) {
    return error_result(
      "E_XVIBE_ARTIFACT_REQUEST_INVALID",
      "_artifact_request._target_value is required for entity-lifecycle-transition flow requests",
    );
  }
  if (!is_json_compatible(input._artifact_request._target_value)) {
    return error_result(
      "E_XVIBE_ARTIFACT_REQUEST_INVALID",
      "_artifact_request._target_value must be JSON-compatible",
    );
  }
  const field = resolve_lifecycle_target_field({
    _schema: input._schema,
    _requested_field: read_optional_flow_metadata_string(input._artifact_request._target_field),
    _target_value: input._artifact_request._target_value,
    _source_value: input._artifact_request._source_value,
  });
  if (typeof field !== "string") return field;
  const value = schema_field_is_boolean(input._schema, field)
    ? boolean_lifecycle_value({
      _field_name: field,
      _target_value: input._artifact_request._target_value,
      _source_value: input._artifact_request._source_value,
      _direction: read_optional_flow_metadata_string(input._artifact_request._lifecycle_direction),
    })
    : input._artifact_request._target_value;
  return {
    _field_name: field,
    _value: value,
  };
}

function generate_entity_flow_payload(input: {
  _app_id: string;
  _env: string;
  _flow_id: string;
  _action: string;
  _entity_name: string;
  _schema: Record<string, any>;
  _artifact_request: Record<string, any>;
}): Record<string, any> | ArtifactExecutorError {
  if (input._action === "entity-add") {
    const payload = generate_entity_add_payload(input._schema);
    return {
      _id: input._flow_id,
      _steps: [
        command_flow_step(`add-${input._entity_name}`, "entity-manager", "add", {
          _app_id: input._app_id,
          _env: input._env,
          _entity: input._entity_name,
          _data: payload._data,
          _mapped_fields: payload._mapped_fields,
        }),
      ],
    };
  }

  if (input._action === "entity-update") {
    const payload = generate_entity_update_payload(input._schema);
    return {
      _id: input._flow_id,
      _steps: [
        command_flow_step(`update-${input._entity_name}`, "entity-manager", "update", {
          _app_id: input._app_id,
          _env: input._env,
          _entity: input._entity_name,
          _filter: {
            _id: "$event._id",
          },
          _updates: payload._updates,
          _mapped_fields: payload._mapped_fields,
        }),
      ],
    };
  }

  if (input._action === "entity-delete") {
    return {
      _id: input._flow_id,
      _steps: [
        command_flow_step(`delete-${input._entity_name}`, "entity-manager", "delete", {
          _app_id: input._app_id,
          _env: input._env,
          _entity: input._entity_name,
          _id: "$event._id",
        }),
      ],
    };
  }

  if (input._action === "entity-lifecycle-transition") {
    const patch = resolve_lifecycle_patch({
      _schema: input._schema,
      _artifact_request: input._artifact_request,
    });
    if (is_error_result(patch)) return patch;
    return {
      _id: input._flow_id,
      _steps: [
        command_flow_step(`update-${input._entity_name}-${patch._field_name}`, "entity-manager", "update", {
          _app_id: input._app_id,
          _env: input._env,
          _entity: input._entity_name,
          _filter: {
            _id: "$event._id",
          },
          _updates: {
            [patch._field_name]: patch._value,
          },
        }),
      ],
    };
  }

  if (input._action === "entity-assign") {
    const target_field =
      normalize_artifact_id(input._artifact_request._target_field) ||
      normalize_artifact_id(input._artifact_request._assignment_field) ||
      "owner";
    if (!entity_schema_field_names(input._schema).includes(target_field)) {
      return error_result(
        "E_XVIBE_ARTIFACT_REQUEST_INVALID",
        "Semantic assignment flow cannot be represented by the entity schema: assignment field is missing.",
        {
          _entity_name: input._entity_name,
          _target_field: target_field,
        },
      );
    }
    return {
      _id: input._flow_id,
      _steps: [
        command_flow_step(`assign-${input._entity_name}-${target_field}`, "entity-manager", "update", {
          _app_id: input._app_id,
          _env: input._env,
          _entity: input._entity_name,
          _id: "$event._id",
          _patch: {
            [target_field]: `$event.${target_field}`,
          },
        }),
      ],
    };
  }

  if (input._action === "entity-select") {
    const selection_key =
      read_optional_flow_metadata_string(input._artifact_request._selection_key) ??
      `${input._entity_name}:selected_id`;
    return {
      _id: input._flow_id,
      _steps: [
        command_flow_step(`select-${input._entity_name}`, "xd", "set", {
          key: selection_key,
          value: "$event._id",
          source: `flow:${input._flow_id}`,
        }),
      ],
    };
  }

  return error_result(
    "E_XVIBE_ARTIFACT_OPERATION_UNSUPPORTED",
    "Unsupported semantic flow artifact action",
    { _action: input._action },
  );
}

function matching_create_flow_id(entity_name: string): string {
  return `create-${entity_name}`;
}

function form_field_data_output(view_id: string, field_name: string): string {
  return `form.${view_id}.${field_name}`;
}

function generate_form_flow_payload(
  view_id: string,
  fields: SemanticGeneratedField[],
): Record<string, any> {
  return Object.fromEntries(
    fields.map((field) => [
      field._name,
      field._default_value !== undefined
        ? field._default_value
        : `$xdata.${form_field_data_output(view_id, field._name)}`,
    ]),
  );
}

function generate_form_reset_commands(
  view_id: string,
  fields: SemanticGeneratedField[],
): Record<string, any>[] {
  const source = `xvibe:form-reset:${view_id}`;

  return fields.map((field) =>
    field._default_value !== undefined
      ? {
          _module: "xd",
          _op: "set",
          _params: {
            key: form_field_data_output(view_id, field._name),
            value: field._default_value,
            source,
          },
        }
      : {
          _module: "xd",
          _op: "delete",
          _params: {
            key: form_field_data_output(view_id, field._name),
            source,
          },
        },
  );
}

function title_from_id(value: string): string {
  return value
    .split(/[-_\s]+/u)
    .filter((part) => part.length > 0)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function option_value(option: unknown): unknown {
  if (_xu.is_plain_object(option)) {
    if (Object.prototype.hasOwnProperty.call(option, "_value")) {
      return option._value;
    }
    if (Object.prototype.hasOwnProperty.call(option, "value")) {
      return option.value;
    }
  }
  return option;
}

function option_label(option: unknown): string {
  if (_xu.is_plain_object(option)) {
    const label =
      typeof option._label === "string"
        ? option._label
        : typeof option.label === "string"
          ? option.label
          : typeof option._name === "string"
            ? option._name
            : undefined;
    if (label?.trim()) return label.trim();
  }
  const value = option_value(option);
  return typeof value === "string" ? semantic_label(value) : String(value);
}

function generate_form_view(input: {
  _view_id: string;
  _entity_name: string;
  _schema: Record<string, any>;
  _flow_id?: string | null;
  _success_view_id?: string | null;
  _semantic_context: SemanticGeneratedContext;
}): Record<string, any> {
  const fields = input._semantic_context._fields;
  const refresh_command = {
    _module: "entity-client",
    _op: "find",
    _params: {
      _entity: input._entity_name,
      _filter: {},
      _output: `${input._entity_name}.records`,
    },
  };
  const submit_button: Record<string, any> = {
    _id: `${input._view_id}-submit`,
    _type: "button",
    _text: `Add ${input._semantic_context._item_title}`,
    type: "button",
  };

  if (input._flow_id) {
    submit_button._flow = {
      _id: input._flow_id,
      _payload: generate_form_flow_payload(input._view_id, fields),
      _payload_types: Object.fromEntries(
        fields.map((field) => [field._name, field._schema_type]),
      ),
    };
    submit_button._flow_event = "click";
    submit_button._on_success = [
      ...generate_form_reset_commands(input._view_id, fields),
      refresh_command,
      {
        _module: "xui",
        _op: "toast",
        _params: {
          _tone: "success",
          _message: `${input._semantic_context._item_title} added.`,
        },
      },
    ];
    submit_button._on_error = {
      _module: "xui",
      _op: "toast",
      _params: {
        _tone: "error",
        _message: `Could not add ${input._semantic_context._item_title.toLowerCase()}.`,
      },
    };
  }

  const submit_metadata = input._flow_id
    ? {
        _flow: input._flow_id,
        _running: true,
        _payload: generate_form_flow_payload(input._view_id, fields),
        _payload_types: Object.fromEntries(
          fields.map((field) => [field._name, field._schema_type]),
        ),
        _reset_on_success: true,
        _refresh_after_success: refresh_command,
        _success_feedback: `${input._semantic_context._item_title} added.`,
        _failure_feedback: `Could not add ${input._semantic_context._item_title.toLowerCase()}.`,
        ...(input._success_view_id
          ? { _success_view: input._success_view_id }
          : {}),
      }
    : undefined;

  return {
    _id: input._view_id,
    _type: "view",
    _on_mount: generate_form_reset_commands(input._view_id, fields),
    _children: [
      {
        _id: `${input._view_id}-style`,
        _type: "style-sheet",
        _rules: {
          ".xvibe-generated-form": {
            display: "grid",
            gap: "12px",
          },
          ".xvibe-generated-form-field": {
            display: "grid",
            gap: "4px",
          },
        },
      },
      {
        _id: `${input._view_id}-title`,
        _type: "label",
        _text: `Add ${input._semantic_context._item_title}`,
      },
      {
        _id: `${input._view_id}-form`,
        _type: "form",
        _class: "xvibe-generated-form",
        ...(submit_metadata ? { _submit: submit_metadata } : {}),
        _children: [
          ...fields.map((field) => ({
            _id: `${input._view_id}-field-${field._name}`,
            _type: "field",
            _class: "xvibe-generated-form-field",
            _label: field._label,
            _field: field._name,
            ...(field._required !== undefined ? { _required: field._required } : {}),
            ...(field._hidden ? { _hidden: true } : {}),
            ...(field._default_value !== undefined
              ? { _default_value: field._default_value }
              : {}),
            _control:
              field._control_type === "select"
                ? {
                    _type: "select",
                    _name: field._name,
                    _options: (field._options ?? []).map((option) => ({
                      _label: option_label(option),
                      _value: option_value(option),
                    })),
                    ...(field._required !== undefined
                      ? { _required: field._required }
                      : {}),
                    ...(field._default_value !== undefined
                      ? { _value: field._default_value }
                      : {}),
                    _data_output: form_field_data_output(
                      input._view_id,
                      field._name,
                    ),
                    _update_data_source_event: "change",
                  }
                : {
                    _type: "input",
                    _input_type: field._input_type ?? "text",
                    _name: field._name,
                    _placeholder: field._hidden ? "" : field._label,
                    ...(field._required !== undefined
                      ? { _required: field._required }
                      : {}),
                    ...(field._default_value !== undefined
                      ? { _value: field._default_value }
                      : {}),
                    _value_type: field._schema_type,
                    _data_output: form_field_data_output(
                      input._view_id,
                      field._name,
                    ),
                    _update_data_source_event:
                      field._input_type === "checkbox" ? "change" : "input",
                  },
          })),
          submit_button,
        ],
      },
    ],
  };
}

function generate_table_view(input: {
  _view_id: string;
  _entity_name: string;
  _schema: Record<string, any>;
  _semantic_context: SemanticGeneratedContext;
}): Record<string, any> {
  const fields = input._semantic_context._fields;
  const data_source = `${input._entity_name}.records`;
  const create_view_id = `create-${input._entity_name}`;
  const refresh_command = {
    _module: "entity-client",
    _op: "find",
    _params: {
      _entity: input._entity_name,
      _filter: {},
      _output: data_source,
    },
  };
  const create_flow = input._semantic_context._flows.find(
    (flow) => flow._kind === "create",
  );
  const row_actions = input._semantic_context._flows
    .filter((flow) => flow._kind !== "create")
    .map((flow) => ({
      _id: `${input._view_id}-row-${flow._kind}-${flow._id}`,
      _label: flow._label,
      _flow: {
        _id: flow._id,
        _payload: {
          _id: "$row._id",
          ...(flow._kind === "update" ? { _patch: "$row._patch" } : {}),
        },
      },
      _flow_event: "click",
      _requires_record_id: true,
      _record_id: "$row._id",
      _refresh_after_success: refresh_command,
    }));

  return {
    _id: input._view_id,
    _type: "view",
    _on_mount: {
      _module: "entity-client",
      _op: "find",
      _params: {
        _entity: input._entity_name,
        _filter: {},
        _output: data_source,
      },
    },
    _children: [
      {
        _id: `${input._view_id}-title`,
        _type: "label",
        _text: input._semantic_context._list_title,
      },
      {
        _id: `${input._view_id}-toolbar`,
        _type: "toolbar",
        _children: [
          {
            _id: `${input._view_id}-new`,
            _type: "button",
            _text: `Add ${input._semantic_context._item_title}`,
            ...(create_flow
              ? {
                  _flow: {
                    _id: create_flow._id,
                    _payload: {},
                  },
                }
              : {}),
            _on: {
              click: {
                _module: "xvm",
                _op: "navigate",
                _params: {
                  _to: create_view_id,
                },
              },
            },
          },
        ],
      },
      {
        _id: `${input._view_id}-table`,
        _type: "table",
        _data_source: data_source,
        _entity: input._entity_name,
        _empty_text: input._semantic_context._empty_text,
        _refresh_after_actions: true,
        _columns: [
          ...fields.map((field) => ({
            _key: field._name,
            _label: field._label,
            _value_type: field._schema_type,
            ...(field._required !== undefined ? { _required: field._required } : {}),
            ...(field._options ? { _options: field._options } : {}),
          })),
          ...(row_actions.length > 0
            ? [
                {
                  _key: "_actions",
                  _label: "Actions",
                  _type: "actions",
                  _actions: row_actions,
                },
              ]
            : []),
        ],
        ...(row_actions.length > 0 ? { _row_actions: row_actions } : {}),
      },
    ],
  };
}

function collect_child_xui_nodes(
  value: unknown,
  collected: Record<string, any>[] = [],
): Record<string, any>[] {
  if (!_xu.is_plain_object(value)) return collected;
  collected.push(value as Record<string, any>);
  const children = (value as Record<string, any>)._children;
  if (Array.isArray(children)) {
    for (const child of children) {
      collect_child_xui_nodes(child, collected);
    }
  }
  return collected;
}

function validate_generated_table_view(input: {
  _view: Record<string, any>;
  _view_id: string;
  _entity_name: string;
  _fields: SemanticGeneratedField[];
}): ArtifactExecutorError | null {
  const errors: string[] = [];
  const view = input._view;
  const data_source = `${input._entity_name}.records`;
  const create_view_id = `create-${input._entity_name}`;
  const table = find_xui_node_by_id(view, `${input._view_id}-table`);
  const create_button = find_xui_node_by_id(view, `${input._view_id}-new`);

  if (view._id !== input._view_id) {
    errors.push(`view_id_mismatch:${String(view._id)}`);
  }
  if (view._type !== "view") {
    errors.push("view_type_must_be_view");
  }
  if (
    !_xu.is_plain_object(view._on_mount) ||
    view._on_mount._module !== "entity-client" ||
    view._on_mount._op !== "find" ||
    !_xu.is_plain_object(view._on_mount._params) ||
    view._on_mount._params._entity !== input._entity_name ||
    view._on_mount._params._output !== data_source
  ) {
    errors.push("missing_entity_client_find_binding");
  }
  if (input._fields.length === 0) {
    errors.push("table_requires_confirmed_schema_fields");
  }
  if (!_xu.is_plain_object(table)) {
    errors.push("table_node_missing");
  } else {
    if (table._type !== "table") errors.push("table_node_type_invalid");
    if (table._entity !== input._entity_name) errors.push("table_entity_binding_invalid");
    if (table._data_source !== data_source) errors.push("table_data_source_invalid");
    if (typeof table._empty_text !== "string" || table._empty_text.trim().length === 0) {
      errors.push("table_empty_state_missing");
    }
    const columns = Array.isArray(table._columns) ? table._columns : [];
    const data_columns = columns.filter((column) =>
      _xu.is_plain_object(column) && column._key !== "_actions"
    );
    const expected = input._fields.map((field) => field._name);
    const actual = data_columns.map((column) =>
      _xu.is_plain_object(column) ? column._key : undefined
    );
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      errors.push("table_columns_do_not_match_confirmed_fields");
    }
    for (const column of data_columns) {
      if (!_xu.is_plain_object(column)) {
        errors.push("table_column_invalid");
        continue;
      }
      if (typeof column._key !== "string" || column._key.trim().length === 0) {
        errors.push("table_column_key_missing");
      }
      if (typeof column._label !== "string" || column._label.trim().length === 0) {
        errors.push("table_column_label_missing");
      }
      if (typeof column._value_type !== "string" || column._value_type.trim().length === 0) {
        errors.push("table_column_value_type_missing");
      }
    }
  }
  if (!_xu.is_plain_object(create_button)) {
    errors.push("create_action_missing");
  } else if (
    !_xu.is_plain_object(create_button._on) ||
    !_xu.is_plain_object(create_button._on.click) ||
    create_button._on.click._module !== "xvm" ||
    create_button._on.click._op !== "navigate" ||
    !_xu.is_plain_object(create_button._on.click._params) ||
    create_button._on.click._params._to !== create_view_id
  ) {
    errors.push("create_action_navigation_invalid");
  }

  for (const node of collect_child_xui_nodes(view)) {
    if (Object.prototype.hasOwnProperty.call(node, "type")) {
      errors.push(`unsupported_xui_field:type:${String(node._id ?? "")}`);
    }
    const type = typeof node._type === "string" ? node._type : "";
    if (!["view", "label", "toolbar", "button", "table"].includes(type)) {
      errors.push(`unsupported_xui_type:${type || "missing"}`);
    }
  }

  if (errors.length === 0) return null;
  return error_result(
    "E_XVIBE_TABLE_ARTIFACT_INVALID",
    "Generated table view failed validation",
    {
      _view_id: input._view_id,
      _entity_name: input._entity_name,
      _errors: Array.from(new Set(errors)),
    },
  );
}

function existing_form_view_has_confirmed_fields(input: {
  _view: Record<string, any>;
  _view_id: string;
  _fields: SemanticGeneratedField[];
}): boolean {
  if (input._fields.length === 0) return false;
  const form = find_xui_node_by_id(input._view, `${input._view_id}-form`);
  if (!_xu.is_plain_object(form)) return false;
  return input._fields.every((field) =>
    Boolean(find_xui_node(input._view, (node) =>
      node._field === field._name ||
      node._id === `${input._view_id}-field-${field._name}` ||
      (_xu.is_plain_object(node._control) && node._control._name === field._name)
    ))
  );
}

function clone_json<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function generated_form_field(
  view_id: string,
  field_name: string,
  schema_type = "String",
): Record<string, any> {
  const input_type =
    schema_type === "Number"
      ? "number"
      : schema_type === "Boolean"
        ? "checkbox"
        : schema_type === "Date"
          ? "date"
          : "text";
  return {
    _id: `${view_id}-field-${field_name}`,
    _type: "field",
    _class: "xvibe-generated-form-field",
    _label: title_from_id(field_name),
    _field: field_name,
    _control: {
      _type: "input",
      _input_type: input_type,
      _name: field_name,
      _placeholder: title_from_id(field_name),
      _value_type: schema_type,
      _data_output: form_field_data_output(view_id, field_name),
      _update_data_source_event: input_type === "checkbox" ? "change" : "input",
    },
  };
}

function find_xui_node(
  value: unknown,
  predicate: (node: Record<string, any>) => boolean,
): Record<string, any> | null {
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = find_xui_node(item, predicate);
      if (found) return found;
    }
    return null;
  }

  if (!_xu.is_plain_object(value)) {
    return null;
  }

  const node = value as Record<string, any>;
  if (predicate(node)) {
    return node;
  }

  return find_xui_node(node._children, predicate);
}

function find_xui_node_by_id(
  value: unknown,
  id: string,
): Record<string, any> | null {
  return find_xui_node(value, (node) => node._id === id);
}

function find_xui_node_by_type(
  value: unknown,
  type: string,
): Record<string, any> | null {
  return find_xui_node(value, (node) => node._type === type);
}

function ensure_form_reset_command(
  view: Record<string, any>,
  view_id: string,
  field_name: string,
): boolean {
  const reset_command = generate_form_reset_commands(view_id, [
    {
      _name: field_name,
      _label: title_from_id(field_name),
      _schema_type: "String",
      _control_type: "input",
      _input_type: "text",
    },
  ])[0];
  const reset_key = reset_command._params.key;
  const existing_on_mount = view._on_mount;

  if (!Array.isArray(existing_on_mount)) {
    view._on_mount =
      existing_on_mount === undefined
        ? [reset_command]
        : [existing_on_mount, reset_command];
    return true;
  }

  const already_resets_field = existing_on_mount.some(
    (command: unknown) =>
      _xu.is_plain_object(command) &&
      command._module === "xd" &&
      command._op === "delete" &&
      _xu.is_plain_object(command._params) &&
      command._params.key === reset_key,
  );
  if (already_resets_field) {
    return false;
  }

  existing_on_mount.push(reset_command);
  return true;
}

function ensure_form_field(
  form: Record<string, any>,
  view_id: string,
  field_name: string,
): boolean {
  const children = Array.isArray(form._children) ? form._children : [];
  form._children = children;

  const has_field = children.some(
    (child: unknown) =>
      _xu.is_plain_object(child) &&
      (child._field === field_name ||
        child._id === `${view_id}-field-${field_name}`),
  );
  if (has_field) {
    return false;
  }

  const submit_index = children.findIndex(
    (child: unknown) =>
      _xu.is_plain_object(child) &&
      (child._id === `${view_id}-submit` || child._type === "button"),
  );
  const field = generated_form_field(view_id, field_name);
  if (submit_index >= 0) {
    children.splice(submit_index, 0, field);
  } else {
    children.push(field);
  }
  return true;
}

function ensure_form_submit_payload(
  form: Record<string, any>,
  view_id: string,
  field_name: string,
): boolean {
  const children = Array.isArray(form._children) ? form._children : [];
  const submit = children.find(
    (child: unknown) =>
      _xu.is_plain_object(child) &&
      (child._id === `${view_id}-submit` || child._type === "button"),
  );
  if (!_xu.is_plain_object(submit) || !_xu.is_plain_object(submit._flow)) {
    return false;
  }

  if (!_xu.is_plain_object(submit._flow._payload)) {
    submit._flow._payload = {};
  }

  if (submit._flow._payload[field_name] !== undefined) {
    return false;
  }

  submit._flow._payload[field_name] =
    `$xdata.${form_field_data_output(view_id, field_name)}`;
  return true;
}

function ensure_table_column(
  table: Record<string, any>,
  field_name: string,
): boolean {
  const columns = Array.isArray(table._columns) ? table._columns : [];
  table._columns = columns;

  const has_column = columns.some(
    (column: unknown) =>
      _xu.is_plain_object(column) &&
      (column._key === field_name || column.key === field_name),
  );
  if (has_column) {
    return false;
  }

  columns.push({
    _key: field_name,
    _label: title_from_id(field_name),
  });
  return true;
}

function ensure_create_flow_payload(
  flow: Record<string, any>,
  entity_name: string,
  field_name: string,
): boolean {
  const steps = Array.isArray(flow._steps) ? flow._steps : [];
  for (const step of steps) {
    if (!_xu.is_plain_object(step) || !_xu.is_plain_object(step._command)) {
      continue;
    }

    const command = step._command;
    if (command._module !== "entity-manager" || command._op !== "add") {
      continue;
    }

    if (!_xu.is_plain_object(command._params)) {
      continue;
    }

    if (command._params._entity !== entity_name) {
      continue;
    }

    if (command._params._data === undefined) {
      command._params._data = {};
    }

    if (!_xu.is_plain_object(command._params._data)) {
      return false;
    }

    if (command._params._data[field_name] !== undefined) {
      return false;
    }

    command._params._data[field_name] = `$event.${field_name}`;
    return true;
  }

  return false;
}

function has_own_field(value: Record<string, any>, field_name: string): boolean {
  return Object.prototype.hasOwnProperty.call(value, field_name);
}

function rename_reference_string(
  value: unknown,
  old_field: string,
  new_field: string,
): unknown {
  if (value === `$event.${old_field}`) {
    return `$event.${new_field}`;
  }

  if (typeof value !== "string") {
    return value;
  }

  const old_form_suffix = `.${old_field}`;
  if (value.endsWith(old_form_suffix)) {
    return `${value.slice(0, -old_field.length)}${new_field}`;
  }

  return value;
}

function rename_schema_field(
  entity: Record<string, any>,
  old_field: string,
  new_field: string,
): "updated" | "unchanged" | "missing" | "conflict" {
  const schema = entity._schema as Record<string, any>;
  for (const reserved_field of RESERVED_ENTITY_FIELDS) {
    delete schema[reserved_field];
  }

  const has_old_field = has_own_field(schema, old_field);
  const has_new_field = has_own_field(schema, new_field);
  if (!has_old_field && has_new_field) {
    return "unchanged";
  }

  if (!has_old_field) {
    return "missing";
  }

  if (has_new_field && old_field !== new_field) {
    return "conflict";
  }

  if (old_field === new_field) {
    return "unchanged";
  }

  const next_schema: Record<string, any> = {};
  for (const [field_name, field_schema] of Object.entries(schema)) {
    next_schema[field_name === old_field ? new_field : field_name] =
      field_schema;
  }

  entity._schema = next_schema;
  return "updated";
}

async function rename_entity_records(input: {
  _app_id: string;
  _env: string;
  _entity_name: string;
  _old_field: string;
  _new_field: string;
}): Promise<boolean | ArtifactExecutorError> {
  const entity_response = await _x.execute({
    _module: "entity-manager",
    _op: "get_entity",
    _params: {
      _app_id: input._app_id,
      _env: input._env,
      _entity: input._entity_name,
    },
  } as any);

  if (!entity_response?._ok) {
    return error_result(
      "E_XVIBE_SERVER_XVM_ERROR",
      "Failed to load runtime entity for record rename",
      { _error: entity_response?._result ?? entity_response?._error },
    );
  }

  const xdb_entity =
    entity_response._result?.entity ?? entity_response._result?._entity;
  if (
    typeof xdb_entity !== "object" ||
    xdb_entity === null ||
    !Array.isArray((xdb_entity as any)._data)
  ) {
    return false;
  }

  let records_updated = false;
  for (const record of (xdb_entity as any)._data) {
    if (!_xu.is_plain_object(record)) {
      continue;
    }

    if (!has_own_field(record, input._old_field)) {
      continue;
    }

    if (
      has_own_field(record, input._new_field) &&
      record[input._new_field] !== record[input._old_field]
    ) {
      return error_result(
        "E_XVIBE_ARTIFACT_REQUEST_INVALID",
        "Cannot rename record field because the target field already exists with a different value",
        {
          _entity_name: input._entity_name,
          _old_field: input._old_field,
          _new_field: input._new_field,
          _record_id: record._id,
        },
      );
    }

    record[input._new_field] = record[input._old_field];
    delete record[input._old_field];
    record._updated_at = new Date();
    records_updated = true;
  }

  if (!records_updated) {
    return false;
  }

  if (typeof (xdb_entity as any).indexAll === "function") {
    (xdb_entity as any).indexAll();
  }
  (xdb_entity as any)._need_save = true;
  if (typeof (xdb_entity as any).commit === "function") {
    await (xdb_entity as any).commit();
  }

  return true;
}

function rename_create_flow_payload(
  flow: Record<string, any>,
  entity_name: string,
  old_field: string,
  new_field: string,
): boolean {
  const steps = Array.isArray(flow._steps) ? flow._steps : [];
  for (const step of steps) {
    if (!_xu.is_plain_object(step) || !_xu.is_plain_object(step._command)) {
      continue;
    }

    const command = step._command;
    if (command._module !== "entity-manager" || command._op !== "add") {
      continue;
    }

    if (
      !_xu.is_plain_object(command._params) ||
      command._params._entity !== entity_name ||
      !_xu.is_plain_object(command._params._data)
    ) {
      continue;
    }

    const data = command._params._data;
    if (!has_own_field(data, old_field)) {
      return false;
    }

    const next_data: Record<string, any> = {};
    for (const [field_name, mapping] of Object.entries(data)) {
      next_data[field_name === old_field ? new_field : field_name] =
        field_name === old_field
          ? rename_reference_string(mapping, old_field, new_field)
          : mapping;
    }
    command._params._data = next_data;
    return true;
  }

  return false;
}

function rename_reset_commands(
  view: Record<string, any>,
  view_id: string,
  old_field: string,
  new_field: string,
): boolean {
  if (!Array.isArray(view._on_mount)) {
    return false;
  }

  const old_key = form_field_data_output(view_id, old_field);
  const new_key = form_field_data_output(view_id, new_field);
  let updated = false;

  for (const command of view._on_mount) {
    if (
      _xu.is_plain_object(command) &&
      command._module === "xd" &&
      command._op === "delete" &&
      _xu.is_plain_object(command._params) &&
      command._params.key === old_key
    ) {
      command._params.key = new_key;
      updated = true;
    }
  }

  return updated;
}

function rename_form_field(
  form: Record<string, any>,
  view_id: string,
  old_field: string,
  new_field: string,
): boolean {
  const children = Array.isArray(form._children) ? form._children : [];
  const field = children.find(
    (child: unknown) =>
      _xu.is_plain_object(child) &&
      (child._field === old_field ||
        child._id === `${view_id}-field-${old_field}`),
  );
  if (!_xu.is_plain_object(field)) {
    return false;
  }

  field._id = `${view_id}-field-${new_field}`;
  field._label = title_from_id(new_field);
  field._field = new_field;

  if (_xu.is_plain_object(field._control)) {
    field._control._name = new_field;
    field._control._placeholder = title_from_id(new_field);
    field._control._data_output = form_field_data_output(view_id, new_field);
  }

  return true;
}

function rename_form_submit_payload(
  form: Record<string, any>,
  view_id: string,
  old_field: string,
  new_field: string,
): boolean {
  const children = Array.isArray(form._children) ? form._children : [];
  const submit = children.find(
    (child: unknown) =>
      _xu.is_plain_object(child) &&
      (child._id === `${view_id}-submit` || child._type === "button"),
  );
  if (!_xu.is_plain_object(submit) || !_xu.is_plain_object(submit._flow)) {
    return false;
  }

  if (!_xu.is_plain_object(submit._flow._payload)) {
    return false;
  }

  const payload = submit._flow._payload;
  if (!has_own_field(payload, old_field)) {
    return false;
  }

  const next_payload: Record<string, any> = {};
  for (const [field_name, mapping] of Object.entries(payload)) {
    next_payload[field_name === old_field ? new_field : field_name] =
      field_name === old_field
        ? `$xdata.${form_field_data_output(view_id, new_field)}`
        : mapping;
  }
  submit._flow._payload = next_payload;
  return true;
}

function rename_table_column(
  table: Record<string, any>,
  old_field: string,
  new_field: string,
): boolean {
  const columns = Array.isArray(table._columns) ? table._columns : [];
  const column = columns.find(
    (item: unknown) =>
      _xu.is_plain_object(item) &&
      (item._key === old_field || item.key === old_field),
  );
  if (!_xu.is_plain_object(column)) {
    return false;
  }

  if (column._key === old_field) {
    column._key = new_field;
  }
  if (column.key === old_field) {
    column.key = new_field;
  }
  column._label = title_from_id(new_field);
  if (typeof column.title === "string") {
    column.title = title_from_id(new_field);
  }
  return true;
}

function deprecate_schema_field(
  entity: Record<string, any>,
  field_name: string,
): "updated" | "unchanged" | "missing" {
  const schema = entity._schema as Record<string, any>;
  if (!has_own_field(schema, field_name)) {
    return "missing";
  }

  const field_schema = schema[field_name];
  if (_xu.is_plain_object(field_schema)) {
    if (field_schema._deprecated === true) {
      return "unchanged";
    }

    field_schema._deprecated = true;
    return "updated";
  }

  schema[field_name] = {
    _type: "String",
    _deprecated: true,
  };
  return "updated";
}

function restore_schema_field(
  entity: Record<string, any>,
  field_name: string,
): "updated" | "unchanged" | "missing" {
  const schema = entity._schema as Record<string, any>;
  if (!has_own_field(schema, field_name)) {
    return "missing";
  }

  const field_schema = schema[field_name];
  if (!_xu.is_plain_object(field_schema)) {
    return "unchanged";
  }

  if (
    field_schema._deprecated === undefined ||
    field_schema._deprecated === false
  ) {
    return "unchanged";
  }

  delete field_schema._deprecated;
  return "updated";
}

function remove_create_flow_payload_field(
  flow: Record<string, any>,
  entity_name: string,
  field_name: string,
): boolean {
  const steps = Array.isArray(flow._steps) ? flow._steps : [];
  for (const step of steps) {
    if (!_xu.is_plain_object(step) || !_xu.is_plain_object(step._command)) {
      continue;
    }

    const command = step._command;
    if (command._module !== "entity-manager" || command._op !== "add") {
      continue;
    }

    if (
      !_xu.is_plain_object(command._params) ||
      command._params._entity !== entity_name ||
      !_xu.is_plain_object(command._params._data)
    ) {
      continue;
    }

    if (!has_own_field(command._params._data, field_name)) {
      return false;
    }

    delete command._params._data[field_name];
    return true;
  }

  return false;
}

function remove_form_field(
  form: Record<string, any>,
  view_id: string,
  field_name: string,
): boolean {
  if (!Array.isArray(form._children)) {
    return false;
  }

  const before_length = form._children.length;
  form._children = form._children.filter(
    (child: unknown) =>
      !(
        _xu.is_plain_object(child) &&
        (child._field === field_name ||
          child._id === `${view_id}-field-${field_name}`)
      ),
  );

  return form._children.length !== before_length;
}

function remove_reset_commands(
  view: Record<string, any>,
  view_id: string,
  field_name: string,
): boolean {
  if (!Array.isArray(view._on_mount)) {
    return false;
  }

  const reset_key = form_field_data_output(view_id, field_name);
  const before_length = view._on_mount.length;
  view._on_mount = view._on_mount.filter(
    (command: unknown) =>
      !(
        _xu.is_plain_object(command) &&
        command._module === "xd" &&
        command._op === "delete" &&
        _xu.is_plain_object(command._params) &&
        command._params.key === reset_key
      ),
  );

  return view._on_mount.length !== before_length;
}

function remove_form_submit_payload(
  form: Record<string, any>,
  view_id: string,
  field_name: string,
): boolean {
  const children = Array.isArray(form._children) ? form._children : [];
  const submit = children.find(
    (child: unknown) =>
      _xu.is_plain_object(child) &&
      (child._id === `${view_id}-submit` || child._type === "button"),
  );
  if (!_xu.is_plain_object(submit) || !_xu.is_plain_object(submit._flow)) {
    return false;
  }

  if (!_xu.is_plain_object(submit._flow._payload)) {
    return false;
  }

  if (!has_own_field(submit._flow._payload, field_name)) {
    return false;
  }

  delete submit._flow._payload[field_name];
  return true;
}

function remove_table_column(
  table: Record<string, any>,
  field_name: string,
): boolean {
  if (!Array.isArray(table._columns)) {
    return false;
  }

  const before_length = table._columns.length;
  table._columns = table._columns.filter(
    (column: unknown) =>
      !(
        _xu.is_plain_object(column) &&
        (column._key === field_name || column.key === field_name)
      ),
  );

  return table._columns.length !== before_length;
}

export class ArtifactExecutor {
  private readonly artifact_resolver: ArtifactResolver;
  private readonly artifact_relationship_registry: ArtifactRelationshipRegistry;

  constructor(
    artifact_resolver = new ArtifactResolver(),
    artifact_relationship_registry = new ArtifactRelationshipRegistry(),
  ) {
    this.artifact_resolver = artifact_resolver;
    this.artifact_relationship_registry = artifact_relationship_registry;
  }

  private async apply_crud_evolution_add_field(input: {
    _app_id: string;
    _env: string;
    _artifact_request: Record<string, any>;
  }): Promise<ArtifactExecutorResult> {
    const raw_entity_name = read_required_string(
      input._artifact_request._entity_name,
      "_artifact_request._entity_name",
    );
    if (typeof raw_entity_name !== "string") return raw_entity_name;
    const entity_name = canonical_entity_id(raw_entity_name);
    if (!entity_name) {
      return error_result(
        "E_XVIBE_ARTIFACT_REQUEST_INVALID",
        "_artifact_request._entity_name must normalize to a non-empty id",
      );
    }

    const raw_field_name = read_required_string(
      input._artifact_request._field_name,
      "_artifact_request._field_name",
    );
    if (typeof raw_field_name !== "string") return raw_field_name;
    if (RESERVED_ENTITY_FIELDS.has(raw_field_name.toLowerCase())) {
      return error_result(
        "E_XVIBE_ARTIFACT_REQUEST_INVALID",
        `Entity field '${raw_field_name}' is runtime-managed and must not be supplied`,
      );
    }

    const field_name = _xu.normalize_id(raw_field_name);
    if (!field_name) {
      return error_result(
        "E_XVIBE_ARTIFACT_REQUEST_INVALID",
        "_artifact_request._field_name must normalize to a non-empty id",
      );
    }
    if (RESERVED_ENTITY_FIELDS.has(field_name)) {
      return error_result(
        "E_XVIBE_ARTIFACT_REQUEST_INVALID",
        `Entity field '${field_name}' is runtime-managed and must not be supplied`,
      );
    }

    _xlog.log("[xvibe] crud evolution add field received", {
      _app_id: input._app_id,
      _env: input._env,
      _entity_name: entity_name,
      _field_name: field_name,
    });

    const entity = await this.artifact_resolver.getEntity(
      input._app_id,
      input._env,
      entity_name,
    );
    if (!_xu.is_plain_object(entity) || !_xu.is_plain_object(entity._schema)) {
      return error_result(
        "E_XVIBE_ENTITY_SCHEMA_UNAVAILABLE",
        `Entity schema is unavailable: ${entity_name}`,
        { _entity: entity_name },
      );
    }

    const updated = {
      _entity: false,
      _flow: false,
      _form: false,
      _table: false,
    };

    for (const relationship of this.artifact_relationship_registry.lookup({
      _source: "entity-field",
      _operation: "add-field",
    })) {
      if (relationship._target === "entity") {
        const next_entity = clone_json(entity);
        for (const reserved_field of RESERVED_ENTITY_FIELDS) {
          delete next_entity._schema[reserved_field];
        }
        if (next_entity._schema[field_name] !== undefined) {
          continue;
        }

        next_entity._schema[field_name] = {
          _type: "String",
        };
        const persist_response = await _x.execute({
          _module: "server-xvm",
          _op: "set_entity",
          _params: {
            _app_id: input._app_id,
            _env: input._env,
            _entity: next_entity,
          },
        } as any);

        if (!persist_response?._ok) {
          return error_result(
            "E_XVIBE_SERVER_XVM_ERROR",
            "Failed to persist crud evolution entity update",
            { _error: persist_response?._result ?? persist_response?._error },
          );
        }

        updated._entity = true;
        _xlog.log("[xvibe] crud evolution entity updated", {
          _app_id: input._app_id,
          _env: input._env,
          _entity_name: entity_name,
          _field_name: field_name,
        });
        continue;
      }

      if (relationship._target === "flow") {
        const flow_id = matching_create_flow_id(entity_name);
        const flow = await this.artifact_resolver.getFlow(
          input._app_id,
          input._env,
          flow_id,
        );
        if (!_xu.is_plain_object(flow)) {
          continue;
        }

        const next_flow = clone_json(flow);
        if (!ensure_create_flow_payload(next_flow, entity_name, field_name)) {
          continue;
        }

        const persist_response = await _x.execute({
          _module: "server-xvm",
          _op: "set_flow",
          _params: {
            _app_id: input._app_id,
            _env: input._env,
            _flow: next_flow,
          },
        } as any);

        if (!persist_response?._ok) {
          return error_result(
            "E_XVIBE_SERVER_XVM_ERROR",
            "Failed to persist crud evolution flow update",
            { _error: persist_response?._result ?? persist_response?._error },
          );
        }

        updated._flow = true;
        _xlog.log("[xvibe] crud evolution flow updated", {
          _app_id: input._app_id,
          _env: input._env,
          _flow_id: flow_id,
          _field_name: field_name,
        });
        continue;
      }

      if (relationship._target === "form") {
        const form_view_id = `create-${entity_name}`;
        const form_view = await this.artifact_resolver.getView(
          input._app_id,
          input._env,
          form_view_id,
        );
        if (!_xu.is_plain_object(form_view)) {
          continue;
        }

        const next_form_view = clone_json(form_view);
        const form =
          find_xui_node_by_id(next_form_view, `${form_view_id}-form`) ??
          find_xui_node_by_type(next_form_view, "form");
        if (!_xu.is_plain_object(form)) {
          continue;
        }

        const form_field_updated = ensure_form_field(
          form,
          form_view_id,
          field_name,
        );
        const form_reset_updated = ensure_form_reset_command(
          next_form_view,
          form_view_id,
          field_name,
        );
        const form_submit_updated = ensure_form_submit_payload(
          form,
          form_view_id,
          field_name,
        );
        const form_updated =
          form_field_updated || form_reset_updated || form_submit_updated;
        if (!form_updated) {
          continue;
        }

        const persist_response = await _x.execute({
          _module: "server-xvm",
          _op: "push_update",
          _params: {
            _app_id: input._app_id,
            _env: input._env,
            _view: next_form_view,
          },
        } as any);

        if (!persist_response?._ok) {
          return error_result(
            "E_XVIBE_SERVER_XVM_ERROR",
            "Failed to persist crud evolution form update",
            { _error: persist_response?._result ?? persist_response?._error },
          );
        }

        updated._form = true;
        _xlog.log("[xvibe] crud evolution form updated", {
          _app_id: input._app_id,
          _env: input._env,
          _view_id: form_view_id,
          _field_name: field_name,
        });
        continue;
      }

      if (relationship._target === "table") {
        const table_view_id = `${entity_name}-list`;
        const table_view = await this.artifact_resolver.getView(
          input._app_id,
          input._env,
          table_view_id,
        );
        if (!_xu.is_plain_object(table_view)) {
          continue;
        }

        const next_table_view = clone_json(table_view);
        const table =
          find_xui_node_by_id(next_table_view, `${table_view_id}-table`) ??
          find_xui_node_by_type(next_table_view, "table");
        if (!_xu.is_plain_object(table)) {
          continue;
        }
        if (!ensure_table_column(table, field_name)) {
          continue;
        }

        const persist_response = await _x.execute({
          _module: "server-xvm",
          _op: "push_update",
          _params: {
            _app_id: input._app_id,
            _env: input._env,
            _view: next_table_view,
          },
        } as any);

        if (!persist_response?._ok) {
          return error_result(
            "E_XVIBE_SERVER_XVM_ERROR",
            "Failed to persist crud evolution table update",
            { _error: persist_response?._result ?? persist_response?._error },
          );
        }

        updated._table = true;
        _xlog.log("[xvibe] crud evolution table updated", {
          _app_id: input._app_id,
          _env: input._env,
          _view_id: table_view_id,
          _field_name: field_name,
        });
      }
    }

    return {
      _ok: true,
      _operation: "add-field",
      _entity_name: entity_name,
      _field_name: field_name,
      _updated: updated,
    };
  }

  private async apply_crud_evolution_rename_field(input: {
    _app_id: string;
    _env: string;
    _artifact_request: Record<string, any>;
  }): Promise<ArtifactExecutorResult> {
    const raw_entity_name = read_required_string(
      input._artifact_request._entity_name,
      "_artifact_request._entity_name",
    );
    if (typeof raw_entity_name !== "string") return raw_entity_name;
    const entity_name = canonical_entity_id(raw_entity_name);
    if (!entity_name) {
      return error_result(
        "E_XVIBE_ARTIFACT_REQUEST_INVALID",
        "_artifact_request._entity_name must normalize to a non-empty id",
      );
    }

    const raw_old_field = read_required_string(
      input._artifact_request._old_field,
      "_artifact_request._old_field",
    );
    if (typeof raw_old_field !== "string") return raw_old_field;
    const raw_new_field = read_required_string(
      input._artifact_request._new_field,
      "_artifact_request._new_field",
    );
    if (typeof raw_new_field !== "string") return raw_new_field;

    if (
      RESERVED_ENTITY_FIELDS.has(raw_old_field.toLowerCase()) ||
      RESERVED_ENTITY_FIELDS.has(raw_new_field.toLowerCase())
    ) {
      return error_result(
        "E_XVIBE_ARTIFACT_REQUEST_INVALID",
        "Runtime-managed entity fields cannot be renamed",
        {
          _old_field: raw_old_field,
          _new_field: raw_new_field,
        },
      );
    }

    const old_field = _xu.normalize_id(raw_old_field);
    if (!old_field) {
      return error_result(
        "E_XVIBE_ARTIFACT_REQUEST_INVALID",
        "_artifact_request._old_field must normalize to a non-empty id",
      );
    }
    const new_field = _xu.normalize_id(raw_new_field);
    if (!new_field) {
      return error_result(
        "E_XVIBE_ARTIFACT_REQUEST_INVALID",
        "_artifact_request._new_field must normalize to a non-empty id",
      );
    }

    if (
      RESERVED_ENTITY_FIELDS.has(old_field) ||
      RESERVED_ENTITY_FIELDS.has(new_field)
    ) {
      return error_result(
        "E_XVIBE_ARTIFACT_REQUEST_INVALID",
        "Runtime-managed entity fields cannot be renamed",
        {
          _old_field: old_field,
          _new_field: new_field,
        },
      );
    }

    _xlog.log("[xvibe] crud evolution rename field received", {
      _app_id: input._app_id,
      _env: input._env,
      _entity_name: entity_name,
      _old_field: old_field,
      _new_field: new_field,
    });

    const entity = await this.artifact_resolver.getEntity(
      input._app_id,
      input._env,
      entity_name,
    );
    if (!_xu.is_plain_object(entity) || !_xu.is_plain_object(entity._schema)) {
      return error_result(
        "E_XVIBE_ENTITY_SCHEMA_UNAVAILABLE",
        `Entity schema is unavailable: ${entity_name}`,
        { _entity: entity_name },
      );
    }

    const updated = {
      _entity: false,
      _records: false,
      _flow: false,
      _form: false,
      _table: false,
    };

    for (const relationship of this.artifact_relationship_registry.lookup({
      _source: "entity-field",
      _operation: "rename-field",
    })) {
      if (relationship._target === "entity") {
        const next_entity = clone_json(entity);
        const schema_rename = rename_schema_field(
          next_entity,
          old_field,
          new_field,
        );
        if (schema_rename === "missing") {
          return error_result(
            "E_XVIBE_ARTIFACT_REQUEST_INVALID",
            `Entity field is unavailable: ${old_field}`,
            {
              _entity_name: entity_name,
              _old_field: old_field,
              _new_field: new_field,
            },
          );
        }
        if (schema_rename === "conflict") {
          return error_result(
            "E_XVIBE_ARTIFACT_REQUEST_INVALID",
            `Entity field already exists: ${new_field}`,
            {
              _entity_name: entity_name,
              _old_field: old_field,
              _new_field: new_field,
            },
          );
        }
        if (schema_rename !== "updated") {
          continue;
        }

        const persist_response = await _x.execute({
          _module: "server-xvm",
          _op: "set_entity",
          _params: {
            _app_id: input._app_id,
            _env: input._env,
            _entity: next_entity,
          },
        } as any);

        if (!persist_response?._ok) {
          return error_result(
            "E_XVIBE_SERVER_XVM_ERROR",
            "Failed to persist crud evolution entity rename",
            { _error: persist_response?._result ?? persist_response?._error },
          );
        }

        updated._entity = true;
        _xlog.log("[xvibe] entity field renamed", {
          _app_id: input._app_id,
          _env: input._env,
          _entity_name: entity_name,
          _old_field: old_field,
          _new_field: new_field,
        });
        continue;
      }

      if (relationship._target === "records") {
        const records_rename = await rename_entity_records({
          _app_id: input._app_id,
          _env: input._env,
          _entity_name: entity_name,
          _old_field: old_field,
          _new_field: new_field,
        });
        if (is_error_result(records_rename)) {
          return records_rename;
        }
        if (!records_rename) {
          continue;
        }

        updated._records = true;
        _xlog.log("[xvibe] entity records renamed", {
          _app_id: input._app_id,
          _env: input._env,
          _entity_name: entity_name,
          _old_field: old_field,
          _new_field: new_field,
        });
        continue;
      }

      if (relationship._target === "flow") {
        const flow_id = matching_create_flow_id(entity_name);
        const flow = await this.artifact_resolver.getFlow(
          input._app_id,
          input._env,
          flow_id,
        );
        if (!_xu.is_plain_object(flow)) {
          continue;
        }

        const next_flow = clone_json(flow);
        if (
          !rename_create_flow_payload(
            next_flow,
            entity_name,
            old_field,
            new_field,
          )
        ) {
          continue;
        }

        const persist_response = await _x.execute({
          _module: "server-xvm",
          _op: "set_flow",
          _params: {
            _app_id: input._app_id,
            _env: input._env,
            _flow: next_flow,
          },
        } as any);

        if (!persist_response?._ok) {
          return error_result(
            "E_XVIBE_SERVER_XVM_ERROR",
            "Failed to persist crud evolution flow rename",
            { _error: persist_response?._result ?? persist_response?._error },
          );
        }

        updated._flow = true;
        _xlog.log("[xvibe] flow updated", {
          _app_id: input._app_id,
          _env: input._env,
          _flow_id: flow_id,
          _old_field: old_field,
          _new_field: new_field,
        });
        continue;
      }

      if (relationship._target === "form") {
        const form_view_id = `create-${entity_name}`;
        const form_view = await this.artifact_resolver.getView(
          input._app_id,
          input._env,
          form_view_id,
        );
        if (!_xu.is_plain_object(form_view)) {
          continue;
        }

        const next_form_view = clone_json(form_view);
        const form =
          find_xui_node_by_id(next_form_view, `${form_view_id}-form`) ??
          find_xui_node_by_type(next_form_view, "form");
        if (!_xu.is_plain_object(form)) {
          continue;
        }

        const form_field_updated = rename_form_field(
          form,
          form_view_id,
          old_field,
          new_field,
        );
        const form_reset_updated = rename_reset_commands(
          next_form_view,
          form_view_id,
          old_field,
          new_field,
        );
        const form_submit_updated = rename_form_submit_payload(
          form,
          form_view_id,
          old_field,
          new_field,
        );
        const form_updated =
          form_field_updated || form_reset_updated || form_submit_updated;
        if (!form_updated) {
          continue;
        }

        const persist_response = await _x.execute({
          _module: "server-xvm",
          _op: "push_update",
          _params: {
            _app_id: input._app_id,
            _env: input._env,
            _view: next_form_view,
          },
        } as any);

        if (!persist_response?._ok) {
          return error_result(
            "E_XVIBE_SERVER_XVM_ERROR",
            "Failed to persist crud evolution form rename",
            { _error: persist_response?._result ?? persist_response?._error },
          );
        }

        updated._form = true;
        _xlog.log("[xvibe] form updated", {
          _app_id: input._app_id,
          _env: input._env,
          _view_id: form_view_id,
          _old_field: old_field,
          _new_field: new_field,
        });
        continue;
      }

      if (relationship._target === "table") {
        const table_view_id = `${entity_name}-list`;
        const table_view = await this.artifact_resolver.getView(
          input._app_id,
          input._env,
          table_view_id,
        );
        if (!_xu.is_plain_object(table_view)) {
          continue;
        }

        const next_table_view = clone_json(table_view);
        const table =
          find_xui_node_by_id(next_table_view, `${table_view_id}-table`) ??
          find_xui_node_by_type(next_table_view, "table");
        if (!_xu.is_plain_object(table)) {
          continue;
        }
        if (!rename_table_column(table, old_field, new_field)) {
          continue;
        }

        const persist_response = await _x.execute({
          _module: "server-xvm",
          _op: "push_update",
          _params: {
            _app_id: input._app_id,
            _env: input._env,
            _view: next_table_view,
          },
        } as any);

        if (!persist_response?._ok) {
          return error_result(
            "E_XVIBE_SERVER_XVM_ERROR",
            "Failed to persist crud evolution table rename",
            { _error: persist_response?._result ?? persist_response?._error },
          );
        }

        updated._table = true;
        _xlog.log("[xvibe] table updated", {
          _app_id: input._app_id,
          _env: input._env,
          _view_id: table_view_id,
          _old_field: old_field,
          _new_field: new_field,
        });
      }
    }

    return {
      _ok: true,
      _operation: "rename-field",
      _entity_name: entity_name,
      _old_field: old_field,
      _new_field: new_field,
      _updated: updated,
    };
  }

  private async apply_crud_evolution_deprecate_field(input: {
    _app_id: string;
    _env: string;
    _artifact_request: Record<string, any>;
  }): Promise<ArtifactExecutorResult> {
    const raw_entity_name = read_required_string(
      input._artifact_request._entity_name,
      "_artifact_request._entity_name",
    );
    if (typeof raw_entity_name !== "string") return raw_entity_name;
    const entity_name = canonical_entity_id(raw_entity_name);
    if (!entity_name) {
      return error_result(
        "E_XVIBE_ARTIFACT_REQUEST_INVALID",
        "_artifact_request._entity_name must normalize to a non-empty id",
      );
    }

    const raw_field_name = read_required_string(
      input._artifact_request._field_name,
      "_artifact_request._field_name",
    );
    if (typeof raw_field_name !== "string") return raw_field_name;
    if (RESERVED_ENTITY_FIELDS.has(raw_field_name.toLowerCase())) {
      return error_result(
        "E_XVIBE_ARTIFACT_REQUEST_INVALID",
        `Entity field '${raw_field_name}' is runtime-managed and must not be supplied`,
      );
    }

    const field_name = _xu.normalize_id(raw_field_name);
    if (!field_name) {
      return error_result(
        "E_XVIBE_ARTIFACT_REQUEST_INVALID",
        "_artifact_request._field_name must normalize to a non-empty id",
      );
    }
    if (RESERVED_ENTITY_FIELDS.has(field_name)) {
      return error_result(
        "E_XVIBE_ARTIFACT_REQUEST_INVALID",
        `Entity field '${field_name}' is runtime-managed and must not be supplied`,
      );
    }

    _xlog.log("[xvibe] crud evolution deprecate field received", {
      _app_id: input._app_id,
      _env: input._env,
      _entity_name: entity_name,
      _field_name: field_name,
    });

    const entity = await this.artifact_resolver.getEntity(
      input._app_id,
      input._env,
      entity_name,
    );
    if (!_xu.is_plain_object(entity) || !_xu.is_plain_object(entity._schema)) {
      return error_result(
        "E_XVIBE_ENTITY_SCHEMA_UNAVAILABLE",
        `Entity schema is unavailable: ${entity_name}`,
        { _entity: entity_name },
      );
    }

    const updated = {
      _entity: false,
      _flow: false,
      _form: false,
      _table: false,
    };

    for (const relationship of this.artifact_relationship_registry.lookup({
      _source: "entity-field",
      _operation: "deprecate-field",
    })) {
      if (relationship._target === "entity") {
        const next_entity = clone_json(entity);
        const schema_deprecation = deprecate_schema_field(
          next_entity,
          field_name,
        );
        if (schema_deprecation === "missing") {
          return error_result(
            "E_XVIBE_ARTIFACT_REQUEST_INVALID",
            `Entity field is unavailable: ${field_name}`,
            {
              _entity_name: entity_name,
              _field_name: field_name,
            },
          );
        }
        if (schema_deprecation !== "updated") {
          continue;
        }

        const persist_response = await _x.execute({
          _module: "server-xvm",
          _op: "set_entity",
          _params: {
            _app_id: input._app_id,
            _env: input._env,
            _entity: next_entity,
          },
        } as any);

        if (!persist_response?._ok) {
          return error_result(
            "E_XVIBE_SERVER_XVM_ERROR",
            "Failed to persist crud evolution entity deprecation",
            { _error: persist_response?._result ?? persist_response?._error },
          );
        }

        updated._entity = true;
        _xlog.log("[xvibe] entity field deprecated", {
          _app_id: input._app_id,
          _env: input._env,
          _entity_name: entity_name,
          _field_name: field_name,
        });
        continue;
      }

      if (relationship._target === "flow") {
        const flow_id = matching_create_flow_id(entity_name);
        const flow = await this.artifact_resolver.getFlow(
          input._app_id,
          input._env,
          flow_id,
        );
        if (!_xu.is_plain_object(flow)) {
          continue;
        }

        const next_flow = clone_json(flow);
        if (!remove_create_flow_payload_field(next_flow, entity_name, field_name)) {
          continue;
        }

        const persist_response = await _x.execute({
          _module: "server-xvm",
          _op: "set_flow",
          _params: {
            _app_id: input._app_id,
            _env: input._env,
            _flow: next_flow,
          },
        } as any);

        if (!persist_response?._ok) {
          return error_result(
            "E_XVIBE_SERVER_XVM_ERROR",
            "Failed to persist crud evolution flow deprecation",
            { _error: persist_response?._result ?? persist_response?._error },
          );
        }

        updated._flow = true;
        _xlog.log("[xvibe] flow deprecated field removed", {
          _app_id: input._app_id,
          _env: input._env,
          _flow_id: flow_id,
          _field_name: field_name,
        });
        continue;
      }

      if (relationship._target === "form") {
        const form_view_id = `create-${entity_name}`;
        const form_view = await this.artifact_resolver.getView(
          input._app_id,
          input._env,
          form_view_id,
        );
        if (!_xu.is_plain_object(form_view)) {
          continue;
        }

        const next_form_view = clone_json(form_view);
        const form =
          find_xui_node_by_id(next_form_view, `${form_view_id}-form`) ??
          find_xui_node_by_type(next_form_view, "form");
        if (!_xu.is_plain_object(form)) {
          continue;
        }

        const form_field_updated = remove_form_field(
          form,
          form_view_id,
          field_name,
        );
        const form_reset_updated = remove_reset_commands(
          next_form_view,
          form_view_id,
          field_name,
        );
        const form_submit_updated = remove_form_submit_payload(
          form,
          form_view_id,
          field_name,
        );
        const form_updated =
          form_field_updated || form_reset_updated || form_submit_updated;
        if (!form_updated) {
          continue;
        }

        const persist_response = await _x.execute({
          _module: "server-xvm",
          _op: "push_update",
          _params: {
            _app_id: input._app_id,
            _env: input._env,
            _view: next_form_view,
          },
        } as any);

        if (!persist_response?._ok) {
          return error_result(
            "E_XVIBE_SERVER_XVM_ERROR",
            "Failed to persist crud evolution form deprecation",
            { _error: persist_response?._result ?? persist_response?._error },
          );
        }

        updated._form = true;
        _xlog.log("[xvibe] form deprecated field removed", {
          _app_id: input._app_id,
          _env: input._env,
          _view_id: form_view_id,
          _field_name: field_name,
        });
        continue;
      }

      if (relationship._target === "table") {
        const table_view_id = `${entity_name}-list`;
        const table_view = await this.artifact_resolver.getView(
          input._app_id,
          input._env,
          table_view_id,
        );
        if (!_xu.is_plain_object(table_view)) {
          continue;
        }

        const next_table_view = clone_json(table_view);
        const table =
          find_xui_node_by_id(next_table_view, `${table_view_id}-table`) ??
          find_xui_node_by_type(next_table_view, "table");
        if (!_xu.is_plain_object(table)) {
          continue;
        }
        if (!remove_table_column(table, field_name)) {
          continue;
        }

        const persist_response = await _x.execute({
          _module: "server-xvm",
          _op: "push_update",
          _params: {
            _app_id: input._app_id,
            _env: input._env,
            _view: next_table_view,
          },
        } as any);

        if (!persist_response?._ok) {
          return error_result(
            "E_XVIBE_SERVER_XVM_ERROR",
            "Failed to persist crud evolution table deprecation",
            { _error: persist_response?._result ?? persist_response?._error },
          );
        }

        updated._table = true;
        _xlog.log("[xvibe] table deprecated field removed", {
          _app_id: input._app_id,
          _env: input._env,
          _view_id: table_view_id,
          _field_name: field_name,
        });
      }
    }

    return {
      _ok: true,
      _operation: "deprecate-field",
      _entity_name: entity_name,
      _field_name: field_name,
      _updated: updated,
    };
  }

  private async apply_crud_evolution_restore_field(input: {
    _app_id: string;
    _env: string;
    _artifact_request: Record<string, any>;
  }): Promise<ArtifactExecutorResult> {
    const raw_entity_name = read_required_string(
      input._artifact_request._entity_name,
      "_artifact_request._entity_name",
    );
    if (typeof raw_entity_name !== "string") return raw_entity_name;
    const entity_name = canonical_entity_id(raw_entity_name);
    if (!entity_name) {
      return error_result(
        "E_XVIBE_ARTIFACT_REQUEST_INVALID",
        "_artifact_request._entity_name must normalize to a non-empty id",
      );
    }

    const raw_field_name = read_required_string(
      input._artifact_request._field_name,
      "_artifact_request._field_name",
    );
    if (typeof raw_field_name !== "string") return raw_field_name;
    if (RESERVED_ENTITY_FIELDS.has(raw_field_name.toLowerCase())) {
      return error_result(
        "E_XVIBE_ARTIFACT_REQUEST_INVALID",
        `Entity field '${raw_field_name}' is runtime-managed and must not be supplied`,
      );
    }

    const field_name = _xu.normalize_id(raw_field_name);
    if (!field_name) {
      return error_result(
        "E_XVIBE_ARTIFACT_REQUEST_INVALID",
        "_artifact_request._field_name must normalize to a non-empty id",
      );
    }
    if (RESERVED_ENTITY_FIELDS.has(field_name)) {
      return error_result(
        "E_XVIBE_ARTIFACT_REQUEST_INVALID",
        `Entity field '${field_name}' is runtime-managed and must not be supplied`,
      );
    }

    _xlog.log("[xvibe] crud evolution restore field received", {
      _app_id: input._app_id,
      _env: input._env,
      _entity_name: entity_name,
      _field_name: field_name,
    });

    const entity = await this.artifact_resolver.getEntity(
      input._app_id,
      input._env,
      entity_name,
    );
    if (!_xu.is_plain_object(entity) || !_xu.is_plain_object(entity._schema)) {
      return error_result(
        "E_XVIBE_ENTITY_SCHEMA_UNAVAILABLE",
        `Entity schema is unavailable: ${entity_name}`,
        { _entity: entity_name },
      );
    }

    const updated = {
      _entity: false,
      _flow: false,
      _form: false,
      _table: false,
    };

    for (const relationship of this.artifact_relationship_registry.lookup({
      _source: "entity-field",
      _operation: "restore-field",
    })) {
      if (relationship._target === "entity") {
        const next_entity = clone_json(entity);
        const schema_restore = restore_schema_field(next_entity, field_name);
        if (schema_restore === "missing") {
          return error_result(
            "E_XVIBE_ARTIFACT_REQUEST_INVALID",
            `Entity field is unavailable: ${field_name}`,
            {
              _entity_name: entity_name,
              _field_name: field_name,
            },
          );
        }
        if (schema_restore !== "updated") {
          continue;
        }

        const persist_response = await _x.execute({
          _module: "server-xvm",
          _op: "set_entity",
          _params: {
            _app_id: input._app_id,
            _env: input._env,
            _entity: next_entity,
          },
        } as any);

        if (!persist_response?._ok) {
          return error_result(
            "E_XVIBE_SERVER_XVM_ERROR",
            "Failed to persist crud evolution entity restore",
            { _error: persist_response?._result ?? persist_response?._error },
          );
        }

        updated._entity = true;
        _xlog.log("[xvibe] entity field restored", {
          _app_id: input._app_id,
          _env: input._env,
          _entity_name: entity_name,
          _field_name: field_name,
        });
        continue;
      }

      if (relationship._target === "flow") {
        const flow_id = matching_create_flow_id(entity_name);
        const flow = await this.artifact_resolver.getFlow(
          input._app_id,
          input._env,
          flow_id,
        );
        if (!_xu.is_plain_object(flow)) {
          continue;
        }

        const next_flow = clone_json(flow);
        if (!ensure_create_flow_payload(next_flow, entity_name, field_name)) {
          continue;
        }

        const persist_response = await _x.execute({
          _module: "server-xvm",
          _op: "set_flow",
          _params: {
            _app_id: input._app_id,
            _env: input._env,
            _flow: next_flow,
          },
        } as any);

        if (!persist_response?._ok) {
          return error_result(
            "E_XVIBE_SERVER_XVM_ERROR",
            "Failed to persist crud evolution flow restore",
            { _error: persist_response?._result ?? persist_response?._error },
          );
        }

        updated._flow = true;
        _xlog.log("[xvibe] flow restored field added", {
          _app_id: input._app_id,
          _env: input._env,
          _flow_id: flow_id,
          _field_name: field_name,
        });
        continue;
      }

      if (relationship._target === "form") {
        const form_view_id = `create-${entity_name}`;
        const form_view = await this.artifact_resolver.getView(
          input._app_id,
          input._env,
          form_view_id,
        );
        if (!_xu.is_plain_object(form_view)) {
          continue;
        }

        const next_form_view = clone_json(form_view);
        const form =
          find_xui_node_by_id(next_form_view, `${form_view_id}-form`) ??
          find_xui_node_by_type(next_form_view, "form");
        if (!_xu.is_plain_object(form)) {
          continue;
        }

        const form_field_updated = ensure_form_field(
          form,
          form_view_id,
          field_name,
        );
        const form_reset_updated = ensure_form_reset_command(
          next_form_view,
          form_view_id,
          field_name,
        );
        const form_submit_updated = ensure_form_submit_payload(
          form,
          form_view_id,
          field_name,
        );
        const form_updated =
          form_field_updated || form_reset_updated || form_submit_updated;
        if (!form_updated) {
          continue;
        }

        const persist_response = await _x.execute({
          _module: "server-xvm",
          _op: "push_update",
          _params: {
            _app_id: input._app_id,
            _env: input._env,
            _view: next_form_view,
          },
        } as any);

        if (!persist_response?._ok) {
          return error_result(
            "E_XVIBE_SERVER_XVM_ERROR",
            "Failed to persist crud evolution form restore",
            { _error: persist_response?._result ?? persist_response?._error },
          );
        }

        updated._form = true;
        _xlog.log("[xvibe] form restored field added", {
          _app_id: input._app_id,
          _env: input._env,
          _view_id: form_view_id,
          _field_name: field_name,
        });
        continue;
      }

      if (relationship._target === "table") {
        const table_view_id = `${entity_name}-list`;
        const table_view = await this.artifact_resolver.getView(
          input._app_id,
          input._env,
          table_view_id,
        );
        if (!_xu.is_plain_object(table_view)) {
          continue;
        }

        const next_table_view = clone_json(table_view);
        const table =
          find_xui_node_by_id(next_table_view, `${table_view_id}-table`) ??
          find_xui_node_by_type(next_table_view, "table");
        if (!_xu.is_plain_object(table)) {
          continue;
        }
        if (!ensure_table_column(table, field_name)) {
          continue;
        }

        const persist_response = await _x.execute({
          _module: "server-xvm",
          _op: "push_update",
          _params: {
            _app_id: input._app_id,
            _env: input._env,
            _view: next_table_view,
          },
        } as any);

        if (!persist_response?._ok) {
          return error_result(
            "E_XVIBE_SERVER_XVM_ERROR",
            "Failed to persist crud evolution table restore",
            { _error: persist_response?._result ?? persist_response?._error },
          );
        }

        updated._table = true;
        _xlog.log("[xvibe] table restored field added", {
          _app_id: input._app_id,
          _env: input._env,
          _view_id: table_view_id,
          _field_name: field_name,
        });
      }
    }

    return {
      _ok: true,
      _operation: "restore-field",
      _entity_name: entity_name,
      _field_name: field_name,
      _updated: updated,
    };
  }

  async apply(xcmd: XCommand): Promise<ArtifactExecutorResult> {
    const params = _xu.is_plain_object(xcmd?._params) ? xcmd._params : {};

    _xlog.log("[xvibe] artifact request apply received", {
      _artifact_type: params._artifact_type,
    });

    for (const key of Object.keys(params)) {
      if (!TOP_LEVEL_KEYS.has(key) && !XCOMMAND_METADATA_KEYS.has(key)) {
        return error_result(
          "E_XVIBE_ARTIFACT_REQUEST_INVALID",
          `Unsupported artifact request field: ${key}`,
        );
      }
    }

    const app_id = read_required_string(params._app_id, "_app_id");
    if (typeof app_id !== "string") return app_id;
    const invalid_app_id = validate_path_segment(app_id, "_app_id");
    if (invalid_app_id) return invalid_app_id;

    const env = read_required_string(params._env, "_env");
    if (typeof env !== "string") return env;
    const invalid_env = validate_path_segment(env, "_env");
    if (invalid_env) return invalid_env;

    const artifact_type = read_required_string(
      params._artifact_type,
      "_artifact_type",
    );
    if (typeof artifact_type !== "string") return artifact_type;
    if (
      artifact_type !== "entity" &&
      artifact_type !== "flow" &&
      artifact_type !== "form" &&
      artifact_type !== "table" &&
      artifact_type !== "crud-evolution"
    ) {
      return error_result(
        "E_XVIBE_ARTIFACT_TYPE_UNSUPPORTED",
        "Only entity, flow, form, table, and crud-evolution artifact requests are supported",
        { _artifact_type: artifact_type },
      );
    }

    const artifact_request_raw = params._artifact_request;
    if (!_xu.is_plain_object(artifact_request_raw)) {
      return error_result(
        "E_XVIBE_ARTIFACT_REQUEST_INVALID",
        "_artifact_request must be an object",
      );
    }
    const artifact_request = artifact_request_raw as Record<string, any>;
    _xlog.log("[xvibe] artifact executor request before validation", {
      _app_id: app_id,
      _env: env,
      _artifact_type: artifact_type,
      _artifact_request: artifact_request,
    });

    for (const key of Object.keys(artifact_request)) {
      if (!ARTIFACT_REQUEST_KEYS.has(key)) {
        return error_result(
          "E_XVIBE_ARTIFACT_REQUEST_INVALID",
          `Unsupported _artifact_request field: ${key}`,
        );
      }
    }

    const operation = read_required_string(
      artifact_request._operation,
      "_artifact_request._operation",
    );
    if (typeof operation !== "string") return operation;

    if (artifact_type === "crud-evolution") {
      if (
        operation !== "add-field" &&
        operation !== "rename-field" &&
        operation !== "deprecate-field" &&
        operation !== "restore-field"
      ) {
        return error_result(
          "E_XVIBE_ARTIFACT_OPERATION_UNSUPPORTED",
          "Only add-field, rename-field, deprecate-field, and restore-field crud-evolution artifact requests are supported",
          { _operation: operation },
        );
      }

      if (operation === "rename-field") {
        return this.apply_crud_evolution_rename_field({
          _app_id: app_id,
          _env: env,
          _artifact_request: artifact_request,
        });
      }

      if (operation === "deprecate-field") {
        return this.apply_crud_evolution_deprecate_field({
          _app_id: app_id,
          _env: env,
          _artifact_request: artifact_request,
        });
      }

      if (operation === "restore-field") {
        return this.apply_crud_evolution_restore_field({
          _app_id: app_id,
          _env: env,
          _artifact_request: artifact_request,
        });
      }

      return this.apply_crud_evolution_add_field({
        _app_id: app_id,
        _env: env,
        _artifact_request: artifact_request,
      });
    }

    if (operation !== "create") {
      return error_result(
        "E_XVIBE_ARTIFACT_OPERATION_UNSUPPORTED",
        `Only create ${artifact_type} artifact requests are supported`,
        { _operation: operation },
      );
    }

    if (artifact_type === "flow") {
      const action = read_required_string(
        artifact_request._action,
        "_artifact_request._action",
      );
      if (typeof action !== "string") return action;
      if (
        action !== "entity-add" &&
        action !== "entity-update" &&
        action !== "entity-delete" &&
        action !== "entity-lifecycle-transition" &&
        action !== "entity-assign" &&
        action !== "entity-select" &&
        action !== "xdata-set"
      ) {
        return error_result(
          "E_XVIBE_ARTIFACT_OPERATION_UNSUPPORTED",
          "Unsupported flow artifact request action",
          { _action: action },
        );
      }

      const raw_flow_id = read_required_string(
        artifact_request._flow_id,
        "_artifact_request._flow_id",
      );
      if (typeof raw_flow_id !== "string") return raw_flow_id;
      const flow_id = normalize_artifact_id(raw_flow_id);
      if (!flow_id) {
        return error_result(
          "E_XVIBE_ARTIFACT_REQUEST_INVALID",
          "_artifact_request._flow_id must normalize to a non-empty id",
        );
      }

      let flow_exists = false;
      try {
        flow_exists = await this.artifact_resolver.flowExists(
          app_id,
          env,
          flow_id,
        );
      } catch (error) {
        return error_result(
          "E_XVIBE_SERVER_XVM_ERROR",
          "Failed to inspect existing flow artifacts",
          { _error: error instanceof Error ? error.message : String(error) },
        );
      }

      let flow: Record<string, any>;
      let entity_name: string | undefined;
      let xdata_key: string | undefined;

      if (action === "xdata-set") {
        const raw_xdata_key = read_required_string(
          artifact_request._xdata_key,
          "_artifact_request._xdata_key",
        );
        if (typeof raw_xdata_key !== "string") return raw_xdata_key;
        xdata_key = raw_xdata_key.trim();
        if (!xdata_key) {
          return error_result(
            "E_XVIBE_ARTIFACT_REQUEST_INVALID",
            "_artifact_request._xdata_key must be non-empty",
          );
        }

        const xdata_value = read_required_string_preserving_value(
          artifact_request._xdata_value,
          "_artifact_request._xdata_value",
        );
        if (typeof xdata_value !== "string") return xdata_value;

        flow = {
          _id: flow_id,
          _steps: [
            command_flow_step(`set-${_xu.normalize_id(xdata_key) ?? "xdata"}`, "xd", "set", {
              key: xdata_key,
              value: xdata_value,
              source: `flow:${flow_id}`,
            }),
          ],
        };
      } else {
        const raw_entity_name = read_required_string(
          artifact_request._entity_name,
          "_artifact_request._entity_name",
        );
        if (typeof raw_entity_name !== "string") return raw_entity_name;
        entity_name = canonical_entity_id(raw_entity_name);
        if (!entity_name) {
          return error_result(
            "E_XVIBE_ARTIFACT_REQUEST_INVALID",
            "_artifact_request._entity_name must normalize to a non-empty id",
          );
        }

        const entity_schema = await load_entity_schema({
          _app_id: app_id,
          _env: env,
          _entity_name: entity_name,
          _artifact_resolver: this.artifact_resolver,
        });
        if (is_error_result(entity_schema)) {
          return entity_schema;
        }
        const generated_flow = generate_entity_flow_payload({
          _app_id: app_id,
          _env: env,
          _flow_id: flow_id,
          _action: action,
          _entity_name: entity_name,
          _schema: entity_schema,
          _artifact_request: artifact_request,
        });
        if (is_error_result(generated_flow)) return generated_flow;
        flow = generated_flow;
      }

      const file_path = flow_file_path({
        _app_id: app_id,
        _env: env,
        _flow_id: flow_id,
      });
      if (typeof file_path !== "string") return file_path;

      if (flow_exists) {
        const existing_flow =
          await this.artifact_resolver.getFlow(app_id, env, flow_id);
        const existing_matches =
          JSON.stringify(existing_flow) === JSON.stringify(flow);
        _xlog.log("[xvibe] flow artifact already exists", {
          _app_id: app_id,
          _env: env,
          _flow_id: flow_id,
          _action: action,
          _path: file_path,
          _idempotent: existing_matches,
        });
        if (existing_matches) {
          return {
            _ok: true,
            _artifact_type: "flow",
            _operation: "create",
            _flow_id: flow_id,
            _action: action,
            ...(entity_name ? { _entity_name: entity_name } : {}),
            ...(xdata_key ? { _xdata_key: xdata_key } : {}),
            _already_exists: true,
            _path: file_path,
          };
        }

        return error_result(
          "E_XVIBE_FLOW_ARTIFACT_EXISTS",
          `Flow artifact already exists: ${flow_id}`,
          {
            _artifact_type: "flow",
            _operation: "create",
            _flow_id: flow_id,
            _action: action,
            _path: file_path,
          },
        );
      }

      const persist_response = await _x.execute({
        _module: "server-xvm",
        _op: "set_flow",
        _params: {
          _app_id: app_id,
          _env: env,
          _flow: flow,
        },
      } as any);

      if (!persist_response?._ok) {
        return error_result(
          "E_XVIBE_SERVER_XVM_ERROR",
          "Failed to persist flow artifact",
          { _error: persist_response?._result ?? persist_response?._error },
        );
      }

      _xlog.log("[xvibe] flow artifact created", {
        _app_id: app_id,
        _env: env,
        _flow_id: flow_id,
        _action: action,
        ...(entity_name ? { _entity_name: entity_name } : {}),
        ...(xdata_key ? { _xdata_key: xdata_key } : {}),
        _path: file_path,
      });

      return {
        _ok: true,
        _artifact_type: "flow",
        _operation: "create",
        _flow_id: flow_id,
        _action: action,
        ...(entity_name ? { _entity_name: entity_name } : {}),
        ...(xdata_key ? { _xdata_key: xdata_key } : {}),
        _path: file_path,
      };
    }

    if (artifact_type === "form" || artifact_type === "table") {
      const raw_entity_name = read_required_string(
        artifact_request._entity_name,
        "_artifact_request._entity_name",
      );
      if (typeof raw_entity_name !== "string") return raw_entity_name;
      const entity_name = canonical_entity_id(raw_entity_name);
      if (!entity_name) {
        return error_result(
          "E_XVIBE_ARTIFACT_REQUEST_INVALID",
          "_artifact_request._entity_name must normalize to a non-empty id",
        );
      }

      const raw_view_id = read_required_string(
        artifact_request._view_id,
        "_artifact_request._view_id",
      );
      if (typeof raw_view_id !== "string") return raw_view_id;
      const view_id = normalize_artifact_id(raw_view_id);
      if (!view_id) {
        return error_result(
          "E_XVIBE_ARTIFACT_REQUEST_INVALID",
          "_artifact_request._view_id must normalize to a non-empty id",
        );
      }

      let view_exists = false;
      try {
        view_exists = await this.artifact_resolver.viewExists(
          app_id,
          env,
          view_id,
        );
      } catch (error) {
        return error_result(
          "E_XVIBE_SERVER_XVM_ERROR",
          "Failed to inspect existing view artifacts",
          { _error: error instanceof Error ? error.message : String(error) },
        );
      }

      let reusable_entity_schema:
        | Record<string, any>
        | ArtifactExecutorError
        | undefined;
      let reusable_semantic_context: SemanticGeneratedContext | undefined;
      if (view_exists) {
        const existing_path = view_file_path({
          _app_id: app_id,
          _env: env,
          _view_id: view_id,
        });
        const existing_entity_schema =
          artifact_type === "form"
            ? await load_form_entity_schema({
                _app_id: app_id,
                _env: env,
                _entity_name: entity_name,
                _artifact_resolver: this.artifact_resolver,
              })
            : await load_table_entity_schema({
                _app_id: app_id,
                _env: env,
                _entity_name: entity_name,
                _artifact_resolver: this.artifact_resolver,
              });
        if (is_error_result(existing_entity_schema)) {
          return existing_entity_schema;
        }
        const existing_semantic_context = await build_semantic_generated_context({
          _app_id: app_id,
          _env: env,
          _entity_name: entity_name,
          _schema: existing_entity_schema,
          _artifact_resolver: this.artifact_resolver,
        });
        const existing_view = await this.artifact_resolver.getView(
          app_id,
          env,
          view_id,
        );
        const existing_view_valid =
          _xu.is_plain_object(existing_view) &&
          (artifact_type === "form"
            ? existing_form_view_has_confirmed_fields({
                _view: existing_view,
                _view_id: view_id,
                _fields: existing_semantic_context._fields,
              })
            : validate_generated_table_view({
                _view: existing_view,
                _view_id: view_id,
                _entity_name: entity_name,
                _fields: existing_semantic_context._fields,
              }) === null);
        if (existing_view_valid) {
          _xlog.log(`[xvibe] ${artifact_type} artifact already exists`, {
            _app_id: app_id,
            _env: env,
            _view_id: view_id,
            ...(typeof existing_path === "string" ? { _path: existing_path } : {}),
          });
          return {
            _ok: true,
            _artifact_type: artifact_type,
            _operation: "create",
            _view_id: view_id,
            _entity_name: entity_name,
            _already_exists: true,
            _path: typeof existing_path === "string" ? existing_path : "",
          };
        }
        reusable_entity_schema = existing_entity_schema;
        reusable_semantic_context = existing_semantic_context;
        _xlog.log(`[xvibe] ${artifact_type} artifact exists but needs repair`, {
          _app_id: app_id,
          _env: env,
          _view_id: view_id,
          _entity_name: entity_name,
          ...(typeof existing_path === "string" ? { _path: existing_path } : {}),
        });
      }

      const entity_schema =
        reusable_entity_schema ??
        (artifact_type === "form"
          ? await load_form_entity_schema({
              _app_id: app_id,
              _env: env,
              _entity_name: entity_name,
              _artifact_resolver: this.artifact_resolver,
            })
          : await load_table_entity_schema({
              _app_id: app_id,
              _env: env,
              _entity_name: entity_name,
              _artifact_resolver: this.artifact_resolver,
            }));
      if (is_error_result(entity_schema)) {
        return entity_schema;
      }

      const semantic_context =
        reusable_semantic_context ??
        await build_semantic_generated_context({
          _app_id: app_id,
          _env: env,
          _entity_name: entity_name,
          _schema: entity_schema,
          _artifact_resolver: this.artifact_resolver,
        });

      let matching_flow_id: string | null = null;
      let success_view_id: string | null = null;
      if (artifact_type === "form") {
        const candidate_flow_id =
          semantic_context._flows.find((flow) => flow._kind === "create")?._id ??
          matching_create_flow_id(entity_name);
        _xlog.log("[xvibe] form flow wiring detected", {
          _app_id: app_id,
          _env: env,
          _entity_name: entity_name,
          _view_id: view_id,
          _flow_id: candidate_flow_id,
        });

        try {
          const matching_flow_exists = await this.artifact_resolver.flowExists(
            app_id,
            env,
            candidate_flow_id,
          );
          if (matching_flow_exists) {
            matching_flow_id = candidate_flow_id;
            _xlog.log("[xvibe] form submit wired", {
              _app_id: app_id,
              _env: env,
              _entity_name: entity_name,
              _view_id: view_id,
              _flow_id: candidate_flow_id,
            });
          } else {
            _xlog.log("[xvibe] form submit not wired", {
              _app_id: app_id,
              _env: env,
              _entity_name: entity_name,
              _view_id: view_id,
              _flow_id: candidate_flow_id,
              _reason: "matching_flow_not_found",
            });
          }
        } catch (error) {
          _xlog.log("[xvibe] form submit not wired", {
            _app_id: app_id,
            _env: env,
            _entity_name: entity_name,
            _view_id: view_id,
            _flow_id: candidate_flow_id,
            _reason: "flow_inspection_failed",
            _error: error instanceof Error ? error.message : String(error),
          });
        }

        const candidate_success_view_id = `${entity_name}-list`;
        try {
          const success_view_exists = await this.artifact_resolver.viewExists(
            app_id,
            env,
            candidate_success_view_id,
          );
          if (success_view_exists) {
            success_view_id = candidate_success_view_id;
          }
        } catch {
          success_view_id = null;
        }
      }

      const view =
        artifact_type === "form"
          ? generate_form_view({
              _view_id: view_id,
              _entity_name: entity_name,
              _schema: entity_schema,
              _flow_id: matching_flow_id,
              _success_view_id: success_view_id,
              _semantic_context: semantic_context,
            })
          : generate_table_view({
              _view_id: view_id,
              _entity_name: entity_name,
              _schema: entity_schema,
              _semantic_context: semantic_context,
            });

      if (artifact_type === "table") {
        const validation = validate_generated_table_view({
          _view: view,
          _view_id: view_id,
          _entity_name: entity_name,
          _fields: semantic_context._fields,
        });
        if (validation) {
          _xlog.error("[xvibe] generated table validation failed", {
            _app_id: app_id,
            _env: env,
            _view_id: view_id,
            _entity_name: entity_name,
            _error: validation._error,
          });
          return validation;
        }
      }

      let persist_response: any;
      try {
        persist_response = await _x.execute({
          _module: "server-xvm",
          _op: "push_update",
          _params: {
            _app_id: app_id,
            _env: env,
            _view: view,
          },
        } as any);
      } catch (error) {
        return error_result(
          "E_XVIBE_SERVER_XVM_ERROR",
          `Failed to persist ${artifact_type} artifact`,
          { _error: error instanceof Error ? error.message : String(error) },
        );
      }

      if (!persist_response?._ok) {
        return error_result(
          "E_XVIBE_SERVER_XVM_ERROR",
          `Failed to persist ${artifact_type} artifact`,
          { _error: persist_response?._result ?? persist_response?._error },
        );
      }

      const file_path = view_file_path({
        _app_id: app_id,
        _env: env,
        _view_id: view_id,
      });
      if (typeof file_path !== "string") {
        return file_path;
      }

      _xlog.log(`[xvibe] ${artifact_type} artifact created`, {
        _app_id: app_id,
        _env: env,
        _view_id: view_id,
        _entity_name: entity_name,
        _path: file_path,
      });
      if (artifact_type === "table") {
        _xlog.log("[xvibe] generated table bound to entity", {
          _app_id: app_id,
          _env: env,
          _view_id: view_id,
          _entity_name: entity_name,
          _data_source: `${entity_name}.records`,
        });
      }

      return {
        _ok: true,
        _artifact_type: artifact_type,
        _operation: "create",
        _view_id: view_id,
        _entity_name: entity_name,
        _path: file_path,
      };
    }

    const raw_entity_name = read_required_string(
      artifact_request._entity_name,
      "_artifact_request._entity_name",
    );
    if (typeof raw_entity_name !== "string") return raw_entity_name;
    const entity_name = canonical_entity_id(raw_entity_name);
    if (!entity_name) {
      return error_result(
        "E_XVIBE_ARTIFACT_REQUEST_INVALID",
        "_artifact_request._entity_name must normalize to a non-empty id",
      );
    }
    const entity_title = read_optional_artifact_string(
      artifact_request._entity_title,
      "_artifact_request._entity_title",
    );
    if (is_error_result(entity_title)) {
      return entity_title;
    }
    _xlog.log("[xvibe] artifact request fields", {
      _artifact_type: "entity",
      _entity_name: entity_name,
      ...(entity_title ? { _entity_title: entity_title } : {}),
      _fields: artifact_request._fields ?? [],
    });

    const fields = validate_schema_fields(artifact_request._fields);
    if (is_error_result(fields)) {
      return fields;
    }

    let entity_exists = false;
    try {
      entity_exists = await this.artifact_resolver.entityExists(
        app_id,
        env,
        entity_name,
      );
    } catch (error) {
      return error_result(
        "E_XVIBE_SERVER_XVM_ERROR",
        "Failed to inspect existing entity artifacts",
        { _error: error instanceof Error ? error.message : String(error) },
      );
    }

    if (entity_exists) {
      const existing_entity_id =
        await this.artifact_resolver.resolveEntityId(app_id, env, entity_name);
      const existing_entity =
        existing_entity_id
          ? await this.artifact_resolver.getEntity(app_id, env, existing_entity_id)
          : await this.artifact_resolver.getEntity(app_id, env, entity_name);
      const existing_schema = validated_existing_entity_schema({
        _entity: existing_entity,
        _entity_name: entity_name,
        _requested_schema: fields,
      });
      if (is_error_result(existing_schema)) {
        return existing_schema;
      }

      const merged = merge_entity_schema_fields({
        _existing_schema: existing_schema,
        _requested_schema: fields,
      });
      const existing_title =
        _xu.is_plain_object(existing_entity) &&
        typeof existing_entity._title === "string" &&
        existing_entity._title.trim().length > 0
          ? existing_entity._title.trim()
          : undefined;
      const should_update_title = Boolean(entity_title && !existing_title);
      const should_update_identity = Boolean(existing_entity_id && existing_entity_id !== entity_name);
      const existing_path = entity_file_path({
        _app_id: app_id,
        _env: env,
        _entity_name: entity_name,
      });
      if (typeof existing_path !== "string") {
        return existing_path;
      }
      _xlog.log("[xvibe] entity artifact already exists", {
        _app_id: app_id,
        _env: env,
        _entity_name: entity_name,
        _path: existing_path,
        _matched_entity_name: existing_entity_id ?? entity_name,
        _idempotent: !merged._updated && !should_update_title && !should_update_identity,
      });

      if (merged._updated || should_update_title || should_update_identity) {
        const entity = {
          ...(existing_entity ?? {}),
          _id: entity_name,
          ...(entity_title && !existing_title ? { _title: entity_title } : {}),
          _schema: merged._schema,
        };
        const persist_response = await _x.execute({
          _module: "server-xvm",
          _op: "set_entity",
          _params: {
            _app_id: app_id,
            _env: env,
            _entity: entity,
          },
        } as any);

        if (!persist_response?._ok) {
          return error_result(
            "E_XVIBE_SERVER_XVM_ERROR",
            "Failed to update existing entity artifact",
            { _entity_name: entity_name, _error: persist_response?._result ?? persist_response?._error },
          );
        }

        const reloaded =
          await this.artifact_resolver.getEntity(app_id, env, entity_name);
        const verified_schema = validated_existing_entity_schema({
          _entity: reloaded,
          _entity_name: entity_name,
          _requested_schema: fields,
        });
        if (is_error_result(verified_schema)) {
          return verified_schema;
        }
        const missing_fields = missing_schema_fields({
          _schema: verified_schema,
          _required_schema: fields,
        });
        if (missing_fields.length > 0) {
          return error_result(
            "E_XVIBE_ENTITY_SCHEMA_UNAVAILABLE",
            `Entity schema is invalid: ${entity_name}`,
            {
              _entity: entity_name,
              _missing_fields: missing_fields,
            },
          );
        }

        if (should_update_identity) {
          const delete_alias_result = await delete_entity_aliases({
            _app_id: app_id,
            _env: env,
            _canonical_entity_name: entity_name,
            _matched_entity_name: existing_entity_id,
          });
          if (delete_alias_result) return delete_alias_result;
        }
      }

      return {
        _ok: true,
        _artifact_type: "entity",
        _operation: "create",
        _entity_name: entity_name,
        ...(entity_title ? { _entity_title: entity_title } : {}),
        _already_exists: true,
        _updated: merged._updated || should_update_title || should_update_identity,
        _path: existing_path,
      };
    }

    const entity = {
      _id: entity_name,
      ...(entity_title ? { _title: entity_title } : {}),
      _schema: fields,
    };

    _xlog.log("[xvibe] entity artifact generated", {
      _app_id: app_id,
      _env: env,
      _entity_name: entity_name,
      _field_count: Object.keys(fields).length,
    });

    const persist_response = await _x.execute({
      _module: "server-xvm",
      _op: "set_entity",
      _params: {
        _app_id: app_id,
        _env: env,
        _entity: entity,
      },
    } as any);

    if (!persist_response?._ok) {
      return error_result(
        "E_XVIBE_SERVER_XVM_ERROR",
        "Failed to persist entity artifact",
        { _entity_name: entity_name, _error: persist_response?._result ?? persist_response?._error },
      );
    }

    const file_path = entity_file_path({
      _app_id: app_id,
      _env: env,
      _entity_name: entity_name,
    });
    if (typeof file_path !== "string") {
      return file_path;
    }

    _xlog.log("[xvibe] entity artifact created", {
      _app_id: app_id,
      _env: env,
      _entity_name: entity_name,
      _path: file_path,
    });
    _xlog.log("[xvibe] entity persisted fields", {
      _app_id: app_id,
      _env: env,
      _entity_name: entity_name,
      _fields: Object.keys(fields),
    });

    const reloaded =
      await this.artifact_resolver.getEntity(app_id, env, entity_name);
    const verified_schema = validated_existing_entity_schema({
      _entity: reloaded,
      _entity_name: entity_name,
      _requested_schema: fields,
    });
    if (is_error_result(verified_schema)) {
      return verified_schema;
    }
    const missing_fields = missing_schema_fields({
      _schema: verified_schema,
      _required_schema: fields,
    });
    if (missing_fields.length > 0) {
      return error_result(
        "E_XVIBE_ENTITY_SCHEMA_UNAVAILABLE",
        `Entity schema is invalid: ${entity_name}`,
        {
          _entity: entity_name,
          _missing_fields: missing_fields,
        },
      );
    }

    return {
      _ok: true,
      _artifact_type: "entity",
      _operation: "create",
      _entity_name: entity_name,
      ...(entity_title ? { _entity_title: entity_title } : {}),
      _path: file_path,
    };
  }
}
