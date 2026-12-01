# Rendimiento — medición real

- **Fecha:** 2026-12-01T21:14:00.531Z
- **GPU:** ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)
- **CPU:** AMD Ryzen 9 7950X3D 16-Core Processor · 8 hilos
- **Navegador:** Chromium 159.0.8154.6 headless · flags --use-angle=swiftshader
- **Viewport:** 1440×900 CSS px · DPR 1
- **Escena:** taller procedural, mesa con caja montada, ventiladores, cables y monitor.

| Escena / calidad | p50 | p95 | p99 | max | FPS p50 | Draw calls | Triángulos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Fase 1 · taller y PC montado · vista FPS · low | 416.7 ms | 766.6 ms | 766.6 ms | 766.6 ms | 2.4 | 1366 | 262.420 |
| Fase 1 · taller y PC montado · vista FPS · medium | 583.3 ms | 966.6 ms | 966.6 ms | 966.6 ms | 1.7 | 1388 | 263.439 |
| Fase 1 · taller y PC montado · vista FPS · high | 800.0 ms | 2233.2 ms | 2233.2 ms | 2233.2 ms | 1.3 | 2073 | 394.686 |
| Gobernador automático desde HIGH tras 12 s · high | 833.3 ms | 2133.3 ms | 2233.2 ms | 2233.2 ms | 1.2 | 2073 | 394.686 |

## Limitaciones

- La GPU de este contenedor es software (SwiftShader), así que estas métricas no representan una GPU integrada ni dedicada real.
- Los frame times se toman de RAF no acotado. La simulación sí limita dt para estabilidad, pero no la medición.
- Cada nivel tiene 1,8 s de warmup para compilar shaders; después se reinicia la ventana y se mide 5 s. La medición automática es continua.
- Draw calls y triángulos se acumulan de todos los pases de render del frame (belleza, transmisión, emisivos, bloom y SSAO cuando corresponda); las sombras se actualizan sólo cuando cambia la escena o cada 750 ms.
- Un objetivo de 60 FPS en GPU integrada o gama media requiere validación adicional en hardware real.

Este documento se genera con `npm run shots` y utiliza `page.evaluate(window.__benchcraft.state())`, sin números estimados. FPS mostrado es 1000/p50.
