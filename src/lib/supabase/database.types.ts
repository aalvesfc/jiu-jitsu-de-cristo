export type Json = string | number | boolean | null | {
  [key: string]: Json | undefined;
} | Json[];
export type Database = {
  "public": {
    Tables: {
      "academias": {
        Row: {
          "ativa": boolean;
          "atualizado_em": string;
          "criado_em": string;
          "id": string;
          "nome": string;
          "nome_abreviado": string;
          "proxima_matricula": number;
          "proximo_codigo_professor": number;
          "sigla_matricula": string;
          "slug": string;
        };
        ComputedFields: never;
        Insert: {
          "ativa"?: boolean;
          "atualizado_em"?: string;
          "criado_em"?: string;
          "id"?: string;
          "nome": string;
          "nome_abreviado": string;
          "proxima_matricula"?: number;
          "proximo_codigo_professor"?: number;
          "sigla_matricula"?: string;
          "slug": string;
        };
        Update: {
          "ativa"?: boolean;
          "atualizado_em"?: string;
          "criado_em"?: string;
          "id"?: string;
          "nome"?: string;
          "nome_abreviado"?: string;
          "proxima_matricula"?: number;
          "proximo_codigo_professor"?: number;
          "sigla_matricula"?: string;
          "slug"?: string;
        };
        Relationships: [
        ];
      };
      "alunos": {
        Row: {
          "academia_id": string;
          "anonimizado_em": string | null;
          "aprovado_em": string | null;
          "aprovado_por": string | null;
          "atualizado_em": string;
          "atualizado_por": string | null;
          "autorizacao_responsavel": string;
          "canal_cadastro": string;
          "correcao_motivo": string | null;
          "correcao_solicitada": boolean;
          "correcao_solicitada_em": string | null;
          "cpf": string | null;
          "criado_em": string;
          "criado_por": string | null;
          "data_entrada": string | null;
          "data_nascimento": string;
          "duplicado_de": string | null;
          "duplicidade_status": string;
          "email": string | null;
          "foto_path": string | null;
          "id": string;
          "matricula": string | null;
          "nome": string;
          "nome_normalizado": string | null;
          "observacoes": string | null;
          "origem_conhecimento": string | null;
          "origem_outro": string | null;
          "sexo": string | null;
          "situacao": Database["public"]['Enums']["situacao_aluno"];
          "situacao_alterada_em": string;
          "situacao_motivo": string | null;
          "unidade_id": string | null;
          "usuario_id": string | null;
          "whatsapp": string | null;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "anonimizado_em"?: string | null;
          "aprovado_em"?: string | null;
          "aprovado_por"?: string | null;
          "atualizado_em"?: string;
          "atualizado_por"?: string | null;
          "autorizacao_responsavel"?: string;
          "canal_cadastro"?: string;
          "correcao_motivo"?: string | null;
          "correcao_solicitada"?: boolean;
          "correcao_solicitada_em"?: string | null;
          "cpf"?: string | null;
          "criado_em"?: string;
          "criado_por"?: string | null;
          "data_entrada"?: string | null;
          "data_nascimento": string;
          "duplicado_de"?: string | null;
          "duplicidade_status"?: string;
          "email"?: string | null;
          "foto_path"?: string | null;
          "id"?: string;
          "matricula"?: string | null;
          "nome": string;
          "nome_normalizado"?: never;
          "observacoes"?: string | null;
          "origem_conhecimento"?: string | null;
          "origem_outro"?: string | null;
          "sexo"?: string | null;
          "situacao"?: Database["public"]['Enums']["situacao_aluno"];
          "situacao_alterada_em"?: string;
          "situacao_motivo"?: string | null;
          "unidade_id"?: string | null;
          "usuario_id"?: string | null;
          "whatsapp"?: string | null;
        };
        Update: {
          "academia_id"?: string;
          "anonimizado_em"?: string | null;
          "aprovado_em"?: string | null;
          "aprovado_por"?: string | null;
          "atualizado_em"?: string;
          "atualizado_por"?: string | null;
          "autorizacao_responsavel"?: string;
          "canal_cadastro"?: string;
          "correcao_motivo"?: string | null;
          "correcao_solicitada"?: boolean;
          "correcao_solicitada_em"?: string | null;
          "cpf"?: string | null;
          "criado_em"?: string;
          "criado_por"?: string | null;
          "data_entrada"?: string | null;
          "data_nascimento"?: string;
          "duplicado_de"?: string | null;
          "duplicidade_status"?: string;
          "email"?: string | null;
          "foto_path"?: string | null;
          "id"?: string;
          "matricula"?: string | null;
          "nome"?: string;
          "nome_normalizado"?: never;
          "observacoes"?: string | null;
          "origem_conhecimento"?: string | null;
          "origem_outro"?: string | null;
          "sexo"?: string | null;
          "situacao"?: Database["public"]['Enums']["situacao_aluno"];
          "situacao_alterada_em"?: string;
          "situacao_motivo"?: string | null;
          "unidade_id"?: string | null;
          "usuario_id"?: string | null;
          "whatsapp"?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "alunos_academia_id_fkey";
            columns: [
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "academias";
            referencedColumns: [
              "id"
            ];
          },
          {
            foreignKeyName: "alunos_duplicado_de_fkey";
            columns: [
              "duplicado_de"
            ];
            isOneToOne: false;
            referencedRelation: "alunos";
            referencedColumns: [
              "id"
            ];
          },
          {
            foreignKeyName: "alunos_duplicado_de_fkey";
            columns: [
              "duplicado_de"
            ];
            isOneToOne: false;
            referencedRelation: "alunos_listagem";
            referencedColumns: [
              "id"
            ];
          },
          {
            foreignKeyName: "alunos_unidade_id_academia_id_fkey";
            columns: [
              "unidade_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "unidades";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "alunos_usuario_id_fkey";
            columns: [
              "usuario_id"
            ];
            isOneToOne: false;
            referencedRelation: "perfis";
            referencedColumns: [
              "id"
            ];
          }
        ];
      };
      "alunos_aceites": {
        Row: {
          "academia_id": string;
          "aceito_em": string;
          "aceito_por_nome": string;
          "aceito_por_tipo": string;
          "aluno_id": string;
          "decisao": string;
          "documento_versao_id": string;
          "forma_confirmacao": string;
          "id": string;
          "ip_hash": string | null;
          "motivo_revogacao": string | null;
          "registrado_por": string | null;
          "responsavel_id": string | null;
          "revogado_em": string | null;
          "revogado_por": string | null;
          "user_agent": string | null;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "aceito_em"?: string;
          "aceito_por_nome": string;
          "aceito_por_tipo": string;
          "aluno_id": string;
          "decisao"?: string;
          "documento_versao_id": string;
          "forma_confirmacao": string;
          "id"?: string;
          "ip_hash"?: string | null;
          "motivo_revogacao"?: string | null;
          "registrado_por"?: string | null;
          "responsavel_id"?: string | null;
          "revogado_em"?: string | null;
          "revogado_por"?: string | null;
          "user_agent"?: string | null;
        };
        Update: {
          "academia_id"?: string;
          "aceito_em"?: string;
          "aceito_por_nome"?: string;
          "aceito_por_tipo"?: string;
          "aluno_id"?: string;
          "decisao"?: string;
          "documento_versao_id"?: string;
          "forma_confirmacao"?: string;
          "id"?: string;
          "ip_hash"?: string | null;
          "motivo_revogacao"?: string | null;
          "registrado_por"?: string | null;
          "responsavel_id"?: string | null;
          "revogado_em"?: string | null;
          "revogado_por"?: string | null;
          "user_agent"?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "alunos_aceites_aluno_id_academia_id_fkey";
            columns: [
              "aluno_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "alunos";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "alunos_aceites_aluno_id_academia_id_fkey";
            columns: [
              "aluno_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "alunos_listagem";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "alunos_aceites_documento_versao_id_academia_id_fkey";
            columns: [
              "documento_versao_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "documentos_legais_versoes";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "alunos_aceites_responsavel_id_academia_id_fkey";
            columns: [
              "responsavel_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "responsaveis";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          }
        ];
      };
      "alunos_contatos_emergencia": {
        Row: {
          "academia_id": string;
          "aluno_id": string;
          "atualizado_em": string;
          "criado_em": string;
          "id": string;
          "nome": string;
          "ordem": number;
          "relacionamento": string | null;
          "telefone": string;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "aluno_id": string;
          "atualizado_em"?: string;
          "criado_em"?: string;
          "id"?: string;
          "nome": string;
          "ordem"?: number;
          "relacionamento"?: string | null;
          "telefone": string;
        };
        Update: {
          "academia_id"?: string;
          "aluno_id"?: string;
          "atualizado_em"?: string;
          "criado_em"?: string;
          "id"?: string;
          "nome"?: string;
          "ordem"?: number;
          "relacionamento"?: string | null;
          "telefone"?: string;
        };
        Relationships: [
          {
            foreignKeyName: "alunos_contatos_emergencia_aluno_id_academia_id_fkey";
            columns: [
              "aluno_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "alunos";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "alunos_contatos_emergencia_aluno_id_academia_id_fkey";
            columns: [
              "aluno_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "alunos_listagem";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          }
        ];
      };
      "alunos_documentos": {
        Row: {
          "academia_id": string;
          "aluno_id": string;
          "criado_em": string;
          "criado_por": string | null;
          "id": string;
          "mime_type": string;
          "removido_em": string | null;
          "removido_por": string | null;
          "storage_path": string;
          "tamanho_bytes": number;
          "titulo": string;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "aluno_id": string;
          "criado_em"?: string;
          "criado_por"?: string | null;
          "id"?: string;
          "mime_type": string;
          "removido_em"?: string | null;
          "removido_por"?: string | null;
          "storage_path": string;
          "tamanho_bytes": number;
          "titulo": string;
        };
        Update: {
          "academia_id"?: string;
          "aluno_id"?: string;
          "criado_em"?: string;
          "criado_por"?: string | null;
          "id"?: string;
          "mime_type"?: string;
          "removido_em"?: string | null;
          "removido_por"?: string | null;
          "storage_path"?: string;
          "tamanho_bytes"?: number;
          "titulo"?: string;
        };
        Relationships: [
          {
            foreignKeyName: "alunos_documentos_aluno_id_academia_id_fkey";
            columns: [
              "aluno_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "alunos";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "alunos_documentos_aluno_id_academia_id_fkey";
            columns: [
              "aluno_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "alunos_listagem";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          }
        ];
      };
      "alunos_enderecos": {
        Row: {
          "academia_id": string;
          "aluno_id": string;
          "atualizado_em": string;
          "atualizado_por": string | null;
          "bairro": string | null;
          "cep": string | null;
          "cidade": string | null;
          "complemento": string | null;
          "estado": string | null;
          "logradouro": string | null;
          "numero": string | null;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "aluno_id": string;
          "atualizado_em"?: string;
          "atualizado_por"?: string | null;
          "bairro"?: string | null;
          "cep"?: string | null;
          "cidade"?: string | null;
          "complemento"?: string | null;
          "estado"?: string | null;
          "logradouro"?: string | null;
          "numero"?: string | null;
        };
        Update: {
          "academia_id"?: string;
          "aluno_id"?: string;
          "atualizado_em"?: string;
          "atualizado_por"?: string | null;
          "bairro"?: string | null;
          "cep"?: string | null;
          "cidade"?: string | null;
          "complemento"?: string | null;
          "estado"?: string | null;
          "logradouro"?: string | null;
          "numero"?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "alunos_enderecos_aluno_id_academia_id_fkey";
            columns: [
              "aluno_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "alunos";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "alunos_enderecos_aluno_id_academia_id_fkey";
            columns: [
              "aluno_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "alunos_listagem";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          }
        ];
      };
      "alunos_historico": {
        Row: {
          "academia_id": string;
          "aluno_id": string;
          "criado_em": string;
          "dados": NonNullable<Json>;
          "descricao": string;
          "id": string;
          "tipo": string;
          "usuario_id": string | null;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "aluno_id": string;
          "criado_em"?: string;
          "dados"?: NonNullable<Json>;
          "descricao": string;
          "id"?: string;
          "tipo": string;
          "usuario_id"?: string | null;
        };
        Update: {
          "academia_id"?: string;
          "aluno_id"?: string;
          "criado_em"?: string;
          "dados"?: NonNullable<Json>;
          "descricao"?: string;
          "id"?: string;
          "tipo"?: string;
          "usuario_id"?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "alunos_historico_aluno_id_academia_id_fkey";
            columns: [
              "aluno_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "alunos";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "alunos_historico_aluno_id_academia_id_fkey";
            columns: [
              "aluno_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "alunos_listagem";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          }
        ];
      };
      "alunos_objetivos": {
        Row: {
          "academia_id": string;
          "aluno_id": string;
          "objetivo_id": string;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "aluno_id": string;
          "objetivo_id": string;
        };
        Update: {
          "academia_id"?: string;
          "aluno_id"?: string;
          "objetivo_id"?: string;
        };
        Relationships: [
          {
            foreignKeyName: "alunos_objetivos_aluno_id_academia_id_fkey";
            columns: [
              "aluno_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "alunos";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "alunos_objetivos_aluno_id_academia_id_fkey";
            columns: [
              "aluno_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "alunos_listagem";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "alunos_objetivos_objetivo_id_academia_id_fkey";
            columns: [
              "objetivo_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "objetivos_esportivos";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          }
        ];
      };
      "alunos_observacoes": {
        Row: {
          "academia_id": string;
          "aluno_id": string;
          "criado_em": string;
          "criado_por": string | null;
          "id": string;
          "texto": string;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "aluno_id": string;
          "criado_em"?: string;
          "criado_por"?: string | null;
          "id"?: string;
          "texto": string;
        };
        Update: {
          "academia_id"?: string;
          "aluno_id"?: string;
          "criado_em"?: string;
          "criado_por"?: string | null;
          "id"?: string;
          "texto"?: string;
        };
        Relationships: [
          {
            foreignKeyName: "alunos_observacoes_aluno_id_academia_id_fkey";
            columns: [
              "aluno_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "alunos";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "alunos_observacoes_aluno_id_academia_id_fkey";
            columns: [
              "aluno_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "alunos_listagem";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          }
        ];
      };
      "alunos_perfil_esportivo": {
        Row: {
          "academia_anterior": string | null;
          "academia_id": string;
          "altura_cm": number | null;
          "aluno_id": string;
          "atualizado_em": string;
          "atualizado_por": string | null;
          "faixa_declarada_id": string | null;
          "faixa_validada_id": string | null;
          "graduacao_validada_em": string | null;
          "graduacao_validada_por": string | null;
          "graus_declarados": number;
          "graus_validados": number | null;
          "ja_praticou": boolean;
          "objetivo_outro": string | null;
          "peso_kg": number | null;
          "tempo_experiencia": string | null;
        };
        ComputedFields: never;
        Insert: {
          "academia_anterior"?: string | null;
          "academia_id": string;
          "altura_cm"?: number | null;
          "aluno_id": string;
          "atualizado_em"?: string;
          "atualizado_por"?: string | null;
          "faixa_declarada_id"?: string | null;
          "faixa_validada_id"?: string | null;
          "graduacao_validada_em"?: string | null;
          "graduacao_validada_por"?: string | null;
          "graus_declarados"?: number;
          "graus_validados"?: number | null;
          "ja_praticou"?: boolean;
          "objetivo_outro"?: string | null;
          "peso_kg"?: number | null;
          "tempo_experiencia"?: string | null;
        };
        Update: {
          "academia_anterior"?: string | null;
          "academia_id"?: string;
          "altura_cm"?: number | null;
          "aluno_id"?: string;
          "atualizado_em"?: string;
          "atualizado_por"?: string | null;
          "faixa_declarada_id"?: string | null;
          "faixa_validada_id"?: string | null;
          "graduacao_validada_em"?: string | null;
          "graduacao_validada_por"?: string | null;
          "graus_declarados"?: number;
          "graus_validados"?: number | null;
          "ja_praticou"?: boolean;
          "objetivo_outro"?: string | null;
          "peso_kg"?: number | null;
          "tempo_experiencia"?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "alunos_perfil_esportivo_aluno_id_academia_id_fkey";
            columns: [
              "aluno_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "alunos";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "alunos_perfil_esportivo_aluno_id_academia_id_fkey";
            columns: [
              "aluno_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "alunos_listagem";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "alunos_perfil_esportivo_faixa_declarada_id_academia_id_fkey";
            columns: [
              "faixa_declarada_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "faixas";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "alunos_perfil_esportivo_faixa_validada_id_academia_id_fkey";
            columns: [
              "faixa_validada_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "faixas";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          }
        ];
      };
      "alunos_responsaveis": {
        Row: {
          "academia_id": string;
          "aluno_id": string;
          "criado_em": string;
          "criado_por": string | null;
          "parentesco": string | null;
          "principal": boolean;
          "responsavel_id": string;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "aluno_id": string;
          "criado_em"?: string;
          "criado_por"?: string | null;
          "parentesco"?: string | null;
          "principal"?: boolean;
          "responsavel_id": string;
        };
        Update: {
          "academia_id"?: string;
          "aluno_id"?: string;
          "criado_em"?: string;
          "criado_por"?: string | null;
          "parentesco"?: string | null;
          "principal"?: boolean;
          "responsavel_id"?: string;
        };
        Relationships: [
          {
            foreignKeyName: "alunos_responsaveis_aluno_id_academia_id_fkey";
            columns: [
              "aluno_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "alunos";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "alunos_responsaveis_aluno_id_academia_id_fkey";
            columns: [
              "aluno_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "alunos_listagem";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "alunos_responsaveis_responsavel_id_academia_id_fkey";
            columns: [
              "responsavel_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "responsaveis";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          }
        ];
      };
      "alunos_saude": {
        Row: {
          "academia_id": string;
          "aluno_id": string;
          "atualizado_em": string;
          "atualizado_por": string | null;
          "condicao_descricao": string | null;
          "cuidados_complementares": string | null;
          "lesao_descricao": string | null;
          "possui_condicao": boolean;
          "possui_lesao": boolean;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "aluno_id": string;
          "atualizado_em"?: string;
          "atualizado_por"?: string | null;
          "condicao_descricao"?: string | null;
          "cuidados_complementares"?: string | null;
          "lesao_descricao"?: string | null;
          "possui_condicao"?: boolean;
          "possui_lesao"?: boolean;
        };
        Update: {
          "academia_id"?: string;
          "aluno_id"?: string;
          "atualizado_em"?: string;
          "atualizado_por"?: string | null;
          "condicao_descricao"?: string | null;
          "cuidados_complementares"?: string | null;
          "lesao_descricao"?: string | null;
          "possui_condicao"?: boolean;
          "possui_lesao"?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "alunos_saude_aluno_id_academia_id_fkey";
            columns: [
              "aluno_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "alunos";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "alunos_saude_aluno_id_academia_id_fkey";
            columns: [
              "aluno_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "alunos_listagem";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          }
        ];
      };
      "autorizacoes_responsavel": {
        Row: {
          "academia_id": string;
          "aluno_id": string;
          "confirmada_em": string | null;
          "criado_em": string;
          "criado_por": string | null;
          "expira_em": string;
          "id": string;
          "responsavel_id": string;
          "status": string;
          "token_hash": string;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "aluno_id": string;
          "confirmada_em"?: string | null;
          "criado_em"?: string;
          "criado_por"?: string | null;
          "expira_em": string;
          "id"?: string;
          "responsavel_id": string;
          "status"?: string;
          "token_hash": string;
        };
        Update: {
          "academia_id"?: string;
          "aluno_id"?: string;
          "confirmada_em"?: string | null;
          "criado_em"?: string;
          "criado_por"?: string | null;
          "expira_em"?: string;
          "id"?: string;
          "responsavel_id"?: string;
          "status"?: string;
          "token_hash"?: string;
        };
        Relationships: [
          {
            foreignKeyName: "autorizacoes_responsavel_aluno_id_academia_id_fkey";
            columns: [
              "aluno_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "alunos";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "autorizacoes_responsavel_aluno_id_academia_id_fkey";
            columns: [
              "aluno_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "alunos_listagem";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "autorizacoes_responsavel_responsavel_id_academia_id_fkey";
            columns: [
              "responsavel_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "responsaveis";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          }
        ];
      };
      "configuracoes_academia": {
        Row: {
          "academia_id": string;
          "atualizado_em": string;
          "atualizado_por": string | null;
          "bairro": string | null;
          "campos_opcionais": NonNullable<Json>;
          "cep": string | null;
          "cidade": string | null;
          "complemento": string | null;
          "email": string | null;
          "estado": string | null;
          "financeiro_conta_exclusiva": boolean;
          "financeiro_titulares": (string)[];
          "inscricoes_abertas": boolean;
          "logo_path": string | null;
          "logradouro": string | null;
          "mensagem_boas_vindas": string;
          "mensagem_confirmacao": string;
          "numero": string | null;
          "telefone": string | null;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "atualizado_em"?: string;
          "atualizado_por"?: string | null;
          "bairro"?: string | null;
          "campos_opcionais"?: NonNullable<Json>;
          "cep"?: string | null;
          "cidade"?: string | null;
          "complemento"?: string | null;
          "email"?: string | null;
          "estado"?: string | null;
          "financeiro_conta_exclusiva"?: boolean;
          "financeiro_titulares"?: (string)[];
          "inscricoes_abertas"?: boolean;
          "logo_path"?: string | null;
          "logradouro"?: string | null;
          "mensagem_boas_vindas"?: string;
          "mensagem_confirmacao"?: string;
          "numero"?: string | null;
          "telefone"?: string | null;
        };
        Update: {
          "academia_id"?: string;
          "atualizado_em"?: string;
          "atualizado_por"?: string | null;
          "bairro"?: string | null;
          "campos_opcionais"?: NonNullable<Json>;
          "cep"?: string | null;
          "cidade"?: string | null;
          "complemento"?: string | null;
          "email"?: string | null;
          "estado"?: string | null;
          "financeiro_conta_exclusiva"?: boolean;
          "financeiro_titulares"?: (string)[];
          "inscricoes_abertas"?: boolean;
          "logo_path"?: string | null;
          "logradouro"?: string | null;
          "mensagem_boas_vindas"?: string;
          "mensagem_confirmacao"?: string;
          "numero"?: string | null;
          "telefone"?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "configuracoes_academia_academia_id_fkey";
            columns: [
              "academia_id"
            ];
            isOneToOne: true;
            referencedRelation: "academias";
            referencedColumns: [
              "id"
            ];
          }
        ];
      };
      "documentos_legais": {
        Row: {
          "academia_id": string;
          "aceite_menor_por": string;
          "aplica_a": string;
          "ativo": boolean;
          "codigo": string;
          "descricao": string | null;
          "id": string;
          "nome": string;
          "obrigatorio": boolean;
          "ordem": number;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "aceite_menor_por"?: string;
          "aplica_a"?: string;
          "ativo"?: boolean;
          "codigo": string;
          "descricao"?: string | null;
          "id"?: string;
          "nome": string;
          "obrigatorio"?: boolean;
          "ordem"?: number;
        };
        Update: {
          "academia_id"?: string;
          "aceite_menor_por"?: string;
          "aplica_a"?: string;
          "ativo"?: boolean;
          "codigo"?: string;
          "descricao"?: string | null;
          "id"?: string;
          "nome"?: string;
          "obrigatorio"?: boolean;
          "ordem"?: number;
        };
        Relationships: [
          {
            foreignKeyName: "documentos_legais_academia_id_fkey";
            columns: [
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "academias";
            referencedColumns: [
              "id"
            ];
          }
        ];
      };
      "documentos_legais_versoes": {
        Row: {
          "academia_id": string;
          "aprovado_em": string | null;
          "aprovado_por": string | null;
          "conteudo": string;
          "criado_em": string;
          "criado_por": string | null;
          "documento_id": string;
          "id": string;
          "provisorio": boolean;
          "status": string;
          "titulo": string;
          "versao": number;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "aprovado_em"?: string | null;
          "aprovado_por"?: string | null;
          "conteudo": string;
          "criado_em"?: string;
          "criado_por"?: string | null;
          "documento_id": string;
          "id"?: string;
          "provisorio"?: boolean;
          "status"?: string;
          "titulo": string;
          "versao": number;
        };
        Update: {
          "academia_id"?: string;
          "aprovado_em"?: string | null;
          "aprovado_por"?: string | null;
          "conteudo"?: string;
          "criado_em"?: string;
          "criado_por"?: string | null;
          "documento_id"?: string;
          "id"?: string;
          "provisorio"?: boolean;
          "status"?: string;
          "titulo"?: string;
          "versao"?: number;
        };
        Relationships: [
          {
            foreignKeyName: "documentos_legais_versoes_documento_id_academia_id_fkey";
            columns: [
              "documento_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "documentos_legais";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          }
        ];
      };
      "faixas": {
        Row: {
          "academia_id": string;
          "ativa": boolean;
          "atualizado_em": string;
          "categoria": string;
          "codigo": string;
          "cor_ponteira": string;
          "cor_principal": string;
          "cor_secundaria": string | null;
          "criado_em": string;
          "id": string;
          "max_graus": number;
          "nome": string;
          "ordem": number;
          "padrao": string;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "ativa"?: boolean;
          "atualizado_em"?: string;
          "categoria": string;
          "codigo": string;
          "cor_ponteira"?: string;
          "cor_principal": string;
          "cor_secundaria"?: string | null;
          "criado_em"?: string;
          "id"?: string;
          "max_graus"?: number;
          "nome": string;
          "ordem": number;
          "padrao"?: string;
        };
        Update: {
          "academia_id"?: string;
          "ativa"?: boolean;
          "atualizado_em"?: string;
          "categoria"?: string;
          "codigo"?: string;
          "cor_ponteira"?: string;
          "cor_principal"?: string;
          "cor_secundaria"?: string | null;
          "criado_em"?: string;
          "id"?: string;
          "max_graus"?: number;
          "nome"?: string;
          "ordem"?: number;
          "padrao"?: string;
        };
        Relationships: [
          {
            foreignKeyName: "faixas_academia_id_fkey";
            columns: [
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "academias";
            referencedColumns: [
              "id"
            ];
          }
        ];
      };
      "financeiro_comprovantes": {
        Row: {
          "academia_id": string;
          "caminho_arquivo": string;
          "criado_em": string;
          "criado_por": string | null;
          "id": string;
          "movimentacao_id": string;
          "nome_arquivo": string;
          "removido_em": string | null;
          "removido_por": string | null;
          "tamanho_arquivo": number;
          "tipo_arquivo": string;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "caminho_arquivo": string;
          "criado_em"?: string;
          "criado_por"?: string | null;
          "id"?: string;
          "movimentacao_id": string;
          "nome_arquivo": string;
          "removido_em"?: string | null;
          "removido_por"?: string | null;
          "tamanho_arquivo": number;
          "tipo_arquivo": string;
        };
        Update: {
          "academia_id"?: string;
          "caminho_arquivo"?: string;
          "criado_em"?: string;
          "criado_por"?: string | null;
          "id"?: string;
          "movimentacao_id"?: string;
          "nome_arquivo"?: string;
          "removido_em"?: string | null;
          "removido_por"?: string | null;
          "tamanho_arquivo"?: number;
          "tipo_arquivo"?: string;
        };
        Relationships: [
          {
            foreignKeyName: "financeiro_comprovantes_movimentacao_id_academia_id_fkey";
            columns: [
              "movimentacao_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "financeiro_listagem";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "financeiro_comprovantes_movimentacao_id_academia_id_fkey";
            columns: [
              "movimentacao_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "financeiro_movimentacoes";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          }
        ];
      };
      "financeiro_contas": {
        Row: {
          "academia_id": string;
          "agencia": string;
          "apelido": string;
          "ativa": boolean;
          "atualizado_em": string;
          "banco_codigo": string | null;
          "banco_nome": string;
          "conta": string;
          "criado_em": string;
          "criado_por": string | null;
          "desativado_em": string | null;
          "desativado_por": string | null;
          "id": string;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "agencia": string;
          "apelido": string;
          "ativa"?: boolean;
          "atualizado_em"?: string;
          "banco_codigo"?: string | null;
          "banco_nome": string;
          "conta": string;
          "criado_em"?: string;
          "criado_por"?: string | null;
          "desativado_em"?: string | null;
          "desativado_por"?: string | null;
          "id"?: string;
        };
        Update: {
          "academia_id"?: string;
          "agencia"?: string;
          "apelido"?: string;
          "ativa"?: boolean;
          "atualizado_em"?: string;
          "banco_codigo"?: string | null;
          "banco_nome"?: string;
          "conta"?: string;
          "criado_em"?: string;
          "criado_por"?: string | null;
          "desativado_em"?: string | null;
          "desativado_por"?: string | null;
          "id"?: string;
        };
        Relationships: [
          {
            foreignKeyName: "financeiro_contas_academia_id_fkey";
            columns: [
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "academias";
            referencedColumns: [
              "id"
            ];
          }
        ];
      };
      "financeiro_importacao_documentos": {
        Row: {
          "academia_id": string;
          "cadastradas": number;
          "caminho_arquivo": string | null;
          "criado_em": string;
          "duplicidades": number;
          "id": string;
          "ignoradas": number;
          "importacao_id": string;
          "mensagem": string | null;
          "nome_arquivo": string;
          "pendencias": number;
          "processado_em": string | null;
          "sha256": string;
          "status": string;
          "tamanho_arquivo": number;
          "tipo_arquivo": string;
          "tipo_documento": string | null;
          "total_entradas": number;
          "total_saidas": number;
          "transferencias_internas": number;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "cadastradas"?: number;
          "caminho_arquivo"?: string | null;
          "criado_em"?: string;
          "duplicidades"?: number;
          "id"?: string;
          "ignoradas"?: number;
          "importacao_id": string;
          "mensagem"?: string | null;
          "nome_arquivo": string;
          "pendencias"?: number;
          "processado_em"?: string | null;
          "sha256": string;
          "status"?: string;
          "tamanho_arquivo": number;
          "tipo_arquivo": string;
          "tipo_documento"?: string | null;
          "total_entradas"?: number;
          "total_saidas"?: number;
          "transferencias_internas"?: number;
        };
        Update: {
          "academia_id"?: string;
          "cadastradas"?: number;
          "caminho_arquivo"?: string | null;
          "criado_em"?: string;
          "duplicidades"?: number;
          "id"?: string;
          "ignoradas"?: number;
          "importacao_id"?: string;
          "mensagem"?: string | null;
          "nome_arquivo"?: string;
          "pendencias"?: number;
          "processado_em"?: string | null;
          "sha256"?: string;
          "status"?: string;
          "tamanho_arquivo"?: number;
          "tipo_arquivo"?: string;
          "tipo_documento"?: string | null;
          "total_entradas"?: number;
          "total_saidas"?: number;
          "transferencias_internas"?: number;
        };
        Relationships: [
          {
            foreignKeyName: "financeiro_importacao_documentos_importacao_id_academia_id_fkey";
            columns: [
              "importacao_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "financeiro_importacoes";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          }
        ];
      };
      "financeiro_importacoes": {
        Row: {
          "academia_id": string;
          "criado_em": string;
          "criado_por": string | null;
          "id": string;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "criado_em"?: string;
          "criado_por"?: string | null;
          "id"?: string;
        };
        Update: {
          "academia_id"?: string;
          "criado_em"?: string;
          "criado_por"?: string | null;
          "id"?: string;
        };
        Relationships: [
          {
            foreignKeyName: "financeiro_importacoes_academia_id_fkey";
            columns: [
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "academias";
            referencedColumns: [
              "id"
            ];
          }
        ];
      };
      "financeiro_movimentacoes": {
        Row: {
          "academia_id": string;
          "atualizado_em": string;
          "atualizado_por": string | null;
          "banco_destino": string | null;
          "banco_origem": string | null;
          "cancelado_em": string | null;
          "cancelado_por": string | null;
          "chave_envio": string | null;
          "codigo_autenticacao": string | null;
          "criado_em": string;
          "criado_por": string | null;
          "data_movimentacao": string;
          "descricao": string;
          "descricao_normalizada": string | null;
          "e2e_id": string | null;
          "forma_pagamento": string;
          "hora_movimentacao": string | null;
          "id": string;
          "identificador_transacao": string | null;
          "importacao_documento_id": string | null;
          "motivo_cancelamento": string | null;
          "nome_normalizado": string | null;
          "nome_pessoa": string | null;
          "observacoes": string | null;
          "origem": string;
          "status": string;
          "tipo": string;
          "valor": number;
          "_financeiro_foto": Json | null;
        };
        ComputedFields: "_financeiro_foto";
        Insert: {
          "academia_id": string;
          "atualizado_em"?: string;
          "atualizado_por"?: string | null;
          "banco_destino"?: string | null;
          "banco_origem"?: string | null;
          "cancelado_em"?: string | null;
          "cancelado_por"?: string | null;
          "chave_envio"?: string | null;
          "codigo_autenticacao"?: string | null;
          "criado_em"?: string;
          "criado_por"?: string | null;
          "data_movimentacao": string;
          "descricao": string;
          "descricao_normalizada"?: never;
          "e2e_id"?: string | null;
          "forma_pagamento": string;
          "hora_movimentacao"?: string | null;
          "id"?: string;
          "identificador_transacao"?: string | null;
          "importacao_documento_id"?: string | null;
          "motivo_cancelamento"?: string | null;
          "nome_normalizado"?: never;
          "nome_pessoa"?: string | null;
          "observacoes"?: string | null;
          "origem"?: string;
          "status"?: string;
          "tipo": string;
          "valor": number;
        };
        Update: {
          "academia_id"?: string;
          "atualizado_em"?: string;
          "atualizado_por"?: string | null;
          "banco_destino"?: string | null;
          "banco_origem"?: string | null;
          "cancelado_em"?: string | null;
          "cancelado_por"?: string | null;
          "chave_envio"?: string | null;
          "codigo_autenticacao"?: string | null;
          "criado_em"?: string;
          "criado_por"?: string | null;
          "data_movimentacao"?: string;
          "descricao"?: string;
          "descricao_normalizada"?: never;
          "e2e_id"?: string | null;
          "forma_pagamento"?: string;
          "hora_movimentacao"?: string | null;
          "id"?: string;
          "identificador_transacao"?: string | null;
          "importacao_documento_id"?: string | null;
          "motivo_cancelamento"?: string | null;
          "nome_normalizado"?: never;
          "nome_pessoa"?: string | null;
          "observacoes"?: string | null;
          "origem"?: string;
          "status"?: string;
          "tipo"?: string;
          "valor"?: number;
        };
        Relationships: [
          {
            foreignKeyName: "financeiro_mov_importacao_doc";
            columns: [
              "importacao_documento_id"
            ];
            isOneToOne: false;
            referencedRelation: "financeiro_importacao_documentos";
            referencedColumns: [
              "id"
            ];
          },
          {
            foreignKeyName: "financeiro_movimentacoes_academia_id_fkey";
            columns: [
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "academias";
            referencedColumns: [
              "id"
            ];
          }
        ];
      };
      "financeiro_pendencias": {
        Row: {
          "academia_id": string;
          "criado_em": string;
          "dados": NonNullable<Json>;
          "documento_id": string;
          "id": string;
          "motivo": string;
          "movimentacao_id": string | null;
          "movimentacao_relacionada": string | null;
          "resolvida_em": string | null;
          "resolvida_por": string | null;
          "status": string;
          "tipo_sugerido": string | null;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "criado_em"?: string;
          "dados"?: NonNullable<Json>;
          "documento_id": string;
          "id"?: string;
          "motivo": string;
          "movimentacao_id"?: string | null;
          "movimentacao_relacionada"?: string | null;
          "resolvida_em"?: string | null;
          "resolvida_por"?: string | null;
          "status"?: string;
          "tipo_sugerido"?: string | null;
        };
        Update: {
          "academia_id"?: string;
          "criado_em"?: string;
          "dados"?: NonNullable<Json>;
          "documento_id"?: string;
          "id"?: string;
          "motivo"?: string;
          "movimentacao_id"?: string | null;
          "movimentacao_relacionada"?: string | null;
          "resolvida_em"?: string | null;
          "resolvida_por"?: string | null;
          "status"?: string;
          "tipo_sugerido"?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "financeiro_pendencias_documento_id_academia_id_fkey";
            columns: [
              "documento_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "financeiro_importacao_documentos";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "financeiro_pendencias_movimentacao_id_fkey";
            columns: [
              "movimentacao_id"
            ];
            isOneToOne: false;
            referencedRelation: "financeiro_listagem";
            referencedColumns: [
              "id"
            ];
          },
          {
            foreignKeyName: "financeiro_pendencias_movimentacao_id_fkey";
            columns: [
              "movimentacao_id"
            ];
            isOneToOne: false;
            referencedRelation: "financeiro_movimentacoes";
            referencedColumns: [
              "id"
            ];
          },
          {
            foreignKeyName: "financeiro_pendencias_movimentacao_relacionada_fkey";
            columns: [
              "movimentacao_relacionada"
            ];
            isOneToOne: false;
            referencedRelation: "financeiro_listagem";
            referencedColumns: [
              "id"
            ];
          },
          {
            foreignKeyName: "financeiro_pendencias_movimentacao_relacionada_fkey";
            columns: [
              "movimentacao_relacionada"
            ];
            isOneToOne: false;
            referencedRelation: "financeiro_movimentacoes";
            referencedColumns: [
              "id"
            ];
          }
        ];
      };
      "funcoes": {
        Row: {
          "acessa_painel": boolean;
          "codigo": string;
          "descricao": string | null;
          "id": string;
          "nome": string;
          "ordem": number;
        };
        ComputedFields: never;
        Insert: {
          "acessa_painel"?: boolean;
          "codigo": string;
          "descricao"?: string | null;
          "id"?: string;
          "nome": string;
          "ordem"?: number;
        };
        Update: {
          "acessa_painel"?: boolean;
          "codigo"?: string;
          "descricao"?: string | null;
          "id"?: string;
          "nome"?: string;
          "ordem"?: number;
        };
        Relationships: [
        ];
      };
      "funcoes_permissoes": {
        Row: {
          "funcao_id": string;
          "permissao_id": string;
        };
        ComputedFields: never;
        Insert: {
          "funcao_id": string;
          "permissao_id": string;
        };
        Update: {
          "funcao_id"?: string;
          "permissao_id"?: string;
        };
        Relationships: [
          {
            foreignKeyName: "funcoes_permissoes_funcao_id_fkey";
            columns: [
              "funcao_id"
            ];
            isOneToOne: false;
            referencedRelation: "funcoes";
            referencedColumns: [
              "id"
            ];
          },
          {
            foreignKeyName: "funcoes_permissoes_permissao_id_fkey";
            columns: [
              "permissao_id"
            ];
            isOneToOne: false;
            referencedRelation: "permissoes";
            referencedColumns: [
              "id"
            ];
          }
        ];
      };
      "funcoes_tecnicas": {
        Row: {
          "academia_id": string;
          "ativa": boolean;
          "codigo": string;
          "id": string;
          "nome": string;
          "ordem": number;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "ativa"?: boolean;
          "codigo": string;
          "id"?: string;
          "nome": string;
          "ordem"?: number;
        };
        Update: {
          "academia_id"?: string;
          "ativa"?: boolean;
          "codigo"?: string;
          "id"?: string;
          "nome"?: string;
          "ordem"?: number;
        };
        Relationships: [
          {
            foreignKeyName: "funcoes_tecnicas_academia_id_fkey";
            columns: [
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "academias";
            referencedColumns: [
              "id"
            ];
          }
        ];
      };
      "limites_requisicoes": {
        Row: {
          "chave": string;
          "contagem": number;
          "janela_inicio": string;
        };
        ComputedFields: never;
        Insert: {
          "chave": string;
          "contagem"?: number;
          "janela_inicio": string;
        };
        Update: {
          "chave"?: string;
          "contagem"?: number;
          "janela_inicio"?: string;
        };
        Relationships: [
        ];
      };
      "logs_auditoria": {
        Row: {
          "academia_id": string | null;
          "acao": string;
          "criado_em": string;
          "detalhes": NonNullable<Json>;
          "entidade": string | null;
          "entidade_id": string | null;
          "id": string;
          "usuario_id": string | null;
        };
        ComputedFields: never;
        Insert: {
          "academia_id"?: string | null;
          "acao": string;
          "criado_em"?: string;
          "detalhes"?: NonNullable<Json>;
          "entidade"?: string | null;
          "entidade_id"?: string | null;
          "id"?: string;
          "usuario_id"?: string | null;
        };
        Update: {
          "academia_id"?: string | null;
          "acao"?: string;
          "criado_em"?: string;
          "detalhes"?: NonNullable<Json>;
          "entidade"?: string | null;
          "entidade_id"?: string | null;
          "id"?: string;
          "usuario_id"?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "logs_auditoria_academia_id_fkey";
            columns: [
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "academias";
            referencedColumns: [
              "id"
            ];
          }
        ];
      };
      "modalidades": {
        Row: {
          "academia_id": string;
          "ativa": boolean;
          "codigo": string;
          "id": string;
          "nome": string;
          "ordem": number;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "ativa"?: boolean;
          "codigo": string;
          "id"?: string;
          "nome": string;
          "ordem"?: number;
        };
        Update: {
          "academia_id"?: string;
          "ativa"?: boolean;
          "codigo"?: string;
          "id"?: string;
          "nome"?: string;
          "ordem"?: number;
        };
        Relationships: [
          {
            foreignKeyName: "modalidades_academia_id_fkey";
            columns: [
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "academias";
            referencedColumns: [
              "id"
            ];
          }
        ];
      };
      "objetivos_esportivos": {
        Row: {
          "academia_id": string;
          "ativo": boolean;
          "codigo": string;
          "id": string;
          "nome": string;
          "ordem": number;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "ativo"?: boolean;
          "codigo": string;
          "id"?: string;
          "nome": string;
          "ordem"?: number;
        };
        Update: {
          "academia_id"?: string;
          "ativo"?: boolean;
          "codigo"?: string;
          "id"?: string;
          "nome"?: string;
          "ordem"?: number;
        };
        Relationships: [
          {
            foreignKeyName: "objetivos_esportivos_academia_id_fkey";
            columns: [
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "academias";
            referencedColumns: [
              "id"
            ];
          }
        ];
      };
      "perfis": {
        Row: {
          "ativo": boolean;
          "atualizado_em": string;
          "avatar_path": string | null;
          "criado_em": string;
          "email": string | null;
          "id": string;
          "nome": string;
          "telefone": string | null;
        };
        ComputedFields: never;
        Insert: {
          "ativo"?: boolean;
          "atualizado_em"?: string;
          "avatar_path"?: string | null;
          "criado_em"?: string;
          "email"?: string | null;
          "id": string;
          "nome"?: string;
          "telefone"?: string | null;
        };
        Update: {
          "ativo"?: boolean;
          "atualizado_em"?: string;
          "avatar_path"?: string | null;
          "criado_em"?: string;
          "email"?: string | null;
          "id"?: string;
          "nome"?: string;
          "telefone"?: string | null;
        };
        Relationships: [
        ];
      };
      "permissoes": {
        Row: {
          "codigo": string;
          "descricao": string | null;
          "disponivel": boolean;
          "id": string;
          "modulo": string;
          "nome": string;
          "ordem": number;
          "sensivel": boolean;
        };
        ComputedFields: never;
        Insert: {
          "codigo": string;
          "descricao"?: string | null;
          "disponivel"?: boolean;
          "id"?: string;
          "modulo": string;
          "nome": string;
          "ordem"?: number;
          "sensivel"?: boolean;
        };
        Update: {
          "codigo"?: string;
          "descricao"?: string | null;
          "disponivel"?: boolean;
          "id"?: string;
          "modulo"?: string;
          "nome"?: string;
          "ordem"?: number;
          "sensivel"?: boolean;
        };
        Relationships: [
        ];
      };
      "professores": {
        Row: {
          "academia_id": string;
          "acesso_ativado_em": string | null;
          "acesso_status": string;
          "aluno_id": string | null;
          "apelido": string | null;
          "apelido_normalizado": string | null;
          "atualizado_em": string;
          "atualizado_por": string | null;
          "bairro": string | null;
          "cep": string | null;
          "cidade": string | null;
          "codigo": string;
          "complemento": string | null;
          "convite_enviado_em": string | null;
          "cpf": string | null;
          "criado_em": string;
          "criado_por": string | null;
          "data_entrada": string | null;
          "data_nascimento": string;
          "email": string | null;
          "emergencia_nome": string | null;
          "emergencia_relacao": string | null;
          "emergencia_telefone": string | null;
          "estado": string | null;
          "foto_path": string | null;
          "funcao_tecnica_id": string;
          "id": string;
          "logradouro": string | null;
          "nome": string;
          "nome_normalizado": string | null;
          "numero": string | null;
          "observacoes_internas": string | null;
          "publico": string;
          "sexo": string | null;
          "situacao": Database["public"]['Enums']["situacao_professor"];
          "situacao_alterada_em": string;
          "situacao_motivo": string | null;
          "tipo_vinculo": string;
          "unidade_id": string | null;
          "usuario_id": string | null;
          "whatsapp": string;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "acesso_ativado_em"?: string | null;
          "acesso_status"?: string;
          "aluno_id"?: string | null;
          "apelido"?: string | null;
          "apelido_normalizado"?: never;
          "atualizado_em"?: string;
          "atualizado_por"?: string | null;
          "bairro"?: string | null;
          "cep"?: string | null;
          "cidade"?: string | null;
          "codigo": string;
          "complemento"?: string | null;
          "convite_enviado_em"?: string | null;
          "cpf"?: string | null;
          "criado_em"?: string;
          "criado_por"?: string | null;
          "data_entrada"?: string | null;
          "data_nascimento": string;
          "email"?: string | null;
          "emergencia_nome"?: string | null;
          "emergencia_relacao"?: string | null;
          "emergencia_telefone"?: string | null;
          "estado"?: string | null;
          "foto_path"?: string | null;
          "funcao_tecnica_id": string;
          "id"?: string;
          "logradouro"?: string | null;
          "nome": string;
          "nome_normalizado"?: never;
          "numero"?: string | null;
          "observacoes_internas"?: string | null;
          "publico"?: string;
          "sexo"?: string | null;
          "situacao"?: Database["public"]['Enums']["situacao_professor"];
          "situacao_alterada_em"?: string;
          "situacao_motivo"?: string | null;
          "tipo_vinculo": string;
          "unidade_id"?: string | null;
          "usuario_id"?: string | null;
          "whatsapp": string;
        };
        Update: {
          "academia_id"?: string;
          "acesso_ativado_em"?: string | null;
          "acesso_status"?: string;
          "aluno_id"?: string | null;
          "apelido"?: string | null;
          "apelido_normalizado"?: never;
          "atualizado_em"?: string;
          "atualizado_por"?: string | null;
          "bairro"?: string | null;
          "cep"?: string | null;
          "cidade"?: string | null;
          "codigo"?: string;
          "complemento"?: string | null;
          "convite_enviado_em"?: string | null;
          "cpf"?: string | null;
          "criado_em"?: string;
          "criado_por"?: string | null;
          "data_entrada"?: string | null;
          "data_nascimento"?: string;
          "email"?: string | null;
          "emergencia_nome"?: string | null;
          "emergencia_relacao"?: string | null;
          "emergencia_telefone"?: string | null;
          "estado"?: string | null;
          "foto_path"?: string | null;
          "funcao_tecnica_id"?: string;
          "id"?: string;
          "logradouro"?: string | null;
          "nome"?: string;
          "nome_normalizado"?: never;
          "numero"?: string | null;
          "observacoes_internas"?: string | null;
          "publico"?: string;
          "sexo"?: string | null;
          "situacao"?: Database["public"]['Enums']["situacao_professor"];
          "situacao_alterada_em"?: string;
          "situacao_motivo"?: string | null;
          "tipo_vinculo"?: string;
          "unidade_id"?: string | null;
          "usuario_id"?: string | null;
          "whatsapp"?: string;
        };
        Relationships: [
          {
            foreignKeyName: "professores_academia_id_fkey";
            columns: [
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "academias";
            referencedColumns: [
              "id"
            ];
          },
          {
            foreignKeyName: "professores_aluno_id_academia_id_fkey";
            columns: [
              "aluno_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "alunos";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "professores_aluno_id_academia_id_fkey";
            columns: [
              "aluno_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "alunos_listagem";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "professores_funcao_tecnica_id_academia_id_fkey";
            columns: [
              "funcao_tecnica_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "funcoes_tecnicas";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "professores_unidade_id_academia_id_fkey";
            columns: [
              "unidade_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "unidades";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "professores_usuario_id_fkey";
            columns: [
              "usuario_id"
            ];
            isOneToOne: false;
            referencedRelation: "perfis";
            referencedColumns: [
              "id"
            ];
          }
        ];
      };
      "professores_disponibilidades": {
        Row: {
          "academia_id": string;
          "criado_em": string;
          "dia_semana": number;
          "hora_fim": string;
          "hora_inicio": string;
          "id": string;
          "professor_id": string;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "criado_em"?: string;
          "dia_semana": number;
          "hora_fim": string;
          "hora_inicio": string;
          "id"?: string;
          "professor_id": string;
        };
        Update: {
          "academia_id"?: string;
          "criado_em"?: string;
          "dia_semana"?: number;
          "hora_fim"?: string;
          "hora_inicio"?: string;
          "id"?: string;
          "professor_id"?: string;
        };
        Relationships: [
          {
            foreignKeyName: "professores_disponibilidades_professor_id_academia_id_fkey";
            columns: [
              "professor_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "professores";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "professores_disponibilidades_professor_id_academia_id_fkey";
            columns: [
              "professor_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "professores_listagem";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          }
        ];
      };
      "professores_documentos": {
        Row: {
          "academia_id": string;
          "criado_em": string;
          "criado_por": string | null;
          "id": string;
          "mime_type": string;
          "professor_id": string;
          "removido_em": string | null;
          "removido_por": string | null;
          "storage_path": string;
          "tamanho_bytes": number;
          "tipo": string;
          "titulo": string;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "criado_em"?: string;
          "criado_por"?: string | null;
          "id"?: string;
          "mime_type": string;
          "professor_id": string;
          "removido_em"?: string | null;
          "removido_por"?: string | null;
          "storage_path": string;
          "tamanho_bytes": number;
          "tipo"?: string;
          "titulo": string;
        };
        Update: {
          "academia_id"?: string;
          "criado_em"?: string;
          "criado_por"?: string | null;
          "id"?: string;
          "mime_type"?: string;
          "professor_id"?: string;
          "removido_em"?: string | null;
          "removido_por"?: string | null;
          "storage_path"?: string;
          "tamanho_bytes"?: number;
          "tipo"?: string;
          "titulo"?: string;
        };
        Relationships: [
          {
            foreignKeyName: "professores_documentos_professor_id_academia_id_fkey";
            columns: [
              "professor_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "professores";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "professores_documentos_professor_id_academia_id_fkey";
            columns: [
              "professor_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "professores_listagem";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          }
        ];
      };
      "professores_historico": {
        Row: {
          "academia_id": string;
          "criado_em": string;
          "dados": NonNullable<Json>;
          "descricao": string;
          "id": string;
          "professor_id": string;
          "tipo": string;
          "usuario_id": string | null;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "criado_em"?: string;
          "dados"?: NonNullable<Json>;
          "descricao": string;
          "id"?: string;
          "professor_id": string;
          "tipo": string;
          "usuario_id"?: string | null;
        };
        Update: {
          "academia_id"?: string;
          "criado_em"?: string;
          "dados"?: NonNullable<Json>;
          "descricao"?: string;
          "id"?: string;
          "professor_id"?: string;
          "tipo"?: string;
          "usuario_id"?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "professores_historico_professor_id_academia_id_fkey";
            columns: [
              "professor_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "professores";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "professores_historico_professor_id_academia_id_fkey";
            columns: [
              "professor_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "professores_listagem";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          }
        ];
      };
      "professores_modalidades": {
        Row: {
          "academia_id": string;
          "modalidade_id": string;
          "professor_id": string;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "modalidade_id": string;
          "professor_id": string;
        };
        Update: {
          "academia_id"?: string;
          "modalidade_id"?: string;
          "professor_id"?: string;
        };
        Relationships: [
          {
            foreignKeyName: "professores_modalidades_modalidade_id_academia_id_fkey";
            columns: [
              "modalidade_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "modalidades";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "professores_modalidades_professor_id_academia_id_fkey";
            columns: [
              "professor_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "professores";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "professores_modalidades_professor_id_academia_id_fkey";
            columns: [
              "professor_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "professores_listagem";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          }
        ];
      };
      "professores_perfil_tecnico": {
        Row: {
          "academia_id": string;
          "ano_inicio_jiu_jitsu": number | null;
          "ano_inicio_professor": number | null;
          "atualizado_em": string;
          "atualizado_por": string | null;
          "certificacoes": string | null;
          "data_ultima_graduacao": string | null;
          "equipe_origem": string | null;
          "especialidades": string | null;
          "faixa_id": string | null;
          "federacao": string | null;
          "graus": number;
          "historico_esportivo": string | null;
          "mestre_graduacao": string | null;
          "professor_id": string;
          "registro_federacao": string | null;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "ano_inicio_jiu_jitsu"?: number | null;
          "ano_inicio_professor"?: number | null;
          "atualizado_em"?: string;
          "atualizado_por"?: string | null;
          "certificacoes"?: string | null;
          "data_ultima_graduacao"?: string | null;
          "equipe_origem"?: string | null;
          "especialidades"?: string | null;
          "faixa_id"?: string | null;
          "federacao"?: string | null;
          "graus"?: number;
          "historico_esportivo"?: string | null;
          "mestre_graduacao"?: string | null;
          "professor_id": string;
          "registro_federacao"?: string | null;
        };
        Update: {
          "academia_id"?: string;
          "ano_inicio_jiu_jitsu"?: number | null;
          "ano_inicio_professor"?: number | null;
          "atualizado_em"?: string;
          "atualizado_por"?: string | null;
          "certificacoes"?: string | null;
          "data_ultima_graduacao"?: string | null;
          "equipe_origem"?: string | null;
          "especialidades"?: string | null;
          "faixa_id"?: string | null;
          "federacao"?: string | null;
          "graus"?: number;
          "historico_esportivo"?: string | null;
          "mestre_graduacao"?: string | null;
          "professor_id"?: string;
          "registro_federacao"?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "professores_perfil_tecnico_faixa_id_academia_id_fkey";
            columns: [
              "faixa_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "faixas";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "professores_perfil_tecnico_professor_id_academia_id_fkey";
            columns: [
              "professor_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "professores";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "professores_perfil_tecnico_professor_id_academia_id_fkey";
            columns: [
              "professor_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "professores_listagem";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          }
        ];
      };
      "responsaveis": {
        Row: {
          "academia_id": string;
          "atualizado_em": string;
          "atualizado_por": string | null;
          "cpf": string | null;
          "criado_em": string;
          "criado_por": string | null;
          "email": string | null;
          "id": string;
          "nome": string;
          "nome_normalizado": string | null;
          "usuario_id": string | null;
          "whatsapp": string | null;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "atualizado_em"?: string;
          "atualizado_por"?: string | null;
          "cpf"?: string | null;
          "criado_em"?: string;
          "criado_por"?: string | null;
          "email"?: string | null;
          "id"?: string;
          "nome": string;
          "nome_normalizado"?: never;
          "usuario_id"?: string | null;
          "whatsapp"?: string | null;
        };
        Update: {
          "academia_id"?: string;
          "atualizado_em"?: string;
          "atualizado_por"?: string | null;
          "cpf"?: string | null;
          "criado_em"?: string;
          "criado_por"?: string | null;
          "email"?: string | null;
          "id"?: string;
          "nome"?: string;
          "nome_normalizado"?: never;
          "usuario_id"?: string | null;
          "whatsapp"?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "responsaveis_academia_id_fkey";
            columns: [
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "academias";
            referencedColumns: [
              "id"
            ];
          },
          {
            foreignKeyName: "responsaveis_usuario_id_fkey";
            columns: [
              "usuario_id"
            ];
            isOneToOne: false;
            referencedRelation: "perfis";
            referencedColumns: [
              "id"
            ];
          }
        ];
      };
      "unidades": {
        Row: {
          "academia_id": string;
          "ativa": boolean;
          "atualizado_em": string;
          "criado_em": string;
          "id": string;
          "nome": string;
          "principal": boolean;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "ativa"?: boolean;
          "atualizado_em"?: string;
          "criado_em"?: string;
          "id"?: string;
          "nome": string;
          "principal"?: boolean;
        };
        Update: {
          "academia_id"?: string;
          "ativa"?: boolean;
          "atualizado_em"?: string;
          "criado_em"?: string;
          "id"?: string;
          "nome"?: string;
          "principal"?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "unidades_academia_id_fkey";
            columns: [
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "academias";
            referencedColumns: [
              "id"
            ];
          }
        ];
      };
      "usuarios_funcoes": {
        Row: {
          "academia_id": string;
          "ativo": boolean;
          "criado_em": string;
          "criado_por": string | null;
          "funcao_id": string;
          "id": string;
          "usuario_id": string;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "ativo"?: boolean;
          "criado_em"?: string;
          "criado_por"?: string | null;
          "funcao_id": string;
          "id"?: string;
          "usuario_id": string;
        };
        Update: {
          "academia_id"?: string;
          "ativo"?: boolean;
          "criado_em"?: string;
          "criado_por"?: string | null;
          "funcao_id"?: string;
          "id"?: string;
          "usuario_id"?: string;
        };
        Relationships: [
          {
            foreignKeyName: "usuarios_funcoes_academia_id_fkey";
            columns: [
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "academias";
            referencedColumns: [
              "id"
            ];
          },
          {
            foreignKeyName: "usuarios_funcoes_funcao_id_fkey";
            columns: [
              "funcao_id"
            ];
            isOneToOne: false;
            referencedRelation: "funcoes";
            referencedColumns: [
              "id"
            ];
          },
          {
            foreignKeyName: "usuarios_funcoes_usuario_id_fkey";
            columns: [
              "usuario_id"
            ];
            isOneToOne: false;
            referencedRelation: "perfis";
            referencedColumns: [
              "id"
            ];
          }
        ];
      };
      "usuarios_permissoes": {
        Row: {
          "academia_id": string;
          "concedida": boolean;
          "criado_em": string;
          "criado_por": string | null;
          "id": string;
          "permissao_id": string;
          "usuario_id": string;
        };
        ComputedFields: never;
        Insert: {
          "academia_id": string;
          "concedida": boolean;
          "criado_em"?: string;
          "criado_por"?: string | null;
          "id"?: string;
          "permissao_id": string;
          "usuario_id": string;
        };
        Update: {
          "academia_id"?: string;
          "concedida"?: boolean;
          "criado_em"?: string;
          "criado_por"?: string | null;
          "id"?: string;
          "permissao_id"?: string;
          "usuario_id"?: string;
        };
        Relationships: [
          {
            foreignKeyName: "usuarios_permissoes_academia_id_fkey";
            columns: [
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "academias";
            referencedColumns: [
              "id"
            ];
          },
          {
            foreignKeyName: "usuarios_permissoes_permissao_id_fkey";
            columns: [
              "permissao_id"
            ];
            isOneToOne: false;
            referencedRelation: "permissoes";
            referencedColumns: [
              "id"
            ];
          },
          {
            foreignKeyName: "usuarios_permissoes_usuario_id_fkey";
            columns: [
              "usuario_id"
            ];
            isOneToOne: false;
            referencedRelation: "perfis";
            referencedColumns: [
              "id"
            ];
          }
        ];
      };
    };
    Views: {
      "alunos_listagem": {
        Row: {
          "academia_id": string;
          "autorizacao_responsavel": string;
          "canal_cadastro": string;
          "correcao_solicitada": boolean;
          "cpf": string | null;
          "criado_em": string;
          "data_entrada": string | null;
          "data_nascimento": string;
          "duplicidade_status": string;
          "email": string | null;
          "faixa_cor_ponteira": string | null;
          "faixa_cor_principal": string | null;
          "faixa_cor_secundaria": string | null;
          "faixa_id": string | null;
          "faixa_nome": string | null;
          "faixa_ordem": number | null;
          "faixa_padrao": string | null;
          "foto_path": string | null;
          "graduacao_validada": boolean | null;
          "graus": number | null;
          "id": string;
          "idade": number | null;
          "matricula": string | null;
          "menor_idade": boolean | null;
          "nome": string;
          "nome_normalizado": string | null;
          "origem_conhecimento": string | null;
          "sexo": string | null;
          "situacao": Database["public"]['Enums']["situacao_aluno"];
          "whatsapp": string | null;
          "whatsapp_contato": string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "alunos_academia_id_fkey";
            columns: [
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "academias";
            referencedColumns: [
              "id"
            ];
          }
        ];
      };
      "financeiro_listagem": {
        Row: {
          "academia_id": string;
          "cancelado_em": string | null;
          "comprovantes": number | null;
          "criado_em": string;
          "data_movimentacao": string;
          "descricao": string;
          "descricao_normalizada": string | null;
          "forma_pagamento": string;
          "id": string;
          "motivo_cancelamento": string | null;
          "nome_normalizado": string | null;
          "nome_pessoa": string | null;
          "observacoes": string | null;
          "status": string;
          "tipo": string;
          "valor": string | null;
        };
        ComputedFields: never;
        Insert: {
          "academia_id"?: string | null;
          "cancelado_em"?: string | null;
          "comprovantes"?: never;
          "criado_em"?: string | null;
          "data_movimentacao"?: string | null;
          "descricao"?: string | null;
          "descricao_normalizada"?: string | null;
          "forma_pagamento"?: string | null;
          "id"?: string | null;
          "motivo_cancelamento"?: string | null;
          "nome_normalizado"?: string | null;
          "nome_pessoa"?: string | null;
          "observacoes"?: string | null;
          "status"?: string | null;
          "tipo"?: string | null;
          "valor"?: never;
        };
        Update: {
          "academia_id"?: string | null;
          "cancelado_em"?: string | null;
          "comprovantes"?: never;
          "criado_em"?: string | null;
          "data_movimentacao"?: string | null;
          "descricao"?: string | null;
          "descricao_normalizada"?: string | null;
          "forma_pagamento"?: string | null;
          "id"?: string | null;
          "motivo_cancelamento"?: string | null;
          "nome_normalizado"?: string | null;
          "nome_pessoa"?: string | null;
          "observacoes"?: string | null;
          "status"?: string | null;
          "tipo"?: string | null;
          "valor"?: never;
        };
        Relationships: [
          {
            foreignKeyName: "financeiro_movimentacoes_academia_id_fkey";
            columns: [
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "academias";
            referencedColumns: [
              "id"
            ];
          }
        ];
      };
      "professores_listagem": {
        Row: {
          "academia_id": string;
          "acesso_status": string;
          "aluno_id": string | null;
          "apelido": string | null;
          "apelido_normalizado": string | null;
          "codigo": string;
          "cpf": string | null;
          "criado_em": string;
          "data_entrada": string | null;
          "data_nascimento": string;
          "email": string | null;
          "faixa_cor_ponteira": string | null;
          "faixa_cor_principal": string | null;
          "faixa_cor_secundaria": string | null;
          "faixa_id": string | null;
          "faixa_nome": string | null;
          "faixa_ordem": number | null;
          "faixa_padrao": string | null;
          "foto_path": string | null;
          "funcao_codigo": string;
          "funcao_nome": string;
          "funcao_ordem": number;
          "graus": number | null;
          "id": string;
          "idade": number | null;
          "modalidades": (string)[] | null;
          "nome": string;
          "nome_normalizado": string | null;
          "publico": string;
          "situacao": Database["public"]['Enums']["situacao_professor"];
          "tipo_vinculo": string;
          "whatsapp": string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "professores_academia_id_fkey";
            columns: [
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "academias";
            referencedColumns: [
              "id"
            ];
          },
          {
            foreignKeyName: "professores_aluno_id_academia_id_fkey";
            columns: [
              "aluno_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "alunos";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          },
          {
            foreignKeyName: "professores_aluno_id_academia_id_fkey";
            columns: [
              "aluno_id",
              "academia_id"
            ];
            isOneToOne: false;
            referencedRelation: "alunos_listagem";
            referencedColumns: [
              "id",
              "academia_id"
            ];
          }
        ];
      };
    };
    Functions: {
      "_aceites_pendentes": {
        Args: {
          "p_aluno_id": string;
        };
        Returns: (string)[];
      };
      "_aluno_gravar_detalhes": {
        Args: {
          "p_academia_id": string;
          "p_aluno_id": string;
          "p_dados": Json;
          "p_gravar_saude": boolean;
        };
        Returns: undefined;
      };
      "_aluno_gravar_responsavel": {
        Args: {
          "p_academia_id": string;
          "p_aluno_id": string;
          "p_resp": Json;
        };
        Returns: string;
      };
      "_aluno_possivel_duplicado": {
        Args: {
          "p_academia_id": string;
          "p_aluno_id": string;
          "p_cpf": string;
          "p_data_nascimento": string;
          "p_nome": string;
          "p_whatsapp": string;
        };
        Returns: string;
      };
      "_aprovar": {
        Args: {
          "p_aluno_id": string;
          "p_ignorar_duplicidade": boolean;
        };
        Returns: string;
      };
      "_documentos_vigentes": {
        Args: {
          "p_academia_id": string;
          "p_permitir_provisorio": boolean;
        };
        Returns: {
          "aceite_menor_por": string;
          "aplica_a": string;
          "codigo": string;
          "documento_id": string;
          "nome": string;
          "obrigatorio": boolean;
          "provisorio": boolean;
          "versao_id": string;
        }[];
      };
      "_eh_administrador": {
        Args: {
          "p_academia_id": string;
        };
        Returns: boolean;
      };
      "_eh_menor": {
        Args: {
          "p_data_nascimento": string;
        };
        Returns: boolean;
      };
      "_exigir": {
        Args: {
          "p_academia_id": string;
          "p_permissao": string;
        };
        Returns: undefined;
      };
      "_financeiro_banco_codigo": {
        Args: {
          "p_codigo": string;
          "p_nome": string;
        };
        Returns: string;
      };
      "_financeiro_banco_confere": {
        Args: {
          "p_conta_codigo": string;
          "p_conta_nome": string;
          "p_lido_codigo": string;
          "p_lido_nome": string;
        };
        Returns: boolean;
      };
      "_financeiro_banco_norm": {
        Args: {
          "p_nome": string;
        };
        Returns: string;
      };
      "_financeiro_conta_do_cjj": {
        Args: {
          "p_academia_id": string;
          "p_agencia": string;
          "p_banco_codigo": string;
          "p_banco_nome": string;
          "p_conta": string;
        };
        Returns: {
          "conta_id": string;
          "resultado": string;
        }[];
      };
      "_financeiro_eh_titular": {
        Args: {
          "p_nome": string;
          "p_titulares": (string)[];
        };
        Returns: boolean;
      };
      "_financeiro_foto": {
        Args: {
          "m": Omit<Database["public"]['Tables']["financeiro_movimentacoes"]['Row'], Database["public"]['Tables']["financeiro_movimentacoes"]['ComputedFields']>;
        };
        Returns: Json;
      };
      "_financeiro_mascarar_conta": {
        Args: {
          "p": string;
        };
        Returns: string;
      };
      "_financeiro_mascarar_item": {
        Args: {
          "p_item": Json;
        };
        Returns: Json;
      };
      "_financeiro_num_confere": {
        Args: {
          "p_a": string;
          "p_b": string;
        };
        Returns: boolean;
      };
      "_financeiro_num_norm": {
        Args: {
          "p": string;
        };
        Returns: string;
      };
      "_financeiro_saldo": {
        Args: {
          "p_academia_id": string;
          "p_ate"?: string;
        };
        Returns: number;
      };
      "_historico": {
        Args: {
          "p_academia_id": string;
          "p_aluno_id": string;
          "p_dados"?: Json;
          "p_descricao": string;
          "p_tipo": string;
        };
        Returns: undefined;
      };
      "_professor_historico": {
        Args: {
          "p_academia_id": string;
          "p_dados"?: Json;
          "p_descricao": string;
          "p_professor_id": string;
          "p_tipo": string;
        };
        Returns: undefined;
      };
      "_professor_mudar_situacao": {
        Args: {
          "p_motivo": string;
          "p_professor_id": string;
          "p_situacao": Database["public"]['Enums']["situacao_professor"];
        };
        Returns: undefined;
      };
      "_professor_perfil_acesso": {
        Args: {
          "p_academia_id": string;
          "p_ativo": boolean;
          "p_usuario_id": string;
        };
        Returns: undefined;
      };
      "_registrar_aceites": {
        Args: {
          "p_academia_id": string;
          "p_aluno_id": string;
          "p_codigos": (string)[];
          "p_forma": string;
          "p_ip_hash": string;
          "p_nome": string;
          "p_permitir_provisorio": boolean;
          "p_responsavel_id": string;
          "p_somente_quem": string;
          "p_tipo": string;
          "p_user_agent": string;
          "p_uso_imagem": boolean;
        };
        Returns: number;
      };
      "_registrar_aceites_presenciais": {
        Args: {
          "p_aluno_id": string;
          "p_codigos": (string)[];
          "p_nome": string;
          "p_tipo": string;
          "p_uso_imagem": boolean;
        };
        Returns: undefined;
      };
      "_storage_academia": {
        Args: {
          "p_nome": string;
        };
        Returns: string;
      };
      "aluno_alterar_situacao": {
        Args: {
          "p_aluno_id": string;
          "p_ignorar_duplicidade"?: boolean;
          "p_motivo"?: string;
          "p_situacao": Database["public"]['Enums']["situacao_aluno"];
        };
        Returns: Json;
      };
      "aluno_anonimizar": {
        Args: {
          "p_aluno_id": string;
          "p_motivo": string;
        };
        Returns: (string)[];
      };
      "aluno_concluir_correcao": {
        Args: {
          "p_aluno_id": string;
        };
        Returns: undefined;
      };
      "aluno_definir_foto": {
        Args: {
          "p_aluno_id": string;
          "p_storage_path": string;
        };
        Returns: string;
      };
      "aluno_descartar_duplicidade": {
        Args: {
          "p_aluno_id": string;
        };
        Returns: undefined;
      };
      "aluno_desvincular_responsavel": {
        Args: {
          "p_aluno_id": string;
          "p_responsavel_id": string;
        };
        Returns: undefined;
      };
      "aluno_observacao_adicionar": {
        Args: {
          "p_aluno_id": string;
          "p_texto": string;
        };
        Returns: string;
      };
      "aluno_registrar_aceites_presenciais": {
        Args: {
          "p_aceito_por_nome": string;
          "p_aceito_por_tipo": string;
          "p_aluno_id": string;
          "p_documentos": (string)[];
          "p_uso_imagem": boolean;
        };
        Returns: undefined;
      };
      "aluno_registrar_documento": {
        Args: {
          "p_aluno_id": string;
          "p_mime_type": string;
          "p_storage_path": string;
          "p_tamanho": number;
          "p_titulo": string;
        };
        Returns: string;
      };
      "aluno_remover_documento": {
        Args: {
          "p_documento_id": string;
        };
        Returns: string;
      };
      "aluno_revogar_aceite": {
        Args: {
          "p_aceite_id": string;
          "p_motivo": string;
        };
        Returns: undefined;
      };
      "aluno_salvar_responsavel": {
        Args: {
          "p_aluno_id": string;
          "p_dados": Json;
        };
        Returns: string;
      };
      "aluno_solicitar_correcao": {
        Args: {
          "p_aluno_id": string;
          "p_motivo": string;
        };
        Returns: undefined;
      };
      "aluno_vincular_responsavel": {
        Args: {
          "p_aluno_id": string;
          "p_parentesco": string;
          "p_principal": boolean;
          "p_responsavel_id": string;
        };
        Returns: undefined;
      };
      "alunos_indicadores": {
        Args: {
          "p_academia_id": string;
        };
        Returns: Json;
      };
      "cadastro_administrativo_salvar": {
        Args: {
          "p_academia_id": string;
          "p_aluno_id": string;
          "p_dados": Json;
        };
        Returns: string;
      };
      "cadastro_publico_registrar": {
        Args: {
          "p_academia_slug": string;
          "p_dados": Json;
          "p_ip_hash"?: string;
          "p_permitir_provisorio"?: boolean;
          "p_user_agent"?: string;
        };
        Returns: Json;
      };
      "configuracoes_salvar_academia": {
        Args: {
          "p_academia_id": string;
          "p_dados": Json;
        };
        Returns: undefined;
      };
      "configuracoes_salvar_formulario": {
        Args: {
          "p_academia_id": string;
          "p_campos_opcionais": Json;
          "p_inscricoes_abertas": boolean;
          "p_mensagem_boas_vindas": string;
          "p_mensagem_confirmacao": string;
        };
        Returns: undefined;
      };
      "consumir_limite": {
        Args: {
          "p_chave": string;
          "p_janela_segundos": number;
          "p_maximo": number;
        };
        Returns: boolean;
      };
      "cpf_valido": {
        Args: {
          "p_cpf": string;
        };
        Returns: boolean;
      };
      "dashboard_resumo": {
        Args: {
          "p_academia_id": string;
        };
        Returns: Json;
      };
      "documento_aprovar_versao": {
        Args: {
          "p_versao_id": string;
        };
        Returns: undefined;
      };
      "documento_editar_rascunho": {
        Args: {
          "p_conteudo": string;
          "p_titulo": string;
          "p_versao_id": string;
        };
        Returns: undefined;
      };
      "documento_nova_versao": {
        Args: {
          "p_conteudo": string;
          "p_documento_id": string;
          "p_titulo": string;
        };
        Returns: string;
      };
      "eh_membro_academia": {
        Args: {
          "p_academia_id": string;
        };
        Returns: boolean;
      };
      "faixa_salvar": {
        Args: {
          "p_ativa": boolean;
          "p_faixa_id": string;
          "p_max_graus": number;
        };
        Returns: undefined;
      };
      "financeiro_cancelar": {
        Args: {
          "p_motivo": string;
          "p_movimentacao_id": string;
        };
        Returns: undefined;
      };
      "financeiro_configurar_importacao": {
        Args: {
          "p_academia_id": string;
          "p_conta_exclusiva": boolean;
          "p_titulares": (string)[];
        };
        Returns: undefined;
      };
      "financeiro_conta_desativar": {
        Args: {
          "p_conta_id": string;
        };
        Returns: undefined;
      };
      "financeiro_conta_salvar": {
        Args: {
          "p_academia_id": string;
          "p_agencia": string;
          "p_apelido": string;
          "p_banco_codigo": string;
          "p_banco_nome": string;
          "p_conta": string;
        };
        Returns: string;
      };
      "financeiro_documento_liberar": {
        Args: {
          "p_documento_id": string;
        };
        Returns: undefined;
      };
      "financeiro_historico": {
        Args: {
          "p_movimentacao_id": string;
        };
        Returns: {
          "acao": string;
          "criado_em": string;
          "detalhes": Json;
          "usuario": string;
        }[];
      };
      "financeiro_importacao_documento": {
        Args: {
          "p_importacao_id": string;
          "p_nome": string;
          "p_sha256": string;
          "p_tamanho": number;
          "p_tipo": string;
        };
        Returns: Json;
      };
      "financeiro_importacao_falha": {
        Args: {
          "p_documento_id": string;
          "p_mensagem": string;
        };
        Returns: undefined;
      };
      "financeiro_importacao_iniciar": {
        Args: {
          "p_academia_id": string;
        };
        Returns: string;
      };
      "financeiro_importacao_processar": {
        Args: {
          "p_caminho": string;
          "p_documento_id": string;
          "p_leitura": Json;
        };
        Returns: Json;
      };
      "financeiro_pendencia_resolver": {
        Args: {
          "p_movimentacao_id": string;
          "p_pendencia_id": string;
        };
        Returns: undefined;
      };
      "financeiro_registrar_comprovante": {
        Args: {
          "p_caminho": string;
          "p_movimentacao_id": string;
          "p_nome": string;
          "p_tamanho": number;
          "p_tipo": string;
        };
        Returns: string;
      };
      "financeiro_relatorio": {
        Args: {
          "p_academia_id": string;
          "p_ate": string;
          "p_de": string;
          "p_incluir_nomes": boolean;
        };
        Returns: Json;
      };
      "financeiro_remover_comprovante": {
        Args: {
          "p_comprovante_id": string;
        };
        Returns: string;
      };
      "financeiro_resumo": {
        Args: {
          "p_academia_id": string;
          "p_ate"?: string;
          "p_de"?: string;
        };
        Returns: Json;
      };
      "financeiro_salvar": {
        Args: {
          "p_academia_id": string;
          "p_confirmar_duplicidade"?: boolean;
          "p_confirmar_saldo"?: boolean;
          "p_dados": Json;
          "p_movimentacao_id": string;
        };
        Returns: Json;
      };
      "jtexto": {
        Args: {
          "p_chave": string;
          "p_dados": Json;
        };
        Returns: string;
      };
      "minhas_academias": {
        Args: Record<PropertyKey, never>;
        Returns: {
          "academia_id": string;
          "nome": string;
          "nome_abreviado": string;
          "slug": string;
        }[];
      };
      "minhas_permissoes": {
        Args: {
          "p_academia_id": string;
        };
        Returns: string[];
      };
      "nomes_usuarios": {
        Args: {
          "p_academia_id": string;
          "p_ids": (string)[];
        };
        Returns: {
          "id": string;
          "nome": string;
        }[];
      };
      "normalizar_texto": {
        Args: {
          "p_texto": string;
        };
        Returns: string;
      };
      "perfil_atualizar_proprio": {
        Args: {
          "p_academia_id": string;
          "p_nome": string;
          "p_telefone": string;
        };
        Returns: undefined;
      };
      "professor_acesso_resumo": {
        Args: {
          "p_professor_id": string;
        };
        Returns: Json;
      };
      "professor_alterar_situacao": {
        Args: {
          "p_motivo": string;
          "p_professor_id": string;
          "p_situacao": Database["public"]['Enums']["situacao_professor"];
        };
        Returns: undefined;
      };
      "professor_definir_acesso": {
        Args: {
          "p_acao": string;
          "p_professor_id": string;
        };
        Returns: undefined;
      };
      "professor_definir_foto": {
        Args: {
          "p_professor_id": string;
          "p_storage_path": string;
        };
        Returns: string;
      };
      "professor_definir_permissoes": {
        Args: {
          "p_concedidas": (string)[];
          "p_professor_id": string;
          "p_revogadas": (string)[];
        };
        Returns: undefined;
      };
      "professor_meu_cadastro": {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      "professor_registrar_documento": {
        Args: {
          "p_mime_type": string;
          "p_professor_id": string;
          "p_storage_path": string;
          "p_tamanho": number;
          "p_tipo": string;
          "p_titulo": string;
        };
        Returns: string;
      };
      "professor_registrar_reenvio": {
        Args: {
          "p_professor_id": string;
        };
        Returns: string;
      };
      "professor_remover_documento": {
        Args: {
          "p_documento_id": string;
        };
        Returns: string;
      };
      "professor_salvar": {
        Args: {
          "p_academia_id": string;
          "p_dados": Json;
          "p_professor_id": string;
        };
        Returns: string;
      };
      "professor_vincular_conta": {
        Args: {
          "p_convite_pendente": boolean;
          "p_professor_id": string;
          "p_usuario_id": string;
        };
        Returns: undefined;
      };
      "professores_indicadores": {
        Args: {
          "p_academia_id": string;
        };
        Returns: Json;
      };
      "registrar_auditoria": {
        Args: {
          "p_academia_id": string;
          "p_acao": string;
          "p_detalhes": Json;
          "p_entidade": string;
          "p_entidade_id": string;
        };
        Returns: undefined;
      };
      "responsavel_confirmar_link": {
        Args: {
          "p_aceites": (string)[];
          "p_cpf": string;
          "p_ip_hash"?: string;
          "p_nome": string;
          "p_permitir_provisorio"?: boolean;
          "p_token_hash": string;
          "p_user_agent"?: string;
          "p_uso_imagem": boolean;
        };
        Returns: Json;
      };
      "responsavel_consultar_link": {
        Args: {
          "p_token_hash": string;
        };
        Returns: Json;
      };
      "responsavel_gerar_link": {
        Args: {
          "p_aluno_id": string;
        };
        Returns: Json;
      };
      "tem_permissao": {
        Args: {
          "p_academia_id": string;
          "p_permissao": string;
        };
        Returns: boolean;
      };
      "usuario_definir_acesso": {
        Args: {
          "p_academia_id": string;
          "p_ativo": boolean;
          "p_extras": (string)[];
          "p_funcoes": (string)[];
          "p_revogadas": (string)[];
          "p_usuario_id": string;
        };
        Returns: undefined;
      };
      "usuarios_da_academia": {
        Args: {
          "p_academia_id": string;
        };
        Returns: {
          "ativo": boolean;
          "criado_em": string;
          "email": string;
          "funcoes": (string)[];
          "id": string;
          "nome": string;
          "permissoes_extras": (string)[];
          "permissoes_revogadas": (string)[];
          "ultimo_acesso": string;
        }[];
      };
    };
    Enums: {
      "situacao_aluno": "pendente" | "ativo" | "inativo" | "suspenso" | "rejeitado" | "arquivado";
      "situacao_professor": "ativo" | "inativo" | "arquivado";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;
type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];
export type Tables<DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"]) | {
  schema: keyof DatabaseWithoutInternals;
}, TableName extends DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
} ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] & DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"]) : never = never> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
} ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] & DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
  Row: infer R;
} ? R : never : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"]) ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
  Row: infer R;
} ? R : never : never;
export type TablesInsert<DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"] | {
  schema: keyof DatabaseWithoutInternals;
}, TableName extends DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
} ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] : never = never> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
} ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
  Insert: infer I;
} ? I : never : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"] ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
  Insert: infer I;
} ? I : never : never;
export type TablesUpdate<DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"] | {
  schema: keyof DatabaseWithoutInternals;
}, TableName extends DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
} ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] : never = never> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
} ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
  Update: infer U;
} ? U : never : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"] ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
  Update: infer U;
} ? U : never : never;
export type Enums<DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"] | {
  schema: keyof DatabaseWithoutInternals;
}, EnumName extends DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
} ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"] : never = never> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
} ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName] : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"] ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions] : never;
export type CompositeTypes<PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"] | {
  schema: keyof DatabaseWithoutInternals;
}, CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
} ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"] : never = never> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
} ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName] : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"] ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions] : never;
export const Constants = {
  "public": {
    Enums: {
      "situacao_aluno": ["pendente", "ativo", "inativo", "suspenso", "rejeitado", "arquivado"], "situacao_professor": ["ativo", "inativo", "arquivado"]
    }
  }
} as const;
