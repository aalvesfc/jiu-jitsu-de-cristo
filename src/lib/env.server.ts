import "server-only";

export const envServidor = {
  get supabaseSecretKey(): string {
    const v = process.env.SUPABASE_SECRET_KEY;
    if (!v) throw new Error("Variável de ambiente ausente: SUPABASE_SECRET_KEY.");
    return v;
  },
  get hashSalt(): string {
    const v = process.env.HASH_SALT;
    if (!v || v.length < 16) throw new Error("HASH_SALT ausente ou curto demais (mínimo 16 caracteres).");
    return v;
  },
  /** Textos provisórios dos termos: só fora de produção e com opt-in explícito. */
  get permitirDocumentosProvisorios(): boolean {
    return (
      process.env.NODE_ENV !== "production" &&
      process.env.CJJ_PERMITIR_DOCUMENTOS_PROVISORIOS === "true"
    );
  },
};
