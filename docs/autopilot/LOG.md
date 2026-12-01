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

## T9 — extensión: PS4, preferencias visuales y luz de taller
El usuario pidió mando PS4, gráficos configurables para mejorar FPS, un monitor
menos brillante y una forma de encender el laboratorio.

Implementación:
- `GameSettings` con defaults y sanitize compatible con el saveVersion 1. No se
  altera el modelo de montaje ni las reglas de compatibilidad.
- `GamepadReader` usa Gamepad API estándar, zona muerta 0,16, L2/R2 analógicos y
  detección por flanco, de modo que mantener un botón no repite la acción.
- Cross arranca la partida sin ratón. Options abre AJUSTES en el monitor físico.
  Square mantiene tornillos, triangle gira la pieza, circle vuelve. R3 alterna
  techo. Share abre la métrica F3. `WorkbenchCamera` usó los mismos métodos.
- `LOW` fija pixel ratio 0,85 y desactiva bloom/SSAO. `MEDIUM` usa 1,0.
  Cambiar calidad no equivale a garantizar 60 FPS.
- El contraste base ahora es 0,88 (no 1,10) y la pantalla física 0,82. El
  ajuste se ve al instante en preview y en capturas reales.
- Los tubos emisivos tienen PointLight sin shadow + rocker en pared: igual que
  `L` o `R3` de PS4, todos invocan `toggleRoomLight`.
- Preferencias se escriben al instante dentro del snapshot versionado, sin
  servicios externos ni nube.

Pruebas:
- 7 unit nuevas cubren defaults, límites, detección por flanco, zona muerta y gatillos.
- 2 e2e PS4: arranque con Cross, stick de movimiento, yaw, Workbench/Options
  reload; R3 + light quality brightness persistencia por lectura del store.
- En escenas software lentas se usan condiciones observables en vez de sleeps
  fijos. El warm-up de shaders tampoco representa el rendimiento de una GPU real.

Validación final del conjunto:
- `npm run lint` y `typecheck`: sin errores.
- `npm test`: 43 passed (7 archivos).
- `npm run test:e2e`: 5 passed (2 mando + 3 flujo base).
- `npm run build`: 63 módulos, app 196,01 kB y Three 856,66 kB. Lazy chunk Rapier.
- `npm run shots`: 6 capturas actualizadas y tabla con GPU SwiftShader declarada.

Preview público nuevo `/assets/index-B36kWrVv.js`: settings real en
`quality=low`, luz de techo encendida, contraste 0,76 y brillo 0,74. Mando
`connected=true` y consola sin errores. Commit `f3dcac0`.

## Cierre de T9
Estado actualizado a done en docs/autopilot/STATE.md. La extensión no avanza a
Fase 2. Queda pendiente validar un mando físico y una GPU real, algo que un
entorno sin GPU dedicada no puede certificar.

## Archivo por petición del usuario
El usuario pidió dejar el proyecto tal como está y subirlo a GitHub antes del
borrado local. Se evita seguir ajustando la silla u otras features. Se documentó
explícitamente el último test rojo (roll de la silla) y se sube la versión tal
cual con rama phase-1 y todos los assets. No se le ha añadido false marker de approval.

## Respaldo y cierre local
`gh repo create benchcraft --public ... --push` completó correctamente y
`gh repo edit --default-branch phase-1` coninció hash con HEAD. Original guardado
no requerirá force-push. El siguiente paso es eliminar únicamente `/root/benchcraft`.
