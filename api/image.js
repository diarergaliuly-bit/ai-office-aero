export default async function handler(req, res) {
  const q = (req.query.q || "").trim();
  if (!q) return res.status(400).json({ error: "Сұрау бос" });

  try {
    const search = async (lang) => {
      const url =
        `https://${lang}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}` +
        `&gsrlimit=3&prop=pageimages&pithumbsize=900&format=json&origin=*`;
      const r = await fetch(url);
      const data = await r.json();
      const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
      return pages.find((p) => p.thumbnail?.source)?.thumbnail?.source || null;
    };

    const imgUrl = (await search("kk")) || (await search("en"));
    if (!imgUrl) return res.status(404).json({ error: "Сурет табылмады" });

    const imgRes = await fetch(imgUrl);
    if (!imgRes.ok) return res.status(502).json({ error: "Сурет жүктелмеді" });

    const buffer = await imgRes.arrayBuffer();
    const contentType = imgRes.headers.get("content-type") || "image/jpeg";
    const base64 = Buffer.from(buffer).toString("base64");

    res.setHeader("Cache-Control", "s-maxage=86400");
    return res.status(200).json({
      dataUrl: `data:${contentType};base64,${base64}`,
      source: imgUrl
    });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
