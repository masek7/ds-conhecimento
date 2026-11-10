# ADR-002 — Markdown como formato canônico e Tiptap como editor

- **Status:** Aceito, sujeito à validação técnica do protótipo
- **Data:** 2026-11-09

## Contexto
Os manuais devem ser portáveis, versionáveis e legíveis sem depender de um editor proprietário. A aplicação precisa oferecer edição visual e edição direta em Markdown. Também é necessário evitar dependência de recursos comerciais ou serviços gerenciados pagos.

## Decisão
Adotar Markdown como formato canônico de intercâmbio, exportação e persistência das versões do MVP, e Tiptap como base do editor visual/Markdown.

O núcleo do Tiptap e as extensões open source selecionadas serão utilizados sob suas respectivas licenças permissivas, incluindo MIT quando aplicável. A adoção fica condicionada à verificação das licenças de cada pacote e dependência.

O Tiptap mantém um modelo interno baseado em ProseMirror. A conversão Markdown será tratada como uma fronteira explícita entre o formato persistido e o estado de edição. A extensão oficial `@tiptap/markdown` deverá ser validada quanto à maturidade, limitações e compatibilidade com os nós/marcas escolhidos.

## Limites comerciais
O MVP não dependerá de Tiptap Cloud nem de pacotes comerciais, registros privados ou funcionalidades Pro/Enterprise. Comentários, controle de versões, importação DOCX e permissões serão implementados na aplicação ou com ferramentas open source independentes.

A colaboração em tempo real poderá ser avaliada posteriormente com Yjs/Hocuspocus auto-hospedado, sem incluir esse requisito no MVP.

## Consequências
- Experiência WYSIWYG flexível e extensível em React.
- O formato Markdown permanece portável, mas não é o modelo interno nativo do editor.
- Testes de round-trip Markdown → Tiptap → Markdown são obrigatórios.
- Recursos não representáveis fielmente em Markdown precisam de sintaxe/extensão documentada ou devem ser excluídos do subconjunto suportado.
- Cada dependência deve ter licença verificada e registrada.
- O protótipo deve testar tabelas, imagens, listas, links, blocos de código, títulos e conteúdo real importado antes de consolidar a implementação.
