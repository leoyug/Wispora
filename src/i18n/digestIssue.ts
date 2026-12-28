import type { DigestKind } from "@/src/domain/digest";


export function issueLabel(_kind: DigestKind, number: number) {
  return archiveIssueLabel(number);
}

export function cardIssueLabel(number: number) {
  return `Vol. ${String(number).padStart(3, "0")}`;
}

export function archiveIssueLabel(number: number) {
  return `Issue ${String(number).padStart(3, "0")}`;
}
