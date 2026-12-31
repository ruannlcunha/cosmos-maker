import { createCatalog } from "../../kit/core/create-catalog.util"
import { createImagesModule } from "../../kit/core/create-images-module.util"
import { DEFAULT_CONFIG, SHARED_FILES } from "../../kit/core/kit-files.constant"
import { getMaker } from "../data/registry"
import JSZip from "jszip"
import { saveBlob } from "./exportImage"

// O código do kit entra no zip como texto, e só é baixado quando o botão é usado
const KIT_SOURCES = import.meta.glob(["../../kit/{engine,react,core,docs}/*", "../../kit/scripts/import.js", "../../kit/index.js"], {
    query: "?raw",
    import: "default",
})
const SHARED_SOURCES = import.meta.glob(["../data/{buildMaker,srcKeys}.js", "./{blend,color}.js"], {
    query: "?raw",
    import: "default",
})

async function _addKitCode(zip) {
    await Promise.all(Object.entries(KIT_SOURCES).map(async ([path, load]) => {
        zip.file(path.replace("../../kit/", "cosmos-kit/"), await load())
    }))

    const sharedNames = SHARED_FILES.map((file) => file.split("/").pop())
    await Promise.all(Object.entries(SHARED_SOURCES).map(async ([path, load]) => {
        const name = path.split("/").pop()
        if (sharedNames.includes(name)) zip.file(`cosmos-kit/shared/${name}`, await load())
    }))
    zip.file("cosmos-kit/package.json", JSON.stringify({ type: "module" }, null, 4))
}

async function _addImages(zip, imagePaths) {
    await Promise.all(imagePaths.map(async (path) => {
        const response = await fetch(`${import.meta.env.BASE_URL}assets/${path}`)
        const isImage = response.ok && response.headers.get("content-type").startsWith("image")
        if (isImage) zip.file(`cosmos-kit/assets/${path}`, await response.blob())
        else console.warn(`[cosmos-kit] Imagem não encontrada: ${path}`)
    }))
}

// Zip pronto para extrair na raiz de um projeto Vite, só com as peças do personagem atual
export async function downloadKit({ character, makerId }) {
    const maker = getMaker(makerId)
    const { catalog, imagePaths } = createCatalog({ avatars: [character], maker })
    const views = maker.views.map((view) => view.id)
    const config = { ...DEFAULT_CONFIG, maker: makerId, views, format: "png" }

    const zip = new JSZip()
    await _addKitCode(zip)
    await _addImages(zip, imagePaths)
    zip.file("cosmos-kit/data/catalog.data.json", JSON.stringify(catalog, null, 4))
    zip.file("cosmos-kit/data/images.data.js", createImagesModule({ format: config.format }))
    zip.file("cosmos.config.json", JSON.stringify(config, null, 4))
    zip.file(`${config.avatars}/personagem.data.json`, JSON.stringify(character, null, 4))

    saveBlob(await zip.generateAsync({ type: "blob" }), `cosmos-kit-${makerId}.zip`)
}
