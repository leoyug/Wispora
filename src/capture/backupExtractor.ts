import Defuddle from "defuddle";

export function backupExtractor(doc: Document, url: string) {
  try {
    return (
      new Defuddle(doc, {
        url,
        useAsync: false,
        fetch: async () => {
          throw Error("Offline extraction");
        },
      }).parse().content ?? ""
    );
  } catch {
    return "";
  }
}
