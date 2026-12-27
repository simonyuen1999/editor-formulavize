import { shallowRef, computed, markRaw, ref } from "vue";
import { Dag } from "@formulavize/compiler-frontend-fiz/dag";
import {
  ExportFormat,
  RendererComponent,
  RendererPlugin,
  RendererRegistry,
} from "@formulavize/renderer-api-formulavize";

/**
 * Resolves which renderer draws the dag from the dag itself.
 *
 * A recipe selects its renderer with a '^<rendererName>{ }' directive; see
 * RendererRegistry.resolveFor for how a name is matched and what happens when
 * a recipe names several. This composable adds nothing but Vue reactivity on
 * top of that resolution. A user can additionally pick a renderer in the UI,
 * which overrides the recipe's choice for this session until cleared.
 */
export function useRendererRegistry(
  getDag: () => Dag,
  plugins: readonly RendererPlugin[],
) {
  // markRaw keeps Vue from walking into renderer components and their
  // completion tables, which are plain data the app only ever reads.
  const registeredPlugins = shallowRef<readonly RendererPlugin[]>(
    plugins.map((plugin) => markRaw(plugin)),
  );

  const registry = computed(
    () => new RendererRegistry(registeredPlugins.value),
  );

  function registerRenderer(plugin: RendererPlugin): void {
    registeredPlugins.value = [...registeredPlugins.value, markRaw(plugin)];
  }

  // A choice made through the renderer picker. Undefined means "follow the
  // recipe"; keeping the two concepts separate lets the dialog override a
  // directive without rewriting the user's source.
  const rendererOverrideName = ref<string | undefined>(undefined);

  const recipeSelectedPlugin = computed<RendererPlugin | undefined>(() =>
    registry.value.resolveFor(getDag()),
  );

  const activePlugin = computed<RendererPlugin | undefined>(() => {
    const override = rendererOverrideName.value;
    if (override !== undefined) {
      const overriddenPlugin = registry.value.get(override);
      if (overriddenPlugin !== undefined) return overriddenPlugin;
    }
    return recipeSelectedPlugin.value;
  });

  const activeRendererName = computed<string>(
    () => activePlugin.value?.name ?? "",
  );

  const rendererComponent = computed<RendererComponent | undefined>(
    () => activePlugin.value?.component,
  );

  const supportedExportFormats = computed<readonly ExportFormat[]>(
    () =>
      activePlugin.value?.supportedExportFormats ?? Object.values(ExportFormat),
  );

  // Names the editor offers after a '^'.
  const rendererNames = computed<string[]>(() => registry.value.names());

  // Everything the renderer picker can offer, in registration order.
  const rendererPlugins = computed<readonly RendererPlugin[]>(() =>
    registry.value.list(),
  );

  /**
   * Make a registered renderer active independently of the recipe's renderer
   * directives. Pass undefined to return to recipe-driven selection.
   */
  function selectRenderer(name: string | undefined): void {
    rendererOverrideName.value =
      name !== undefined && registry.value.has(name) ? name : undefined;
  }

  return {
    activePlugin,
    activeRendererName,
    rendererComponent,
    supportedExportFormats,
    rendererNames,
    rendererPlugins,
    registerRenderer,
    selectRenderer,
  };
}
