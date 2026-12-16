exports.handler = async (event) => {
  const reply = (status, obj) => ({
    statusCode: status,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(obj),
  });

  if (event.httpMethod !== "POST") return reply(405, { error: "Use POST." });

  const pass = process.env.APP_PASSWORD;
  if (!pass || event.headers["x-arise-key"] !== pass) {
    return reply(401, { error: "Wrong password." });
  }

  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch (e) {
    return reply(400, { error: "Bad request." });
  }

  const messages = (Array.isArray(body.messages) ? body.messages : [])
    .slice(-30)
    .map((m) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: String(m.content || "").slice(0, 8000),
    }));
  if (!messages.length || messages[messages.length - 1].role !== "user") {
    return reply(400, { error: "No message." });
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

  try {
    if (process.env.ANTHROPIC_API_KEY) {
      const r = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": process.env.ANTHROPIC_API_KEY,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: "claude-sonnet-5-5",
          max_tokens: 1500,
          system,
          messages,
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return reply(502, { error: (d.error && d.error.message) || "AI error." });
      return reply(200, { text: (d.content || []).map((c) => c.text || "").join("") });
    }

    if (process.env.OPENROUTER_API_KEY) {
      const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer " + process.env.OPENROUTER_API_KEY,
        },
        body: JSON.stringify({
          model: "anthropic/claude-sonnet-4.5",
          max_tokens: 1500,
          messages: [{ role: "system", content: system }].concat(messages),
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return reply(502, { error: (d.error && d.error.message) || "AI error." });
      const t = d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content;
      return reply(200, { text: t || "" });
    }

    return reply(500, { error: "No AI key is set on the server." });
  } catch (e) {
    return reply(502, { error: "Could not reach the AI service." });
  }
};
