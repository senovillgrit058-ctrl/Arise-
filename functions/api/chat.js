exportexport async function onRequestPost({ request, env }) {
  const json = (obj, status = 200) =>
    new Response(JSON.stringify(obj), {
      status,
      headers: { "content-type": "application/json" },
    });

  if (!env.APP_PASSWORD || request.headers.get("x-arise-key") !== env.APP_PASSWORD) {
    return json({ error: "Wrong password." }, 401);
  }
  if (!env.ANTHROPIC_API_KEY) {
    return json({ error: "Server has no API key set." }, 500);
  }

  let body;
  try {
    body = await request.json();
  } catch (e) {
    return json({ error: "Bad request." }, 400);
  }

  const messages = (Array.isArray(body.messages) ? body.messages : [])
    .slice(-30)
    .map((m) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: String(m.content || "").slice(0, 8000),
    }));
  if (!messages.length || messages[messages.length - 1].role !== "user") {
    return json({ error: "No message." }, 400);
  }

  const personas = {
    auto: "Adapt your tone to the conversation.",
    professional: "Be professional, precise and concise.",
    friendly: "Be warm, friendly and natural.",
    jarvis: "Speak like a calm, witty, futuristic assistant.",
  };
  const system =
    "You are ARISE, a personal AI assistant. Use simple, clear language. " +
    (personas[body.persona] || personas.auto);

  let r;
  try {
    r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-5-5",
        max_tokens: 1500,
        system,
        messages,
      }),
    });
  } catch (e) {
    return json({ error: "Could not reach the AI service." }, 502);
  }

  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    return json({ error: (data.error && data.error.message) || "AI service error." }, 502);
  }
  const text = (data.content || []).map((c) => c.text || "").join("");
  return json({ text });
}￼Enter
