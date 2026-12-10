# 🗺️ GirlGym · Plan de acción

Marcamos `[x]` cuando algo esté hecho. Lo vamos actualizando juntas.

---

## ✅ Ya hecho
- [x] App web instalable (PWA): entrenos, plan semanal, retos, logros, progreso, fotos
- [x] Cuentas (registro, login, recuperar contraseña) y datos en la nube (Supabase)
- [x] Ciclo menstrual, check-in de energía, modo suave, "hoy no me apetece"
- [x] Feed: @usuario, foto de perfil, publicaciones con foto, reacciones, respuestas, ánimos
- [x] Coach con IA (Claude) con **límite de uso por plan** (energía del coach)
- [x] Rediseño: estilo editorial, iconos propios, menos emojis, botones y tarjetas más limpios
- [x] Guía de bienvenida para nuevas socias (6 pantallas, se puede volver a ver)
- [x] La fundadora es amiga de todas las socias automáticamente (etiqueta "Fundadora")

---

## 🔧 Fase 1 · Base sólida (1–2 semanas)

**Coach y planes**
- [ ] Ejecutar `supabase/founder.sql` (cambiando `tu_usuario` por tu @usuario)
- [ ] Ejecutar `supabase/ai-limits.sql` en Supabase (planes + límite de uso)
- [ ] Crear clave en console.anthropic.com y guardarla en Supabase → Edge Functions → Secrets como `ANTHROPIC_API_KEY`
- [ ] Desplegar la función `coach` (Edge Functions → Via Editor → pegar `supabase/functions/coach/index.ts`)
- [ ] Decidir modelo del coach (secreto `COACH_MODEL`): calidad máxima vs. coste (ver "Números" abajo)
- [ ] Ponerte tú en plan `premium` sin fecha de fin (Table Editor → `user_plans`)

**Entornos**
- [ ] Pasar la app a la rama `main`
- [ ] Crear un segundo proyecto de Supabase: **girlgym-pruebas**
- [ ] Hosting con enlace de pruebas automático (Cloudflare Pages / Netlify / Vercel) + dominio propio
- [ ] La app elige sola la base de datos según la web (pruebas o real)
- [ ] Cambios de base de datos en archivos de "migraciones" (adiós a pegar SQL a mano)

**Idiomas**
- [ ] Español, inglés y noruego (bokmål), con selector en Ajustes

---

## 🎯 Fase 2 · Retos con ciencia (2–3 semanas)
- [ ] Sistema de retos común (niveles, pasos, progreso visible, XP)
- [ ] 👑 Dominada (adaptar el actual)
- [ ] 🍑 Super Booty
- [x] 🏃‍♀️ Running (RunGirl) 3 niveles: empezar a correr, 10 km y media maratón, con temporizador por voz
- [x] Planificador de carrera: calor + humedad, aclimatación, agua, sales, geles y carga de hidratos
- [ ] 💪 GymGirl: empezar en el gym sin vergüenza
- [x] 📚 Sección **Ciencia** (Yo → Ciencia): 15 estudios con enlace a la fuente

---

## 🛡️ Fase 3 · Beta y comunidad segura (1–2 semanas + pruebas)
- [ ] Acceso por invitación (código de una miembra)
- [ ] Botón "denunciar" + panel de moderación para ti
- [ ] Política de privacidad y términos (datos de la regla = datos de salud, RGPD)
- [ ] Borrar mi cuenta y descargar mis datos
- [ ] Dominio + correo de contacto (`hola@…`)
- [ ] Beta con 20–50 chicas y recoger opiniones

---

## 💳 Fase 4 · Tiendas y suscripción
- [ ] Registrar la empresa (España o Noruega)
- [ ] Cuenta de desarrolladora de Apple (mejor como empresa) y de Google Play
- [ ] App nativa (Capacitor) → TestFlight → App Store y Google Play
- [ ] Apple Salud (HealthKit): guardar carreras y entrenos, leer distancia y pulsaciones; GPS con pantalla bloqueada
- [ ] Suscripción: 30 días gratis → Premium mensual
  - Web: **Stripe** (incluye códigos de descuento)
  - iPhone/Android: compras dentro de la app (obligatorio en iOS), gestionadas con **RevenueCat**
  - RevenueCat/Stripe avisan a Supabase y se actualiza `user_plans` automáticamente
- [ ] Códigos promocionales propios (ej. `AMIGA30` = +30 días de prueba) para la beta e influencers

---

## 📣 Fase 5 · Crecer
- [ ] **Notificaciones push**: recordatorio de entreno, ánimo de una amiga, nueva publicación
- [ ] **Emails**: bienvenida, fin de la prueba, novedades (Brevo o Loops), solo con permiso
- [ ] **Panel de administración**: miembras, planes, códigos, enviar mensajes
- [ ] CRM externo solo si hace falta (por ejemplo HubSpot gratuito conectado a Supabase)
- [ ] Coach por voz (IA conversacional)

---

## 🔢 Números para decidir

**Coste del coach por pregunta** (aprox., pregunta normal):
| Modelo | Por pregunta | 100 preguntas |
|---|---|---|
| Claude Opus 5.5 (el actual, el mejor) | ~1,5 céntimos | ~1,50 $ |
| Claude Sonnet 5.5 | ~0,7 céntimos | ~0,70 $ |
| Claude Haiku 5.5 (el más barato) | ~0,04 céntimos | ~0,04 $ |

**Lo que te queda de una suscripción de 2 €/mes** (iPhone): −15 % Apple, −IVA (21–25 %) ≈ **1,30–1,40 €**.
Con Opus, una usuaria que pregunte mucho podría costar más que eso. Los límites por plan (tabla `plans`) lo controlan.

**Límites actuales** (se cambian en Supabase → Table Editor → `plans`):
| Plan | Coach al mes | Preguntas al día |
|---|---|---|
| Prueba gratis (30 días) | 0,50 $ | 30 |
| Premium | 0,40 $ | 40 |
| Gratis (tras la prueba) | 0,05 $ | 5 |

---

## ❓ ¿Necesito un CRM?
**Todavía no.** Supabase ya guarda tus miembras y sus planes. Para empezar basta con:
1. Un **panel de administración** dentro de GirlGym (solo para ti).
2. Una herramienta de **email** (Brevo/Loops) para campañas.
3. **Stripe/RevenueCat** para pagos y códigos de descuento.

Un CRM tiene sentido cuando tengas cientos de miembras, colaboraciones con marcas o un equipo.
