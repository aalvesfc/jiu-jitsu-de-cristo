"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, Eye, FilePlus2, Mail, Pencil, ShieldCheck, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Campo } from "@/components/ui/field";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FaixaBarra } from "@/components/marca/faixa";
import { buscarCep, mascararCep } from "@/lib/validacao/cep";
import { mascararTelefone } from "@/lib/validacao/telefone";
import { ESTADOS } from "@/modules/alunos/constantes";
import {
  aprovarVersaoDocumento,
  convidarUsuario,
  criarVersaoDocumento,
  definirAcessoUsuario,
  editarRascunho,
  reenviarConvite,
  salvarAcademia,
  salvarFaixa,
  salvarFormularioPublico,
  type ResultadoConfig,
} from "./acoes";

/** Executa a ação, mostra o retorno e atualiza a página; fecha o modal no sucesso. */
function useAcao(aoSucesso?: () => void) {
  const router = useRouter();
  const [pendente, iniciar] = React.useTransition();
  const [erro, setErro] = React.useState<string | null>(null);
  const rodar = (fn: () => Promise<ResultadoConfig>) => {
    setErro(null);
    iniciar(async () => {
      const r = await fn();
      if (!r.ok) {
        setErro(r.erro);
        return;
      }
      if (r.mensagem) toast.success(r.mensagem);
      aoSucesso?.();
      router.refresh();
    });
  };
  return { pendente, erro, rodar, setErro };
}

function ErroFormulario({ erro }: { erro: string | null }) {
  if (!erro) return null;
  return (
    <Alert variant="perigo">
      <AlertDescription>{erro}</AlertDescription>
    </Alert>
  );
}

function LinhaSwitch({
  id,
  rotulo,
  ajuda,
  marcado,
  aoMudar,
  desativado,
}: {
  id: string;
  rotulo: string;
  ajuda: string;
  marcado: boolean;
  aoMudar: (v: boolean) => void;
  desativado?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
      <div>
        <Label htmlFor={id}>{rotulo}</Label>
        <p id={`${id}-ajuda`} className="text-xs text-muted-foreground">
          {ajuda}
        </p>
      </div>
      <Switch id={id} aria-describedby={`${id}-ajuda`} checked={marcado} onCheckedChange={aoMudar} disabled={desativado} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Academia
// ---------------------------------------------------------------------------

export type ValoresAcademia = {
  nome: string;
  nome_abreviado: string;
  telefone: string;
  email: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  estado: string;
};

export function ModalAcademia({ valores }: { valores: ValoresAcademia }) {
  const [aberto, setAberto] = React.useState(false);
  const [v, setV] = React.useState(valores);
  const { pendente, erro, rodar } = useAcao(() => setAberto(false));
  const mudar = (k: keyof ValoresAcademia) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setV((a) => ({ ...a, [k]: e.target.value }));

  async function aoCep(cep: string) {
    if (cep.replace(/\D/g, "").length !== 8) return;
    const r = await buscarCep(cep);
    if (r) {
      setV((a) => ({
        ...a,
        logradouro: r.logradouro || a.logradouro,
        bairro: r.bairro || a.bairro,
        cidade: r.cidade || a.cidade,
        estado: r.estado || a.estado,
      }));
    }
  }

  return (
    <Dialog
      open={aberto}
      onOpenChange={(o) => {
        setAberto(o);
        if (o) setV(valores);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <Pencil /> Editar
        </Button>
      </DialogTrigger>
      <DialogContent tamanho="lg">
        <DialogHeader>
          <DialogTitle>Dados da academia</DialogTitle>
          <DialogDescription>Nome, contato e endereço usados no painel e nos relatórios.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            rodar(() => salvarAcademia(v));
          }}
        >
          <DialogBody className="grid grid-cols-1 gap-4 sm:grid-cols-6">
            <Campo id="ac-nome" rotulo="Nome" obrigatorio className="sm:col-span-4">
              <Input id="ac-nome" value={v.nome} onChange={mudar("nome")} maxLength={120} required />
            </Campo>
            <Campo id="ac-abrev" rotulo="Nome abreviado" obrigatorio className="sm:col-span-2">
              <Input id="ac-abrev" value={v.nome_abreviado} onChange={mudar("nome_abreviado")} maxLength={30} required />
            </Campo>
            <Campo id="ac-tel" rotulo="Telefone / WhatsApp" className="sm:col-span-3">
              <Input
                id="ac-tel"
                inputMode="tel"
                value={v.telefone}
                onChange={(e) => setV((a) => ({ ...a, telefone: mascararTelefone(e.target.value) }))}
              />
            </Campo>
            <Campo id="ac-email" rotulo="E-mail" className="sm:col-span-3">
              <Input id="ac-email" type="email" value={v.email} onChange={mudar("email")} />
            </Campo>
            <Campo id="ac-cep" rotulo="CEP" className="sm:col-span-2">
              <Input
                id="ac-cep"
                inputMode="numeric"
                value={v.cep}
                onChange={(e) => {
                  const cep = mascararCep(e.target.value);
                  setV((a) => ({ ...a, cep }));
                  void aoCep(cep);
                }}
              />
            </Campo>
            <Campo id="ac-log" rotulo="Logradouro" className="sm:col-span-4">
              <Input id="ac-log" value={v.logradouro} onChange={mudar("logradouro")} maxLength={150} />
            </Campo>
            <Campo id="ac-num" rotulo="Número" className="sm:col-span-2">
              <Input id="ac-num" value={v.numero} onChange={mudar("numero")} maxLength={20} />
            </Campo>
            <Campo id="ac-comp" rotulo="Complemento" className="sm:col-span-4">
              <Input id="ac-comp" value={v.complemento} onChange={mudar("complemento")} maxLength={80} />
            </Campo>
            <Campo id="ac-bairro" rotulo="Bairro" className="sm:col-span-2">
              <Input id="ac-bairro" value={v.bairro} onChange={mudar("bairro")} maxLength={80} />
            </Campo>
            <Campo id="ac-cidade" rotulo="Cidade" className="sm:col-span-3">
              <Input id="ac-cidade" value={v.cidade} onChange={mudar("cidade")} maxLength={80} />
            </Campo>
            <Campo id="ac-uf" rotulo="UF" className="sm:col-span-1">
              <NativeSelect id="ac-uf" value={v.estado} onChange={mudar("estado")}>
                <option value="">—</option>
                {ESTADOS.map((uf) => (
                  <option key={uf} value={uf}>
                    {uf}
                  </option>
                ))}
              </NativeSelect>
            </Campo>
            <div className="sm:col-span-6">
              <ErroFormulario erro={erro} />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="submit" carregando={pendente}>
              Salvar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Formulário público
// ---------------------------------------------------------------------------

export type CamposOpcionais = { sexo: boolean; cpf: boolean; email: boolean; endereco: boolean; peso_altura: boolean };

export type ValoresFormulario = {
  inscricoes_abertas: boolean;
  mensagem_boas_vindas: string;
  mensagem_confirmacao: string;
  campos_opcionais: CamposOpcionais;
};

export const ROTULOS_CAMPOS_OPCIONAIS: Record<keyof CamposOpcionais, string> = {
  sexo: "Sexo",
  cpf: "CPF",
  email: "E-mail",
  endereco: "Endereço (etapa inteira)",
  peso_altura: "Peso e altura",
};

export function ModalFormulario({ valores }: { valores: ValoresFormulario }) {
  const [aberto, setAberto] = React.useState(false);
  const [v, setV] = React.useState(valores);
  const { pendente, erro, rodar } = useAcao(() => setAberto(false));
  return (
    <Dialog
      open={aberto}
      onOpenChange={(o) => {
        setAberto(o);
        if (o) setV(valores);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <Pencil /> Editar
        </Button>
      </DialogTrigger>
      <DialogContent tamanho="lg">
        <DialogHeader>
          <DialogTitle>Formulário público</DialogTitle>
          <DialogDescription>Abertura das inscrições, mensagens e campos opcionais.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            rodar(() => salvarFormularioPublico(v));
          }}
        >
          <DialogBody className="flex flex-col gap-5">
            <LinhaSwitch
              id="fp-abertas"
              rotulo="Inscrições abertas"
              ajuda="Fechado, o link mostra um aviso e não aceita cadastros."
              marcado={v.inscricoes_abertas}
              aoMudar={(c) => setV((a) => ({ ...a, inscricoes_abertas: c }))}
            />
            <Campo id="fp-boas" rotulo="Mensagem de boas-vindas" ajuda="Aparece no topo do formulário.">
              <Textarea
                id="fp-boas"
                rows={3}
                maxLength={600}
                value={v.mensagem_boas_vindas}
                onChange={(e) => setV((a) => ({ ...a, mensagem_boas_vindas: e.target.value }))}
              />
            </Campo>
            <Campo id="fp-conf" rotulo="Mensagem de confirmação" obrigatorio ajuda="Exibida depois do envio.">
              <Textarea
                id="fp-conf"
                rows={3}
                maxLength={600}
                value={v.mensagem_confirmacao}
                onChange={(e) => setV((a) => ({ ...a, mensagem_confirmacao: e.target.value }))}
              />
            </Campo>
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-2 text-sm font-medium">Campos opcionais exibidos</legend>
              {(Object.keys(ROTULOS_CAMPOS_OPCIONAIS) as (keyof CamposOpcionais)[]).map((k) => (
                <label key={k} className="flex items-center gap-3 text-sm">
                  <Checkbox
                    checked={v.campos_opcionais[k]}
                    onCheckedChange={(c) =>
                      setV((a) => ({ ...a, campos_opcionais: { ...a.campos_opcionais, [k]: c === true } }))
                    }
                  />
                  {ROTULOS_CAMPOS_OPCIONAIS[k]}
                </label>
              ))}
              <p className="text-xs text-muted-foreground">
                Nome, data de nascimento, WhatsApp, saúde, contato de emergência, responsável (menores) e termos são sempre
                exigidos.
              </p>
            </fieldset>
            <ErroFormulario erro={erro} />
          </DialogBody>
          <DialogFooter>
            <Button type="submit" carregando={pendente}>
              Salvar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Faixas
// ---------------------------------------------------------------------------

export type FaixaConfig = {
  id: string;
  nome: string;
  categoria: string;
  cor_principal: string;
  cor_secundaria: string | null;
  padrao: string;
  cor_ponteira: string;
  max_graus: number;
  ativa: boolean;
};

export function ModalFaixa({ faixa }: { faixa: FaixaConfig }) {
  const [aberto, setAberto] = React.useState(false);
  const [graus, setGraus] = React.useState(String(faixa.max_graus));
  const [ativa, setAtiva] = React.useState(faixa.ativa);
  const { pendente, erro, rodar } = useAcao(() => setAberto(false));
  return (
    <Dialog
      open={aberto}
      onOpenChange={(o) => {
        setAberto(o);
        if (o) {
          setGraus(String(faixa.max_graus));
          setAtiva(faixa.ativa);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={`Editar ${faixa.nome}`}>
          <Pencil /> <span className="hidden sm:inline">Editar</span>
        </Button>
      </DialogTrigger>
      <DialogContent tamanho="sm">
        <DialogHeader>
          <DialogTitle>{faixa.nome}</DialogTitle>
          <DialogDescription>Limite de graus e disponibilidade no cadastro.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            rodar(() => salvarFaixa({ id: faixa.id, max_graus: graus, ativa }));
          }}
        >
          <DialogBody className="flex flex-col gap-5">
            <FaixaBarra faixa={faixa} graus={Math.min(Math.max(Number(graus) || 0, 0), 10)} className="w-full" altura={18} />
            <Campo id="fx-graus" rotulo="Quantidade máxima de graus" obrigatorio>
              <Input id="fx-graus" type="number" min={0} max={10} value={graus} onChange={(e) => setGraus(e.target.value)} />
            </Campo>
            <LinhaSwitch
              id="fx-ativa"
              rotulo="Disponível no cadastro"
              ajuda="Inativa, deixa de aparecer para novos cadastros. Quem já tem continua com ela."
              marcado={ativa}
              aoMudar={setAtiva}
            />
            <ErroFormulario erro={erro} />
          </DialogBody>
          <DialogFooter>
            <Button type="submit" carregando={pendente}>
              Salvar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Documentos legais
// ---------------------------------------------------------------------------

const MARCA_PROVISORIO = /TEXTO PROVISÓRIO|\[PROVISÓRIO/i;

export function ModalVersao({
  documentoId,
  documentoNome,
  rascunho,
  base,
}: {
  documentoId: string;
  documentoNome: string;
  /** Quando informado, edita este rascunho; senão cria uma nova versão. */
  rascunho?: { id: string; titulo: string; conteudo: string; versao: number };
  /** Texto de partida para uma nova versão (o da versão mais recente). */
  base?: { titulo: string; conteudo: string };
}) {
  const [aberto, setAberto] = React.useState(false);
  const inicial = rascunho ?? base ?? { titulo: documentoNome, conteudo: "" };
  const [titulo, setTitulo] = React.useState(inicial.titulo);
  const [conteudo, setConteudo] = React.useState(inicial.conteudo);
  const { pendente, erro, rodar } = useAcao(() => setAberto(false));
  return (
    <Dialog
      open={aberto}
      onOpenChange={(o) => {
        setAberto(o);
        if (o) {
          setTitulo(inicial.titulo);
          setConteudo(inicial.conteudo);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          {rascunho ? (
            <>
              <Pencil /> Editar rascunho
            </>
          ) : (
            <>
              <FilePlus2 /> Nova versão
            </>
          )}
        </Button>
      </DialogTrigger>
      <DialogContent tamanho="xl">
        <DialogHeader>
          <DialogTitle>{rascunho ? `${documentoNome} — rascunho v${rascunho.versao}` : `${documentoNome} — nova versão`}</DialogTitle>
          <DialogDescription>
            O texto só passa a valer depois de aprovado. Versões aprovadas não mudam: cada aceite fica ligado à versão que
            foi lida.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const dados = { titulo, conteudo };
            rodar(() => (rascunho ? editarRascunho(rascunho.id, dados) : criarVersaoDocumento(documentoId, dados)));
          }}
        >
          <DialogBody className="flex flex-col gap-4">
            <Campo id="dv-titulo" rotulo="Título" obrigatorio>
              <Input id="dv-titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={200} required />
            </Campo>
            <Campo id="dv-texto" rotulo="Texto" obrigatorio ajuda="Texto simples. Linhas em branco separam parágrafos.">
              <Textarea
                id="dv-texto"
                rows={16}
                value={conteudo}
                onChange={(e) => setConteudo(e.target.value)}
                maxLength={50000}
                className="font-mono text-sm"
                required
              />
            </Campo>
            {MARCA_PROVISORIO.test(conteudo) && (
              <Alert variant="alerta">
                <AlertDescription>
                  O texto ainda tem a marcação de texto provisório. Ele pode ser salvo como rascunho, mas só poderá ser
                  aprovado sem a marcação.
                </AlertDescription>
              </Alert>
            )}
            <ErroFormulario erro={erro} />
          </DialogBody>
          <DialogFooter>
            <Button type="submit" carregando={pendente}>
              {rascunho ? "Salvar rascunho" : "Criar rascunho"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ModalTexto({ titulo, conteudo, rotulo = "Ler" }: { titulo: string; conteudo: string; rotulo?: string }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">
          <Eye /> {rotulo}
        </Button>
      </DialogTrigger>
      <DialogContent tamanho="lg">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription className="sr-only">Texto completo do documento</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="text-sm leading-relaxed whitespace-pre-wrap">{conteudo}</div>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

export function BotaoAprovarVersao({ versaoId, versao, provisorio }: { versaoId: string; versao: number; provisorio: boolean }) {
  const [aberto, setAberto] = React.useState(false);
  const [confirmo, setConfirmo] = React.useState(false);
  const { pendente, erro, rodar } = useAcao(() => setAberto(false));
  return (
    <Dialog
      open={aberto}
      onOpenChange={(o) => {
        setAberto(o);
        setConfirmo(false);
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" disabled={provisorio} title={provisorio ? "Remova a marcação de texto provisório antes de aprovar" : undefined}>
          <ShieldCheck /> Aprovar v{versao}
        </Button>
      </DialogTrigger>
      <DialogContent tamanho="sm">
        <DialogHeader>
          <DialogTitle>Aprovar a versão {versao}?</DialogTitle>
          <DialogDescription>
            Ela substitui a versão vigente nos próximos cadastros. Os aceites anteriores continuam ligados à versão que foi
            lida.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          <label className="flex items-start gap-3 text-sm">
            <Checkbox checked={confirmo} onCheckedChange={(c) => setConfirmo(c === true)} className="mt-0.5" />
            Confirmo que este texto foi revisado e aprovado pelo responsável jurídico do CJJ.
          </label>
          <ErroFormulario erro={erro} />
        </DialogBody>
        <DialogFooter>
          <Button disabled={!confirmo} carregando={pendente} onClick={() => rodar(() => aprovarVersaoDocumento(versaoId))}>
            Aprovar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Usuários e acessos
// ---------------------------------------------------------------------------

export type FuncaoRef = { codigo: string; nome: string; descricao: string | null; permissoes: string[] };
export type PermissaoRef = { codigo: string; nome: string; descricao: string | null; modulo: string; sensivel: boolean };
export type UsuarioEquipe = {
  id: string;
  nome: string;
  email: string;
  ativo: boolean;
  ultimo_acesso: string | null;
  funcoes: string[];
  permissoes_extras: string[];
  permissoes_revogadas: string[];
};

function EscolhaFuncoes({
  funcoes,
  escolhidas,
  aoMudar,
}: {
  funcoes: FuncaoRef[];
  escolhidas: string[];
  aoMudar: (v: string[]) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">Funções</legend>
      {funcoes.map((f) => (
        <label
          key={f.codigo}
          className="flex items-start gap-3 rounded-lg border p-3 text-sm has-[[data-state=checked]]:border-foreground"
        >
          <Checkbox
            className="mt-0.5"
            checked={escolhidas.includes(f.codigo)}
            onCheckedChange={(c) => aoMudar(c === true ? [...escolhidas, f.codigo] : escolhidas.filter((x) => x !== f.codigo))}
          />
          <span className="flex flex-col">
            <span className="font-medium">{f.nome}</span>
            {f.descricao && <span className="text-xs text-muted-foreground">{f.descricao}</span>}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

export function ModalConvite({ funcoes }: { funcoes: FuncaoRef[] }) {
  const [aberto, setAberto] = React.useState(false);
  const [nome, setNome] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [escolhidas, setEscolhidas] = React.useState<string[]>([]);
  const { pendente, erro, rodar } = useAcao(() => setAberto(false));
  return (
    <Dialog
      open={aberto}
      onOpenChange={(o) => {
        setAberto(o);
        if (o) {
          setNome("");
          setEmail("");
          setEscolhidas(["administrativo"]);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <UserPlus /> Convidar
        </Button>
      </DialogTrigger>
      <DialogContent tamanho="md">
        <DialogHeader>
          <DialogTitle>Convidar para a equipe</DialogTitle>
          <DialogDescription>
            A pessoa recebe um e-mail para criar a própria senha. Não existe cadastro aberto para a equipe.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            rodar(() => convidarUsuario({ nome, email, funcoes: escolhidas }));
          }}
        >
          <DialogBody className="flex flex-col gap-4">
            <Campo id="cv-nome" rotulo="Nome completo" obrigatorio>
              <Input id="cv-nome" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={120} required autoComplete="off" />
            </Campo>
            <Campo id="cv-email" rotulo="E-mail" obrigatorio>
              <Input id="cv-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="off" />
            </Campo>
            <EscolhaFuncoes funcoes={funcoes} escolhidas={escolhidas} aoMudar={setEscolhidas} />
            <ErroFormulario erro={erro} />
          </DialogBody>
          <DialogFooter>
            <Button type="submit" carregando={pendente}>
              <Mail /> Enviar convite
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type Ajuste = "padrao" | "conceder" | "revogar";

function ajustesIniciais(u: UsuarioEquipe): Record<string, Ajuste> {
  const m: Record<string, Ajuste> = {};
  for (const p of u.permissoes_extras) m[p] = "conceder";
  for (const p of u.permissoes_revogadas) m[p] = "revogar";
  return m;
}

export function ModalAcesso({
  usuario,
  funcoes,
  permissoes,
  proprio,
}: {
  usuario: UsuarioEquipe;
  funcoes: FuncaoRef[];
  permissoes: PermissaoRef[];
  proprio: boolean;
}) {
  const [aberto, setAberto] = React.useState(false);
  const [escolhidas, setEscolhidas] = React.useState(usuario.funcoes);
  const [ativo, setAtivo] = React.useState(usuario.ativo && usuario.funcoes.length > 0);
  const [ajustes, setAjustes] = React.useState<Record<string, Ajuste>>(() => ajustesIniciais(usuario));
  const { pendente, erro, rodar } = useAcao(() => setAberto(false));

  const daFuncao = new Set(funcoes.filter((f) => escolhidas.includes(f.codigo)).flatMap((f) => f.permissoes));
  const modulos = Array.from(new Set(permissoes.map((p) => p.modulo)));

  return (
    <Dialog
      open={aberto}
      onOpenChange={(o) => {
        setAberto(o);
        if (o) {
          setEscolhidas(usuario.funcoes);
          setAtivo(usuario.ativo && usuario.funcoes.length > 0);
          setAjustes(ajustesIniciais(usuario));
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={`Editar acesso de ${usuario.nome || usuario.email}`}>
          <Pencil /> <span className="hidden sm:inline">Acesso</span>
        </Button>
      </DialogTrigger>
      <DialogContent tamanho="lg">
        <DialogHeader>
          <DialogTitle>Acesso de {usuario.nome || usuario.email}</DialogTitle>
          <DialogDescription>{usuario.email}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const extras = Object.entries(ajustes)
              .filter(([, a]) => a === "conceder")
              .map(([c]) => c);
            const revogadas = Object.entries(ajustes)
              .filter(([, a]) => a === "revogar")
              .map(([c]) => c);
            rodar(() => definirAcessoUsuario(usuario.id, { funcoes: escolhidas, extras, revogadas, ativo }));
          }}
        >
          <DialogBody className="flex flex-col gap-5">
            <LinhaSwitch
              id="us-ativo"
              rotulo="Acesso ativo"
              ajuda={proprio ? "Você não pode desativar o próprio acesso." : "Desativado, a pessoa não entra mais no painel."}
              marcado={ativo}
              aoMudar={setAtivo}
              desativado={proprio}
            />
            <EscolhaFuncoes funcoes={funcoes} escolhidas={escolhidas} aoMudar={setEscolhidas} />
            <fieldset className="flex flex-col gap-4">
              <legend className="mb-1 text-sm font-medium">Permissões individuais</legend>
              <p className="-mt-2 text-xs text-muted-foreground">
                Ajustes sobre o que as funções já concedem. &quot;Revogar&quot; vale mesmo que a função conceda.
              </p>
              {modulos.map((m) => (
                <div key={m} className="flex flex-col gap-2">
                  <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{m}</p>
                  {permissoes
                    .filter((p) => p.modulo === m)
                    .map((p) => {
                      const ajuste = ajustes[p.codigo] ?? "padrao";
                      const efetiva = ajuste === "conceder" || (ajuste === "padrao" && daFuncao.has(p.codigo));
                      return (
                        <div
                          key={p.codigo}
                          className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex min-w-0 flex-col">
                            <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                              {efetiva && <CheckCircle2 className="size-4 shrink-0 text-sucesso" aria-label="Tem esta permissão" />}
                              {p.nome}
                              {p.sensivel && <span className="rounded bg-alerta-suave px-1.5 text-[11px] font-medium">sensível</span>}
                            </span>
                            {p.descricao && <span className="text-xs text-muted-foreground">{p.descricao}</span>}
                          </div>
                          <NativeSelect
                            aria-label={`Ajuste de ${p.nome}`}
                            className="sm:w-44"
                            value={ajuste}
                            onChange={(e) => setAjustes((a) => ({ ...a, [p.codigo]: e.target.value as Ajuste }))}
                          >
                            <option value="padrao">{daFuncao.has(p.codigo) ? "Pela função (sim)" : "Pela função (não)"}</option>
                            <option value="conceder">Conceder</option>
                            <option value="revogar">Revogar</option>
                          </NativeSelect>
                        </div>
                      );
                    })}
                </div>
              ))}
            </fieldset>
            <ErroFormulario erro={erro} />
          </DialogBody>
          <DialogFooter>
            <Button type="submit" carregando={pendente}>
              Salvar acesso
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function BotaoReenviarConvite({ usuarioId }: { usuarioId: string }) {
  const { pendente, erro, rodar } = useAcao();
  React.useEffect(() => {
    if (erro) toast.error(erro);
  }, [erro]);
  return (
    <Button variant="ghost" size="sm" carregando={pendente} onClick={() => rodar(() => reenviarConvite(usuarioId))}>
      <Mail /> <span className="hidden sm:inline">Reenviar convite</span>
    </Button>
  );
}
