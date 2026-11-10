import { _xlog, _xu } from "@xpell/core";
import {
  create_xvibe_initial_planning_from_project_plan,
  type XVibeInitialPlanningOutput,
} from "../InitialPlanningContract.js";
import {
  resolve_xvibe_planner_version,
  XVIBE_PLANNER_VERSION_V2,
} from "../InitialPlanningVersion.js";
import {
  create_xvibe_planner_v2_empty_canonical_application_plan,
  create_xvibe_planner_v2_starter_capability_contract,
  type XVibePlannerV2CanonicalApplicationPlan,
  type XVibePlannerV2PlanningDecision,
  type XVibePlannerV2PlanningQuestion,
  type XVibePlannerV2SemanticInterpretation,
} from "../PlannerV2Contracts.js";
import {
  PlannerV2SemanticInterpreter,
  type XVibePlannerV2SemanticGenerateJson,
  type XVibePlannerV2SemanticInterpreterError,
} from "../PlannerV2SemanticInterpreter.js";
import { PlannerV2DecisionAnswerApplication } from "../PlannerV2DecisionAnswerApplication.js";
import { PlannerV2DecisionGraph } from "../PlannerV2DecisionGraph.js";
import { TrackerCapabilityCompiler } from "../PlannerV2TrackerCapabilityCompiler.js";
import type {
  XVibeIntentEngineRequest,
  XVibeIntentResult,
  XVibeProjectMemory,
} from "../XVibeTypes.js";
import { ConversationManager } from "../Conversation/ConversationManager.js";
import type { XVibeIntentProcessor } from "./XVibeIntentProcessor.js";

function read_memory(
  request: XVibeIntentEngineRequest,
): Partial<XVibeProjectMemory> {
  const memory = request._runtime_context._project_memory;
  return _xu.is_plain_object(memory) ? memory : {};
}

function read_stage(request: XVibeIntentEngineRequest): string {
  const memory = read_memory(request);
  if (typeof memory._stage === "string") return memory._stage;
  if (typeof request._runtime_context._stage === "string") {
    return request._runtime_context._stage;
  }
  return "";
}

function read_confirmed_v2_plan(
  request: XVibeIntentEngineRequest,
): XVibePlannerV2CanonicalApplicationPlan | undefined {
  const memory = read_memory(request);
  return memory._confirmed_planner_version === "v2" &&
    _xu.is_plain_object(memory._confirmed_application_plan_v2)
    ? memory._confirmed_application_plan_v2 as XVibePlannerV2CanonicalApplicationPlan
    : undefined;
}

function read_conversation_id(
  request: XVibeIntentEngineRequest,
): string | undefined {
  if (
    typeof request._conversation_id === "string" &&
    request._conversation_id.trim().length > 0
  ) {
    return request._conversation_id.trim();
  }

  const context_conversation_id = request._runtime_context._conversation_id;
  return typeof context_conversation_id === "string" &&
    context_conversation_id.trim().length > 0
    ? context_conversation_id.trim()
    : undefined;
}

function read_record_field(value: unknown, field: string): unknown {
  return _xu.is_plain_object(value)
    ? (value as Record<string, unknown>)[field]
    : undefined;
}

function read_nested_record_field(
  value: unknown,
  path: string[],
): unknown {
  let current = value;
  for (const field of path) {
    current = read_record_field(current, field);
  }
  return current;
}

function starter_contract_from_request(request: XVibeIntentEngineRequest) {
  const runtime_assets = request._runtime_context._runtime_assets;
  const starter = read_record_field(runtime_assets, "_starter");
  const app = read_record_field(runtime_assets, "_app");
  const app_meta = read_record_field(app, "_meta");
  const starter_meta = read_record_field(app_meta, "_starter");

  return create_xvibe_planner_v2_starter_capability_contract({
    _starter_id:
      read_record_field(starter, "_id") ??
      read_record_field(starter_meta, "_id") ??
      read_record_field(app, "_starter_id") ??
      read_record_field(app_meta, "_starter_id") ??
      read_nested_record_field(app, ["_meta", "_starter_id"]),
    _title:
      read_record_field(starter, "_title") ??
      read_record_field(starter_meta, "_title") ??
      read_record_field(app, "_starter_title") ??
      read_record_field(app_meta, "_starter_title"),
    _entry_view_id:
      read_record_field(starter, "_entry_view") ??
      read_record_field(starter, "_entry_view_id") ??
      read_record_field(starter_meta, "_entry_view") ??
      read_record_field(starter_meta, "_entry_view_id") ??
      read_record_field(app, "_entry_view_id") ??
      read_record_field(app_meta, "_entry_view_id"),
  });
}

function read_current_canonical_plan(
  request: XVibeIntentEngineRequest,
): XVibePlannerV2CanonicalApplicationPlan | undefined {
  const direct = read_record_field(
    request._runtime_context._current_project_plan,
    "_canonical_application_plan",
  );
  return _xu.is_plain_object(direct)
    ? direct as XVibePlannerV2CanonicalApplicationPlan
    : undefined;
}

function confirmed_decisions_from_plan(
  plan: XVibePlannerV2CanonicalApplicationPlan | undefined,
): XVibePlannerV2PlanningDecision[] | undefined {
  if (!plan || !Array.isArray(plan._decisions)) return undefined;
  const confirmed = plan._decisions.filter((decision) =>
    decision._state === "confirmed" || decision._state === "answered"
  );
  return confirmed.length > 0 ? confirmed : undefined;
}

function active_question_from_plan(
  plan: XVibePlannerV2CanonicalApplicationPlan | undefined,
): XVibePlannerV2PlanningQuestion | undefined {
  if (!plan || !Array.isArray(plan._questions)) return undefined;
  return plan._questions.find((question) => question._blocks_confirmation) ??
    plan._questions[0];
}

function create_v2_semantic_plan(input: {
  _request: XVibeIntentEngineRequest;
  _starter_capability_contract: ReturnType<
    typeof create_xvibe_planner_v2_starter_capability_contract
  >;
  _interpretation: XVibePlannerV2SemanticInterpretation;
  _previous_decisions?: XVibePlannerV2PlanningDecision[];
  _warnings: string[];
  _answer_reason?: string;
}): XVibeInitialPlanningOutput {
  const compiler_result =
    input._starter_capability_contract._shape === "tracker"
      ? new TrackerCapabilityCompiler().compile({
        _intent: input._interpretation,
        _starter_capability_contract: input._starter_capability_contract,
      })
      : undefined;
  const canonical_plan = compiler_result?._canonical_plan ??
    create_xvibe_planner_v2_empty_canonical_application_plan({
      _starter_capability_contract: input._starter_capability_contract,
      _blocker_id: "planner_v2_compilation_not_implemented",
      _blocker_message:
        "Planner V2 semantic interpretation completed, but deterministic V2 application compilation for this starter is not implemented yet.",
    });
  canonical_plan._intent = input._interpretation;
  canonical_plan._concepts = input._interpretation._concepts;
  const decision_result = compiler_result
    ? new PlannerV2DecisionGraph().evaluate({
      _canonical_plan: canonical_plan,
      _previous_decisions: input._previous_decisions,
    })
    : undefined;
  const ready_plan = decision_result?._canonical_plan ?? canonical_plan;

  const compilation_status = compiler_result
    ? "tracker-compiled"
    : "compilation-not-implemented";
  const readiness_status = ready_plan._readiness._status;
  const planning_status = readiness_status === "ready_for_confirmation"
    ? "complete"
    : readiness_status === "awaiting_decisions"
      ? "awaiting_answer"
      : "blocked";
  const warnings = Array.from(new Set([
    ...(compiler_result
      ? ready_plan._readiness._warnings.map((warning) => warning._id)
      : ["planner_v2_compilation_not_implemented"]),
    ...input._warnings,
    ...(compiler_result?._warnings ?? []),
    ...(decision_result?._warnings ?? []),
  ]));

  return create_xvibe_initial_planning_from_project_plan({
    _project_plan: {
      _type: "project-plan",
      _contract_version: 1,
      _planner_version: "v2",
      _stage: "planning",
      _domain: "planner-v2",
      _selected_app_type: "custom",
      _inferred_archetype: "unknown",
      _scope: "unknown",
      _goal: input._interpretation._purpose,
      _summary: input._interpretation._summary ??
        input._interpretation._purpose,
      _initial_vision: input._request._message,
      _planning_status: planning_status,
      _status: planning_status === "complete"
        ? "ready-for-confirmation"
        : planning_status === "awaiting_answer"
          ? "collecting-information"
          : "blocked",
      _facts: [
        {
          _id: "planner_v2_semantic_status",
          _label: "Planner V2 semantic status",
          _value: "interpreted",
          _source: "xvibe",
        },
        {
          _id: "planner_v2_semantic_confidence",
          _label: "Planner V2 semantic confidence",
          _value: input._interpretation._confidence._score,
          _source: "xvibe",
        },
        {
          _id: "planner_v2_readiness_status",
          _label: "Planner V2 readiness status",
          _value: readiness_status,
          _source: "xvibe",
        },
      ],
      _assumptions: [],
      _answers: {},
      _questions: ready_plan._questions,
      _current_question: ready_plan._questions[0] ?? null,
      _proposed_entities: ready_plan._compiled_application._entities,
      _proposed_views: ready_plan._compiled_application._views,
      _proposed_flows: ready_plan._compiled_application._flows,
      _proposed_modules: ready_plan._compiled_application._modules,
      _capabilities: [],
      _milestones: [],
      _warnings: warnings,
      _canonical_application_plan: ready_plan,
      _starter_capability_contract: input._starter_capability_contract,
      _metadata: {
        _planner_version: "v2",
        _planner_strategy: "planner-v2",
        _planner_strategy_status: "semantic-interpreted",
        _semantic_status: "interpreted",
        _compilation_status: compilation_status,
        _readiness_status: readiness_status,
        ...(input._answer_reason ? { _answer_reason: input._answer_reason } : {}),
      },
    },
    _initial_vision: input._request._message,
  });
}

function create_v2_semantic_error_plan(input: {
  _request: XVibeIntentEngineRequest;
  _starter_capability_contract: ReturnType<
    typeof create_xvibe_planner_v2_starter_capability_contract
  >;
  _error: XVibePlannerV2SemanticInterpreterError;
  _warnings: string[];
}): XVibeInitialPlanningOutput {
  const canonical_plan = create_xvibe_planner_v2_empty_canonical_application_plan({
    _starter_capability_contract: input._starter_capability_contract,
    _blocker_id: "planner_v2_semantic_interpretation_failed",
    _blocker_message:
      "Planner V2 semantic interpretation failed. The user can revise the description and try again.",
  });

  return create_xvibe_initial_planning_from_project_plan({
    _project_plan: {
      _type: "project-plan",
      _contract_version: 1,
      _planner_version: "v2",
      _stage: "planning",
      _domain: "planner-v2",
      _selected_app_type: "custom",
      _inferred_archetype: "unknown",
      _scope: "unknown",
      _goal: input._request._message.trim(),
      _summary:
        "Planner V2 semantic interpretation failed before deterministic planning.",
      _initial_vision: input._request._message,
      _planning_status: "blocked",
      _status: "blocked",
      _facts: [
        {
          _id: "planner_v2_semantic_status",
          _label: "Planner V2 semantic status",
          _value: "error",
          _source: "xvibe",
        },
      ],
      _assumptions: [],
      _answers: {},
      _questions: [],
      _current_question: null,
      _proposed_entities: [],
      _proposed_views: [],
      _proposed_flows: [],
      _proposed_modules: [],
      _capabilities: [],
      _milestones: [],
      _warnings: [
        "planner_v2_semantic_interpretation_failed",
        ...input._warnings,
      ],
      _canonical_application_plan: canonical_plan,
      _starter_capability_contract: input._starter_capability_contract,
      _metadata: {
        _planner_version: "v2",
        _planner_strategy: "planner-v2",
        _planner_strategy_status: "semantic-error",
        _semantic_status: "error",
        _semantic_error: input._error,
      },
    },
    _initial_vision: input._request._message,
  });
}

function create_v2_already_confirmed_plan(input: {
  _request: XVibeIntentEngineRequest;
  _confirmed_plan: XVibePlannerV2CanonicalApplicationPlan;
}): XVibeInitialPlanningOutput {
  const confirmed_plan = input._confirmed_plan;
  return create_xvibe_initial_planning_from_project_plan({
    _project_plan: {
      _type: "project-plan",
      _contract_version: 1,
      _planner_version: "v2",
      _stage: "building",
      _domain: "planner-v2",
      _selected_app_type: "custom",
      _inferred_archetype: "unknown",
      _scope: "unknown",
      _goal: confirmed_plan._intent?._purpose ?? input._request._message,
      _summary: confirmed_plan._intent?._summary ??
        confirmed_plan._intent?._purpose ??
        "Planner V2 initial planning is already confirmed.",
      _initial_vision:
        confirmed_plan._intent?._source_context?._message ??
        input._request._message,
      _planning_status: "confirmed",
      _status: "planning-already-confirmed",
      _facts: [
        {
          _id: "planner_v2_confirmation_status",
          _label: "Planner V2 confirmation status",
          _value: "planning_already_confirmed",
          _source: "xvibe",
        },
      ],
      _assumptions: [],
      _answers: {},
      _questions: [],
      _current_question: null,
      _proposed_entities: confirmed_plan._compiled_application._entities,
      _proposed_views: confirmed_plan._compiled_application._views,
      _proposed_flows: confirmed_plan._compiled_application._flows,
      _proposed_modules: confirmed_plan._compiled_application._modules,
      _capabilities: [],
      _milestones: [],
      _warnings: ["planning_already_confirmed"],
      _canonical_application_plan: confirmed_plan,
      _starter_capability_contract:
        confirmed_plan._capability_plan?._starter_capability_contract,
      _metadata: {
        _planner_version: "v2",
        _planner_strategy: "planner-v2",
        _planner_strategy_status: "planning-already-confirmed",
        _confirmation_status: "confirmed",
        _generation_handoff_available: true,
      },
    },
    _initial_vision: input._request._message,
  });
}

export class PlannerStrategyRouter implements XVibeIntentProcessor {
  private diagnostic_reason: string | undefined;
  private readonly semantic_interpreter: PlannerV2SemanticInterpreter;
  private readonly answer_application = new PlannerV2DecisionAnswerApplication();

  constructor(options: {
    _semantic_generate_json?: XVibePlannerV2SemanticGenerateJson;
  } = {}) {
    this.semantic_interpreter = new PlannerV2SemanticInterpreter({
      _generate_json: options._semantic_generate_json,
    });
  }

  async analyze(
    request: XVibeIntentEngineRequest,
  ): Promise<XVibeIntentResult | null> {
    const version = resolve_xvibe_planner_version({
      _runtime_context: request._runtime_context,
      _metadata: request._metadata,
      _project_memory: request._runtime_context._project_memory,
    });
    if (version._planner_version !== XVIBE_PLANNER_VERSION_V2) {
      this.diagnostic_reason = "planner_version_v1_or_default";
      return null;
    }

    if (read_stage(request) !== "planning") {
      this.diagnostic_reason = "planner_v2_not_in_planning_stage";
      return null;
    }

    const confirmed_v2_plan = read_confirmed_v2_plan(request);
    if (confirmed_v2_plan) {
      const plan = create_v2_already_confirmed_plan({
        _request: request,
        _confirmed_plan: confirmed_v2_plan,
      });
      this.diagnostic_reason = "planner_v2_already_confirmed";
      return {
        _message_type: "planning",
        _execution_level: "planning",
        _should_mutate: false,
        _confidence: 1,
        _reason: "planning_already_confirmed",
        _artifact_type: "project-plan",
        _artifact_request: plan,
        _actions: [],
        _warnings: plan._warnings,
      };
    }

    const current_canonical_plan = read_current_canonical_plan(request);
    const starter_capability_contract =
      current_canonical_plan?._capability_plan?._starter_capability_contract ??
        starter_contract_from_request(request);
    const answer_result = current_canonical_plan
      ? this.answer_application.apply({
        _message: request._message,
        _current_plan: current_canonical_plan,
      })
      : undefined;
    if (answer_result?._applied) {
      const plan = create_v2_semantic_plan({
        _request: request,
        _starter_capability_contract: starter_capability_contract,
        _interpretation: answer_result._intent,
        _previous_decisions: answer_result._previous_decisions,
        _warnings: [],
        _answer_reason: answer_result._reason,
      });

      ConversationManager.writePlanningDraft({
        _app_id: request._runtime_context._app_id,
        _env: request._runtime_context._env,
        _conversation_id: read_conversation_id(request),
        _draft: plan,
      });

      this.diagnostic_reason = "planner_v2_answer_applied";
      _xlog.log("[xvibe] planner strategy router matched", {
        _planner_version: "v2",
        _planner_strategy_status: "answer-applied",
        _answer_reason: answer_result._reason,
        _readiness_status: plan._canonical_application_plan?._readiness._status,
      });

      return {
        _message_type: "planning",
        _execution_level: "planning",
        _should_mutate: false,
        _confidence: 1,
        _reason: "planner_v2_answer_applied",
        _artifact_type: "project-plan",
        _artifact_request: plan,
        _actions: [],
        _warnings: plan._warnings,
      };
    }

    const interpretation_result = await this.semantic_interpreter.interpret({
      _app_id: request._runtime_context._app_id,
      _env: request._runtime_context._env,
      ...(read_conversation_id(request)
        ? { _conversation_id: read_conversation_id(request) }
        : {}),
      _message: request._message,
      _starter_id: starter_capability_contract._starter_id,
      _starter_shape: starter_capability_contract._shape,
      _starter_capability_contract: starter_capability_contract,
      ...(current_canonical_plan?._intent
        ? { _current_interpretation: current_canonical_plan._intent }
        : {}),
      ...(confirmed_decisions_from_plan(current_canonical_plan)
        ? { _confirmed_decisions: confirmed_decisions_from_plan(current_canonical_plan) }
        : {}),
      ...(active_question_from_plan(current_canonical_plan)
        ? { _active_question: active_question_from_plan(current_canonical_plan) }
        : {}),
    });

    const plan = interpretation_result._ok
      ? create_v2_semantic_plan({
        _request: request,
        _starter_capability_contract: starter_capability_contract,
        _interpretation: interpretation_result._interpretation,
        _warnings: interpretation_result._warnings,
      })
      : create_v2_semantic_error_plan({
        _request: request,
        _starter_capability_contract: starter_capability_contract,
        _error: interpretation_result._error,
        _warnings: interpretation_result._warnings,
      });

    ConversationManager.writePlanningDraft({
      _app_id: request._runtime_context._app_id,
      _env: request._runtime_context._env,
      _conversation_id: read_conversation_id(request),
      _draft: plan,
    });

    this.diagnostic_reason = interpretation_result._ok
      ? "planner_v2_semantic_interpreted"
      : "planner_v2_semantic_error";
    _xlog.log("[xvibe] planner strategy router matched", {
      _planner_version: "v2",
      _planner_strategy_status: interpretation_result._ok
        ? "semantic-interpreted"
        : "semantic-error",
      _starter_shape:
        plan._canonical_application_plan?._capability_plan?._starter_shape,
      _semantic_status: interpretation_result._ok ? "interpreted" : "error",
    });

    return {
      _message_type: "planning",
      _execution_level: "planning",
      _should_mutate: false,
      _confidence: 1,
      _reason: interpretation_result._ok
        ? "planner_v2_semantic_interpreted"
        : "planner_v2_semantic_error",
      _artifact_type: "project-plan",
      _artifact_request: plan,
      _actions: [],
      _warnings: plan._warnings,
    };
  }

  _diagnostic_reason(): string | undefined {
    return this.diagnostic_reason;
  }
}
