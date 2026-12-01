# Controls + settings implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task.

**Goal:** añadir control PS4 y ajustes de gráficos/sensibilidad persistentes con
luz de taller, sin UI web superpuesta.

**Architecture:** `Game.applySettings` conecta preferencias persistidas con el
motor. `GamepadReader` traduce del estándar W3C a acciones existentes de `Game`.

**Tech Stack:** TypeScript estricto, Three.js, `CanvasTexture`, Gamepad API,
Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-01-controls-settings-design.md`

## Global Constraints

- HUD sólo retícula/prompt y F3, sin DOM overlay de opciones.
- `saveVersion` permanece compatible v1 y sanea los nuevos campos.
- No cambiar compatibilidad, montaje ni pedidos.
- Validar navegación real con WebGL y un Gamepad estándar controlado por el test.

## Review Focus

- [x] Zone muerta por debajo de 0,16 no introduce deriva.
- [x] Mantener presionado Cross no repite acciones; sólo el flanco dispara.
- [x] Valores fuera de rango de brillo y sensibilidad quedan acotados.
- [x] Guardado v1 anterior recibe el mismo conjunto de defaults.
- [x] Cambio de quality manual no oscila contra governor; `low` usa 0,85 DPR.
- [x] Techo/rocker siguen estados coherentes tras recargar.

## Components

1. `src/save/Settings.ts`: `GameSettings`, `DEFAULT_SETTINGS`, `sanitizeSettings`.
2. `src/player/Gamepad.ts`: `applyDeadzone`, `readStandardPad`, `GamepadReader`.
3. `src/ui/MonitorOS.ts`: `MonitorPage=settings` y acciones de todos los sliders.
4. `src/render/Lighting.ts`: dos tubos + sources sin sombra y `setRoomLight`.
5. `src/art/Workshop.ts`: interruptor con rocker LED + hitbox `toggle-room-light`.
6. `src/app/Game.ts`: `applySettings`, gamepad mapping, presentación del estado.

## Tasks

- [x] T1: test rojo por módulos faltantes de defaults, sanitize y mapping.
- [x] T2: 7 unit tests pasa guardados v1, deadzone, gatillos y flanco estándar.
- [x] T3: casOS de control en monitor y pipeline visual con persistencia.
- [x] T4: mando PS4 comando WASD, look, zoom y acciones con edge buttons.
- [x] T5: 2 Playwright PS4: arranque + movimiento + mesa + opciones; R3 +
      persistencia de luz, low y brillo leída en IndexedDB antes de recargar.
- [x] T6: nuevas capturas settings y room-light, y tabla low/medium/high actualizada.
- [x] T7: fresh lint, typecheck, unit, e2e all (2 control + 3 base), build clean.
- [x] T8: actualizar preview público y registrar hash final phase-1.

## Verification commands

```bash
npm run lint && npm run typecheck && npm test && npm run test:e2e
npm run shots && npm run build
```

Todos los protocolos completos se actualizarán con hashes en STATE/LOG al cerrar.
