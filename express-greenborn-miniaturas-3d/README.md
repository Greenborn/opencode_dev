# @greenborn/express-greenborn-miniaturas-3d

Renderiza un fotograma PNG de un modelo 3D (GLB, GLTF o FBX) desde Node. No depende de Express.

```js
import { renderizarModelo } from '@greenborn/express-greenborn-miniaturas-3d';

const png = await renderizarModelo({
  contenido,                // Buffer
  formato: 'glb',           // 'glb' | 'gltf' | 'fbx'
  recursos,                 // Map<uri, Buffer>, archivos externos de un glTF (opcional)
  lado: 512,                // 16 a 2048
  navegador: { executablePath: '/usr/bin/chromium' },
  timeoutMs: 60000,
  signal,                   // AbortSignal (opcional)
});
```

## Requisitos

- Node 20 o superior.
- Un Chromium instalado: `navegador.executablePath` es obligatorio.
- El sandbox de Chromium tiene que funcionar. Nunca se usa `--no-sandbox`, así que **como root no arranca**
  (`NAVEGADOR_NO_DISPONIBLE`): ejecutarlo en un proceso sin privilegios.
- No necesita GPU: dibuja WebGL por software (SwiftShader).

## Resultado

PNG cuadrado, fondo `#2b3035`, cámara encuadrada sobre el modelo. Con animaciones, la pose al 30 % del primer
clip. Sin mallas, se dibuja el esqueleto.

## Errores (`err.codigo`)

| Código | Cuándo |
|---|---|
| `MODELO_INVALIDO` | Dañado, vacío, mayor a 256 MB o con compresión Draco, Meshopt o KTX2 (no se admiten) |
| `RECURSO_EXTERNO` | Un glTF o GLB referencia un archivo que no está en `recursos` |
| `TIEMPO_AGOTADO` | Superó `timeoutMs` |
| `NAVEGADOR_NO_DISPONIBLE` | Chromium no arranca, no tiene WebGL o falló por causas ajenas al modelo |

Con `signal` cancelada, rechaza con `signal.reason`. Las opciones mal formadas dan `TypeError`.

Las texturas externas de un FBX no se buscan: el modelo se dibuja sin ellas. Las incrustadas se cargan aunque
su nombre no tenga una extensión de imagen (`build.mjs` parcha `FBXLoader` para eso).

## Aislamiento

El modelo se trata como contenido no confiable: un navegador nuevo por llamada, sandbox activo, toda la red
interceptada (solo se sirven la página propia y los bytes entregados), CSP restrictiva y límites de tiempo y
tamaño. No hay un tope estricto de memoria ni una cola: limitar la concurrencia es tarea del consumidor. Al
guardar el PNG conviene recodificarlo.

## Desarrollo

`npm test` compila y prueba. Usa Chromium de `CHROMIUM` (por defecto `/usr/bin/chromium`). Las pruebas con
modelos reales se activan con `MODELOS_PRUEBA=<carpeta con .glb y .fbx>`; solo se leen.
