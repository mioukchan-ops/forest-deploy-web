"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { clearQueries } from "@/lib/query-repository";

/** Refresh server-rendered data while preserving the current URL and search inputs. */
export function PageRefreshButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return <Button icon={RefreshCw} disabled={pending} onClick={() => {
    clearQueries(); startTransition(() => router.refresh());
  }}>새로고침</Button>;
}
