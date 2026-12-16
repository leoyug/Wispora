// undefined means no match, null means the user must pick an option explicitly.
export function uniqueOption(options: readonly { id: string; name: string }[], draft: string) {
  const matches = options.filter(option => option.name === draft.trim());
  return matches.length > 1 ? null : matches[0]?.id;
}
