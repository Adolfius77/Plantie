# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `tsrs` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.

## Estilos (SSCSS)

Las escalas globales de tipografía, márgenes, paddings y posiciones se definen
con [SSCSS](https://github.com/sebastianmusial/SSCSS) en `src/styles/settings/`:

- `_breakpoints.scss`: breakpoints en `px` (`$mobile`, `$tablet`, `$desktop`, `$wide`).
- `_dimensions.scss`: escala de `$sscss-dimension`.
- `_fonts.scss`: escala de `$sscss-font-size`.

`src/styles/_core.scss` importa los settings y la librería, y
`src/styles/index.scss` se importa una única vez en `src/main.tsx`.

### Uso

Con `$sscss-dimension-as-class` y `$sscss-font-as-class` en `true` se generan
clases utilitarias que puedes usar directamente en el JSX:

```tsx
<section className="u-padding--medium u-font-size--large">
  <p className="u-margin--top-small">Hola</p>
</section>
```

- `u-font-size--{small|medium|large|xlarge}`
- `u-padding--{name}`, `u-padding--{top|right|bottom|left|v|h}-{name}`
- `u-margin--{name}`, `u-margin--{top|right|bottom|left|v|h}-{name}`
- `u--margin--...` y `u--position--...`: valores negativos
- `u-position--{top|right|bottom|left|v|h}-{name}`

Si prefieres el enfoque `@extend`, pon las opciones `*-as-class` en `false` y
usa los placeholders (`%u-padding--medium`, `%u-font-size--large`) desde tus
archivos `.scss` importando `src/styles/_core.scss` en cada uno.

Los valores de cada escala se resuelven por breakpoint (`$mobile` → `$tablet` →
`$desktop`). Para escalado fluido, añade `'interpolation': true` a una entrada
o activa `$sscss-font-interpolation` / `$sscss-dimension-interpolation`.
