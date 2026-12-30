<template>
  <div class="editor-menu-bar" role="menubar" aria-label="Editor menu">
    <a
      class="menu-entry"
      role="menuitem"
      href="https://docs.formulavize.com/"
      target="_blank"
      rel="noopener noreferrer"
    >
      Formulavize
    </a>

    <v-menu location="bottom start">
      <template #activator="{ props: activatorProps }">
        <button
          type="button"
          class="menu-entry"
          role="menuitem"
          v-bind="activatorProps"
        >
          File
        </button>
      </template>
      <v-list density="compact">
        <v-list-item role="menuitem" @click="$emit('new')">
          <v-list-item-title>New</v-list-item-title>
        </v-list-item>
        <v-list-item role="menuitem" @click="$emit('open')">
          <v-list-item-title>Open</v-list-item-title>
        </v-list-item>
        <v-list-item role="menuitem" @click="$emit('save')">
          <v-list-item-title>Save</v-list-item-title>
        </v-list-item>
        <v-list-item role="menuitem" @click="$emit('save-as')">
          <v-list-item-title>Save As</v-list-item-title>
        </v-list-item>
        <v-list-item role="menuitem" @click="$emit('print')">
          <v-list-item-title>Print</v-list-item-title>
        </v-list-item>
      </v-list>
    </v-menu>

    <v-menu location="bottom start">
      <template #activator="{ props: activatorProps }">
        <button
          type="button"
          class="menu-entry"
          role="menuitem"
          v-bind="activatorProps"
        >
          Edit
        </button>
      </template>
      <v-list density="compact">
        <v-list-item role="menuitem" @click="$emit('undo')">
          <v-list-item-title>Undo</v-list-item-title>
        </v-list-item>
        <v-list-item role="menuitem" @click="$emit('redo')">
          <v-list-item-title>Redo</v-list-item-title>
        </v-list-item>
        <v-list-item role="menuitem" @click="$emit('copy')">
          <v-list-item-title>Copy</v-list-item-title>
        </v-list-item>
        <v-list-item role="menuitem" @click="$emit('paste')">
          <v-list-item-title>Paste</v-list-item-title>
        </v-list-item>
        <v-list-item role="menuitem" @click="$emit('select-all')">
          <v-list-item-title>Select All</v-list-item-title>
        </v-list-item>
      </v-list>
    </v-menu>

    <span class="menu-spacer" aria-hidden="true" />
    <span class="menu-separator" aria-hidden="true" />

    <button
      v-if="hasWorkingFile"
      type="button"
      class="file-name file-name--interactive"
      role="menuitem"
      :title="fileName"
      @click="$emit('file-info')"
    >
      <v-icon :icon="mdiFileDocumentOutline" size="16" />
      <span class="file-name__text">{{ fileName }}</span>
    </button>
    <span v-else class="file-name">
      <v-icon :icon="mdiFileDocumentOutline" size="16" />
      <span class="file-name__text">{{ fileName }}</span>
    </span>
  </div>
</template>

<script setup lang="ts">
import { mdiFileDocumentOutline } from "@mdi/js";

defineProps<{
  fileName: string;
  hasWorkingFile: boolean;
}>();

defineEmits<{
  (e: "new"): void;
  (e: "open"): void;
  (e: "save"): void;
  (e: "save-as"): void;
  (e: "print"): void;
  (e: "file-info"): void;
  (e: "undo"): void;
  (e: "redo"): void;
  (e: "copy"): void;
  (e: "paste"): void;
  (e: "select-all"): void;
}>();
</script>

<style scoped>
.editor-menu-bar {
  display: flex;
  align-items: center;
  gap: 2px;
  box-sizing: border-box;
  flex: 0 0 auto;
  width: 100%;
  height: 34px;
  padding: 0 6px;
  background: var(--fviz-bg-secondary);
  border-bottom: 1px solid var(--fviz-border);
  color: var(--fviz-text);
  font-size: 13px;
  line-height: 1;
  white-space: nowrap;
  user-select: none;
  overflow: hidden;
  min-width: 0;
}

.file-name {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  max-width: 45%;
  height: 26px;
  padding: 0 6px;
  border: none;
  border-radius: 3px;
  background: transparent;
  color: inherit;
  font: inherit;
}

.file-name__text {
  overflow: hidden;
  text-overflow: ellipsis;
}

.file-name--interactive {
  cursor: pointer;
}

.file-name--interactive:hover {
  background: var(--fviz-border);
}

.menu-spacer {
  flex: 1 1 auto;
  min-width: 0;
}

.menu-separator {
  flex: 0 0 auto;
  width: 1px;
  height: 18px;
  margin: 0 4px;
  background: var(--fviz-border-strong);
}

.menu-entry {
  display: inline-flex;
  align-items: center;
  flex: 0 0 auto;
  height: 26px;
  padding: 0 8px;
  border: none;
  border-radius: 3px;
  background: transparent;
  color: inherit;
  font: inherit;
  text-decoration: none;
  cursor: pointer;
}

.menu-entry:hover {
  background: var(--fviz-border);
}

.menu-entry:focus-visible,
.file-name--interactive:focus-visible {
  outline: 2px solid #33acff;
  outline-offset: -2px;
}
</style>
