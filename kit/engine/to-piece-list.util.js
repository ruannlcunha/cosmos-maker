// Uma categoria guarda um id, uma lista de ids ou null
export function toPieceList(value) {
    if (Array.isArray(value)) return value
    return value ? [value] : []
}
