import type {
  XVibePlannerV2CanonicalApplicationPlan,
  XVibePlannerV2PlanningDecision,
  XVibePlannerV2PlanningQuestion,
  XVibePlannerV2SemanticConcept,
  XVibePlannerV2SemanticInterpretation,
} from "./PlannerV2Contracts.js";

export type XVibePlannerV2DecisionAnswerApplicationInput = {
  _message: string;
  _current_plan: XVibePlannerV2CanonicalApplicationPlan;
};

export type XVibePlannerV2DecisionAnswerApplicationResult =
  | {
    _applied: true;
    _intent: XVibePlannerV2SemanticInterpretation;
    _previous_decisions: XVibePlannerV2PlanningDecision[];
    _reason: string;
  }
  | {
    _applied: false;
    _reason: string;
  };

function clone_json<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function slug(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/gu, "_")
    .replace(/^_+|_+$/gu, "")
    .replace(/_+/gu, "_") || "item";
}

function clean_answer_text(value: string): string {
  return value
    .trim()
    .replace(/[.?!]+$/gu, "")
    .replace(/^(my|the|a|an)\s+/iu, "")
    .replace(/\s+/gu, " ")
    .trim();
}

function active_question(
  plan: XVibePlannerV2CanonicalApplicationPlan,
): XVibePlannerV2PlanningQuestion | undefined {
  return plan._questions.find((question) => question._blocks_confirmation) ??
    plan._questions[0];
}

function decision_by_id(
  decisions: XVibePlannerV2PlanningDecision[],
  decision_id: string,
): XVibePlannerV2PlanningDecision | undefined {
  return decisions.find((decision) => decision._id === decision_id);
}

function has_missing_goal_decision(
  plan: XVibePlannerV2CanonicalApplicationPlan,
): boolean {
  const goal = decision_by_id(plan._decisions, "goal");
  return Boolean(goal && !goal._required && goal._state === "missing");
}

function concept(input: {
  _id: string;
  _kind: XVibePlannerV2SemanticConcept["_kind"];
  _label: string;
  _source_id?: string;
}): XVibePlannerV2SemanticConcept {
  return {
    _concept_id: input._id,
    _kind: input._kind,
    _label: input._label,
    _aliases: [],
    _provenance: {
      _source: "user",
      ...(input._source_id ? { _source_id: input._source_id } : {}),
      _confidence: {
        _score: 1,
      },
    },
  };
}

function with_concept(
  intent: XVibePlannerV2SemanticInterpretation,
  next_concept: XVibePlannerV2SemanticConcept,
): XVibePlannerV2SemanticInterpretation {
  const concepts = intent._concepts.some((item) =>
    item._concept_id === next_concept._concept_id
  )
    ? intent._concepts
    : [...intent._concepts, next_concept];
  return {
    ...intent,
    _purpose: intent._purpose.toLocaleLowerCase().includes("unspecified")
      ? `Track ${next_concept._label}`
      : intent._purpose,
    _concepts: concepts,
  };
}

function apply_primary_record_answer(input: {
  _message: string;
  _intent: XVibePlannerV2SemanticInterpretation;
  _decisions: XVibePlannerV2PlanningDecision[];
}): XVibePlannerV2DecisionAnswerApplicationResult {
  const label = clean_answer_text(input._message);
  if (!label) {
    return {
      _applied: false,
      _reason: "empty_primary_record_answer",
    };
  }
  const record_concept = concept({
    _id: `record_${slug(label)}`,
    _kind: "record",
    _label: label,
    _source_id: "primary_record_answer",
  });
  const decisions = clone_json(input._decisions);
  const existing = decision_by_id(decisions, "primary_record");
  if (existing) {
    existing._value = record_concept._concept_id;
    existing._state = "answered";
    existing._required = true;
    existing._blocks_confirmation = false;
    existing._provenance = {
      _source: "user",
      _source_id: record_concept._concept_id,
      _confidence: { _score: 1 },
    };
  } else {
    decisions.push({
      _id: "primary_record",
      _label: "Primary record",
      _value: record_concept._concept_id,
      _state: "answered",
      _required: true,
      _blocks_confirmation: false,
      _capability_id: "record_collection",
      _input_id: "primary_record",
      _provenance: {
        _source: "user",
        _source_id: record_concept._concept_id,
        _confidence: { _score: 1 },
      },
    });
  }
  return {
    _applied: true,
    _intent: with_concept(input._intent, record_concept),
    _previous_decisions: decisions,
    _reason: "primary_record_answer_applied",
  };
}

function parse_goal_answer(value: string):
  | { _kind: "declined" }
  | { _kind: "value"; _label: string; _amount: number; _unit?: string }
  | null {
  const text = clean_answer_text(value).toLocaleLowerCase();
  if (!text) return null;
  if (/^(no|nope|skip|decline|not now|no goal|without goal|none)$/iu.test(text)) {
    return { _kind: "declined" };
  }
  const match = text.match(/(\d+(?:\.\d+)?)\s*([a-z][a-z\s]*)?/iu);
  if (!match) return null;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount)) return null;
  const unit = match[2]?.trim();
  return {
    _kind: "value",
    _label: unit ? `${amount} ${unit}` : String(amount),
    _amount: amount,
    ...(unit ? { _unit: unit } : {}),
  };
}

function apply_goal_answer(input: {
  _message: string;
  _intent: XVibePlannerV2SemanticInterpretation;
  _decisions: XVibePlannerV2PlanningDecision[];
}): XVibePlannerV2DecisionAnswerApplicationResult {
  const parsed = parse_goal_answer(input._message);
  if (!parsed) {
    return {
      _applied: false,
      _reason: "not_a_goal_answer",
    };
  }
  const decisions = clone_json(input._decisions);
  const existing = decision_by_id(decisions, "goal");
  const value = parsed._kind === "declined"
    ? "declined"
    : {
      _amount: parsed._amount,
      ...(parsed._unit ? { _unit: parsed._unit } : {}),
      _label: parsed._label,
    };
  if (existing) {
    existing._value = value;
    existing._state = parsed._kind === "declined" ? "skipped" : "answered";
    existing._required = false;
    existing._blocks_confirmation = false;
    existing._provenance = {
      _source: "user",
      _source_id: "goal_answer",
      _confidence: { _score: 1 },
    };
  } else {
    decisions.push({
      _id: "goal",
      _label: "Goal",
      _value: value,
      _state: parsed._kind === "declined" ? "skipped" : "answered",
      _required: false,
      _blocks_confirmation: false,
      _capability_id: "goal_tracking",
      _input_id: "goal",
      _provenance: {
        _source: "user",
        _source_id: "goal_answer",
        _confidence: { _score: 1 },
      },
    });
  }
  return {
    _applied: true,
    _intent: input._intent,
    _previous_decisions: decisions,
    _reason: parsed._kind === "declined"
      ? "goal_declined"
      : "goal_answer_applied",
  };
}

export class PlannerV2DecisionAnswerApplication {
  apply(
    input: XVibePlannerV2DecisionAnswerApplicationInput,
  ): XVibePlannerV2DecisionAnswerApplicationResult {
    if (!input._current_plan._intent) {
      return {
        _applied: false,
        _reason: "current_intent_missing",
      };
    }

    const question = active_question(input._current_plan);
    if (question?._decision_id === "primary_record") {
      return apply_primary_record_answer({
        _message: input._message,
        _intent: input._current_plan._intent,
        _decisions: input._current_plan._decisions,
      });
    }
    if (question?._decision_id === "goal") {
      return apply_goal_answer({
        _message: input._message,
        _intent: input._current_plan._intent,
        _decisions: input._current_plan._decisions,
      });
    }
    if (!question && has_missing_goal_decision(input._current_plan)) {
      return apply_goal_answer({
        _message: input._message,
        _intent: input._current_plan._intent,
        _decisions: input._current_plan._decisions,
      });
    }

    return {
      _applied: false,
      _reason: "no_applicable_v2_decision",
    };
  }
}
