import { _xlog } from "@xpell/core";
import type {
  XVibePlannerV2CanonicalApplicationPlan,
  XVibePlannerV2CapabilityBinding,
  XVibePlannerV2PlanningDecision,
  XVibePlannerV2PlanningQuestion,
  XVibePlannerV2Readiness,
} from "./PlannerV2Contracts.js";

export type XVibePlannerV2DecisionGraphInput = {
  _canonical_plan: XVibePlannerV2CanonicalApplicationPlan;
  _previous_decisions?: XVibePlannerV2PlanningDecision[];
};

export type XVibePlannerV2DecisionGraphResult = {
  _canonical_plan: XVibePlannerV2CanonicalApplicationPlan;
  _current_question: XVibePlannerV2PlanningQuestion | null;
  _unresolved_required_decision_ids: string[];
  _warnings: string[];
};

function clone_json<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function has_decision_value(decision: XVibePlannerV2PlanningDecision): boolean {
  if (!Object.prototype.hasOwnProperty.call(decision, "_value")) return false;
  const value = decision._value;
  if (value === null || value === undefined) return false;
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

function is_resolved_decision(decision: XVibePlannerV2PlanningDecision): boolean {
  if (decision._state === "confirmed" || decision._state === "answered") {
    return has_decision_value(decision);
  }
  if (decision._state === "inferred" || decision._state === "defaulted") {
    return has_decision_value(decision);
  }
  if (decision._state === "skipped") {
    return !decision._required;
  }
  return false;
}

function merge_decisions(input: {
  _current: XVibePlannerV2PlanningDecision[];
  _previous?: XVibePlannerV2PlanningDecision[];
}): XVibePlannerV2PlanningDecision[] {
  const previous = new Map(
    (input._previous ?? [])
      .filter((decision) => is_resolved_decision(decision))
      .map((decision) => [decision._id, decision]),
  );
  return input._current.map((decision) => {
    const prior = previous.get(decision._id);
    if (!prior) {
      return {
        ...decision,
        _blocks_confirmation:
          decision._blocks_confirmation ?? decision._required,
      };
    }
    return {
      ...decision,
      ...prior,
      _required: decision._required,
      _label: decision._label,
      _blocks_confirmation:
        prior._blocks_confirmation ?? decision._blocks_confirmation ??
        decision._required,
    };
  });
}

function question_for_decision(
  decision: XVibePlannerV2PlanningDecision,
): XVibePlannerV2PlanningQuestion {
  if (decision._id === "primary_record") {
    return {
      _id: "question_primary_record",
      _decision_id: decision._id,
      _type: "short_text",
      _question: "What do you want to record each time you use this tracker?",
      _required: true,
      _blocks_confirmation: true,
      _reason: decision._recommendation_reason ??
        "Tracker compilation requires a primary record concept.",
    };
  }

  return {
    _id: `question_${decision._id}`,
    _decision_id: decision._id,
    _type: "short_text",
    _question: `What should ${decision._label.toLocaleLowerCase()} be?`,
    _required: decision._required,
    _blocks_confirmation: decision._blocks_confirmation ?? decision._required,
    ...(decision._options ? { _options: decision._options } : {}),
    ...(typeof decision._recommended_value === "string" ||
        typeof decision._recommended_value === "number" ||
        typeof decision._recommended_value === "boolean" ||
        Array.isArray(decision._recommended_value)
      ? { _recommended_value: decision._recommended_value }
      : {}),
    ...(decision._recommendation_reason
      ? { _reason: decision._recommendation_reason }
      : {}),
  };
}

function binding_by_id(
  bindings: XVibePlannerV2CapabilityBinding[],
  capability_id: string,
): XVibePlannerV2CapabilityBinding | undefined {
  return bindings.find((binding) => binding._capability_id === capability_id);
}

function apply_optional_goal_policy(
  plan: XVibePlannerV2CanonicalApplicationPlan,
  decisions: XVibePlannerV2PlanningDecision[],
): void {
  const goal_decision = decisions.find((decision) => decision._id === "goal");
  if (!goal_decision) return;
  goal_decision._blocks_confirmation = false;
  goal_decision._capability_id = goal_decision._capability_id ?? "goal_tracking";
  goal_decision._input_id = goal_decision._input_id ?? "goal";

  const binding = plan._capability_plan
    ? binding_by_id(plan._capability_plan._bindings, "goal_tracking")
    : undefined;
  const tracker = plan._compiled_application._tracker;
  const raw_value = goal_decision._value;
  const declined =
    goal_decision._state === "skipped" ||
    raw_value === "declined" ||
    raw_value === "no_goal" ||
    (
      typeof raw_value === "object" &&
      raw_value !== null &&
      !Array.isArray(raw_value) &&
      (raw_value as Record<string, unknown>)._declined === true
    );
  const answered = is_resolved_decision(goal_decision);

  if (declined) {
    if (binding) {
      binding._status = "declined";
      binding._reason = "User declined optional goal tracking.";
    }
    if (tracker) {
      tracker._goal_tracking = {
        _enabled: false,
        _decision_id: "goal",
        _status: "declined",
        _value: "declined",
      };
    }
    return;
  }

  if (answered && has_decision_value(goal_decision)) {
    if (binding) {
      binding._status = "planned";
      binding._reason = "Goal tracking target was answered.";
    }
    if (tracker) {
      tracker._goal_tracking = {
        _enabled: true,
        _decision_id: "goal",
        _status: "planned",
        _value: raw_value,
      };
    }
    return;
  }

  goal_decision._state = goal_decision._state === "blocked"
    ? "missing"
    : goal_decision._state;
  if (binding) {
    binding._status = "missing_optional";
    binding._reason =
      "No goal target was provided; goal tracking remains optional.";
  }
  if (tracker) {
    tracker._goal_tracking = {
      _enabled: false,
      _decision_id: "goal",
      _status: "missing_optional",
    };
  }
}

function readiness_for_plan(input: {
  _plan: XVibePlannerV2CanonicalApplicationPlan;
  _decisions: XVibePlannerV2PlanningDecision[];
  _current_question: XVibePlannerV2PlanningQuestion | null;
}): XVibePlannerV2Readiness {
  const blockers = input._decisions
    .filter((decision) =>
      decision._required &&
      (decision._blocks_confirmation ?? true) &&
      !is_resolved_decision(decision)
    )
    .map((decision) => ({
      _id: `decision_${decision._id}_unresolved`,
      _message: decision._recommendation_reason ??
        `${decision._label} is required before confirmation.`,
      _decision_id: decision._id,
    }));

  if (blockers.length > 0) {
    return {
      _status: "awaiting_decisions",
      _ready: false,
      _blockers: blockers,
      _warnings: [],
    };
  }

  const compiled = input._plan._compiled_application;
  if (compiled._entities.length === 0 || compiled._views.length === 0) {
    return {
      _status: "blocked",
      _ready: false,
      _blockers: [
        {
          _id: "planner_v2_compilation_incomplete",
          _message:
            "Planner V2 compilation did not produce a coherent tracker proposal.",
        },
      ],
      _warnings: [],
    };
  }

  return {
    _status: "ready_for_confirmation",
    _ready: true,
    _blockers: [],
    _warnings: input._decisions.some((decision) =>
      decision._id === "goal" && !is_resolved_decision(decision)
    )
      ? [
        {
          _id: "planner_v2_goal_unresolved_optional",
          _message: "Optional goal tracking is unresolved and will be omitted.",
        },
      ]
      : [],
  };
}

export class PlannerV2DecisionGraph {
  evaluate(
    input: XVibePlannerV2DecisionGraphInput,
  ): XVibePlannerV2DecisionGraphResult {
    const plan = clone_json(input._canonical_plan);
    const warnings: string[] = [];
    const decisions = merge_decisions({
      _current: plan._decisions,
      _previous: input._previous_decisions,
    });
    apply_optional_goal_policy(plan, decisions);

    const blocking_decisions = decisions.filter((decision) =>
      decision._required &&
      (decision._blocks_confirmation ?? true) &&
      !is_resolved_decision(decision)
    );
    const current_question = blocking_decisions[0]
      ? question_for_decision(blocking_decisions[0])
      : null;
    const readiness = readiness_for_plan({
      _plan: plan,
      _decisions: decisions,
      _current_question: current_question,
    });

    plan._decisions = decisions;
    plan._questions = current_question ? [current_question] : [];
    plan._readiness = readiness;

    _xlog.log("[xvibe] planner v2 decision graph evaluated", {
      _readiness_status: readiness._status,
      _ready: readiness._ready,
      _current_question_id: current_question?._id,
      _blocking_decision_count: blocking_decisions.length,
    });

    return {
      _canonical_plan: plan,
      _current_question: current_question,
      _unresolved_required_decision_ids: blocking_decisions.map((decision) =>
        decision._id
      ),
      _warnings: warnings,
    };
  }
}
