# Manual de Identidade Visual — DS Conhecimento
**Empresa:** Di-Santinni  
**Produto:** Enterprise Knowledge Platform  
**Conceito Homologado:** B — "Matriz em Cascata" (The Modular Cascade)  
**Versão:** 1.0 (Produção Definitiva)

---

## 1. A Marca e a Ideia Central

O **DS Conhecimento** é a plataforma corporativa oficial da **Di-Santinni** destinada à centralização, governança, consulta e versionamento de manuais operacionais, instruções de trabalho e procedimentos homologados.

### A Metáfora Visual: "Matriz em Cascata"
O símbolo do DS Conhecimento é composto por quatro blocos geométricos modulares em proporção harmônica:
1. **O Pilar Base (Vertical Esquerdo):** Simboliza a solidez, a governança institucional e a conformidade das diretrizes corporativas da Di-Santinni.
2. **Os Módulos Escalonados (Centro e Direita):** Representam a arquitetura documental em cascata (*Departamentos > Sistemas & Áreas > Procedimentos*).
3. **O Quadrante de Foco (Superior Direito em Teal Vibrante `#14B8A6`):** Representa o procedimento homologado em execução, a precisão da informação e a melhoria contínua.

---

## 2. Arquitetura de Logotipos e Versões

O kit de identidade contempla as seguintes versões oficiais em SVG e PNG:

| Arquivo | Descrição | Aplicação Recomendada |
|---|---|---|
| `ds-conhecimento-horizontal.svg` | **Logotipo Principal Horizontal** | Cabeçalho do portal web, documentos oficiais, apresentações institucionais. |
| `ds-conhecimento-stacked.svg` | **Logotipo Vertical / Quadrado** | Crachás corporativos, cartões de visita, totens e sinalização interna. |
| `ds-conhecimento-symbol.svg` | **Símbolo Isolado Master** | Avatares de sistema, marcas d'água, aplicações com espaço restrito (>32px). |
| `ds-conhecimento-symbol-small.svg` | **Símbolo Micro (Corte 16-24px)** | Favicon da aba do navegador, ícone da barra de navegação, micro-badges. |
| `ds-conhecimento-symbol-app-icon.svg` | **Ícone de Aplicativo / Mobile** | Tile corporativo para atalhos desktop, PWA corporativo e mobile app. |
| `ds-conhecimento-*-black.svg` | **Versão Monocromática Preta** | Impressões preto e branco, documentos internos sem chancela colorida. |
| `ds-conhecimento-*-white.svg` | **Versão Revertida (Branco)** | Fundos escuros, fotografias com alto contraste e painéis noturnos. |
| `ds-conhecimento-*-mono-#0F766E.svg` | **Versão Monocromática Teal** | Estamparia a uma cor, brindes corporativos e chancela de auditoria. |

---

## 3. Área de Proteção e Proporções

Para garantir a máxima legibilidade e impacto visual, o logotipo deve sempre estar resguardado por uma **Área de Não Interferência (Clear Space)**.

- **Unidade Métrica $X$:** A unidade de medida é definida pela largura do módulo pilar do símbolo ($X = 44\text{px}$ na escala base de $256\text{px}$).
- **Espaço Mínimo Obrigatório:** Em todas as aplicações, deve ser mantido um raio livre de no mínimo **$1X$** em torno do logotipo, no qual nenhum outro elemento gráfico, texto, borda ou fio divisório poderá invadir.

```
+-------------------------------------------------------+
|                       1X                              |
|   1X   [ SÍMBOLO ]  |  DS CONHECIMENTO         1X     |
|                       1X                              |
+-------------------------------------------------------+
```

---

## 4. Reduções Mínimas de Reprodução

Para evitar perda de detalhe ou fechamento dos vãos intermodulares:

| Versão | Mínimo Digital | Mínimo Impresso |
|---|---|---|
| **Logotipo Horizontal Completo** | $140\text{px}$ de largura | $32\text{mm}$ de largura |
| **Logotipo Vertical (Stacked)** | $80\text{px}$ de largura | $22\text{mm}$ de largura |
| **Símbolo Master** | $32\text{px} \times 32\text{px}$ | $10\text{mm} \times 10\text{mm}$ |
| **Símbolo Micro (`-small` / Favicon)** | $16\text{px} \times 16\text{px}$ | $5\text{mm} \times 5\text{mm}$ |

> [!IMPORTANT]
> Em resoluções iguais ou inferiores a $24\text{px}$, utilize obrigatoriamente o arquivo `ds-conhecimento-symbol-small.svg` (ou o pacote `web-icons/favicon.ico`), cujo espaçamento intermodular e raio de quinas foram refinados especificamente para a grade de pixels de telas corporativas.

---

## 5. Especificação Cromática Oficial

A paleta de cores foi desenvolvida para aliar autoridade institucional, serenidade documental e contraste rigoroso de acessibilidade (WCAG AAA).

| Nome da Cor | Amostra | HEX | RGB | CMYK | Pantone |
|---|:---:|---|---|---|---|
| **Deep Teal Di-Santinni** (Primária) | 🟢 | `#0F766E` | `15, 118, 110` | `87, 0, 7, 54` | Pantone 7715 C |
| **Vivid Teal / Foco** (Acento) | 🔵 | `#14B8A6` | `20, 184, 166` | `89, 0, 10, 28` | Pantone 3262 C |
| **Slate Night** (Neutro Escuro) | ⚫ | `#0F172A` | `15, 23, 42` | `64, 45, 0, 84` | Pantone 532 C |
| **Slate Light** (Fundo Documental) | ⚪ | `#F8FAFC` | `248, 250, 252` | `2, 1, 0, 1` | — |
| **Pure White** (Superfícies) | ⚪ | `#FFFFFF` | `255, 255, 255` | `0, 0, 0, 0` | — |

### Relação de Contraste e Acessibilidade (WCAG 2.1)
- `#0F766E` sobre `#FFFFFF`: Taxa de contraste **5.2 : 1** (Aprovado WCAG AA para texto corrido e AAA para títulos e ícones).
- `#0F172A` sobre `#FFFFFF`: Taxa de contraste **15.8 : 1** (Aprovado WCAG AAA).
- `#FFFFFF` sobre `#0F766E`: Taxa de contraste **5.2 : 1** (Aprovado WCAG AA/AAA).

---

## 6. Tipografia Institucional Complementar

Para a interface da plataforma, documentações técnicas e comunicações internas:

1. **Família Primária de Interface:** **Plus Jakarta Sans** ou **Inter**
   - **Títulos e Cabeçalhos:** *Bold* (700) ou *ExtraBold* (800)
   - **Subtítulos e Navegação:** *SemiBold* (600)
   - **Corpo de Texto e Procedimentos:** *Regular* (400) com altura de linha (*line-height*) de 1.7
2. **Família de Código / Instruções Técnicas:** **JetBrains Mono** ou **Fira Code**

---

## 7. Usos Incorretos e Proibições

Para preservar a integridade da identidade da Di-Santinni, é expressamente proibido:
1. **Distorcer as proporções:** Nunca achatar ou esticar o símbolo ou o logotipo.
2. **Alterar cores:** Não utilize gradientes não homologados, sombras projetadas, bisel ou contornos externos (*strokes* artificiais).
3. **Mudar a posição relativa dos módulos:** Os 4 blocos geométricos possuem relação milimétrica fixa; nunca desloque ou rotacione qualquer um dos retângulos.
4. **Fundos de baixo contraste:** Não aplique a versão colorida sobre fundos concorrentes (como verdes, amarelos ou imagens ruidosas). Nesses casos, use a versão em caixa branca ou versão monocromática contrastante.
5. **Redigitar o logotipo com fontes aleatórias:** A assinatura do logotipo é composta por traçados vetoriais fechados; nunca reescreva "DS CONHECIMENTO" com fontes convencionais do Word ou navegador.

---

## 8. Estrutura do Kit de Arquivos Entregue

```
brand-identity-ds/dist/
├── svg/                               # Vetores master em curvas
│   ├── ds-conhecimento-symbol.svg     # Símbolo colorido master
│   ├── ds-conhecimento-symbol-mono.svg# Símbolo monocromático escuro
│   ├── ds-conhecimento-symbol-small.svg# Símbolo otimizado para 16px
│   ├── ds-conhecimento-horizontal.svg # Logotipo horizontal colorido
│   ├── ds-conhecimento-horizontal-white.svg
│   ├── ds-conhecimento-horizontal-black.svg
│   ├── ds-conhecimento-stacked.svg    # Logotipo vertical / quadrado
│   └── ds-conhecimento-stacked-white.svg
├── web-icons/                         # Pacote web & PWA corporativo
│   ├── favicon.ico                    # Multi-resolução 16/32/48px
│   ├── favicon-16.png
│   ├── favicon-32.png
│   ├── favicon-48.png
│   ├── apple-touch-icon.png           # 180x180 px
│   ├── icon-192.png                   # PWA Android
│   ├── icon-512.png                   # Splash PWA
│   ├── site.webmanifest               # Manifesto web corporativo
│   └── head-snippet.html              # Trecho HTML pronto para inclusão
├── slides/                            # Slides individuais em alta resolução
│   ├── slide-01.png
│   └── ...
├── brand-guidelines.md                # Este manual oficial de diretrizes
└── index.html                         # Apresentação interativa da identidade
```
