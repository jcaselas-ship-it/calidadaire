# Misión vuelo

Página para clase: aviones comerciales en tiempo real sobre Galicia y A Coruña, en mapa y globo 3D, con cuenta atrás hasta que un avión pase por encima. En castellano, gallego e inglés.

**Ver la página:** https://jcaselas-ship-it.github.io/misionvuelos/

## De dónde salen los datos

- **Aviones:** se piden directamente desde el navegador cada 20 segundos a la primera fuente gratuita que responda: [adsb.fi](https://adsb.fi), [airplanes.live](https://airplanes.live) o [adsb.lol](https://adsb.lol). Si ninguna responde, a [OpenSky Network](https://opensky-network.org), cada 60 segundos (ver límite abajo). Entre una consulta y otra, la página mueve cada avión según su rumbo y velocidad.
- **Rutas (origen y destino):** [adsbdb](https://www.adsbdb.com), solo del avión que se elige.
- **Viento y pista en uso en Alvedro, Lavacolla y Peinador:** [Open-Meteo](https://open-meteo.com).

OpenSky da gratis 400 créditos al día por conexión (sin cuenta). La zona de Galicia gasta 1 crédito por consulta, así que da para unas 6 horas al día por conexión. Las zonas Península y Europa gastan 3. Ojo: en un colegio todos los ordenadores suelen compartir la misma conexión. Si se agota el cupo, la página lo avisa y vuelve a intentarlo sola más tarde. Con la pestaña oculta no hace consultas.

## Puesta en marcha (una sola vez)

1. **Settings → Pages → Source:** «GitHub Actions».
2. Cada vez que se sube un cambio a `main`, el workflow `deploy-pages.yml` compila la app y la publica.

## Desarrollo

```
npm ci
npm run dev      # servidor local
npm run build    # versión para publicar (carpeta dist)
```

## App (PWA)

Se puede instalar en el móvil o el ordenador. Sin conexión se abre la app, pero los aviones necesitan conexión.
