import CATALOG from "../data/catalog.data.json"
import { composeSprite } from "./compose-sprite.util"

// Tempo máximo de trabalho seguido, para a tela de carregamento continuar viva
const WORK_SLICE_MS = 24

const spriteCache = new Map()

function _getSpriteKey({ avatar, view, isStatic, scale }) {
    return JSON.stringify([view, avatar.selected, avatar.colors, avatar.unlocked, isStatic, scale])
}

// isStatic guarda só o primeiro quadro (bom para retratos). scale amplia sem borrar a pixel art
function _resizeSprite(spritesheet, view, { isStatic, scale = 1 }) {
    const { frameWidth } = CATALOG.views[view]
    const sourceWidth = isStatic && frameWidth ? frameWidth : spritesheet.width

    const canvas = document.createElement("canvas")
    canvas.width = sourceWidth * scale
    canvas.height = spritesheet.height * scale
    const context = canvas.getContext("2d")
    context.imageSmoothingEnabled = Boolean(CATALOG.views[view].tolerance)
    context.drawImage(spritesheet, 0, 0, sourceWidth, spritesheet.height, 0, 0, canvas.width, canvas.height)
    return canvas
}

async function _createSprite(request) {
    const { avatar, view, isStatic, scale = 1 } = request
    const composed = await composeSprite(avatar, view)
    const canvas = _resizeSprite(composed.canvas, view, request)
    const frameCount = isStatic ? 1 : composed.frameCount
    const { frameHeight } = CATALOG.views[view]
    const rowCount = frameHeight ? canvas.height / (frameHeight * scale) : 1

    return {
        canvas,
        src: canvas.toDataURL(),
        frameCount,
        rowCount,
        frameWidth: canvas.width / frameCount,
        frameHeight: canvas.height / rowCount,
    }
}

function _getPendingSprites(requests) {
    const pendingSprites = new Map()
    requests.forEach((request) => {
        const spriteKey = _getSpriteKey(request)
        if (!spriteCache.has(spriteKey)) pendingSprites.set(spriteKey, request)
    })
    return [...pendingSprites]
}

export function areSpritesReady(requests) {
    return _getPendingSprites(requests).length === 0
}

// Gera de uma vez todos os sprites pedidos ({ avatar, view, isStatic, scale }), pulando os que já existem
export async function generateSprites(requests, onProgress) {
    const pendingSprites = _getPendingSprites(requests)
    let sliceStart = performance.now()

    for (const [index, [spriteKey, request]] of pendingSprites.entries()) {
        const sprite = await _createSprite(request)
        spriteCache.set(spriteKey, { ...sprite, id: `cosmos_sprite_${spriteCache.size + 1}` })
        if (!onProgress || performance.now() - sliceStart < WORK_SLICE_MS) continue

        onProgress((index + 1) / pendingSprites.length)
        await new Promise((resolve) => setTimeout(resolve))
        sliceStart = performance.now()
    }
}

// Sprite já gerado: { id, canvas, src, frameCount, rowCount, frameWidth, frameHeight }
export function getSprite(request) {
    const sprite = spriteCache.get(_getSpriteKey(request))
    if (!sprite) throw new Error("[cosmos-kit] Sprite não gerado. Chame generateSprites antes de getSprite")
    return sprite
}
