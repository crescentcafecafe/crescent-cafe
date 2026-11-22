import { TableLinkExperience } from "@/components/TableLinkExperience";

export default async function TableLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <TableLinkExperience token={decodeURIComponent(token)} />;
}
