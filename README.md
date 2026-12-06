# 🎵 Sonare — minhas músicas

Este repositório é a **nuvem do app Sonare**. As músicas ficam anexadas nas **Releases**, que no GitHub não têm limite de tamanho total nem de banda. Uma automação lê cada música e monta o `catalog.json`, que é o que o app lê.

> ⚠️ O repositório é **público**: qualquer pessoa com o link pode ouvir. Coloque aqui só músicas suas (ou que você tenha direito de distribuir).

## Limites (todos grátis)

- Cada arquivo pode ter até **2 GB** (uma música tem 3 a 50 MB).
- Cada Release aceita até **1000 arquivos**. Encheu? Crie outra Release (`vol-2`, `vol-3`…). O app junta todas.

---

## Configuração (só uma vez)

1. Crie um repositório **público** no GitHub chamado `sonare-musicas` e envie estes arquivos para ele.
2. Vá em **Settings → Actions → General → Workflow permissions**, marque **Read and write permissions** e clique em **Save**.
3. No app, em `src/config.ts`, coloque seu usuário em `CLOUD.user`.

## Adicionar músicas

1. No repositório, clique em **Releases** (coluna da direita) → **Create a new release** (ou **Edit** numa que já existe).
2. Em **Choose a tag**, digite `vol-1` e confirme. Título: `Volume 1`.
3. Arraste os arquivos de música para a caixa **Attach binaries**.
4. Clique em **Publish release** (ou **Update release**).
5. Espere 1 a 2 minutos. A aba **Actions** mostra "Atualizar catálogo" rodando. Quando ficar verde ✅, puxe a tela inicial do app pra baixo para atualizar.

**Dica:** o app usa as *tags* do arquivo (título, artista, álbum, capa). Se o arquivo não tiver tags, ele usa o nome: `Artista - Título.mp3`.

Pelo celular: abra o github.com no navegador e ative **"Versão para computador"** para ver o botão de anexar.

## Remover uma música

Edite a Release, clique no 🗑️ ao lado do arquivo e salve. O catálogo se atualiza sozinho.

## Não atualizou?

Aba **Actions** → **Atualizar catálogo** → **Run workflow**. A automação também confere sozinha a cada 6 horas.
