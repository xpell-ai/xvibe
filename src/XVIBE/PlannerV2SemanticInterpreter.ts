import { _x, _xlog, _xu } from "@xpell/core";
import {
  normalize_xvibe_planner_v2_semantic_interpretation,
  type XVibePlannerV2PlanningDecision,
  type XVibePlannerV2PlanningQuestion,
  type XVibePlannerV2SemanticInterpretation,
  type XVibePlannerV2StarterCapabilityContract,
} from "./PlannerV2Contracts.js";
import { extract_balanced_json } from "./VibeOutputParser.js";

export const XVIBE_PLANNER_V2_SEMANTIC_SYSTEM_PROMPT = [
  "You are XVibe Planner V2 semantic interpreter.",
  "Your only job is to understand the user's intended application meaning and return structured JSON.",
  "Use the starter capability context only as application-shape guidance. Do not infer the user's domain from the starter.",
  "Preserve concepts, units, quantities, time periods, and terms explicitly stated by the user.",
  "Do not substitute adjacent concepts. For example, do not replace one metric with a related metric unless the user said it.",
  "Distinguish domain concepts, records, metrics, units, temporal concepts, actions, goals, constraints, audience, and integrations.",
  "Represent uncertainty in _unresolved_information and confidence fields.",
  "Do not produce Xpell operations, XUI objects, entity IDs, view IDs, flow IDs, modules, persistence paths, execution graphs, readiness, confirmation state, or starter mutations.",
  "Return only one JSON object matching this shape:",
  JSON.stringify({
    _type: "xvibe-planner-v2-semantic-interpretation",
    _purpose: "short purpose in the user's terms",
    _summary: "optional concise summary",
    _domain_label: "optional domain label",
    _audience: "optional target user/audience",
    _concepts: [
      {
        _concept_id: "semantic-only stable concept id",
        _kind:
          "domain | entity | record | metric | unit | time | action | goal | constraint | audience | integration | unknown",
        _label: "concept label from the user's meaning",
        _description: "optional meaning description",
        _aliases: [],
        _attributes: {},
        _relations: [
          {
            _relation: "semantic relationship",
            _target_concept_id: "another concept id",
          },
        ],
        _provenance: {
          _source: "user | model",
          _confidence: {
            _score: 0.8,
            _reason: "optional reason",
          },
        },
      },
    ],
    _unresolved_information: [
      {
        _id: "missing_decision",
        _label: "missing information",
        _reason: "why it matters semantically",
        _required: false,
      },
    ],
    _confidence: {
      _score: 0.8,
      _reason: "overall semantic confidence",
    },
    _provenance: {
      _source: "model",
      _confidence: {
        _score: 0.8,
      },
    },
  }),
].join("\n");

export type XVibePlannerV2SemanticGenerateJsonInput = {
  prompt: string;
  system: string;
  context: Record<string, unknown>;
  response_format: { type: "json_object" };
  _task: string;
  _capability: string;
  _provider?: string;
};

export type XVibePlannerV2SemanticGenerateJson = (
  input: XVibePlannerV2SemanticGenerateJsonInput,
) => Promise<unknown>;

export type XVibePlannerV2SemanticInterpreterInput = {
  _app_id: string;
  _env: string;
  _conversation_id?: string;
  _message: string;
  _starter_id: string;
  _starter_shape: string;
  _starter_capability_contract: XVibePlannerV2StarterCapabilityContract;
  _current_interpretation?: XVibePlannerV2SemanticInterpretation;
  _confirmed_decisions?: XVibePlannerV2PlanningDecision[];
  _active_question?: XVibePlannerV2PlanningQuestion;
};

export type XVibePlannerV2SemanticInterpreterError = {
  _code: string;
  _message: string;
  _recoverable: true;
  _details?: Record<string, unknown>;
};

export type XVibePlannerV2SemanticInterpreterResult =
  | {
    _ok: true;
    _input: XVibePlannerV2SemanticInterpreterInput;
    _raw_result: unknown;
    _interpretation: XVibePlannerV2SemanticInterpretation;
    _warnings: string[];
  }
  | {
    _ok: false;
    _input: XVibePlannerV2SemanticInterpreterInput;
    _raw_result?: unknown;
    _error: XVibePlannerV2SemanticInterpreterError;
    _warnings: string[];
  };

async function default_generate_json(
  input: XVibePlannerV2SemanticGenerateJsonInput,
): Promise<unknown> {
  return _x.execute({
    _module: "xai",
    _op: "generate",
    _params: {
      _prompt: input.prompt,
      _task: input._task,
      _capability: input._capability,
      system: input.system,
      context: input.context,
      response_format: input.response_format,
      ...(input._provider ? { _provider: input._provider } : {}),
    },
  } as any);
}

function unwrap_command_result(value: unknown): unknown {
  if (!_xu.is_plain_object(value) || typeof value._ok !== "boolean") {
    return value;
  }
  if (value._ok === false) {
    throw new Error("planner v2 semantic provider command failed");
  }
  return Object.prototype.hasOwnProperty.call(value, "_result")
    ? value._result
    : value;
}

function parse_structured_result(value: unknown): unknown {
  const unwrapped = unwrap_command_result(value);
  if (typeof unwrapped === "string") {
    return JSON.parse(extract_balanced_json(unwrapped));
  }
  if (_xu.is_plain_object(unwrapped)) {
    if (typeof unwrapped._text === "string") {
      return JSON.parse(extract_balanced_json(unwrapped._text));
    }
    if (_xu.is_plain_object(unwrapped._object)) {
      return unwrapped._object;
    }
  }
  return unwrapped;
}

function safe_diagnostic_value(value: unknown): unknown {
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return String(value);
  }
}

export class PlannerV2SemanticInterpreter {
  private readonly generate_json: XVibePlannerV2SemanticGenerateJson;

  constructor(options: {
    _generate_json?: XVibePlannerV2SemanticGenerateJson;
  } = {}) {
    this.generate_json = options._generate_json ?? default_generate_json;
  }

  async interpret(
    input: XVibePlannerV2SemanticInterpreterInput,
  ): Promise<XVibePlannerV2SemanticInterpreterResult> {
    const context = {
      _planner_version: "v2",
      _semantic_interpreter_version: 1,
      _user_message: input._message,
      _starter: {
        _id: input._starter_id,
        _shape: input._starter_shape,
        _capability_contract: input._starter_capability_contract,
      },
      ...(input._current_interpretation
        ? { _current_interpretation: input._current_interpretation }
        : {}),
      ...(input._confirmed_decisions
        ? { _confirmed_decisions: input._confirmed_decisions }
        : {}),
      ...(input._active_question
        ? { _active_question: input._active_question }
        : {}),
    };

    _xlog.log("[xvibe] planner v2 semantic interpreter input", {
      _planner_version: "v2",
      _app_id: input._app_id,
      _env: input._env,
      _conversation_id: input._conversation_id,
      _starter_id: input._starter_id,
      _starter_shape: input._starter_shape,
      _message_chars: input._message.length,
      _capability_count: input._starter_capability_contract._capabilities.length,
    });

    let raw_result: unknown;
    try {
      raw_result = await this.generate_json({
        prompt: input._message,
        system: XVIBE_PLANNER_V2_SEMANTIC_SYSTEM_PROMPT,
        context,
        response_format: { type: "json_object" },
        _task: "planner-v2-semantic-interpretation",
        _capability: "json",
      });
      _xlog.log("[xvibe] planner v2 semantic raw result", {
        _result: safe_diagnostic_value(raw_result),
      });

      const structured_result = parse_structured_result(raw_result);
      const validation =
        normalize_xvibe_planner_v2_semantic_interpretation({
          _value: structured_result,
          _source_context: {
            _message: input._message,
            _app_id: input._app_id,
            _env: input._env,
            ...(input._conversation_id
              ? { _conversation_id: input._conversation_id }
              : {}),
            _starter_id: input._starter_id,
            _starter_shape: input._starter_capability_contract._shape,
          },
        });

      _xlog.log("[xvibe] planner v2 semantic validation result", {
        _ok: validation._ok,
        ...(validation._ok
          ? { _warnings: validation._warnings }
          : { _errors: validation._errors, _warnings: validation._warnings }),
      });

      if (!validation._ok) {
        return {
          _ok: false,
          _input: input,
          _raw_result: raw_result,
          _error: {
            _code: "planner_v2_semantic_validation_failed",
            _message: "Planner V2 semantic interpretation failed validation.",
            _recoverable: true,
            _details: {
              _errors: validation._errors,
            },
          },
          _warnings: validation._warnings,
        };
      }

      _xlog.log("[xvibe] planner v2 semantic normalized interpretation", {
        _interpretation: validation._value,
      });

      return {
        _ok: true,
        _input: input,
        _raw_result: raw_result,
        _interpretation: validation._value,
        _warnings: validation._warnings,
      };
    } catch (error) {
      _xlog.warn("[xvibe] planner v2 semantic interpreter failed", {
        _error: error instanceof Error ? error.message : String(error),
      });
      return {
        _ok: false,
        _input: input,
        ...(raw_result !== undefined ? { _raw_result: raw_result } : {}),
        _error: {
          _code: "planner_v2_semantic_interpretation_failed",
          _message: error instanceof Error ? error.message : String(error),
          _recoverable: true,
        },
        _warnings: [],
      };
    }
  }
}
