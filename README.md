# Performance Teleprompter

Aplicativo web de teleprompter profissional: escreva roteiros, leia com
rolagem automática, grave com a câmera do dispositivo e acompanhe a leitura
por voz. Funciona no computador, celular e tablet; instala como aplicativo
(PWA) e sincroniza roteiros entre dispositivos via Supabase.

## Stack

- **Next.js 16** (App Router) + **TypeScript** + **React 19**
- **Tailwind CSS 4**
- **Supabase** (Auth + Postgres com RLS) — opcional; sem ele o app roda em modo local
- **PWA**: manifest + service worker (cache só de assets estáticos)
- **Playwright** para testes de interface

## Rodando em desenvolvimento

```bash
npm install
npm run dev
# abra http://localhost:3000
```

## Configurando o Supabase (sincronização entre dispositivos)

1. Crie um projeto gratuito em [supabase.com](https://supabase.com).
2. No painel, abra **SQL Editor → New query**, cole o conteúdo de
   `supabase/schema.sql` e clique em **Run**. Isso cria a tabela `scripts`
   com Row Level Security (cada usuário só acessa os próprios roteiros).
3. Em **Project Settings → API**, copie a **Project URL** e a chave
   **anon public**.
4. Crie o arquivo `.env.local` (veja `.env.local.example`):

   ```bash
   cp .env.local.example .env.local
   ```

   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://seu-projeto.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=sua-chave-anon-publica-aqui
   ```

5. Em **Authentication → URL Configuration**, defina a URL do app em
   produção como **Site URL** e adicione-a em **Redirect URLs** (necessário
   para a recuperação de senha funcionar).

Sem essas variáveis o app funciona em **modo local**: roteiros salvos apenas
no navegador (localStorage), sem login. As alterações feitas offline ficam
numa fila simples de sincronização (`pt-sync-queue-v1`).

## Deploy na Vercel

1. Suba o projeto para um repositório no GitHub.
2. Na Vercel, **Add New → Project** e importe o repositório.
3. Em **Environment Variables**, adicione `NEXT_PUBLIC_SUPABASE_URL` e
   `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. Deploy. A URL pública gerada já é o app final.

> A câmera e a gravação exigem **HTTPS** (a Vercel já fornece) e permissão
> do navegador. Em `http://localhost` também funciona para testes.

## Funcionalidades

### Editor de roteiros
- Escrever/colar texto de qualquer tamanho, título editável.
- **Salvamento automático** (debounce de 800 ms) com indicador
  “Salvando… / Salvo às HH:MM”.
- Criar, renomear, duplicar, excluir (com confirmação) e pesquisar roteiros.
- Contador de palavras e tempo estimado de leitura.

### Teleprompter
- Rolagem vertical automática por **requestAnimationFrame** — nada de
  animação CSS: a velocidade é recalculada a cada frame a partir das
  palavras restantes e do ritmo em palavras por minuto (60–300 ppm), então
  mudar a velocidade no meio da leitura não dá saltos.
- Iniciar / Pausar / Continuar / Reiniciar; pausa automática no fim.
- Atalhos: `Espaço` iniciar/pausar, `↑`/`↓` velocidade, `R` reiniciar,
  `Esc` sair (não disparam enquanto você digita no editor).
- Progresso (%), tempo decorrido e tempo estimado.
- Ajustes persistidos: tamanho e cor da fonte, cor de fundo, espaçamento,
  largura da coluna, alinhamento, margens, posição da guia de leitura,
  opacidade do fundo e do texto, **modo espelho** (para vidro de
  teleprompter), inversão vertical (experimental) e destaque da linha atual.
- Tela cheia (Fullscreen API) e bloqueio de suspensão da tela (Wake Lock)
  quando disponíveis, com fallback silencioso.

### Gravação com câmera
- `getUserMedia` com câmera frontal/traseira e seletor de câmera.
- `MediaRecorder` com detecção automática do melhor formato suportado
  (WebM VP9/VP8 ou MP4).
- Teleprompter sobreposto ao preview, posicionado próximo à câmera, com
  transparência ajustável.
- Contador de gravação, download do vídeo (nada é enviado ao servidor).
- Controles grandes durante a gravação: pausar/retomar texto, ± velocidade,
  reiniciar.

### Acompanhamento por voz (experimental)
- Usa a **Web Speech API** do navegador (gratuita, sem servidor).
- Casa as palavras ouvidas com o roteiro (janela deslizante, tolera pausas
  e pequenas diferenças de pronúncia) e ajusta a posição do texto.
- Se o navegador não suportar, mostra um aviso claro e a rolagem automática
  continua funcionando normalmente.

## Testes

```bash
npx playwright install chromium   # só na primeira vez
npm run build                     # build de produção (inclui typecheck)
npx playwright test               # testes de interface (smoke)
```

Os testes em `tests/` cobrem: home carregando, criação de roteiro, autosave
no editor, rolagem do teleprompter avançando de fato (verifica `scrollTop`),
e layout sem overflow horizontal em 390×844 e 1280×800.

## Limitações conhecidas

- **Reconhecimento de voz**: funciona bem no Chrome/Edge (computador e
  Android). No Safari (iOS/macOS) o suporte à Web Speech API é limitado ou
  inexistente — nesse caso o app avisa e usa a rolagem automática.
- **Gravação de vídeo**: o formato depende do navegador — Chrome/Edge
  gravam WebM; Safari grava MP4. O app detecta e escolhe o melhor disponível.
  A gravação exige HTTPS (ou localhost) e permissão de câmera/microfone.
- **iOS**: o Safari exige interação do usuário para iniciar a câmera e não
  suporta Wake Lock em todas as versões; o app continua funcionando, apenas
  sem esses recursos.
- **Modo espelho**: inverte o texto horizontalmente para uso com vidro
  beam-splitter. A inversão vertical é experimental e vira o texto de cabeça
  para baixo — útil apenas para alguns suportes de espelho específicos.
- **Sincronização**: exige projeto Supabase configurado e login. Sem isso,
  os roteiros ficam apenas no dispositivo onde foram criados.
