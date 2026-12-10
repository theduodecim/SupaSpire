# SupaSpire

SupaSpire es un simulador educativo de arquitectura backend. El primer contrato, Café Connect, propone proteger el acceso de cada cliente a sus reservas.

## Ejecutar en local

Requiere Node.js 24 y un navegador con WebGL 2.

```sh
npm ci
npm run dev
```

Abre la URL de Vite y acepta el contrato de Sofía. Añade Database y Auth a las bases libres y enlázalos con Frontend. Selecciona las piezas en la mesa o en la lista lateral para configurar la tabla de reservas y el contexto de sesión. Aplica los cambios antes de ejecutar T1–T5.

Prueba primero con RLS desactivada y observa la fuga de reservas. Después activa RLS sin política y comprueba que bloquea también las lecturas legítimas. Una política de lectura por propietario autenticado permite aprobar las cinco pruebas y entregar la revisión vigente.

```sh
npm run typecheck
npm run build
npm run preview
```

## Estado

El contrato Café Connect se puede completar en escritorio. Los datos, las pruebas y la entrega de esta fase son locales. El guardado y la recuperación en Supabase, la regla Synsema WASM y la demo HTTPS corresponden a fases posteriores.
