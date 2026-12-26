# Kanban de estudos

Quadro Kanban para organizar cursos em três colunas: **Quero aprender**, **Estudando** e **Dominei**. Feito em HTML, CSS e JavaScript puro, sem framework, sem build e sem dependências. Os dados ficam salvos no navegador.

**Demo:** https://gabrielroma0.github.io/kanban-estudos/

![Quadro com cursos nas três colunas, filtro por tecnologia e barra de progresso](docs/print-desktop.png)

<details>
<summary>Versão celular</summary>

<img src="docs/print-celular.png" alt="No celular as colunas ficam empilhadas e os botões de exportar e importar dividem uma linha" width="320" />

</details>

## O que dá para fazer

- Criar, editar e excluir cards com título, tecnologia, link do curso e notas. Excluir pede confirmação.
- Mover cards entre colunas de três jeitos:
  - **mouse:** arrastar e soltar (drag and drop nativo do HTML5);
  - **toque:** arrastar pela alça do card, com rolagem automática da página no celular;
  - **teclado:** botões "mover para a coluna anterior/seguinte" em cada card.
- Filtrar por tecnologia (Python, SQL, AWS, IA, APIs, Inglês, Deploy). Cada tag tem uma cor fixa, que aparece na borda do card.
- Ver o progresso: a porcentagem de cards em "Dominei", geral ou da tecnologia filtrada.
- Exportar o quadro em JSON e importar de volta, para backup. O arquivo importado é validado antes, e os erros aparecem card a card.

No primeiro acesso o quadro já vem com 14 cursos em "Quero aprender".

## Como rodar

Precisa de Python 3 (só para servir os arquivos) e Node 20 ou mais novo (só para os testes).

```bash
git clone https://github.com/GabrielRoma0/kanban-estudos.git
cd kanban-estudos
python3 -m http.server 8000   # depois abra http://localhost:8000
```

Rodar os testes:

```bash
npm test   # o mesmo que: node --test
```

Abrir o `index.html` direto do disco não funciona no Chrome nem no Edge: os navegadores bloqueiam módulos JavaScript carregados de `file://`. Quando isso acontece, a página mostra um aviso com o comando acima.

## Estrutura de pastas

```
.
├── index.html          página única: cabeçalho, quadro, diálogos e o modelo (template) do card
├── css/styles.css      estilos, layout responsivo e estados de arrastar
├── js/
│   ├── board.js        regras do quadro: funções puras, sem DOM e sem localStorage
│   ├── storage.js      leitura e gravação no localStorage
│   ├── seed.js         os 14 cursos iniciais e a migração de quadros antigos
│   ├── ui.js           interface: desenho, formulários, arrastar e soltar, exportar/importar
│   └── load-check.js   aviso para quando os módulos não carregam (file://)
├── tests/
│   ├── board.test.js   mover, filtrar, progresso, exportar/importar e validação
│   └── storage.test.js persistência, primeiro acesso, migração e dados corrompidos
├── docs/               prints usados neste README
└── favicon.svg
```

## Decisões técnicas

**JavaScript puro, sem framework e sem build.** É um app de uma tela, com um estado pequeno (uma lista de cards). Um framework traria dependências, build e configuração para resolver um problema que algumas funções de desenho resolvem. Sem build, o que está no repositório é exatamente o que roda no GitHub Pages.

**Regras separadas da interface.** `board.js` só tem funções puras: recebem um quadro e devolvem um quadro novo. O mesmo arquivo é importado pelo navegador e pelos testes do Node, então os testes cobrem o código que roda de verdade, sem precisar de navegador. `ui.js` lê o estado, desenha e liga os eventos.

**ES modules + servidor local.** Os módulos organizam o código e permitem esse compartilhamento com os testes. O custo é não abrir por `file://` no Chrome. A alternativa (scripts comuns com variáveis globais) abriria direto do disco, mas os testes teriam de carregar o código de um jeito improvisado.

**localStorage.** O quadro é pessoal e pequeno, e cabe com folga nos ~5 MB que os navegadores dão por site. Não precisa de servidor, conta nem login, e funciona sem internet depois de carregar. O que se perde é sincronizar entre aparelhos. Exportar e importar em JSON cobre o backup e a troca de aparelho de forma manual.

**Persistência à prova de falhas.**
- Os dados iniciais só entram no primeiro acesso: se você apagar todos os cards, eles não voltam.
- Cursos novos chegam a quem já tem um quadro por uma migração, que roda uma única vez. Ela só acrescenta, guarda antes uma cópia em `kanban-estudos:v1:antes-da-migracao` e não grava nada se algo falhar.
- Se os dados salvos estiverem corrompidos, o app guarda uma cópia numa chave de backup antes de recomeçar, e avisa.
- Se o navegador não deixar gravar (modo privado, armazenamento cheio), o app avisa em vez de travar.

**Arrastar e soltar em duas camadas.** No mouse, usa o drag and drop nativo do HTML5. No toque, o drag and drop nativo não é confiável, então o arrasto usa pointer events numa alça de 44 px com `touch-action: none`. Assim o resto do card continua rolando a página. O destino é guardado como "antes do card X" pelo id, e não por posição. Com o filtro escondendo cards, uma posição contada na tela cairia no lugar errado da lista completa.

**Importar substitui, não mescla.** O objetivo é restaurar um backup. Mesclar criaria dúvidas sobre cards duplicados. Antes de substituir, o app mostra quantos cards serão trocados por quantos.

**Validação do JSON importado.**
- O app confere o arquivo inteiro: formato, versão, título, tecnologia, coluna, link e ids repetidos.
- Só aceita links `http(s)`, o que impede um `javascript:` escondido no arquivo de virar link clicável.
- Campos desconhecidos são descartados, e o limite é de 1 MB.
- Os erros aparecem numa lista ("Card 3: coluna "feito" não existe"), e nada muda no quadro.

**Segurança.** Texto vindo do usuário entra na página só por `textContent`, nunca como HTML. Uma Content Security Policy só permite scripts do próprio site. Não há chaves, tokens nem dados pessoais no código.

**Acessibilidade.**
- Botões de verdade, com `aria-label` nos botões que só têm ícone (por exemplo: `Mover "CS50 Python" para Estudando`).
- Foco visível e link para pular direto para o quadro.
- Diálogos nativos (`<dialog>`), que prendem o foco e fecham com Esc.
- Depois de mover, editar ou excluir, o foco volta para o card (ou o vizinho), em vez de cair no topo da página.
- Avisos para leitor de tela numa região `aria-live`.
- Todas as cores de texto passam do contraste AA (4.5:1). As cores das tags foram ajustadas para isso.

## Formato do backup

```json
{
  "app": "kanban-estudos",
  "version": 1,
  "exportedAt": "2026-12-17T12:00:00.000Z",
  "cards": [
    {
      "id": "seed-cs50-python",
      "title": "CS50 Python",
      "tag": "python",
      "url": "https://cs50.harvard.edu/python/",
      "notes": "",
      "column": "quero",
      "createdAt": "2026-12-17T12:00:00.000Z",
      "updatedAt": "2026-12-17T12:00:00.000Z"
    }
  ]
}
```

Para quem edita o arquivo à mão:
- `column` aceita `quero`, `estudando` ou `dominei`.
- `tag` aceita o id (`ingles`) ou o nome (`Inglês`).
- `id` e as datas são opcionais: o app preenche o que faltar.

## Limitações

- Os dados ficam em um navegador de um aparelho. Limpar os dados do site apaga o quadro (por isso existe o "Exportar").
- Não há desfazer: excluir e importar são definitivos (os dois pedem confirmação).
- As tecnologias são fixas. Não dá para criar uma tag nova pela interface.
- No celular as colunas ficam empilhadas. Com muitos cards em "Quero aprender", as outras colunas ficam bem para baixo.
- A fonte Inter vem do Google Fonts. Sem internet, o app usa a fonte do sistema.
- O que foi testado:
  - **Automatizado:** só as regras e a persistência (`node --test`).
  - **No navegador (Chromium):** a interface, incluindo o arrasto por toque, testado com toque emulado.
  - **Não testado:** Safari e Firefox.

## Próximos passos

- Desfazer a última ação (excluir, mover, importar).
- Tecnologias personalizáveis, com cor escolhida pelo usuário.
- Colunas recolhíveis ou em abas no celular.
- Testes de ponta a ponta da interface com Playwright.
- Funcionar offline como PWA, com a fonte servida pelo próprio site.
- Sincronização opcional entre aparelhos.
