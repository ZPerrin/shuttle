// Registers ts-ext-resolver.mjs as a module customization hook via the
// modern module.register() API (stable since Node 20.6). Loaded with
// `node --import ./scripts/ts-ext-resolver-register.mjs ...` so the hook
// is active before scripts/new.mjs's own imports resolve.
import { register } from "node:module";

register("./ts-ext-resolver.mjs", import.meta.url);
