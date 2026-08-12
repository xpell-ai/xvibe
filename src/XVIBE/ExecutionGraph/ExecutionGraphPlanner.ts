import { _xlog, _xu } from "@xpell/core";
import { ArtifactResolver } from "../Artifact/ArtifactResolver.js";
import {
  CapabilityRegistry,
  type ExecutionCapabilityDefinition,
  type ExecutionGraphArtifactType,
} from "./CapabilityRegistry.js";
import {
  ExecutionRecipeLoader,
  substituteExecutionRecipeTemplate,
  type ExecutionRecipeArtifact,
} from "./ExecutionRecipes.js";
import {
  executionGraphFieldId,
  normalizeExecutionGraphFields,
  type ExecutionGraphFieldDescriptor,
} from "./ExecutionGraphFields.js";
export type { ExecutionGraphArtifactType } from "./CapabilityRegistry.js";
export {
  executionGraphFieldId,
  normalizeExecutionGraphFields,
  type ExecutionGraphFieldDescriptor,
} from "./ExecutionGraphFields.js";

export type ExecutionGraphNode = {
  _id: string;
  _artifact_type: ExecutionGraphArtifactType;
  _artifact_id: string;
  _exists: boolean;
  _required: boolean;
  _depends_on: string[];
  _fields?: ExecutionGraphFieldDescriptor[];
  _children?: ExecutionGraphNode[];
};

export type ExecutionGraphPlan = {
  _nodes: ExecutionGraphNode[];
  _summary: {
    _total: number;
    _existing: number;
    _missing: number;
  };
};

type MaterializedExecutionRecipeArtifact = {
  _recipe_artifact: ExecutionRecipeArtifact;
  _capability: ExecutionCapabilityDefinition;
  _artifact_id: string;
  _node_id: string;
  _children: MaterializedExecutionRecipeArtifact[];
};

function normalize_entity_id(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "_")
    .replace(/_+/gu, "_")
    .replace(/^_+|_+$/gu, "");
}

function materialize_recipe_artifact(
  artifact: ExecutionRecipeArtifact,
  entity_name: string,
  capability_registry: CapabilityRegistry,
): MaterializedExecutionRecipeArtifact {
  const capability = capability_registry.requireCapability(
    artifact._capability,
  );
  const artifact_id = substituteExecutionRecipeTemplate(
    artifact._artifact_id_template,
    { _entity_name: entity_name },
  );

  return {
    _recipe_artifact: artifact,
    _capability: capability,
    _artifact_id: artifact_id,
    _node_id: `${capability._artifact_type}:${artifact_id}`,
    _children: (artifact._children ?? []).map((child) =>
      materialize_recipe_artifact(child, entity_name, capability_registry),
    ),
  };
}

function collect_materialized_artifacts(
  artifacts: MaterializedExecutionRecipeArtifact[],
  collected: MaterializedExecutionRecipeArtifact[] = [],
): MaterializedExecutionRecipeArtifact[] {
  for (const artifact of artifacts) {
    collected.push(artifact);
    collect_materialized_artifacts(artifact._children, collected);
  }

  return collected;
}

function collect_graph_nodes(
  nodes: ExecutionGraphNode[],
  collected: ExecutionGraphNode[] = [],
): ExecutionGraphNode[] {
  for (const node of nodes) {
    collected.push(node);
    collect_graph_nodes(node._children ?? [], collected);
  }

  return collected;
}

function find_xui_node(
  value: unknown,
  predicate: (node: Record<string, any>) => boolean,
): Record<string, any> | undefined {
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = find_xui_node(item, predicate);
      if (found) return found;
    }
    return undefined;
  }
  if (!_xu.is_plain_object(value)) return undefined;
  const node = value as Record<string, any>;
  if (predicate(node)) return node;
  return find_xui_node(node._children, predicate);
}

export class ExecutionGraphPlanner {
  private readonly artifact_resolver: ArtifactResolver;
  private readonly recipe_loader: ExecutionRecipeLoader;
  private readonly capability_registry: CapabilityRegistry;

  constructor(
    artifact_resolver = new ArtifactResolver(),
    recipe_loader = new ExecutionRecipeLoader(),
    capability_registry = new CapabilityRegistry(),
  ) {
    this.artifact_resolver = artifact_resolver;
    this.recipe_loader = recipe_loader;
    this.capability_registry = capability_registry;
  }

  private async entityNodeExists(input: {
    _app_id: string;
    _env: string;
    _entity_id: string;
    _fields: ExecutionGraphFieldDescriptor[];
  }): Promise<boolean> {
    const exists = await this.artifact_resolver.entityExists(
      input._app_id,
      input._env,
      input._entity_id,
    );
    if (!exists) return false;

    const entity = await this.artifact_resolver.getEntity(
      input._app_id,
      input._env,
      input._entity_id,
    );
    if (!_xu.is_plain_object(entity) || !_xu.is_plain_object(entity._schema)) {
      return false;
    }
    if (normalize_entity_id(entity._id) !== input._entity_id) {
      return false;
    }

    if (input._fields.length === 0) return true;

    const schema = entity._schema as Record<string, any>;
    return input._fields.every((field) => {
      const descriptor = schema[executionGraphFieldId(field)];
      return _xu.is_plain_object(descriptor) &&
        descriptor._type === field._type &&
        (field._required === undefined ||
          descriptor._required === field._required) &&
        (!Object.prototype.hasOwnProperty.call(field, "_default") ||
          JSON.stringify(descriptor._default) === JSON.stringify(field._default)) &&
        (!field._options ||
          JSON.stringify(descriptor._options) === JSON.stringify(field._options));
    });
  }

  private async viewNodeExists(input: {
    _app_id: string;
    _env: string;
    _artifact_type: ExecutionGraphArtifactType;
    _artifact_id: string;
    _entity_name: string;
    _fields: ExecutionGraphFieldDescriptor[];
  }): Promise<boolean> {
    const exists = await this.artifact_resolver.viewExists(
      input._app_id,
      input._env,
      input._artifact_id,
    );
    if (!exists) return false;
    if (input._fields.length === 0) return true;

    const view = await this.artifact_resolver.getView(
      input._app_id,
      input._env,
      input._artifact_id,
    );
    if (!_xu.is_plain_object(view)) return false;

    if (input._artifact_type === "form") {
      return input._fields.every((field) =>
        Boolean(find_xui_node(view, (node) =>
          node._field === executionGraphFieldId(field) ||
          node._id === `${input._artifact_id}-field-${executionGraphFieldId(field)}` ||
          (_xu.is_plain_object(node._control) && node._control._name === executionGraphFieldId(field))
        ))
      );
    }

    if (input._artifact_type === "table") {
      const table = find_xui_node(view, (node) =>
        node._id === `${input._artifact_id}-table` ||
        (node._type === "table" && node._entity === input._entity_name)
      );
      if (!_xu.is_plain_object(table) || !Array.isArray(table._columns)) {
        return false;
      }
      const actual = table._columns
        .filter((column: unknown) =>
          _xu.is_plain_object(column) && column._key !== "_actions"
        )
        .map((column: Record<string, any>) => column._key);
      const expected = input._fields.map((field) => executionGraphFieldId(field));
      return JSON.stringify(actual) === JSON.stringify(expected);
    }

    return true;
  }

  async planCrud(input: {
    _app_id: string;
    _env: string;
    _entity_name: string;
    _fields?: unknown;
  }): Promise<ExecutionGraphPlan> {
    const entity_name = normalize_entity_id(input._entity_name);
    if (!entity_name) {
      throw new Error("ExecutionGraphPlanner requires a valid entity name");
    }
    const fields = normalizeExecutionGraphFields(input._fields);

    const recipe = this.recipe_loader.loadRecipe("crud");
    const materialized_artifacts = recipe._artifacts.map((artifact) =>
      materialize_recipe_artifact(
        artifact,
        entity_name,
        this.capability_registry,
      ),
    );
    const all_materialized_artifacts =
      collect_materialized_artifacts(materialized_artifacts);
    const node_id_by_capability = new Map(
      all_materialized_artifacts.map((artifact) => [
        artifact._recipe_artifact._capability,
        artifact._node_id,
      ]),
    );

    const build_node = async (
      artifact: MaterializedExecutionRecipeArtifact,
    ): Promise<ExecutionGraphNode> => {
      const children: ExecutionGraphNode[] = [];
      for (const child of artifact._children) {
        children.push(await build_node(child));
      }
      const node_fields =
        artifact._recipe_artifact._capability === "entity" && fields.length > 0
          ? fields
          : undefined;
      if (artifact._recipe_artifact._capability === "entity") {
        _xlog.log("[xvibe] graph node fields", {
          _node_id: artifact._node_id,
          _artifact_type: artifact._capability._artifact_type,
          _artifact_id: artifact._artifact_id,
          _fields: node_fields ?? [],
        });
      }

      const exists =
        artifact._recipe_artifact._capability === "entity"
          ? await this.entityNodeExists({
            _app_id: input._app_id,
            _env: input._env,
            _entity_id: artifact._artifact_id,
            _fields: fields,
          })
          : artifact._capability._artifact_type === "form" ||
              artifact._capability._artifact_type === "table"
            ? await this.viewNodeExists({
              _app_id: input._app_id,
              _env: input._env,
              _artifact_type: artifact._capability._artifact_type,
              _artifact_id: artifact._artifact_id,
              _entity_name: entity_name,
              _fields: fields,
            })
          : await this.capability_registry.artifactExists({
            _app_id: input._app_id,
            _env: input._env,
            _capability: artifact._recipe_artifact._capability,
            _artifact_resolver: this.artifact_resolver,
            _artifact_id: artifact._artifact_id,
          });

      return {
        _id: artifact._node_id,
        _artifact_type: artifact._capability._artifact_type,
        _artifact_id: artifact._artifact_id,
        _exists: exists,
        _required: artifact._recipe_artifact._required,
        _depends_on: artifact._recipe_artifact._depends_on.map(
          (capability) => {
            const dependency_node_id = node_id_by_capability.get(capability);
            if (!dependency_node_id) {
              throw new Error(
                `Execution recipe dependency not found: ${capability}`,
              );
            }

            return dependency_node_id;
          },
        ),
        ...(node_fields ? { _fields: node_fields } : {}),
        ...(children.length > 0 ? { _children: children } : {}),
      };
    };

    const nodes: ExecutionGraphNode[] = [];
    for (const artifact of materialized_artifacts) {
      nodes.push(await build_node(artifact));
    }

    const all_nodes = collect_graph_nodes(nodes);
    const existing = all_nodes.filter((node) => node._exists).length;
    const graph = {
      _nodes: nodes,
      _summary: {
        _total: all_nodes.length,
        _existing: existing,
        _missing: all_nodes.length - existing,
      },
    };

    _xlog.log("[xvibe] execution graph planned", {
      _graph_type: "crud",
      _entity_name: entity_name,
      _total: graph._summary._total,
      _existing: graph._summary._existing,
      _missing: graph._summary._missing,
    });

    return graph;
  }
}
