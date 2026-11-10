import { _xlog, _xu } from "@xpell/core";
import type {
  XVibeIntentEngineRequest,
  XVibeIntentEngineResponse,
  XVibeIntentResult,
} from "./XVibeTypes.js";
import { IntentMemoryStore } from "./IntentMemory/IntentMemoryStore.js";
import { DeterministicIntentProcessor } from "./Processors/DeterministicIntentProcessor.js";
import { CrudProcessor } from "./Processors/CrudProcessor.js";
import { EntityProcessor } from "./Processors/EntityProcessor.js";
import { FlowProcessor } from "./Processors/FlowProcessor.js";
import { FormProcessor } from "./Processors/FormProcessor.js";
import { TableProcessor } from "./Processors/TableProcessor.js";
import { AddFieldProcessor } from "./Processors/AddFieldProcessor.js";
import { RenameFieldProcessor } from "./Processors/RenameFieldProcessor.js";
import { DeprecateFieldProcessor } from "./Processors/DeprecateFieldProcessor.js";
import { DeleteFieldProcessor } from "./Processors/DeleteFieldProcessor.js";
import { RestoreDeprecatedFieldProcessor } from "./Processors/RestoreDeprecatedFieldProcessor.js";
import { LearnedIntentProcessor } from "./Processors/LearnedIntentProcessor.js";
import {
  SemanticIntentProcessor,
  type XVibeSemanticIntentGenerateJson,
} from "./Processors/SemanticIntentProcessor.js";
import type { XVibeIntentProcessor } from "./Processors/XVibeIntentProcessor.js";
import { RuntimeContextManager } from "./Runtime/RuntimeContextManager.js";
import { resolve_xvibe_guide_execution_state } from "./Guide/GuideActivation.js";
import { ProjectMemoryFocusProcessor } from "./Processors/ProjectMemoryFocusProcessor.js";
import { PlannerStrategyRouter } from "./Processors/PlannerStrategyRouter.js";
import type { XVibePlannerV2SemanticGenerateJson } from "./PlannerV2SemanticInterpreter.js";
import { PlanningSessionProcessor } from "./Processors/PlanningSessionProcessor.js";
import { PlanningProcessor } from "./Processors/PlanningProcessor.js";
import { CapabilityGuidanceProcessor } from "./Processors/CapabilityGuidanceProcessor.js";
import { MutationPlanningProcessor } from "./Processors/MutationPlanningProcessor.js";
import { StarterAdaptationProcessor } from "./Processors/StarterAdaptationProcessor.js";
import { PrimaryExperienceCompositionProcessor } from "./Processors/PrimaryExperienceCompositionProcessor.js";
import { RuntimeDebugRepairProcessor } from "./Processors/RuntimeDebugRepairProcessor.js";

export type XVibeIntentEngineOptions = {
  _intent_memory_store?: IntentMemoryStore;
  _semantic_generate_json?: XVibeSemanticIntentGenerateJson;
  _planner_v2_generate_json?: XVibePlannerV2SemanticGenerateJson;
};

function intent_result_summary(input: {
  _processor: string;
  _intent?: XVibeIntentResult;
  _result_ok?: boolean;
  _error_code?: string;
}): Record<string, any> {
  const intent = input._intent ?? undefined;
  const artifact: Record<string, any> | undefined =
    intent && _xu.is_plain_object(intent._artifact_request)
      ? intent._artifact_request as Record<string, any>
      : undefined;
  const actions: any[] =
    intent && Array.isArray(intent._actions) ? intent._actions : [];
  const steps = artifact && Array.isArray(artifact._steps) ? artifact._steps : [];
  return {
    _processor: input._processor,
    _result_type: intent ? "intent" : "none",
    _message_type: intent?._message_type,
    _execution_level: intent?._execution_level,
    _has_mutation_plan:
      intent?._artifact_type === "mutation-plan" ||
      artifact?._type === "mutation-plan",
    _mutation_step_count: steps.length,
    _actions_count: actions.length,
    _executable_action_count:
      actions.filter((action) =>
        _xu.is_plain_object(action) && action._executable === true
      ).length,
    _status: artifact?._status,
    _ok: input._result_ok,
    ...(input._error_code ? { _error_code: input._error_code } : {}),
  };
}

function invalid_processor_result_details(input: {
  _processor: string;
  _intent: XVibeIntentResult;
}): Record<string, any> | undefined {
  if (input._intent._artifact_type !== "mutation-plan") {
    return undefined;
  }

  const artifact =
    _xu.is_plain_object(input._intent._artifact_request)
      ? input._intent._artifact_request as Record<string, any>
      : undefined;
  const claims_mutation_plan =
    artifact?._type === "mutation-plan" ||
    input._intent._should_mutate === true ||
    input._intent._reason === "deterministic_primary_presentation_change" ||
    input._intent._reason === "E_XVIBE_PRIMARY_PRESENTATION_UNSUPPORTED" ||
    input._intent._reason === "E_XVIBE_PRIMARY_PRESENTATION_INTERNAL";
  if (!claims_mutation_plan) {
    return undefined;
  }
  if (
    artifact &&
    artifact._type === "mutation-plan" &&
    Array.isArray(artifact._steps)
  ) {
    return undefined;
  }

  return {
    _processor: input._processor,
    _expected_result_shape:
      "_artifact_type='mutation-plan' requires _artifact_request._type='mutation-plan' and _artifact_request._steps[]",
    _actual_result_summary: intent_result_summary({
      _processor: input._processor,
      _intent: input._intent,
      _result_ok: true,
    }),
  };
}

export class XVibeIntentEngine {
  private readonly processors: XVibeIntentProcessor[];

  constructor(options: XVibeIntentEngineOptions = {}) {
    this.processors = [
      new CapabilityGuidanceProcessor(),
      new StarterAdaptationProcessor(),
      new PrimaryExperienceCompositionProcessor(),
      new MutationPlanningProcessor(),
      new DeterministicIntentProcessor(),
      new ProjectMemoryFocusProcessor(),
      new PlannerStrategyRouter({
        _semantic_generate_json: options._planner_v2_generate_json,
      }),
      new PlanningSessionProcessor(),
      new PlanningProcessor(),
      new LearnedIntentProcessor({
        _store: options._intent_memory_store,
      }),
      new EntityProcessor(),
      new FlowProcessor(),
      new FormProcessor(),
      new TableProcessor(),
      new CrudProcessor(),
      new AddFieldProcessor(),
      new RenameFieldProcessor(),
      new DeprecateFieldProcessor(),
      new DeleteFieldProcessor(),
      new RestoreDeprecatedFieldProcessor(),
      new RuntimeDebugRepairProcessor(),
      new SemanticIntentProcessor({
        _generate_json: options._semantic_generate_json,
      }),
    ];
  }

  async analyze(
    request: XVibeIntentEngineRequest,
  ): Promise<XVibeIntentEngineResponse> {
    const started_at = Date.now();
    const processor_chain = this.processor_chain();
    const validation_error = this.validate_request(request);
    if (validation_error) {
      return {
        _ok: false,
        _error: "invalid_intent_request",
        _reason: validation_error,
        _processor_chain: processor_chain,
        _duration_ms: Date.now() - started_at,
      };
    }

    const attached_runtime_context =
      await RuntimeContextManager.attachProjectMemoryToRuntimeContext(
        request._runtime_context,
      );
    const guide_state =
      attached_runtime_context._guide_active_recommendation
        ? resolve_xvibe_guide_execution_state(
          attached_runtime_context._project_memory,
        )
        : undefined;
    const runtime_context =
      guide_state && !guide_state._available
        ? {
          ...attached_runtime_context,
          _guide_active_recommendation: undefined,
        }
        : attached_runtime_context;
    if (guide_state && !guide_state._available) {
      _xlog.log("[xvibe] guide active recommendation ignored", {
        _reason: guide_state._reason,
      });
    }

    const enriched_request: XVibeIntentEngineRequest = {
      ...request,
      _runtime_context: runtime_context,
    };

    for (const processor of this.processors) {
      const processor_started_at = Date.now();
      const processor_name = this.processor_name(processor);
      const intent = await processor.analyze(enriched_request);
      const processor_duration_ms =
        Date.now() - processor_started_at;
      if (intent) {
        _xlog.log("[xvibe] processor matched", {
          _processor: processor_name,
          _duration_ms: processor_duration_ms,
        });
        const summary =
          intent_result_summary({
            _processor: processor_name,
            _intent: intent,
            _result_ok: true,
          });
        _xlog.log("[xvibe] processor matched result", summary);
        const invalid_result =
          invalid_processor_result_details({
            _processor: processor_name,
            _intent: intent,
          });
        if (invalid_result) {
          _xlog.error("[xvibe] invalid processor result", invalid_result);
          return {
            _ok: false,
            _error: "E_XVIBE_INVALID_PROCESSOR_RESULT",
            _reason: "Processor produced an invalid mutation-plan result.",
            _details: invalid_result,
            _processor: processor_name,
            _processor_chain: processor_chain,
            _duration_ms: Date.now() - started_at,
          };
        }
        return {
          _ok: true,
          _intent: intent,
          _processor: processor_name,
          _processor_chain: processor_chain,
          _duration_ms: Date.now() - started_at,
        };
      }

      _xlog.log("[xvibe] processor returned null", {
        _processor: processor_name,
        _reason: this.processor_diagnostic_reason(processor),
        _duration_ms: processor_duration_ms,
      });
    }

    _xlog.log("[xvibe] processor fallback", {
      _processor_chain: processor_chain,
    });
    return {
      _ok: true,
      _intent: this.stub_conversation_intent(),
      _processor_chain: processor_chain,
      _duration_ms: Date.now() - started_at,
    };
  }

  private processor_chain(): string[] {
    return this.processors.map((processor) =>
      this.processor_name(processor),
    );
  }

  private processor_name(processor: XVibeIntentProcessor): string {
    return processor.constructor?.name || "XVibeIntentProcessor";
  }

  private processor_diagnostic_reason(processor: XVibeIntentProcessor): string {
    return processor._diagnostic_reason?.() ?? "processor_returned_null";
  }

  private stub_conversation_intent(): XVibeIntentResult {
    return {
      _message_type: "conversation",
      _execution_level: "none",
      _should_mutate: false,
      _confidence: 0,
      _reason: "stub_intent_engine",
      _actions: [],
      _warnings: [],
    };
  }

  private validate_request(request: XVibeIntentEngineRequest): string | null {
    if (!_xu.is_plain_object(request)) {
      return "request must be an object";
    }

    if (typeof request._message !== "string") {
      return "_message must be string";
    }

    if (!_xu.is_plain_object(request._runtime_context)) {
      return "_runtime_context required";
    }

    if (!_xu.is_non_empty_string(request._runtime_context._app_id)) {
      return "_runtime_context._app_id required";
    }

    if (!_xu.is_non_empty_string(request._runtime_context._env)) {
      return "_runtime_context._env required";
    }

    return null;
  }
}
