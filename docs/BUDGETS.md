# Presupuestos y gobernanza visual

## Marco

El objetivo de 60 FPS en GPU integrada o gama media es **objetivo a verificar**
en hardware real, no certificado. El contenedor de CI emula GPU con SwiftShader
y produce valores mucho peores que una GPU real (ver `PERFORMANCE.md`).

## Calidad

| Nivel | Pixel ratio max | Bloom | SSAO | Mapa de sombras | Anisotropy |
| --- | ---: | :---: | :---: | ---: | ---: |
| low | 0.85 | off | off | 512 | 2 |
| medium | 1.00 | on | off | 1024 | 4 |
| high | 1.50 | on | on | 2048 | 8 |

- Arranque en `medium`.
- 2 s con p95 de frame time real > 16,7 ms: baja un escalón.
- 10 s con p95 < 13,4 ms: sube un escalón.
- Cooldown de 3 s tras bajar y 8 s tras subir.
- La ventana se rellena al cambiar de escalón para no oscilar al integrar el
  período en el que se reconstruyen target y shadow map.
- El F3 muestra nivel y métricas. `__benchcraft.setQuality()` para captura y
  `freezeGovernor()` para determinismo analítico.

## Geometría

- Piezas: geometrías compuestas. Fusión de adornos estáticos por material con
  `mergeStaticChildren`, no sacrificando ventiladores ni tornillos animados.
- Instancias: keycaps, pines LGA, aletas del tower, contornos del mobo.
- Cables: 22 puntos Verlet × 3, tubos actualizados a 120 Hz.
- Triángulos de la escena: aproximadamente 200 000–350 000 en la medición de
  referencia, según frustum de cámara y pases activos.
- Draw calls: la cifra del F3 agrega todos los pases del frame, incluida la
  transmisión del vidrio, parte emisiva del bloom, sombras actualizadas y SSAO
  cuando corresponda. Debe leerse junto con la escena y el nivel.
- Texturas sin fetch externo. Canvas generación en init; después sólo reescritura
  del monitor y portapapeles al cambiar su contenido. En reposo no se repinta
  cada frame.

## Restricciones de rendimiento por pase

- Bloom: sólo capa 1 y media resolución. Alternativa al bloom global de pantalla
  entera.
- SSAO: sólo `high`; su coste envía usuarios a niveles `medium`/`low` en hardware
  limitado. No se reescribe el budget para aparentar mejor cifra.
- Transmisión PBR: panel de vidrio con `MeshPhysicalMaterial`, thickness e IOR;
  el coste de transmisión se documenta en draw calls agregadas.
- Sombra: una sola fuente con sombras (lámpara), refresco por evento y cada 750
  ms como mucho. No genera update por órbita de cámara (no cambia la luz).

## Simulación

- El `dt` de simulación se acota para estabilidad (máx. 100 ms).
- La **medición** de frame time no se acota: loop acepta el RAF real y F3/metrics
  usan ese valor, no la versión acotada. Es válido comparar p50/p95/p99 sin
  bañar grandes hitches.
- Térmica integra explícitamente con `dt` acotado a 250 ms para evitar inestabilidad
  numérica en frames largos.
- Save debouncing no empuja escrituras pasadas al inmediato unload/gestos API.

## Tradeoffs aceptados

- El bloom por capa disminuye artefactos de glow para objetos permitidos a costa
  de una escena extra emisora.
- Interacción usa hitboxes mayores que pequeños tornillos reales: la precisión
  milimétrica se da geométricamente y por zoom, no por puntos fijos imposibles de
  clicar.
- Entrega robusto favorito sobre cobertura sintética de "largo catálogo": las
  piezas vendibles a Fase 1 son los cables necesarios al pedido. Catálogo amplio
  y averías se dejan fuera de Fase 1.
