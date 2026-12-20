import type { DigestKind } from "@/src/domain/digest";
import { tf } from "./ui";

export function issueLabel(kind: DigestKind, number: number) {
  return tf(kind === "daily" ? "日报 {number}" : "周刊 {number}", { number: String(number).padStart(3, "0") });
}
