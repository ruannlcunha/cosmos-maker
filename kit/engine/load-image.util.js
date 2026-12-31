export function loadImage(source) {
    return new Promise((resolve, reject) => {
        const image = new Image()
        image.onload = () => resolve(image)
        image.onerror = () => reject(new Error(`[cosmos-kit] Não foi possível abrir a imagem: ${source.slice(0, 120)}`))
        image.src = source
    })
}
