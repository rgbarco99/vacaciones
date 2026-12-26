# Vacaciones

Calendario de vacaciones, permisos, festivos y eventos del trabajo. Se marca como el de papel, con subrayadores, y él lleva
la cuenta. Web estática en GitHub Pages, sin backend: los datos viven cifrados en un repositorio privado.

- App: https://rgbarco99.github.io/vacaciones/
- Con datos de ejemplo: https://rgbarco99.github.io/vacaciones/?demo
- Datos: `rgbarco99/vacaciones-data` (privado)
- Cómo está hecho: [docs/COMO-FUNCIONA.md](docs/COMO-FUNCIONA.md)

**¿Quieres una para ti?** Se copia a tu cuenta sin tocar código: [docs/INSTALAR.md](docs/INSTALAR.md)

## Puesta en marcha (una sola vez)

1. **Repo de datos**: `vacaciones-data`, **privado**, con un README. Si es público, la app no deja seguir.
2. **Pages**: en este repo, *Settings → Pages → Source: GitHub Actions*.
3. Abre la app. Pide una contraseña y un token de GitHub *fine-grained* con acceso solo a
   `vacaciones` y `vacaciones-data`, y permiso *Contents: Read and write*.
4. Guarda el **código de recuperación** que enseña al terminar: es la única forma de entrar si se olvida la contraseña.
5. En el móvil: abre la URL, entra y *Añadir a pantalla de inicio*.

## Desarrollo

```bash
npm install
npm run dev        # http://localhost:5173/vacaciones/
npm test           # tests unitarios
npm run build      # comprobación de tipos + build

# Recorrido completo en Chrome contra un GitHub y un servicio de festivos simulados (Python + Playwright)
npx vite preview --port 4174 &
python3 scripts/e2e.py

# Lo mismo como si fuera la copia de otra persona
export GITHUB_REPOSITORY=alguien/vacaciones   # antes del build y del recorrido
```

## Estructura

```
src/
  domain/       fechas, festivos, cuenta de días y trazos de tinta (sin dependencias, con tests)
  lib/          cifrado, API de GitHub, sesión, sincronización y consulta de festivos
  motion/       muelles
  components/   piezas de la interfaz
  views/        acceso
scripts/        iconos y prueba de extremo a extremo
```

## Festivos

Son datos de [festivos.io](https://festivos.io) (CC BY 4.0), que los recoge de los boletines oficiales para cada municipio.
Los nombres se muestran abreviados. Si no responde, se usa [Nager.Date](https://date.nager.at), que no tiene los locales.
Desde el dispositivo solo sale el año y el número del municipio.

### Otros países

El globo de arriba pone y quita los festivos de otros países, solo para verlos: nunca cuentan ni cambian tus días. Vienen de
[Nager.Date](https://nagerholidays.com) y, los de India, de [calendar-api](https://github.com/shrinivas-sn/calendar-api) (MIT), que los
recoge del portal de su gobierno; si falla, de [india-holidays](https://github.com/klakhotia96/india-holidays) (MIT). Los nombres de
las regiones salen de [date-holidays](https://github.com/commenthol/date-holidays) (CC BY-SA 4.0).

La tipografía es Archivo (OFL 1.1).
