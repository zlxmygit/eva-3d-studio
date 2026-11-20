# EVA 3D Studio

**EVA 3D Studio** (`https://3d.evaoo.com`) is a pure browser-based 3D product rendering and path-tracing studio, part of the [EVAOO](https://evaoo.com/3d) cross-border marketing & creative toolkit.

## Capabilities

- **100% Client-Side Privacy**: All CAD/3D parsing, OpenCascade WebAssembly tessellation, PBR shading, and GPU path tracing run locally in the browser. Zero model or texture uploads.
- **Format Support**: Import `GLB`, `glTF`, `OBJ`, `STL`, `3MF`, `STEP`, and `IGES`.
- **PBR & Subsurface Materials**: Plastics, brushed/anodised metals, transmissive glass/crystal, ceramics, fabrics, emissives, and subsurface scattering (wax, jade, marble, milk, skin) plus UV/cylindrical label projection.
- **Studio Lighting & Dual Renderers**: Procedural softbox studio presets, custom `.hdr`/`.exr` environment maps, area lights, real-time raster preview, and GPU path tracing with optional denoising and transparent PNG export.

## Development

```bash
npm install
npm run dev
npm run build
```

## License & Attribution

EVA 3D Studio is free software licensed under the **GNU Affero General Public License v3.0 only (`AGPL-3.0-only`)**; see [LICENSE](LICENSE).

Derived from the open-source [Kaamos](https://github.com/AtomiLabSlop/kaamos) project by AtomiLab. Per the upstream project's trademark notice, the `Kaamos` name, wordmark, logo, and bottle artwork have been completely removed and replaced with EVAOO / EVA 3D Studio assets, and the UI has been customized with EVAOO Tech Blue theming and Chinese/English (`?lang=zh|en`) localization.
