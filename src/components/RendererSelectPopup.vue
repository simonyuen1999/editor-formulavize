<template>
  <v-dialog
    :model-value="showRendererSelect"
    persistent
    max-width="480px"
    @update:model-value="$emit('update:showRendererSelect', $event)"
  >
    <v-card class="pa-4">
      <v-card-title class="d-flex align-center">
        <v-icon :icon="mdiViewDashboardOutline" class="mr-2" />
        <span>Select Renderer</span>
      </v-card-title>
      <v-card-text>
        <p class="text-body-2 text-medium-emphasis mb-3">
          Choose which renderer displays the current recipe. This overrides the
          recipe's renderer directive for this session.
        </p>
        <v-radio-group v-model="selectedRenderer" hide-details>
          <v-radio
            v-for="plugin in rendererPlugins"
            :key="plugin.name"
            :label="rendererLabel(plugin)"
            :value="plugin.name"
          />
        </v-radio-group>
      </v-card-text>
      <v-card-actions>
        <v-btn @click="cancel">
          <v-icon :icon="mdiCloseCircleOutline" class="mr-1" />
          <span>Cancel</span>
        </v-btn>
        <v-spacer />
        <v-btn :disabled="!selectedRenderer" @click="confirm">
          <v-icon :icon="mdiCheckCircleOutline" class="mr-1" />
          <span>Confirm</span>
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script lang="ts">
import { defineComponent, PropType } from "vue";
import { RendererPlugin } from "@formulavize/renderer-api-formulavize";
import {
  mdiCheckCircleOutline,
  mdiCloseCircleOutline,
  mdiViewDashboardOutline,
} from "@mdi/js";

export default defineComponent({
  name: "RendererSelectPopup",
  props: {
    showRendererSelect: {
      type: Boolean,
      required: true,
    },
    rendererPlugins: {
      type: Array as PropType<readonly RendererPlugin[]>,
      required: true,
    },
    activeRendererName: {
      type: String,
      default: "",
    },
  },
  emits: ["update:showRendererSelect", "renderer-selected"],
  setup() {
    return {
      mdiCheckCircleOutline,
      mdiCloseCircleOutline,
      mdiViewDashboardOutline,
    };
  },
  data() {
    return {
      selectedRenderer: "",
    };
  },
  watch: {
    showRendererSelect: {
      immediate: true,
      handler(show: boolean) {
        // Start each opening from the renderer that is currently visible, so
        // an earlier cancelled choice does not linger into the next opening.
        if (show) this.selectedRenderer = this.activeRendererName;
      },
    },
  },
  methods: {
    rendererLabel(plugin: RendererPlugin): string {
      return `${plugin.displayName} (^${plugin.name})`;
    },
    cancel(): void {
      this.$emit("update:showRendererSelect", false);
    },
    confirm(): void {
      if (!this.selectedRenderer) return;
      this.$emit("renderer-selected", this.selectedRenderer);
      this.$emit("update:showRendererSelect", false);
    },
  },
});
</script>
