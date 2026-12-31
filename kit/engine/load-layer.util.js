import CATALOG from "../data/catalog.data.json"
import { makeBlender, recolorPixels } from "../shared/blend.js"
import { getImageSource } from "../data/images.data.js"
import { hexToRgb } from "../shared/color.js"
import { loadImage } from "./load-image.util"

const OUTSIDE_PALETTE = 255

const layerCache = new Map()

function _getColorNumber(red, green, blue) {
    return (red << 16) | (green << 8) | blue
}

// Pixel art: cada pixel usa a cor exata da paleta
function _readExactColors(data, keys, pixelCount) {
    const paletteIndexes = new Map(keys.map((key, index) => [_getColorNumber(...key), index]))
    const indexes = new Uint8Array(pixelCount).fill(OUTSIDE_PALETTE)

    indexes.forEach((_, pixel) => {
        const position = pixel * 4
        const paletteIndex = paletteIndexes.get(_getColorNumber(data[position], data[position + 1], data[position + 2]))
        if (data[position + 3] > 0 && paletteIndex !== undefined) indexes[pixel] = paletteIndex
    })
    return { indexes }
}

// Arte suavizada: cada pixel é uma mistura de duas cores da paleta
function _readBlendedColors(data, keys, pixelCount, tolerance) {
    const blend = makeBlender(keys, tolerance)
    const indexes = new Uint8Array(pixelCount).fill(OUTSIDE_PALETTE)
    const secondIndexes = new Uint8Array(pixelCount)
    const mixes = new Uint8Array(pixelCount)

    indexes.forEach((_, pixel) => {
        const position = pixel * 4
        if (data[position + 3] === 0) return
        const match = blend(data[position], data[position + 1], data[position + 2])
        if (match) [indexes[pixel], secondIndexes[pixel], mixes[pixel]] = match
    })
    return { indexes, secondIndexes, mixes }
}

// Descobre qual cor da paleta cada pixel usa, para depois trocar só as cores
function _readPixels(image, palette, view) {
    const { height, tolerance } = CATALOG.views[view]
    const canvas = document.createElement("canvas")
    canvas.width = image.naturalWidth
    canvas.height = height
    const context = canvas.getContext("2d", { willReadFrequently: true })
    context.drawImage(image, 0, 0)

    const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
    const keys = palette.map(({ key, keys }) => hexToRgb(keys && keys[view] ? keys[view] : key))
    const pixelCount = canvas.width * canvas.height
    const colorMap = tolerance
        ? _readBlendedColors(data, keys, pixelCount, tolerance)
        : _readExactColors(data, keys, pixelCount)

    return { width: canvas.width, height: canvas.height, data, ...colorMap }
}

async function _readLayer(path, palette, view) {
    const source = path.startsWith("data:") ? path : getImageSource(path)
    if (!source) {
        console.warn(`[cosmos-kit] Imagem não importada: ${path}. Rode npm run cosmos:import`)
        return null
    }
    return _readPixels(await loadImage(source), palette, view)
}

function _recolor({ width, height, data, indexes, secondIndexes, mixes }, colors) {
    const rgbColors = colors.map((color) => hexToRgb(color))
    const pixels = recolorPixels(data, indexes.length, indexes, secondIndexes, mixes, rgbColors)

    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    canvas.getContext("2d").putImageData(new ImageData(pixels, width, height), 0, 0)
    return canvas
}

function _cache(key, createValue) {
    if (!layerCache.has(key)) layerCache.set(key, createValue())
    return layerCache.get(key)
}

// Devolve a camada já com as cores pedidas. A leitura da imagem e a troca de cores ficam guardadas
export async function loadLayer({ colors, palette, path, pieceId, view }) {
    const layerKey = `${pieceId}|${view}|${path}`
    const layer = await _cache(layerKey, () => _readLayer(path, palette, view))
    if (!layer) return null
    return _cache(`${layerKey}|${colors.join()}`, () => _recolor(layer, colors))
}
