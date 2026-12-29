 export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "GEMINI_API_KEY орнатылмаған" });
  }

  try {
    const { system, message, prompt, agent } = req.body || {};
    const userText = (message || prompt || "").trim();
    if (!userText) {
      return res.status(400).json({ error: "Тапсырма мәтіні бос" });
    }

    const models = ["gemini-3.5-flash-lite", "gemini-2.5-flash-lite"];
    const payload = {
      systemInstruction: {
        parts: [
          {
            text:
              system ||
              `Сен «Диардың AI Офисі» агентісің (${agent || "olzhas"}). Нақты әрі толық жауап бер.`
          }
        ]
      },
      contents: [{ role: "user", parts: [{ text: userText }] }]
    };

    let lastError = "Gemini API қатесі";
    let lastStatus = 503;

    for (const model of models) {
      const endpoint =
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=` +
        encodeURIComponent(apiKey);

      for (let attempt = 0; attempt < 2; attempt++) {
        const r = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        const data = await r.json();

        if (r.ok) {
          const parts = data?.candidates?.[0]?.content?.parts || [];
          const reply = parts.map((p) => p.text || "").join("").trim();
          return res.status(200).json({ reply: reply || "Жауап бос қайтты." });
        }

        lastStatus = r.status;
        lastError = data?.error?.message || lastError;

        if (r.status === 503 || r.status === 429) {
          await new Promise((resolve) => setTimeout(resolve, 900 * (attempt + 1)));
          continue;
        }
        break;
      }
    }

    return res.status(lastStatus).json({ error: lastError });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Сервер қатесі" });
  }
}
