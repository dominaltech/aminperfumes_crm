import { NextRequest, NextResponse } from "next/server";
import { requireActiveStaff } from "@/lib/server/auth";
import { getSupabaseAdmin } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

function fnv1a(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash +=
      (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
  }
  return (hash >>> 0).toString(36);
}

export async function GET(req: NextRequest) {
  const auth = await requireActiveStaff(req);
  if (!auth) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  try {
    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .from("Product")
      .select("id,images,updatedAt")
      .order("id", { ascending: true });

    if (error) {
      return NextResponse.json({ message: error.message }, { status: 500 });
    }

    const rows = data ?? [];
    const urls = Array.from(
      new Set(
        rows
          .flatMap((p) => (Array.isArray(p.images) ? p.images : []))
          .filter((u): u is string => typeof u === "string" && u.trim().length > 0)
      )
    ).sort();

    const iv = fnv1a(urls.join("|"));
    const cv = fnv1a(rows.map((r) => `${r.id}:${r.updatedAt}`).join("|"));
    const clientIv = req.nextUrl.searchParams.get("iv") || "";
    const unchanged = Boolean(clientIv && clientIv === iv);

    return NextResponse.json(
      unchanged ? { iv, cv, u: true } : { iv, cv, u: false, urls },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      { message: err instanceof Error ? err.message : "Version check failed" },
      { status: 500 }
    );
  }
}

