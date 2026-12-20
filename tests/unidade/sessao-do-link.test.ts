import { describe, expect, it } from "vitest";
import { amrVeioDoLink, VALIDADE_DO_LINK_SEGUNDOS } from "@/modules/auth/sessao-do-link";

const AGORA = 1_800_000_000;

describe("amrVeioDoLink: só quem abriu o link do e-mail define a senha", () => {
  it("aceita link de recuperação ou convite aberto há pouco", () => {
    for (const method of ["otp", "recovery", "invite", "magiclink"]) {
      expect(amrVeioDoLink([{ method, timestamp: AGORA - 60 }], AGORA)).toBe(true);
    }
  });

  it("recusa sessão de quem entrou com senha (computador com sessão aberta)", () => {
    expect(amrVeioDoLink([{ method: "password", timestamp: AGORA - 10 }], AGORA)).toBe(false);
  });

  it("recusa link aberto há mais de 15 minutos", () => {
    expect(amrVeioDoLink([{ method: "otp", timestamp: AGORA - VALIDADE_DO_LINK_SEGUNDOS - 1 }], AGORA)).toBe(false);
    expect(amrVeioDoLink([{ method: "otp", timestamp: AGORA - VALIDADE_DO_LINK_SEGUNDOS }], AGORA)).toBe(true);
  });

  it("recusa amr ausente, malformado ou com data no futuro", () => {
    expect(amrVeioDoLink(undefined, AGORA)).toBe(false);
    expect(amrVeioDoLink("otp", AGORA)).toBe(false);
    expect(amrVeioDoLink([{ method: "otp" }], AGORA)).toBe(false);
    expect(amrVeioDoLink([null], AGORA)).toBe(false);
    expect(amrVeioDoLink([{ method: "otp", timestamp: AGORA + 120 }], AGORA)).toBe(false);
  });
});
