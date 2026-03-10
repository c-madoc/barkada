import { getContentPages, getAllContentPageVersions } from "@/features/content/queries";
import { ContentEditor } from "@/features/content/components/content-editor";

export default async function AdminContentPage() {
  const [pages, versions] = await Promise.all([
    getContentPages(),
    getAllContentPageVersions(),
  ]);

  return <ContentEditor pages={pages} versions={versions} />;
}
