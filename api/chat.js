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

    const endpoint =
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" +
      encodeURIComponent(apiKey);

    const payload = {
      systemInstruction: {
        parts: [
          {
            text:
              system ||
              `Сен «Диардың AI Офисі» агентісің (${agent || "diar"}). Қажет болса интернеттен ақпарат іздеп, үлгі емес, толық әрі нақты жауап бер.`
          }
        ]
      },
      contents: [
        {
          role: "user",
          parts: [{ text: userText }]
        }
      ],
      tools: [{ google_search: {} }]
    };

    const r = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    const data = await r.json();
    if (!r.ok) {
      return res.status(r.status).json({
        error: data?.error?.message || "Gemini API қатесі"
      });
    }

    const parts = data?.candidates?.[0]?.content?.parts || [];
    const reply = parts.map((p) => p.text || "").join("").trim();

    return res.status(200).json({ reply: reply || "Жауап бос қайтты." });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Сервер қатесі" });
  }
}
