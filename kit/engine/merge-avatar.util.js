import CATALOG from "../data/catalog.data.json"
import { getCharacterPieces, isPieceSupported } from "./pieces.util"
import { toPieceList } from "./to-piece-list.util"

function _getPairs(pieceIds, categoryId, pieces) {
    return pieceIds
        .filter((pieceId) => pieces[pieceId] && pieces[pieceId].pairs && pieces[pieceId].pairs[categoryId])
        .map((pieceId) => pieces[pieceId].pairs[categoryId])
}

// Troca os pares das peças que saíram pelos pares das que entraram. Ex.: a jaqueta leva as mangas dela
function _applyPairs(selected, { id, isMultiple }, removedPieces, addedPieces, pieces) {
    const currentPieces = toPieceList(selected[id])
    const removedPairs = _getPairs(removedPieces, id, pieces).filter((pair) => !pair.isKept).map((pair) => pair.id)
    const remainingPieces = currentPieces.filter((pieceId) => !removedPairs.includes(pieceId))
    const addedPairs = _getPairs(addedPieces, id, pieces)
        .filter((pair) => !pair.isOnlyIfEmpty || remainingPieces.length === 0)
        .map((pair) => pair.id)

    if (!isMultiple) return addedPairs[0] || remainingPieces[0] || null

    // O par novo entra na posição do antigo, para não mudar o que fica na frente
    const removedIndex = currentPieces.findIndex((pieceId) => removedPairs.includes(pieceId))
    const newPairs = addedPairs.filter((pieceId) => !remainingPieces.includes(pieceId))
    remainingPieces.splice(removedIndex === -1 ? remainingPieces.length : removedIndex, 0, ...newPairs)
    return remainingPieces
}

// As peças que não servem no corpo ficam de fora, e a atual continua
function _getFittingPieces(selected, changes, pieces) {
    const mergedPieces = { ...selected, ...changes }
    const fittingChanges = Object.entries(changes).filter(([_, value]) => (
        toPieceList(value).every((pieceId) => !pieces[pieceId] || isPieceSupported(pieces[pieceId], mergedPieces, pieces))
    ))
    return Object.fromEntries(fittingChanges)
}

function _mergePieces(selected, changes, pieces) {
    const mergedPieces = { ...selected, ...changes }
    const previousPieces = Object.keys(changes).flatMap((categoryId) => toPieceList(selected[categoryId]))
    const newPieces = Object.values(changes).flatMap((value) => toPieceList(value))
    const removedPieces = previousPieces.filter((pieceId) => !newPieces.includes(pieceId))
    const addedPieces = newPieces.filter((pieceId) => !previousPieces.includes(pieceId))

    // Uma categoria escolhida nas mudanças nunca é mudada pelos pares
    CATALOG.categories
        .filter((category) => !(category.id in changes))
        .forEach((category) => {
            mergedPieces[category.id] = _applyPairs(mergedPieces, category, removedPieces, addedPieces, pieces)
        })
    return mergedPieces
}

// Cores ligadas no Cosmos Maker mudam juntas. Ex.: a franja acompanha o cabelo
function _getLinkedColors(colors) {
    const linkedColors = {}
    Object.entries(colors).forEach(([slot, color]) => {
        if (!CATALOG.slots[slot]) throw new Error(`[cosmos-kit] A cor "${slot}" não existe no maker`)
        CATALOG.slots[slot].sync.forEach((linkedSlot) => {
            linkedColors[linkedSlot] = color
        })
    })
    return { ...linkedColors, ...colors }
}

function _isShadowOf(slot, colors) {
    const { parent } = CATALOG.slots[slot]
    return Boolean(parent) && (parent in colors || _isShadowOf(parent, colors))
}

function _mergeColors(avatar, colors) {
    const newColors = _getLinkedColors(colors)
    const unlocked = { ...avatar.unlocked }

    // Quem ganhou cor nova volta a ter sombras automáticas, menos as sombras que também foram escolhidas
    Object.keys(CATALOG.slots).filter((slot) => _isShadowOf(slot, newColors)).forEach((slot) => delete unlocked[slot])
    Object.keys(newColors).filter((slot) => CATALOG.slots[slot].parent).forEach((slot) => {
        unlocked[slot] = true
    })
    return { colors: { ...avatar.colors, ...newColors }, unlocked }
}

// Aplica mudanças em um avatar: peças por categoria e, em "colors", as cores
export function mergeAvatar(avatar, { colors = {}, ...changes }) {
    const pieces = getCharacterPieces(avatar)
    return {
        ...avatar,
        selected: _mergePieces(avatar.selected, _getFittingPieces(avatar.selected, changes, pieces), pieces),
        ..._mergeColors(avatar, colors),
    }
}
