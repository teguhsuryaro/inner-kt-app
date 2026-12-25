"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Lock, Mail } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { APP_NAME, APP_SUBTITLE } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const supabase = createClient();
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (authError) {
        setError(
          authError.message === "Invalid login credentials"
            ? "Email atau kata sandi salah. Silakan periksa kembali."
            : authError.message
        );
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setError(
        "Gagal terhubung ke server autentikasi. Pastikan konfigurasi Supabase (.env.local) sudah benar."
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4 py-12">
      {/* Dekorasi geometris & ambient redup di latar (nyaman di mata) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full bg-amber-300/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -bottom-24 h-80 w-80 rounded-full bg-slate-300/25 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/4 right-[12%] hidden h-14 w-14 rotate-12 rounded-2xl border border-amber-300/40 bg-amber-100/35 md:block"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-1/4 left-[12%] hidden h-10 w-10 rounded-full border border-slate-300/60 bg-slate-200/40 md:block"
      />

      <div className="relative z-10 w-full max-w-[420px] space-y-7">
        <div className="flex flex-col items-center space-y-2.5 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-200/80 bg-white p-2 shadow-[0_6px_20px_-6px_rgba(248,152,28,0.28)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.svg"
              alt="Logo Kanal Tiga"
              className="h-full w-full object-contain"
            />
          </div>
          <div className="space-y-0.5">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              {APP_NAME}
            </h1>
            <p className="text-xs font-medium tracking-wide text-muted-foreground">
              {APP_SUBTITLE}
            </p>
          </div>
        </div>

        <Card className="rounded-3xl border-border/70 bg-card/95 p-2 shadow-[0_16px_44px_-16px_rgba(31,41,55,0.12),0_2px_6px_rgba(31,41,55,0.03)] backdrop-blur-sm">
          <CardHeader className="space-y-1.5 text-center pb-2">
            <CardTitle className="text-xl font-bold tracking-tight">
              Selamat Datang Kembali
            </CardTitle>
            <CardDescription className="text-xs sm:text-sm">
              Masuk dengan akun internal Kanal Tiga untuk melanjutkan.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-2">
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <Alert variant="destructive" className="rounded-xl">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="email" className="text-xs font-medium text-foreground/85">
                  Email
                </Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="nama@kanaltiga.id"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-10 pl-9.5"
                    required
                    autoComplete="email"
                    disabled={isLoading}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password" className="text-xs font-medium text-foreground/85">
                  Kata Sandi
                </Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="password"
                    type="password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-10 pl-9.5"
                    required
                    autoComplete="current-password"
                    disabled={isLoading}
                  />
                </div>
              </div>

              <Button
                type="submit"
                className="mt-1 h-10 w-full rounded-xl bg-[#EA8409] text-sm font-semibold text-white shadow-[0_6px_16px_-4px_rgba(234,132,9,0.45)] hover:bg-[#D97706]"
                disabled={isLoading}
              >
                {isLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Memproses...
                  </>
                ) : (
                  "Masuk ke Sistem"
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-muted-foreground/85">
          &copy; {new Date().getFullYear()} {APP_NAME} &mdash; {APP_SUBTITLE}
        </p>
      </div>
    </div>
  );
}
