import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-5 bg-background text-foreground">
      <p className="text-sm text-muted-foreground">this is landing page</p>
      <div className="flex items-center gap-2">
        <Button asChild size="sm" variant="outline">
          <Link href="/sign-in">Sign in</Link>
        </Button>
        <Button asChild size="sm">
          <Link href="/sign-up">Sign up</Link>
        </Button>
        <Button asChild size="sm" variant="ghost">
          <Link href="/app">Open app</Link>
        </Button>
      </div>
    </main>
  );
}
