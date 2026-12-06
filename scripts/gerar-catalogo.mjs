// Gera o catalog.json que o app Sonare lê.
// Roda sozinho no GitHub Actions: varre as músicas anexadas nas Releases,
// lê título/artista/álbum/capa de cada arquivo e salva tudo em catalog.json.
//
// Uso local para testar com uma pasta:  node scripts/gerar-catalogo.mjs --pasta ./teste
import { parseFile } from 'music-metadata';
import { createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const AUDIO = /\.(mp3|m4a|aac|flac|ogg|opus|wav)$/i;
const LRC = /\.lrc$/i;
/** "Minha.Musica.mp3" e "Minha.Musica.lrc" → mesma chave, para casar música e letra. */
const chave = (nome) => nome.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const CATALOG = 'catalog.json';
const CAPAS = 'capas';

const token = process.env.GITHUB_TOKEN;
const repo = process.env.GITHUB_REPOSITORY; // "usuario/repositorio"

/** Tira sobras como "-converted", "(Official Video)", "prod. Fulano". */
function limpar(raw) {
  let s = raw
    .replace(AUDIO, '')
    .replace(/[._]+/g, ' ')
    .replace(/\s*[-–]?\s*\b(converted|convertido|final|copy|c[oó]pia|remaster(ed)?|hq|hd|320 ?kbps|128 ?kbps)\b\s*$/gi, '')
    .replace(/[([][^)\]]*(official|oficial|video|v[ií]deo|lyric|letra|audio|[aá]udio|clipe|visualizer)[^)\]]*[)\]]/gi, '')
    .replace(/\s*[([]?\bprod\.?(\s+by)?\s+[^)\]]+[)\]]?\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  s = s.replace(/\s*[-–]?\s*\b(converted|convertido|final)\b\s*$/gi, '').replace(/[-–\s]+$/, '').trim();
  return s || raw.trim();
}

function nomeBonito(arquivo) {
  // GitHub troca espaços por pontos no nome dos anexos: "Minha.Musica.mp3"
  const base = limpar(arquivo);
  const partes = base.split(' - ');
  if (partes.length >= 2) return { artist: partes[0].trim(), title: partes.slice(1).join(' - ').trim() };
  return { artist: '', title: base || 'Sem título' };
}

/** Lê as tags do arquivo e salva a capa embutida (se houver). */
async function lerMusica(caminho, id, nomeArquivo) {
  const guess = nomeBonito(nomeArquivo);
  let meta = null;
  try {
    meta = await parseFile(caminho, { duration: true });
  } catch (e) {
    console.warn(`  ! não consegui ler as tags de ${nomeArquivo}: ${e.message}`);
  }
  const c = meta?.common ?? {};
  let cover = null;
  const pic = c.picture?.[0];
  if (pic?.data?.length) {
    const ext = pic.format?.includes('png') ? 'png' : 'jpg';
    mkdirSync(CAPAS, { recursive: true });
    cover = `${CAPAS}/${id}.${ext}`;
    writeFileSync(cover, pic.data);
  }
  return {
    title: limpar(c.title?.trim() || guess.title),
    artist: c.artist?.trim() || c.albumartist?.trim() || guess.artist || 'Desconhecido',
    album: c.album?.trim() || undefined,
    genre: c.genre?.[0] || undefined,
    duration: meta?.format?.duration ? Math.round(meta.format.duration) : 0,
    cover,
  };
}

async function gh(url) {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
  });
  if (!res.ok) throw new Error(`GitHub API ${res.status} em ${url}`);
  return res.json();
}

/** Todas as músicas anexadas em todas as Releases do repositório. */
async function listarAnexos() {
  const anexos = [];
  const letras = new Map(); // chave do nome → URL do .lrc
  for (let page = 1; ; page++) {
    const releases = await gh(`https://api.github.com/repos/${repo}/releases?per_page=100&page=${page}`);
    if (!releases.length) break;
    for (const r of releases) {
      if (r.draft) continue;
      for (let ap = 1; ; ap++) {
        const assets = ap === 1 && r.assets.length < 100 ? r.assets : await gh(`${r.assets_url}?per_page=100&page=${ap}`);
        for (const a of assets) {
          if (LRC.test(a.name)) letras.set(chave(a.name), a.browser_download_url);
          if (AUDIO.test(a.name)) {
            anexos.push({ id: String(a.id), name: a.name, url: a.browser_download_url, apiUrl: a.url, createdAt: a.created_at });
          }
        }
        if (assets.length < 100) break;
      }
    }
    if (releases.length < 100) break;
  }
  for (const a of anexos) a.lyrics = letras.get(chave(a.name)) ?? null;
  return anexos;
}

async function baixarAnexo(a, destino) {
  // Baixa pela API (funciona também em repositório privado)
  const res = await fetch(a.apiUrl, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/octet-stream' } });
  if (!res.ok || !res.body) throw new Error(`download falhou (${res.status})`);
  await pipeline(Readable.fromWeb(res.body), createWriteStream(destino));
}

async function main() {
  const antigo = existsSync(CATALOG) ? JSON.parse(readFileSync(CATALOG, 'utf8')) : { tracks: [] };
  const porId = new Map((antigo.tracks ?? []).map((t) => [t.id, t]));
  const pastaIdx = process.argv.indexOf('--pasta');
  const tracks = [];

  if (pastaIdx > -1) {
    // Modo de teste local
    const pasta = process.argv[pastaIdx + 1];
    for (const nome of readdirSync(pasta).filter((n) => AUDIO.test(n))) {
      const id = nome.replace(/[^a-z0-9]+/gi, '-').toLowerCase();
      const info = await lerMusica(path.join(pasta, nome), id, nome);
      tracks.push({ id, ...info, file: `${pasta}/${nome}`, addedAt: statSync(path.join(pasta, nome)).mtime.toISOString() });
    }
  } else {
    if (!token || !repo) throw new Error('Faltam GITHUB_TOKEN e GITHUB_REPOSITORY (rode pelo GitHub Actions).');
    const anexos = await listarAnexos();
    console.log(`Encontrei ${anexos.length} música(s) nas Releases.`);
    const tmp = path.join(tmpdir(), 'sonare');
    mkdirSync(tmp, { recursive: true });

    for (const a of anexos) {
      const ja = porId.get(a.id);
      if (ja) {
        tracks.push({ ...ja, title: limpar(ja.title), file: a.url, lyrics: a.lyrics }); // já processada: reaproveita
        continue;
      }
      console.log(`+ nova: ${a.name}`);
      const arq = path.join(tmp, `${a.id}-${a.name}`);
      try {
        await baixarAnexo(a, arq);
        const info = await lerMusica(arq, a.id, a.name);
        tracks.push({ id: a.id, ...info, file: a.url, lyrics: a.lyrics, addedAt: a.createdAt });
      } catch (e) {
        console.warn(`  ! pulei ${a.name}: ${e.message}`);
      } finally {
        rmSync(arq, { force: true });
      }
    }

    // Apaga capas de músicas que foram removidas
    const vivos = new Set(tracks.map((t) => t.id));
    for (const t of antigo.tracks ?? []) {
      if (!vivos.has(t.id) && t.cover) {
        rmSync(t.cover, { force: true });
        console.log(`- removida: ${t.title}`);
      }
    }
  }

  // Mais recentes primeiro
  tracks.sort((a, b) => (b.addedAt ?? '').localeCompare(a.addedAt ?? ''));
  for (const t of tracks) for (const k of Object.keys(t)) if (t[k] === undefined) delete t[k];

  const mudou = JSON.stringify(antigo.tracks ?? []) !== JSON.stringify(tracks);
  if (mudou) {
    writeFileSync(CATALOG, JSON.stringify({ updatedAt: new Date().toISOString(), tracks }, null, 2) + '\n');
    console.log(`catalog.json atualizado: ${tracks.length} música(s).`);
  } else {
    console.log('Nada mudou.');
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
