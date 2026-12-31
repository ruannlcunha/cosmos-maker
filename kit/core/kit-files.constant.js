// O que vai para o projeto de destino. Usado pelo init e pelo botão do Cosmos Maker
export const KIT_FOLDERS = ["engine", "react", "core", "docs"]

// Arquivos do Cosmos Maker que o kit reaproveita, para os dois se comportarem igual
export const SHARED_FILES = ["src/data/buildMaker.js", "src/data/srcKeys.js", "src/lib/blend.js", "src/lib/color.js"]

export const DEFAULT_CONFIG = {
    source: "https://github.com/ruannlcunha/cosmos-maker.git",
    ref: "main",
    maker: "avatar-maker",
    views: ["portrait", "battle"],
    avatars: "src/avatars",
    extraPieces: [],
    format: "webp",
    imagesFolder: null,
    imagesUrl: null,
}
