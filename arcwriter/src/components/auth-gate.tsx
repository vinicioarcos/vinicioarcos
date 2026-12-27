"use client";
import type { Session } from "@supabase/supabase-js";
import { useEffect, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { supabase } from "@/data/client";
import { Button, Field } from "./ui";

/** Sin Supabase configurado no hay cuentas: se trabaja en modo local. */
export function AuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  // false en el servidor y durante la hidratación, true después.
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);
  const [signup, setSignup] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  if (!mounted || (supabase && session === undefined)) return <p className="p-10 text-muted">Cargando…</p>;
  if (!supabase || session) return children;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    const credentials = { email, password };
    const { data, error } = signup ? await supabase!.auth.signUp(credentials) : await supabase!.auth.signInWithPassword(credentials);
    if (error) setMessage(error.message);
    else if (!data.session) setMessage("Revisa tu correo para confirmar la cuenta.");
    setBusy(false);
  }

  return (
    <main className="mx-auto mt-[12vh] w-full max-w-sm px-4">
      <h1 className="mb-6 font-serif text-3xl font-semibold">ARCWriter Studio</h1>
      <form onSubmit={submit} className="grid gap-3">
        <Field label="Correo"><input className="input" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Contraseña"><input className="input" type="password" required minLength={8} autoComplete={signup ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <Button type="submit" variant="primary" disabled={busy}>{signup ? "Crear cuenta" : "Entrar"}</Button>
        <p role="alert" className="text-sm text-danger">{message}</p>
        <Button onClick={() => { setSignup(!signup); setMessage(""); }}>{signup ? "Ya tengo cuenta" : "Crear una cuenta nueva"}</Button>
      </form>
    </main>
  );
}
