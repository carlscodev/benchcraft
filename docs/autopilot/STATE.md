# Autopilot State — BENCHCRAFT Fase 1

- Objective: entregar y verificar el corte vertical de Fase 1 de BENCHCRAFT:
  taller 3D FPS, montaje táctil del PC completo, monitor diegético POST/benchmark,
  térmica, guardado IndexedDB, capturas reproducibles y preview público móvil.
- Status: running (pendiente commit final de `phase-1`)
- Current task: T8 — evidencia y cierre en rama `phase-1`.
- Next action: `git add -A && git commit -m "feat(fase1): taller FPS y montaje completo"`.
  El preview público de esta sesión está probado: `https://frederick-employment-carries-themselves.trycloudflare.com/`.
- Last verification:
  - `npm run lint` → salida limpia, 0 problemas.
  - `npm run typecheck` → `tsc --noEmit`, 0 errores.
  - `npm test` → 36 passed en 6 archivos, Vitest.
  - `npm run test:e2e` → 3 passed en 1,4 min, Chromium/SwiftShader.
  - `npm run build` → 61 módulos, Three 856,66 kB, app 184,66 kB,
    chunk lazy de Rapier. Bundle gzip reportado por Vite.
  - Preview público en producción → `ready=true`, `physics=RAPIER 6 cuerpos`,
    `mode=walk` al empezar. Viewport móvil 390x844 + toque → `mode=bench`.

## Acceptance criteria (Fase 1)

- [x] Taller navegable en primera persona con colisión y transición a mesa.
- [x] Componentes compuestos reconocibles: caja, mobo, CPU/pasta/cooler,
      2×RAM, GPU, M.2, PSU, fuente de alimentación, herramientas y cables.
- [x] Panel cautivo, montaje por sockets, 15 accionamientos de tornillo,
      cables Verlet con bridas y botón de power.
- [x] POST/BIOS/pitidos/LED de diagnóstico en el mundo; benchmark y fallo real.
- [x] Modelo térmico con pasta, RPM y polvo; throttle y autoapagado.
- [x] HUD limitado a retícula + prompt de una línea; F3 para métricas.
- [x] Tienda de cable faltante, entrega física en caja, orden cobrable y reputación.
- [x] Guardado IndexedDB `saveVersion=1` con migración unitaria y persistencia e2e.
- [x] Fase 2 explícitamente no iniciada.

## Deliverables verificados

- [x] Árbol de archivos completo en el repositorio.
- [x] Decisiones en `docs/ARCHITECTURE.md` y `docs/BUDGETS.md`.
- [x] Salida real de lint, typecheck, test, test:e2e y build.
- [x] Capturas: taller, caja abierta con cables, POST, benchmark y móvil.
- [x] Tabla `docs/PERFORMANCE.md` con CPU, GPU, navegador y percentiles.
- [x] `docs/UNVERIFIED.md` enumera límites, sin promesas ocultas.
- [x] Preview público en producción con carga real de assets y sesión móvil.

## Plan siguiente

- [x] T1: scaffold, `DESIGN.md`, dependencias y guardas iniciales.
- [x] T2: lógica pura + tests de compatibilidad, POST, tornillos, térmica y migración.
- [x] T3: arte procedural de taller y componentes.
- [x] T4: render PBR/IBL, postfx, quality governor, audio y fps/workbench cam.
- [x] T5: AssemblyGraph, cables, monitor OS, portapapeles, compra e instalación.
- [x] T6: POST con pitidos, benchmark térmico, orden cobrable y guardado.
- [x] T7: optimización, e2e, capturas y preview público productivo.
- [ ] T8: cerrar `phase-1` y registrar hash commit (única tarea pendiente).

## Evidencia medida

- GPU: `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)`.
- Navegador: Chromium 159.0.8154.6 headless con `--use-angle=swiftshader`.
- CPU: AMD Ryzen 9 7950X3D, 8 hilos. Viewport 1440×900.
- `docs/PERFORMANCE.md` contiene los p50/p95/p99/máx reales con warmup
  documentado por calidad. No afirmar 60 FPS: no hay GPU real verificada.
- `docs/screenshots/mobile-preview.png` fue capturado con `hasTouch=true`,
  `isMobile=true`, 390×844, DPR 2 y salida `mode=bench, started=true`.

## Nota de alcance

El preview táctil permite orbitar y pellizcar en la mesa, pero el montaje
completo es de escritorio (PointerLock, WASD y teclas). Esto queda documentado,
no se promete jugabilidad móvil sin teclado/ratón.
