// Loader hook that lets `npm run new` execute the scaffold kit's .ts
// sources directly, no build step. Node 24's type-stripping handles a
// single extensionless-in-source-but-.ts-on-disk import fine, but the
// kit's *own* relative imports (`./anchors`, `../build/devEndpointKit`,
// etc.) are written without extensions — exactly how they'd look in a
// bundler-resolved project. Node's own resolver won't try ".ts" for a
// bare relative specifier, so those inner resolutions fail even though
// the entry point loads. This hook is the fix: when the default resolver
// can't find a relative specifier, retry once with ".ts" appended before
// giving up. It exists solely to unblock this scaffold-kit import graph
// without a build step; it is not a general TS resolver.
export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (error) {
    const isRelative = specifier.startsWith("./") || specifier.startsWith("../");
    const looksExtensionless = !/\.[a-zA-Z0-9]+$/.test(specifier);
    if (error?.code === "ERR_MODULE_NOT_FOUND" && isRelative && looksExtensionless) {
      return nextResolve(`${specifier}.ts`, context);
    }
    throw error;
  }
}
