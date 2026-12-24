# Template de maker

Esta pasta começa com `_`, então o app a **ignora**. Para criar um maker novo:

1. Copie a pasta `_template` para `src/data/makers/<nome-sem-underscore>/`.
2. Edite `maker.json`: `id`, `name`, `url`, `group`, `icon`, `description` e as `views`.
3. Edite `categories.json` e as peças em `assets/*.json` (mesmas regras do avatar).
4. Coloque as imagens em `public/assets/` e aponte cada peça com `src` (uma chave por view).
5. Recarregue: o botão do maker aparece na tela inicial e a rota (`url`) é criada sozinha.

Views: cada maker declara as suas (ids livres, qualquer quantidade). Uma view sem `frame` é uma
imagem única; com `frame` ela vira uma sheet de quadros (ver o README do projeto, seção 4).
`random.json` é opcional. A pasta `assets/` pode ter vários `.json`, em subpastas.
