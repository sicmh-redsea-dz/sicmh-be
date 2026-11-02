# MedIT QA - despliegue del 28 de octubre de 2026

- Backend: `88cfb7a`. Frontend: `89b944d`.
- Cloud Build: `44975a27-25b5-4741-af94-338cf8eb8524`, SUCCESS.
- Revision activa: `medit-be-staging-00006-m7t`, 100% de trafico en la URL habitual.
- Frontend: https://sicmh-441423.web.app; build `5f91007256589912`; `runtime.d7fd6794e34a055e.js` confirmado por HTTP.
- Pruebas locales: 74 backend aprobadas y 2 integraciones omitidas; 36 frontend aprobadas; build de staging correcto.
- Respaldo privado previo en la VM: `/var/backups/medit/20261028-204645-before-deploy.sql` (bases `medit` y `medit_qa_global`).
- Job `medit-staging-db-setup-8z2s5`: completado correctamente con `npm run db:migrate:tenant`. El esquema ya tenia seis migraciones; el migrador oficial valido su historial y no repitio cambios. No se ejecutaron semillas, bootstrap de usuarios ni limpieza de datos.
- Antes/despues: 87 productos, 87 filas de existencias, 2137 unidades y 6 usuarios, sin diferencias. Se verificaron `purchase_price`, `expiration_date` y la ubicacion activa `hospitalization`.
- Smoke por API/HTTP: ping, login, token, renovacion de sesion, token renovado, dashboard, pacientes, inventario y ruta SPA correctos.
- Se verificaron los campos `prodPurchasePrice` y `prodExpirationDate` en la API de inventario y `dailyActivity` en dashboard.
- SMTP mantiene su configuracion y referencia al secreto existentes; no se enviaron correos de prueba.
- No se realizo una revision visual exhaustiva en navegador. Produccion no se modifico.

La etiqueta historica `qa-preview` sigue apuntando a una revision anterior; la validacion se hizo sobre el enlace habitual, que sirve la revision nueva. Este informe queda local, pendiente de commit; no se hizo push a Git como parte de esta solicitud.
