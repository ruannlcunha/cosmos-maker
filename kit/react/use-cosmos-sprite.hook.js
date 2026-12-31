import { generateSprites, getSprite } from "../engine/index"
import { useEffect, useState } from "react"

// Gera o sprite e devolve null enquanto ele não fica pronto
export function useCosmosSprite({ avatar, isStatic, scale, view }) {
    const [loaded, setLoaded] = useState(null)
    const requestKey = JSON.stringify([view, avatar.selected, avatar.colors, avatar.unlocked, isStatic, scale])

    useEffect(() => {
        let isCurrent = true
        const request = { avatar, isStatic, scale, view }

        generateSprites([request]).then(() => {
            if (isCurrent) setLoaded({ requestKey, sprite: getSprite(request) })
        })
        return () => {
            isCurrent = false
        }
    }, [requestKey])

    return loaded && loaded.requestKey === requestKey ? loaded.sprite : null
}
