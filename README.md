# Calidad del aire

Página para clase: cómo está hoy el aire en Galicia. En castellano, gallego e inglés.

**Ver la página:** https://jcaselas-ship-it.github.io/calidadaire/

## Qué hace

- Mapa de Galicia con el índice europeo de calidad del aire de A Coruña, Santiago, Vigo, Ourense, Lugo, Pontevedra y Ferrol, en colores de semáforo.
- Para la ciudad elegida: nota, nivel y un consejo para los alumnos, e índice UV máximo del día.
- Cada contaminante (partículas PM2,5 y PM10, NO₂, ozono, SO₂ y polvo del desierto) con su valor y una explicación sencilla.
- Previsión de las próximas 48 horas, ranking de ciudades y polen de las próximas 24 horas.
- Estaciones oficiales de la Xunta (rombos en el mapa) y la más cercana a la ciudad elegida.
- Viento y lluvia, con su efecto en la gráfica; historial de los últimos 7 días.
- Aviso de calima cuando llega polvo del Sáhara.
- Comparación con grandes ciudades del mundo.
- «Mi ubicación» (no se guarda) y modo proyector para la pizarra digital.
- Se puede instalar como app (PWA) y sin conexión muestra los últimos datos descargados.

## Datos

- Estaciones oficiales: [Red de Calidad del Aire de Galicia](https://www.meteogalicia.gal/Caire/) (MeteoGalicia, CC BY-SA 4.0). La página las pide directamente; si el navegador no lo permite, usa `estaciones.json`, que el workflow descarga cada hora al publicar (no se guarda en el repo).
- Modelo, viento y lluvia: [Open-Meteo](https://open-meteo.com/en/docs/air-quality-api), con el modelo europeo CAMS de Copernicus (CC BY 4.0). Son estimaciones, no medidas de estaciones oficiales. El workflow los descarga cada hora en `datos.json` (con `actualizar.py`), y la página lee esa copia: así un aula entera, que comparte conexión, no agota el límite gratuito de Open-Meteo. Si la copia tiene más de 3 horas, o se usa «Mi ubicación», la página consulta directamente. No necesita clave ni servidor.

## Publicación

El workflow `deploy-pages.yml` publica la página en GitHub Pages cada vez que se sube un cambio a `main` y cada hora (en Settings → Pages, Source: «GitHub Actions»).

Al cambiar `index.html`, sube la `VERSION` de `sw.js` para que los dispositivos donde está instalada cojan la versión nueva.
