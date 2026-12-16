import "server-only";
import { existsSync } from "node:fs";
import path from "node:path";

export const CAMINHO_LOGO = "/brand/LOGO.webp";

/** A logo oficial é colocada em public/brand/LOGO.webp (não é gerada pelo sistema). */
export function logoOficialDisponivel(): boolean {
  return existsSync(path.join(process.cwd(), "public", "brand", "LOGO.webp"));
}
