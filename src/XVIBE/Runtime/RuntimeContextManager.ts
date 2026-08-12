import fs from "node:fs";
import path from "node:path";
import { _x, _xlog } from "@xpell/core";
import { _xu } from "@xpell/node-core";
import type { XVibeJsonObject } from "../VibeOutputParser.js";
import type {
  XVibeProjectMemory,
  XVibeRuntimeAssetRef,
  XVibeRuntimeAssets,
} from "../XVibeTypes.js";
import { normalize_starter_metadata } from "../Starter/StarterAdaptation.js";

const DEFAULT_ENV = "default";
const XVIBE_INVALID_APP_ID = "E_XVIBE_INVALID_APP_ID";
const PROJECT_MEMORY_LOAD_LOG_DEBOUNCE_MS = 1000;
const project_memory_load_log_cache = new Map<string, number>();

export type XVibeRuntimeContextInput = {
  _app_id: string;
  _env: string;
  _view_id?: string;
  _current_view?: unknown;
  _generated_artifacts?: unknown;
  _runtime_skills?: unknown;
};

class RuntimeContextManagerError extends Error {
  readonly _payload: XVibeJsonObject;

  constructor(payload: XVibeJsonObject) {
    const message =
      _xu.is_plain_object(payload._error) && typeof payload._error._message === "string"
        ? payload._error._message
        : "XVibe runtime context error";

    super(message);
    this._payload = payload;
  }
}

function explicit_error(code: string, message: string, details?: XVibeJsonObject) {
  return {
    _ok: false,
    _error: {
      _code: code,
      _message: message,
      ...(details ? { _details: details } : {}),
    },
  };
}

function throw_explicit_error(code: string, message: string, details?: XVibeJsonObject): never {
  throw new RuntimeContextManagerError(explicit_error(code, message, details));
}

function assert_path_inside(root: string, candidate: string, code: string, message: string): void {
  const relative = path.relative(path.resolve(root), path.resolve(candidate));
  if (
    relative.startsWith("..") ||
    path.isAbsolute(relative)
  ) {
    throw_explicit_error(code, message);
  }
}

function error_summary(error: unknown): XVibeJsonObject | string {
  if (error instanceof Error) {
    return {
      _name: error.name,
      _message: error.message,
    };
  }

  return String(error);
}

function unwrap_command_result(value: unknown): unknown {
  if (!_xu.is_plain_object(value) || typeof value._ok !== "boolean") {
    return value;
  }

  if (value._ok === false) {
    throw new Error(`Command failed: ${JSON.stringify(value._error ?? value._result ?? value)}`);
  }

  return Object.prototype.hasOwnProperty.call(value, "_result")
    ? value._result
    : value;
}

function should_log_project_memory_loaded(input: {
  _app_id: string;
  _env: string;
  _memory: Record<string, any>;
}): boolean {
  const updated_at =
    typeof input._memory._updated_at === "string"
      ? input._memory._updated_at
      : "";
  const key = `${input._app_id}\u0000${input._env}\u0000${updated_at}`;
  const now = Date.now();
  const last_logged_at = project_memory_load_log_cache.get(key);
  if (
    typeof last_logged_at === "number" &&
    now - last_logged_at < PROJECT_MEMORY_LOAD_LOG_DEBOUNCE_MS
  ) {
    return false;
  }

  if (project_memory_load_log_cache.size > 100) {
    project_memory_load_log_cache.clear();
  }
  project_memory_load_log_cache.set(key, now);
  return true;
}

function clone_json_value<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function freeze_json_value<T>(value: T): T {
  if (value && typeof value === "object") {
    Object.freeze(value);
    for (const item of Object.values(value as Record<string, unknown>)) {
      freeze_json_value(item);
    }
  }

  return value;
}

function unwrap_runtime_skills_payload(runtime_skills: unknown): unknown {
  if (
    _xu.is_plain_object(runtime_skills) &&
    _xu.is_plain_object(runtime_skills._skills)
  ) {
    return runtime_skills._skills;
  }

  return runtime_skills;
}

function read_string_array_value(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => typeof item === "string" ? item.trim() : "")
    .filter((item) => item.length > 0);
}

function skill_marks_generated_module(skill: unknown): boolean {
  if (!_xu.is_plain_object(skill)) return false;

  const core_rules =
    read_string_array_value(skill._core_rules)
      .map((rule) => rule.toLowerCase());

  return core_rules.some((rule) =>
    rule.includes("generated module artifact derived from manifest.json")
  );
}

function normalize_runtime_asset_ids(value: unknown): XVibeRuntimeAssetRef[] {
  const source =
    Array.isArray(value)
      ? value
      : [];

  return Array.from(
    new Set(
      source
        .map((item) => {
          if (typeof item === "string") return item.trim();
          if (_xu.is_plain_object(item) && typeof item._id === "string") {
            return item._id.trim();
          }
          if (_xu.is_plain_object(item) && typeof item._name === "string") {
            return item._name.trim();
          }
          return "";
        })
        .filter((id) => id.length > 0)
    )
  )
    .sort()
    .map((id) => ({ _id: id }));
}

function merge_runtime_asset_refs(
  ...sources: Array<unknown>
): XVibeRuntimeAssetRef[] {
  return normalize_runtime_asset_ids(
    sources.flatMap((source) =>
      Array.isArray(source)
        ? source
        : []
    ),
  );
}

function ids_from_server_xvm_list_result(
  value: unknown,
  key: "_views" | "_flows" | "_entities",
): XVibeRuntimeAssetRef[] {
  const result =
    _xu.is_plain_object(value) && _xu.is_plain_object(value._result)
      ? value._result
      : value;
  const ids_key =
    key === "_views"
      ? "_view_ids"
      : key === "_flows"
        ? "_flow_ids"
        : "_entity_ids";
  return merge_runtime_asset_refs(
    _xu.is_plain_object(result) ? result[key] : undefined,
    _xu.is_plain_object(result) ? result[ids_key] : undefined,
  );
}

async function list_server_xvm_asset_ids(input: {
  _app_id: string;
  _env: string;
  _op: "list_views" | "list_flows" | "list_entities";
  _key: "_views" | "_flows" | "_entities";
}): Promise<XVibeRuntimeAssetRef[]> {
  try {
    const result = unwrap_command_result(
      await _x.execute({
        _module: "server-xvm",
        _op: input._op,
        _params: {
          _app_id: input._app_id,
          _env: input._env,
        },
      } as any),
    );
    return ids_from_server_xvm_list_result(result, input._key);
  } catch (error) {
    _xlog.warn("[xvibe] runtime asset list failed", {
      _app_id: input._app_id,
      _env: input._env,
      _op: input._op,
      _error: error_summary(error),
    });
    return [];
  }
}

function collect_disk_asset_ids(input: {
  _app_id: string;
  _env: string;
  _folder: "views" | "flows" | "entities";
}): XVibeRuntimeAssetRef[] {
  try {
    const app_dir =
      RuntimeContextManager.resolveTargetAppDir(input._env, input._app_id);
    const folder = path.resolve(app_dir, input._folder);
    assert_path_inside(
      app_dir,
      folder,
      XVIBE_INVALID_APP_ID,
      "Invalid runtime asset folder path",
    );
    if (!fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) {
      return [];
    }
    const ids = fs.readdirSync(folder, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
      .map((entry) => entry.name.slice(0, -".json".length));
    return normalize_runtime_asset_ids(ids);
  } catch (error) {
    _xlog.warn("[xvibe] runtime disk asset scan failed", {
      _app_id: input._app_id,
      _env: input._env,
      _folder: input._folder,
      _error: error_summary(error),
    });
    return [];
  }
}

function runtime_app_from_result(value: unknown): Record<string, any> | undefined {
  if (!_xu.is_plain_object(value)) return undefined;

  if (_xu.is_plain_object(value._app)) {
    return value._app as Record<string, any>;
  }

  return value as Record<string, any>;
}

function collect_generated_module_asset_ids(runtime_skills: unknown): XVibeRuntimeAssetRef[] {
  const payload = unwrap_runtime_skills_payload(runtime_skills);
  const ids: string[] = [];

  if (!_xu.is_plain_object(payload)) {
    return [];
  }

  const collect_module_id = (module_item: unknown): void => {
    if (!_xu.is_plain_object(module_item)) return;

    let is_generated = skill_marks_generated_module(module_item);
    if (Array.isArray(module_item._skills)) {
      is_generated =
        is_generated ||
        module_item._skills.some((skill) => skill_marks_generated_module(skill));
    }

    if (!is_generated) return;

    if (typeof module_item._id === "string" && module_item._id.trim()) {
      ids.push(module_item._id.trim());
    } else if (typeof module_item._name === "string" && module_item._name.trim()) {
      ids.push(module_item._name.trim());
    }
  };

  if (Array.isArray(payload._modules)) {
    for (const module_item of payload._modules) {
      collect_module_id(module_item);
    }
  }

  if (Array.isArray(payload._skills)) {
    for (const skill of payload._skills) {
      if (
        !skill_marks_generated_module(skill) ||
        !_xu.is_plain_object(skill) ||
        !_xu.is_plain_object(skill._exports)
      ) {
        continue;
      }
      const exported_modules = Array.isArray(skill._exports._modules)
        ? skill._exports._modules
        : [];
      for (const module_item of exported_modules) {
        collect_module_id({
          ...(_xu.is_plain_object(module_item) ? module_item : {}),
          _skills: [skill],
        });
      }
    }
  }

  return normalize_runtime_asset_ids(ids);
}

export class RuntimeContextManager {
  static errorPayload(error: unknown): XVibeJsonObject | undefined {
    return error instanceof RuntimeContextManagerError
      ? error._payload
      : undefined;
  }

  static resolveXvibeWorkFolder(): string {
    const get_module =
      (_x as unknown as { getModule?: (name: string) => unknown }).getModule;

    if (typeof get_module === "function") {
      const server_xvm =
        get_module.call(_x, "server-xvm");

      if (
        _xu.is_plain_object(server_xvm) &&
        typeof server_xvm._work_folder === "string" &&
        server_xvm._work_folder.trim().length > 0
      ) {
        return server_xvm._work_folder;
      }
    }

    return "./work";
  }

  static resolveTargetAppDir(env: string, app_id: string): string {
    const apps_root = path.resolve(RuntimeContextManager.resolveXvibeWorkFolder(), "xvm", "apps");
    const app_dir = path.resolve(apps_root, env || DEFAULT_ENV, app_id);
    assert_path_inside(
      apps_root,
      app_dir,
      XVIBE_INVALID_APP_ID,
      "Invalid target app path",
    );

    return app_dir;
  }

  static async loadProjectMemory(input: {
    _app_id: string;
    _env: string;
  }): Promise<XVibeProjectMemory | undefined> {
    const get_module =
      (_x as unknown as { getModule?: (name: string) => unknown }).getModule;

    if (
      typeof get_module === "function" &&
      !get_module.call(_x, "server-xvm")
    ) {
      return undefined;
    }

    try {
      const result = unwrap_command_result(
        await _x.execute({
          _module: "server-xvm",
          _op: "get-project-memory",
          _params: {
            _app_id: input._app_id,
            _env: input._env,
          },
        } as any),
      );
      const memory =
        _xu.is_plain_object(result) && _xu.is_plain_object(result._memory)
          ? result._memory
          : undefined;

      if (!memory) {
        _xlog.warn("[xvibe] project memory load failed", {
          _app_id: input._app_id,
          _env: input._env,
          _reason: "invalid_response",
        });
        return undefined;
      }

      if (should_log_project_memory_loaded({
        _app_id: input._app_id,
        _env: input._env,
        _memory: memory,
      })) {
        _xlog.log("[xvibe] project memory loaded", {
          _app_id: input._app_id,
          _env: input._env,
        });
      }

      return freeze_json_value(
        clone_json_value(memory)
      ) as XVibeProjectMemory;
    } catch (error) {
      _xlog.warn("[xvibe] project memory load failed", {
        _app_id: input._app_id,
        _env: input._env,
        _error: error_summary(error),
      });
      return undefined;
    }
  }

  static async attachProjectMemoryToRuntimeContext<T extends Record<string, any>>(
    runtime_context: T,
  ): Promise<T> {
    const sanitized_context = { ...runtime_context };
    delete sanitized_context.project_memory;
    delete sanitized_context._project_memory;

    if (
      typeof sanitized_context._app_id !== "string" ||
      sanitized_context._app_id.trim().length === 0 ||
      typeof sanitized_context._env !== "string" ||
      sanitized_context._env.trim().length === 0
    ) {
      return sanitized_context;
    }

    const app_id = sanitized_context._app_id.trim();
    const env = sanitized_context._env.trim();
    const project_memory =
      await RuntimeContextManager.loadProjectMemory({
        _app_id: app_id,
        _env: env,
      });
    const runtime_assets =
      _xu.is_plain_object(sanitized_context._runtime_assets)
        ? sanitized_context._runtime_assets
        : await RuntimeContextManager.collectRuntimeAssets({
          _app_id: app_id,
          _env: env,
        });

    return {
      ...sanitized_context,
      ...(_xu.is_plain_object(runtime_assets)
        ? { _runtime_assets: runtime_assets }
        : {}),
      ...(project_memory
        ? {
            _stage: project_memory._stage,
            _project_memory: project_memory,
          }
        : {}),
    } as T;
  }

  static async collectRuntimeAwarenessContext(
    input: XVibeRuntimeContextInput,
  ): Promise<XVibeJsonObject> {
    const runtime_assets =
      await RuntimeContextManager.collectRuntimeAssets({
        _app_id: input._app_id,
        _env: input._env,
        _runtime_skills: input._runtime_skills,
      });

    _xlog.log("[xvibe] runtime asset awareness", {
      _views_count: runtime_assets._views.length,
      _flows_count: runtime_assets._flows.length,
      _entities_count: runtime_assets._entities.length,
      _modules_count: runtime_assets._modules.length,
    });

    const project_memory =
      await RuntimeContextManager.loadProjectMemory({
        _app_id: input._app_id,
        _env: input._env,
      });

    return {
      _app_id: input._app_id,
      _env: input._env,
      ...(project_memory
        ? {
            _stage: project_memory._stage,
            _project_memory: project_memory,
          }
        : {}),
      _runtime_assets: runtime_assets,

      ...(input._view_id
        ? {
          _view_id: input._view_id
        }
        : {}),

      ...(input._current_view
        ? {
          _current_view: input._current_view
        }
        : {}),

      ...(input._generated_artifacts
        ? {
          _generated_artifacts:
            input._generated_artifacts
        }
        : {})
    };
  }

  static async collectRuntimeAssets(input: {
    _app_id: string;
    _env: string;
    _runtime_skills?: unknown;
  }): Promise<XVibeRuntimeAssets> {
    let views: XVibeRuntimeAssetRef[] = [];
    let flows: XVibeRuntimeAssetRef[] = [];
    let entities: XVibeRuntimeAssetRef[] = [];
    let app: Record<string, any> | undefined;
    let starter: Record<string, any> | undefined;

    try {
      const app_result = unwrap_command_result(
        await _x.execute({
          _module: "server-xvm",
          _op: "get_app",
          _params: {
            _app_id: input._app_id,
            _env: input._env,
            _include_views: false,
            _include_flows: false,
          },
        } as any),
      );

      const runtime_app = runtime_app_from_result(app_result);
      if (runtime_app) {
        app = clone_json_value(runtime_app) as Record<string, any>;
        views = normalize_runtime_asset_ids(runtime_app._view_ids);
        flows = normalize_runtime_asset_ids(runtime_app._flow_ids);
        entities = normalize_runtime_asset_ids(runtime_app._entity_ids);
        const starter_metadata =
          normalize_starter_metadata(runtime_app) ??
          normalize_starter_metadata(runtime_app._meta);
        if (starter_metadata) {
          starter = starter_metadata;
          _xlog.log("[xvibe] runtime starter metadata collected", {
            _app_id: input._app_id,
            _env: input._env,
            _starter_id: starter_metadata._starter_id,
            _adaptation_strategy: starter_metadata._adaptation_strategy,
            _entry_view_id: starter_metadata._entry_view_id,
            _preserve_object_ids: starter_metadata._preserve_object_ids,
            _replaceable_object_ids: starter_metadata._replaceable_object_ids,
            _source: "server-xvm.get_app",
          });
        }
      }
    } catch (error) {
      _xlog.warn("[xvibe] runtime asset collection failed", {
        _app_id: input._app_id,
        _env: input._env,
        _error: error_summary(error),
      });
    }

    const listed_views =
      await list_server_xvm_asset_ids({
        _app_id: input._app_id,
        _env: input._env,
        _op: "list_views",
        _key: "_views",
      });
    const listed_flows =
      await list_server_xvm_asset_ids({
        _app_id: input._app_id,
        _env: input._env,
        _op: "list_flows",
        _key: "_flows",
      });
    const listed_entities =
      await list_server_xvm_asset_ids({
        _app_id: input._app_id,
        _env: input._env,
        _op: "list_entities",
        _key: "_entities",
      });

    const disk_views =
      collect_disk_asset_ids({
        _app_id: input._app_id,
        _env: input._env,
        _folder: "views",
      });
    const disk_flows =
      collect_disk_asset_ids({
        _app_id: input._app_id,
        _env: input._env,
        _folder: "flows",
      });
    const disk_entities =
      collect_disk_asset_ids({
        _app_id: input._app_id,
        _env: input._env,
        _folder: "entities",
      });

    views = merge_runtime_asset_refs(views, listed_views, disk_views);
    flows = merge_runtime_asset_refs(flows, listed_flows, disk_flows);
    entities = merge_runtime_asset_refs(entities, listed_entities, disk_entities);

    _xlog.log("[xvibe] runtime asset discovery refreshed", {
      _app_id: input._app_id,
      _env: input._env,
      _get_app: {
        _views: normalize_runtime_asset_ids(app?._view_ids).length,
        _flows: normalize_runtime_asset_ids(app?._flow_ids).length,
        _entities: normalize_runtime_asset_ids(app?._entity_ids).length,
      },
      _server_xvm_list: {
        _views: listed_views.length,
        _flows: listed_flows.length,
        _entities: listed_entities.length,
      },
      _disk: {
        _views: disk_views.length,
        _flows: disk_flows.length,
        _entities: disk_entities.length,
      },
      _merged: {
        _views: views.length,
        _flows: flows.length,
        _entities: entities.length,
      },
    });

    const assets: XVibeRuntimeAssets = {
      _views: views,
      _flows: flows,
      _entities: entities,
      _modules: collect_generated_module_asset_ids(input._runtime_skills),
      ...(app ? { _app: app } : {}),
      ...(starter ? { _starter: starter } : {}),
    };

    return assets;
  }
}
