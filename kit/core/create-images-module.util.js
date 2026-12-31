// Gera o data/images.data.js do projeto de destino

// Para projetos com Vite: as imagens vão embutidas no build (no .exe, um arquivo separado bloquearia os pixels)
function _createViteModule(format) {
    return `// Feito pelo Cosmos Kit, não edite
const IMAGES = import.meta.glob("../assets/**/*.${format}", { eager: true, query: "?inline", import: "default" })

export function getImageSource(path) {
    return IMAGES[\`../assets/\${path}\`]
}
`
}

// Para outros projetos: as imagens ficam em uma pasta pública e são baixadas pela URL
function _createUrlModule(imagesUrl) {
    return `// Feito pelo Cosmos Kit, não edite
const IMAGES_URL = ${JSON.stringify(imagesUrl)}

export function getImageSource(path) {
    return IMAGES_URL + path
}
`
}

export function createImagesModule({ format, imagesUrl }) {
    return imagesUrl ? _createUrlModule(imagesUrl) : _createViteModule(format)
}
