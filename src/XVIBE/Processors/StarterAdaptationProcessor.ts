import { _x, _xlog, _xu } from "@xpell/core";
import type {
  XVibeIntentEngineRequest,
  XVibeIntentResult,
  XVibeProjectMemory,
  XVibeRuntimeAssets,
} from "../XVibeTypes.js";
import {
  build_starter_adaptation_execution_plan,
  normalize_starter_metadata,
} from "../Starter/StarterAdaptation.js";
import type { XVibeIntentProcessor } from "./XVibeIntentProcessor.js";

function read_string(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : undefined;
}

function unwrap_command_result(value: unknown): unknown {
  if (!_xu.is_plain_object(value) || typeof value._ok !== "boolean") {
    return value;
  }
  if (value._ok === false) {
    return value;
  }
  return Object.prototype.hasOwnProperty.call(value, "_result")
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
    _xlog.warn("[xvibe] starter adaptation view load failed", {
      _app_id: input._app_id,
      _env: input._env,
      _view_id: input._view_id,
      _error: error instanceof Error ? error.message : String(error),
    });
  }
  return undefined;
}

function guide_starter_adaptation(request: XVibeIntentEngineRequest): Record<string, any> | undefined {
  const recommendation =
    request._runtime_context._guide_active_recommendation;
  if (
    recommendation?._type !== "starter-adaptation" ||
    !_xu.is_plain_object(recommendation._action?._starter_adaptation)
  ) {
    return undefined;
  }
  return recommendation._action._starter_adaptation as Record<string, any>;
}

function project_memory_from_request(input: {
  _request: XVibeIntentEngineRequest;
  _starter_adaptation: Record<string, any>;
}): Partial<XVibeProjectMemory> | null {
  if (_xu.is_plain_object(input._request._runtime_context._project_memory)) {
    return input._request._runtime_context._project_memory;
  }
  if (_xu.is_plain_object(input._starter_adaptation._confirmed_semantic_plan)) {
    const plan = input._starter_adaptation._confirmed_semantic_plan;
    return {
      _semantic_generation_plan: plan,
      _goal: read_string(plan._goal) ?? read_string(plan._title) ?? "",
      _vision: read_string(plan._summary) ?? "",
    } as Partial<XVibeProjectMemory>;
  }
  return null;
}

function runtime_assets_from_request(input: {
  _request: XVibeIntentEngineRequest;
  _starter_adaptation: Record<string, any>;
}): Partial<XVibeRuntimeAssets> {
  const runtime_assets =
    _xu.is_plain_object(input._request._runtime_context._runtime_assets)
      ? input._request._runtime_context._runtime_assets as Partial<XVibeRuntimeAssets>
      : {};
  const starter =
    normalize_starter_metadata(input._starter_adaptation._starter_metadata) ??
    normalize_starter_metadata(input._starter_adaptation);
  return {
    ...runtime_assets,
    ...(starter ? { _starter: starter } : {}),
  };
}

export class StarterAdaptationProcessor implements XVibeIntentProcessor {
  private diagnostic_reason = "starter_adaptation_no_active_guide_action";

  async analyze(
    request: XVibeIntentEngineRequest,
  ): Promise<XVibeIntentResult | null> {
    const starter_adaptation = guide_starter_adaptation(request);
    if (!starter_adaptation) {
      return this.skip("starter_adaptation_no_active_guide_action");
    }

    const app_id = read_string(request._runtime_context._app_id);
    const env = read_string(request._runtime_context._env);
    if (!app_id || !env) {
      return this.skip("starter_adaptation_context_missing");
    }

    const starter =
      normalize_starter_metadata(starter_adaptation._starter_metadata) ??
      normalize_starter_metadata(starter_adaptation);
    if (!starter || starter._adaptation_strategy === "none") {
      return this.skip("starter_adaptation_not_required");
    }

    const target_view_id =
      read_string(starter_adaptation._target_view_id) ??
      starter._entry_view_id ??
      "main";
    const current_view =
      _xu.is_plain_object(request._runtime_context._current_view)
        ? request._runtime_context._current_view
        : await load_view({
          _app_id: app_id,
          _env: env,
          _view_id: target_view_id,
        });
    const project_memory =
      project_memory_from_request({
        _request: request,
        _starter_adaptation: starter_adaptation,
      });
    const runtime_assets =
      runtime_assets_from_request({
        _request: request,
        _starter_adaptation: starter_adaptation,
      });
    const plan =
      build_starter_adaptation_execution_plan({
        _app_id: app_id,
        _env: env,
        _project_memory: project_memory,
        _runtime_assets: runtime_assets,
        _current_view: current_view,
        _starter_adaptation: starter_adaptation,
      });

    if (plan._ok && plan._status === "completed") {
      this.diagnostic_reason = "starter_adaptation_already_completed";
      return {
        _message_type: "edit",
        _execution_level: "deterministic",
        _should_mutate: false,
        _confidence: 1,
        _reason: "starter_adaptation_already_completed",
        _artifact_type: "mutation-plan",
        _artifact_request: {
          _type: "starter-adaptation",
          _status: "completed",
          _starter_id: plan._starter_id,
          _target_view_id: plan._target_view_id,
          _preserved_object_ids: plan._preserved_object_ids,
          _removed_object_ids: plan._removed_object_ids,
          _added_object_ids: plan._added_object_ids,
          _completion: plan._completion,
        },
        _actions: [],
        _warnings: [],
      };
    }

    if (!plan._ok) {
      this.diagnostic_reason = plan._code;
      return {
        _message_type: "edit",
        _execution_level: "deterministic",
        _should_mutate: false,
        _confidence: 1,
        _reason: plan._code,
        _artifact_type: "mutation-plan",
        _artifact_request: {
          _type: "starter-adaptation",
          _status: "failed",
          _code: plan._code,
          _stage: plan._stage,
          _message: plan._message,
          ...(plan._starter_id ? { _starter_id: plan._starter_id } : {}),
          ...(plan._target_view_id ? { _target_view_id: plan._target_view_id } : {}),
          ...(plan._preserved_object_ids
            ? { _preserved_object_ids: plan._preserved_object_ids }
            : {}),
          ...(plan._missing_preserved_object_ids
            ? { _missing_preserved_object_ids: plan._missing_preserved_object_ids }
            : {}),
          ...(plan._details ? { _details: plan._details } : {}),
        },
        _actions: [
          {
            _id: "apply-starter-adaptation",
            _title: "Adapt starter",
            _action_type: "module-op",
            _status: "suggested",
            _requires_approval: true,
            _executable: false,
            _non_executable_reason: plan._code,
            _params: {
              _app_id: app_id,
              _env: env,
              _starter_adaptation: starter_adaptation,
              ...(plan._details ? { _details: plan._details } : {}),
            },
            _confidence: 1,
            _reason: plan._code,
          },
        ],
        _warnings: [plan._code],
      };
    }

    this.diagnostic_reason = "starter_adaptation_matched";
    _xlog.log("[xvibe] starter adaptation processor matched", {
      _app_id: app_id,
      _env: env,
      _starter_id: plan._starter_id,
      _target_view_id: plan._target_view_id,
      _removed_object_ids: plan._removed_object_ids,
      _added_object_ids: plan._added_object_ids,
    });

    return {
      _message_type: "edit",
      _execution_level: "deterministic",
      _should_mutate: true,
      _confidence: 1,
      _reason: "deterministic_starter_adaptation",
      _artifact_type: "mutation-plan",
      _artifact_request: plan._mutation_plan,
      _actions: [
        {
          _id: "apply-starter-adaptation",
          _title: "Adapt starter",
          _action_type: "module-op",
          _status: "suggested",
          _requires_approval: true,
          _executable: true,
          _params: {
            _app_id: app_id,
            _env: env,
            _starter_adaptation: starter_adaptation,
          },
          _execution_payload: {
            _module: "xvibe",
            _op: "apply-starter-adaptation",
            _params: {
              _app_id: app_id,
              _env: env,
              _starter_adaptation: starter_adaptation,
            },
          },
          _confidence: 1,
          _reason: "deterministic_starter_adaptation",
        },
      ],
      _warnings: [],
    };
  }

  _diagnostic_reason(): string | undefined {
    return this.diagnostic_reason;
  }

  private skip(reason: string): null {
    this.diagnostic_reason = reason;
    return null;
  }
}
