 export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "GEMINI_API_KEY не настроен в Vercel" });
  }

  const { agent, system, message, prompt } = req.body || {};
  const userText = String(message || prompt || "").trim();
  if (!userText) {
    return res.status(400).json({ error: "Пустой запрос" });
  }

  const models = [
    "gemini-3.8-flash",
    "gemini-3.5-flash-lite"
  ];

  const payload = {
    systemInstruction: system
      ? { parts: [{ text: String(system) }] }
      : undefined,
    contents: [
      {
        role: "user",
        parts: [{ text: userText }]
      }
    ]
  };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const errors = [];

  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const r = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });

        const data = await r.json();
        if (!r.ok) {
          const msg = data?.error?.message || `HTTP ${r.status}`;
          errors.push(`${model}: ${msg}`);
          if (r.status === 503 || /high demand|overloaded|try again/i.test(msg)) {
            await sleep(700);
            continue;
          }
          break;
        }

        const reply =
          data?.candidates?.[0]?.content?.parts
            ?.map((p) => p.text || "")
            .join("")
            .trim() || "";

        if (!reply) {
          errors.push(`${model}: пустой ответ`);
          break;
        }

        return res.status(200).json({ reply, model, agent: agent || "diar" });
      } catch (e) {
        errors.push(`${model}: ${e.message}`);
        await sleep(500);
      }
    }
  }

  return res.status(502).json({
    error: `Все модели недоступны: ${errors.join(" | ")}`
  });
}
