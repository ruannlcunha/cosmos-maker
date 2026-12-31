// Monta o catálogo do kit a partir de um maker. Usado pelo script de importação e pelo Cosmos Maker

function _toPieceList(value) {
    if (Array.isArray(value)) return value
    return value ? [value] : []
}

function _getPatternRegex(pattern) {
    return new RegExp(`^${pattern.split("*").join(".*")}$`)
}

function _getPairId(pair) {
    if (typeof pair === "string") return pair
    return pair.visual ? `${pair.id}@${pair.visual}` : pair.id
}

// Peças dos avatares, as pedidas em extraPieces (aceita "*") e os pares de todas elas
function _findUsedPieces(allPieces, avatars, extraPieces) {
    const piecesById = new Map(allPieces.map((piece) => [piece.id, piece]))
    const usedIds = new Set()

    avatars.forEach(({ selected }) => {
        Object.values(selected).flatMap((value) => _toPieceList(value)).forEach((pieceId) => usedIds.add(pieceId))
    })
    extraPieces.map(_getPatternRegex).forEach((regex) => {
        allPieces.filter((piece) => regex.test(piece.id)).forEach((piece) => usedIds.add(piece.id))
    })
    // Um Set visita também o que é adicionado durante o laço, então os pares dos pares entram
    usedIds.forEach((pieceId) => {
        const piece = piecesById.get(pieceId)
        if (piece) Object.values(piece.pairs || {}).forEach((pair) => usedIds.add(_getPairId(pair)))
    })
    return allPieces.filter((piece) => usedIds.has(piece.id))
}

function _getLayers(piece, category) {
    const layers = piece.layers && piece.layers.length ? piece.layers : [{ src: piece.src }]
    return layers.map((layer) => ({ zIndex: layer.zIndex ?? category.zIndex, src: layer.src || {} }))
}

// Só entram os arquivos cujas chaves citam peças que foram importadas. Ex.: "arms_1|body_fem_slim"
function _createEntry(entry, usedIds, convertPath) {
    if (typeof entry === "string") return entry && convertPath(entry)

    const isUsedKey = (key) => key.split("|").every((segment) => {
        const regex = _getPatternRegex(segment.trim())
        return usedIds.some((pieceId) => regex.test(pieceId))
    })
    return Object.fromEntries(Object.entries(entry)
        .filter(([key]) => isUsedKey(key))
        .map(([key, path]) => [key, path && convertPath(path)]))
}

function _createPiece(piece, category, views, usedIds, convertPath) {
    const { category: categoryId, variantAs, variants, visualOf } = piece
    const pairs = Object.entries(piece.pairs || {}).map(([pairCategoryId, pair]) => [pairCategoryId, {
        id: _getPairId(pair),
        isOnlyIfEmpty: Boolean(pair.ifEmpty),
        isKept: Boolean(pair.keepOnRemove),
    }])

    return {
        category: categoryId,
        visualOf,
        variants,
        variantAs,
        pairs: Object.fromEntries(pairs),
        layers: _getLayers(piece, category).map(({ src, zIndex }) => ({
            zIndex,
            src: Object.fromEntries(views.map((view) => [view, _createEntry(src[view] || "", usedIds, convertPath)])),
        })),
        palette: piece.palette.map(({ key, keys, slot }) => ({ key, keys, slot })),
    }
}

function _createView({ aa, frame, h, w }) {
    const frameWidth = frame ? frame.w || frame : null
    const frameHeight = frame ? frame.h || frame : null
    return { width: w, height: h, frameWidth, frameHeight, tolerance: aa ? aa.tolerance : null }
}

// Uma ligação de cor pode usar "*" para valer para várias cores de uma vez
function _getLinkedSlots(slot, target, slots) {
    if (!target.includes("*")) return [target]
    const regex = _getPatternRegex(target)
    return Object.keys(slots).filter((_slot) => (
        _slot !== slot && regex.test(_slot) && Boolean(slots[_slot].parent) === Boolean(slots[slot].parent)
    ))
}

// As cores consideram todas as peças do maker: a primeira que usa a cor define o valor original
function _createSlots(allPieces) {
    const slots = {}
    const paletteColors = allPieces.flatMap((piece) => piece.palette)

    paletteColors.forEach(({ key, parent, slot }) => {
        slots[slot] = slots[slot] || { color: key.toLowerCase(), sync: [] }
        if (parent) slots[slot].parent = parent
    })
    paletteColors.forEach(({ slot, syncTo = [] }) => {
        const linkedSlots = [syncTo].flat().flatMap((target) => _getLinkedSlots(slot, target, slots))
        slots[slot].sync = [...new Set([...slots[slot].sync, ...linkedSlots])]
    })
    return slots
}

// maker é o resultado do buildMaker. Devolve o catálogo e os caminhos das imagens usadas
export function createCatalog({ avatars, convertPath = (path) => path, extraPieces = [], maker, views }) {
    const viewIds = views && views.length ? views : maker.views.map((view) => view.id)
    const missingView = viewIds.find((view) => !maker.sizes[view])
    if (missingView) throw new Error(`[cosmos-kit] A view "${missingView}" não existe no maker "${maker.id}"`)

    const allPieces = maker.assets.filter((piece) => !piece.custom)
    const usedPieces = _findUsedPieces(allPieces, avatars, extraPieces)
    const usedIds = usedPieces.flatMap((piece) => [
        piece.id,
        piece.visualOf || piece.id,
        ...Object.values(piece.variantAs || {}),
    ])

    const imagePaths = new Set()
    function _convertAndKeep(path) {
        imagePaths.add(path)
        return convertPath(path)
    }

    const categoriesById = Object.fromEntries(maker.categories.map((category) => [category.id, category]))
    const catalog = {
        maker: maker.id,
        views: Object.fromEntries(viewIds.map((view) => [view, _createView(maker.sizes[view])])),
        categories: maker.categories.map(({ dependsOn, id, multiple, zIndex }) => (
            { id, dependsOn, isMultiple: Boolean(multiple), zIndex }
        )),
        pieces: Object.fromEntries(usedPieces.map((piece) => [
            piece.id,
            _createPiece(piece, categoriesById[piece.category], viewIds, usedIds, _convertAndKeep),
        ])),
        slots: _createSlots(allPieces),
    }
    return { catalog, imagePaths: [...imagePaths], pieceCount: usedPieces.length }
}
