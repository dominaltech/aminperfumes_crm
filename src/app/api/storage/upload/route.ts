import { NextRequest, NextResponse } from "next/server";
import { requireActiveStaff } from "@/lib/server/auth";
import { checkStaffPermission } from "@/lib/server/permissions";
import { getSupabaseAdmin } from "@/lib/server/supabase";

export async function POST(req: NextRequest) {
  const auth = await requireActiveStaff(req);
  if (!auth) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const { allowed } = await checkStaffPermission(auth.role, "canManageProducts");
  if (!allowed) {
    return NextResponse.json({ message: "Restricted" }, { status: 403 });
  }

  const formData = await req.formData();
  const file = formData.get("file");
  if (!file || !(file instanceof File)) {
    return NextResponse.json({ message: "No image file provided" }, { status: 400 });
  }

  const sb = getSupabaseAdmin();
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const objectPath = `uploads/${Date.now()}-${safeName}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  const contentType = safeName.toLowerCase().endsWith(".webp")
    ? "image/webp"
    : file.type || "application/octet-stream";

  const { error } = await sb.storage
    .from("amin-media")
    .upload(objectPath, buffer, {
      contentType,
      cacheControl: "31536000",
      upsert: false,
    });

  if (error) {
    return NextResponse.json(
      { message: `Supabase Storage upload failed: ${error.message}` },
      { status: 400 }
    );
  }

  const cdnBase = process.env.NEXT_PUBLIC_CDN_BASE_URL?.replace(/\/$/, "");
  if (cdnBase) {
    return NextResponse.json({
      url: `${cdnBase}/amin-media/${objectPath}`,
      path: objectPath,
    });
  }

  const { data } = sb.storage.from("amin-media").getPublicUrl(objectPath);
  return NextResponse.json({ url: data.publicUrl, path: objectPath });
}

