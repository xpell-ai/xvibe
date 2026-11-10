import { _xu } from "@xpell/core";
import {
  evaluate_xvibe_initial_planning_confirmation_readiness,
} from "../InitialPlanningConfirmationReadiness.js";
import {
  normalize_xvibe_project_memory_semantic_generation_plan,
  read_xvibe_confirmed_initial_plan_from_project_memory,
  read_xvibe_planner_v2_generation_handoff_from_project_memory,
} from "../InitialPlanningGenerationHandoff.js";

export const XVIBE_GUIDE_CONFIRMATION_REQUIRED_MESSAGE =
  "Complete and confirm the project plan to begin building.";

export type XVibeGuideExecutionState = {
  _available: boolean;
  _reason:
    | "ready"
    | "no_executable_recommendation"
    | "project_memory_missing"
    | "project_planning_not_confirmed"
    | "project_plan_confirmation_required"
    | "project_plan_not_ready"
    | "semantic_generation_plan_unavailable";
  _message?: string;
  _stage?: string;
  _blockers?: string[];
};

export const XVIBE_GUIDE_NO_RECOMMENDATION_MESSAGE =
  "No executable build action is available for the current guide focus.";

function read_stage(memory: Record<string, any>): string | undefined {
  return typeof memory._stage === "string" && memory._stage.trim().length > 0
    ? memory._stage.trim()
    : undefined;
}

function unavailable(input: {
  _reason: Exclude<XVibeGuideExecutionState["_reason"], "ready">;
  _stage?: string;
  _blockers?: string[];
}): XVibeGuideExecutionState {
  return {
    _available: false,
    _reason: input._reason,
    _message: XVIBE_GUIDE_CONFIRMATION_REQUIRED_MESSAGE,
    ...(input._stage ? { _stage: input._stage } : {}),
    ...(input._blockers?.length ? { _blockers: input._blockers } : {}),
  };
}

export function resolve_xvibe_guide_execution_state(
  project_memory: unknown,
): XVibeGuideExecutionState {
  if (!_xu.is_plain_object(project_memory)) {
    return unavailable({ _reason: "project_memory_missing" });
  }

  const memory = project_memory as Record<string, any>;
  const stage = read_stage(memory);
  if (stage === "planning") {
    return unavailable({
      _reason: "project_planning_not_confirmed",
      _stage: stage,
    });
  }

  if (memory._confirmed_planner_version === "v2") {
    const planner_v2_generation =
      read_xvibe_planner_v2_generation_handoff_from_project_memory(memory);
    if (planner_v2_generation?._ok) {
      return {
        _available: true,
        _reason: "ready",
        ...(stage ? { _stage: stage } : {}),
      };
    }
    return unavailable({
      _reason: "semantic_generation_plan_unavailable",
      ...(stage ? { _stage: stage } : {}),
      _blockers:
        planner_v2_generation && !planner_v2_generation._ok
          ? planner_v2_generation._errors
          : ["planner_v2_generation_handoff_missing"],
    });
  }

  const confirmed_plan =
    read_xvibe_confirmed_initial_plan_from_project_memory(memory);
  if (confirmed_plan === undefined) {
    return unavailable({
      _reason: "project_plan_confirmation_required",
      ...(stage ? { _stage: stage } : {}),
    });
  }

  if (
    _xu.is_plain_object(confirmed_plan) &&
    (
      Object.prototype.hasOwnProperty.call(confirmed_plan, "_planning_status") ||
      Object.prototype.hasOwnProperty.call(confirmed_plan, "_questions") ||
      Object.prototype.hasOwnProperty.call(confirmed_plan, "_answers")
    )
  ) {
    const readiness =
      evaluate_xvibe_initial_planning_confirmation_readiness(confirmed_plan);
    if (!readiness._ready) {
      return unavailable({
        _reason: "project_plan_not_ready",
        ...(stage ? { _stage: stage } : {}),
        _blockers: readiness._blockers.map((blocker) => blocker._id),
      });
    }
  }

  const semantic_generation =
    normalize_xvibe_project_memory_semantic_generation_plan(memory);
  if (!semantic_generation?._ok) {
    return unavailable({
      _reason: "semantic_generation_plan_unavailable",
      ...(stage ? { _stage: stage } : {}),
      _blockers: semantic_generation?._errors ?? ["semantic_generation_plan_missing"],
    });
  }

  return {
    _available: true,
    _reason: "ready",
    ...(stage ? { _stage: stage } : {}),
  };
}
