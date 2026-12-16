import { z } from "zod";

/** Regra única de senha do painel (redefinição, convite e troca no perfil). */
export const senhaForte = z
  .string()
  .min(10, "Use pelo menos 10 caracteres.")
  .max(200)
  .regex(/[A-Za-z]/, "Inclua letras.")
  .regex(/\d/, "Inclua números.");

export const schemaSenha = z
  .object({ senha: senhaForte, confirmacao: z.string() })
  .refine((d) => d.senha === d.confirmacao, { path: ["confirmacao"], message: "As senhas não conferem." });
