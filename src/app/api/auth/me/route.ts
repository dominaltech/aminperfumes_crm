import { NextRequest, NextResponse } from "next/server";
import { getAuthStaff } from "@/lib/server/auth";
import { getPermissionsForStaffRole } from "@/lib/server/permissions";
import { getSupabaseAdmin } from "@/lib/server/supabase";
import { StaffRole } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = getAuthStaff(req);
  if (!auth) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const sb = getSupabaseAdmin();
  const { data: user } = await sb
    .from("User")
    .select("id, name, username, phone, role, isActive")
    .eq("id", auth.sub)
    .maybeSingle();

  if (!user || !user.isActive) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const role = user.role as StaffRole;
  const managerPermissions = await getPermissionsForStaffRole(role);

  return NextResponse.json({
    userId: user.id,
    role,
    type: "staff",
    user: {
      id: user.id,
      name: user.name,
      username: user.username,
      phone: user.phone,
      role,
    },
    managerPermissions,
  });
}

