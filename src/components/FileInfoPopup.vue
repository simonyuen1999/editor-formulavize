<template>
  <v-dialog
    :model-value="showFileInfo"
    max-width="520px"
    @update:model-value="$emit('update:showFileInfo', $event)"
  >
    <v-card class="pa-4">
      <v-card-title class="d-flex align-center">
        <v-icon :icon="mdiInformationOutline" class="mr-2" />
        <span>File Information</span>
      </v-card-title>
      <v-card-text v-if="fileInfo">
        <dl class="file-info">
          <dt>File name</dt>
          <dd>{{ fileInfo.name }}</dd>
          <dt>Modified</dt>
          <dd>{{ modified }}</dd>
          <dt>Size</dt>
          <dd>{{ size }}</dd>
        </dl>
      </v-card-text>
      <v-card-actions>
        <v-btn @click="$emit('update:showFileInfo', false)">
          <v-icon :icon="mdiCloseCircleOutline" class="mr-1" />
          <span>Close</span>
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { mdiCloseCircleOutline, mdiInformationOutline } from "@mdi/js";
import { FileInfo, formatFileSize } from "../files/fileSystemAccess";

const props = defineProps<{
  showFileInfo: boolean;
  fileInfo: FileInfo | null;
}>();

defineEmits<{
  (e: "update:showFileInfo", value: boolean): void;
}>();

const modified = computed(() =>
  props.fileInfo ? new Date(props.fileInfo.lastModified).toLocaleString() : "",
);
const size = computed(() =>
  props.fileInfo ? formatFileSize(props.fileInfo.size) : "",
);
</script>

<style scoped>
.file-info {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 6px 16px;
  margin: 0;
}
.file-info dt {
  color: var(--fviz-text-muted);
}
.file-info dd {
  margin: 0;
  min-width: 0;
}
</style>
