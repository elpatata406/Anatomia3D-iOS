# Modelos 3D externos (`.glb` / `.obj`)

La aplicación **funciona desde el primer momento** con un modelo 3D anatómico base generado de forma procedural (esqueleto y musculatura superficial), cuyas **81 estructuras** coinciden exactamente con [anatomy_es_gl.json](../../data/anatomy_es_gl.json).

Cuando quieras sustituirlo por mallas anatómicas de calidad médica, coloca tus archivos aquí con estos nombres exactos:

- `assets/models/bones.glb` (o `bones.obj`) — Sistema esquelético completo
- `assets/models/muscles.glb` (o `muscles.obj`) — Sistema muscular completo

El motor (`assets/web/js/anatomy-scene.js`) detecta automáticamente los archivos al arrancar en este orden:
1. `./models/bones.glb` / `./models/muscles.glb` *(recomendado)*
2. `./models/bones.obj` / `./models/muscles.obj`
3. Base anatómica procedural integrada (fallback automático si no existe archivo externo o si coinciden menos de 3 mallas).

---

## Fuentes gratuitas con licencia abierta recomendadas

### 1. Z-Anatomy (Recomendado — basado en BodyParts3D + Terminologia Anatomica)
- **Licencia:** Creative Commons Attribution-ShareAlike 4.0 International (**CC BY-SA 4.0**)
- **Descarga:** https://www.z-anatomy.com/ y https://github.com/Z-Anatomy/Models-of-human-anatomy
- **Formato original:** Plantilla de Blender (`.blend`) organizada por sistemas (*Osteology*, *Myology*, etc.) con sufijos laterales `.l` (izquierda) y `.r` (derecha).
- **Cómo exportarlo a `.glb` para esta app:**
  1. Abre el `.blend` de Z-Anatomy en **Blender** (gratuito).
  2. En el Outliner, oculta todo salvo la colección **Osteology / Skeletal system** (huesos).
  3. Selecciona las mallas visibles (`A`) y ve a **File → Export → glTF 2.0 (.glb)**.
     - Activa **Include → Selected Objects**.
     - Mantén el formato **glTF Binary (.glb)**.
     - (Opcional pero recomendado para móvil) Activa compresión/reducción si supera 25 MB (en Blender, modificador *Decimate* al 0.25–0.4 en mallas muy densas).
  4. Guárdalo como `assets/models/bones.glb`.
  5. Repite ocultando huesos y mostrando solo **Myology / Muscular system**, y exporta a `assets/models/muscles.glb`.

### 2. BodyParts3D / Anatomography (DBCLS)
- **Licencia:** Creative Commons Attribution-ShareAlike 2.1 JP (**CC BY-SA 2.1 JP**)
- **Descarga:** https://lifesciencedb.jp/bp3d/
- **Formato:** Mallas `.obj` individuales. Si las agrupas en Blender nombrando cada objeto según los `meshAliases` de `data/anatomy_es_gl.json` (por ejemplo `Femur.l`, `Femur.r`, `Pectoralis major.l`, `Humerus.r`), puedes exportarlas como `bones.glb` o `muscles.glb`.

### 3. Sketchfab (subconjuntos de Z-Anatomy / modelos CC BY)
- Busca colecciones de **Z-Anatomy** (*Osteology*, *Myology*) con descarga `.glb` habilitada y licencia **CC BY** / **CC BY-SA**.

---

## Cómo funciona la detección de nombres de mallas (*mesh matching*)

En `assets/web/js/anatomy-scene.js`:
1. Normaliza el nombre de cada malla (y su nodo padre): pasa a minúsculas, elimina sufijos laterales de Blender (`.l`, `.r`, `.el`, `.er`, `.ol`, `.or`, `_l`, `_r`), números duplicados (`.001`), guiones y signos.
2. Busca coincidencia exacta en `id`, `latin`, `es`, `gl` y todos los `meshAliases` de `data/anatomy_es_gl.json`.
3. Si no hay coincidencia exacta, intenta coincidencia por prefijo (mínimo 5 caracteres) para subpiezas de Z-Anatomy.
4. Detecta automáticamente el lado (**izq./esq.** en `+X` o `.l`, **der.** en `-X` o `.r`).
5. Reescala el modelo a **1,76 m** de altura apoyando los pies en `y = 0`.

> Al colocar nuevos modelos en `assets/models/`, recuerda volver a ejecutar `npm run build:web` / `npm run dist:win` en escritorio o hacer `git push` para regenerar el `.ipa` en GitHub Actions.
> Recuerda incluir atribución CC BY-SA 4.0 si distribuyes binarios con modelos derivados de Z-Anatomy / BodyParts3D.
