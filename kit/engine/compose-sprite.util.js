import CATALOG from "../data/catalog.data.json"
import { getCharacterPieces, getPieceLayers } from "./pieces.util"
import { getSlotColor } from "./get-slot-color.util"
import { loadLayer } from "./load-layer.util"
import { toPieceList } from "./to-piece-list.util"

// Em uma categoria com várias peças, as últimas da lista ficam na frente
const PIECE_ORDER_STEP = 0.01
const MAX_FRAMES = 64

function _getLayers(avatar, view) {
    const pieces = getCharacterPieces(avatar)

    return CATALOG.categories
        .flatMap(({ id }) => toPieceList(avatar.selected[id]).map((pieceId, pieceIndex) => ({ pieceId, pieceIndex })))
        .filter(({ pieceId }) => {
            if (!pieces[pieceId]) console.warn(`[cosmos-kit] Peça não importada: ${pieceId}. Rode npm run cosmos:import`)
            return pieces[pieceId]
        })
        .flatMap(({ pieceId, pieceIndex }) => (
            getPieceLayers(pieces[pieceId], avatar.selected, pieces, view).map(({ path, zIndex }) => (
                { path, pieceId, palette: pieces[pieceId].palette, zIndex: zIndex + pieceIndex * PIECE_ORDER_STEP }
            ))
        ))
        .sort((firstLayer, secondLayer) => firstLayer.zIndex - secondLayer.zIndex)
}

// As cores das peças enviadas pelo usuário não estão no catálogo
function _getSlots(avatar) {
    const slots = { ...CATALOG.slots }
    const customColors = (avatar.custom || []).flatMap((piece) => piece.palette)
    customColors.forEach(({ key, parent, slot }) => {
        slots[slot] = slots[slot] || { color: key.toLowerCase(), parent, sync: [] }
    })
    return slots
}

function _getGreatestDivisor(first, second) {
    return second ? _getGreatestDivisor(second, first % second) : first
}

// Peças com quantidades diferentes de quadros se repetem até todas terminarem juntas
function _getFrameCount(images, frameWidth) {
    const frameCounts = images.map((image) => Math.max(1, Math.floor(image.width / frameWidth)))
    const commonCount = frameCounts.reduce((total, count) => (total * count) / _getGreatestDivisor(total, count), 1)
    return commonCount <= MAX_FRAMES ? commonCount : Math.max(...frameCounts)
}

// Empilha as peças do avatar e devolve o spritesheet da view
export async function composeSprite(avatar, view) {
    const { frameWidth, height, width } = CATALOG.views[view]
    const slots = _getSlots(avatar)
    const layers = await Promise.all(_getLayers(avatar, view).map((layer) => (
        loadLayer({ ...layer, view, colors: layer.palette.map(({ slot }) => getSlotColor(slot, avatar, slots)) })
    )))
    const images = layers.filter((layer) => layer)
    const frameCount = frameWidth ? _getFrameCount(images, frameWidth) : 1

    const canvas = document.createElement("canvas")
    canvas.width = frameWidth ? frameCount * frameWidth : width
    canvas.height = height
    const context = canvas.getContext("2d")

    images.forEach((image) => {
        for (let positionX = 0; positionX < canvas.width; positionX += image.width) context.drawImage(image, positionX, 0)
    })
    return { canvas, frameCount }
}
