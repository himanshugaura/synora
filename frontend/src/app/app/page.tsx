import { Suspense } from "react";

import { WorkspaceShell } from "@/components/app/workspace-shell";

export default function AppPage() {
  return (
    <Suspense fallback={null}>
      <WorkspaceShell />
    </Suspense>
  );
}
