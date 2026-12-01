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
  `https://frederick-employment-carries-themselves.trycloudflare.com/`.
  No se garantiza URL/estabilidad de latencia ni hosting permanente.
- En móvil la visualización es dependiente de WebGL 2, pero no hay controles
  táctiles ni promesa de juego interactivo sin teclado y ratón.
