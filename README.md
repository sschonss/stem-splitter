# Stem Splitter

Aplicação web estática que separa uma música em faixas (stems) **no navegador**, sem backend e sem enviar áudio para servidores. Depois da separação, você mistura o que quiser ouvir — por exemplo vocais + guitarra + bateria — com mudo, solo e volume por faixa.

Publicado em: [https://sschonss.github.io/stem-splitter/](https://sschonss.github.io/stem-splitter/)

## Como usar

1. Abra o site (link acima).
2. Na primeira visita, o navegador baixa o modelo ONNX (~136 MB) do Hugging Face; ele fica em cache para as próximas vezes.
3. Envie um arquivo de áudio (MP3, WAV, FLAC, etc.).
4. Aguarde o progresso de download (se necessário) e de processamento. Músicas longas são divididas em trechos de ~7,8 s para economizar memória.
5. No **misturador**, use **M** (mudo), **S** (solo) e o controle de volume de cada faixa.
6. Use **Reproduzir** e a barra de posição para ouvir a combinação atual.
7. Baixe cada faixa em WAV ou o **mix atual** em WAV.

## Requisitos do navegador

- Navegador moderno (Chrome, Edge, Firefox ou Safari recentes).
- **WebAssembly** obrigatório (usado pelo ONNX Runtime Web).
- **WebGPU** opcional: se disponível, a separação tende a ser mais rápida; caso contrário o app usa WASM.
- Multithread WASM acelera o processamento quando o site é servido com cabeçalhos de isolamento cross-origin (dev local com Vite; o GitHub Pages pode rodar em thread única).
- Recomendado: desktop com RAM suficiente para músicas de vários minutos (o processamento é pesado).

## Tecnologia

- [Vite](https://vitejs.dev/) + React + TypeScript
- [ONNX Runtime Web](https://onnxruntime.ai/docs/tutorials/web/) para inferência no cliente
- Modelo **HTDemucs 6s** exportado para ONNX ([StemSplitio/htdemucs-6s-onnx](https://huggingface.co/StemSplitio/htdemucs-6s-onnx)), arquivo `htdemucs_6s_fp16weights.onnx`

Faixas produzidas (nessa ordem):

| ID      | Nome na interface |
|---------|-------------------|
| drums   | Bateria           |
| bass    | Baixo             |
| other   | Outros            |
| vocals  | Vocais            |
| guitar  | Guitarra          |
| piano   | Piano             |

## Desenvolvimento local

```bash
npm install
npm run dev
```

Build de produção:

```bash
npm run build
npm run preview
```

### Testes

```bash
npm run test:unit
npm run test:separation
npm run test:e2e:prepare
npm run test:e2e:short
```

Separação de ~5 min (loop do `test.mp3` do Demucs), mesma lógica de trechos/overlap-add, via `onnxruntime-node`:

```bash
npm run test:separation:5min
```

E2E no navegador (build com modelos locais em `public/models/`, gitignored):

```bash
VITE_LOCAL_MODELS=1 npm run build
npm run test:e2e:integration
npm run test:e2e:prepare-long
npm run test:e2e:long
```

## Créditos e licenças

- **Demucs / HTDemucs** — modelo de separação da Meta ([facebookresearch/demucs](https://github.com/facebookresearch/demucs)), licença MIT.
- **demucs-onnx / StemSplit** — export ONNX e documentação de uso no navegador ([StemSplit/demucs-onnx](https://github.com/StemSplit/demucs-onnx)), licença MIT.
- Pesos ONNX hospedados em [Hugging Face — StemSplitio/htdemucs-6s-onnx](https://huggingface.co/StemSplitio/htdemucs-6s-onnx).
- **ONNX Runtime** — Microsoft, licença MIT.

Este repositório não inclui os pesos do modelo (limite de tamanho do GitHub); eles são baixados em tempo de execução a partir do Hugging Face.

## Deploy

O workflow `.github/workflows/deploy-pages.yml` faz build e publica o conteúde de `dist/` no GitHub Pages ao dar push na branch `main`.