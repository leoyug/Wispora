import { highlightSearchText } from "@/src/lib/highlightSearchText";

export function OptionMatch({ text, query }: { text: string; query: string }) {
  if (!query) return text;
  return <span>{highlightSearchText(text, [query]).map((part, index) =>
    part.match ? <mark key={index} className="option-match">{part.text}</mark> : part.text,
  )}</span>;
}
