<template>
  <splitpanes id="panes" class="default-theme">
    <pane>
      <div class="editor-pane">
        <EditorMenuBar
          :file-name="fileName"
          :has-working-file="hasWorkingFile"
          @new="onNewFile"
          @open="onOpenFile"
          @save="onSaveFile"
          @save-as="onSaveFileAs"
          @print="onPrintFile"
          @file-info="onShowFileInfo"
          @undo="textEditor?.undo()"
          @redo="textEditor?.redo()"
          @copy="textEditor?.copySelection()"
          @paste="textEditor?.pasteFromClipboard()"
          @select-all="textEditor?.selectAll()"
        />
        <TextEditor
          ref="textEditor"
          class="editor-body"
          :editor-debounce-delay="editorDebounceDelay"
          :enable-tabbing-in-editor="enableTabbingInEditor"
          :code-diagnostics="curDiagnostics"
          :completion-index="curCompletionIndex"
          :debug-mode="debugMode"
          :tutorial-mode="tutorialMode"
          :active-renderer-plugin="activePlugin"
          :renderer-names="rendererNames"
          :is-dark="resolvedTheme === 'dark'"
          @update-editorstate="updateEditorState"
          @editor-ready="onEditorReady"
        />
      </div>
    </pane>
    <pane>
      <GraphView
        v-if="!debugMode"
        ref="graphView"
        :cur-dag="curDag as Dag"
        :renderer-component="rendererComponent"
        :is-dark="resolvedTheme === 'dark'"
      />
      <tabs v-else :options="{ useUrlFragment: false }">
        <tab name="Output">
          <GraphView
            ref="graphView"
            :cur-dag="curDag as Dag"
            :renderer-component="rendererComponent"
            :is-dark="resolvedTheme === 'dark'"
          />
        </tab>
        <tab name="AST">
          <TextDumpView title="AST Dump" :content="curAst.debugDumpTree()" />
        </tab>
        <tab name="DAG">
          <TextDumpView title="DAG Dump" :content="curDag.debugDumpDag()" />
        </tab>
        <tab name="Errors">
          <TextDumpView
            title="Error Report"
            :content="curErrorReporter.makeErrorReport(curErrors)"
          />
        </tab>
        <tab name="Autocomplete">
          <TextDumpView
            title="Autocomplete Dump"
            :content="curCompletionIndex.dumpCompletionIndex()"
          />
        </tab>
        <tab name="Imports">
          <TextDumpView title="Import Tree" :content="curImportDump" />
        </tab>
      </tabs>
    </pane>
  </splitpanes>
  <ToolBar
    id="toolbar"
    :tutorial-mode="tutorialMode"
    :class="{ 'toolbar-debug': debugMode }"
    @tutorial-clicked="onTutorialClicked"
    @open-export="showExportPopup = true"
    @open-options="showOptionsPopup = true"
    @copy-source="copySourceToClipboard"
  />
  <ExportOptionsPopup
    v-model:show-export="showExportPopup"
    :supported-export-formats="supportedExportFormats"
    @export-with-options="handleExport"
  />
  <OptionsPopup
    v-model:show-options="showOptionsPopup"
    v-model:enable-tabbing-in-editor="enableTabbingInEditor"
    v-model:debug-mode="debugMode"
    v-model:theme-mode="themeMode"
  />
  <TutorialLevelSelect
    v-model:show-dialog="showTutorialLevelSelect"
    :modules="tutorialModules"
    :highest-completed-index="tutorialHighestCompleted"
    :module-start-indices="tutorialModuleStartIndices"
    :debug-mode="debugMode"
    @select-puzzlet="onSelectPuzzlet"
    @restart-tutorial="onRestartTutorial"
  />
  <FileInfoPopup v-model:show-file-info="showFileInfo" :file-info="fileInfo" />
  <UnsavedChangesDialog
    :show="showUnsavedChangesPrompt"
    :file-name="fileName"
    :has-working-file="hasWorkingFile"
    @save="resolveUnsavedChangesPrompt('save')"
    @discard="resolveUnsavedChangesPrompt('discard')"
    @cancel="resolveUnsavedChangesPrompt('cancel')"
  />
  <v-snackbar v-model="showError" :timeout="5000" color="error">
    {{ errorMessage }}
    <template #actions>
      <v-btn variant="text" @click="showError = false">Close</v-btn>
    </template>
  </v-snackbar>
  <ConfettiEffect ref="confettiEffect" />
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, nextTick } from "vue";
import { ExportFormat } from "@formulavize/renderer-api-formulavize";
import TextEditor from "./components/TextEditor.vue";
import GraphView from "./components/GraphView.vue";
import TextDumpView from "./components/TextDumpView.vue";
import ToolBar from "./components/ToolBar.vue";
import ConfettiEffect from "./components/ConfettiEffect.vue";
import ExportOptionsPopup from "./components/ExportOptionsPopup.vue";
import OptionsPopup from "./components/OptionsPopup.vue";
import EditorMenuBar from "./components/EditorMenuBar.vue";
import FileInfoPopup from "./components/FileInfoPopup.vue";
import UnsavedChangesDialog from "./components/UnsavedChangesDialog.vue";
import { useWorkingFile } from "./composables/useWorkingFile";
import { useUnsavedChanges } from "./composables/useUnsavedChanges";
import { FileInfo } from "./files/fileSystemAccess";
import { printText } from "./printing/printText";
import { Dag } from "@formulavize/compiler-frontend-fiz/dag";
import { OptionsStore } from "./optionsStore";
import { TutorialManager } from "./tutorial/tutorialManager";
import TutorialLevelSelect from "./components/TutorialLevelSelect.vue";
import { defaultCubic } from "./tutorial/defaultExample";
import { useAppTheme } from "./composables/useAppTheme";
import { useCompilation } from "./composables/useCompilation";
import { useRendererRegistry } from "./composables/useRendererRegistry";
import { defaultRendererPlugins } from "./renderers/defaultRenderers";
import { Splitpanes, Pane } from "splitpanes";
import "splitpanes/dist/splitpanes.css";
import "./tabs-component.css";

// Template refs
const textEditor = ref<InstanceType<typeof TextEditor> | null>(null);
const graphView = ref<InstanceType<typeof GraphView> | null>(null);
const confettiEffect = ref<InstanceType<typeof ConfettiEffect> | null>(null);

// Local state
const editorDebounceDelay = 300; // ms
const optionsStore = new OptionsStore();
const debugMode = ref(false);
const enableTabbingInEditor = ref(false);
const showExportPopup = ref(false);
const showOptionsPopup = ref(false);
const tutorialMode = ref(false);
const savedEditorText = ref("");
const tutorialManager = new TutorialManager();
const showTutorialLevelSelect = ref(false);
const tutorialStartIndex = ref<number | null>(null);
const showFileInfo = ref(false);
const fileInfo = ref<FileInfo | null>(null);
const showError = ref(false);
const errorMessage = ref("");

// Composables
const { themeMode, resolvedTheme, applyTheme } = useAppTheme();
const {
  hasWorkingFile,
  fileName,
  newFile,
  openFile,
  saveFile,
  saveFileAs,
  describeFile,
} = useWorkingFile();
const {
  showUnsavedChangesPrompt,
  markEditorClean,
  confirmReplace,
  resolveUnsavedChangesPrompt,
} = useUnsavedChanges();

const {
  curEditorState,
  curAst,
  curDag,
  curErrors,
  curDiagnostics,
  curErrorReporter,
  curCompletionIndex,
  curImportDump,
  updateEditorState,
  repaint,
  copySourceToClipboard,
} = useCompilation(
  () => debugMode.value,
  (compilation) => {
    if (tutorialMode.value) {
      tutorialManager.onCompilation(compilation);
    }
  },
);

const {
  activePlugin,
  rendererComponent,
  rendererNames,
  supportedExportFormats,
} = useRendererRegistry(() => curDag.value as Dag, defaultRendererPlugins);

// Tutorial computed properties
const tutorialModules = computed(() =>
  tutorialManager.getLesson().getModules(),
);
const tutorialHighestCompleted = computed(
  () => tutorialManager.cachedHighestCompleted,
);
const tutorialModuleStartIndices = computed(() =>
  tutorialManager.getLesson().getAllModuleStartIndices(),
);

// Options persistence
function persistOptions() {
  optionsStore.save({
    enableTabbingInEditor: enableTabbingInEditor.value,
    debugMode: debugMode.value,
    themeMode: themeMode.value,
  });
}

watch(enableTabbingInEditor, () => persistOptions());
watch(debugMode, (newVal: boolean) => {
  tutorialManager.setDisableAnimations(newVal);
  repaint();
  persistOptions();
});
watch(resolvedTheme, (newTheme) => applyTheme(newTheme));
watch(themeMode, () => persistOptions());

watch(tutorialMode, (newVal: boolean) => {
  try {
    if (newVal) {
      savedEditorText.value = curEditorState.value.doc.toString();
      if (tutorialStartIndex.value !== null) {
        tutorialManager.startTutorialAt(tutorialStartIndex.value);
        tutorialStartIndex.value = null;
      } else {
        tutorialManager.startTutorialAt(0);
      }
    } else {
      tutorialManager.stopTutorial();
      textEditor.value?.setEditorText(savedEditorText.value);
    }
  } catch (err) {
    console.error("Error toggling tutorial mode:", err);
    tutorialMode.value = false;
  }
});

// Methods
function handleExport(exportOptions: {
  fileName: string;
  fileType: ExportFormat;
  scalingFactor: number;
}) {
  graphView.value?.export(exportOptions);
}

function onTutorialClicked() {
  if (tutorialMode.value) {
    tutorialMode.value = false;
  } else if (debugMode.value || tutorialManager.hasProgress()) {
    showTutorialLevelSelect.value = true;
  } else {
    tutorialMode.value = true;
  }
}

function onSelectPuzzlet(puzzletIndex: number) {
  showTutorialLevelSelect.value = false;
  tutorialStartIndex.value = puzzletIndex;
  tutorialMode.value = true;
}

function onRestartTutorial() {
  showTutorialLevelSelect.value = false;
  tutorialManager.clearProgress();
  tutorialMode.value = true;
}

// A Vite HMR remount of the editor rebuilds it empty. Restore the document the
// app last compiled if neither the draft nor the parent seed put it back.
async function onEditorReady() {
  await nextTick();
  if (!textEditor.value) return;
  if (textEditor.value.getEditorText().length > 0) return;
  const text = curEditorState.value.doc.toString();
  if (text.length === 0) return;
  textEditor.value.setEditorText(text);
}

function getCurrentEditorText(): string {
  return (
    textEditor.value?.getEditorText() ?? curEditorState.value.doc.toString()
  );
}

function reportFileError(error: unknown): void {
  console.error("File operation failed:", error);
  errorMessage.value =
    error instanceof Error ? error.message : "File operation failed.";
  showError.value = true;
}

async function saveCurrentFile(): Promise<boolean> {
  try {
    const contents = getCurrentEditorText();
    const saved = await saveFile(contents);
    if (saved) markEditorClean(contents);
    return saved;
  } catch (error) {
    reportFileError(error);
    return false;
  }
}

async function onNewFile() {
  if (!(await confirmReplace(getCurrentEditorText(), saveCurrentFile))) return;
  textEditor.value?.setEditorText("");
  newFile();
  markEditorClean("");
}

async function onOpenFile() {
  if (!(await confirmReplace(getCurrentEditorText(), saveCurrentFile))) return;
  try {
    const text = await openFile();
    if (text === null) return;
    textEditor.value?.setEditorText(text);
    markEditorClean(text);
  } catch (error) {
    reportFileError(error);
  }
}

async function onSaveFile() {
  await saveCurrentFile();
}

async function onSaveFileAs() {
  try {
    const contents = getCurrentEditorText();
    const saved = await saveFileAs(contents);
    if (saved) markEditorClean(contents);
  } catch (error) {
    reportFileError(error);
  }
}

function onPrintFile() {
  printText(
    getCurrentEditorText(),
    hasWorkingFile.value ? fileName.value : "Untitled",
  );
}

async function onShowFileInfo() {
  try {
    const info = await describeFile();
    if (!info) return;
    fileInfo.value = {
      name: info.name,
      lastModified: info.lastModified,
      size: info.size,
    };
    showFileInfo.value = true;
  } catch (error) {
    reportFileError(error);
  }
}

// Lifecycle
onMounted(() => {
  const savedOptions = optionsStore.load();
  enableTabbingInEditor.value = savedOptions.enableTabbingInEditor;
  debugMode.value = savedOptions.debugMode;
  themeMode.value = savedOptions.themeMode ?? "system";

  applyTheme(resolvedTheme.value);

  tutorialManager.setCallbacks(
    (text: string) => textEditor.value?.setEditorText(text),
    (text: string) => textEditor.value?.setTutorialHeaderText(text),
    (text: string) => textEditor.value?.setExamplesText(text),
    () => {
      tutorialMode.value = false;
    },
    () => {
      confettiEffect.value?.triggerConfetti();
    },
  );
  tutorialManager.setDisableAnimations(debugMode.value);
  textEditor.value?.setEditorText(defaultCubic);
  markEditorClean(defaultCubic);
});
</script>

<style>
html,
body,
#app {
  height: 100%;
  width: 100%;
  margin: 0;
}

:root {
  --fviz-bg: #fff;
  --fviz-bg-secondary: #f5f5f5;
  --fviz-border: #eee;
  --fviz-border-strong: #ddd;
  --fviz-text: #000;
  --fviz-text-muted: #999;
  --fviz-text-hover: #666;
}

html.dark {
  --fviz-bg: #121212;
  --fviz-bg-secondary: #1e1e1e;
  --fviz-border: #333;
  --fviz-border-strong: #444;
  --fviz-text: #e0e0e0;
  --fviz-text-muted: #888;
  --fviz-text-hover: #bbb;
}

html.dark .splitpanes.default-theme .splitpanes__splitter {
  background-color: #333;
}

html.dark .splitpanes.default-theme .splitpanes__splitter:before,
html.dark .splitpanes.default-theme .splitpanes__splitter:after {
  background-color: #888;
}
</style>

<style scoped>
.editor-pane {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-width: 0;
}

.editor-body {
  flex: 1 1 0;
  min-height: 0;
}

#toolbar {
  position: absolute;
  top: 0;
  right: 0;
  z-index: 1;
}

#toolbar.toolbar-debug {
  top: 33px;
}
</style>
