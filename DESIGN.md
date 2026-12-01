# BENCHCRAFT — Sistema visual

## Dirección

**Taller de barrio, 2:47 de la madrugada, invierno.** El jugador no es un héroe:
es alguien que sabe lo que hace y lleva seis horas de pie. La escena no busca
espectáculo de ciencia ficción, sino la credibilidad física de un banco de
trabajo real: metal cepillado, polvo en las rejillas, cinta aislante, recibos
clavados con chinchetas.

Tres adjetivos: **preciso, gastado, cálido-contrastado**.

- Preciso: geometría reconocible, tolerancias visibles, tornillos alineados con
  sus taladros, cables que salen de donde deben salir.
- Gastado: nada es nuevo. Hay marcas de uso, etiquetas despegadas, arañazos
  sutiles en el aluminio y polvo acumulado en los rincones.
- Cálido-contrastado: un charco de tungsteno sobre la mesa y una ventana fría de
  azul noche que sólo recorta siluetas. El color no decora: separa zonas de
  trabajo.

## Paleta semántica

| Token | Valor | Uso |
| --- | --- | --- |
| `ink` | `#0b0d0f` | Fondo, sombra profunda, marco de pantalla |
| `graphite` | `#1b1e22` | Chapa de caja, plástico, teclado |
| `steel` | `#8d949c` | Aluminio, tornillos, herramientas |
| `paper` | `#e7dfcc` | Portapapeles, etiquetas, texto físico |
| `tungsten` | `#ffb26b` | Lámpara principal, luz cálida, foco |
| `cold` | `#9db9e6` | Ventana, relleno frío, sombras abiertas |
| `safety` | `#ff6a2b` | Acento de herramienta, avisos, progreso |
| `pcb` | `#17402e` | Placa base (verde oscuro desaturado) |
| `copper` | `#b06c3d` | Heatpipes, pistas, detalles |
| `led` | `#7bf0ff` | LEDs, POST, pantalla viva |
| `ok` | `#79d68a` | Validación, tensión correcta |
| `fault` | `#ff5a4f` | Error de POST, sobrecalentamiento |

La pantalla del monitor usa fósforo ámbar (`#ffb347`) sobre negro cálido
(`#100d09`) con una segunda pasada de scanlines al 4 % de opacidad. El
portapapeles usa papel marfil y tinta azul-negra.

## Tipografía

Todo el texto visible en el mundo se compone en los canvas de textura, no en
DOM. Dos familias:

- **Técnica / BIOS**: pila monoespaciada (`ui-monospace`, `SFMono-Regular`,
  `Consolas`, `Liberation Mono`), versalitas, tracking +0.04em. Tamaños 12–18 px
  en el monitor físico.
- **Rótulo / etiqueta**: pila condensada (`"Arial Narrow"`, `"Liberation Sans
  Narrow"`, `"DejaVu Sans Condensed"`), mayúsculas, tracking +0.12em para
  cabeceras de sección y etiquetas de piezas.

Nada de fuentes externas: el juego debe funcionar sin red.

## Escala y composición

- La mesa está a 74 cm del suelo; el monitor, a 1.18 m del suelo y 62 cm de los
  ojos del jugador en modo mesa.
- La caja del PC ocupa el tercio derecho de la mesa; el monitor, el tercio
  izquierdo; el portapapeles, el centro-izquierda.
- Retícula de 3 px, color `paper` al 55 %; se tiñe de `safety` y crece a 5 px
  sólo cuando hay un interactuable válido.
- Prompt de una línea, monoespaciado 12 px, a 72 px del borde inferior. Sin
  cajas, sin fondos opacos: una sombra de texto de 1 px para legibilidad.
- Panel F3 (sólo depuración): fondo `ink` al 82 %, monoespaciado 11 px, alinea
  a la izquierda, sin bordes redondeados ni tarjetas.

## Materiales PBR

- **Aluminio anodizado**: `metalness 0.86`, `roughness 0.34`, micro-normal
  procedural (ruido fino) para romper el reflejo perfecto.
- **Acero pintado**: `metalness 0.55`, `roughness 0.55`, color `graphite`.
- **PCB**: `metalness 0.1`, `roughness 0.62`, mapa de pistas y serigrafía
  generado por canvas; normal map de trazas a baja amplitud.
- **Vidrio templado**: `MeshPhysicalMaterial`, `transmission 0.92`,
  `roughness 0.06`, `thickness 0.012`, `ior 1.52`, tinte verde muy leve.
- **Cobre**: `metalness 0.95`, `roughness 0.28`, color cálido.
- **Plástico mate**: `metalness 0.02`, `roughness 0.72`.
- **Papel**: `roughness 0.9`, ligera variación de color por canvas.

## Luz

- Lámpara articulada: `SpotLight` cálida 2700 K, ángulo 0.52 rad, penumbra 0.65,
  intensidad 24 W equivalentes, sombra PCF suave 1024². Es la luz que modela.
- Ventana: `RectAreaLight` fría 7200 K + `DirectionalLight` tenue para sombras
  largas. No ilumina la mesa directamente.
- Ambiente: IBL procedural generado con PMREM a partir de una caja de taller
  (ventana fría, techo oscuro, lámpara cálida) — sin HDR externo.
- Exposición ACES Filmic, `toneMappingExposure 1.05`.
- Bloom sólo sobre emisivos (umbral alto + pase de capa emisiva); viñeta al 18 %.
- SSAO opcional; el gobernador lo apaga antes que el bloom.

## Movimiento

- Microinteracciones (hover, retícula, LED): 120–180 ms.
- Transición a modo mesa: 520 ms, `cubic-bezier(0.22, 1, 0.36, 1)`, slerp de
  cuaterniones + lerp de posición.
- Apertura de panel: 700 ms con ligera amortiguación.
- Tornillos: rotación continua acoplada al botón (sin easing artificial).
- Cables: Verlet a 120 Hz subdividido, sin oscilación visible.
- `prefers-reduced-motion`: desactiva la respiración de la retícula y reduce
  transiciones de cámara a 180 ms.

## Voz

- Español de España, seco, técnico, sin humor forzado.
- Prompts en imperativo y en minúsculas de tecla: `[LMB] Atornillar`,
  `[E] Abrir panel`, `[R] Rotar pieza`.
- La BIOS habla como una placa de 2016: mayúsculas, códigos, sin emojis.
- El portapapeles habla como un taller: `ORDEN #A-114`, `CLIENTE`, `PRESUPUESTO`,
  `NO SUBESTIMAR EL CIERRE DEL PANEL`.
