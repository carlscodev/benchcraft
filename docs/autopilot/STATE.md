# Autopilot State — BENCHCRAFT Fase 1 y ajustes actuales

- Objective: entregar el corte vertical BENCHCRAFT (taller FPS, montaje completo,
  monitor diegético, benchmark térmico e IndexedDB) y la extensión solicitada por
  el usuario: mando PS4, configuración de gráficos persistida, menor exposición
  de pantalla y luz general del taller.
- Status: paused — cierre a petición del usuario.
- Current task: respaldo remoto verificado. Se eliminará local expresa.
- Next action: para retomar, clonar https://github.com/carlscodev/benchcraft y
  revisar `phase-1`. No seguir desarrollando en `/root`.
- Main commit previo: `f3dcac0`.

## Verificación final ejecutada

- `npm run lint` → sin errores.
- `npm run typecheck` → 0 errores.
- `npm test` → 43 passed en 7 archivos unitarios.
- `npm run test:e2e` → 5 passed en 2,3 min: 3 del montaje/POST/persistencia y
  2 del controlador PS4 (inicio, movimiento, órbita, Options, R3, persistencia).
- `npm run build` → 63 módulos. App 196,01 kB; Three 856,66 kB; Rapier en chunk
  lazy. Asset actual en público: `/assets/index-B36kWrVv.js`.
- Preview público en producción: `page=settings`, `quality=low`,
  `roomLight=true`, `controller.connected=true`, consola de errores `[]`.

## Acceptance criteria — Fase 1 completa

- [x] Taller FPS navegable, trabajo en mesa con transición física suave.
- [x] Componentes procedurales compuestos, no sustituciones rectangulares genéricas.
- [x] Panel cautivo, 15 accionamientos de tornillo, socket de todas las piezas,
      pasta térmica y tres cables flexibles Verlet.
- [x] POST/pitidos/LED en monitor físico, arranque real y benchmark.
- [x] Térmica por pasta, RPM, polvo y apagado autónomo.
- [x] Guardado IndexedDB `saveVersion=1` + migración unitaria y reload real.
- [x] HUD mínimo: retícula + una frase de prompt + panel F3.
- [x] Tienda, entrega física, benchmark, entrega pagada y reputación.
- [x] Capturas y tabla real de performance documentados.

## Extensión PS4 y gráficos

- [x] Gamepad API estándar: sticks, cross, square, triangle, circle, gatillos
      R2/L2, R3, Share y Options.
- [x] Cross comienza sin mouse; prompts traducidos a botones de PS4.
- [x] `Options` entra a `AJUSTES` en monitor, no a un menú web overlay.
- [x] Low pixel ratio 0,85 y bloom/SSAO desactivados para hardware lento.
- [x] Exposición ACES 0,88 y brillo de monitor 0,82 por defecto.
- [x] R3 apaga/enciende los tubos del techo, igual que interruptor de pared o L.
- [x] Sensibilidad, inversión de Y, contraste y brillo en el mismo save v1.
- [x] Escritura inmediata de preferencias para evitar carrera debounce→reload.

## Evidencia medida de entorno

- GPU real expuesta en pruebas: `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device
  (Subzero) (0x0000C0DE)), SwiftShader driver)`; software, no hardware dedicado.
- Navegador: Chromium 159.0.8154.6 headless, flags SwiftShader.
- CPU: AMD Ryzen 9 7950X3D, 8 hilos. Viewport 1440×900.
- `docs/PERFORMANCE.md` contiene p50/p95/p99/max reales en low/medium/high.
  No hay garantía de 60 FPS ni relación directa con el hardware del usuario.
- Una prueba en preview público a 390×844 con `hasTouch=true` abre mesa
  correctamente. En Playwright PS4 controlado sintético se comprueba Gamepad
  API, no un mando físico enchufado (ver `UNVERIFIED.md`).

## Fuera de alcance

Las averías, limpieza de polvo, catálogo ampliado y fases siguientes no están
implementadas. La nueva extensión no altera pedidos ni reglas de compatibilidad.


## Parada expresa del usuario

El usuario pidió dejar de desarrollar ("dejalo asi, eliminalo todo pero antes ubelo
a github"). Se interpreta **backup remoto + borrado local del proyecto
benchcraft**, preservando el mejor repositorio de GitHub y los demás proyectos.

`npm run typecheck` y `lint` están limpios. **No se da el workspace siguiente como
terminado:** la prueba de rodadura de la silla no supera su espera latest release.
El archivo de `docs/UNVERIFIED.md` detalla exactamente esa limitación sin presentar
approval ficticio.


## Backup confirmado

- Repo público: https://github.com/carlscodev/benchcraft
- Rama remota default `phase-1` con todos los assets. GitHub CLI auth ok.
- Último snapshot funcional sincronizado de troche archive WIP.
- El test de roll sigue documentado rojo; no se ha falseado unit/e2e gating.
