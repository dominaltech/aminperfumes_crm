"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { CrmLoginForm } from "@/components/CrmLoginForm";
import { useCrmState } from "@/components/providers/CrmStateProvider";

export default function CrmLoginPage() {
  const router = useRouter();
  const { ready, staffUser } = useCrmState();

  useEffect(() => {
    if (ready && staffUser) {
      router.replace("/");
    }
  }, [ready, staffUser, router]);

  return <CrmLoginForm redirectTo="/" />;
}
