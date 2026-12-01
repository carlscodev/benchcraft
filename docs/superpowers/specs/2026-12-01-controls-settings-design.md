# Controles y ajustes — continuación Fase 1

## Objetivo
Permitir jugar con mando PS4 y adaptar presentación a hardware limitado sin romper
la regla diegética. La propuesta "mejores todo" se limita a los tres puntos
concretos: rendimiento ajustable, exposición menos agresiva y luz de taller.

## Decisiones (autopilot, no delegadas al usuario)
- Ajustes dentro del monitor (`MonitorPage='settings'`), no un DOM overlay extra.
- `GameSettings` persiste como campo compatible dentro de saveVersion 1; v1 sin
  ajustes recibe defaults, no se cambia la versión.
- Mando PS4 vía Gamepad API estándar: sticks, cross, square, triangle, circle,
  gatillos, dpad, options y R3. Cross también arranca la partida.
- Contraste = `toneMappingExposure`; brillo de pantalla = color de material del
  monitor (pantalla y mundo se ajustan por separado).
- `low` adopta pixel ratio 0,85 y desactiva bloom+SSAO. No se garantiza 60 FPS,
  medir de nuevo en el equipo objetivo.
- La luz de cuarto es independiente de la lámpara: interruptor físico y dos tubos
  de techo con componente emisivo + dos sources no-shadow. `R3` opcional.
- No se cambia el montaje, orders ni compatibilidad: éstas son mejoras de entrada
  y presentación, nunca Fase 2.

## Alternativas descartadas
- Menú fullscreen DOM: violaría la interfaz diegética.
- `localStorage` tosco para settings: pierde coherencia con el guardado versionado.
- Subir emisividad global / apagar lámpara: confunde exposición con luz principal.

## Aceptación
- Sensibilidad e inversión efectivas; fps independiente de sticks.
- Botones edge-triggered: no compra/toggles repetidos por mantener.
- Settings persisten al recargar, parchea sobre v1 existente.
- Low calcula pixel ratio 0,85; matriz BLOOM SSAO desactivado.
- Switch rocker+LED físicos corresponden al valor de roomLight e intensidad techo.
- E2E con gamepad controlado en pruebas sintéticas y test baseline PS4.
