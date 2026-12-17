import type { Metadata } from "next";

import { BulkUploadForm } from "./bulk-upload-form";

export const metadata: Metadata = { title: "JSON 일괄 업로드" };

export default function BulkUploadPage() {
  return <BulkUploadForm />;
}
