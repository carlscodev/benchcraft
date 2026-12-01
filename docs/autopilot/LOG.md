# Log de BENCHCRAFT (append-only)

## T1 — scaffold, estado y sistema visual
Se creó `/root/benchcraft` como proyecto independiente, con TS estricto
(`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), Vite,
Three, Rapier, Vitest, Playwright y ESLint. `DESIGN.md` define un taller de
noche cálido/frío: materia PBR, parada de tungsteno, retícula mínima y tiempo
de transiciones de cámara. `.env.example` declara ausencia de secretos.

## T2 — núcleo simulado y tests
Se implementaron el grafo de ensamblaje, compatibilidad, tornillos (rotación y
avance por rosca), POST con pitidos y cables, modelo térmico y migración v1.
Vitest cubre el orden de instalación, fuentes sobrecargadas, ausencia de
componentes, pitidos, throttle/apagado, guardados corruptos y migración desde v0.
Primer resultado: `32 passed`. Con test del grafo adicional, `36 passed`.

## T3 — arte procedural
Taller con banco de madera, lamp, monitor físico, portapapeles, teclado, espuma
de piezas, etiquetas, ventana y herramientas. Cada pieza se modela específica:
caja con vidrio y cautivos, placa base verde pcb con pines, disipador de aletas,
RAM con difusor, GPU con ventiladores, M.2, PSU, cables y jeringa. No hay modelos
externos ni placeholders. Audio sintetizado mediante Web Audio estándar.

## T4 — render e interacción
Spot cálido, relleno frío de ventana e IBL procedural con PMREM. Bloom por capa
emisiva, SSAO opcional y banda de viñeta. Governor de calidad con histéresis,
HUD retícula+prompt, gráficas drawer de monitor diegético y clipboard físico.
Control FPS con colisión de banco y `WorkbenchCamera` blend/slerp.

## T5 — bucle de juego completo
Tienda del 24-pin que falta a la orden, compra 18 CR, entrega física en caja,
apertura y pieza en bandeja. Montaje por sockets y subgrupos, 15 tornillos,
pasta de 0.9 s y tres conexiones. Potencia exige CPU/RAM/GPU/EPS/24-pin. La placa
reproduce POST en 3,35 s, pitidos y LED. Segundo arranque a OS. Benchmark 14 s
con carga térmica; entrega paga 460 CR y sube reputación.

## T6 — hallazgos del smoke y debugging sistemático
Se reprodució primero una transformación 500 en Game causada por instrumentación
mal ubicada dentro del constructor de PostFx (localizada por request HTTP).
Luego, un bucle infinito al construir la silueta de edificios de la ventana:
el primer ancho era negativo por `%` con signo, hacía que `x += 0` no avanzara
y bloqueaba la inicialización. Se corrigió con módulo positivo.
Tercero, un POST con `0 GB`: la suma catálogo era correcta (32 GB) pero el
template dividía por 1024 otra vez. Se dejó assert en unit diagnostics.
Tiempo después, el wrapper de pruebas no invocaba la API serializable: se
reemplazó por llamadas explícitas a métodos del DebugApi. Pasaron tres e2e.
Bucle validado: 7914 puntos, 41 °C, panel cerrado, cobro 562 CR, reputación 3,6,
Rapier activo y consola sin errores.

## T7 — medición, optimización y catálogo estático
Se validó que las métricas agregaban sólo el último pase; ahora son totales por
frame y RAF real no acotado. Se fusionó geometría estática por material sin
tocar hitboxes, rotores, montajes ni física. La siguiente suite detectó
incompatibilidad indexada/no indexada y se normalizó, con consola posterior limpia.
Una escena de banco pasó de más de 3000 a 1190 draw calls agregados en la
medición de referencia (belleza, transmisión, emisivos y sombras según el frame).
Los cables además recibieron un canal de gestión y bridas visibles.
Rapier quedó lazy chunk (~4,3 MB) para cargar primero el taller en móviles.

## T8 — preview público y evidencia móvil
Solicitud del usuario: preview público. Se probó LocalTunnel; HTML servido pero
intersticio 511 según User-Agent. Se instaló el oficial `cloudflared` para evitarlo.
Vite devolvió 403 `Blocked request. This host is not allowed`, corregido por una
allowlist de túneles en `vite.config.js` (`trycloudflare.com`, `loca.lt`).
Resultado probado: `https://skating-oriental-tea-kansas.trycloudflare.com/`
carga `ready=true`, los assets de producción y WebGL, y queda en `mode=walk`
al empezar.

Se añadió inspección táctil de mesa (órbita + pellizco) y el encuadre automático
para viewport vertical. La captura táctil inicial recortaba la caja; la segunda
muestra la caja completa a 390×844, DPR 2 y `hasTouch=true`. No se declara
jugabilidad móvil sin ratón/teclado.

## Verificación final
Ejecutados en secuencia contra la versión final:
- `npm run lint`: 0 problemas.
- `npm run typecheck`: 0 errores.
- `npm test`: 36 passed, 6 files, 372 ms.
- `npm run test:e2e`: 3 passed en 1,4 min (mesa, POST, cobro y persistencia).
- `npm run build`: 61 módulos, app 184,66 kB /Three 856,66 kB + physics lazy.
- `npm run shots`: 4 capturas sociales + perf. Metrics en la tabla de PERFORMANCE,
  detectada GPU SwiftShader. No verificada calidad de GPU real.

## Cierre commit phase-1
`git commit -m "feat(fase1): taller FPS procedural, montaje tactil, POST y benchmark"`
→ `8cc0a81`, rama phase-1. La URL pública retestée después de reconstruir con
viewport móvil resulta `mode=bench`, `started=true`, `ready=true`, `errors=[]`.
No se ha configurado remote ni abierto PR: repositorio local, sin force-push.

## Túnel desacoplado del timeout
Se lanzó el definitivo con `nohup` para mantenerlo tras el turno: URL final
`https://skating-oriental-tea-kansas.trycloudflare.com/`. Repetida la prueba
móvil pública completa: HTTP 200, `ready=true`, `started=true`, `mode=bench`,
Rapier 6 cuerpos. PID del shell túnel: 397923. URL temporal sin host garantizado.

## T9 — continuidad solicitada: PS4, ajustes y luz
El usuario pidió compatibilidad con mando PS4, configuración de gráficos para
rendimiento, menos glow de monitor y encender la luz del laboratorio.

Se aplicó `Settings.ts` con defaults + sanitize dentro del save existente, no
nueva versión caótica. `Gamepad.ts` añade input W3C de jugador con deadzone 0,16,
circular, positivos ambos sticks, L2 `0-1` triggers y botones por flanco propio.
Los prompts de respuesta muestran [X]/[□]/[Δ]/[○] si hay controlador conectado.
Options abre settings como más del mundo diegético y Share alterna perf F3.
R3 controla el mismo `roomLight` que interruptor físico del muro+techo o `L`.

`roomLight` crea dos tubos físicos completos y dos `PointLight` sin sombra:
no confunde main lamp de trabajo con iluminación general. `LOW` calibre pixel
ratio 0,85 y desactiva bloom/SSAO; no pusher promesas de 60fps, medidas escritas.
Exposición bajada a 0,88 y screen brightness bajada a 0,82 para partir contenido
más cómodo. Options incluye transform de sensitivity y flip Y. Preferencias se
persisten inmediatamente para evitar background save recién recargada { etape.

Fallos observados en las pruebas y solución:
- Timeouts de rendimiento software oscilaban según executes font term eval random
  video decode. Se sustituyeron waits absolutas por `waitForFunction` en botones,
  yaw, roomLight y lectura directa de IndexedDB, no timestamps dormidos.
- Un registro v1 existente sin ajustes usaba defaults; `migrateSave` ya incluye
  sanitize. Test directo `AFTER RELOAD` validó que prop eej = persisted point.
- `settings:invert` ahora recurre a la misma escritura inmediata de demás cambios.

Validación actual:
- 7 tests settings + 36 base unit = 43 passed.
- 2 pruebas PS4 control + 3 original flow = 5 Playwright passed.
- Reactor público version B36kWrVv: gamepad `connected=true`, options `settings`,
  quality=low, roomLight=true, brillo 0,74, no console-errors. URL túnel:
  https://skating-oriental-tea-kansas.trycloudflare.com/.
