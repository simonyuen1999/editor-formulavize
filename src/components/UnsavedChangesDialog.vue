<template>
  <v-dialog
    :model-value="show"
    persistent
    max-width="480px"
    @update:model-value="onDialogVisibilityChange"
  >
    <v-card class="pa-4">
      <v-card-title class="d-flex align-center">
        <v-icon :icon="mdiContentSaveAlertOutline" class="mr-2" />
        <span>Unsaved changes</span>
      </v-card-title>
      <v-card-text>
        <p class="mb-1">{{ message }}</p>
        <p class="unsaved-changes__hint">
          If you don't save, your changes will be lost.
        </p>
      </v-card-text>
      <v-card-actions>
        <v-btn variant="text" @click="$emit('cancel')">Cancel</v-btn>
        <v-spacer />
        <v-btn variant="text" @click="$emit('discard')">Don't Save</v-btn>
        <v-btn color="primary" @click="$emit('save')">Save</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { mdiContentSaveAlertOutline } from "@mdi/js";

const props = defineProps<{
  show: boolean;
  fileName: string;
  hasWorkingFile: boolean;
}>();

const emit = defineEmits<{
  (e: "save"): void;
  (e: "discard"): void;
  (e: "cancel"): void;
}>();

const message = computed(() =>
  props.hasWorkingFile
    ? `Save changes to ${props.fileName} before continuing?`
    : "Save changes to this document before continuing?",
);

function onDialogVisibilityChange(visible: boolean): void {
  if (!visible) emit("cancel");
}
</script>

<style scoped>
.unsaved-changes__hint {
  margin: 0;
  color: var(--fviz-text-muted);
  font-size: 0.875rem;
}
</style>
