import { NextResponse } from "next/server";
import { z } from "zod";
import { USER_ROLES } from "@/lib/constants";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const createUserSchema = z.object({
  nama_lengkap: z.string().trim().min(2, "Nama lengkap minimal 2 karakter"),
  email: z.string().trim().email("Format email tidak valid"),
  password: z.string().min(6, "Password minimal 6 karakter"),
  role: z.enum([USER_ROLES.OWNER, USER_ROLES.ADMIN_CABANG, USER_ROLES.KARYAWAN]),
  cabang_id: z.string().nullable().optional(),
  is_active: z.boolean().optional().default(true),
});

const updateUserSchema = z.object({
  id: z.string().uuid("ID akun tidak valid"),
  nama_lengkap: z.string().trim().min(2, "Nama lengkap minimal 2 karakter"),
  role: z.enum([USER_ROLES.OWNER, USER_ROLES.ADMIN_CABANG, USER_ROLES.KARYAWAN]),
  cabang_id: z.string().nullable().optional(),
  is_active: z.boolean(),
  password: z.string().optional(),
});

async function requireOwner() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      errorResponse: NextResponse.json(
        { error: "Sesi login tidak ditemukan." },
        { status: 401 }
      ),
    };
  }

  const { data: profile, error: profErr } = await supabase
    .from("profiles")
    .select("id, role, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (profErr || !profile || !profile.is_active) {
    return {
      errorResponse: NextResponse.json(
        { error: "Profil akun tidak aktif atau tidak ditemukan." },
        { status: 403 }
      ),
    };
  }

  if (profile.role !== USER_ROLES.OWNER) {
    return {
      errorResponse: NextResponse.json(
        { error: "Hanya Owner yang berhak mengelola akun pengguna." },
        { status: 403 }
      ),
    };
  }

  return { callerId: user.id, supabase };
}

export async function GET() {
  const auth = await requireOwner();
  if ("errorResponse" in auth && auth.errorResponse) {
    return auth.errorResponse;
  }

  return NextResponse.json({
    serviceRoleConfigured: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()),
  });
}

export async function POST(request: Request) {
  const auth = await requireOwner();
  if ("errorResponse" in auth && auth.errorResponse) {
    return auth.errorResponse;
  }

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      {
        error:
          "SUPABASE_SERVICE_ROLE_KEY belum diatur di .env.local. Tambahkan key tersebut lalu restart server.",
      },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data akun tidak valid." },
      { status: 400 }
    );
  }

  const { nama_lengkap, email, password, role, cabang_id, is_active } = parsed.data;
  const cleanEmail = email.toLowerCase();
  const cleanCabangId =
    cabang_id && cabang_id !== "none" ? cabang_id : null;

  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email: cleanEmail,
    password,
    email_confirm: true,
    user_metadata: {
      nama_lengkap,
      role,
    },
  });

  if (createErr || !created.user) {
    return NextResponse.json(
      { error: createErr?.message ?? "Gagal membuat akun auth baru." },
      { status: 400 }
    );
  }

  // Sinkronkan field lengkap pada public.profiles (trigger handle_new_user hanya mengisi dasar)
  const { data: profileData, error: profUpdErr } = await admin
    .from("profiles")
    .upsert({
      id: created.user.id,
      nama_lengkap,
      email: cleanEmail,
      role,
      cabang_id: cleanCabangId,
      is_active,
    })
    .select("*")
    .single();

  if (profUpdErr) {
    return NextResponse.json(
      {
        error:
          "Akun auth terbuat, tetapi gagal menyimpan profil: " + profUpdErr.message,
      },
      { status: 500 }
    );
  }

  return NextResponse.json({ profile: profileData }, { status: 201 });
}

export async function PATCH(request: Request) {
  const auth = await requireOwner();
  if ("errorResponse" in auth && auth.errorResponse) {
    return auth.errorResponse;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data pembaruan tidak valid." },
      { status: 400 }
    );
  }

  const { id, nama_lengkap, role, cabang_id, is_active, password } = parsed.data;

  if (password && password.trim().length > 0 && password.trim().length < 6) {
    return NextResponse.json(
      { error: "Password baru minimal 6 karakter." },
      { status: 400 }
    );
  }

  if (id === auth.callerId && (!is_active || role !== USER_ROLES.OWNER)) {
    return NextResponse.json(
      {
        error:
          "Anda tidak dapat menonaktifkan atau menurunkan role akun Owner yang sedang digunakan.",
      },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  if (password && password.trim().length >= 6 && !admin) {
    return NextResponse.json(
      {
        error:
          "SUPABASE_SERVICE_ROLE_KEY belum diatur di .env.local untuk mengubah password.",
      },
      { status: 503 }
    );
  }

  const cleanCabangId =
    cabang_id && cabang_id !== "none" ? cabang_id : null;

  if (admin) {
    const authPatch: {
      password?: string;
      user_metadata: { nama_lengkap: string; role: string };
    } = {
      user_metadata: { nama_lengkap, role },
    };
    if (password && password.trim().length >= 6) {
      authPatch.password = password.trim();
    }
    const { error: authUpdErr } = await admin.auth.admin.updateUserById(
      id,
      authPatch
    );
    if (authUpdErr) {
      return NextResponse.json(
        { error: "Gagal memperbarui auth user: " + authUpdErr.message },
        { status: 400 }
      );
    }
  }

  const dbClient = admin ?? auth.supabase;
  const { data: updatedProfile, error: profErr } = await dbClient
    .from("profiles")
    .update({
      nama_lengkap,
      role,
      cabang_id: cleanCabangId,
      is_active,
    })
    .eq("id", id)
    .select("*")
    .single();

  if (profErr) {
    return NextResponse.json(
      { error: "Gagal memperbarui profil: " + profErr.message },
      { status: 400 }
    );
  }

  // Sinkronkan nama di tabel pemilik dan karyawan yang tertaut ke akun ini
  await Promise.all([
    dbClient
      .from("pemilik")
      .update({ nama_pemilik: nama_lengkap })
      .eq("profile_id", id),
    dbClient
      .from("karyawan")
      .update({ nama_karyawan: nama_lengkap })
      .eq("profile_id", id),
  ]);

  return NextResponse.json({ profile: updatedProfile });
}
