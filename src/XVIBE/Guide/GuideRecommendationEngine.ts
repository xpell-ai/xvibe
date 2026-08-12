import { _xlog, _xu } from "@xpell/core";
import type {
  XVibeGuideRecommendation,
  XVibeProjectMemory,
  XVibeRuntimeAssets,
} from "../XVibeTypes.js";
import {
  project_memory_focus_alias_resolution,
  project_memory_focus_milestone,
  project_memory_focus_template_resolution,
  type XVMProjectMemoryMilestone,
  type XVMProjectMemoryMilestoneItem,
} from "../ProjectMemory/Milestones.js";
import {
  match_guide_runtime_artifact,
  resolve_guide_action,
} from "./GuideActionResolver.js";
import {
  guide_recommendation_from_plan_aware_crud,
  recommend_plan_aware_crud,
  type PlanAwareCrudRecommendation,
} from "./PlanAwareCrudRecommendation.js";
import {
  evaluate_starter_to_plan_delta,
  starter_metadata_from_context,
  verify_starter_adaptation_completion,
  XVIBE_STARTER_ADAPTATION_COMPLETED_ID,
} from "../Starter/StarterAdaptation.js";

type GuideRecommendationCandidate = XVibeGuideRecommendation & {
  _suppression_terms: string[];
};

export type GuideRecommendationInput = {
  _app_id?: string;
  _env?: string;
  _project_memory?: Partial<XVibeProjectMemory> | null;
  _runtime_assets?: Partial<XVibeRuntimeAssets> | null;
  _runtime_skills?: unknown;
};

function read_string(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : undefined;
}

function normalize_text(value: unknown): string {
  return _xu.normalize_prompt(value)
    .toLowerCase()
    .replace(/[_/.-]+/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

function normalize_id(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;

  return _xu.normalize_id(value) || undefined;
}

function title_case(value: string): string {
  return value
    .split(" ")
    .map((word) => {
      if (/^[A-Z0-9]{2,}$/u.test(word)) return word;
      if (!/[A-Za-z]/u.test(word)) return word;

      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

function singular_entity_id(entity_id: string): string {
  if (entity_id.endsWith("ies") && entity_id.length > 3) {
    return `${entity_id.slice(0, -3)}y`;
  }

  if (entity_id.endsWith("s") && entity_id.length > 1) {
    return entity_id.slice(0, -1);
  }

  return entity_id;
}

function has_entity(entity_ids: Set<string>, entity_id: string): boolean {
  const normalized = normalize_id(entity_id);
  if (!normalized) return false;

  const singular = singular_entity_id(normalized);
  return entity_ids.has(normalized) ||
    entity_ids.has(singular) ||
    entity_ids.has(`${singular}s`);
}

function has_related_flow(flow_ids: Set<string>, entity_id: string): boolean {
  const normalized = normalize_id(entity_id);
  if (!normalized) return false;

  const singular = singular_entity_id(normalized);
  const terms = new Set([
    normalized,
    singular,
    `${singular}s`,
  ]);

  for (const flow_id of flow_ids) {
    for (const term of terms) {
      if (flow_id === term || flow_id.includes(term)) {
        return true;
      }
    }
  }

  return false;
}

function runtime_ids(
  assets: Partial<XVibeRuntimeAssets> | null | undefined,
  key: "_entities" | "_flows" | "_views",
): Set<string> {
  const raw_items = Array.isArray(assets?.[key]) ? assets?.[key] ?? [] : [];
  const ids = raw_items
    .map((item) => {
      if (typeof item === "string") return normalize_id(item);
      if (_xu.is_plain_object(item)) return normalize_id(item._id);
      return undefined;
    })
    .filter((id): id is string => typeof id === "string");

  return new Set(ids);
}

function memory_item_text(item: unknown): string {
  if (typeof item === "string") return normalize_text(item);
  if (!_xu.is_plain_object(item)) return "";

  const parts: string[] = [];
  for (const key of [
    "_id",
    "_title",
    "_prompt",
    "_type",
    "_name",
    "_text",
    "_description",
    "_reason",
  ]) {
    const value = read_string(item[key]);
    if (value) parts.push(value);
  }

  const id = read_string(item._id);
  const type = read_string(item._type);
  if (id && type) parts.push(`${id} ${type}`);

  return normalize_text(parts.join(" "));
}

function memory_texts(items: unknown): string[] {
  if (!Array.isArray(items)) return [];

  return items
    .map(memory_item_text)
    .filter((text) => text.length > 0);
}

function is_suppressed(
  candidate: GuideRecommendationCandidate,
  memory: Partial<XVibeProjectMemory> | null | undefined,
): boolean {
  const blocked_items = [
    ...memory_texts(memory?._parking_lot),
    ...memory_texts(memory?._completed),
  ];
  if (blocked_items.length === 0) return false;

  const candidate_terms = [
    candidate._title,
    candidate._action._prompt,
    candidate._type,
    ...candidate._suppression_terms,
  ]
    .map(normalize_text)
    .filter((text) => text.length > 0);

  return blocked_items.some((blocked) =>
    candidate_terms.some((term) =>
      blocked === term ||
      blocked.includes(term) ||
      term.includes(blocked)
    )
  );
}

function customer_crud_entity_from_focus(focus: string): {
  _entity_id: string;
  _entity_title: string;
} | undefined {
  const normalized = normalize_text(focus);
  const match =
    normalized.match(/\b([a-z][a-z0-9 ]*?)\s+crud\b/u) ??
    normalized.match(/\bcrud\s+(?:for\s+)?([a-z][a-z0-9 ]*?)$/u);
  const raw_entity = match?.[1]?.trim();
  if (!raw_entity) return undefined;

  const entity_id = normalize_id(raw_entity);
  if (!entity_id) return undefined;

  return {
    _entity_id: singular_entity_id(entity_id),
    _entity_title: title_case(raw_entity),
  };
}

function milestone_item_is_completed(
  item: XVMProjectMemoryMilestoneItem,
  memory: Partial<XVibeProjectMemory> | null | undefined,
): boolean {
  if (item._completed === true) return true;

  const completed = memory_texts(memory?._completed);
  const item_id = normalize_text(item._id);
  const item_title = normalize_text(item._title);

  return completed.some((completed_text) =>
    completed_text === item_id ||
    completed_text === item_title ||
    completed_text.includes(item_id) ||
    completed_text.includes(item_title)
  );
}

function milestone_item_crud_target_match(input: {
  _item: XVMProjectMemoryMilestoneItem;
  _recommendation: PlanAwareCrudRecommendation;
}): boolean {
  const text = normalize_text([
    input._item._id,
    input._item._title,
    input._item._semantic_type,
    input._item._artifact_type,
    input._item._entity_id,
    input._item._entity_name,
  ].filter(Boolean).join(" "));
  if (!text) return false;

  const entity_text = normalize_text(input._recommendation._entity_title);
  const entity_id_text = normalize_text(input._recommendation._entity_id);
  const has_management_surface =
    input._recommendation._expected_artifacts.some((artifact) =>
      artifact._artifact_type === "flow" ||
      artifact._artifact_type === "form" ||
      artifact._artifact_type === "table" ||
      artifact._artifact_type === "view"
    );
  const has_required_record_operations =
    input._recommendation._required_operations._create.length > 0 &&
    input._recommendation._required_operations._update.length > 0 &&
    input._recommendation._required_operations._delete.length > 0;
  const requirement_like =
    /\bcrud\b/u.test(text) ||
    /\bmanagement\b/u.test(text) ||
    /\b(?:add|create)\b[\s\S]*\b(?:edit|update)\b[\s\S]*\b(?:delete|remove)\b/u.test(text) ||
    (
      /\b(?:model|data model|schema|record model)\b/u.test(text) &&
      has_management_surface &&
      has_required_record_operations &&
      !/\bcreate\s+(?:the\s+)?[a-z0-9 ]*\s+(?:entity|schema)\b/u.test(text)
    ) ||
    input._item._semantic_type === "crud" ||
    input._item._artifact_type === "crud";
  if (!requirement_like) return false;

  return text.includes(entity_text) ||
    text.includes(entity_id_text) ||
    entity_text.includes(text.replace(/\b(?:crud|entity|model|schema|record)\b/gu, " ").trim());
}

function log_starter_guide_decision(input: {
  _decision: "selected" | "skipped";
  _reason: string;
  _guide_input: GuideRecommendationInput;
  _delta?: ReturnType<typeof evaluate_starter_to_plan_delta>;
  _completion?: ReturnType<typeof verify_starter_adaptation_completion>;
}): void {
  const starter =
    input._delta?._starter ??
    starter_metadata_from_context({
      _project_memory: input._guide_input._project_memory,
      _runtime_assets: input._guide_input._runtime_assets,
    });

  _xlog.log("[xvibe] guide starter adaptation decision", {
    _app_id: input._guide_input._app_id,
    _env: input._guide_input._env,
    _decision: input._decision,
    _reason: input._reason,
    _selected_starter_id: starter?._starter_id,
    _adaptation_strategy: starter?._adaptation_strategy,
    _entry_view_id: starter?._entry_view_id,
    _preserve_object_ids: starter?._preserve_object_ids ?? [],
    _replaceable_object_ids: starter?._replaceable_object_ids ?? [],
    ...(input._delta
      ? {
        _starter_to_plan_delta: {
          _target_view_id: input._delta._target_view_id,
          _app_label: input._delta._app_label,
          _missing_artifacts: input._delta._missing_artifacts,
          _mismatched_generic_object_ids:
            input._delta._mismatched_generic_object_ids,
          _obsolete_object_ids: input._delta._obsolete_object_ids,
          _recommended_first_step: input._delta._recommended_first_step,
          _confidence: input._delta._confidence,
          _source: input._delta._source,
        },
      }
      : {}),
    ...(input._completion
      ? {
        _completion: {
          _complete: input._completion._complete,
          _reason: input._completion._reason,
          _target_view_id: input._completion._target_view_id,
        },
      }
      : {}),
  });
}

function starter_adaptation_candidate(input: GuideRecommendationInput): GuideRecommendationCandidate | undefined {
  const delta =
    evaluate_starter_to_plan_delta({
      _project_memory: input._project_memory,
      _runtime_assets: input._runtime_assets,
    });
  const first_step = delta?._recommended_first_step;
  if (!delta || !first_step) {
    log_starter_guide_decision({
      _decision: "skipped",
      _reason: "starter_delta_unavailable",
      _guide_input: input,
      _delta: delta,
    });
    return undefined;
  }

  const completion =
    verify_starter_adaptation_completion({
      _project_memory: input._project_memory,
      _runtime_assets: input._runtime_assets,
      _current_view: (input._runtime_assets as any)?._current_view,
    });
  if (completion._complete) {
    log_starter_guide_decision({
      _decision: "skipped",
      _reason: "starter_adaptation_already_verified",
      _guide_input: input,
      _delta: delta,
      _completion: completion,
    });
    return undefined;
  }

  log_starter_guide_decision({
    _decision: "selected",
    _reason: completion._reason,
    _guide_input: input,
    _delta: delta,
    _completion: completion,
  });

  return {
    _title: first_step._title,
    _reason: `${delta._starter._starter_title} can be adapted before creating isolated artifacts.`,
    _type: "starter-adaptation",
    _priority: 130,
    _action: {
      _prompt: first_step._prompt,
      _requirement: {
        _id: `${delta._starter._starter_id}-starter-adaptation`,
        _title: first_step._title,
        _type: "starter-adaptation",
        _view_id: delta._target_view_id,
        _capability_id: "starter-adaptation",
      },
      _resolution: {
        _type: "starter-adaptation",
        _source: "starter-metadata",
        _confidence: delta._confidence,
        _supported: true,
        _description: "Starter metadata and confirmed semantic plan require adapting the existing entry view first.",
      },
      _confidence: delta._confidence,
      _resolution_source: "starter-metadata",
      _starter_adaptation: {
        _starter_id: delta._starter._starter_id,
        _starter_title: delta._starter._starter_title,
        _starter_metadata: delta._starter,
        _target_view_id: delta._target_view_id,
        _preserve_object_ids: delta._reusable_object_ids,
        _replaceable_object_ids: delta._mismatched_generic_object_ids,
        _selection_reason: completion._reason,
        _confirmed_semantic_plan_ref: "project_memory._semantic_generation_plan",
        _confirmed_semantic_plan: delta._confirmed_semantic_plan,
        _missing_artifacts: delta._missing_artifacts,
        _recommended_additions: [],
        _composition_target: {
          _kind: "primary-experience",
          _target_view_id: delta._target_view_id,
          _content_container_id: delta._starter._adaptation_targets._content_container_id,
          _app_label: delta._app_label,
          _source: delta._source,
        },
        _completion_criteria: {
          _target_view_id: delta._target_view_id,
          _main_view_remains_entry_view: true,
          _preserved_object_ids_must_exist: delta._reusable_object_ids,
          _generic_replaceable_object_ids_absent_or_repurposed:
            delta._mismatched_generic_object_ids,
        },
        _subsequent_steps: delta._subsequent_steps,
        _confidence: delta._confidence,
        _source: delta._source,
      },
    },
    _suppression_terms: [
      XVIBE_STARTER_ADAPTATION_COMPLETED_ID,
      `${delta._starter._starter_id} starter adaptation`,
      first_step._title,
      first_step._prompt,
    ],
  };
}

function primary_experience_guide_title(input: {
  _item: XVMProjectMemoryMilestoneItem;
  _milestone: XVMProjectMemoryMilestone;
}): string {
  const item_text = normalize_text(`${input._item._title} ${input._item._id} ${input._item._semantic_type}`);
  if (!/\b(?:finish|verify|compose and verify)\b/u.test(item_text)) {
    return input._item._title;
  }
  const subject = normalize_text(input._milestone._title)
    .replace(/^working\s+/u, "")
    .replace(/\b(?:app|application|experience|screen|main|finish|verify|and|the)\b/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
  return subject
    ? `Finish the ${subject.replace(/\s+/gu, "-")} experience`
    : "Finish and verify the app";
}

function milestone_candidate_from_milestone(
  milestone: XVMProjectMemoryMilestone,
  memory: Partial<XVibeProjectMemory> | null | undefined,
  input: Pick<GuideRecommendationInput, "_runtime_assets" | "_runtime_skills"> & {
    _current_focus: string;
    _app_id?: string;
    _env?: string;
  },
): GuideRecommendationCandidate | undefined {
  const item = milestone._items.find((candidate) =>
    !milestone_item_is_completed(candidate, memory)
  );
  if (!item) return undefined;

  const plan_crud = recommend_plan_aware_crud({
    _project_memory: memory,
    _runtime_assets: input._runtime_assets,
    _app_id: input._app_id,
    _env: input._env,
  });
  if (plan_crud._ok && plan_crud._status === "recommended") {
    const matching_crud = plan_crud._recommendations.find((recommendation) =>
      milestone_item_crud_target_match({
        _item: item,
        _recommendation: recommendation,
      })
    );
    if (matching_crud) {
      const crud_recommendation = guide_recommendation_from_plan_aware_crud({
        _recommendation: matching_crud,
        _priority: 100,
        _runtime_skills: input._runtime_skills,
      });
      return {
        ...crud_recommendation,
        _suppression_terms: [
          milestone._id,
          milestone._title,
          item._id,
          item._title,
          matching_crud._entity_id,
          `${matching_crud._entity_id} crud`,
          crud_recommendation._action._prompt,
        ],
      };
    }
  }

  const action = resolve_guide_action({
    _item_id: item._id,
    _item_title: item._title,
    _milestone_title: milestone._title,
    _current_focus: input._current_focus,
    _item: item as Record<string, any>,
    _project_memory: memory,
    _app_id: input._app_id,
    _env: input._env,
    _runtime_assets: input._runtime_assets,
    _runtime_skills: input._runtime_skills,
  });
  const memory_record = _xu.is_plain_object(memory)
    ? memory as Record<string, any>
    : {};
  const semantic_views =
    _xu.is_plain_object(memory_record._semantic_generation_plan) &&
      Array.isArray(memory_record._semantic_generation_plan._views)
      ? memory_record._semantic_generation_plan._views
      : [];
  const primary_semantic_view_id =
    semantic_views
      .map((view) =>
        _xu.is_plain_object(view)
          ? read_string(view._view_id) ?? read_string(view._id) ?? read_string(view.id)
          : undefined
      )
      .find((id): id is string => Boolean(id));
  const artifact_warning_match =
    action._type === "primary-experience"
      ? match_guide_runtime_artifact({
        _runtime_assets: input._runtime_assets,
        _project_memory: memory,
        _type: "view",
        _id: primary_semantic_view_id ?? "primary",
      })
      : (
        action._type === "entity" ||
        action._type === "crud" ||
        action._type === "view" ||
        action._type === "flow"
      )
        ? match_guide_runtime_artifact({
          _runtime_assets: input._runtime_assets,
          _project_memory: memory,
          _type: action._type,
          _id:
            action._requirement._entity_id ??
            action._requirement._entity_name ??
            action._requirement._view_id ??
            action._requirement._flow_id ??
            action._requirement._module_id ??
            action._requirement._id,
          _item_title: item._title,
        })
        : undefined;
  if (
    action._type === "unknown" &&
    action._resolution._source === "fallback" &&
    !action._artifact_request
  ) {
    _xlog.warn("[xvibe] guide milestone item has no executable action", {
      _milestone_id: milestone._id,
      _milestone_title: milestone._title,
      _item_id: item._id,
      _item_title: item._title,
    });
    return undefined;
  }

  return {
    _title: action._type === "primary-experience"
      ? primary_experience_guide_title({ _item: item, _milestone: milestone })
      : item._title,
    _reason: `Current focus is ${milestone._title}.`,
    _type: action._type,
    _priority: 100,
    _action: {
      ...(action._type === "primary-experience"
        ? {
          _id: "compose-and-verify-primary-experience",
          _type: "module-op",
        }
        : {}),
      _prompt: action._prompt,
      ...(action._role ? { _role: action._role } : {}),
      _requirement: action._requirement,
      _resolution: action._resolution,
      _confidence: action._resolution._confidence,
      _resolution_source: action._resolution._source,
      ...(action._artifact_type ? { _artifact_type: action._artifact_type } : {}),
      ...(action._artifact_request ? { _artifact_request: action._artifact_request } : {}),
      ...(action._primary_experience_composition
        ? { _primary_experience_composition: action._primary_experience_composition }
        : {}),
      ...(action._execution_payload ? { _execution_payload: action._execution_payload } : {}),
      ...(artifact_warning_match?._warnings.length
        ? { _warnings: artifact_warning_match._warnings }
        : {}),
    },
    _suppression_terms: [
      milestone._id,
      milestone._title,
      item._id,
      item._title,
      action._prompt,
    ],
  };
}

function auth_candidate(entity_ids: Set<string>): GuideRecommendationCandidate | undefined {
  if (has_entity(entity_ids, "user")) return undefined;

  return {
    _title: "Create User entity",
    _reason: "Current focus is Authentication.",
    _type: "entity",
    _priority: 100,
    _action: {
      _prompt: "Create an entity named user with email, name, role, status.",
    },
    _suppression_terms: [
      "authentication",
      "user",
      "user entity",
      "create user entity",
    ],
  };
}

function crud_candidates(input: {
  focus: string;
  entity_ids: Set<string>;
  flow_ids: Set<string>;
}): GuideRecommendationCandidate[] {
  const entity = customer_crud_entity_from_focus(input.focus);
  if (!entity) return [];

  if (!has_entity(input.entity_ids, entity._entity_id)) {
    return [
      {
        _title: `Create ${entity._entity_title} entity`,
        _reason: `Current focus is ${entity._entity_title} CRUD.`,
        _type: "entity",
        _priority: 95,
        _action: {
          _prompt: `Create ${entity._entity_title} entity.`,
        },
        _suppression_terms: [
          entity._entity_id,
          `${entity._entity_id} entity`,
          `create ${entity._entity_id} entity`,
          `${entity._entity_id} crud`,
        ],
      },
    ];
  }

  if (has_related_flow(input.flow_ids, entity._entity_id)) {
    return [];
  }

  return [
    {
      _title: `Create ${entity._entity_title} CRUD`,
      _reason: `${entity._entity_title} entity exists, but CRUD flow is missing.`,
      _type: "crud",
      _priority: 90,
      _action: {
        _prompt: `Create ${entity._entity_title} CRUD.`,
      },
      _suppression_terms: [
        entity._entity_id,
        `${entity._entity_id} crud`,
        `create ${entity._entity_id} crud`,
        `${entity._entity_id} flow`,
      ],
    },
  ];
}

export class GuideRecommendationEngine {
  recommend(input: GuideRecommendationInput): XVibeGuideRecommendation | null {
    const memory = input._project_memory ?? {};
    const focus = read_string(memory._current_focus);
    if (!focus) return null;

    const entity_ids = runtime_ids(input._runtime_assets, "_entities");
    const flow_ids = runtime_ids(input._runtime_assets, "_flows");
    const normalized_focus = normalize_text(focus);

    const candidates: GuideRecommendationCandidate[] = [];
    const starter_candidate =
      starter_adaptation_candidate(input);
    if (starter_candidate && !is_suppressed(starter_candidate, memory)) {
      const { _suppression_terms: _ignored, ...public_recommendation } =
        starter_candidate;
      return public_recommendation;
    }

    const focus_template_resolution = project_memory_focus_template_resolution(focus);
    if (focus_template_resolution) {
      _xlog.log("[xvibe] guide focus template resolved", {
        _focus: focus,
        _template: focus_template_resolution._template,
        _entity: focus_template_resolution._entity,
        _milestone_title: focus_template_resolution._milestone_title,
      });
    }

    const focus_alias_resolution = project_memory_focus_alias_resolution(focus);
    if (focus_alias_resolution?._is_alias === true) {
      _xlog.log("[xvibe] guide focus alias resolved", {
        _focus: focus,
        _canonical_focus: focus_alias_resolution._canonical_focus,
      });
    }

    const focus_milestone = project_memory_focus_milestone({
      _focus: focus,
      _milestones: memory._milestones,
    });
    if (focus_milestone) {
      const milestone_recommendation =
        milestone_candidate_from_milestone(focus_milestone, memory, {
          _current_focus: focus,
          _app_id: input._app_id,
          _env: input._env,
          _runtime_assets: input._runtime_assets,
          _runtime_skills: input._runtime_skills,
        });
      if (!milestone_recommendation || is_suppressed(milestone_recommendation, memory)) {
        return null;
      }

      const { _suppression_terms: _ignored, ...public_recommendation } =
        milestone_recommendation;
      return public_recommendation;
    }

    if (normalized_focus.includes("authentication")) {
      const candidate = auth_candidate(entity_ids);
      if (candidate) candidates.push(candidate);
    }

    candidates.push(...crud_candidates({
      focus,
      entity_ids,
      flow_ids,
    }));

    const plan_crud = recommend_plan_aware_crud({
      _project_memory: memory,
      _runtime_assets: input._runtime_assets,
      _app_id: input._app_id,
      _env: input._env,
    });
    if (plan_crud._ok && plan_crud._status === "recommended") {
      candidates.push(
        ...plan_crud._recommendations.map((recommendation, index) => ({
          ...guide_recommendation_from_plan_aware_crud({
            _recommendation: recommendation,
            _priority: 92 - index,
            _runtime_skills: input._runtime_skills,
          }),
          _suppression_terms: [
            recommendation._entity_id,
            `${recommendation._entity_id} crud`,
            `create ${recommendation._entity_id} crud`,
            `add ${recommendation._entity_id} crud`,
          ],
        })),
      );
    }

    const recommendation = candidates
      .filter((candidate) => !is_suppressed(candidate, memory))
      .sort((left, right) => right._priority - left._priority)[0];

    if (!recommendation) return null;

    const { _suppression_terms: _ignored, ...public_recommendation } =
      recommendation;
    return public_recommendation;
  }
}
