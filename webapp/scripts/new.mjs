// The terminal mouth of the scaffold kit (the dev endpoint is the other).
// Node 24 type-stripping lets this import the kit's .ts directly, but the
// kit's own extensionless relative imports need the ts-ext-resolver hook
// (registered via `node --import ./scripts/ts-ext-resolver-register.mjs`)
// to resolve — see that file for why.
//   npm run new -- deck "Field Notes" --template blank --brief "why it exists"
//   npm run new -- slide field-notes "Second Take" --template test-bench
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  executeScaffold,
  resolveScaffoldRequest,
} from "../src/scaffold/scaffoldFs.ts";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    template: { type: "string", default: "blank" },
    brief: { type: "string" },
  },
});

const [kind, ...rest] = positionals;
const usage =
  'usage: npm run new -- deck "<name>" [--template blank|test-bench|diagram] [--brief "..."]\n' +
  '       npm run new -- slide <deck-id> "<name>" [--template ...] [--brief "..."]';

if (kind !== "deck" && kind !== "slide") {
  console.error(usage);
  process.exit(1);
}

const decksRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "decks");
const body =
  kind === "deck"
    ? { kind, name: rest[0], template: values.template, brief: values.brief }
    : { kind, deckId: rest[0], name: rest[1], template: values.template, brief: values.brief };

if (typeof body.name !== "string") {
  console.error(usage);
  process.exit(1);
}

const resolved = resolveScaffoldRequest(decksRoot, body);

if ("error" in resolved) {
  console.error(`scaffold refused: ${resolved.error.reason}`);
  process.exit(1);
}

await executeScaffold(resolved);
console.log(`stamped ${resolved.slideId} (deck ${resolved.deckId})`);
for (const write of resolved.writes) {
  console.log(`  ${path.relative(process.cwd(), write.file)}`);
}
