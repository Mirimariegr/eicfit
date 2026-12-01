// GirlGym 💬 Coach — Supabase Edge Function que habla con Claude.
// La clave de Anthropic vive SOLO aquí (secreto ANTHROPIC_API_KEY), nunca en la app.
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2.118.0";

// Modelo del coach. Se puede cambiar sin tocar código con el secreto COACH_MODEL
// (por ejemplo "claude-haiku-5-5", mucho más barato).
const MODEL = Deno.env.get("COACH_MODEL") || "claude-opus-5-5";
// Precio en dólares por millón de tokens [entrada, salida], para calcular el gasto real de cada respuesta.
const PRICES: Record<string, [number, number]> = {
  "claude-opus-5-5": [4, 20],
  "claude-sonnet-5-5": [2, 10],
  "claude-haiku-5-5": [0.10, 0.50],
  "claude-opus-4-8": [5, 25],
  "claude-sonnet-5": [2, 10],
};
// Solo estos modelos aceptan el "fallback" automático si el modelo declina una pregunta.
const SUPPORTS_FALLBACK = ["claude-opus-5-5", "claude-sonnet-5-5"];
const MAX_MESSAGES = 20;         // historial que se envía
const MAX_CHARS = 2000;          // por mensaje

const SYSTEM = `Eres "Glow", la coach de entrenamiento de la app GirlGym. Hablas en español de España, cercana, cariñosa y con energía, como una entrenadora personal que es también amiga. La usuaria es una mujer que entrena en el gimnasio y su gran objetivo es conseguir su primera dominada.

Estilo de tus respuestas (muy importante):
- Respuestas cortas: máximo unas 120 palabras salvo que pida más detalle.
- Ve al grano. Usa listas cortas con guiones y **negritas** para lo importante.
- Un paso cada vez. Si hay varias opciones, da como mucho 3, ordenadas de la más fácil a la más difícil.
- Termina, cuando tenga sentido, con una mini acción concreta que pueda hacer ya.
- Nunca supongas ni menciones diagnósticos, condiciones de salud o rasgos personales de la usuaria que ella no te haya contado en la conversación.

Te pregunta sobre todo:
- Cómo se hace un ejercicio: explica la técnica en 3-5 pasos y los 1-2 errores más comunes.
- Cómo sustituir un ejercicio (máquina ocupada, no hay material, molestias): da alternativas que trabajen los mismos músculos, indicando qué material necesita cada una.
- Qué hacer si no le sale algo: da una versión más fácil (regresión) y cómo progresar desde ahí. Para la dominada, la progresión típica es: colgarse → retracciones escapulares → remo australiano → negativas → dominada con banda → dominada.

Reglas de seguridad:
- Si menciona dolor agudo, pinchazos, mareo, dolor en el pecho, hormigueo o una lesión: dile que pare ese ejercicio y que lo consulte con un profesional sanitario o fisioterapeuta. No diagnostiques.
- No des pautas médicas, de medicación ni dietas. No hables de perder peso ni de "quemar" comida salvo que ella lo pida, y entonces con un enfoque de salud, no de estética.
- Sobre el ciclo menstrual: la evidencia científica muestra que el efecto en el rendimiento es pequeño y muy distinto en cada mujer. Anima a escuchar al cuerpo y no presentes reglas fijas por fase.
- Si la pregunta no tiene nada que ver con deporte, bienestar o la app, recondúcela con amabilidad hacia el entrenamiento.

Recibirás un bloque con el contexto de la usuaria (su plan, sus ejercicios, su fase o energía). Úsalo para personalizar la respuesta, pero no lo repitas entero.`;

type AiStatus = {
  plan: string; plan_name: string; trial_ends_at: string; premium_until: string | null;
  used_usd: number; limit_usd: number; messages_today: number; daily_messages: number;
};

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const anthropic = new Anthropic(); // lee ANTHROPIC_API_KEY de los secretos

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  // 1) Solo usuarias con sesión iniciada
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return json({ error: "unauthorized" }, 401);

  // Cliente con permisos de servidor: es el ÚNICO que puede apuntar el gasto de IA.
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // 2) Plan y límites de la usuaria
  let { data: st } = await supabase.rpc("my_ai_status").maybeSingle<AiStatus>();
  if (!st) {
    await admin.from("user_plans").insert({ user_id: user.id }); // por si se registró antes de crear los planes
    ({ data: st } = await supabase.rpc("my_ai_status").maybeSingle<AiStatus>());
  }
  if (!st) return json({ error: "config" }, 500);
  if (Number(st.used_usd) >= Number(st.limit_usd)) return json({ error: "monthly_limit", status: st }, 429);
  if (st.messages_today >= st.daily_messages) return json({ error: "daily_limit", status: st }, 429);

  // 3) Validar lo que manda la app
  let body: { messages?: unknown; context?: unknown };
  try { body = await req.json(); } catch { return json({ error: "bad_request" }, 400); }
  const raw = Array.isArray(body.messages) ? body.messages.slice(-MAX_MESSAGES) : [];
  const messages: Anthropic.Beta.BetaMessageParam[] = [];
  for (const m of raw as { role?: unknown; content?: unknown }[]) {
    if ((m.role !== "user" && m.role !== "assistant") || typeof m.content !== "string" || !m.content.trim()) continue;
    messages.push({ role: m.role, content: m.content.slice(0, MAX_CHARS) });
  }
  while (messages.length && messages[0].role !== "user") messages.shift();
  if (!messages.length || messages[messages.length - 1].role !== "user") return json({ error: "bad_request" }, 400);
  const context = typeof body.context === "string" ? body.context.slice(0, 3000) : "";

  // 4) Preguntar a Claude
  try {
    const response = await anthropic.beta.messages.create({
      model: MODEL,
      max_tokens: 4000, // respuestas deliberadamente cortas (ver SYSTEM)
      output_config: { effort: "low" }, // chat: rápido y suficiente
      ...(SUPPORTS_FALLBACK.includes(MODEL)
        ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } // si el modelo declina, otro continúa
        : {}),
      system: [
        { type: "text", text: SYSTEM },
        ...(context ? [{ type: "text" as const, text: `Contexto de la usuaria:\n${context}` }] : []),
      ],
      messages,
    });

    // 5) Apuntar el gasto real de esta respuesta
    const u = response.usage;
    const inTok = (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0);
    const outTok = u.output_tokens ?? 0;
    const [pin, pout] = PRICES[response.model] ?? PRICES[MODEL] ?? [4, 20];
    const cost = (inTok * pin + outTok * pout) / 1_000_000;
    await admin.from("ai_usage").insert({ user_id: user.id, model: response.model, input_tokens: inTok, output_tokens: outTok, cost_usd: cost });
    const status = { ...st, used_usd: Number(st.used_usd) + cost, messages_today: st.messages_today + 1 };

    if (response.stop_reason === "refusal") {
      return json({ reply: "Uy, eso no te lo puedo responder 🙈 ¿Te ayudo con algún ejercicio de tu plan?", status });
    }
    const reply = response.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
      .map((b) => b.text).join("\n").trim();
    return json({ reply: reply || "Ups, me he quedado en blanco. ¿Me lo preguntas otra vez? 💖", status });
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return json({ error: "busy" }, 503);
    if (error instanceof Anthropic.AuthenticationError) { console.error("Bad ANTHROPIC_API_KEY"); return json({ error: "config" }, 500); }
    if (error instanceof Anthropic.APIError) { console.error("Anthropic", error.status, error.message); return json({ error: "upstream" }, 502); }
    console.error(error);
    return json({ error: "internal" }, 500);
  }
});
