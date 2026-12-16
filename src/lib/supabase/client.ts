"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/lib/supabase/tipos";
import { env } from "@/lib/env";

export function criarClienteNavegador() {
  return createBrowserClient<Database>(env.supabaseUrl, env.supabasePublishableKey);
}
