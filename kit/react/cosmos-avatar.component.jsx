import "./cosmos-avatar.style.css"
import { useCosmosSprite } from "./use-cosmos-sprite.hook"
import { useEffect, useRef, useState } from "react"

// Mostra um avatar. Com isAnimated, passa os quadros da linha escolhida
export function CosmosAvatar({ avatar, view, fps = 3, isAnimated = false, name = "Avatar", row = 0, scale = 2 }) {
    const canvasRef = useRef(null)
    const sprite = useCosmosSprite({ avatar, view, scale, isStatic: !isAnimated })
    const [frame, setFrame] = useState(0)

    useEffect(() => {
        if (!sprite || sprite.frameCount === 1) return
        const interval = setInterval(() => setFrame((currentFrame) => currentFrame + 1), 1000 / fps)
        return () => clearInterval(interval)
    }, [sprite, fps])

    useEffect(() => {
        if (!sprite) return
        const { frameCount, frameHeight, frameWidth } = sprite
        const context = canvasRef.current.getContext("2d")
        context.clearRect(0, 0, frameWidth, frameHeight)
        context.drawImage(
            sprite.canvas,
            (frame % frameCount) * frameWidth, row * frameHeight, frameWidth, frameHeight,
            0, 0, frameWidth, frameHeight,
        )
    }, [sprite, frame, row])

    if (!sprite) return null

    return (
        <canvas
            ref={canvasRef}
            className="cosmos-avatar"
            width={sprite.frameWidth}
            height={sprite.frameHeight}
            role="img"
            aria-label={name}
        />
    )
}
