# Calidad del aire

Página para clase: cómo está hoy el aire en Galicia. En castellano, gallego e inglés.

**Ver la página:** https://jcaselas-ship-it.github.io/calidadaire/

## Qué hace

- Mapa de Galicia con el índice europeo de calidad del aire de A Coruña, Santiago, Vigo, Ourense, Lugo, Pontevedra y Ferrol, en colores de semáforo.
- Para la ciudad elegida: nota, nivel y un consejo para los alumnos, e índice UV máximo del día.
- Cada contaminante (partículas PM2,5 y PM10, NO₂, ozono, SO₂ y polvo del desierto) con su valor y una explicación sencilla.
- Previsión de las próximas 48 horas, ranking de ciudades y polen de las próximas 24 horas.
- Se puede instalar como app (PWA) y sin conexión muestra los últimos datos descargados.

## Datos

[Open-Meteo](https://open-meteo.com/en/docs/air-quality-api), con el modelo europeo CAMS de Copernicus (CC BY 4.0). Son estimaciones, no medidas de estaciones oficiales. La página los pide al abrirse y cada 30 minutos; no necesita clave ni servidor.

## Publicación

El workflow `deploy-pages.yml` publica la página en GitHub Pages cada vez que se sube un cambio a `main` (en Settings → Pages, Source: «GitHub Actions»).

Al cambiar `index.html`, sube la `VERSION` de `sw.js` para que los dispositivos donde está instalada cojan la versión nueva.
