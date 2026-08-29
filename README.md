# PITWALL — F1 Live Timing & Telemetry

Plataforma profesional de seguimiento de Fórmula 1 construida con **React + Vite + Tailwind CSS v4**
sobre la [API pública de OpenF1](https://openf1.org/docs/). Permite ver una sesión **en directo** o
**reproducir cualquier sesión pasada desde 2023** con la posición real de cada coche en pista,
telemetría completa, tiempos por sector, estrategia de neumáticos y mensajes de dirección de carrera.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # bundle de producción en dist/
npm run preview  # sirve dist/
```

No necesita clave de API ni backend: OpenF1 permite CORS y la aplicación consulta la API directamente
desde el navegador.

---

## Qué incluye

### Mapa de pista en tiempo real
- Trazado del circuito **derivado de los propios datos de telemetría**: se reproduce la vuelta rápida
  de la sesión y su trayectoria se simplifica (Ramer–Douglas–Peucker) y se suaviza (Catmull-Rom → Bézier).
  El resultado se cachea por `circuit_key` en `localStorage`, así cada circuito se construye una sola vez.
- Coches interpolados a 60 fps entre muestras de `location` (~3,7 Hz por coche), con estelas de
  movimiento, indicador de DRS activo, atenuación de coches fuera de señal y etiquetas por piloto.
- Zoom con rueda anclado al cursor, arrastre para desplazar, modo *seguir piloto* y ajuste automático.

### Torre de tiempos
Posición, número, acrónimo, compuesto y vida del neumático, intervalo al coche precedente, diferencia
al líder, última vuelta con código de color (**morado** = mejor de la sesión, **verde** = mejor personal),
tiempos de los tres sectores y las **mini-sectores** de la vuelta anterior con su color oficial del
cronometraje FIA, número de paradas, indicador de PIT y posiciones ganadas/perdidas respecto a la parrilla.

### Telemetría
Hasta 4 pilotos en paralelo: velocidad, marcha, RPM, acelerador, freno y DRS en vivo, más trazas
temporales de los últimos 26 segundos de cada canal.

### Análisis y contexto
- **Piloto** — ficha con mejor vuelta, velocidad punta, stints y tabla de últimas vueltas por sector.
- **Dirección de carrera** — banderas, safety cars, sanciones e investigaciones, con banda de color.
- **Radio de equipo** — reproductor de las comunicaciones de la sesión.
- **Clima** — temperatura de pista y aire, humedad, viento, presión y bandas de lluvia.
- **Estrategia** — diagrama de Gantt de stints por piloto, coloreado por compuesto.
- **Vueltas** — evolución del ritmo (con escala robusta frente a vueltas de safety car) y de la posición.

### Control de reproducción
Play/pausa, salto de ±30 s, velocidades de 0,25× a 16×, barra de scrub con marcadores de bandera roja,
safety car y bandera a cuadros, reloj local del circuito y botón **LIVE**.

**Atajos:** `Espacio` reproducir/pausar · `←` / `→` ±10 s (con `Shift`, ±1 min) · `L` ir a directo ·
`S` abrir el explorador de sesiones.

---

## Arquitectura

```
src/
├─ lib/
│  ├─ openf1.js    Cliente de la API: construcción de queries con operadores (date>=),
│  │               limitador de ritmo, reintentos con backoff y caché de dos niveles
│  ├─ series.js    Series temporales en columnas + muestreo interpolado
│  ├─ clock.js     Reloj de reproducción fuera de React (rAF) + espejos throttled
│  ├─ track.js     Geometría del circuito: simplificación, suavizado y caché
│  ├─ timing.js    Modelo de la torre de tiempos y estado de pista
│  ├─ f1.js        Constantes del dominio: equipos, compuestos, banderas, códigos de mini-sector
│  └─ format.js    Formato de tiempos, vueltas, diferencias y reloj local
├─ hooks/
│  ├─ useCatalog.js       Calendario, sesiones y sonda de sesión en directo
│  ├─ useSessionData.js   Datos completos de sesión con re-sondeo en vivo
│  ├─ useChunkLoader.js   Buffer deslizante por tramos para endpoints de alta frecuencia
│  ├─ useTimeline.js      location / intervals / car_data sobre el chunk loader
│  └─ useTrackOutline.js  Derivación y caché del trazado
├─ components/    Mapa, torre, transporte, explorador de sesiones y paneles
└─ store/         Estado de UI (zustand) con preferencias persistidas
```

### Tres decisiones que sostienen el resto

**1. El reloj vive fuera de React.** El mapa necesita una posición nueva en cada frame; propagar 60
actualizaciones de estado por segundo por el árbol de componentes bloquearía la torre de tiempos. El
reloj (`lib/clock.js`) notifica a sus suscriptores por `requestAnimationFrame` y el mapa muta el DOM
directamente; el resto de la interfaz lee espejos limitados a 1–14 Hz según lo que muestre.

**2. Los datos pesados se cargan por tramos.** `location` genera ~4.400 filas por minuto para toda la
parrilla y `car_data` otro tanto por piloto: una carrera completa son cientos de megabytes. La sesión se
divide en tramos anclados a su hora de inicio y se mantiene un buffer alrededor del cabezal de
reproducción, con prefetch proporcional a la velocidad de reproducción y purga de lo que queda lejos.
El modo directo reutiliza exactamente el mismo mecanismo: solo cambia que el último tramo se vuelve a
pedir cada 3 segundos.

**3. Directo y replay son el mismo código.** No hay dos rutas de datos. En directo el reloj se fija en
`ahora − 9 s` (el feed público de OpenF1 va unos segundos por detrás) y avanza solo; en replay lo mueve
el usuario. Todo lo demás —torre, mapa, telemetría, paneles— se limita a evaluar su modelo en el
instante `t` que marque el reloj.

### Sobre el ritmo de peticiones

La API pública está limitada. El cliente aplica un techo de ~6 peticiones/segundo con un máximo de 3 en
vuelo, reintenta con backoff exponencial ante `429`/`5xx` (respetando `Retry-After`) y cachea por URL:
los tramos históricos son inmutables y se guardan indefinidamente, mientras que los datos en vivo usan
un TTL corto. Aun así, el primer arranque de una sesión puede tardar unos segundos en poblar el mapa.

---

## Endpoints de OpenF1 utilizados

| Endpoint | Uso |
|---|---|
| `meetings`, `sessions` | Calendario y explorador de sesiones |
| `drivers` | Lista de inscritos, colores de equipo, retratos |
| `location` | Posición X/Y/Z de cada coche → mapa de pista |
| `car_data` | Velocidad, RPM, marcha, acelerador, freno, DRS |
| `laps` | Tiempos de vuelta, sectores y mini-sectores |
| `intervals` | Diferencia al líder e intervalo al coche precedente |
| `position` | Cambios de posición |
| `stints` | Compuestos y vida del neumático |
| `pit` | Paradas en boxes |
| `race_control` | Banderas, safety car, sanciones |
| `weather` | Meteorología del circuito |
| `team_radio` | Comunicaciones por radio |
| `session_result`, `starting_grid` | Resultado y parrilla (no disponible en sesiones antiguas) |

---

## Notas y limitaciones

- **Cobertura de datos.** OpenF1 tiene datos desde 2023. Los endpoints `session_result` y
  `starting_grid` no existen para todas las sesiones; la aplicación lo gestiona sin fallar.
- **Retraso en directo.** El feed público lleva unos segundos de retraso respecto a la emisión; la
  aplicación se sitúa deliberadamente 9 s por detrás para tener datos disponibles al reproducir.
- **Trazado del circuito.** Se deriva de una vuelta rápida real, por lo que representa la línea de
  carrera, no el eje geométrico de la pista. El pit lane no forma parte del trazado dibujado, pero los
  coches que entran en él se siguen viendo y el encuadre se amplía para incluirlos.
- **Códigos de país.** Se muestran como distintivo de tres letras en lugar de banderas emoji, que
  Windows no renderiza.
