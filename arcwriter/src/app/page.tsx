import { AuthGate } from "@/components/auth-gate";
import { Projects } from "@/components/projects";

export default function Home() {
  return <AuthGate><Projects /></AuthGate>;
}
