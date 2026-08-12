import { _xlog, _xu } from "@xpell/core";
import type {
  XVibeIntentEngineRequest,
  XVibeIntentResult,
} from "../XVibeTypes.js";
import { resolve_guide_semantic_artifact } from "../Guide/GuideActionResolver.js";
import { xvibe_request_has_known_view_target } from "./IntentArbitration.js";
import type { XVibeIntentProcessor } from "./XVibeIntentProcessor.js";

const CREATE_TABLE_FOR_PATTERN =
  /^\s*(?:create|make|add)\s+(?:a\s+)?(?:table|list)(?:\s+view)?\s+for\s+([\s\S]+?)(?:\s+(?:called|named)\s+([\s\S]+?))?\s*[.!?]?\s*$/iu;
const CREATE_ENTITY_TABLE_PATTERN =
  /^\s*(?:create|make|add)\s+([\s\S]+?)\s+(?:table|list)(?:\s+view)?(?:\s+(?:called|named)\s+([\s\S]+?))?\s*[.!?]?\s*$/iu;
const FORBIDDEN_TABLE_ACTION_PATTERN = /\b(?:table|list)\b/iu;
const FORBIDDEN_ACTION_PATTERN =
  /\b(?:delete|modify|rename|update|remove|edit)\b/iu;

function normalize_request_id(value: string): string | null {
  const normalized = _xu.normalize_id(value);
  return normalized || null;
}

function normalize_project_artifact_id(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/gu, "_")
    .replace(/_+/gu, "_")
    .replace(/-+/gu, "-")
    .replace(/^[_-]+|[_-]+$/gu, "");
}

function extract_table_request(raw_value: string, raw_view_id?: string): {
  _entity_name: string;
  _view_id: string;
} | null {
  if (/\bwith\b/iu.test(raw_value)) {
    return null;
  }

  const entity_name = normalize_request_id(raw_value);
  if (!entity_name) {
    return null;
  }

  if (raw_view_id !== undefined) {
    const view_id = normalize_request_id(raw_view_id);
    if (!view_id) {
      return null;
    }

    return {
      _entity_name: entity_name,
      _view_id: view_id,
    };
  }

  return {
    _entity_name: entity_name,
    _view_id: `${entity_name}-list`,
  };
}

function read_first_project_entity_id(project_memory: unknown): string | undefined {
  if (!_xu.is_plain_object(project_memory)) return undefined;
  const semantic_plan =
    _xu.is_plain_object(project_memory._semantic_generation_plan)
      ? project_memory._semantic_generation_plan
      : {};
  const proposed =
    _xu.is_plain_object(project_memory._proposed)
      ? project_memory._proposed
      : {};
  const candidates = [
    ...(Array.isArray(semantic_plan._entities) ? semantic_plan._entities : []),
    ...(Array.isArray(proposed._entities) ? proposed._entities : []),
  ].filter((item): item is Record<string, any> => _xu.is_plain_object(item));

  for (const candidate of candidates) {
    const raw =
      typeof candidate._entity_id === "string"
        ? candidate._entity_id
        : typeof candidate._id === "string"
          ? candidate._id
          : typeof candidate._name === "string"
            ? candidate._name
            : undefined;
    const entity_id = raw ? normalize_project_artifact_id(raw) : "";
    if (entity_id) return entity_id;
  }

  return undefined;
}

export class TableProcessor implements XVibeIntentProcessor {
  private diagnostic_reason = "table_processor_no_match";

  async analyze(
    request: XVibeIntentEngineRequest,
  ): Promise<XVibeIntentResult | null> {
    const message = request._message.trim();
    if (!message) {
      return this.skip("empty_message");
    }

    const guide_recommendation =
      request._runtime_context._guide_active_recommendation;
    if (
      guide_recommendation?._type === "view" &&
      _xu.normalize_prompt(guide_recommendation._action?._prompt) ===
        _xu.normalize_prompt(message) &&
      guide_recommendation._action?._requirement
    ) {
      const artifact = resolve_guide_semantic_artifact({
        _requirement_type: "view",
        _item_id: guide_recommendation._action._requirement._id,
        _item_title: guide_recommendation._action._requirement._title,
        _project_memory: request._runtime_context._project_memory,
      });
      const view_id = artifact._view_id || artifact._id;
      const entity_name =
        read_first_project_entity_id(request._runtime_context._project_memory) ||
        _xu.normalize_id(guide_recommendation._action._requirement._title);
      if (!view_id || !entity_name) {
        return this.skip("guide_view_artifact_unresolved");
      }

      this.diagnostic_reason = "table_processor_matched";
      _xlog.log("[xvibe] guide table processor matched", {
        _entity_name: entity_name,
        _view_id: view_id,
        _source: artifact._source,
      });

      return {
        _message_type: "generate",
        _execution_level: "artifact",
        _should_mutate: true,
        _confidence: artifact._confidence,
        _reason: "Create Guide-resolved list view artifact request.",
        _artifact_type: "table",
        _artifact_request: {
          _operation: "create",
          _entity_name: entity_name,
          _view_id: view_id,
        },
        _actions: [],
      };
    }

    if (
      FORBIDDEN_TABLE_ACTION_PATTERN.test(message) &&
      FORBIDDEN_ACTION_PATTERN.test(message)
    ) {
      return this.skip("forbidden_table_action");
    }

    const table_for_match = CREATE_TABLE_FOR_PATTERN.exec(message);
    const entity_table_match = table_for_match
      ? null
      : CREATE_ENTITY_TABLE_PATTERN.exec(message);
    const raw_table_request =
      table_for_match?.[1]?.trim() ?? entity_table_match?.[1]?.trim();
    const raw_view_id =
      table_for_match?.[2]?.trim() ?? entity_table_match?.[2]?.trim();
    if (!raw_table_request) {
      return this.skip("table_create_pattern_no_match");
    }

    if (xvibe_request_has_known_view_target(request, raw_table_request)) {
      return this.skip("target_resolves_to_view");
    }

    const table_request = extract_table_request(
      raw_table_request,
      raw_view_id,
    );
    if (!table_request) {
      return this.skip("invalid_table_request");
    }

    this.diagnostic_reason = "table_processor_matched";
    _xlog.log("[xvibe] table processor matched", {
      _entity_name: table_request._entity_name,
      _view_id: table_request._view_id,
    });

    return {
      _message_type: "generate",
      _execution_level: "artifact",
      _should_mutate: true,
      _confidence: 1,
      _reason: "Create table artifact request.",
      _artifact_type: "table",
      _artifact_request: {
        _operation: "create",
        _entity_name: table_request._entity_name,
        _view_id: table_request._view_id,
      },
      _actions: [],
    };
  }

  _diagnostic_reason(): string | undefined {
    return this.diagnostic_reason;
  }

  private skip(reason: string): null {
    this.diagnostic_reason = reason;
    _xlog.log("[xvibe] table processor skipped", {
      _reason: reason,
    });
    return null;
  }
}
