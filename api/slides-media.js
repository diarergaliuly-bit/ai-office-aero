const GLOSSARY = [
  ["қалдық", "waste recycling bins"],
  ["қоқыс", "garbage sorting recycling"],
  ["қайта өңдеу", "recycling plant plastic"],
  ["табиғат", "nature conservation landscape"],
  ["экология", "ecology environment sustainability"],
  ["су", "clean river water conservation"],
  ["орман", "forest trees reforestation"],
  ["энергия", "renewable energy solar wind"],
  ["ауа", "clean sky atmosphere"],
  ["тарих", "historical monument museum"],
  ["физика", "physics laboratory experiment"],
  ["космос", "space astronomy galaxy"],
  ["технология", "modern technology office"]
];

function fallbackEnglishQuery(topic, subTopic) {
  const combined = `${topic || ""} ${subTopic || ""}`.toLowerCase();
  const hits = [];
  for (const [kk, en] of GLOSSARY) {
    if (combined.includes(kk)) hits.push(en);
  }
  if (hits.length) return hits.slice(0, 2).join(" ");
  const ascii = combined.replace(/[^a-z0-9\s-]/g, " ").trim();
  return ascii || "education presentation photography";
}

async function translateToEnglishQuery(topic, subTopic) {
  const prompt = `Translate this Kazakh presentation slide topic into 3-5 concise English photo search keywords (no quotes, no punctuation): Topic="${topic || ""}", Slide="${subTopic || ""}"`;

  if (process.env.OPENAI_API_KEY) {
    try {
      const r = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          temperature: 0.2,
          messages: [{ role: "user", content: prompt }]
        })
      });
      if (r.ok) {
        const d = await r.json();
        const txt = d?.choices?.[0]?.message?.content?.trim();
        if (txt) return txt;
      }
    } catch {}
  }

  if (process.env.GEMINI_API_KEY) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`;
      const r = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
      });
      if (r.ok) {
        const d = await r.json();
        const txt = d?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (txt) return txt;
      }
    } catch {}
  }

  return fallbackEnglishQuery(topic, subTopic);
}

export default async function handler(req, res) {
  const topic = String(req.query.topic || "").trim();
  const subTopic = String(req.query.subTopic || "").trim();
  const idx = Number(req.query.idx || 0);

  if (!topic && !subTopic) {
    return res.status(400).json({ error: "Тақырып көрсетілмеген" });
  }

  const enQuery = await translateToEnglishQuery(topic, subTopic);
  const headers = { "User-Agent": "DiarAIOffice/3.0 (contact@example.com)" };

  try {
    const searchUrl =
      `https://commons.wikimedia.org/w/api.php?action=query&list=search` +
      `&srnamespace=6&srsearch=${encodeURIComponent(enQuery + " -svg -logo -map -icon")}` +
      `&srlimit=8&sroffset=${(idx * 2) % 16}&format=json`;
    const sr = await fetch(searchUrl, { headers });
    if (!sr.ok) return res.status(502).json({ error: "Іздеу қатесі", query: enQuery });

    const sData = await sr.json();
    const titles = (sData?.query?.search || []).map((x) => x.title).filter(Boolean);
    if (!titles.length) return res.status(404).json({ error: "Фото табылмады", query: enQuery });

    const infoUrl =
      `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(titles.join("|"))}` +
      `&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=1024&format=json`;
    const ir = await fetch(infoUrl, { headers });
    if (!ir.ok) return res.status(502).json({ error: "Метадерек қатесі", query: enQuery });

    const iData = await ir.json();
    const candidates = Object.values(iData?.query?.pages || {})
      .map((p) => p?.imageinfo?.[0])
      .filter((info) => info && info.mime && !info.mime.includes("svg") && (info.thumburl || info.url))
      .map((info) => info.thumburl || info.url);

    if (!candidates.length) return res.status(404).json({ error: "Жарамды фото жоқ", query: enQuery });

    const picked = candidates[idx % candidates.length];
    const imgRes = await fetch(picked, { headers });
    if (!imgRes.ok) return res.status(502).json({ error: "Сурет жүктелмеді", query: enQuery });

    const mime = imgRes.headers.get("content-type") || "image/jpeg";
    if (mime.includes("svg")) return res.status(415).json({ error: "SVG өткізілмеді", query: enQuery });

    const buf = Buffer.from(await imgRes.arrayBuffer());
    res.setHeader("Cache-Control", "s-maxage=86400");
    return res.status(200).json({
      query: enQuery,
      source: picked,
      dataUrl: `data:${mime};base64,${buf.toString("base64")}`
    });
  } catch (e) {
    return res.status(500).json({ error: e.message, query: enQuery });
  }
}
