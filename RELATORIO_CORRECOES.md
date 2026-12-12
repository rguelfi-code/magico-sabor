# Mágico Sabor — relatório das correções da versão paralela

Data da implementação local: 2026-12-11.

## Escopo e isolamento

- Base usada: `magico_sabor_v11.html` do repositório `rguelfi-code/magico-sabor` (versão mais recente pela data de postagem, 2026-11-27). `v12`/`v24` não foram usadas.
- Os arquivos `magico_sabor_dados*.json` **não foram abertos nem copiados**.
- Nada foi publicado: sem push, sem merge, sem PR e sem alteração do app em uso.
- A versão corrigida se identifica visualmente como **versão paralela** no cabeçalho, no rodapé e nos estados de salvamento.
- Armazenamento isolado da v11 em uso, mesmo se aberta na mesma origem:
  - prefixo de `localStorage`/`sessionStorage`: `msV11Corrigido:`;
  - IndexedDB: `MagicoSaborDB_v11_corrigido`;
  - arquivo de sincronização GitHub: `magico_sabor_dados_v11_corrigido.json`;
  - token, backup diário, importação temporária e nome do arquivo de autosave também usam chaves próprias.
- A versão paralela **não carrega automaticamente** os dados oficiais nem grava sobre o arquivo de dados do app em uso.

## Arquivos

| Arquivo | Linhas | Bytes | SHA-256 |
|---|---:|---:|---|
| `original/magico_sabor_v11.html` | 4.032 | 291.911 | `ede3207603ceda0015b943d1e790b4eba624347c38db9fae6f1d1c294fefc6bf` |
| `magico_sabor_v11_corrigido.html` | 4.384 | 309.540 | `e29e3995bb2b2856b15ab6de1dce6d13cc3616e4a2f8678601e36cad4d952ce7` |
| `tests/run_tests.js` | 369 | 17.432 | `781fef52c499cacd343934e0614e0417e92dbdf3093fd694bca8decff00a00b1` |
| `RELATORIO_CORRECOES.md` | — | — | este arquivo |

Diff contra a original: **41 hunks**, aproximadamente **391 linhas removidas** e **738 linhas adicionadas** (contagem de `diff -u`, excluindo cabeçalhos). Parte do acréscimo são helpers, validações, estados de persistência e textos explicativos; o visual e a estrutura geral foram preservados.

Funções principais alteradas/criadas no arquivo corrigido:

- persistência: `msSalvarLocalImediato` (linha 1306), `msCarregarLocalInicial` (1340), `configurarGitHub` (1376), `carregarDoGitHub` (1407), `salvarNoGitHub` (1447);
- validações/duplicados: `msMostrarErros` (1947), `msTratarDuplicado` (1987);
- cadastros/componente: `salvarProduto` (2031), `calcularComp` (2103), `salvarComponente` (2126);
- precificação: `calcular` (2517), `calcularLucroManual` (2569), `salvarPrecificacao` (2576), `editarPrec` (2621);
- vendas/cliente: `calcularResumo` (2781), `salvarEncomenda` (2791), `salvarCliente` (2823).

## Correções por item

### 1. Persistência local imediata e estados reais

- Toda alteração relevante grava primeiro no `localStorage` do namespace paralelo, mesmo sem GitHub.
- A interface não promete mais “salvando no GitHub automaticamente” sem conexão. Os estados distinguem:
  - salvo neste aparelho;
  - GitHub não conectado;
  - salvo neste aparelho, sincronização pendente;
  - sincronizado com o GitHub **da versão paralela**.
- Dados locais pendentes não são substituídos silenciosamente por dados remotos ao abrir. Recarregar do GitHub paralelo exige confirmação quando acionado pelo botão.
- Ao conectar o GitHub na versão paralela, se já houver dados locais, o app pergunta se deve enviá-los ao arquivo paralelo; ele não carrega o arquivo oficial.
- Falha de sincronização mantém a cópia local e o estado pendente, sem baixar backup automaticamente a cada erro.
- Saldos iniciais e recebimentos parciais de Contas a Receber também passaram a persistir.
- Foi corrigida a abertura ausente da `div.dados-bar`, que deixava status/botões soltos no HTML.

### 2. Conversão de unidades

- Helpers únicos normalizam `kg↔g`, `L↔ml` e unidades (`un`, `unidade`, `unidades`, `pacote`, `caixa` como unidade contável quando aplicável).
- No componente, o rendimento automático soma quantidades **convertidas** para a unidade do rendimento.
  - Exemplo corrigido: 0,5 kg → 500 g; custo total R$ 10,00 → R$ 0,02/g.
- A linha do ingrediente mostra a conversão quando a unidade difere da unidade do rendimento.
- Mistura incompatível (ex.: kg com ml no mesmo rendimento) gera aviso e bloqueia salvar o componente até corrigir a unidade/rendimento.

### 3. Modelo único de rendimento

Regra adotada e rotulada na tela:

> Todas as quantidades de ingredientes, componentes e embalagens são **totais da receita inteira**. O custo total da receita é dividido pelo rendimento para obter o custo por unidade.

- Ingrediente, componente e embalagem seguem a mesma regra; não há multiplicação escondida pelo rendimento.
- `qtdEmbalada` (produtos por embalagem) serve apenas para sugerir/conferir o total de embalagens: `ceil(rendimento / qtdEmbalada)`. A quantidade de embalagens informada na lista continua sendo o total da receita.
- A tela mostra subtotal/custo total da receita e custo por unidade.
- Precificações antigas, sem `modeloRendimento: 'receita-total-v2'`, são convertidas ao abrir para edição:
  - quantidade de componente × rendimento antigo;
  - quantidade de embalagem × rendimento antigo ÷ produtos por embalagem;
  - aviso visível pede conferência antes de salvar;
  - ao salvar, grava `modeloRendimento: 'receita-total-v2'`.
- Isso preserva o custo calculado pelo modelo antigo, mas muda a interpretação exibida das quantidades; por isso a conferência humana continua necessária na migração de receitas reais.

### 4. Preço real, margem real e preço abaixo do custo

- Enquanto o preço final não é editado manualmente, ele acompanha o preço sugerido quando a receita muda.
- Se o preço real foi digitado manualmente, ele é preservado, mas a tela mostra lucro/un, margem real e alerta quando está abaixo do custo.
- Salvar abaixo do custo exige confirmação explícita com preço, custo/un, prejuízo/un e margem real. Cancelar não salva e devolve o foco ao preço.
- Exemplo da análise: custo R$ 20,00 e preço R$ 13,89 agora geram alerta de prejuízo e confirmação obrigatória.

### 5. Validações claras

- Campos obrigatórios principais marcados com `*`.
- Erros aparecem em resumo no formulário/página e junto aos campos, com destaque visual e foco no primeiro erro; o conteúdo digitado é preservado.
- Cobertura principal: produto, ingrediente, embalagem, componente, precificação, encomenda e cliente, incluindo edição genérica quando aplicável.
- Cliente: telefone/WhatsApp precisa ter DDD e 10 ou 11 dígitos; e-mail e CPF/CNPJ são validados quando preenchidos. CPF/CNPJ usam validação de tamanho e dígitos verificadores.

### 6. Lista de Produtos e duplicados

- Causa encontrada: `salvarProduto()` não renderizava a lista nem persistia, diferente dos outros cadastros.
- Agora salvar produto ordena, fecha o formulário, atualiza a lista e o seletor de precificação, persiste localmente, confirma com o nome e destaca/localiza o item.
- Nome duplicado (sem diferenciar maiúsculas/acentos na comparação) pede confirmação; cancelar localiza e destaca o item existente em vez de criar outro silenciosamente. A mesma proteção foi aplicada aos cadastros principais e à edição genérica.

### 7. Encomenda sem preço

- Todos os produtos podem ser escolhidos, mesmo sem precificação.
- Item sem preço aparece destacado como “sem preço” e possui campo de **preço manual**.
- Salvar é bloqueado se houver item com quantidade inválida ou preço zerado/ausente, inclusive na edição de encomenda.
- Preço manual confirmado é gravado no item com `precoManual: true`.
- Exemplo corrigido: 2 unidades sem preço + frete de R$ 10,00 não salvam mais como total de R$ 10,00; com preço manual de R$ 25,00, subtotal R$ 50,00 e total R$ 60,00.

### 8. Peso total e cadeia de custo com perda

- Peso/volume total soma ingredientes e componentes convertidos para g/ml.
  - 0,25 kg + 250 g = **500 g**.
  - Massa e volume são exibidos separadamente se ambos existirem.
- Regra única de perda, documentada na tela e no código:

> A perda incide “por dentro” sobre o **subtotal completo**, incluindo ingredientes, componentes **e embalagem**.

- O campo “total com perda”, a composição e o preço por g/ml usam a mesma cadeia auditável.
- Cenário de referência preservado: R$ 5,00 + R$ 5,00 + R$ 2,00 = R$ 12,00; perda de 10% → R$ 13,33; mão de obra 40% e operacional 10% sobre o custo com perda → custo total R$ 20,00; margem de 40% → preço sugerido R$ 33,33.

## Testes executados

Comando principal:

```bash
node ~/workspace/magico-sabor-correcoes/tests/run_tests.js
```

Resultado: **15 testes passaram**.

Cobertura dos testes:

1. conversão 0,5 kg → 500 g, 1,5 L → 1.500 ml, incompatibilidade kg/ml e custo de R$ 0,02/g;
2. precificação de referência R$ 12,00 → R$ 13,33 → R$ 20,00 → R$ 33,33;
3. validações puras de telefone e item de encomenda sem preço;
4. produto vazio com erro inline/resumo e formulário preservado;
5. salvar produto atualiza a lista e persiste no namespace paralelo, sem usar a chave oficial;
6. recarregar com o mesmo `localStorage` mantém o produto e a lista;
7. componente com 0,5 kg gera rendimento de 500 g e custo unitário de R$ 0,02/g;
8. peso total 0,25 kg + 250 g = 500 g e custo com perda incluindo embalagem;
9. rendimento 1, 10 e 100 sem dupla contagem, incluindo receita escalada e mesmo total com divisor diferente;
10. preço manual abaixo do custo avisa, não salva sem confirmação e salva após confirmação explícita;
11. cliente com telefone/CPF incompletos não salva, marca campos e preserva digitados;
12. encomenda vazia e produto sem preço são bloqueados; preço manual permite salvar com total correto;
13. duplicado pode ser cancelado e localiza o existente;
14. precificação antiga converte componente/embalagem ao editar e mostra aviso;
15. namespace e arquivo GitHub paralelos, sem chaves oficiais no caminho principal.

Sintaxe JavaScript dos dois scripts inline:

```bash
node --check /tmp/magico_script_0.js
node --check /tmp/magico_script_1.js
```

Resultado: **OK** nos dois scripts.

## Limitações e riscos

- Não havia Chromium/Firefox nem `jsdom` disponíveis no ambiente. Os testes usam Node com um DOM simulado mínimo e recarregamento simulado compartilhando o mesmo `localStorage`. Portanto, ainda falta validação visual real em navegador/celular: layout, foco, rolagem, destaque de duplicado, mensagens em telas pequenas e comportamento dos seletores.
- A sincronização com GitHub **não foi testada ao vivo**, por segurança e porque esta etapa não deve publicar nem usar token. O código foi revisado para usar somente `magico_sabor_dados_v11_corrigido.json`, buscar o SHA quando necessário e manter cópia local em caso de erro, mas o primeiro teste real deve ser feito com dados fictícios.
- IndexedDB/autosave em arquivo teve o nome separado, mas não foi exercitado no DOM simulado.
- A conversão de precificações antigas preserva a matemática do modelo anterior, mas receitas reais devem ser conferidas uma a uma antes de salvar, especialmente embalagens em grupos e componentes cuja quantidade tenha sido digitada com outra intenção.
- Validação de CPF/CNPJ pode recusar documentos fictícios ou digitados com erro; isso é intencional quando o campo é preenchido, mas deve ser observado no uso real.
- O app continua sendo um HTML único grande. As correções foram cirúrgicas, mas o diff é amplo porque persistência, validações e precificação estavam entrelaçadas.

## Futura migração/aprovação

1. Revisar este relatório e o diff contra `original/magico_sabor_v11.html`.
2. Criar uma **branch paralela** e adicionar somente `magico_sabor_v11_corrigido.html`, testes e este relatório; não substituir a v11 em uso.
3. Publicar/previsualizar a versão paralela em URL separada e testar com dados fictícios em navegador e celular.
4. Se for testar GitHub, confirmar que o arquivo criado/atualizado é apenas `magico_sabor_dados_v11_corrigido.json`.
5. Para migrar dados reais depois da aprovação explícita de Roberto:
   - fazer backup/exportação dos dados atuais antes;
   - importar uma cópia para a versão paralela, sem apagar a origem;
   - conferir produtos, clientes, encomendas e especialmente precificações antigas convertidas;
   - só então decidir se a versão corrigida substituirá a v11.
6. Se um dia a versão corrigida virar a oficial, planejar explicitamente a troca de namespace/arquivo de dados. Não basta renomear o HTML: é preciso decidir se ela continuará usando `msV11Corrigido:` e `magico_sabor_dados_v11_corrigido.json`, ou se haverá uma migração controlada para as chaves/arquivo oficiais, com backup e possibilidade de retorno.
