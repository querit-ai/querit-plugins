import { definePlugin, runWorker } from "@paperclipai/plugin-sdk";

// Paperclip handles discovery, credentials and calls for mcp_remote.
const plugin = definePlugin({ async setup() {} });
export default plugin;
runWorker(plugin, import.meta.url);
