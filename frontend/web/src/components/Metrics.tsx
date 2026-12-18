import { Link } from "react-router-dom";

type Metric = { label: string; value: string | number; note: string; href?: string };
export function Metrics({ items }: { items: Metric[] }) {
  return <div className="metrics">{items.map(({ label, value, note, href }) => {
    const body = <><p className="kicker">{label}</p><strong className="tabular">{value}</strong><small>{note}</small></>;
    return href ? <Link key={label} to={href} className="min-w-0">{body}</Link> : <div key={label} className="min-w-0">{body}</div>;
  })}</div>;
}
