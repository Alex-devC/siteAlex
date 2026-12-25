# Guia de Armazenamento Local — `StorageProvider`

Toda a mídia é armazenada **diretamente no disco do servidor próprio**, na pasta `storage/` posicionada **fora da raiz pública do frontend**. Não há dependência de Google Cloud Storage, Firebase Storage ou qualquer serviço externo.

## Estrutura Física

```text
storage/
├── imagens/
│   ├── coletivo/
│   ├── projetos/
│   │   ├── endyx/
│   │   ├── orvixi/
│   │   ├── grito-220/
│   │   └── luninho-kids/
│   └── geral/
├── fotos/{endyx,orvixi,grito-220,luninho-kids}/
├── musicas/{endyx,orvixi,grito-220,luninho-kids}/
├── previews/{endyx,orvixi,grito-220,luninho-kids}/
├── dj-network/{stems,instrumentais,vocais,remixes,promocionais}/
├── documentos/
├── outros/
└── temp/
```

Não são criadas subpastas automáticas por ano, mês ou data.

## Preservação dos Nomes Originais

- `originalName` é preservado no banco e enviado ao navegador no cabeçalho HTTP `Content-Disposition` (ASCII fallback + UTF-8 RFC 5987).
- `storedFileName` mantém legibilidade e é protegido contra path traversal e caracteres inválidos.
- **Sem sobrescrita silenciosa:** quando já existe arquivo com o mesmo nome na mesma pasta, `LocalStorageProvider.save()` e `move()` lançam HTTP `409` (`FILE_NAME_CONFLICT`) para que o administrador escolha substituir ou informar outro nome.

## Camadas de Segurança

1. Arquivos privados (`PRIVATE_DJ` e `ADMIN_ONLY`) nunca ficam expostos estaticamente no servidor web.
2. Downloads privados passam sempre pela API autenticada (a ser conectada nas Etapas 5 e 6), com validação de papel e registro em `AuditLog`.
3. `resolveSafeStoragePath()` bloqueia qualquer tentativa de path traversal (`../`).
4. Validação de extensões permitidas por categoria (`ALLOWED_EXTENSIONS_BY_CATEGORY`).
5. Escrita atômica via `storage/temp/` antes do `rename` para o destino final.
