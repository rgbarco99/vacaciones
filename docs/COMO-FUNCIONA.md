# Cómo funciona

## Datos y cifrado

- Todo el calendario es **un documento** (`DataDoc` en `src/domain/types.ts`), cifrado entero con AES-256-GCM antes de salir del
  dispositivo y guardado en `vacaciones-data/data/vacaciones.enc.json`.
- La llave maestra es aleatoria. `public/config/auth.json` (público) la contiene envuelta dos veces, con la contraseña y con el
  código de recuperación (PBKDF2, 600.000 vueltas), y también el token de GitHub cifrado con ella. Sin uno de los dos secretos no sirve.
- La cuenta y el nombre del repositorio salen de `GITHUB_REPOSITORY` al compilar (`vite.config.ts`), así que un fork funciona sin tocar
  código. Cada copia usa su propio fichero de acceso, `auth-<cuenta>.json`: empieza de cero y *Sync fork* no mezcla nada.
- La CSP de `index.html` solo deja hablar con GitHub y con los servicios de festivos.
- Los mensajes de los commits de datos no dicen nada: «Calendario», «Ajustes» o «Festivos».

## Sincronización

Cada cambio es una operación con su fecha que entra en una cola y se ve al momento. La cola se envía 0,6 s después como un commit.
Si otro dispositivo guardó antes, GitHub responde 409: se descarga su versión, se aplica la cola encima y se reintenta. Sin red, la
cola espera cifrada en IndexedDB. Entre dos cambios del mismo día o evento gana el más reciente.

## Festivos

`src/lib/holidays.ts` los pide solo: el año en pantalla, el actual y, desde septiembre, el siguiente. Quedan guardados con los datos,
así que funcionan sin red. Una lista completa se vuelve a mirar cada 14 días; una incompleta, cada día. Mientras un año no está
publicado se muestran los que nunca cambian (nacionales fijos y Viernes Santo).

El municipio y los días de vacaciones se guardan **por el primer año en que valen**: cambiar a Valencia en 2028 no toca 2027.

## Festivos de otros países

`src/lib/abroad.ts`. Con los datos cifrados viaja solo qué países y regiones se han elegido (`settings.countries`, cinco como mucho).
Las listas son iguales para todo el mundo, así que se guardan en el propio dispositivo (IndexedDB), y también si cada país está a la
vista (localStorage). Una lista completa se vuelve a pedir a los 14 días; una incompleta, a los 2.

- Nager.Date da una lista por país y dice en qué regiones se aplica cada día. Sin región elegida se muestran solo los de todo el país.
- India tiene un fichero por estado. Mientras el de un estado no está publicado se muestran los del gobierno central. Los
  «restricted holidays», que elige cada persona, no se muestran.

Cada país tiene su color y su sitio bajo el número (`slot`), para distinguirlo también sin ver los colores.

## Cuenta de días

Una marca se guarda en cada día por el que pasa el trazo, también en fines de semana y festivos, pero solo gasta si ese día se trabaja
(o si el tipo cuenta días naturales). Por eso, si cambian los festivos o el sitio, la cuenta se corrige sola.

## Calendario

`CalendarStage.vue` tiene dos capas, el año y el mes. Un único muelle dice lo cerca que está el ojo (0 año, 1 mes) y las dos capas se
transforman para que el mes pequeño y el grande coincidan siempre. Tocar, el botón Año/Mes y el gesto de pellizcar solo mueven ese
muelle. Los trazos (`src/domain/ink.ts`) son SVG generado; su temblor depende del sitio, no del azar, y no cambian al redibujarse.

## Publicar

Cada push a `main` pasa los tests, compila y publica (`.github/workflows/deploy.yml`).
