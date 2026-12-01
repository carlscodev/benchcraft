# BENCHCRAFT — Fase 1

Simulador 3D en primera persona de ensamblaje de PC. Taller nocturno procedural,
componentes con geometría compuesta, tornillos táctiles, cables flexibles,
POST/BIOS en un monitor físico, benchmark térmico y pedido entregable.

**Preview de esta sesión:** https://skating-oriental-tea-kansas.trycloudflare.com/
Túnel Cloudflare temporal. En móvil: arrastra para orbitar y pellizca para zoom; el montaje completo usa ratón + teclado.

**Ámbito de esta versión:** sólo Fase 1. No hay refrigeración líquida, consolas,
micro-soldadura, sockets adicionales, diagnóstico oculto de averías ni economía
ramificada (todas son fases posteriores).

## Ejecutar

```bash
npm install
npm run dev          # http://localhost:4180
```

Producción local:

```bash
npm run build
npm run preview
```

Requiere Node.js 20+ y un navegador moderno con WebGL 2. Todo el arte, las
texturas y el audio se generan localmente: no hay modelos, fuentes, músicas ni
assets descargados. Tampoco hay servicios externos ni secretos.

## Jugar

El objetivo es completar la orden **A-114** para Estudio Braulio Vidal:

1. Entra al taller y lee el pedido en el **monitor** o en el **portapapeles**
   físico. La tienda está en el monitor: falta el cable 24-pin.
2. Cómpralo, abre la **caja de entrega física** y cógelo de la bandeja.
3. En la mesa, afloja los tornillos cautivos del panel, abre la caja y monta:
   - placa base con cuatro tornillos;
   - CPU y pasta MX-6;
   - torre con dos tornillos;
   - dos módulos DDR5;
   - SSD M.2 con su tornillo;
   - GPU con tornillo de bracket;
   - fuente con cuatro tornillos;
   - cables 24-pin, EPS y PCIe;
   - cierra el panel y aprieta sus dos tornillos.
4. Pulsa el **botón físico de encendido**. El monitor reproduce el POST, pasos de
   memoria, PCIe y POST OK. Si falla, el LED de placa y los pitidos señalan el
   componente/cable faltante.
5. Ejecuta el **benchmark de estrés**. El estado térmico usa pasta, RPM y polvo;
   el sistema puede entrar en throttle o apagarse solo.
6. Si supera 4.200 puntos manteniéndose a 96 °C o menos y mecánica completa está
   correcta, pulsa **Entregar equipo**. Se cobran 460 CR y sube reputación.

### Controles

| Entrada | Acción |
| --- | --- |
| Ratón | Mirar / cursor virtual dentro del monitor |
| WASD | Caminar |
| `E` | Usar objeto / coger pieza / abrir / cerrar / encender |
| LMB (mantener) | Atornillar o aflojar y aplicar pasta |
| LMB (pulsar) | Instalar/conectar pieza o pulsar en el monitor |
| `R` | Rotar la pieza en mano |
| RMB | Salir del modo mesa, monitor o portapapeles |
| Rueda | Zoom de mesa |
| `L` | Encender/apagar la luz de techo del taller (también interruptor físico) |
| `F3` | Métricas: frame time p50/p95/p99/máx, draw calls, triángulos |
| `M` | Silenciar audio procedural |
| `Esc` | Liberar el cursor del sistema operativo |

El HUD en juego se limita al punto de mira y un prompt de una línea. Pedidos,
tienda, BIOS, benchmark, dinero y reputación viven dentro del mundo.


### Mando PS4

Soporta `Wireless Controller` / DualShock / DualSense con `mapping=standard`.
No requiere ninguna librería ni servicio externo: Web Gamepad API.

| Mando PS4 | Acción |
| --- | --- |
| Stick izquierdo | Moverse |
| Stick derecho | Mirar u orbitar / mover cursor del monitor |
| Cross (X) | Iniciar partida / usar objeto / pulsar en el monitor |
| Square (cuadrado) | Mantener para atornillar / aplicar pasta / colocar |
| Triangle (triángulo o flechas) | Girar la pieza / cambiar pestaña del monitor |
| Circle (círculo) | Volver o salir del foco |
| L2 / R2 | Zoom de la mesa con gatillo analógico |
| R3 | Encender/apagar la luz general del taller |
| Options | Abrir los ajustes en el monitor |
| Share | Panel F3 de métricas |

Cuando hay un mando conectado, los prompts cambian de [LMB]/[E] a los botones PS4.

### Ajustes de imagen y control

Los ajustes son una pantalla más del **monitor físico**, no una interfaz web
superpuesta. Pestaña **AJUSTES**:

- Calidad `AUTO / LOW / MEDIUM / HIGH`. `LOW` baja el pixel ratio a 0,85 y
  desactiva bloom y SSAO; es el modo dirigido para hardware lento.
- Contraste de exposición ACES (taller y luces).
- Brillo independiente del monitor.
- Sensibilidad (0,35–2,0) e inversión de Y para ratón y mando.
- Encendido de los dos tubos del techo. Igual que el interruptor de pared o `R3`.

Las preferencias se persisten dentro del guardado `saveVersion: 1`. Existen
defaults compatibles para partidas anteriores. No prometen 60 FPS en cualquier
dispositivo: usa `F3` o `docs/PERFORMANCE.md` para medir tu GPU concreta.

### Nota móvil

La visualización funciona en navegador WebGL 2 moderno, pero los controles se
diseñaron para **escritorio con ratón, teclado y PointerLock**. No se incluyen
controles táctiles ni modo jugable móvil.

## Verificación

```bash
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run build
npm run shots
```

`npm run test:e2e` abre Chromium con SwiftShader (contenedor sin GPU), entra al
banco, comprueba POST, ausencia de componentes, benchmark, cobro y persistencia
al recargar. `npm run shots` captura el taller, la caja abierta, POST y resultado,
y escribe `docs/PERFORMANCE.md` y `docs/screenshots/perf.json` con métricas del
entorno real detectado.

**La GPU del contenedor de medida es SwiftShader (software).** Las cifras de ese
informe no son una promesa de rendimiento en GPU de gama media: no hay hardware
real aquí para certificar 60 FPS. El objetivo se queda explícitamente sin validar.

## Estado local

Guardado en IndexedDB, `benchcraft/save`, `saveVersion: 1`. Se guarda al cambiar
componentes, al comprar y al entregar, además de al ocultar o cerrar la pestaña.
La migración v0 → v1 está cubierta por tests unitarios y la persistencia real por
Playwright. La física decorativa de tornillos y cajas no escribe en el estado del
PC ni en el guardado.

## Documentación

- `DESIGN.md`: dirección artística, tokens, materiales y movimiento.
- `docs/ARCHITECTURE.md`: módulos, render y grafo de conservación del estado.
- `docs/BUDGETS.md`: presupuestos del gobernador y tradeoffs.
- `docs/PERFORMANCE.md`: medición real y entorno declarado.
- `docs/UNVERIFIED.md`: lista explícita de límites.
- `docs/autopilot/STATE.md` y `LOG.md`: bitácora reproducible de esta construcción.

## API de prueba

En desarrollo se expone `window.__benchcraft` con acciones deterministas para
smoke y Playwright (`assemble`, `power`, `advance`, `runBenchmark`, `deliver`,
`state`). Estas acciones usan los mismos métodos del juego, nunca una simulación
paralela. Los resultados de las capturas son reales, no imágenes compuestas.
