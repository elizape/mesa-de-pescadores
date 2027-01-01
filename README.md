# Mesa de pescadores

Juego de cartas con timbre, para 2 a 6 jugadores, en el navegador y en red local.

## Arrancar

Requiere Node.js 20.11 o superior (`node -v`).

```bash
npm install
npm start
```

La consola muestra las direcciones. En esta PC: `http://localhost:3000`.
Desde un celular u otra PC de la misma red: la dirección `http://192.168.x.x:3000`.

En Zorin OS, si otro dispositivo no puede entrar y tenés el firewall activo:

```bash
sudo ufw allow 3000/tcp
```

## Cómo se juega

- **Tirar:** tocá el espacio debajo de un barco (teclas 1, 2, 3).
- **Timbre:** tocá el timbre (barra espaciadora).
- **Cantar:** marcá una o más opciones y/o «¡Siete!», y confirmá (1-4, S, Enter).
- **Solo:** «Jugar contra bots». **LAN:** «Crear sala» y pasar el código.

## Desarrollo

```bash
npm test        # reglas + 300 partidas simuladas de bots
npm run check   # chequeo de tipos
```

- `src/reglas/`: reglas y máquina de estados de la partida, sin red ni interfaz.
- `src/server/`: salas, chat y sockets.
- `src/web/`: React; el arte vectorial está en `arte.tsx`.

El puerto se cambia con `PORT=8080 npm start`. Las salas viven en memoria.

## Reacciones

El botón de la cara abre cuatro reacciones, con 5 s de espera entre una y otra.
Los audios van en `src/web/public/sonidos/` (ver `LEEME.txt`); mientras no estén, suenan notas provisorias.
