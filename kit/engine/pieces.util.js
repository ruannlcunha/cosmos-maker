import CATALOG from "../data/catalog.data.json"
import { matchEntry, matchKey } from "../shared/srcKeys.js"
import { toPieceList } from "./to-piece-list.util"

// O maior número de categorias que podem depender umas das outras
const MAX_DEPTH = 6

function _getCategory(categoryId) {
    return CATALOG.categories.find((category) => category.id === categoryId)
}

// As peças que o usuário enviou no Cosmos Maker vêm dentro do próprio .json do avatar
function _createCustomPiece({ category, palette, src }) {
    const { zIndex } = _getCategory(category)
    return { category, palette, layers: [{ zIndex, src }] }
}

export function getCharacterPieces(avatar) {
    const customPieces = (avatar.custom || []).map((piece) => [piece.id, _createCustomPiece(piece)])
    return { ...CATALOG.pieces, ...Object.fromEntries(customPieces) }
}

// Um visual alternativo conta como a peça original, a não ser que a view peça outra
function _getDependencyId(pieceId, pieces, view) {
    const { variantAs, visualOf } = pieces[pieceId]
    if (variantAs && variantAs[view]) return variantAs[view]
    return visualOf || pieceId
}

function _getEquippedIds(selected, pieces, view) {
    return Object.values(selected)
        .flatMap((value) => toPieceList(value))
        .filter((pieceId) => pieces[pieceId])
        .map((pieceId) => _getDependencyId(pieceId, pieces, view))
}

// Ids das peças de que esta depende, em ordem. Ex.: mangas -> braços -> corpo
function _getDependencyIds(piece, selected, pieces, view) {
    const dependencyIds = []
    let category = _getCategory(piece.category)

    while (category.dependsOn && pieces[selected[category.dependsOn]] && dependencyIds.length < MAX_DEPTH) {
        dependencyIds.push(_getDependencyId(selected[category.dependsOn], pieces, view))
        category = _getCategory(category.dependsOn)
    }
    return dependencyIds
}

// Algumas peças só existem para certos corpos ou braços
export function isPieceSupported(piece, selected, pieces) {
    if (!_getCategory(piece.category).dependsOn || !piece.variants) return true

    const dependencyIds = _getDependencyIds(piece, selected, pieces)
    const equippedIds = _getEquippedIds(selected, pieces)
    return piece.variants.some((variant) => matchKey(variant, dependencyIds, equippedIds) >= 0)
}

// Camadas de uma peça na view, sem as vazias
export function getPieceLayers(piece, selected, pieces, view) {
    if (!isPieceSupported(piece, selected, pieces)) return []

    const dependencyIds = piece.variants ? _getDependencyIds(piece, selected, pieces, view) : []
    const equippedIds = _getEquippedIds(selected, pieces, view)

    return piece.layers
        .map(({ src, zIndex }) => {
            const entry = src[view] || ""
            const path = typeof entry === "string" ? entry : matchEntry(entry, dependencyIds, equippedIds)
            return { path, zIndex }
        })
        .filter((layer) => layer.path)
}
