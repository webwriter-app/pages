# Pages build dependencies

Pages uses `@webwriter/build` 2 and bundles `@webwriter/widget` 2 with
`@webwriter/lit` 4. The branching editor uses the SDK’s routing and
rewiring support. The build checks that neither the SDK nor the adapter
is left as a shared import.

The historical build archive in this folder predates support for
`.icon.svg` assets in the published build tool. The current build
resolves all three packages from npm and excludes that archive from
the distribution.
