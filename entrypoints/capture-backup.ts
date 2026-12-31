import { backupExtractor } from "@/src/capture/backupExtractor";
import { readCurrentPage } from "@/src/capture/readCurrentPage";

export default defineUnlistedScript({
  globalName: true,
  main: () => readCurrentPage((doc) => backupExtractor(doc, location.href)),
});
