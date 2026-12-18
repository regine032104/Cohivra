import { Link, useSearchParams } from "react-router-dom";

/** A URL-only comparison using the current ticket filters and workspace. */
export function PalettePreview() {
  const [params] = useSearchParams();
  const palette = params.get("palette");
  if (palette !== "ink" && palette !== "paper") return null;
  function href(which: string) {
    const next = new URLSearchParams(params);
    if (which) next.set("palette", which);
    else next.delete("palette");
    return "/tickets" + (next.size ? "?" + next : "");
  }
  return <aside aria-label="Palette preview" className="preview-tools">
    <strong>Preview only</strong>
    <Link to={href("ink")} aria-current={palette === "ink"}>A · Ink indigo</Link>
    <Link to={href("paper")} aria-current={palette === "paper"}>B · Paper and plum</Link>
    <Link to={href("")} className="ml-auto">Exit preview</Link>
    <small>{palette === "ink" ?
      "Navigation #222841 · Action #394FB3 · Table header #F3F5F9 · Text #1C293B · Review #814A12 · Done #21616A" :
      "Navigation #F2EDE8 · Action #734261 · Table header #F8F5F2 · Text #302830 · Review #744083 · Done #305D75"}</small>
  </aside>;
}
