# Anatomía 3D · Solo iOS (`.ipa` sin firma para Sideloadly)

Esta carpeta es **totalmente independiente** de la versión de Windows y contiene **todo** lo necesario para compilar la app de iOS (incluido Three.js `0.172.0`, el modelo real **Z-Anatomy de 206 huesos individuales L/R (CC BY-SA 4.0)** y el diccionario anatómico bilingüe ES/GL ya dentro de `Anatomia3D/WebBundle/`).

> **Nota:** Apple solo permite compilar archivos `.ipa` en macOS/Xcode, por eso esta carpeta incluye el flujo automático de **GitHub Actions** para generar el `.ipa` sin firma en la nube gratis, sin necesidad de tener un Mac.

## Cómo obtener tu `.ipa` en 3 pasos

1. Crea un repositorio nuevo en **GitHub** (por ejemplo `Anatomia3D-iOS`).
2. Sube el contenido de **esta carpeta** (`Anatomia3D-iOS/`) a la raíz de ese repositorio (con **GitHub Desktop** o subiendo los archivos).
   - Asegúrate de que se suba también la carpeta oculta `.github/workflows/build-ipa.yml`.
3. Abre la pestaña **Actions** en GitHub:
   - Espera a que termine **Build Unsigned .ipa (Sideloadly)** (unos 3–5 minutos).
   - Descarga el artefacto **`Anatomia3D-unsigned-ipa`**, descomprime el `.zip` y obtendrás **`Anatomia3D-unsigned.ipa`**.
4. Ábrelo con **Sideloadly**, conecta tu iPhone/iPad, introduce tu Apple ID y pulsa **Start**.

## Modelos 3D externos opcionales

Para usar mallas de **Z-Anatomy (CC BY-SA 4.0)** o **BodyParts3D**, coloca `bones.glb` y/o `muscles.glb` (también admite `.obj`) en:
```text
Anatomia3D/WebBundle/models/
```
(Recomendado: menos de 25–40 MB cada uno para carga fluida en iPhone.)
