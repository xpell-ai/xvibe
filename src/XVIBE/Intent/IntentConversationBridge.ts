import { _xlog, type XCommand } from "@xpell/core";
import { _xu } from "@xpell/node-core";
import { ConversationManager } from "../Conversation/ConversationManager.js";
import { normalize_learned_intent_prompt } from "../IntentMemory/IntentMemoryStore.js";
import type { XVibeJsonObject } from "../VibeOutputParser.js";
import type { XVibeIntentEngine } from "../XVibeIntentEngine.js";
import type {
  XVibeIntentResult,
  XVibeIntentRuntimeContext,
} from "../XVibeTypes.js";

const XVIBE_INVALID_INTENT_REQUEST = "E_XVIBE_INVALID_INTENT_REQUEST";
const XVIBE_INVALID_INTENT_RESULT = "E_XVIBE_INVALID_INTENT_RESULT";

type IntentConversationBridgeAnalyzeInput = {
  _cmd: XCommand;
  _intent_engine: XVibeIntentEngine;
  _structured_error_payload?: (error: unknown) => XVibeJsonObject | undefined;
  _runtime_skills_provider?: (input: {
    _app_id: string;
    _env: string;
  }) => unknown;
  _transform_intent_result?: (input: {
    _message: string;
    _app_id: string;
    _env: string;
    _conversation_id: string;
    _runtime_context: XVibeIntentRuntimeContext;
    _intent: XVibeIntentResult;
    _processor?: string;
  }) => Promise<XVibeIntentResult> | XVibeIntentResult;
};

function explicit_error(code: string, message: string, details?: XVibeJsonObject) {
  return {
    _ok: false,
    _error: {
      _code: code,
      _message: message,
      ...(details ? { _details: details } : {}),
    },
  };
}

function normalize_intent_action_ids(intent: XVibeIntentResult | undefined): void {
  if (!intent || !Array.isArray(intent._actions)) {
    return;
  }

  let normalized = false;
  const action_ids: string[] = [];
  for (const [index, action] of intent._actions.entries()) {
    if (!_xu.is_plain_object(action)) {
      continue;
    }

    if (typeof action._id !== "string" || action._id.trim().length === 0) {
      action._id = `action-${index + 1}`;
      normalized = true;
    }

    action_ids.push(String(action._id));
  }

  if (normalized) {
    _xlog.log("[xvibe] intent action ids normalized", {
      _action_ids: action_ids,
    });
  }
}

function runtime_type(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (typeof value !== "object") return typeof value;
  return value.constructor?.name ?? "object";
}

function is_plain_json_object(value: unknown): value is Record<string, unknown> {
  if (Object.prototype.toString.call(value) !== "[object Object]") return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

export type XVibeJsonCompatibilityIssue = {
  _path: string;
  _runtime_type: string;
};

export type XVibeJsonCompatibilityNormalizationResult =
  | {
    _ok: true;
    _value: unknown;
  }
  | {
    _ok: false;
    _issue: XVibeJsonCompatibilityIssue;
  };

function json_child_path(path: string, key: string | number): string {
  if (typeof key === "number") return `${path}[${key}]`;
  if (/^[A-Za-z_$][A-Za-z0-9_$]*$/u.test(key)) return `${path}.${key}`;
  return `${path}[${JSON.stringify(key)}]`;
}

export function normalize_json_compatible_intent_value(
  value: unknown,
  path = "$",
  active_objects = new WeakSet<object>(),
): XVibeJsonCompatibilityNormalizationResult {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean"
  ) {
    return {
      _ok: true,
      _value: value,
    };
  }

  if (typeof value === "number") {
    return Number.isFinite(value)
      ? {
        _ok: true,
        _value: value,
      }
      : {
        _ok: false,
        _issue: {
          _path: path,
          _runtime_type: runtime_type(value),
        },
      };
  }

  if (typeof value === "undefined") {
    return {
      _ok: false,
      _issue: {
        _path: path,
        _runtime_type: "undefined",
      },
    };
  }

  if (typeof value !== "object") {
    return {
      _ok: false,
      _issue: {
        _path: path,
        _runtime_type: runtime_type(value),
      },
    };
  }

  if (active_objects.has(value)) {
    return {
      _ok: false,
      _issue: {
        _path: path,
        _runtime_type: "circular",
      },
    };
  }

  active_objects.add(value);
  try {
    if (Array.isArray(value)) {
      const normalized: unknown[] = [];
      for (let index = 0; index < value.length; index += 1) {
        if (!Object.prototype.hasOwnProperty.call(value, index)) {
          continue;
        }
        const child_value = value[index];
        if (child_value === undefined) {
          continue;
        }
        const child = normalize_json_compatible_intent_value(
          child_value,
          json_child_path(path, index),
          active_objects,
        );
        if (!child._ok) return child;
        normalized.push(child._value);
      }
      return {
        _ok: true,
        _value: normalized,
      };
    }

    if (!is_plain_json_object(value)) {
      return {
        _ok: false,
        _issue: {
          _path: path,
          _runtime_type: runtime_type(value),
        },
      };
    }

    const normalized: Record<string, unknown> = {};
    for (const [key, child_value] of Object.entries(value)) {
      if (child_value === undefined) {
        continue;
      }
      const child = normalize_json_compatible_intent_value(
        child_value,
        json_child_path(path, key),
        active_objects,
      );
      if (!child._ok) return child;
      normalized[key] = child._value;
    }

    return {
      _ok: true,
      _value: normalized,
    };
  } finally {
    active_objects.delete(value);
  }
}

function find_non_json_compatible_value(
  value: unknown,
  path = "$",
): XVibeJsonCompatibilityIssue | null {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean"
  ) {
    return null;
  }

  if (typeof value === "number") {
    return Number.isFinite(value)
      ? null
      : { _path: path, _runtime_type: runtime_type(value) };
  }

  if (typeof value !== "object") {
    return { _path: path, _runtime_type: runtime_type(value) };
  }

  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) {
      const child =
        find_non_json_compatible_value(value[index], `${path}[${index}]`);
      if (child) return child;
    }
    return null;
  }

  if (!is_plain_json_object(value)) {
    return { _path: path, _runtime_type: runtime_type(value) };
  }

  for (const [key, child_value] of Object.entries(value)) {
    const child =
      find_non_json_compatible_value(child_value, `${path}.${key}`);
    if (child) return child;
  }

  return null;
}

function selected_type_from_runtime_context(
  runtime_context: XVibeIntentRuntimeContext,
): string | undefined {
  const selected_object = runtime_context._selected_object;
  if (!_xu.is_plain_object(selected_object)) {
    return undefined;
  }

  return typeof selected_object._type === "string" &&
    selected_object._type.trim().length > 0
    ? selected_object._type.trim()
    : undefined;
}

function intent_result_summary(input: {
  _processor?: string;
  _intent?: XVibeIntentResult;
  _result_ok?: boolean;
  _error_code?: string;
}): XVibeJsonObject {
  const intent = input._intent ?? undefined;
  const artifact: Record<string, any> | undefined =
    intent && _xu.is_plain_object(intent._artifact_request)
      ? intent._artifact_request as Record<string, any>
      : undefined;
  const actions: any[] =
    intent && Array.isArray(intent._actions) ? intent._actions : [];
  const executable_actions =
    actions.filter((action) =>
      _xu.is_plain_object(action) && action._executable === true
    ).length;
  return {
    ...(input._processor ? { _processor: input._processor } : {}),
    _result_type: intent ? "intent" : "none",
    _message_type: intent?._message_type,
    _execution_level: intent?._execution_level,
    _has_mutation_plan:
      intent?._artifact_type === "mutation-plan" ||
      artifact?._type === "mutation-plan",
    _mutation_step_count:
      Array.isArray(artifact?._steps) ? artifact?._steps.length : 0,
    _actions_count: actions.length,
    _executable_action_count: executable_actions,
    _status: artifact?._status,
    _ok: input._result_ok,
    ...(input._error_code ? { _error_code: input._error_code } : {}),
  };
}

export class IntentConversationBridge {
  static async analyze(input: IntentConversationBridgeAnalyzeInput) {
    try {
      const request =
        ConversationManager.readAnalyzeMessageRequest(input._cmd);

      _xlog.log("[xvibe] analyze-message", {
        _app_id: request._app_id,
        _env: request._env,
        _conversation_id: request._conversation_id,
      });

      if (request._runtime_context._runtime_skills === undefined) {
        const runtime_skills =
          input._runtime_skills_provider?.({
            _app_id: request._app_id,
            _env: request._env,
          });
        if (runtime_skills !== undefined) {
          request._runtime_context._runtime_skills = runtime_skills;
        }
      }

      const intent_result =
        await input._intent_engine.analyze({
          _message: request._message,
          _conversation_id: request._conversation_id,
          _runtime_context: request._runtime_context,
          ...(request._message_id
            ? {
              _metadata: {
                _message_id: request._message_id,
              },
            }
            : {}),
        });

      if (!intent_result._ok) {
        _xlog.warn("[xvibe] analyze-message normalized processor result", {
          ...intent_result_summary({
            _processor: intent_result._processor,
            _intent: intent_result._intent,
            _result_ok: false,
            _error_code: intent_result._error,
          }),
        });
        return explicit_error(
          XVIBE_INVALID_INTENT_REQUEST,
          intent_result._reason ?? "Invalid intent request",
          {
            _error: intent_result._error ?? "invalid_intent_request",
            ...(_xu.is_plain_object(intent_result._details)
              ? { _details: intent_result._details }
              : {}),
          },
        );
      }

      if (input._transform_intent_result && intent_result._intent) {
        intent_result._intent =
          await input._transform_intent_result({
            _message: request._message,
            _app_id: request._app_id,
            _env: request._env,
            _conversation_id: request._conversation_id,
            _runtime_context: request._runtime_context,
            _intent: intent_result._intent,
            ...(intent_result._processor
              ? { _processor: intent_result._processor }
              : {}),
          });
      }

      const normalized_json_intent =
        normalize_json_compatible_intent_value(intent_result._intent);
      if (!normalized_json_intent._ok) {
        _xlog.error("[xvibe] intent result is not JSON-compatible before conversation append", {
          _path: normalized_json_intent._issue._path,
          _runtime_type: normalized_json_intent._issue._runtime_type,
        });
        return explicit_error(
          XVIBE_INVALID_INTENT_RESULT,
          "Intent result must be JSON-compatible before conversation append.",
          normalized_json_intent._issue,
        );
      }
      intent_result._intent =
        normalized_json_intent._value as XVibeIntentResult;

      normalize_intent_action_ids(intent_result._intent);
      _xlog.log("[xvibe] analyze-message normalized processor result", {
        ...intent_result_summary({
          _processor: intent_result._processor,
          _intent: intent_result._intent,
          _result_ok: true,
        }),
      });
      const json_issue =
        find_non_json_compatible_value(intent_result._intent);
      if (json_issue) {
        _xlog.error("[xvibe] intent result is not JSON-compatible before conversation append", {
          _path: json_issue._path,
          _runtime_type: json_issue._runtime_type,
        });
        return explicit_error(
          XVIBE_INVALID_INTENT_RESULT,
          "Intent result must be JSON-compatible before conversation append.",
          json_issue,
        );
      }

      const selected_type =
        selected_type_from_runtime_context(request._runtime_context);

      const append_result: any = await ConversationManager.appendMessage({
        _params: {
          _app_id: request._app_id,
          _env: request._env,
          _conversation_id: request._conversation_id,
          _message: {
            _role: "tool",
            _text: "Intent analyzed.",
            _intent: intent_result._intent,
            _metadata: {
              _source: "xvibe.analyze-message",
              ...(intent_result._processor
                ? { _intent_processor: intent_result._processor }
                : {}),
              _normalized_prompt:
                normalize_learned_intent_prompt(request._message),
              ...(selected_type ? { _selected_type: selected_type } : {}),
            },
          },
        },
      } as unknown as XCommand);
      if (!append_result?._ok) {
        return append_result;
      }

      _xlog.log("[xvibe] analyze-message conversation artifact persisted", {
        _app_id: request._app_id,
        _env: request._env,
        _conversation_id: request._conversation_id,
        _message_id: append_result._result?._message?._id,
        ...intent_result_summary({
          _processor: intent_result._processor,
          _intent: intent_result._intent,
          _result_ok: true,
        }),
      });

      return {
        _ok: true,
        _intent: intent_result._intent,
        _result: {
          _intent: intent_result._intent,
          _message: append_result._result?._message,
          _conversation: append_result._result?._conversation,
        },
      };
    } catch (error) {
      const structured =
        input._structured_error_payload?.(error) ??
        ConversationManager.errorPayload(error);
      if (structured) {
        _xlog.error("[xvibe] analyze_message failed", error);
        return structured;
      }

      const message = error instanceof Error ? error.message : String(error);
      _xlog.error("[xvibe] analyze_message failed", error);
      return explicit_error(XVIBE_INVALID_INTENT_REQUEST, message);
    }
  }
}
