# BENCHCRAFT — Arquitectura

## Principio

El estado metafísico del PC se conserva en JSON. El render es una proyección
mutable de ese estado: nunca al revés. Tres capas separadas sostienen el corte
vertical.

1. **Simulación y configuración** (TypeScript puro, sin Three —excepto puntos de
   cables—).
2. **Vista procedural** (geometría y `CanvasTexture` generadas en cliente).
3. **Orquestación** (`Game`) con modo FPS/mesa/monitor, input y tiempo real.

## Módulos clave

| Módulo | Responsabilidad |
| --- | --- |
| `player/Gamepad.ts` | Mapeo W3C del DualShock (sticks/triggers/edge buttons), sin driver externo. |
| `save/Settings.ts` | Defaults + sanitización de quality, contraste, brillo, sensitivity, invertible Y y luz. |
| `hardware/Catalog.ts` | Valida `parts.json` y expone piezas de consumo/compatibles. IDs estables. |
| `hardware/BuildState.ts` | `BuildSnapshot`, único estado lógico del grapado. |
| `hardware/AssemblyGraph.ts` | Socket Case → Motherboard → CPU/RAM/M.2/GPU y PSU/cables; chequea padres/categoría e instala sobre snapshot. |
| `hardware/Compatibility.ts` | Reglas puras: formatos, sockets, longitud GPU, pines y presupuesto de potencia. Bloqueos separados de avisos. |
| `hardware/Diagnostics.ts` | POST temporal: standby, LED de depuración, pitidos, secuencia BIOS y handoff a OS. |
| `hardware/Thermal.ts` | `dT/dt = (P - k_cool(T-Tamb)) / C_th`, pasta, flujo de aire no lineal, polvo, throttle y apagado. |
| `hardware/Screws.ts` | `theta += omega dt`, `z = pitch·theta/2π`, par y bloqueo del tope. |
| `hardware/Cables.ts` | Verlet 120 Hz, dos extremos y canal de gestión, datos actualizados en buffers sin reservas por frame. |
| `app/BuildView.ts` | Monta/desmonta geometría y crea hitboxes, anillas guías, screws y viewtools. Conserva estado visual local. |
| `app/Game.ts` | Coordina input, cámara, pedido, tienda, POST, térmica, benchmark, cobro, guardado y calidad. |
| `player/FpsController.ts` | Movimiento, look, WASD, colisiones del banco. |
| `player/WorkbenchCamera.ts` | Modo mesa / monitor / portapapeles; blend de posición y slerp de orientación. |
| `player/Interaction.ts` | Raycast central sólo contra hitboxes generosos. Los adornos no compiten con la interacción. |
| `ui/MonitorOS.ts` | Sistema diegético en canvas 1024×640: pedidos/suministros/POST/térmica/estrés. Hotspots por coordenadas, cursor virtual. |
| `ui/Clipboard.ts` | Hoja física del pedido con checklist actualizado. |
| `render/Lighting.ts` | Luz de lámpara (spot cálido), frío de ventana y relleno, IBL PMREM de escena procedural. Polvo tenue. |
| `render/PostFx.ts` | Render principal, SSAO opcional, bloom por capa emisiva, viñeta y OutputPass. |
| `render/QualityGovernor.ts` | Histéresis 2 s bajada / 10 s subida basada en p95 de frame time real. |
| `audio/SoundSynth.ts` | WebAudio sintetizado: ratchet, torque, POST, relé, ventiladores y ambiente. |
| `save/Migrations.ts` | `saveVersion=1`, saneo completo de build, migración v0 y validación de versiones futuras. |
| `save/Storage.ts` | IndexedDB; nunca lanza al jugador en fase de runtime. |
| `app/Physics.ts` | Rapier decorativo. Cuerpos aislados que no escriben snapshot. |

## Cadena de Render

`RenderPass (belleza) → SSAO ao aditivo opcional → SelectiveBloom → viñeta → OutputPass`

El bloom no es un producto global de umbral. Recorre otra vez sólo la **capa 1**
de la escena (linterna, monitor, ventana, indicadores), la difumina en cuatro
desenfoques separables a media resolución y la suma. El texto de la pantalla y
cualquier punto emisivo son los únicos productores realistas de glow.

Las sombras proceden de la lámpara articulada. `shadowMap.autoUpdate=false`, así
que el mapa se actualiza al cambiar la geometría y, como máximo, a 750 ms por la
animación mecánica en vez de en cada pase. Esto reduce mucho el coste sin cambiar
de posición la fuente.

Materiales PBR generan anisotropía de superficie, PCB, madera, metal, rejillas y
etiquetas: cada uno en `CanvasTexture`. La geometría repetida se fusiona sólo
si es estática y tiene el mismo material/layers (`mergeStaticChildren`); hitboxes,
`InstancedMesh`, fan rotors, montajes y cuerpos físicos no se tocan.

## Estado y fuerte separación

`Game` guarda un `PersistedSave`. `save.build` es también el objeto expuesto por
`AssemblyGraph`. `BuildView` recibe `reset(snapshot, disponibilidad)` que
reconstruye el mundo alineado a ese objeto.

POST y compatibilidad se evalúan exclusivamente sobre snapshot: una pieza en mano
no cuenta como instalada con potencia ni genera un ancla eléctrica mágica. Cuando
el equipo está encendido se bloquean las acciones de instalación/apretado; hay
que apagar antes de cambiar el hardware. La física de tornillos caídos no cuenta
para el checklist: los tornillos de componente sí cuentan y persisten.

## Interacción diegética

En FPS, el punto de mira apunta al banco, monitor o portapapeles y `E` entra al
modo correspondiente. En mesa, un raycast central descubre:

- `take-<part>`: toma la pieza (la lleva a la cámara real).
- `socket-<component>`: apex de instalación y animación hacia montaje.
- `<group>-screw-<i>`: accion por mantener LMB con rotación real del tornillo.
- `power-button`, `open-panel`, `close-panel`, `open-delivery`.

El monitor nunca crea menús DOM excepto el propio portapapeles de arranque y F3
(los dos fuera del HUD normal del juego). Su cursor virtual acumula deltas de
PointerLock y transforma el monitor en un "equipo real" clickeable, no en una
web plana superpuesta.

## Corrección de datos

- Los ID del catálogo configuran piezas, no referencias de mallas compartidas por
  accidente: cada socket guarda su `partId` tipificado.
- Compatibilidad especifica avisos separados de bloqueos.
- El score combina núcleos, RAM, VRAM, capacidad del disipador, pasta térmica y
  comportamiento medio del reloj durante la prueba, además de una penalización
  por temperatura máxima alcanzada.
- La entrega vuelve a evaluar mecánica y orden al pulsar, evitando cobros
  duplicados o un benchmark aprobado con la caja abierta.

## Pruebas

Unitarias (`tests/unit`) sin mocks del algoritmo bajo prueba: topología,
compatibility, POST + pitidos, tornillos, térmica y migración. `npm test` cubre el
fallo recuperado del hiato legacy de memoria con assert específico de 32 GB.
E2E (`tests/e2e`) ejecuta en navegador real con WebGL software: mesa, tienda,
arranque, benchmark, cobro e IndexedDB persistido en recarga.

## Controles y ajustes

`Gamepad.ts` lee el Gamepad API en cada frame y traduce cross, square, triangle,
circle, gatillos L2/R2, dpad, Options, Share y R3 sobre **las mismas acciones**
de `Game` que ratón y teclado. No hay simulación paralela: movers strata/stick,
look, hold-screw y use comparten los mismos métodos y permisos.
`Game.applySettings()` aplica quality al `QualityGovernor`, exposición ACES,
color del material del monitor y la luz general del techo. Como persistencia,
`GameSettings` viaja dentro del save v1 y se sanea en los límites del guardado.
Los botones actúan por flanco, de forma que mantener pulsado Cross no repite una
acción o compra por frame. Los prompts muestran botones PS4 al detectar mando.
La luz general usa dos tubos emisivos con geometría, dos `PointLight` sin sombras
y un interruptor físico de pared, además de `R3` y el propio monitor.
