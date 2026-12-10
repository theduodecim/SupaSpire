# SupaSpire

SupaSpire es un simulador educativo de arquitectura backend. El primer contrato, Café Connect, propone proteger el acceso de cada cliente a sus reservas.

## Ejecutar en local

Requiere Node.js 24 y un navegador con WebGL 2.

```sh
npm ci
npm run dev
```

Abre la URL de Vite. En el diorama de Café Connect, pulsa **Añadir Database** o **Añadir Auth** y haz clic en una base libre. Selecciona las piezas en la mesa o en la lista lateral. Puedes retirar Database y Auth después de confirmar.

```sh
npm run typecheck
npm run build
npm run preview
```

## Estado

La escena de escritorio y la edición espacial de componentes están disponibles. La configuración del contrato, sus pruebas y entrega, Supabase, Synsema WASM y la demo HTTPS corresponden a fases posteriores.
