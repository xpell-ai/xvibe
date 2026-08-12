import { _xu } from "@xpell/core";
import type { XVibeIntentEngineRequest } from "../XVibeTypes.js";

type RuntimeArtifactKind = "_views" | "_entities" | "_flows";

function normalize_id_variants(value: unknown): string[] {
  if (typeof value !== "string") return [];
  const trimmed = value.trim();
  if (!trimmed) return [];

  const normalized = _xu.normalize_id(trimmed) || "";
  const underscored = trimmed
    .replace(/([a-z0-9])([A-Z])/gu, "$1_$2")
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "_")
    .replace(/_+/gu, "_")
    .replace(/^_+|_+$/gu, "");
  const hyphenated = underscored.replace(/_/gu, "-");

  return Array.from(
    new Set(
      [trimmed, normalized, underscored, hyphenated]
        .map((item) => String(item).trim())
        .filter((item) => item.length > 0),
    ),
  );
}

function read_artifact_ref_id(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (!_xu.is_plain_object(value)) return undefined;
  return typeof value._id === "string"
    ? value._id
    : typeof value.id === "string"
      ? value.id
      : typeof value._name === "string"
        ? value._name
        : typeof value.name === "string"
          ? value.name
          : undefined;
}

function collect_ref_ids(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => read_artifact_ref_id(item))
    .filter((item): item is string => Boolean(item?.trim()));
}

function collect_runtime_artifact_ids(
  request: XVibeIntentEngineRequest,
  kind: RuntimeArtifactKind,
): Set<string> {
  const context = request._runtime_context as Record<string, any>;
  const raw_ids: string[] = [];
  raw_ids.push(...collect_ref_ids(context._available_artifacts?.[kind]));
  raw_ids.push(...collect_ref_ids(context._runtime_assets?.[kind]));

  const app_key =
    kind === "_views"
      ? "_view_ids"
      : kind === "_entities"
        ? "_entity_ids"
        : "_flow_ids";
  raw_ids.push(...collect_ref_ids(context._runtime_assets?._app?.[app_key]));

  if (kind === "_views") {
    if (typeof context._active_view_id === "string") raw_ids.push(context._active_view_id);
    if (typeof context._current_view?._id === "string") raw_ids.push(context._current_view._id);
  }

  return new Set(raw_ids.flatMap((id) => normalize_id_variants(id)));
}

function strip_artifact_suffix_variants(value: string): string[] {
  const candidates = normalize_id_variants(value);
  const suffixes = [
    "_view",
    "-view",
    "_views",
    "-views",
    "_screen",
    "-screen",
    "_page",
    "-page",
    "_route",
    "-route",
    "_entity",
    "-entity",
    "_model",
    "-model",
    "_schema",
    "-schema",
    "_crud",
    "-crud",
  ];

  for (const candidate of [...candidates]) {
    for (const suffix of suffixes) {
      if (candidate.endsWith(suffix) && candidate.length > suffix.length) {
        candidates.push(candidate.slice(0, -suffix.length));
      }
    }
  }

  return Array.from(new Set(candidates.filter((candidate) => candidate.length > 0)));
}

export function xvibe_request_target_matches_artifact(input: {
  _request: XVibeIntentEngineRequest;
  _target: string;
  _kind: RuntimeArtifactKind;
}): boolean {
  const known_ids = collect_runtime_artifact_ids(input._request, input._kind);
  if (known_ids.size === 0) return false;

  return strip_artifact_suffix_variants(input._target)
    .some((candidate) => known_ids.has(candidate));
}

export function xvibe_request_has_known_view_target(
  request: XVibeIntentEngineRequest,
  target: string,
): boolean {
  return xvibe_request_target_matches_artifact({
    _request: request,
    _target: target,
    _kind: "_views",
  });
}

export function xvibe_request_has_known_entity_target(
  request: XVibeIntentEngineRequest,
  target: string,
): boolean {
  return xvibe_request_target_matches_artifact({
    _request: request,
    _target: target,
    _kind: "_entities",
  });
}

export function xvibe_message_has_schema_language(message: string): boolean {
  return /\b(?:field|fields|schema|entity|entities|model|models|crud|xdb)\b/iu
    .test(message);
}
