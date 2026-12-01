# Rendimiento — medición real

- **Fecha:** 2026-12-01T20:43:01.254Z
- **GPU:** ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)
- **CPU:** AMD Ryzen 9 7950X3D 16-Core Processor · 8 hilos
- **Navegador:** Chromium 159.0.8154.6 headless · flags --use-angle=swiftshader
- **Viewport:** 1440×900 CSS px · DPR 1
- **Escena:** taller procedural, mesa con caja montada, ventiladores, cables y monitor.

| Escena / calidad | p50 | p95 | p99 | max | FPS p50 | Draw calls | Triángulos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Fase 1 · taller y PC montado · vista FPS · low | 533.3 ms | 1166.6 ms | 1166.6 ms | 1166.6 ms | 1.9 | 1346 | 260.632 |
| Fase 1 · taller y PC montado · vista FPS · medium | 616.6 ms | 1249.9 ms | 1249.9 ms | 1249.9 ms | 1.6 | 1363 | 261.383 |
| Fase 1 · taller y PC montado · vista FPS · high | 749.9 ms | 1599.9 ms | 1599.9 ms | 1599.9 ms | 1.3 | 2038 | 391.736 |
| Gobernador automático desde HIGH tras 12 s · high | 833.3 ms | 1599.9 ms | 1599.9 ms | 1599.9 ms | 1.2 | 2038 | 391.736 |

## Limitaciones

- La GPU de este contenedor es software (SwiftShader), así que estas métricas no representan una GPU integrada ni dedicada real.
- Los frame times se toman de RAF no acotado. La simulación sí limita dt para estabilidad, pero no la medición.
- Cada nivel tiene 1,8 s de warmup para compilar shaders; después se reinicia la ventana y se mide 5 s. La medición automática es continua.
- Draw calls y triángulos se acumulan de todos los pases de render del frame (belleza, transmisión, emisivos, bloom y SSAO cuando corresponda); las sombras se actualizan sólo cuando cambia la escena o cada 750 ms.
- Un objetivo de 60 FPS en GPU integrada o gama media requiere validación adicional en hardware real.

Este documento se genera con `npm run shots` y utiliza `page.evaluate(window.__benchcraft.state())`, sin números estimados. FPS mostrado es 1000/p50.
