# Instruções para um assistente de IA integrar o Cosmos Kit

Objetivo: mostrar no projeto atual os personagens feitos no Cosmos Maker.

1. Confira se há `package.json`, qual é o bundler e se o projeto usa React.
2. Se não existir `cosmos-kit/`, rode `npx github:ruannlcunha/cosmos-maker init` e `npm install`.
3. Peça à pessoa o `.json` do personagem (botão **Salvar** do Cosmos Maker). Não invente um.
4. Ajuste `cosmos.config.json` conforme [INTEGRACAO.md](INTEGRACAO.md). Sem Vite, preencha `imagesFolder` e `imagesUrl`.
5. Liste em `extraPieces` as peças que o código vai trocar.
6. Rode `npm run cosmos:import`.
7. Use o componente ou as funções de [API.md](API.md) e confirme no navegador que o personagem aparece.

Não edite `cosmos-kit/`: o `init` e o `import` reescrevem os arquivos. Regras do jogo ou app (estados, poses, telas de carregamento) ficam no código do projeto, por cima do kit.

Os desenhos pertencem a quem os fez. Antes de publicar um projeto com eles, confirme com a pessoa que ela tem permissão.
