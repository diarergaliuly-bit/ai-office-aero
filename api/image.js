 export default async function handler(req, res) {
  const q = (req.query.q || "").trim();
  const idx = Number(req.query.idx || 0);
  if (!q) return res.status(400).json({ error: "Сұрау бос" });

  const low = q.toLowerCase();
  const terms = [q];

  if (low.includes("қалдық") || low.includes("қоқыс") || low.includes("өңдеу")) {
    terms.push("waste recycling sorting bins", "plastic recycling facility", "circular economy");
  } else if (low.includes("су") || low.includes("өзен") || low.includes("мұхит")) {
    terms.push("clean river water", "ocean conservation coral", "water treatment plant");
  } else if (low.includes("орман") || low.includes("ағаш") || low.includes("табиғат")) {
    terms.push("forest reforestation", "national park landscape", "biodiversity wildlife");
  } else if (low.includes("энерг") || low.includes("ауа") || low.includes("күн")) {
    terms.push("solar panels wind turbines", "clean air sky", "electric vehicle charging");
  } else {
    terms.push(`${q} diagram`, `${q} ecology`, "environmental protection");
  }

  const headers = { "User-Agent": "DiarEOffice/2.0 (contact@example.com)" };

  async function searchCommons(term, offset) {
    const url =
      `https://commons.wikimedia.org/w/api.php?action=query&list=search` +
      `&srnamespace=6&srsearch=${encodeURIComponent(term + " -svg -logo -map")}` +
      `&srlimit=6&sroffset=${offset}&format=json`;
    const r = await fetch(url, { headers });
    if (!r.ok) return [];
    const data = await r.json();
    const titles = (data?.query?.search || []).map((x) => x.title).filter(Boolean);
    if (!titles.length) return [];

    const infoUrl =
      `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(titles.join("|"))}` +
      `&prop=imageinfo&iiprop=url|mime&iiurlwidth=900&format=json`;
    const ir = await fetch(infoUrl, { headers });
    if (!ir.ok) return [];
    const idata = await ir.json();
    const pages = Object.values(idata?.query?.pages || {});
    return pages
      .map((p) => p?.imageinfo?.[0])
      .filter((info) => info && info.mime && !info.mime.includes("svg") && (info.thumburl || info.url))
      .map((info) => info.thumburl || info.url);
  }

  try {
    let candidates = [];
    for (const term of terms) {
      const found = await searchCommons(term, (idx * 2) % 12);
      candidates.push(...found);
      if (candidates.length >= 6) break;
    }

    if (!candidates.length) {
      return res.status(404).json({ error: "Сурет табылмады" });
    }

    const picked = candidates[idx % candidates.length];
    const imgRes = await fetch(picked, { headers });
    if (!imgRes.ok) return res.status(502).json({ error: "Сурет жүктелмеді" });

    const contentType = imgRes.headers.get("content-type") || "image/jpeg";
    if (contentType.includes("svg")) return res.status(415).json({ error: "SVG өткізілмеді" });

    const buf = Buffer.from(await imgRes.arrayBuffer());
    res.setHeader("Cache-Control", "s-maxage=86400");
    return res.status(200).json({
      dataUrl: `data:${contentType};base64,${buf.toString("base64")}`,
      source: picked
    });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
