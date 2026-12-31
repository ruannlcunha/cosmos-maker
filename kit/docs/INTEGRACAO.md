# Como usar o Cosmos Kit no seu projeto

O Cosmos Kit monta, dentro do seu app ou jogo web, os personagens criados no Cosmos Maker. Ele usa as mesmas peças e o mesmo `.json`.

Há dois caminhos. Os dois criam a mesma pasta `cosmos-kit/`.

## Caminho 1: botão do Cosmos Maker (sem terminal)

Serve para projetos com **Vite**.

1. Monte o personagem no Cosmos Maker.
2. Clique em **Usar no meu app (.zip)**.
3. Extraia o zip na raiz do seu projeto.
4. Importe o personagem (veja [Mostrar o personagem](#mostrar-o-personagem)).

O zip traz só as peças do personagem atual. Para juntar outras, use o caminho 2.

## Caminho 2: comando

Precisa de Node 20 ou mais novo, Git e um projeto com `package.json`.

```bash
npx github:ruannlcunha/cosmos-maker init
```

Depois:

1. No Cosmos Maker, clique em **Salvar** e coloque o `.json` em `src/avatars`.
2. Rode `npm run cosmos:import`.

**Rode o import de novo sempre que** adicionar ou trocar um `.json`, pedir uma peça nova em `extraPieces` ou algo mudar no Cosmos Maker.

Se você veio do zip e quer usar o comando, rode o `init`: ele mantém o seu `cosmos.config.json` e acrescenta o `cosmos:import`.

## Configuração (`cosmos.config.json`)

| Campo | O que faz |
|---|---|
| `source` | Repositório do Cosmos Maker |
| `ref` | Branch ou tag de onde as peças vêm |
| `maker` | Id do maker, como `avatar-maker` |
| `views` | Views importadas, como `portrait`, `overworld` e `battle`. `[]` importa todas |
| `avatars` | Pasta com os `.json` dos personagens |
| `extraPieces` | Peças a mais, para trocar pelo código. Aceita `*`: `"jacket_*"`, ou `"*"` para tudo |
| `format` | `png` (igual ao Cosmos Maker) ou `webp` (menor; rode `npm install -D sharp` antes, e pixels semitransparentes podem variar um pouco) |
| `imagesFolder` | Pasta pública para as imagens, como `public/cosmos`. `null` embute no build (só Vite) |
| `imagesUrl` | Endereço dessa pasta no app, como `cosmos/` |

### Projetos sem Vite

O kit é copiado como código fonte, então seu projeto precisa de um bundler que abra `.js`, `.jsx`, `.json` e importações sem extensão (Vite, webpack e parecidos). Sem Vite, preencha os dois campos de imagens:

```json
"imagesFolder": "public/cosmos",
"imagesUrl": "/cosmos/"
```

O kit nunca apaga nada de uma pasta pública escolhida por você.

## Mostrar o personagem

Com React:

```jsx
import hero from "./avatars/personagem.data.json"
import { CosmosAvatar } from "../cosmos-kit/react"

export function HeroScreen() {
    return (
        <>
            <CosmosAvatar avatar={hero} view="portrait" scale={3} />
            <CosmosAvatar avatar={hero} view="battle" isAnimated />
        </>
    )
}
```

Sem React:

```js
import hero from "./avatars/personagem.data.json"
import { generateSprites, getSprite } from "../cosmos-kit"

const request = { avatar: hero, view: "battle" }
await generateSprites([request])
document.body.appendChild(getSprite(request).canvas)
```

Os caminhos acima são para um arquivo dentro de `src`. Ajuste conforme a pasta.

## Problemas comuns

| Aviso | Solução |
|---|---|
| `Peça não importada` | Salve o avatar em `avatars` ou cite a peça em `extraPieces`, e rode o import |
| `Imagem não importada` | Rode o import. Sem Vite, confira `imagesFolder` e `imagesUrl` |
| `Sprite não gerado` | Chame `generateSprites` antes de `getSprite` |

O kit não baixa nada enquanto o app roda, a não ser as imagens de `imagesUrl`.
