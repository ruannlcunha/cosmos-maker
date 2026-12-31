# Funções do Cosmos Kit

Importe de `cosmos-kit`. O `avatar` é o `.json` salvo pelo Cosmos Maker.

| Função | O que faz |
|---|---|
| `generateSprites(requests, onProgress)` | Gera uma lista de sprites, pulando os que já existem. `onProgress` recebe de 0 a 1 |
| `areSpritesReady(requests)` | Diz se todos já foram gerados |
| `getSprite(request)` | Pega um sprite pronto |
| `mergeAvatar(avatar, changes)` | Devolve o avatar com peças e cores trocadas |

## Pedido e sprite

```js
const request = { avatar, view: "portrait", isStatic: true, scale: 4 }
```

- `isStatic`: guarda só o primeiro quadro.
- `scale`: amplia o sprite.

O sprite é `{ id, canvas, src, frameCount, rowCount, frameWidth, frameHeight }`. Os quadros ficam lado a lado. As linhas (como as direções do `overworld`) ficam uma embaixo da outra.

## `mergeAvatar`

Cada chave é uma categoria do maker, e o valor é o id da peça.

```js
const heroInArmor = mergeAvatar(hero, {
    arms: "arms_2",
    clothes_extra: ["jacket_1"],
    beard: null,
    colors: { jacket_1: "#16233f" },
})
```

- O que não for citado continua como está.
- Pares vão juntos: trocar a jaqueta troca as mangas.
- Sombras acompanham a cor principal.
- Peça que não serve no corpo é ignorada.
- Um visual alternativo é escrito como `"peça@visual"`, por exemplo `"hats_1@estrelado"`.
- Toda peça usada aqui precisa ter sido importada (`extraPieces`).

## React

| Item | O que faz |
|---|---|
| `<CosmosAvatar avatar view />` | Mostra o avatar. Opcionais: `scale`, `isAnimated`, `fps`, `row`, `name` |
| `useCosmosSprite({ avatar, view, isStatic, scale })` | Devolve o sprite, ou `null` enquanto ele é gerado |
