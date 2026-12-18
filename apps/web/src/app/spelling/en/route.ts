import english from "dictionary-en";

// Only dictionary data crosses the network. The website checks text locally.
export const dynamic = "force-static";

export function GET() {
  const decoder = new TextDecoder();
  return Response.json({
    aff: decoder.decode(english.aff),
    dic: decoder.decode(english.dic),
  }, { headers: {
    "Cache-Control": "public, max-age=604800",
    Link: '</spelling-licenses.txt>; rel="license"',
  } });
}
