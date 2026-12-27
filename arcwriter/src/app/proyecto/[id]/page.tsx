import { AuthGate } from "@/components/auth-gate";
import { Workspace } from "@/components/workspace";

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AuthGate><Workspace key={id} projectId={id} /></AuthGate>;
}
