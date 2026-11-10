# Regras de negócio

**Projeto:** Sistema de Gestão de Manuais Corporativos  
**Status:** Proposta consolidada para o MVP

## 1. Usuários e acesso

1. Cada pessoa deve possuir uma conta individual.
2. Contas podem ser criadas, editadas, bloqueadas e desativadas por usuário autorizado.
3. Conta desativada não pode iniciar sessão nem executar operações autenticadas.
4. O sistema deve negar acesso por padrão quando não houver permissão explícita.
5. O usuário pode pertencer a um ou mais departamentos, conforme configuração administrativa.
6. Papéis globais e departamentais determinam o conjunto máximo de ações permitidas; exceções por documento podem restringir ou conceder acesso conforme política definida.
7. A API deve validar autorização em cada operação. Ocultar controles na interface não constitui controle de segurança.

## 2. Papéis iniciais

| Papel | Escopo e responsabilidade |
|---|---|
| Administrador | Administração global de usuários, departamentos, papéis e configurações |
| Gestor de departamento | Gestão dos documentos e membros no escopo departamental |
| Editor | Criação e edição de documentos nos escopos autorizados |
| Revisor | Revisão e aprovação/publicação quando autorizado |
| Leitor | Consulta de documentos autorizados |

A matriz detalhada de permissões deve ser implementada como dados/configuração e coberta por testes. Não codificar regras dispersas em componentes de interface.

## 3. Organização

1. Cada documento possui um departamento proprietário.
2. Departamentos podem possuir hierarquia por meio de departamento-pai.
3. Categorias podem ser organizadas hierarquicamente.
4. Um documento pode possuir tags e referências para outros documentos.
5. Referenciar outro documento não cria cópia do conteúdo.
6. Mover um documento deve preservar seu histórico e registrar a operação na auditoria.
7. A mudança de departamento pode alterar o conjunto de pessoas autorizadas; a operação deve recalcular/validar o acesso efetivo.

## 4. Documentos e estados

Estados do fluxo:
- **Rascunho:** conteúdo em elaboração, não disponível na consulta geral.
- **Em revisão:** submetido para avaliação.
- **Publicado:** versão aprovada e disponível a leitores autorizados.
- **Arquivado:** retirado do fluxo ativo; consulta depende da política de acesso.

Regras:
1. Todo documento deve ter título, departamento proprietário e responsável.
2. Um documento pode ter descrição, categoria, tags e anexos.
3. Somente usuários autorizados podem criar, editar, revisar, publicar, arquivar ou excluir logicamente documentos.
4. Publicar exige uma versão válida e autorização de publicação.
5. Uma edição posterior não modifica a versão publicada.
6. A publicação deve apontar para uma versão imutável.
7. Arquivar não apaga versões nem registros de auditoria.
8. Exclusão física não deve ser oferecida no fluxo normal do MVP.

## 5. Versões

1. Cada gravação relevante gera uma versão identificável.
2. Versões são imutáveis após persistidas.
3. Uma versão deve registrar autor, data, conteúdo Markdown e metadados necessários à reprodução.
4. A versão publicada permanece disponível até outra versão ser publicada ou o documento ser arquivado.
5. Restauração cria uma nova versão baseada no conteúdo antigo; não reescreve o histórico.
6. Atualizações concorrentes devem ser detectadas por controle otimista.
7. Falha de concorrência deve preservar os dados enviados e informar que existe uma versão mais recente.

## 6. Comentários

1. Comentários possuem autor, data, documento e conteúdo.
2. Comentários podem receber respostas e ser resolvidos por usuário autorizado.
3. Comentários ancorados a trechos devem guardar a versão de origem e uma referência ao trecho.
4. Se o trecho deixar de existir após edição, o comentário não deve ser associado silenciosamente a outro texto; deve ser marcado como âncora não resolvida.
5. Comentários não alteram o conteúdo Markdown do documento.

## 7. Mídia e anexos

1. Arquivos pertencem a um documento e, quando necessário, a uma versão.
2. Upload exige autorização para editar o documento.
3. O sistema valida tamanho, extensão permitida e tipo MIME detectado.
4. O nome físico do arquivo é gerado pela aplicação; o nome original é preservado apenas como metadado.
5. Acesso a arquivo exige autorização equivalente à do documento relacionado.
6. Arquivos não devem ser servidos por URL pública previsível.
7. Remoção de um arquivo referenciado por versão publicada deve ser bloqueada ou tratada por política de retenção, para não quebrar o histórico.

## 8. Pesquisa

1. Resultados devem respeitar as permissões efetivas do usuário.
2. Pesquisa considera título, conteúdo, tags e metadados definidos.
3. Filtros iniciais: departamento, categoria, estado e tags.
4. Documentos em rascunho ou revisão não aparecem para leitores sem permissão específica.
5. A API não deve retornar trechos, títulos ou contagens que revelem documentos sem autorização.

## 9. Importação DOCX

1. O DOCX original deve ser preservado.
2. A conversão gera uma versão em rascunho, nunca publicação automática.
3. O sistema deve apresentar avisos de conversão e elementos potencialmente perdidos.
4. O usuário responsável deve revisar o resultado antes de submeter para revisão/publicação.
5. A importação deve registrar usuário, data, arquivo original e resultado do processamento.

## 10. Auditoria

Registrar, no mínimo:
- login bem-sucedido e tentativas relevantes de falha;
- criação, alteração, bloqueio e desativação de usuários;
- alterações de papéis, departamentos e permissões;
- criação, edição, movimentação, publicação e arquivamento de documentos;
- uploads e remoções de anexos;
- importações e restaurações de versões.

O registro deve identificar ator, ação, alvo, data/hora e contexto técnico mínimo. Não registrar senhas, tokens ou conteúdo sensível desnecessário.
