 export default async function handler(req, res) {
  const q = (req.query.q || "").trim();
  if (!q) return res.status(400).json({ error: "Сұрау бос" });

  const queries = [q];
  const low = q.toLowerCase();
  if (low.includes("су") || low.includes("ресурс")) queries.push("water conservation river nature");
  if (low.includes("эколог") || low.includes("табиғат")) queries.push("nature forest environment");
  if (low.includes("энерг") || low.includes("электр")) queries.push("renewable energy solar wind");
  queries.push(q.replace(/слайд\s*\d+\s*:?/gi, "").trim());

  const tryFetchImage = async (url) => {
    const r = await fetch(url, { headers: { "User-Agent": "DiarEOffice/1.0" } });
    if (!r.ok) return null;
    const data = await r.json();
    const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
    const hit = pages.find((p) => p.thumbnail?.source || p.imageinfo?.[0]?.thumburl);
    return hit?.thumbnail?.source || hit?.imageinfo?.[0]?.thumburl || null;
  };

  try {
    let imgUrl = null;
    for (const term of queries) {
      if (!term) continue;
      imgUrl =
        (await tryFetchImage(
          `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(term)}&gsrlimit=4&prop=pageimages&pithumbsize=900&format=json&origin=*`
        )) ||
        (await tryFetchImage(
          `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(term)}&gsrlimit=4&prop=imageinfo&iiprop=url&iiurlwidth=900&format=json&origin=*`
        ));
      if (imgUrl) break;
    }

    if (!imgUrl) return res.status(404).json({ error: "Сурет табылмады" });

    const imgRes = await fetch(imgUrl, { headers: { "User-Agent": "DiarEOffice/1.0" } });
    if (!imgRes.ok) return res.status(502).json({ error: "Сурет жүктелмеді" });

    const contentType = imgRes.headers.get("content-type") || "image/jpeg";
    if (contentType.includes("svg")) return res.status(415).json({ error: "SVG өткізілмеді" });

    const buf = Buffer.from(await imgRes.arrayBuffer());
    res.setHeader("Cache-Control", "s-maxage=86400");
    return res.status(200).json({ dataUrl: `data:${contentType};base64,${buf.toString("base64")}`, source: imgUrl });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
