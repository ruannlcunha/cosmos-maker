import { hexToHsl, hslToHex } from "../shared/color.js"

// Abaixo desta saturação a cor é quase cinza, e o tom dela não é confiável
const MINIMUM_SATURATION = 8

function _limit(value) {
    return Math.max(0, Math.min(100, value))
}

// Uma sombra sem cor própria acompanha a cor principal, mantendo a diferença original entre as duas
export function getSlotColor(slot, avatar, slots) {
    const colors = avatar.colors || {}
    const unlocked = avatar.unlocked || {}
    const { color: originalColor, parent } = slots[slot]
    if (!parent || unlocked[slot]) return colors[slot] || originalColor

    const parentColor = getSlotColor(parent, avatar, slots)
    const originalParentColor = slots[parent].color
    if (parentColor === originalParentColor) return originalColor

    const originalParent = hexToHsl(originalParentColor)
    const original = hexToHsl(originalColor)
    const current = hexToHsl(parentColor)
    const hasHue = originalParent.s >= MINIMUM_SATURATION && original.s >= MINIMUM_SATURATION
    const hueDifference = hasHue ? ((original.h - originalParent.h + 540) % 360) - 180 : 0

    return hslToHex({
        h: (current.h + hueDifference + 360) % 360,
        s: _limit(current.s + original.s - originalParent.s),
        l: _limit(current.l + original.l - originalParent.l),
    })
}
