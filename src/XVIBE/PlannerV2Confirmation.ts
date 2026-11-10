import { _xu } from "@xpell/core";
import {
  validate_xvibe_planner_v2_canonical_application_plan,
  validate_xvibe_planner_v2_semantic_interpretation,
  type XVibePlannerV2CanonicalApplicationPlan,
  type XVibePlannerV2PlanningDecision,
} from "./PlannerV2Contracts.js";

export type XVibePlannerV2ConfirmationValidationResult =
  | {
    _ok: true;
    _plan: XVibePlannerV2CanonicalApplicationPlan;
    _warnings: string[];
  }
  | {
    _ok: false;
    _errors: string[];
    _blockers: Array<{
      _id: string;
      _message: string;
      _decision_id?: string;
    }>;
    _recoverable: true;
  };

function clone_json<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function canonical_plan_from_project_plan(
  value: unknown,
): unknown {
  if (!_xu.is_plain_object(value)) return undefined;
  return value._canonical_application_plan;
}

function blocks_confirmation(
  decision: XVibePlannerV2PlanningDecision,
): boolean {
  return Boolean(
    decision._required &&
      decision._blocks_confirmation !== false &&
      !["answered", "confirmed", "inferred", "skipped"].includes(decision._state),
  );
}

function semantic_source_context(
  plan: XVibePlannerV2CanonicalApplicationPlan,
): NonNullable<XVibePlannerV2CanonicalApplicationPlan["_intent"]>["_source_context"] {
  return plan._intent?._source_context ?? {
    _message: plan._intent?._purpose ?? "",
    _starter_id: plan._capability_plan?._starter_capability_contract._starter_id,
    _starter_shape: plan._capability_plan?._starter_shape,
  };
}

export function create_xvibe_planner_v2_confirmed_application_plan_snapshot(
  project_plan: unknown,
): XVibePlannerV2ConfirmationValidationResult {
  const validation = validate_xvibe_planner_v2_confirmation_project_plan(project_plan);
  if (!validation._ok) return validation;

  const plan = clone_json(validation._plan);
  plan._questions = [];
  plan._readiness = {
    ...plan._readiness,
    _status: "confirmed" as XVibePlannerV2CanonicalApplicationPlan["_readiness"]["_status"],
    _ready: true,
    _blockers: [],
  };
  return {
    _ok: true,
    _plan: plan,
    _warnings: validation._warnings,
  };
}

export function validate_xvibe_planner_v2_confirmation_project_plan(
  project_plan: unknown,
): XVibePlannerV2ConfirmationValidationResult {
  if (!_xu.is_plain_object(project_plan)) {
    return {
      _ok: false,
      _errors: ["planner_v2_project_plan_missing"],
      _blockers: [
        {
          _id: "planner_v2_project_plan_missing",
          _message: "Planner V2 confirmation requires a project-plan payload.",
        },
      ],
      _recoverable: true,
    };
  }
  if (project_plan._planner_version !== "v2") {
    return {
      _ok: false,
      _errors: ["planner_v2_project_plan_version_invalid"],
      _blockers: [
        {
          _id: "planner_v2_project_plan_version_invalid",
          _message: "Planner V2 confirmation requires _planner_version to be v2.",
        },
      ],
      _recoverable: true,
    };
  }

  const canonical_validation =
    validate_xvibe_planner_v2_canonical_application_plan(
      canonical_plan_from_project_plan(project_plan),
    );
  if (!canonical_validation._ok) {
    return {
      _ok: false,
      _errors: canonical_validation._errors,
      _blockers: canonical_validation._errors.map((error) => ({
        _id: error,
        _message: `Planner V2 canonical application plan is invalid: ${error}.`,
      })),
      _recoverable: true,
    };
  }

  const plan = canonical_validation._value;
  const errors: string[] = [];
  const blockers: Array<{
    _id: string;
    _message: string;
    _decision_id?: string;
  }> = [];

  if (!plan._intent) {
    errors.push("planner_v2_semantic_interpretation_missing");
    blockers.push({
      _id: "planner_v2_semantic_interpretation_missing",
      _message: "Planner V2 cannot be confirmed without a semantic interpretation.",
    });
  } else {
    const semantic_validation =
      validate_xvibe_planner_v2_semantic_interpretation({
        _value: plan._intent,
        _source_context: semantic_source_context(plan) ?? {
          _message: plan._intent._purpose,
        },
      });
    if (!semantic_validation._ok) {
      errors.push(...semantic_validation._errors);
      blockers.push(
        ...semantic_validation._errors.map((error) => ({
          _id: error,
          _message: `Planner V2 semantic interpretation is invalid: ${error}.`,
        })),
      );
    }
  }

  if (!plan._capability_plan) {
    errors.push("planner_v2_capability_plan_missing");
    blockers.push({
      _id: "planner_v2_capability_plan_missing",
      _message: "Planner V2 cannot be confirmed without a capability plan.",
    });
  }
  if (plan._readiness._status !== "ready_for_confirmation") {
    errors.push("planner_v2_not_ready_for_confirmation");
    blockers.push({
      _id: "planner_v2_not_ready_for_confirmation",
      _message: "Planner V2 plan is not ready for confirmation.",
    });
  }
  if (plan._readiness._ready !== true) {
    errors.push("planner_v2_readiness_not_ready");
  }

  const blocking_decisions = plan._decisions.filter(blocks_confirmation);
  for (const decision of blocking_decisions) {
    const id = `decision_${decision._id}_unresolved`;
    errors.push(id);
    blockers.push({
      _id: id,
      _message: `${decision._label || decision._id} must be resolved before confirmation.`,
      _decision_id: decision._id,
    });
  }

  if (plan._readiness._blockers.length > 0) {
    for (const blocker of plan._readiness._blockers) {
      errors.push(blocker._id);
      blockers.push({
        _id: blocker._id,
        _message: blocker._message,
        ...(blocker._decision_id ? { _decision_id: blocker._decision_id } : {}),
      });
    }
  }

  if (plan._compiled_application._entities.length === 0) {
    errors.push("planner_v2_compiled_entities_missing");
    blockers.push({
      _id: "planner_v2_compiled_entities_missing",
      _message: "Planner V2 compiled application must include at least one entity.",
    });
  }
  if (plan._compiled_application._views.length === 0) {
    errors.push("planner_v2_compiled_views_missing");
    blockers.push({
      _id: "planner_v2_compiled_views_missing",
      _message: "Planner V2 compiled application must include at least one view.",
    });
  }

  if (errors.length > 0) {
    return {
      _ok: false,
      _errors: Array.from(new Set(errors)),
      _blockers: blockers,
      _recoverable: true,
    };
  }

  return {
    _ok: true,
    _plan: clone_json(plan),
    _warnings: canonical_validation._warnings,
  };
}
