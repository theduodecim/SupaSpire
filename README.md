# SupaSpire

SupaSpire es un simulador educativo de arquitectura backend. El primer contrato, Café Connect, propone proteger el acceso de cada cliente a sus reservas.

## Ejecutar en local

Requiere Node.js 24 y un navegador con WebGL 2.

```sh
npm ci
npm run dev
```

Abre la URL de Vite. La base de escritorio debe mostrar un cubo verde sobre una cuadrícula y el estado «Escena 3D lista».

```sh
npm run typecheck
npm run build
npm run preview
```

## Estado

Esta base inicial ejecuta un mundo IWSDK y una escena de prueba en escritorio. El contrato, las interacciones de juego, Supabase, Synsema WASM y la demo HTTPS corresponden a fases posteriores.
