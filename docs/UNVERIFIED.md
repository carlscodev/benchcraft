# No verificado — Fase 1

Esta lista es material, no una formalidad. Lo comprobado vive en `LOG.md` y los
comandos y capturas son reproducibles.

## Hardware y navegador

- **Rendimiento en GPU integrada o dedicada real:** no verificado. El contenedor
  ejecuta Chromium con SwiftShader. La tabla de `PERFORMANCE.md` reporta CPU,
  navegador, GPU software y percentiles reales. No se da como demostrado 60 FPS.
- Firefox y Edge ejecutando un ciclo completo: no verificado. Las compras, POST y
  persistencia se han probado en Chromium headless.
- Pruebas en pantalla Retina/HiDPI, baja RAM móvil y GPU dedicada: no verificadas.

## Mando PS4 y preferencias

- Se ha verificado Gamepad API con un controlador sintético estándar `mapping=standard`
  en navegadores reales: inicio por Cross, walk/orbit, Options → Ajustes, R3 →
  luz y persistencia post-recarga. No se ha enchufado un DualShock físico en esta
  sesión, así que no se certifica compatibilidad de cada adaptador/cable BT.
- Los botones del mando se mapean a los mismos métodos jugables que el teclado.
  No existe compatibilidad genérica probada para mandos no estándar.
- `Low` baja pixel ratio a 0,85 y desactiva bloom/SSAO. Aliviar coste está medido
  en SwiftShader, pero no garantiza 60 FPS en el hardware de usuario; hay que
  medirlo con F3 en ese dispositivo.
- El encendido físico de techo y el rocker se han capturado en la escena; la luz
  se puede alternar también con `L`, `R3` o monitor. Persistencia del toggle de
  inversión de Y persiste por el mismo guardado versionado que las demás
  preferencias.

## Interacción física de usuario

- La ergonomía de apuntar y mantener cada uno de los tornillos del montaje no se
  ha probado por una persona completando el montaje sólo con ratón y teclado.
  Los tests de navegador usan la API determinista para instalar los componentes,
  igual que las capturas; validan la lógica real de montaje, POST, benchmark y
  economía, no la facilidad subjetiva de puntería.
- La salida y retorno exactos de PointerLock mediante `Esc` no se han probado en
  Firefox o Edge ni con dispositivos de accesibilidad.
- El aspecto percibido de transmisión del vidrio, bloom y cables se valida con
  capturas, no con un juicio visual subjetivo humano.

## Audio y física

- WebAudio se crea sólo después de un gesto y los métodos se ejercitan en
  Chromium, pero no se ha **escuchado el resultado** en altavoces en esta sesión.
  No aseguramos "sonido mecánico satisfactorio" sin esa escucha.
- Rapier se inicializa y 6 cuerpos decorativos se simulan en el smoke. No se ha
  medido la sensación de caída y colisión de cada tornillo soltado. Está fuera del
  guardado por diseño, no por una garantía empírica de toda interacción posible.

## Alcance

- No hay Fase 2, 3 ni 4: no limpieza interactiva de polvo, diagnóstico de averías
  ocultas, refrigeración líquida, consolas, servidores ni catálogo amplio.
- No se simula corriente continua real (voltios/corriente por raíl). La potencia es
  un presupuesto energético y los errores de POST se modelan por componentes y
  cables obligatorios.
- El benchmark es sintético: no representa 3DMark/Cinebench ni la potencia del
  ordenador dispositivo.
- El guardado se prueba en IndexedDB. No hay backup en nube, exportación de
  partidas ni migraciones posteriores a v1.
- SSAO se ha construido y se activa por `high`, pero no se ha analizado su coste en
  una GPU real. Se desactiva antes que bloom al bajar de calidad.

## Preview público y disponibilidad

- El preview público probado usa Cloudflare Quick Tunnel: url temporal
  `https://skating-oriental-tea-kansas.trycloudflare.com/`.
  No se garantiza URL/estabilidad de latencia ni hosting permanente.
- En móvil la visualización es dependiente de WebGL 2, pero no hay controles
  táctiles ni promesa de juego interactivo sin teclado y ratón.

## Archivo del workspace (estado al detener el desarrollo)

- `npm run typecheck` y `npm run lint`: ambos salen limpios con la versión que va a
  ser archivada.
- El navegador muestra una bancada secundaria y las aplicaciones desktop/navegador
  del monitor. La fuente de pedidos inicial pasa a 800 CR y el tutorial devuelve
  el próximo paso correcto en los seis unit tests de guidance.
- `tests/e2e/onboarding.spec.ts` tiene una parte roja: la comprobación de que la
  silla varía su posición al mantener W no supera su `waitForFunction` de 30 s.
  No se incorpora esta prueba como verde ni como montaje terminado.
- Guardar a GitHub y borrar la copia local fue pedido explícito del usuario. No
  se borran otros proyectos de `/root` ni se borra el repositorio remoto.
